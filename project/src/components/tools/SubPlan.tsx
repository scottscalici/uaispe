import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { CalendarDay, DailyTeamSnapshot, Player, UnitData, Workout } from '../../types';
import { todayStr } from '../../gymUtils';

interface Props {
  classId: string;
  calendar: CalendarDay[];
  units: UnitData[];
  roster: Player[];
  dailyTeams: Record<string, DailyTeamSnapshot>;
  workouts: Workout[];
}

/** One printable page a substitute can run class from: the day's plan, games with rules,
 *  teams, equipment and the roster. */
export default function SubPlan({ classId, calendar, units, roster, dailyTeams, workouts }: Props) {
  const cycle = classId.includes('A') ? 'A' : classId.includes('B') ? 'B' : null;
  const classDays = useMemo(() => calendar
    .filter((d) => (!cycle || d.ciclo === cycle) && (d.status === 'school' || d.status === 'half-day'))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)), [calendar, cycle]);
  const today = todayStr();
  const [date, setDate] = useState(() => classDays.find((d) => d.fecha >= today)?.fecha || today);
  const [extra, setExtra] = useState('');

  const day = calendar.find((d) => d.fecha === date);
  const unit = day?.unitName ? units.find((u) => u.unit.unit_name.toLowerCase() === day.unitName!.toLowerCase()) : undefined;
  const syl = unit?.syllabus;

  // Which day of the unit this is: the linked day if set, else count this unit's class days.
  const unitDayNum = useMemo(() => {
    if (!day?.unitName) return null;
    if (day.lessonPlan?.linkedSyllabusDay) return day.lessonPlan.linkedSyllabusDay;
    const n = classDays.filter((d) => d.unitName?.toLowerCase() === day.unitName!.toLowerCase() && d.fecha <= date).length;
    return n || null;
  }, [day, classDays, date]);
  const dayPlan = syl?.unit_plan?.find((p) => p.day === unitDayNum);
  const plan = day?.lessonPlan?.detached ? day.lessonPlan : dayPlan?.teacher_plan || day?.lessonPlan;
  const lib = syl?.activity_library || [];
  const games = (dayPlan?.activity_ids || []).map((id) => lib.find((a) => a.id === id)).filter(Boolean) as NonNullable<(typeof lib)[number]>[];
  const activityNamed = day?.activity ? lib.find((a) => a.name === day.activity) : undefined;
  if (activityNamed && !games.includes(activityNamed)) games.unshift(activityNamed);
  const teams = dailyTeams[date]?.teams?.length ? dailyTeams[date].teams : unit?.unit.baseTeams || [];
  const workout = day?.workoutId ? workouts.find((w) => w.id === day.workoutId) : undefined;
  const flagged = roster.filter((p) => p.availability === 'injured' || p.availability === 'out');
  const prettyDate = new Date(date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <span className="text-sm font-bold text-slate-700">Day:</span>
        <select value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
          {!classDays.some((d) => d.fecha === date) && <option value={date}>{date}</option>}
          {classDays.map((d) => <option key={d.fecha} value={d.fecha}>{d.fecha} · {d.unitName || d.activity || 'no plan yet'}</option>)}
        </select>
        <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Extra note for the sub (optional)" className="min-w-64 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        <button onClick={() => window.print()} className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-bold text-white"><Printer className="h-4 w-4" />Print</button>
      </div>

      <div className="print-area space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-slate-800 shadow-sm">
        <div className="border-b-2 border-slate-800 pb-2">
          <h1 className="text-2xl font-black">PE Sub Plan · Class {classId}</h1>
          <p className="font-semibold">{prettyDate}{day?.dia ? ` · Day ${day.dia} (${day.ciclo})` : ''}{day?.status === 'half-day' ? ' · Half day' : ''}</p>
        </div>

        {extra && <p className="rounded border-l-4 border-amber-500 bg-amber-50 p-2 font-semibold">{extra}</p>}

        <section>
          <h2 className="text-lg font-black">Today</h2>
          <p><strong>Unit:</strong> {day?.unitName || 'None scheduled'}{unitDayNum ? ` (day ${unitDayNum})` : ''}{dayPlan?.topic && dayPlan.topic.toLowerCase() !== day?.unitName?.toLowerCase() ? ` · ${dayPlan.topic}` : ''}</p>
          {day?.activity && <p><strong>Activity:</strong> {day.activity}</p>}
          {workout && <p><strong>Warm-up workout:</strong> {workout.workoutName} (students open it from the site's Daily Log)</p>}
          {plan?.goals && <p><strong>Goal:</strong> {plan.goals}</p>}
          {day?.lessonPlan?.classNote && <p><strong>Note for this class:</strong> {day.lessonPlan.classNote}</p>}
        </section>

        {plan?.timeline && plan.timeline.length > 0 && (
          <section>
            <h2 className="text-lg font-black">Schedule</h2>
            <table className="w-full text-sm">
              <tbody>
                {plan.timeline.map((t) => (
                  <tr key={t.id} className="border-b border-slate-200 align-top">
                    <td className="w-20 py-1 pr-2 font-bold">{t.time}</td>
                    <td className="py-1"><strong>{t.activity}</strong>{t.details ? ` · ${t.details}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {games.length > 0 && (
          <section>
            <h2 className="text-lg font-black">Games and rules</h2>
            {games.map((g) => (
              <div key={g.id} className="mb-2 break-inside-avoid">
                <h3 className="font-bold">{g.name}</h3>
                {g.overview && <p className="text-sm">{g.overview}</p>}
                {g.setup && <p className="text-sm"><strong>Setup:</strong> {g.setup}</p>}
                {g.equipment && <p className="text-sm"><strong>Equipment:</strong> {g.equipment}</p>}
                {(g.rules || []).some((r) => r.trim()) && <ul className="list-disc pl-5 text-sm">{(g.rules || []).filter((r) => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ul>}
              </div>
            ))}
          </section>
        )}

        {games.length === 0 && (syl?.rules || []).length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="text-lg font-black">{day?.unitName} rules</h2>
            <ul className="list-disc pl-5 text-sm">{(syl?.rules || []).filter((r) => r.trim()).slice(0, 12).map((r, i) => <li key={i}>{r}</li>)}</ul>
          </section>
        )}

        {(syl?.equipment || []).length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="text-lg font-black">Equipment to set out</h2>
            <ul className="columns-2 text-sm">{(syl?.equipment || []).map((e, i) => <li key={i}>☐ {e.name}{e.caption ? ` (${e.caption})` : ''}</li>)}</ul>
          </section>
        )}

        {teams.length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="text-lg font-black">Teams</h2>
            <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              {teams.map((t) => (
                <div key={t.id} className="rounded border border-slate-300 p-2">
                  <div className="font-bold">{t.name}</div>
                  {t.players.map((p) => <div key={p.id}>{p.name}</div>)}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="break-inside-avoid">
          <h2 className="text-lg font-black">Attendance ({roster.length})</h2>
          <div className="grid grid-cols-3 gap-x-4 text-sm">
            {[...roster].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
              <div key={p.id}>☐ {p.name}{p.availability === 'injured' ? ' (injured, sits out)' : p.availability === 'out' ? ' (out)' : ''}</div>
            ))}
          </div>
          {flagged.length > 0 && <p className="mt-1 text-xs">Students marked injured or out should not play today.</p>}
        </section>

        <section className="text-sm">
          <h2 className="text-lg font-black">If something goes wrong</h2>
          <p>Not enough time or space for the game? Play a simple tag game or relay races. Keep everyone moving and safe. Please leave a note on how it went and who was absent.</p>
        </section>
      </div>
    </div>
  );
}
