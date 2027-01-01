import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Minus, Pause, Play, RotateCcw, Save, Volume2 } from 'lucide-react';
import type { DailyTeamSnapshot, Match, ScheduleData, Unit } from '../../types';
import { beep, buzzer, formatClock, teamLogoUrl, toggleFullscreen, todayStr } from '../../gymUtils';

interface Props {
  unit: Unit;
  schedule: ScheduleData;
  dailyTeams: Record<string, DailyTeamSnapshot>;
  onAddMatch: (m: Omit<Match, 'id'>) => void;
  onUpdateMatch: (id: number, updates: Partial<Match>) => void;
}

const COLORS = ['#2563eb', '#dc2626'];

/** Projector scoreboard: two teams with logos, a game clock, periods and a horn. "Save Final"
 *  writes the score into the unit's Scores (today's scheduled game, or a new game). */
export default function Scoreboard({ unit, schedule, dailyTeams, onAddMatch, onUpdateMatch }: Props) {
  const date = todayStr();
  const boardRef = useRef<HTMLDivElement>(null);

  const teamSets = useMemo(() => [
    { id: 'base', name: 'Unit teams', teams: unit.baseTeams || [] },
    ...(unit.teamSets || []).map((s) => ({ id: s.id, name: s.name, teams: s.teams })),
  ], [unit]);

  const todaysGames = (schedule.matches || []).filter(
    (m) => m.date_str === date && !m.completed && (!m.match_type || m.match_type === 'standard'),
  );

  const [setId, setSetId] = useState<string>(() => dailyTeams[date]?.baseTeamSetId || 'base');
  const teams = useMemo(() => teamSets.find((s) => s.id === setId)?.teams || [], [teamSets, setId]);
  const [matchId, setMatchId] = useState<number | null>(null);
  const [home, setHome] = useState('');
  const [away, setAway] = useState('');
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [period, setPeriod] = useState(1);
  const [minutes, setMinutes] = useState(8);
  const [left, setLeft] = useState(8 * 60);
  const [running, setRunning] = useState(false);
  const [saved, setSaved] = useState('');

  useEffect(() => {
    if (!home && teams[0]) setHome(teams[0].name);
    if (!away && teams[1]) setAway(teams[1].name);
  }, [teams, home, away]);

  // Game clock. Counts down; beeps the last 5 seconds; horn at 0.
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const startLeft = left;
    const t = setInterval(() => {
      const next = startLeft - (Date.now() - started) / 1000;
      if (next <= 0) {
        setLeft(0);
        setRunning(false);
        buzzer();
      } else {
        if (Math.ceil(next) !== Math.ceil(next + 0.1) && next <= 5) beep(1000, 90);
        setLeft(next);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Keyboard: space = start/stop, arrows = points.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); setRunning((r) => !r); }
      if (e.key === 'ArrowLeft') add(0, 1);
      if (e.key === 'ArrowRight') add(1, 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const add = (side: 0 | 1, n: number) => {
    setSaved('');
    setScore((s) => (side === 0 ? [Math.max(0, s[0] + n), s[1]] : [s[0], Math.max(0, s[1] + n)]));
  };

  const pickGame = (id: string) => {
    if (!id) { setMatchId(null); return; }
    const m = todaysGames.find((g) => String(g.id) === id);
    if (!m) return;
    setMatchId(m.id);
    setSetId(m.team_set_id && m.team_set_id !== 'base' ? m.team_set_id : 'base');
    setHome(m.home_team);
    setAway(m.away_team);
    setScore([m.home_score || 0, m.away_score || 0]);
  };

  const resetGame = () => {
    setScore([0, 0]); setPeriod(1); setRunning(false); setLeft(minutes * 60); setSaved(''); setMatchId(null);
  };

  const saveFinal = () => {
    if (!home || !away || home === away) { setSaved('Pick two different teams first.'); return; }
    if (matchId) {
      onUpdateMatch(matchId, { home_score: score[0], away_score: score[1], completed: true });
    } else {
      onAddMatch({
        match_type: 'standard', team_set_id: setId, home_team: home, away_team: away,
        home_score: score[0], away_score: score[1], date_str: date,
        time: new Date().toTimeString().slice(0, 5), location: 'Gym', completed: true,
      });
    }
    setSaved(`Saved: ${home} ${score[0]} – ${score[1]} ${away}. It's in Scores and the standings.`);
    setMatchId(null);
  };

  const side = (i: 0 | 1) => {
    const name = i === 0 ? home : away;
    return (
      <div className="flex flex-1 flex-col items-center gap-3 rounded-2xl p-4" style={{ background: `${COLORS[i]}22`, border: `3px solid ${COLORS[i]}` }}>
        <select value={name} onChange={(e) => { (i === 0 ? setHome : setAway)(e.target.value); setMatchId(null); }}
          className="w-full rounded-lg bg-slate-800 px-2 py-1 text-center text-lg font-bold text-white outline-none">
          {teams.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
        </select>
        <div className="flex h-[22vh] min-h-24 items-center justify-center">
          <img src={teamLogoUrl(unit.unit_name, name)} alt="" className="max-h-full max-w-full object-contain"
            onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
            onLoad={(e) => { (e.target as HTMLImageElement).style.visibility = 'visible'; }} />
        </div>
        <button onClick={() => add(i, 1)} className="font-mono text-[18vh] font-black leading-none tabular-nums text-white drop-shadow" title="Tap to add 1">
          {score[i]}
        </button>
        <div className="flex gap-2">
          <button onClick={() => add(i, -1)} className="rounded-lg bg-slate-700 px-3 py-2 font-bold text-white hover:bg-slate-600"><Minus className="h-5 w-5" /></button>
          {[1, 2, 3].map((n) => (
            <button key={n} onClick={() => add(i, n)} className="rounded-lg px-4 py-2 text-lg font-black text-white hover:opacity-90" style={{ background: COLORS[i] }}>+{n}</button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
        <span className="font-bold text-slate-700">Teams from:</span>
        <select value={setId} onChange={(e) => { setSetId(e.target.value); setHome(''); setAway(''); setMatchId(null); }} className="rounded-lg border border-slate-300 px-2 py-1">
          {teamSets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {todaysGames.length > 0 && (
          <>
            <span className="ml-2 font-bold text-slate-700">Today's games:</span>
            <select value={matchId ?? ''} onChange={(e) => pickGame(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1">
              <option value="">New game</option>
              {todaysGames.map((g) => <option key={g.id} value={g.id}>{g.time} {g.home_team} vs {g.away_team}</option>)}
            </select>
          </>
        )}
        <span className="ml-2 font-bold text-slate-700">Minutes:</span>
        <input type="number" min={1} max={60} value={minutes} onChange={(e) => { const m = Math.max(1, Number(e.target.value) || 1); setMinutes(m); if (!running) setLeft(m * 60); }} className="w-16 rounded-lg border border-slate-300 px-2 py-1" />
        <span className="ml-auto text-xs text-slate-400">Keys: space = clock, ← → = +1</span>
      </div>

      {teams.length < 2 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This unit doesn't have two teams yet. Make teams in the Builder, or pick another unit.</p>}

      <div ref={boardRef} className="flex min-h-[70vh] flex-col gap-4 rounded-2xl bg-slate-900 p-4">
        <div className="flex items-center justify-center gap-6">
          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Period</div>
            <div className="flex items-center gap-2">
              <button onClick={() => setPeriod((p) => Math.max(1, p - 1))} className="rounded bg-slate-700 px-2 text-white">-</button>
              <span className="font-mono text-4xl font-black text-amber-300">{period}</span>
              <button onClick={() => setPeriod((p) => p + 1)} className="rounded bg-slate-700 px-2 text-white">+</button>
            </div>
          </div>
          <button onClick={() => setRunning((r) => !r)} className={`font-mono text-[12vh] font-black leading-none tabular-nums ${left <= 10 ? 'text-red-400' : 'text-amber-300'}`}>
            {formatClock(left, true)}
          </button>
          <div className="flex flex-col gap-2">
            <button onClick={() => setRunning((r) => !r)} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white">{running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{running ? 'Stop' : 'Start'}</button>
            <button onClick={() => { setRunning(false); setLeft(minutes * 60); }} className="flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-2 font-bold text-white"><RotateCcw className="h-4 w-4" />Clock</button>
          </div>
        </div>
        <div className="flex flex-1 gap-4">
          {side(0)}
          {side(1)}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button onClick={buzzer} className="flex items-center gap-1 rounded-lg bg-orange-600 px-4 py-2 font-bold text-white"><Volume2 className="h-4 w-4" />Horn</button>
          <button onClick={() => toggleFullscreen(boardRef.current)} className="flex items-center gap-1 rounded-lg bg-slate-700 px-4 py-2 font-bold text-white"><Maximize className="h-4 w-4" />Full screen</button>
          <button onClick={resetGame} className="flex items-center gap-1 rounded-lg bg-slate-700 px-4 py-2 font-bold text-white"><RotateCcw className="h-4 w-4" />New game</button>
          <button onClick={saveFinal} className="flex items-center gap-1 rounded-lg bg-blue-600 px-4 py-2 font-bold text-white"><Save className="h-4 w-4" />Save final score</button>
        </div>
        {saved && <p className="text-center text-sm font-semibold text-emerald-300">{saved}</p>}
      </div>
    </div>
  );
}
