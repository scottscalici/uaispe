import { useRef, useState } from 'react';
import { Maximize, Shuffle, Users, User } from 'lucide-react';
import type { AttendanceMap, Player, Team } from '../../types';
import { beep, shuffle, teamLogoUrl, toggleFullscreen } from '../../gymUtils';

interface Props {
  roster: Player[];
  attendance: AttendanceMap;
  teams: Team[];
  unitName: string;
}

/** Random student / random team picker with a quick "spin". Skips students marked absent
 *  today and, if you like, anyone already picked. */
export default function Picker({ roster, attendance, teams, unitName }: Props) {
  const [kind, setKind] = useState<'student' | 'team' | 'groups'>('student');
  const [noRepeats, setNoRepeats] = useState(true);
  const [used, setUsed] = useState<string[]>([]);
  const [shown, setShown] = useState<string>('');
  const [spinning, setSpinning] = useState(false);
  const [groupSize, setGroupSize] = useState(4);
  const [groups, setGroups] = useState<string[][]>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  const here = roster.filter((p) => attendance[p.id] !== 'absent' && p.availability !== 'out');
  const pool = kind === 'student' ? here.map((p) => p.name) : teams.map((t) => t.name);
  const left = noRepeats ? pool.filter((n) => !used.includes(n)) : pool;

  const spin = () => {
    if (left.length === 0) return;
    setSpinning(true);
    const final = left[Math.floor(Math.random() * left.length)];
    let n = 0;
    const steps = 18;
    const tick = () => {
      n += 1;
      if (n >= steps) {
        setShown(final); setSpinning(false); beep(1200, 250);
        if (noRepeats) setUsed((u) => [...u, final]);
        return;
      }
      setShown(left[Math.floor(Math.random() * left.length)]);
      beep(500 + n * 20, 30, 0.15);
      setTimeout(tick, 40 + n * 12);
    };
    tick();
  };

  const makeGroups = () => {
    const names = shuffle(here.map((p) => p.name));
    const count = Math.max(1, Math.round(names.length / groupSize));
    const out: string[][] = Array.from({ length: count }, () => []);
    names.forEach((n, i) => out[i % count].push(n));
    setGroups(out);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {([['student', 'Random student', User], ['team', 'Random team', Users], ['groups', 'Quick groups', Shuffle]] as const).map(([k, label, Icon]) => (
          <button key={k} onClick={() => { setKind(k); setShown(''); setUsed([]); }} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${kind === k ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}><Icon className="h-4 w-4" />{label}</button>
        ))}
        {kind !== 'groups' && (
          <label className="ml-2 flex items-center gap-1 text-sm text-slate-600"><input type="checkbox" checked={noRepeats} onChange={(e) => setNoRepeats(e.target.checked)} /> No repeats</label>
        )}
        <span className="text-sm text-slate-500">{here.length} here today{roster.length - here.length > 0 ? ` (${roster.length - here.length} absent or out)` : ''}</span>
        <button onClick={() => toggleFullscreen(boxRef.current)} className="ml-auto flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white"><Maximize className="h-4 w-4" />Full screen</button>
      </div>

      <div ref={boxRef} className="flex min-h-[65vh] flex-col items-center justify-center gap-6 rounded-2xl bg-gradient-to-br from-indigo-900 to-slate-900 p-6 text-white">
        {kind === 'groups' ? (
          <>
            <div className="flex items-center gap-3 text-lg">
              Groups of
              <input type="number" min={2} max={15} value={groupSize} onChange={(e) => setGroupSize(Math.max(2, Number(e.target.value) || 2))} className="w-20 rounded-lg px-3 py-2 text-slate-900" />
              <button onClick={makeGroups} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 font-black"><Shuffle className="h-5 w-5" />Make groups</button>
            </div>
            {groups.length > 0 && (
              <div className="grid w-full grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {groups.map((g, i) => (
                  <div key={i} className="rounded-xl bg-white/10 p-3">
                    <div className="mb-1 text-sm font-black uppercase tracking-wider text-amber-300">Group {i + 1}</div>
                    {g.map((n) => <div key={n} className="text-lg font-semibold">{n}</div>)}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            {kind === 'team' && shown && (
              <img src={teamLogoUrl(unitName, shown)} alt="" className="h-[28vh] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            )}
            <div className={`min-h-[12vh] text-center text-[10vh] font-black leading-tight ${spinning ? 'opacity-70' : 'text-amber-300'}`}>{shown || '?'}</div>
            <button onClick={spin} disabled={spinning || left.length === 0} className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-10 py-4 text-2xl font-black shadow-lg disabled:opacity-40"><Shuffle className="h-7 w-7" />Pick!</button>
            {noRepeats && (
              <div className="text-sm text-slate-300">
                {left.length} left
                {used.length > 0 && <button onClick={() => { setUsed([]); setShown(''); }} className="ml-3 underline">Start over</button>}
              </div>
            )}
            {kind === 'team' && teams.length === 0 && <p className="text-amber-300">This unit has no teams yet.</p>}
          </>
        )}
      </div>
    </div>
  );
}
