import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import type { Player, ScheduleData, Unit, UnitAward } from '../types';
import { resolveMatchGroupId } from '../standings';
import { teamLogoUrl } from '../gymUtils';

interface Props {
  unit: Unit;
  schedule: ScheduleData;
  awards: UnitAward[];
  roster: Player[];
}

/** Student-facing unit recap: awards, the leading (or champion) team and a few fun stats.
 *  Shows nothing until there's something to show. */
export default function UnitHighlights({ unit, schedule, awards, roster }: Props) {
  const stats = useMemo(() => {
    const games = (schedule.matches || []).filter(
      (m) => (!m.match_type || m.match_type === 'standard') && resolveMatchGroupId(m) === 'base' && m.completed && m.home_score !== null && m.away_score !== null,
    );
    const rec: Record<string, { w: number; l: number; t: number; pd: number }> = {};
    const row = (n: string) => (rec[n] ||= { w: 0, l: 0, t: 0, pd: 0 });
    let biggest: { text: string; margin: number } | null = null;
    let total = 0;
    games.forEach((m) => {
      const h = m.home_score as number, a = m.away_score as number;
      total += h + a;
      const H = row(m.home_team), A = row(m.away_team);
      H.pd += h - a; A.pd += a - h;
      if (h > a) { H.w++; A.l++; } else if (a > h) { A.w++; H.l++; } else { H.t++; A.t++; }
      const margin = Math.abs(h - a);
      if (!biggest || margin > biggest.margin) biggest = { margin, text: h >= a ? `${m.home_team} ${h}–${a} ${m.away_team}` : `${m.away_team} ${a}–${h} ${m.home_team}` };
    });
    const ranked = Object.entries(rec).sort((x, y) => (y[1].w * 2 + y[1].t) - (x[1].w * 2 + x[1].t) || y[1].pd - x[1].pd);
    const allDone = (schedule.matches || []).filter((m) => !m.match_type || m.match_type === 'standard').every((m) => m.completed);
    return { games: games.length, total, biggest: biggest as { text: string; margin: number } | null, leader: ranked[0], allDone };
  }, [schedule]);

  if (awards.length === 0 && stats.games === 0) return null;
  const nameOf = (id: string) => roster.find((p) => p.id === id)?.name || '';

  return (
    <div className="rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 to-orange-50 p-5 shadow-md">
      <h3 className="mb-3 flex items-center gap-2 text-lg font-black text-amber-900"><Sparkles className="h-5 w-5 text-amber-500" />{unit.unit_name} Highlights</h3>
      <div className="grid gap-4 md:grid-cols-2">
        {stats.leader && (
          <div className="flex items-center gap-3 rounded-lg bg-white/70 p-3">
            <img src={teamLogoUrl(unit.unit_name, stats.leader[0])} alt="" className="h-16 w-16 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-700">{stats.allDone ? 'Champions' : 'In first place'}</div>
              <div className="text-xl font-black text-slate-800">{stats.leader[0]}</div>
              <div className="text-sm text-slate-600">{stats.leader[1].w}-{stats.leader[1].l}{stats.leader[1].t ? `-${stats.leader[1].t}` : ''}</div>
            </div>
          </div>
        )}
        {stats.games > 0 && (
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-white/70 p-2"><div className="text-2xl font-black text-slate-800">{stats.games}</div><div className="text-xs text-slate-500">games played</div></div>
            <div className="rounded-lg bg-white/70 p-2"><div className="text-2xl font-black text-slate-800">{stats.total}</div><div className="text-xs text-slate-500">points scored</div></div>
            {stats.biggest && stats.biggest.margin > 0 && <div className="col-span-2 rounded-lg bg-white/70 p-2 text-sm"><span className="font-bold">Biggest win:</span> {stats.biggest.text}</div>}
          </div>
        )}
      </div>
      {awards.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {awards.map((a) => (
            <div key={a.id} className="flex items-start gap-3 rounded-lg bg-white/80 p-3">
              <span className="text-3xl">{a.emoji || '🏅'}</span>
              <div>
                <div className="font-black text-amber-900">{a.title}</div>
                <div className="text-sm font-semibold text-slate-700">{[a.teamName, ...a.playerIds.map(nameOf)].filter(Boolean).join(', ')}</div>
                {a.note && <div className="text-xs italic text-slate-500">{a.note}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
