import { useEffect, useRef, useState } from 'react';
import { Flag, Maximize, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { beep, buzzer, formatClock, toggleFullscreen } from '../../gymUtils';

type Mode = 'interval' | 'countdown' | 'stopwatch';
type Phase = { label: string; seconds: number; kind: 'get-ready' | 'work' | 'rest' };

/** Big projector timers: intervals / station rotation, a plain countdown, and a stopwatch. */
export default function Timers() {
  const [mode, setMode] = useState<Mode>('interval');
  const boxRef = useRef<HTMLDivElement>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {([['interval', 'Intervals / Stations'], ['countdown', 'Countdown'], ['stopwatch', 'Stopwatch']] as [Mode, string][]).map(([m, label]) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === m ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>{label}</button>
        ))}
        <button onClick={() => toggleFullscreen(boxRef.current)} className="ml-auto flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white"><Maximize className="h-4 w-4" />Full screen</button>
      </div>
      <div ref={boxRef} className="flex min-h-[70vh] flex-col items-center justify-center rounded-2xl bg-slate-900 p-6 text-white">
        {mode === 'interval' ? <IntervalTimer /> : mode === 'countdown' ? <Countdown /> : <Stopwatch />}
      </div>
    </div>
  );
}

/** Runs a callback every 100 ms with the real elapsed seconds since start (drift-free). */
function useTicker(running: boolean, onTick: (elapsed: number) => void) {
  const cb = useRef(onTick);
  cb.current = onTick;
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const t = setInterval(() => cb.current((Date.now() - start) / 1000), 100);
    return () => clearInterval(t);
  }, [running]);
}

function IntervalTimer() {
  const [work, setWork] = useState(40);
  const [rest, setRest] = useState(20);
  const [rounds, setRounds] = useState(8);
  const [workLabel, setWorkLabel] = useState('WORK');
  const [restLabel, setRestLabel] = useState('ROTATE');
  const [phases, setPhases] = useState<Phase[]>([]);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const base = useRef({ idx: 0, left: 0 });

  const build = (): Phase[] => {
    const p: Phase[] = [{ label: 'GET READY', seconds: 10, kind: 'get-ready' }];
    for (let r = 0; r < rounds; r++) {
      p.push({ label: workLabel || 'WORK', seconds: work, kind: 'work' });
      if (rest > 0 && r < rounds - 1) p.push({ label: restLabel || 'REST', seconds: rest, kind: 'rest' });
    }
    return p;
  };

  const start = () => {
    if (phases.length === 0 || idx >= phases.length) {
      const p = build();
      setPhases(p); setIdx(0); setLeft(p[0].seconds);
      base.current = { idx: 0, left: p[0].seconds };
    } else {
      base.current = { idx, left };
    }
    beep(660, 120);
    setRunning(true);
  };

  useTicker(running, (elapsed) => {
    let i = base.current.idx;
    let remaining = base.current.left - elapsed;
    while (remaining <= 0 && i < phases.length) {
      i += 1;
      if (i >= phases.length) break;
      remaining += phases[i].seconds;
    }
    if (i >= phases.length) {
      setIdx(phases.length); setLeft(0); setRunning(false); buzzer();
      return;
    }
    if (i !== idx) {
      if (phases[i].kind === 'work') { beep(1200, 350); } else { beep(500, 350); }
    } else if (remaining <= 3 && Math.ceil(remaining) !== Math.ceil(left)) beep(900, 100);
    setIdx(i); setLeft(remaining);
  });

  const reset = () => { setRunning(false); setPhases([]); setIdx(0); setLeft(0); };
  const skip = () => {
    if (!phases.length) return;
    const n = idx + 1;
    if (n >= phases.length) { reset(); return; }
    setIdx(n); setLeft(phases[n].seconds); base.current = { idx: n, left: phases[n].seconds };
    if (running) { setRunning(false); setTimeout(() => setRunning(true), 0); }
  };

  const phase = phases[idx];
  const done = phases.length > 0 && idx >= phases.length;
  const round = phases.slice(0, idx + 1).filter((p) => p.kind === 'work').length;
  const bg = !phase ? '' : phase.kind === 'work' ? 'bg-emerald-600' : phase.kind === 'rest' ? 'bg-sky-700' : 'bg-amber-600';

  if (!phases.length) {
    return (
      <div className="w-full max-w-xl space-y-4">
        <h3 className="text-center text-2xl font-black">Interval / Station Timer</h3>
        <div className="grid grid-cols-2 gap-3 text-slate-900">
          <Field label="Work (seconds)" value={work} set={setWork} />
          <Field label="Rest / rotate (seconds)" value={rest} set={setRest} min={0} />
          <Field label="Rounds / stations" value={rounds} set={setRounds} />
          <div />
          <label className="text-sm text-slate-300">Work label<input value={workLabel} onChange={(e) => setWorkLabel(e.target.value)} className="mt-1 w-full rounded-lg px-3 py-2 text-slate-900" /></label>
          <label className="text-sm text-slate-300">Rest label<input value={restLabel} onChange={(e) => setRestLabel(e.target.value)} className="mt-1 w-full rounded-lg px-3 py-2 text-slate-900" /></label>
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-sm">
          {[['Tabata', 20, 10, 8], ['Stations 45/15', 45, 15, 6], ['Stations 2 min', 120, 20, 5], ['Relay 30/30', 30, 30, 6]].map(([n, w, r, k]) => (
            <button key={n as string} onClick={() => { setWork(w as number); setRest(r as number); setRounds(k as number); }} className="rounded-full bg-slate-700 px-3 py-1 hover:bg-slate-600">{n}</button>
          ))}
        </div>
        <p className="text-center text-slate-400">Total: {formatClock(10 + rounds * work + Math.max(0, rounds - 1) * rest)}</p>
        <div className="flex justify-center"><button onClick={start} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-8 py-3 text-xl font-black"><Play className="h-6 w-6" />Start</button></div>
      </div>
    );
  }

  return (
    <div className={`flex w-full flex-1 flex-col items-center justify-center gap-4 rounded-2xl p-6 transition-colors ${done ? 'bg-slate-800' : bg}`}>
      <div className="text-[6vh] font-black tracking-widest">{done ? 'DONE!' : phase.label}</div>
      {!done && <div className="font-mono text-[30vh] font-black leading-none tabular-nums">{Math.ceil(left)}</div>}
      {!done && <div className="text-2xl font-bold opacity-90">Round {Math.max(1, round)} of {rounds}</div>}
      <div className="flex gap-3">
        {!done && <button onClick={() => (running ? setRunning(false) : start())} className="flex items-center gap-2 rounded-xl bg-black/30 px-6 py-3 text-lg font-bold">{running ? <Pause /> : <Play />}{running ? 'Pause' : 'Resume'}</button>}
        {!done && <button onClick={skip} className="flex items-center gap-2 rounded-xl bg-black/30 px-6 py-3 text-lg font-bold"><SkipForward />Skip</button>}
        <button onClick={reset} className="flex items-center gap-2 rounded-xl bg-black/30 px-6 py-3 text-lg font-bold"><RotateCcw />Reset</button>
      </div>
    </div>
  );
}

function Countdown() {
  const [mins, setMins] = useState(5);
  const [secs, setSecs] = useState(0);
  const [left, setLeft] = useState(300);
  const [running, setRunning] = useState(false);
  const from = useRef(300);

  useTicker(running, (elapsed) => {
    const next = from.current - elapsed;
    if (next <= 0) { setLeft(0); setRunning(false); buzzer(); return; }
    if (next <= 5 && Math.ceil(next) !== Math.ceil(left)) beep(900, 100);
    setLeft(next);
  });

  const total = mins * 60 + secs;
  const go = () => { from.current = left > 0 ? left : total; if (left <= 0) setLeft(total); setRunning(true); };
  return (
    <div className="flex flex-col items-center gap-5">
      <div className={`font-mono text-[28vh] font-black leading-none tabular-nums ${left <= 10 && left > 0 ? 'text-red-400' : ''}`}>{formatClock(left)}</div>
      {!running && (
        <div className="flex items-end gap-2 text-slate-900">
          <Field label="Min" value={mins} set={(v) => { setMins(v); setLeft(v * 60 + secs); }} min={0} />
          <Field label="Sec" value={secs} set={(v) => { setSecs(v); setLeft(mins * 60 + v); }} min={0} />
          {[1, 2, 3, 5, 10].map((m) => <button key={m} onClick={() => { setMins(m); setSecs(0); setLeft(m * 60); }} className="rounded-full bg-slate-700 px-3 py-2 text-sm text-white">{m}m</button>)}
        </div>
      )}
      <div className="flex gap-3">
        <button onClick={() => (running ? setRunning(false) : go())} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-lg font-bold">{running ? <Pause /> : <Play />}{running ? 'Pause' : 'Start'}</button>
        <button onClick={() => { setRunning(false); setLeft(total); }} className="flex items-center gap-2 rounded-xl bg-slate-700 px-6 py-3 text-lg font-bold"><RotateCcw />Reset</button>
      </div>
    </div>
  );
}

function Stopwatch() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const from = useRef(0);
  useTicker(running, (e) => setElapsed(from.current + e));
  const fmt = (s: number) => `${formatClock(s)}.${Math.floor((s * 10) % 10)}`;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="font-mono text-[24vh] font-black leading-none tabular-nums">{fmt(elapsed)}</div>
      <div className="flex gap-3">
        <button onClick={() => { if (running) { setRunning(false); } else { from.current = elapsed; setRunning(true); } }} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-lg font-bold">{running ? <Pause /> : <Play />}{running ? 'Stop' : 'Start'}</button>
        <button onClick={() => setLaps((l) => [elapsed, ...l])} disabled={!running} className="flex items-center gap-2 rounded-xl bg-sky-700 px-6 py-3 text-lg font-bold disabled:opacity-40"><Flag />Lap</button>
        <button onClick={() => { setRunning(false); setElapsed(0); setLaps([]); from.current = 0; }} className="flex items-center gap-2 rounded-xl bg-slate-700 px-6 py-3 text-lg font-bold"><RotateCcw />Reset</button>
      </div>
      {laps.length > 0 && (
        <ol className="max-h-48 overflow-auto font-mono text-xl">
          {laps.map((l, i) => <li key={i}>Lap {laps.length - i}: {fmt(l)}</li>)}
        </ol>
      )}
    </div>
  );
}

function Field({ label, value, set, min = 1 }: { label: string; value: number; set: (v: number) => void; min?: number }) {
  return (
    <label className="text-sm text-slate-300">{label}
      <input type="number" min={min} value={value} onChange={(e) => set(Math.max(min, Number(e.target.value) || 0))} className="mt-1 w-full rounded-lg px-3 py-2 text-slate-900" />
    </label>
  );
}
