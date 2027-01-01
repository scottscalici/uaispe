import { useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, Plus, Search, Shuffle } from 'lucide-react';
import type { CalendarDay, SyllabusData, UnitActivity, UnitData } from '../../types';
import { todayStr } from '../../gymUtils';

interface Props {
  units: UnitData[];
  calendar: CalendarDay[];
  classId: string;
  onUpdateUnitSyllabus: (linkId: string, updater: (s: SyllabusData) => SyllabusData) => void;
  onUpdateCalendarDay: (dateStr: string, updates: Partial<CalendarDay>) => void;
}

const BANK_NAMES = ['open gym', 'filler games'];
const isNotes = (a: UnitActivity) => a.name.toLowerCase().startsWith('notes from past years');

/** Games you don't schedule as a unit: a bank (the Open Gym unit's activities) plus a search
 *  of every unit's games, the class's open days, and one tap to put a game on a day. */
export default function FillerGames({ units, calendar, classId, onUpdateUnitSyllabus, onUpdateCalendarDay }: Props) {
  const [scope, setScope] = useState<'bank' | 'all'>('bank');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [pickDateFor, setPickDateFor] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [msg, setMsg] = useState('');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', overview: '', equipment: '', rules: '' });

  const bankUnit = units.find((u) => BANK_NAMES.includes(u.unit.unit_name.toLowerCase().trim()));
  const cycle = classId.includes('A') ? 'A' : classId.includes('B') ? 'B' : null;
  const today = todayStr();

  const classDays = useMemo(() => calendar
    .filter((d) => (!cycle || d.ciclo === cycle) && (d.status === 'school' || d.status === 'half-day') && d.fecha >= today)
    .sort((a, b) => a.fecha.localeCompare(b.fecha)), [calendar, cycle, today]);
  const openDays = classDays.filter((d) => !d.unitName && !d.workoutId).slice(0, 12);

  const games = useMemo(() => {
    const src = scope === 'bank' ? (bankUnit ? [bankUnit] : []) : units;
    const list = src.flatMap((u) => (u.syllabus.activity_library || []).filter((a) => !isNotes(a)).map((a) => ({ unit: u, game: a })));
    const s = q.trim().toLowerCase();
    return s ? list.filter(({ unit, game }) => `${game.name} ${game.overview || ''} ${unit.unit.unit_name}`.toLowerCase().includes(s)) : list;
  }, [scope, bankUnit, units, q]);

  const key = (u: UnitData, g: UnitActivity) => `${u.id}:${g.id}`;

  const scheduleOn = (u: UnitData, g: UnitActivity, d: string) => {
    if (!d) return;
    if (!calendar.some((c) => c.fecha === d)) { setMsg(`${d} isn't on the school calendar, so nothing was changed.`); return; }
    const existing = calendar.find((c) => c.fecha === d);
    if (existing?.unitName && existing.unitName !== u.unit.unit_name && !confirm(`${d} already has ${existing.unitName}. Replace it with ${g.name}?`)) return;
    onUpdateCalendarDay(d, { unitName: u.unit.unit_name, activity: g.name });
    setMsg(`${g.name} is on ${d} for ${classId}. Students see it in their Daily Log.`);
    setPickDateFor(null); setDate('');
  };

  const randomGame = () => {
    const pool = games.filter(({ game }) => (game.rules || []).some((r) => r.trim()));
    const pick = (pool.length ? pool : games)[Math.floor(Math.random() * (pool.length || games.length))];
    if (pick) { setOpen(key(pick.unit, pick.game)); setMsg(`How about ${pick.game.name}?`); }
  };

  const addGame = () => {
    if (!bankUnit || !draft.name.trim()) return;
    const g: UnitActivity = {
      id: `act_${Date.now()}`,
      name: draft.name.trim(),
      overview: draft.overview.trim() || undefined,
      equipment: draft.equipment.trim() || undefined,
      rules: draft.rules.split('\n').map((r) => r.trim()).filter(Boolean),
    };
    onUpdateUnitSyllabus(bankUnit.unit.sport_type, (s) => ({ ...s, activity_library: [...(s.activity_library || []), g] }));
    setDraft({ name: '', overview: '', equipment: '', rules: '' }); setAdding(false);
    setMsg(`Added ${g.name} to the bank (both classes).`);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <button onClick={() => setScope('bank')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scope === 'bank' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>Filler bank{bankUnit ? ` (${bankUnit.unit.unit_name})` : ''}</button>
          <button onClick={() => setScope('all')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scope === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>Every unit's games</button>
          <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-300 px-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search games" className="w-full py-1.5 text-sm outline-none" />
          </div>
          <button onClick={randomGame} className="flex items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-sm font-semibold text-white"><Shuffle className="h-4 w-4" />Surprise me</button>
          {bankUnit && <button onClick={() => setAdding((a) => !a)} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Add game</button>}
        </div>
        {!bankUnit && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No "Open Gym" unit found to hold filler games. Create a unit named Open Gym or Filler Games.</p>}
        {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</p>}

        {adding && (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Game name" className="w-full rounded-lg border px-3 py-2" />
            <input value={draft.overview} onChange={(e) => setDraft({ ...draft, overview: e.target.value })} placeholder="One-line summary" className="w-full rounded-lg border px-3 py-2" />
            <input value={draft.equipment} onChange={(e) => setDraft({ ...draft, equipment: e.target.value })} placeholder="Equipment" className="w-full rounded-lg border px-3 py-2" />
            <textarea value={draft.rules} onChange={(e) => setDraft({ ...draft, rules: e.target.value })} placeholder="Rules, one per line" rows={4} className="w-full rounded-lg border px-3 py-2" />
            <button onClick={addGame} className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white">Save to bank</button>
          </div>
        )}

        <div className="space-y-2">
          {games.length === 0 && <p className="p-4 text-center text-slate-500">No games match.</p>}
          {games.map(({ unit, game }) => {
            const k = key(unit, game);
            const rules = (game.rules || []).filter((r) => r.trim());
            return (
              <div key={k} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <button onClick={() => setOpen(open === k ? null : k)} className="flex w-full items-center gap-3 p-3 text-left">
                  <div className="flex-1">
                    <div className="font-bold text-slate-800">{game.name}</div>
                    <div className="text-xs text-slate-500">{scope === 'all' && <span className="mr-2 font-semibold text-blue-600">{unit.unit.unit_name}</span>}{game.overview}</div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${rules.length ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{rules.length ? `${rules.length} rules` : 'needs rules'}</span>
                  <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open === k ? 'rotate-180' : ''}`} />
                </button>
                {open === k && (
                  <div className="space-y-2 border-t border-slate-100 p-3 text-sm text-slate-700">
                    {game.setup && <p><strong>Setup:</strong> {game.setup}</p>}
                    {game.equipment && <p><strong>Equipment:</strong> {game.equipment}</p>}
                    {rules.length > 0 && <ul className="list-disc space-y-0.5 pl-5">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>}
                    {(game.stages || []).length > 0 && <p><strong>Progressions:</strong> {(game.stages || []).join(' → ')}</p>}
                    {pickDateFor === k ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border px-2 py-1" />
                        <button onClick={() => scheduleOn(unit, game, date)} className="rounded-lg bg-blue-600 px-3 py-1 font-bold text-white">Put on this day</button>
                        <button onClick={() => setPickDateFor(null)} className="text-slate-500 underline">Cancel</button>
                      </div>
                    ) : (
                      <button onClick={() => { setPickDateFor(k); setDate(openDays[0]?.fecha || ''); }} className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white"><CalendarPlus className="h-4 w-4" />Use on a day</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <aside className="h-fit rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-1 font-bold text-slate-800">Open days for {classId}</h3>
        <p className="mb-3 text-xs text-slate-500">Upcoming class days with no unit or workout yet.</p>
        {openDays.length === 0 ? <p className="text-sm text-slate-500">None. Every upcoming day has a plan.</p> : (
          <ul className="space-y-1 text-sm">
            {openDays.map((d) => (
              <li key={d.fecha}>
                <button onClick={() => setDate(d.fecha)} className={`w-full rounded-lg px-2 py-1 text-left hover:bg-blue-50 ${date === d.fecha ? 'bg-blue-100 font-bold' : ''}`}>
                  {new Date(d.fecha + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  {d.status === 'half-day' && <span className="ml-1 text-xs text-amber-600">half day</span>}
                  {d.note && <span className="ml-1 text-xs text-slate-400">{d.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
