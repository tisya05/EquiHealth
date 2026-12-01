// Family / caregiver data. Unlike your own data (offline sync engine), a
// family member's data is read live from Supabase; access is enforced by the
// database rules (caregivers can only read, readings only if shared).
import { supabase } from '../../services/supabaseClient';

const DAY = 86400000;

// All links I'm part of, with the other person's name.
export async function fetchLinks(myId) {
  const { data: links, error } = await supabase
    .from('caregiver_links')
    .select('*')
    .or(`patient_id.eq.${myId},caregiver_id.eq.${myId}`)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const otherIds = Array.from(new Set(links.map((l) => (l.patient_id === myId ? l.caregiver_id : l.patient_id))));
  let names = {};
  if (otherIds.length) {
    const { data: profiles, error: pErr } = await supabase.from('profiles').select('id, display_name, timezone').in('id', otherIds);
    if (pErr) throw pErr;
    names = Object.fromEntries(profiles.map((p) => [p.id, p]));
  }
  return {
    caringFor: links.filter((l) => l.caregiver_id === myId).map((l) => ({ ...l, person: names[l.patient_id] || null })),
    myCaregivers: links.filter((l) => l.patient_id === myId).map((l) => ({ ...l, person: names[l.caregiver_id] || null }))
  };
}

export async function fetchActiveInvite(myId) {
  const { data, error } = await supabase
    .from('care_invites')
    .select('code, expires_at')
    .eq('patient_id', myId)
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data[0] || null;
}

export async function createInvite() {
  const { data, error } = await supabase.rpc('create_invite');
  if (error) throw error;
  return data[0];
}

export async function previewInvite(code) {
  const { data, error } = await supabase.rpc('preview_invite', { invite_code: code });
  if (error) throw error;
  return data[0] || null;
}

export async function acceptInvite(code) {
  const { data, error } = await supabase.rpc('accept_invite', { invite_code: code });
  if (error) throw error;
  return data;
}

export async function updateLink(id, fields) {
  const { error } = await supabase.from('caregiver_links').update(fields).eq('id', id);
  if (error) throw error;
}

export async function removeLink(id) {
  const { error } = await supabase.from('caregiver_links').delete().eq('id', id);
  if (error) throw error;
}

// Everything the caregiver view needs for one person.
export async function fetchPatientData(patientId) {
  const since = new Date(Date.now() - 2 * DAY).toISOString();
  const readingsSince = new Date(Date.now() - 31 * DAY).toISOString();
  const [meds, schedules, logs, readings] = await Promise.all([
    supabase.from('medications').select('*').eq('user_id', patientId).is('deleted_at', null),
    supabase.from('med_schedules').select('*').eq('user_id', patientId).is('deleted_at', null),
    supabase.from('dose_logs').select('*').eq('user_id', patientId).gte('scheduled_for', since),
    supabase.from('health_readings').select('*').eq('user_id', patientId).is('deleted_at', null).gte('measured_at', readingsSince)
  ]);
  for (const r of [meds, schedules, logs, readings]) if (r.error) throw r.error;
  return { medications: meds.data, schedules: schedules.data, logs: logs.data, readings: readings.data };
}

// Live updates while the caregiver has the screen open.
export function subscribeToPatient(patientId, onChange) {
  const channel = supabase.channel(`patient-${patientId}-${Date.now()}`);
  for (const table of ['dose_logs', 'medications', 'med_schedules', 'health_readings']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${patientId}` }, onChange);
  }
  channel.subscribe();
  return () => supabase.removeChannel(channel);
}
