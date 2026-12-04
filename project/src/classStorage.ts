import type { ClassData, Player, Team, UnitData, DailyTeamSnapshot } from './types';

/** How a player is stored inside a team: just enough to find them in the roster again. The
 *  roster is the single source of truth for ratings, availability and so on, so team copies
 *  don't need (and shouldn't drift from) the rest. */
type StoredTeamPlayer = Pick<Player, 'id' | 'name'>;

const slimPlayer = (p: Player): StoredTeamPlayer => ({ id: p.id, name: p.name });

const slimTeams = (teams: Team[] | undefined): Team[] | undefined =>
  teams?.map((t) => ({ ...t, players: (t.players || []).map(slimPlayer) as Player[] }));

const hydrateTeams = (teams: Team[] | undefined, byId: Map<string, Player>): Team[] | undefined =>
  teams?.map((t) => ({ ...t, players: (t.players || []).map((p) => byId.get(p.id) || p) }));

function mapUnitTeams(u: UnitData, fn: (teams: Team[] | undefined) => Team[] | undefined): UnitData {
  return {
    ...u,
    unit: {
      ...u.unit,
      baseTeams: fn(u.unit.baseTeams) || [],
      teamSets: u.unit.teamSets?.map((ts) => ({ ...ts, teams: fn(ts.teams) || [] })),
    },
  };
}

function mapDailyTeams(
  daily: Record<string, DailyTeamSnapshot> | undefined,
  fn: (teams: Team[] | undefined) => Team[] | undefined,
): Record<string, DailyTeamSnapshot> | undefined {
  if (!daily) return daily;
  return Object.fromEntries(Object.entries(daily).map(([date, snap]) => [date, { ...snap, teams: fn(snap.teams) || [] }]));
}

/** Class as written to Firestore: team rosters reduced to {id, name}. Keeps each class
 *  document well under Firestore's 1 MB limit (full player copies in every day's teams were
 *  the biggest share of it). */
export function toStoredClass(c: ClassData): ClassData {
  return {
    ...c,
    units: (c.units || []).map((u) => mapUnitTeams(u, slimTeams)),
    dailyTeams: mapDailyTeams(c.dailyTeams, slimTeams),
  };
}

/** Inverse of toStoredClass: fills team players back in from the current roster. Works on
 *  older documents too (full copies just get replaced by the roster's current version). */
export function hydrateClass(c: ClassData): ClassData {
  const byId = new Map((c.roster || []).map((p) => [p.id, p]));
  const fill = (teams: Team[] | undefined) => hydrateTeams(teams, byId);
  return {
    ...c,
    units: (c.units || []).map((u) => mapUnitTeams(u, fill)),
    dailyTeams: mapDailyTeams(c.dailyTeams, fill),
  };
}

/** Student-safe copy of a class for the public `pe_public` collection: names and teams,
 *  schedules, syllabi and the calendar - no ratings, grades, behavior logs, teacher notes or
 *  lesson plans. Student pages read only this. */
export function toPublicClass(c: ClassData): ClassData {
  const roster = (c.roster || []).map((p) => ({ id: p.id, name: p.name, availability: p.availability })) as Player[];
  return {
    id: c.id,
    roster,
    logs: {},
    gradebook: {},
    quarterHistory: {},
    floorGrid: {},
    activeUnitId: c.activeUnitId,
    units: (c.units || []).map((u) => {
      const slim = mapUnitTeams(u, slimTeams);
      return {
        ...slim,
        teammatePoints: {},
        syllabus: {
          ...u.syllabus,
          unit_plan: u.syllabus?.unit_plan?.map(({ teacher_plan: _teacherPlan, ...day }) => day),
        },
      };
    }),
    dailyTeams: mapDailyTeams(c.dailyTeams, slimTeams),
    masterCalendar: (c.masterCalendar || []).map(({ lessonPlan: _lessonPlan, ...day }) => day),
  };
}
