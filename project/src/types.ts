export type League = 'Competitive' | 'Recreational' | 'Standard';
export type Gender = 'M' | 'F';
export type Availability = 'active' | 'injured' | 'out';

export interface Player {
  id: string;
  name: string;
  gender: string;
  skill: number;
  compete: number;
  grade?: string;
  availability?: 'active' | 'injured' | 'out';
  scheduledAbsences?: { id: string; date: string; reason: string }[];
  teammateVotes?: number;
  /** Schoology's unique student ID, set once via the roster import match tool. Admin-only -
   *  never shown in any student-facing view; the site's own shorthand display name (`name`)
   *  never changes because of this. */
  schoologyId?: string;
}

export interface LessonPlanItem {
  id: string;
  time: string;
  activity: string;
  details: string;
  /** Optional link to an activity in the unit's activity list (SyllabusData.activity_library). */
  activityId?: string;
}

export interface LessonPlan {
  linkedSyllabusDay?: number | null; 
  goals?: string;
  timeline: LessonPlanItem[];
  /** Linked dates normally show the unit day's shared plan (DayPlan.teacher_plan). true = this
   *  date keeps its own goals/timeline above instead, for a class that runs it differently. */
  detached?: boolean;
  /** This class only, this date only: adjustments on top of the shared plan. */
  classNote?: string;
  /** This class only: after-class log of how it actually went. */
  log?: string;
}

/** Teacher-only run-of-show stored on a unit day, shared by every class whose date links to
 *  that day (unit syllabi are already kept in sync across classes by their sport_type link). */
export interface SharedDayPlan {
  goals?: string;
  timeline: LessonPlanItem[];
}

export interface CalendarDay {
  fecha: string;
  ciclo: 'A' | 'B' | null;
  dia: number | null;
  status: string;
  note: string;
  manualOverride: boolean;
  unitName?: string;
  activity?: string;
  lessonPlan?: LessonPlan;
  /** Id of a Workout in the shared workout library assigned to this class date. */
  workoutId?: string;
}

export interface Exercise {
  id: string;
  name: string;
  category: string[];
  instructions?: string;
  gifUrl?: string;
  safetyCues?: string;
}

export type WorkoutStepType = 'work' | 'rest';

export interface WorkoutStep {
  exerciseId: string;
  duration: number;
  type: WorkoutStepType;
}

export interface WorkoutCircuit {
  circuitId: string;
  rounds: number;
  sequence: WorkoutStep[];
}

export type WorkoutMode = 'circuit' | 'stations';

export interface WorkoutStation {
  id: string;
  exerciseId: string;
  label?: string;
}

export interface Workout {
  id: string;
  workoutName: string;
  /** Missing/'circuit' = the original sequential timer (existing workouts keep working
   *  unchanged). 'stations' = small groups rotate between simultaneously-active stations
   *  on a shared clock, advanced manually by the teacher rather than automatically. */
  mode?: WorkoutMode;
  circuits: WorkoutCircuit[];
  stations?: WorkoutStation[];
  stationDuration?: number;
  /** Stations only: seconds for a recovery/rotate phase between stations. Unset/0 keeps the
   *  original manual-advance flow (one shared work timer, "Next Rotation" clicked by hand).
   *  Set it >0 and the timer auto-advances on its own - work, then this many seconds to
   *  recover and rotate, then straight into the next station's work phase - no clicking
   *  required mid-workout. */
  stationRestDuration?: number;
}

export interface WorkoutLibrary {
  exercises: Exercise[];
  workouts: Workout[];
}

export interface Team {
  id: number;
  name: string;
  league: League;
  players: Player[];
  logo_id?: string;
}

export interface TeamSet {
  id: string;
  name: string; 
  teams: Team[];
}

export interface Unit {
  unit_id: string;
  unit_name: string;
  sport_type: string;
  class_id: string;
  has_leagues: boolean;
  baseTeams: Team[];
  teamSets?: TeamSet[];
  /** Team-set group ids (see resolveMatchGroupId in standings.ts) whose standings have
   *  been explicitly closed out by the admin - locked read-only until unarchived. */
  archivedTeamSetIds?: string[];
  /** sport_type of another unit this one is a variant of (e.g. Backwards Soccer -> Soccer).
   *  Purely a navigation/grouping link - content and standings stay fully independent. */
  parentSportType?: string;
}

export type MatchType = 'standard' | 'minigame' | 'bracket' | 'solo' | 'merged';

export interface Match {
  id: number;
  match_type?: MatchType;
  team_set_id?: string;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  date_str: string;
  time: string;
  location: string;
  completed: boolean;
  round_name?: string;
  /** Mini-games only: how many times each team id has been awarded a win for this
   *  event - real, recomputable ground truth (like a score is for a standard match),
   *  not a bare counter. */
  awardedTeamCounts?: Record<number, number>;
  /** Solo events only: how many times each student has won within this one event - real,
   *  recomputable ground truth, same spirit as awardedTeamCounts. Lets one event represent
   *  several repeated rounds (e.g. Sally wins round 1 and 3, Luke wins round 2) instead of a
   *  separate match per round. Picked incrementally from the Scores tab as rounds finish, not
   *  required when the event is first scheduled. Empty/missing means not decided yet. Not tied
   *  to any team, so it's unaffected by roster changes. home_team doubles as a free-text event
   *  label here (e.g. "Game 1", "Round 2"). */
  winnerCounts?: Record<string, number>;
  /** @deprecated Superseded by winnerCounts (each id here counts as exactly one win) - kept
   *  only so events created before winnerCounts existed still read correctly; never written
   *  to by new code. Use the soloWinnerCounts() helper in standings.ts rather than reading
   *  either field directly. */
  winner_player_ids?: string[];
  /** Merged matches only: the constituent team ids combining to form each side - each of
   *  these teams gets the match's full score and a win/loss/tie credited to its own
   *  standings independently of the others. home_team/away_team are just free-text display
   *  labels here (default "Team A / Team B", freely renameable to anything, e.g. a combined
   *  mashup name) and never affect which teams get credit. */
  merged_home_team_ids?: number[];
  merged_away_team_ids?: number[];
  /** Mini-games only: optional groupings of 2+ of the event's teams into one combined side
   *  (e.g. two small teams merged into one bigger relay team) - same spirit as a merged
   *  standard match's constituent teams. Awarding the group a win credits every member team
   *  id in awardedTeamCounts at once. Any team not listed in a group still shows and awards
   *  on its own. */
  minigameGroups?: MinigameTeamGroup[];
}

export interface MinigameTeamGroup {
  id: string;
  name: string;
  teamIds: number[];
}

export interface StandingRow {
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  pd: number;
  pts: number;
}

export type Standings = Record<string, StandingRow>;

export interface ScheduleData {
  matches: Match[];
  standings: Standings;
}

export interface MediaImage {
  file: string;
  caption?: string;
}

export interface EquipmentItem {
  name: string;
  caption?: string;
  image_file?: string;
}

export interface Activity {
  name: string;
  overview?: string;
  rules?: string[];
  image?: MediaImage;
}

/** An activity written once in a unit and picked for any of its days. Students see it on each
 *  day it's picked for (DayPlan.activities is rebuilt from these - see unitActivities.ts). */
export interface UnitActivity {
  id: string;
  name: string;
  overview?: string;
  setup?: string;
  equipment?: string;
  rules?: string[];
  /** Progressions run in order, e.g. 1 hit, 2 hits, 3 hits, 3v3. */
  stages?: string[];
}

export interface KeyTerm {
  term: string;
  definition: string;
  image?: MediaImage;
}

export interface DayPlan {
  day: number;
  topic?: string;
  skills?: string;
  discussion?: string;
  activities?: Activity[];
  key_terms?: KeyTerm[]; 
  /** Teacher-only; never rendered on student pages. */
  teacher_plan?: SharedDayPlan;
  /** Ids of the unit's activities picked for this day. `activities` is rebuilt from these. */
  activity_ids?: string[];
}

export interface GlobalConnections {
  description?: string;
  highlights_video?: string;
  image?: MediaImage;
}

export interface SyllabusData {
  display_name: string;
  header_image?: string;
  setup_image?: MediaImage;
  equipment?: EquipmentItem[];
  rules?: string[];
  unit_plan?: DayPlan[];
  /** The unit's activities, written once and picked per day (DayPlan.activity_ids). */
  activity_library?: UnitActivity[];
  key_terms?: KeyTerm[]; 
  global_connections?: GlobalConnections;
  /** 3-5 rules the teacher stars for the student Quick Rules card and the projector rule card.
   *  Missing = the first few of `rules`. */
  quick_rules?: string[];
}

export type AttendanceStatus = 'present' | 'absent' | 'late';
export type AttendanceMap = Record<string, AttendanceStatus>;
export type GradeMap = Record<string, number>;

export type ScoreType =
  | 'present'
  | 'tardy'
  | 'excused'
  | 'zero'
  | 'bonus'
  | 'absent';

export interface InfractionEntry {
  categoryId: string;
  optionLabel: string;
  points: number;
}

export interface DailyLog {
  scoreType: ScoreType;
  bonusPoints: number;
  excusedReasons: string[];
  infractions: InfractionEntry[];
  warnings: string[];
  note?: string;
  notes?: string;
  deductions?: number;
  teammatePoints?: number;
}

export type DailyLogMap = Record<string, DailyLog>;

export interface QuarterHistory {
  earned: number;
  possible: number;
}

export type QuarterHistoryMap = Record<string, QuarterHistory>;

export interface FloorSpot {
  row: number;
  col: number;
  playerId?: string;
  blocked?: boolean;
}

export type FloorGrid = Record<string, FloorSpot>;

export type WinMap = Record<string, number>;
export type TeammatePointMap = Record<string, number>;

export interface DailyTeamSnapshot {
  baseTeamSetId: string; 
  teams: Team[];         
}

export interface UnitData {
  id: string;
  unit: Unit;
  schedule: ScheduleData;
  syllabus: SyllabusData;
  wins: WinMap;
  teammatePoints: TeammatePointMap;
  /** End-of-unit awards (MVP, Best Teammate...). Per class; shown on the student dashboard. */
  awards?: UnitAward[];
}

export interface UnitAward {
  id: string;
  title: string;
  emoji?: string;
  playerIds: string[];
  /** Optional team award instead of (or as well as) players, e.g. Champions. */
  teamName?: string;
  note?: string;
}

/** Teacher-only fitness testing. Lives only in the private class doc (toPublicClass drops it). */
export interface FitnessTest {
  id: string;
  name: string;
  /** Shown after each score, e.g. laps, reps, inches. 'time' scores are stored in seconds. */
  unit: string;
  higherIsBetter: boolean;
}

export interface FitnessSession {
  id: string;
  testId: string;
  date: string;
  scores: Record<string, number>;
}

export interface FitnessData {
  tests: FitnessTest[];
  sessions: FitnessSession[];
}

export interface ClassData {
  id: string;
  roster: Player[];
  logs: DailyLogMap;
  gradebook?: Record<string, DailyLogMap>;
  dailyTeams?: Record<string, DailyTeamSnapshot>;
  quarterHistory: QuarterHistoryMap;
  floorGrid: FloorGrid;
  units: UnitData[];
  activeUnitId: string;
  masterCalendar?: CalendarDay[];
  fitness?: FitnessData;
  /** Teacher-only notes on who works well together / apart. Private doc only (toPublicClass
   *  never copies it). `text` is the teacher's own words; the id lists are what team-building
   *  scripts follow. */
  teamNotes?: TeamNotes;
}

export interface TeamNotes {
  text: string;
  apart?: string[][];
  pairs?: string[][];
  groups?: string[][];
}

/** School-wide (not per-class) location + typical class time, used to forecast conditions for
 *  the actual PE period rather than just "right now". Set once by the admin. */
export interface SchoolSettings {
  locationQuery: string;
  lat: number;
  lon: number;
  classTime: string;
}

/** A single grading quarter - school-wide, not per-class, since both A Day and B Day
 *  sections share the same quarter dates (they just meet a different number of times,
 *  which the earned-over-possible math absorbs). startDate/endDate are 'YYYY-MM-DD'. */
export interface Quarter {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

export interface QuartersConfig {
  quarters: Quarter[];
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
  /** If this option is picked, the student submits right here - any later questions in the
   *  poll are skipped rather than required (e.g. picking "Move on" from football skips
   *  "same teams or new teams?" and "8v8 or 4v4?" entirely). */
  endsPoll?: boolean;
}

export interface PollQuestion {
  id: string;
  question: string;
  options: PollOption[];
}

/** A one-off poll the admin sends out as a direct link - one or more questions (e.g.
 *  "Keep playing football or move on?", "Same teams or new teams?", "8v8 or 4v4?"),
 *  answered together in one visit. Not tied to any class/unit - anyone with the link can
 *  vote once; only the admin's Polls tab ever shows the tallied results. */
export interface Poll {
  id: string;
  questions: PollQuestion[];
  createdAt: number;
  /** Number of students who have submitted this poll - tracked directly rather than derived
   *  by summing every option's votes, since one submission can touch up to one option per
   *  question and summing those would count that single vote several times over. */
  totalVotes?: number;
}

/** One submission's full set of answers, exactly as given together in one visit - lets the
 *  admin see e.g. "the submission that picked Team 1 also picked the Pistons", and (sorted by
 *  timestamp) which of two conflicting picks came in first. Written on every vote; only read
 *  back by the admin's Polls tab when it shows individual responses instead of the tally. */
export interface PollVoteRecord {
  voterToken: string;
  answers: { questionId: string; optionId: string }[];
  timestamp: number;
}