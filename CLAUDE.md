# UAIS PE site (pe.srscalici.com)

This repo is **public**. Never put student names or data, keys, or grades in code, commits or this file.

- App: React + Vite + TypeScript in `project/` (`npm run build` there). Hosted on Netlify.
  - `main` = live site. **Don't merge to `main` unless the teacher asks.**
  - `preview` branch = the Netlify preview site. Push code changes there (and to the working branch).
- Firebase project: **gym-class-hub** (config in `project/.env`; the web API key there is public by design).
  A second, read-only project, `senorplus-1926c` (the teacher's Spanish site), supplies the school calendar
  (`config/academic_year_2026_2027`) through `centralDb`.

## Access from a cloud session
- Service account key (full JSON) is in env var `GYM_CLASS_HUB_SERVICE_ACCOUNT`. Never print it, never run
  `env`/`printenv`; to check it, print only `project_id`. `FIRESTORE_SERVICE_ACCOUNT` is the Spanish site's: never use it here.
- The key skips security rules, and the live site uses the same database: a save shows up for students at once.
  Back up what you change first, match the shape of a real record, use field masks / merge writes plus the
  `currentDocument.updateTime` precondition, and read it back afterwards.
- Firestore REST with scope `datastore` works; `firebase-admin` works too.
- Security rules: `project/firestore.rules`. Deployed through the Firebase Rules API (scope `firebase`):
  create a ruleset, then point release `cloud.firestore` at it. There is no `firebase.json`; Netlify doesn't deploy rules.
- Storage bucket: `gym-class-hub.firebasestorage.app` (US-EAST1, project is on the Blaze plan). Rules: `project/storage.rules`
  (deployed the same way as Firestore rules, release `firebase.storage/gym-class-hub.firebasestorage.app`).
  Upload with the service account (JSON API, `storage.googleapis.com/upload/storage/v1/b/<bucket>/o`), set
  `metadata.firebaseStorageDownloadTokens` to a UUID and a long `cacheControl`, then save the link
  `https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<url-encoded path>?alt=media&token=<uuid>`. Links without
  the token return 403, and that's fine. Images only, about 1200px wide WebP. Never student photos.

## Collections (gym-class-hub)
| Collection | Docs | Who can read | Shape |
|---|---|---|---|
| `pe_classes` | `3A` (A days), `3B` (B days) | admin | `id, roster[], units[], masterCalendar[], dailyTeams{date}, activeUnitId, logs, floorGrid, quarterHistory, fitness?` |
| `pe_classes/{id}/gradebook` | one per class day (`YYYY-MM-DD`) | admin | `{ logs: { playerId: { scoreType, warnings[], infractions[], excusedReasons[], bonusPoints, note } } }` |
| `pe_public` | `3A`, `3B` | everyone | student-safe copy of `pe_classes`: roster is `{id, name, availability}` only; no grades, logs, ratings, teacher plans or `lessonPlan` |
| `pe_workout_library` | `data` | everyone | `{ exercises: [{id, name, category[], instructions?, safetyCues?, gifUrl?}], workouts: [{id, workoutName, circuits[{circuitId, rounds, sequence[{exerciseId, duration, type: work/rest}]}], mode?: 'stations', stations?, stationDuration?}] }` |
| `pe_settings` | `school`, `quarters` | everyone | settings; `quarters: [{…}]` |
| `pe_poll_data` | `data` | everyone | `{ polls: [] }` |
| `pe_settings/soundboard` | one doc | everyone (admin writes) | `{ clips: [{id, name, emoji?, color, url, path}], hiddenBuiltIns?: [] }`; clip files in Storage `sounds/` (audio, under 10 MB, admin only). Built-in sounds are synthesized in `src/sounds.ts`. |
| `pe_poll_votes`, `pe_teammate_votes` | one per vote | create-only for students | see `firestore.rules` |
| `pe_admins` | one per admin Google uid | admin's own doc | added by hand only |
| `locks` | one per lock | admin | locker assignments (student data) |

### Class document details
- `units[]`: `{id, unit{unit_id, unit_name, sport_type, class_id, has_leagues, baseTeams[], teamSets[], parentSportType?}, schedule{matches, standings}, syllabus, wins, teammatePoints}`.
  The same unit exists in both classes, linked by `sport_type` (`link_<timestamp>`).
- `syllabus`: `{display_name, header_image, rules[], equipment[{name, caption}], key_terms[{term, definition}],
  unit_plan[{day, topic, skills, activity_ids[], activities[]}], activity_library[{id, name, overview, setup, equipment, rules[], stages[]}], global_connections?}`.
  `unit_plan[].activities` is a copy of the library entries named in `activity_ids`: rebuild it after editing the library.
- `units[].awards?`: `[{id, title, emoji?, playerIds[], teamName?, note?}]` per class; shown to students (Unit Highlights).
- `syllabus.quick_rules?`: the 3-5 starred rules for the student Quick Rules card and the projector Rule Card.
- `teamNotes?` (private only; never copied to `pe_public`): `{text, apart[[playerId]], pairs[[playerId]], groups[[playerId]]}`. Follow these whenever you build teams (keep apart, keep pairs together, give everyone in a group at least one friend, keep juniors/seniors mostly together, balance gender and skill). Edited in the Roster tab's Team notes box.
- `fitness?` (private only; `toPublicClass` never copies it): `{tests[{id, name, unit, higherIsBetter}], sessions[{id, testId, date, scores{playerId: number}}]}`. Times are seconds.
- Filler games live in the Open Gym unit's `activity_library`; Gym Tools → Filler Games puts one on a date by setting that day's `unitName` and `activity`.
- Team players are stored slim (`{id, name}`); the roster is the source of truth.
- `masterCalendar[]`: `{fecha, ciclo, dia, status, unitName, activity, note, manualOverride, lessonPlan?}`.
- **Every class edit goes to both `pe_classes/{id}` and `pe_public/{id}`** (public: no skill/gender/grades, no `lessonPlan`).
- Each class doc must stay under 1 MB (about 410 KB now; units are most of it).

## Images
- Unit headers: `https://raw.githubusercontent.com/scottscalici/PE/main/images/headers/<name>.png`.
- Team logos: `PE/main/teams/<unit>/<team>.png` (names normalized).
- Exercise images go in `exercises[].gifUrl`. Only free licenses (CC0, public domain, CC BY), with credit saved.

## Working style
Short, plain language. Show a preview and get the teacher's OK before big changes, deletes, or touching student records.
