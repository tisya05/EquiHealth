import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../services/supabaseClient';
import { createSyncEngine } from '../sync/engine';
import { makeNewId } from '../sync/ids';
import { cancelDoseNotifications } from '../features/meds/reminders';
import { unregisterPushToken } from '../features/family/push';

const SessionContext = createContext(null);
const newId = makeNewId(() => Crypto.randomUUID());
const SYNC_EVERY_MS = 60000;

// Lets the Google sign-in browser hand control back to the app cleanly.
WebBrowser.maybeCompleteAuthSession();

// A stalled request must not leave the sign-in spinner running forever.
// Resolves to { data, error } like the Supabase calls, logging failures so
// they show in the Expo terminal.
const AUTH_TIMEOUT_MS = 20000;
async function withTimeout(promise, label) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(
      () => resolve({ data: {}, error: { name: 'AuthRetryableFetchError', message: `${label} timed out (network)` } }),
      AUTH_TIMEOUT_MS
    );
  });
  try {
    const res = await Promise.race([
      promise.catch((e) => ({ data: {}, error: { name: e?.name, message: e?.message || String(e) } })),
      timeout
    ]);
    if (res.error) console.warn(`[auth] ${label} failed:`, res.error.name, res.error.message, `(${process.env.EXPO_PUBLIC_SUPABASE_URL || 'no Supabase URL set'})`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Which sign-in providers the Supabase project has switched on.
async function fetchEnabledProviders() {
  try {
    const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`;
    const res = await fetch(url, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY } });
    const json = await res.json();
    return { google: !!json?.external?.google };
  } catch {
    return { google: false };
  }
}

// Owns the Supabase session and, while signed in, the offline sync engine.
// Syncs on sign-in, when the app comes to the foreground, when the network
// comes back, every minute while open, and shortly after each local change.
export function SessionProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [engine, setEngine] = useState(null);
  const [version, setVersion] = useState(0);
  const [online, setOnline] = useState(true);
  const [providers, setProviders] = useState({ google: false });
  const engineRef = useRef(null);
  const userId = session?.user?.id || null;

  useEffect(() => {
    fetchEnabledProviders().then(setProviders);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next || null));
    return () => data.subscription.unsubscribe();
  }, []);

  // One engine per signed-in user.
  useEffect(() => {
    if (!userId) {
      engineRef.current = null;
      setEngine(null);
      return undefined;
    }
    const e = createSyncEngine({ client: supabase, storage: AsyncStorage, userId, newId });
    engineRef.current = e;
    const unsubscribe = e.subscribe(() => setVersion((v) => v + 1));
    let cancelled = false;
    e.load().then(() => {
      if (cancelled) return;
      setEngine(e);
      e.sync();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId]);

  // Foreground / background: token refresh + sync on resume.
  useEffect(() => {
    const onChange = (stateName) => {
      if (stateName === 'active') {
        supabase.auth.startAutoRefresh();
        engineRef.current?.sync();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    };
    onChange(AppState.currentState);
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  // Network back -> sync.
  useEffect(() => {
    return NetInfo.addEventListener((s) => {
      const isOnline = !!s.isConnected && s.isInternetReachable !== false;
      setOnline(isOnline);
      if (isOnline) engineRef.current?.sync();
    });
  }, []);

  // Periodic sync while open.
  useEffect(() => {
    const id = setInterval(() => {
      if (AppState.currentState === 'active') engineRef.current?.sync();
    }, SYNC_EVERY_MS);
    return () => clearInterval(id);
  }, []);

  const signInWithEmail = useCallback(async (email, password) => {
    const { error } = await withTimeout(supabase.auth.signInWithPassword({ email: email.trim(), password }), 'sign in');
    return { error };
  }, []);

  const signUpWithEmail = useCallback(async (email, password, fullName) => {
    const { data, error } = await withTimeout(
      supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: (fullName || '').trim() } }
      }),
      'sign up'
    );
    // No session back = the project requires email confirmation first.
    return { error, needsConfirmation: !error && !data.session };
  }, []);

  // Browser-based Google sign-in through Supabase. Needs only the Google
  // provider switched on in the Supabase dashboard (no keys in the app).
  const signInWithGoogle = useCallback(async () => {
    const redirectTo = Linking.createURL('auth-callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true }
    });
    if (error) return { error };
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return { cancelled: true };
    const url = new URL(result.url);
    const errDesc = url.searchParams.get('error_description');
    if (errDesc) return { error: { message: errDesc } };
    const code = url.searchParams.get('code');
    if (!code) return { error: { message: 'No sign-in code returned' } };
    const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
    return { error: exErr };
  }, []);

  const resendConfirmation = useCallback(async (email) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    return { error };
  }, []);

  // Signing out wipes this user's data from the phone. If changes haven't
  // uploaded yet we try once more and report them unless `force` is set.
  const signOut = useCallback(async ({ force = false } = {}) => {
    const e = engineRef.current;
    if (e) {
      await e.sync();
      const pending = e.status().pending;
      if (pending && !force) return { pending };
      await e.clear();
    }
    await cancelDoseNotifications().catch(() => {});
    await unregisterPushToken().catch(() => {});
    await supabase.auth.signOut({ scope: 'local' });
    return { pending: 0 };
  }, []);

  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return { error };
    await engineRef.current?.clear();
    await cancelDoseNotifications().catch(() => {});
    await supabase.auth.signOut({ scope: 'local' });
    return {};
  }, []);

  const value = useMemo(
    () => ({
      ready: session !== undefined,
      session,
      authUser: session?.user || null,
      engine,
      version,
      online,
      syncStatus: engine ? engine.status() : null,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      googleEnabled: providers.google,
      resendConfirmation,
      signOut,
      deleteAccount
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, engine, version, online, providers]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

// Live rows of one synced table (re-renders when they change).
export function useTable(table) {
  const { engine, version } = useSession();
  return useMemo(() => (engine ? engine.getAll(table) : []), [engine, version, table]);
}

export function useProfile() {
  const { engine, version, authUser } = useSession();
  return useMemo(() => (engine && authUser ? engine.get('profiles', authUser.id) : null), [engine, version, authUser]);
}
