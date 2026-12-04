import type { Activity, DayPlan, SyllabusData, UnitActivity } from './types';

export const newActivityId = () => `act_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

/** The student-facing form of a unit activity: setup, equipment and stages are folded into the
 *  rules list so every student page (including older builds of the site) shows them. */
export function toStudentActivity(a: UnitActivity): Activity {
  const rules = [
    ...(a.setup ? [`Setup: ${a.setup}`] : []),
    ...(a.equipment ? [`Equipment: ${a.equipment}`] : []),
    ...(a.rules || []),
    ...(a.stages || []).map((s, i) => `Stage ${i + 1}: ${s}`),
  ].filter((r) => r.trim() !== '');
  return { name: a.name, overview: a.overview, rules };
}

/** Older units stored each day's activities as plain text. Moves them into the unit's activity
 *  list (with ids derived from day and position, so every class's copy gets the same ids) and
 *  points each day at them. A no-op once a unit has an activity list. */
export function migrateUnitActivities(s: SyllabusData): SyllabusData {
  if (s.activity_library || !s.unit_plan?.some((d) => d.activities?.length)) return s;
  const library: UnitActivity[] = [];
  const unit_plan = s.unit_plan.map((d) => {
    const ids = (d.activities || []).filter((a) => a.name).map((a, i) => {
      const id = `act_d${d.day}_${i}`;
      library.push({ id, name: a.name, overview: a.overview, rules: a.rules });
      return id;
    });
    return { ...d, activity_ids: ids };
  });
  return { ...s, activity_library: library, unit_plan };
}

/** Rebuilds each day's student-facing `activities` from its picked activity ids. Days that
 *  were never pointed at the activity list keep whatever they had. */
export function syncDayActivities(s: SyllabusData): SyllabusData {
  const byId = new Map((s.activity_library || []).map((a) => [a.id, a]));
  return {
    ...s,
    unit_plan: s.unit_plan?.map((d): DayPlan => d.activity_ids
      ? { ...d, activities: d.activity_ids.map((id) => byId.get(id)).filter((a): a is UnitActivity => !!a).map(toStudentActivity) }
      : d),
  };
}

/** Adds (or removes) an activity id on one day, then rebuilds the student view. */
export function setDayActivity(s: SyllabusData, day: number, activityId: string, picked: boolean): SyllabusData {
  return syncDayActivities({
    ...s,
    unit_plan: s.unit_plan?.map((d) => {
      if (d.day !== day) return d;
      const ids = d.activity_ids || [];
      const next = picked ? (ids.includes(activityId) ? ids : [...ids, activityId]) : ids.filter((id) => id !== activityId);
      return { ...d, activity_ids: next };
    }),
  });
}
