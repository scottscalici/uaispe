import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { FitnessData, FitnessSession, FitnessTest, Player } from '../../types';
import { todayStr } from '../../gymUtils';

interface Props {
  roster: Player[];
  data: FitnessData | undefined;
  onChange: (d: FitnessData) => void;
}

const DEFAULT_TESTS: FitnessTest[] = [
  { id: 'pacer', name: 'PACER', unit: 'laps', higherIsBetter: true },
  { id: 'pushups', name: 'Push-ups', unit: 'reps', higherIsBetter: true },
  { id: 'curlups', name: 'Curl-ups', unit: 'reps', higherIsBetter: true },
  { id: 'plank', name: 'Plank', unit: 'time', higherIsBetter: true },
  { id: 'sitreach', name: 'Sit and reach', unit: 'inches', higherIsBetter: true },
  { id: 'mile', name: 'Mile run', unit: 'time', higherIsBetter: false },
];

const fmt = (v: number | undefined, unit: string) => {
  if (v === undefined || Number.isNaN(v)) return '';
  if (unit === 'time') return `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`;
  return String(v);
};
/** Accepts 7:45 or 465 for times. */
const parse = (s: string, unit: string): number | undefined => {
  const t = s.trim();
  if (!t) return undefined;
  if (unit === 'time' && t.includes(':')) {
    const [m, sec] = t.split(':').map(Number);
    return (m || 0) * 60 + (sec || 0);
  }
  const n = Number(t);
  return Number.isNaN(n) ? undefined : n;
};

/** Teacher-only fitness testing: enter a test day's scores, see each student's first, latest
 *  and best. Stored only in the private class record, never on student pages. */
export default function FitnessTracker({ roster, data, onChange }: Props) {
  const d: FitnessData = data || { tests: DEFAULT_TESTS, sessions: [] };
  const [testId, setTestId] = useState(d.tests[0]?.id || 'pacer');
  const [view, setView] = useState<'enter' | 'progress'>('enter');
  const [date, setDate] = useState(todayStr());
  const [newTest, setNewTest] = useState({ name: '', unit: 'reps', higherIsBetter: true });
  const test = d.tests.find((t) => t.id === testId) || d.tests[0];
  const sorted = useMemo(() => [...roster].sort((a, b) => a.name.localeCompare(b.name)), [roster]);

  const session = d.sessions.find((s) => s.testId === test?.id && s.date === date);
  const testSessions = d.sessions.filter((s) => s.testId === test?.id).sort((a, b) => a.date.localeCompare(b.date));

  const setScore = (playerId: string, raw: string) => {
    if (!test) return;
    const v = parse(raw, test.unit);
    const base: FitnessSession = session || { id: `fs_${Date.now()}`, testId: test.id, date, scores: {} };
    const scores = { ...base.scores };
    if (v === undefined) delete scores[playerId]; else scores[playerId] = v;
    const next = { ...base, scores };
    onChange({ ...d, sessions: session ? d.sessions.map((s) => (s.id === session.id ? next : s)) : [...d.sessions, next] });
  };

  const addTest = () => {
    if (!newTest.name.trim()) return;
    const t: FitnessTest = { id: `ft_${Date.now()}`, name: newTest.name.trim(), unit: newTest.unit || 'reps', higherIsBetter: newTest.higherIsBetter };
    onChange({ ...d, tests: [...d.tests, t] });
    setTestId(t.id); setNewTest({ name: '', unit: 'reps', higherIsBetter: true });
  };

  const deleteSession = () => {
    if (session && confirm(`Delete all ${test?.name} scores from ${date}?`)) onChange({ ...d, sessions: d.sessions.filter((s) => s.id !== session.id) });
  };

  if (!test) return null;
  const better = (a: number, b: number) => (test.higherIsBetter ? a > b : a < b);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        {d.tests.map((t) => (
          <button key={t.id} onClick={() => setTestId(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${t.id === test.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{t.name}</button>
        ))}
        <span className="ml-auto flex gap-1">
          <button onClick={() => setView('enter')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'enter' ? 'bg-slate-800 text-white' : 'bg-slate-100'}`}>Enter scores</button>
          <button onClick={() => setView('progress')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'progress' ? 'bg-slate-800 text-white' : 'bg-slate-100'}`}>Progress</button>
        </span>
      </div>
      <p className="text-xs text-slate-500">Private: fitness scores are saved only in the teacher side and never appear on student pages.</p>

      {view === 'enter' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="font-bold">{test.name}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border px-2 py-1" />
            <span className="text-sm text-slate-500">{test.unit === 'time' ? 'Type times like 7:45' : `Scores in ${test.unit}`}</span>
            {session && <button onClick={deleteSession} className="ml-auto flex items-center gap-1 text-sm text-red-600"><Trash2 className="h-4 w-4" />Delete this day</button>}
          </div>
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((p) => {
              const prev = testSessions.filter((s) => s.date < date && s.scores[p.id] !== undefined).pop()?.scores[p.id];
              const cur = session?.scores[p.id];
              return (
                <label key={`${p.id}-${date}-${test.id}`} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate">{p.name}</span>
                  {prev !== undefined && <span className="text-xs text-slate-400">last {fmt(prev, test.unit)}</span>}
                  <input defaultValue={fmt(cur, test.unit)} onBlur={(e) => setScore(p.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    className={`w-20 rounded border px-2 py-1 text-right ${cur !== undefined && prev !== undefined && better(cur, prev) ? 'border-emerald-400 bg-emerald-50' : ''}`} />
                </label>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2">Student</th>
                {testSessions.map((s) => <th key={s.id} className="p-2 text-right">{s.date.slice(5)}</th>)}
                <th className="p-2 text-right">Best</th>
                <th className="p-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => {
                const vals = testSessions.map((s) => s.scores[p.id]).filter((v): v is number => v !== undefined);
                const best = vals.length ? vals.reduce((a, b) => (better(b, a) ? b : a)) : undefined;
                const change = vals.length > 1 ? vals[vals.length - 1] - vals[0] : undefined;
                const improved = change !== undefined && (test.higherIsBetter ? change > 0 : change < 0);
                return (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{p.name}</td>
                    {testSessions.map((s) => <td key={s.id} className="p-2 text-right tabular-nums">{fmt(s.scores[p.id], test.unit)}</td>)}
                    <td className="p-2 text-right font-bold tabular-nums">{fmt(best, test.unit)}</td>
                    <td className={`p-2 text-right font-bold tabular-nums ${change === undefined ? '' : improved ? 'text-emerald-600' : change === 0 ? 'text-slate-400' : 'text-red-500'}`}>
                      {change === undefined ? '' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${fmt(Math.abs(change), test.unit)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {testSessions.length === 0 && <p className="p-4 text-center text-slate-500">No {test.name} scores yet.</p>}
        </div>
      )}

      <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
        <summary className="cursor-pointer font-semibold text-slate-700">Add your own test</summary>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input value={newTest.name} onChange={(e) => setNewTest({ ...newTest, name: e.target.value })} placeholder="Test name, e.g. Wall sit" className="rounded-lg border px-2 py-1" />
          <select value={newTest.unit} onChange={(e) => setNewTest({ ...newTest, unit: e.target.value })} className="rounded-lg border px-2 py-1">
            {['reps', 'laps', 'time', 'inches', 'meters', 'points'].map((u) => <option key={u}>{u}</option>)}
          </select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={!newTest.higherIsBetter} onChange={(e) => setNewTest({ ...newTest, higherIsBetter: !e.target.checked })} />Lower is better</label>
          <button onClick={addTest} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"><Plus className="h-4 w-4" />Add</button>
        </div>
      </details>
    </div>
  );
}
