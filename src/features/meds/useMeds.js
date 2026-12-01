import { useEffect, useMemo, useState } from 'react';
import { useSession, useTable } from '../../context/SessionContext';
import { doseLogId } from '../../sync/ids';
import { DEFAULT_GRACE_MINUTES, dosesForDay, groupByPart } from './doses';

// Re-render every minute so "due" turns into "not marked yet" on time.
export function useMinuteTick() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function useMedicines() {
  const medications = useTable('medications');
  const schedules = useTable('med_schedules');
  return useMemo(() => {
    const byMed = new Map();
    for (const s of schedules) {
      if (!byMed.has(s.medication_id)) byMed.set(s.medication_id, []);
      byMed.get(s.medication_id).push(s);
    }
    return medications
      .map((m) => ({ ...m, schedules: (byMed.get(m.id) || []).sort((a, b) => String(a.time_of_day).localeCompare(String(b.time_of_day))) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [medications, schedules]);
}

export function useTodayDoses({ graceMinutes = DEFAULT_GRACE_MINUTES } = {}) {
  const { engine, version } = useSession();
  const now = useMinuteTick();
  return useMemo(() => {
    if (!engine) return { doses: [], groups: [], taken: 0, total: 0 };
    const doses = dosesForDay({
      medications: engine.getAll('medications'),
      schedules: engine.getAll('med_schedules'),
      logs: engine.getAll('dose_logs'),
      now,
      graceMinutes,
      doseId: doseLogId
    });
    return {
      doses,
      groups: groupByPart(doses),
      taken: doses.filter((d) => d.status === 'taken').length,
      total: doses.length
    };
  }, [engine, version, now, graceMinutes]);
}
