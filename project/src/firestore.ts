import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteField,
  onSnapshot,
  runTransaction,
  collection,
  query,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { toStoredClass, hydrateClass, toPublicClass } from './classStorage';
import type { ClassData, DailyLogMap, WorkoutLibrary, SchoolSettings, Poll, PollVoteRecord, QuartersConfig } from './types';
import { initialClasses } from './data';
import { seedExercises, seedWorkouts } from './workoutSeedData';
import { centralDb } from './firebase';
const CLASSES_COLLECTION = 'pe_classes';
const PUBLIC_CLASSES_COLLECTION = 'pe_public';
/** Subcollection of each pe_classes doc holding the gradebook, one document per class day
 *  ({ logs: { playerId: DailyLog } }). Keeps grades out of the class document, which would
 *  otherwise outgrow Firestore's 1 MB limit over a school year. */
const GRADEBOOK_SUBCOLLECTION = 'gradebook';
const ADMINS_COLLECTION = 'pe_admins';
const META_DOC = 'app_meta';
const WORKOUT_LIBRARY_COLLECTION = 'pe_workout_library';
const WORKOUT_LIBRARY_DOC = 'data';
const SETTINGS_COLLECTION = 'pe_settings';
const SCHOOL_SETTINGS_DOC = 'school';
const QUARTERS_DOC = 'quarters';
const VOTES_COLLECTION = 'pe_teammate_votes';
const POLLS_COLLECTION = 'pe_poll_data';
const POLLS_DOC = 'data';
const POLL_VOTES_COLLECTION = 'pe_poll_votes';

export interface AppMeta {
  classIds: string[];
}

export async function loadAppMeta(): Promise<AppMeta> {
  try {
    const ref = doc(db, CLASSES_COLLECTION, META_DOC);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as AppMeta;
    }
  } catch {
    // Students can't read pe_classes; they fall back to the built-in class list.
  }
  return { classIds: initialClasses.map((c) => c.id) };
}

/** True when the signed-in user has a pe_admins/{uid} document. */
export async function checkIsAdmin(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, ADMINS_COLLECTION, uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureInitialData(): Promise<void> {
  const meta = await loadAppMeta();
  if (meta.classIds.length === 0) return;

  for (const classId of meta.classIds) {
    const ref = doc(db, CLASSES_COLLECTION, classId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const seed = initialClasses.find((c) => c.id === classId);
      if (seed) {
        await setDoc(ref, stripUndefined(seed));
      }
    }
  }
}

/** Last version of each top-level field known to be in Firestore, per class, as JSON. Lets
 *  saveClass write only the fields that actually changed, so two open tabs/devices editing
 *  different things (say attendance on one, the calendar on another) don't wipe each other. */
const lastStoredFields = new Map<string, Record<string, string>>();

function rememberStored(classId: string, stored: Record<string, unknown>) {
  lastStoredFields.set(classId, Object.fromEntries(Object.entries(stored).map(([k, v]) => [k, JSON.stringify(v)])));
}

/** Last version of each gradebook day known to be in Firestore, per class, as JSON. */
const lastStoredGradebook = new Map<string, Map<string, string>>();

/** Live class data. Admins (source 'private') get the full pe_classes documents plus their
 *  gradebook subcollections; everyone else gets the student-safe pe_public copies.
 *
 *  While a class document still has the old top-level `gradebook` field (written by older
 *  versions of the app), its days win over the subcollection, so grades entered on an older
 *  version are never hidden. Once that field is migrated away, the subcollection is the only
 *  source. */
export function subscribeToClasses(
  classIds: string[],
  onUpdate: (classes: ClassData[]) => void,
  source: 'private' | 'public' = 'private',
): () => void {
  const unsubscribers: (() => void)[] = [];
  const classDataMap = new Map<string, ClassData>();
  const gradebookMap = new Map<string, Record<string, DailyLogMap>>();
  const collectionName = source === 'private' ? CLASSES_COLLECTION : PUBLIC_CLASSES_COLLECTION;

  const emit = () => {
    const out: ClassData[] = [];
    for (const classId of classIds) {
      const c = classDataMap.get(classId);
      if (!c) continue;
      if (source === 'private') {
        const days = gradebookMap.get(classId);
        if (!days) continue; // wait for the gradebook so a save can't start from a partial one
        out.push({ ...c, gradebook: { ...days, ...(c.gradebook || {}) } });
      } else {
        out.push(c);
      }
    }
    onUpdate(out);
  };

  classIds.forEach((classId) => {
    const ref = doc(db, collectionName, classId);
    const unsub = onSnapshot(ref, (snap) => {
      if (snap.exists()) {
        const raw = snap.data() as ClassData;
        if (source === 'private') rememberStored(classId, raw as unknown as Record<string, unknown>);
        classDataMap.set(classId, hydrateClass(raw));
      } else if (source === 'private') {
        const seed = initialClasses.find((c) => c.id === classId);
        if (seed) {
          classDataMap.set(classId, seed);
          void setDoc(ref, stripUndefined(seed));
        }
      }
      emit();
    }, (err) => console.error(`Class subscription failed (${collectionName}/${classId}):`, err));
    unsubscribers.push(unsub);

    if (source === 'private') {
      const gbRef = collection(db, CLASSES_COLLECTION, classId, GRADEBOOK_SUBCOLLECTION);
      const unsubGb = onSnapshot(gbRef, (snap) => {
        const days: Record<string, DailyLogMap> = {};
        const known = new Map<string, string>();
        snap.forEach((d) => {
          const logs = ((d.data() as { logs?: DailyLogMap }).logs) || {};
          days[d.id] = logs;
          known.set(d.id, JSON.stringify(logs));
        });
        gradebookMap.set(classId, days);
        lastStoredGradebook.set(classId, known);
        emit();
      }, (err) => console.error(`Gradebook subscription failed (${classId}):`, err));
      unsubscribers.push(unsubGb);
    }
  });

  return () => unsubscribers.forEach((u) => u());
}

/** Saves a class (admin only): the gradebook days that changed (to the gradebook
 *  subcollection), only the changed top-level fields of the private document, then the
 *  student-safe public copy. */
export async function saveClass(classData: ClassData): Promise<void> {
  const ref = doc(db, CLASSES_COLLECTION, classData.id);
  const { gradebook = {}, ...rest } = classData;

  const knownDays = lastStoredGradebook.get(classData.id) || new Map<string, string>();
  const nextKnown = new Map(knownDays);
  const dayWrites: Promise<void>[] = [];
  for (const [date, logs] of Object.entries(gradebook)) {
    const cleaned = stripUndefined(logs || {});
    const json = JSON.stringify(cleaned);
    if (knownDays.get(date) === json) continue;
    nextKnown.set(date, json);
    dayWrites.push(setDoc(doc(db, CLASSES_COLLECTION, classData.id, GRADEBOOK_SUBCOLLECTION, date), { logs: cleaned }));
  }
  await Promise.all(dayWrites);
  lastStoredGradebook.set(classData.id, nextKnown);

  const previous = lastStoredFields.get(classData.id);
  // Keep the old top-level field in step only while it still exists, so older versions of
  // the app (which read only that field) keep seeing every grade until it's migrated away.
  const keepLegacyField = !!previous && 'gradebook' in previous;
  const stored = stripUndefined(toStoredClass(
    keepLegacyField ? classData : ({ ...rest } as ClassData),
  )) as Record<string, unknown>;

  if (!previous) {
    await updateDoc(ref, stored as Record<string, never>).catch(() => setDoc(ref, stored));
  } else {
    const changed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(stored)) {
      if (previous[key] !== JSON.stringify(value)) changed[key] = value;
    }
    for (const key of Object.keys(previous)) {
      if (!(key in stored)) changed[key] = deleteField();
    }
    if (Object.keys(changed).length > 0) await updateDoc(ref, changed as Record<string, never>);
  }
  rememberStored(classData.id, stored);

  await setDoc(doc(db, PUBLIC_CLASSES_COLLECTION, classData.id), stripUndefined(toPublicClass(classData)));
}

/** Student-safe class list (pe_public) for the vote page. */
export async function loadAllClasses(): Promise<ClassData[]> {
  const meta = await loadAppMeta();
  const result: ClassData[] = [];
  for (const classId of meta.classIds) {
    const ref = doc(db, PUBLIC_CLASSES_COLLECTION, classId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      result.push(hydrateClass(snap.data() as ClassData));
    }
  }
  return result;
}
export async function fetchCentralCalendar() {
  try {
    const docRef = doc(centralDb, 'config', 'academic_year_2026_2027');
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      const data = docSnap.data();
      const centralDays = data.map || []; 
      
      // Format the data to perfectly match your PE app's CalendarDay interface
      return centralDays.map((day: any) => ({
        fecha: day.fecha,
        ciclo: day.ciclo,
        dia: day.dia,
        status: day.status,
        note: day.note,
        manualOverride: day.manualOverride,
        unitName: "",
        activity: ""
      }));
    }
    return [];
  } catch (error) {
    console.error("Error fetching central calendar:", error);
    return [];
  }
}
export function subscribeToWorkoutLibrary(
  onUpdate: (library: WorkoutLibrary) => void,
): () => void {
  const ref = doc(db, WORKOUT_LIBRARY_COLLECTION, WORKOUT_LIBRARY_DOC);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      onUpdate(snap.data() as WorkoutLibrary);
    } else {
      const seed: WorkoutLibrary = { exercises: seedExercises, workouts: seedWorkouts };
      onUpdate(seed);
      setDoc(ref, stripUndefined(seed)).catch(() => {}); // only an admin can seed it
    }
  });
}

export async function saveWorkoutLibrary(library: WorkoutLibrary): Promise<void> {
  const ref = doc(db, WORKOUT_LIBRARY_COLLECTION, WORKOUT_LIBRARY_DOC);
  await setDoc(ref, stripUndefined(library));
}

export function subscribeToSchoolSettings(
  onUpdate: (settings: SchoolSettings | null) => void,
): () => void {
  const ref = doc(db, SETTINGS_COLLECTION, SCHOOL_SETTINGS_DOC);
  return onSnapshot(ref, (snap) => {
    onUpdate(snap.exists() ? (snap.data() as SchoolSettings) : null);
  });
}

export async function saveSchoolSettings(settings: SchoolSettings): Promise<void> {
  const ref = doc(db, SETTINGS_COLLECTION, SCHOOL_SETTINGS_DOC);
  await setDoc(ref, stripUndefined(settings));
}

/** Quarter dates are school-wide, shared by both A Day and B Day classes, same single-doc
 *  shape as school settings. */
export function subscribeToQuarters(onUpdate: (config: QuartersConfig) => void): () => void {
  const ref = doc(db, SETTINGS_COLLECTION, QUARTERS_DOC);
  return onSnapshot(ref, (snap) => {
    onUpdate(snap.exists() ? (snap.data() as QuartersConfig) : { quarters: [] });
  });
}

export async function saveQuarters(config: QuartersConfig): Promise<void> {
  const ref = doc(db, SETTINGS_COLLECTION, QUARTERS_DOC);
  await setDoc(ref, stripUndefined(config));
}

export type VoteResult = 'ok' | 'already_voted';

/** True when Firestore refused a write because of security rules (here: the vote document
 *  already exists, since rules only allow creating a vote, never overwriting one). */
function isPermissionDenied(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'permission-denied';
}

/** One teammate vote, keyed by classId_unitId_voterId so a repeat submission for the same
 *  voter/unit is rejected rather than counted twice - the lockout is enforced by Firestore's
 *  rules (create-only), so switching devices can't get around it. Students only write the vote
 *  itself; the teacher's app adds it to the class's teammate points (tallyTeammateVotes). */
export async function submitTeammateVote(
  classId: string,
  unitId: string,
  voterId: string,
  votedForId: string,
): Promise<VoteResult> {
  const voteRef = doc(db, VOTES_COLLECTION, `${classId}_${unitId}_${voterId}`);
  try {
    if ((await getDoc(voteRef)).exists()) return 'already_voted';
  } catch {
    // Students can't read votes once rules are locked down; the create below still guards.
  }
  try {
    await setDoc(voteRef, { classId, unitId, voterId, votedForId, timestamp: Date.now(), counted: false });
    return 'ok';
  } catch (err) {
    if (isPermissionDenied(err)) return 'already_voted';
    throw err;
  }
}

export interface PendingTeammateVote {
  id: string;
  classId: string;
  unitId: string;
  votedForId: string;
}

/** Admin only: live feed of teammate votes not yet added to teammate points. */
export function subscribeToUncountedTeammateVotes(onVotes: (votes: PendingTeammateVote[]) => void): () => void {
  const q = query(collection(db, VOTES_COLLECTION), where('counted', '==', false));
  return onSnapshot(q, (snap) => {
    onVotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PendingTeammateVote, 'id'>) })));
  }, (err) => console.error('Teammate vote feed failed:', err));
}

/** Admin only: marks a vote counted, exactly once even with several tabs open. Resolves true
 *  only for the caller that flipped it, who then adds the point. */
export async function claimTeammateVote(voteId: string): Promise<boolean> {
  const ref = doc(db, VOTES_COLLECTION, voteId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().counted !== false) return false;
    tx.update(ref, { counted: true });
    return true;
  });
}

/** Polls created before a poll could hold several questions stored one {question, options}
 *  directly instead of {questions: [...]} - those are dropped on load (not converted; they're
 *  throwaway test data) so poll.questions is never undefined for what's left. */
function dropLegacyPolls(raw: Poll[]): Poll[] {
  return raw.filter((p) => Array.isArray(p?.questions));
}

/** Polls voted on before totalVotes existed have no such field yet. Every voter always
 *  answers the first question (skip logic only ever skips later ones), so that question's
 *  option tally is a reliable stand-in for how many people actually voted - used here so a
 *  poll with real history doesn't silently reset its count to 0/1 the moment this ships. */
export function effectiveTotalVotes(p: Poll): number {
  if (typeof p.totalVotes === 'number') return p.totalVotes;
  return p.questions[0]?.options.reduce((s, o) => s + o.votes, 0) ?? 0;
}

/** Live feed of every poll for the admin's Polls tab, same single-shared-doc shape as the
 *  workout library - the admin's own edits (creating a poll) go through local state first
 *  and get debounce-saved back here, same pattern as handleSaveWorkout, so creating a poll
 *  feels instant even if the write to Firestore itself is slow or briefly offline. */
export function subscribeToPolls(onUpdate: (polls: Poll[]) => void): () => void {
  const ref = doc(db, POLLS_COLLECTION, POLLS_DOC);
  return onSnapshot(ref, (snap) => {
    const raw = snap.exists() ? (snap.data() as { polls: Poll[] }).polls || [] : [];
    onUpdate(dropLegacyPolls(raw));
  });
}

export async function savePolls(polls: Poll[]): Promise<void> {
  const ref = doc(db, POLLS_COLLECTION, POLLS_DOC);
  await setDoc(ref, stripUndefined({ polls }));
}

/** One-time read for the student-facing link page - it doesn't need live updates, just a
 *  consistent snapshot of every poll's question/options to find the one it links to
 *  (mirrors loadAllClasses). */
export async function loadPolls(): Promise<Poll[]> {
  const ref = doc(db, POLLS_COLLECTION, POLLS_DOC);
  const snap = await getDoc(ref);
  const raw = snap.exists() ? (snap.data() as { polls: Poll[] }).polls || [] : [];
  return dropLegacyPolls(raw);
}

/** One vote, keyed by pollId_voterToken so a repeat submission from the same browser is
 *  rejected rather than counted twice (rules make votes create-only). answers covers every
 *  question in the poll. The teacher's app adds it to the poll's counts (tallyPollVote). */
export async function submitPollVote(
  pollId: string,
  answers: { questionId: string; optionId: string }[],
  voterToken: string,
): Promise<VoteResult> {
  const voteRef = doc(db, POLL_VOTES_COLLECTION, `${pollId}_${voterToken}`);
  try {
    if ((await getDoc(voteRef)).exists()) return 'already_voted';
  } catch {
    // Not readable by students once rules are locked down; the create below still guards.
  }
  try {
    await setDoc(voteRef, { pollId, voterToken, answers, timestamp: Date.now(), counted: false });
    return 'ok';
  } catch (err) {
    if (isPermissionDenied(err)) return 'already_voted';
    throw err;
  }
}

/** Admin only: ids of poll votes not yet added to their poll's counts. */
export function subscribeToUncountedPollVotes(onVotes: (voteIds: string[]) => void): () => void {
  const q = query(collection(db, POLL_VOTES_COLLECTION), where('counted', '==', false));
  return onSnapshot(q, (snap) => onVotes(snap.docs.map((d) => d.id)),
    (err) => console.error('Poll vote feed failed:', err));
}

/** Admin only: adds one vote to its poll's counts and marks it counted, in one transaction so
 *  it's counted exactly once. */
export async function tallyPollVote(voteId: string): Promise<void> {
  const voteRef = doc(db, POLL_VOTES_COLLECTION, voteId);
  const pollsRef = doc(db, POLLS_COLLECTION, POLLS_DOC);
  await runTransaction(db, async (tx) => {
    const voteSnap = await tx.get(voteRef);
    if (!voteSnap.exists() || voteSnap.data().counted !== false) return;
    const { pollId, answers } = voteSnap.data() as { pollId: string; answers: { questionId: string; optionId: string }[] };
    const pollsSnap = await tx.get(pollsRef);
    if (pollsSnap.exists()) {
      const data = pollsSnap.data() as { polls: Poll[] };
      const polls = dropLegacyPolls(data.polls).map((p) => {
        if (p.id !== pollId) return p;
        return {
          ...p,
          totalVotes: effectiveTotalVotes(p) + 1,
          questions: p.questions.map((q) => {
            const answer = answers.find((a) => a.questionId === q.id);
            if (!answer) return q;
            return { ...q, options: q.options.map((o) => (o.id === answer.optionId ? { ...o, votes: o.votes + 1 } : o)) };
          }),
        };
      });
      tx.update(pollsRef, { polls });
    }
    tx.update(voteRef, { counted: true });
  });
}

/** Every individual submission for one poll, each with its full set of answers exactly as
 *  given together in one visit, sorted earliest-first - lets the admin see which answers
 *  belong to the same respondent, and (by their order here) who submitted a conflicting
 *  pick first. Written on every vote already; this is the first thing that reads it back. */
export function subscribeToPollVotes(pollId: string, onUpdate: (votes: PollVoteRecord[]) => void): () => void {
  const q = query(collection(db, POLL_VOTES_COLLECTION), where('pollId', '==', pollId));
  return onSnapshot(q, (snap) => {
    const votes = snap.docs.map((d) => d.data() as PollVoteRecord);
    votes.sort((a, b) => a.timestamp - b.timestamp);
    onUpdate(votes);
  });
}

function stripUndefined(obj: unknown): unknown {
  return JSON.parse(JSON.stringify(obj));
}

/** Soundboard buttons the teacher uploaded (pe_settings/soundboard). Clips live in Storage
 *  under sounds/. Built-in sounds are code, not stored. */
export interface SoundboardClip { id: string; name: string; emoji?: string; color: string; url: string; path: string }
export interface SoundboardConfig { clips: SoundboardClip[]; hiddenBuiltIns?: string[] }

export function subscribeToSoundboard(onUpdate: (c: SoundboardConfig) => void): () => void {
  return onSnapshot(doc(db, SETTINGS_COLLECTION, 'soundboard'), (snap) => {
    onUpdate(snap.exists() ? (snap.data() as SoundboardConfig) : { clips: [] });
  }, () => onUpdate({ clips: [] }));
}

export async function saveSoundboard(config: SoundboardConfig): Promise<void> {
  await setDoc(doc(db, SETTINGS_COLLECTION, 'soundboard'), stripUndefined(config));
}
