// Where the medicine form saves. Your own medicines go through the offline
// sync engine; a caregiver editing a family member's medicines (with the
// patient's "Can change my medicines" permission) writes to Supabase directly,
// and the patient's phone picks the change up on its next sync.
import * as Crypto from 'expo-crypto';
import { supabase } from '../../services/supabaseClient';

export function ownMedStore(engine) {
  return {
    saveMedication: (row) => engine.save('medications', row),
    saveSchedule: (row) => engine.save('med_schedules', row),
    removeSchedule: (id) => engine.remove('med_schedules', id),
    removeMedication: (id) => engine.remove('medications', id)
  };
}

export function caregiverMedStore(patientId) {
  const write = async (table, row) => {
    const full = { ...row, id: row.id || Crypto.randomUUID(), user_id: patientId, updated_at: new Date().toISOString() };
    const { error } = await supabase.from(table).upsert(full, { onConflict: 'id' });
    if (error) throw error;
    return full;
  };
  const softDelete = async (table, id) => {
    const ts = new Date().toISOString();
    const { error } = await supabase.from(table).update({ deleted_at: ts, updated_at: ts }).eq('id', id);
    if (error) throw error;
  };
  return {
    saveMedication: (row) => write('medications', row),
    saveSchedule: (row) => write('med_schedules', row),
    removeSchedule: (id) => softDelete('med_schedules', id),
    removeMedication: (id) => softDelete('medications', id)
  };
}
