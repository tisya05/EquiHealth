// Offline-first sync between on-device storage and Supabase.
//
// How it works
// - Every write goes to local storage first (instant, works offline) and its id
//   is added to an "outbox".
// - sync() = flush the outbox (upsert to Supabase), then pull every row changed
//   on the server since the last pull (`server_updated_at`).
// - Conflicts: last write wins by `updated_at` (the device time of the edit).
//   The server enforces the same rule (see sync_stamp() in the migration), and
//   pull never overwrites a local edit that is newer and not yet uploaded.
// - Deletes are soft (`deleted_at`) so they sync like any other edit.
//
// Plain JS with injected dependencies, so it runs in Node tests too:
//   createSyncEngine({ client, storage, userId, newId, now })
//   storage: AsyncStorage-like { getItem, setItem, removeItem } (async)

// Upload order matters for foreign keys: medications before their schedules/logs.
export const TABLES = {
  profiles: { owner: 'id', softDelete: false, updateOnly: true },
  medications: { owner: 'user_id', softDelete: true },
  med_schedules: { owner: 'user_id', softDelete: true },
  dose_logs: { owner: 'user_id', softDelete: true },
  health_readings: { owner: 'user_id', softDelete: true }
};
const TABLE_ORDER = Object.keys(TABLES);
const PAGE = 500;
const MAX_ATTEMPTS = 5;

// Postgres sends microseconds ("...:00.123456+00:00"); trim to milliseconds so
// every JS engine (including Hermes) parses it the same way.
export const toMs = (iso) => (iso ? Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1')) : 0);
const ms = toMs;

// Network/auth failures are retried later; anything else (e.g. a check
// constraint) is a bad row that would block the queue forever.
const isRetryable = (error) => {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return !error.code || msg.includes('fetch') || msg.includes('network') || msg.includes('timeout') ||
    error.code === 'PGRST301' || String(error.code).startsWith('08') || error.status >= 500;
};

export function createSyncEngine({ client, storage, userId, newId, now = () => new Date() }) {
  if (!userId) throw new Error('createSyncEngine: userId required');
  const key = (name) => `eh:${userId}:${name}`;

  const state = {
    tables: Object.fromEntries(TABLE_ORDER.map((t) => [t, { rows: {}, lastPull: null }])),
    outbox: {}, // "table:id" -> { table, id, attempts }
    lastSyncedAt: null,
    lastError: null,
    rejected: [], // changes the server refused (bad data); shown to the user, then cleared
    loaded: false
  };
  const listeners = new Set();
  let syncing = null;
  let timer = null;

  const emit = (table) => listeners.forEach((fn) => fn(table));

  async function persist(table) {
    if (table) await storage.setItem(key(table), JSON.stringify(state.tables[table]));
    await storage.setItem(key('outbox'), JSON.stringify(state.outbox));
    await storage.setItem(key('meta'), JSON.stringify({ lastSyncedAt: state.lastSyncedAt, rejected: state.rejected }));
  }

  async function load() {
    for (const t of TABLE_ORDER) {
      const raw = await storage.getItem(key(t));
      if (raw) state.tables[t] = JSON.parse(raw);
    }
    state.outbox = JSON.parse((await storage.getItem(key('outbox'))) || '{}');
    const meta = JSON.parse((await storage.getItem(key('meta'))) || '{}');
    state.lastSyncedAt = meta.lastSyncedAt || null;
    state.rejected = meta.rejected || [];
    state.loaded = true;
    emit(null);
  }

  // ---- reads -------------------------------------------------------------
  function getAll(table, { includeDeleted = false } = {}) {
    const rows = Object.values(state.tables[table].rows);
    return includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
  }
  const get = (table, id) => state.tables[table].rows[id] || null;

  // ---- writes ------------------------------------------------------------
  async function save(table, partial) {
    const cfg = TABLES[table];
    const ts = now().toISOString();
    const id = partial.id || (table === 'profiles' ? userId : newId());
    const prev = state.tables[table].rows[id];
    const row = {
      ...(prev || { created_at: ts }),
      ...partial,
      id,
      updated_at: ts
    };
    if (cfg.owner !== 'id') row[cfg.owner] = userId;
    state.tables[table].rows[id] = row;
    state.outbox[`${table}:${id}`] = { table, id, attempts: 0 };
    await persist(table);
    emit(table);
    scheduleSync();
    return row;
  }

  async function remove(table, id) {
    if (!TABLES[table].softDelete) throw new Error(`${table} rows cannot be deleted`);
    if (!get(table, id)) return null;
    return save(table, { id, deleted_at: now().toISOString() });
  }

  // ---- sync --------------------------------------------------------------
  const toServer = (row) => {
    const { server_updated_at, ...rest } = row; // server owns this column
    return rest;
  };

  async function flush() {
    const items = Object.values(state.outbox);
    for (const table of TABLE_ORDER) {
      const batch = items.filter((it) => it.table === table);
      if (!batch.length) continue;
      const rows = batch.map((it) => state.tables[table].rows[it.id]).filter(Boolean);
      const sentAt = Object.fromEntries(rows.map((r) => [r.id, r.updated_at]));

      // Write rows and get back what the server actually stored. If the server
      // kept a newer version (last-write-wins), we adopt it instead of showing
      // our losing edit forever.
      const send = async (list) => {
        if (TABLES[table].updateOnly) {
          const out = [];
          for (const r of list) {
            const { data, error } = await client.from(table).update(toServer(r)).eq('id', r.id).select();
            if (error) return { error };
            out.push(...(data || []));
          }
          return { data: out };
        }
        return client.from(table).upsert(list.map(toServer), { onConflict: 'id' }).select();
      };
      const adopt = (stored) => {
        for (const s of stored || []) {
          if (state.tables[table].rows[s.id]?.updated_at === sentAt[s.id]) {
            state.tables[table].rows[s.id] = s;
            delete state.outbox[`${table}:${s.id}`];
          }
        }
      };

      const { data: stored, error } = await send(rows);

      if (error) {
        if (isRetryable(error)) throw error; // offline etc.: keep everything, try later
        // Bad batch: retry rows one at a time so one bad row can't block the rest.
        for (const r of rows) {
          const { data: one, error: e1 } = await send([r]);
          const k = `${table}:${r.id}`;
          if (!e1) {
            adopt(one);
          } else if (isRetryable(e1)) {
            throw e1;
          } else if (state.outbox[k]) {
            state.outbox[k].attempts += 1;
            state.outbox[k].lastError = e1.message;
            if (state.outbox[k].attempts >= MAX_ATTEMPTS) {
              state.rejected.push({ table, id: r.id, row: r, message: e1.message, at: now().toISOString() });
              delete state.outbox[k];
            }
          }
        }
      } else {
        adopt(stored); // only rows not edited again while uploading
      }
      await persist(table);
      emit(table);
    }
  }

  async function pullTable(table) {
    const t = state.tables[table];
    const owner = TABLES[table].owner;
    let changed = false;
    for (;;) {
      let q = client.from(table).select('*').eq(owner, userId).order('server_updated_at', { ascending: true }).limit(PAGE);
      if (t.lastPull) q = q.gt('server_updated_at', t.lastPull);
      const { data, error } = await q;
      if (error) throw error;
      for (const remote of data) {
        const local = t.rows[remote.id];
        const pending = state.outbox[`${table}:${remote.id}`];
        if (pending && local && ms(local.updated_at) > ms(remote.updated_at)) continue; // our newer edit wins
        t.rows[remote.id] = remote;
        if (pending && local && ms(local.updated_at) <= ms(remote.updated_at)) delete state.outbox[`${table}:${remote.id}`];
        changed = true;
      }
      if (data.length) t.lastPull = data[data.length - 1].server_updated_at;
      if (data.length < PAGE) break;
    }
    if (changed) {
      await persist(table);
      emit(table);
    }
  }

  async function runSync() {
    try {
      await flush();
      for (const table of TABLE_ORDER) await pullTable(table);
      state.lastSyncedAt = now().toISOString();
      state.lastError = null;
      await persist(null);
      return { ok: true };
    } catch (error) {
      state.lastError = error.message || String(error);
      return { ok: false, error };
    } finally {
      emit(null);
    }
  }

  // One sync at a time; a request during a sync runs once more afterwards.
  let again = false;
  function sync() {
    if (syncing) {
      again = true;
      return syncing;
    }
    syncing = runSync().finally(() => {
      syncing = null;
      if (again) {
        again = false;
        sync();
      }
    });
    return syncing;
  }

  function scheduleSync(delay = 800) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      sync();
    }, delay);
  }

  function status() {
    return {
      loaded: state.loaded,
      pending: Object.keys(state.outbox).length,
      lastSyncedAt: state.lastSyncedAt,
      lastError: state.lastError,
      rejected: state.rejected,
      syncing: !!syncing
    };
  }

  // Call after showing the user which changes could not be saved.
  async function clearRejected() {
    state.rejected = [];
    await persist(null);
    emit(null);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  async function clear() {
    if (timer) clearTimeout(timer);
    for (const t of TABLE_ORDER) await storage.removeItem(key(t));
    await storage.removeItem(key('outbox'));
    await storage.removeItem(key('meta'));
  }

  return { load, getAll, get, save, remove, sync, scheduleSync, status, subscribe, clearRejected, clear };
}
