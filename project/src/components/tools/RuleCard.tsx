import { useRef } from 'react';
import { Maximize, Star } from 'lucide-react';
import type { SyllabusData, Unit } from '../../types';
import { quickRulesOf, teamLogoUrl, toggleFullscreen } from '../../gymUtils';

interface Props {
  unit: Unit;
  syllabus: SyllabusData;
  onUpdateSyllabus: (s: SyllabusData) => void;
}

/** Big rule card for the projector, plus picking which rules students see on their Quick
 *  Rules card. */
export default function RuleCard({ unit, syllabus, onUpdateSyllabus }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const all = (syllabus.rules || []).filter((r) => r.trim());
  const starred = syllabus.quick_rules || [];
  const shown = quickRulesOf(syllabus);
  const longest = Math.max(0, ...shown.map((x) => x.length));
  const size = longest > 220 ? 'text-[2vh]' : longest > 120 ? 'text-[2.5vh]' : 'text-[3.2vh]';

  const toggle = (r: string) => {
    const next = starred.includes(r) ? starred.filter((x) => x !== r) : [...starred, r];
    onUpdateSyllabus({ ...syllabus, quick_rules: next.length ? next : undefined });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-2">
        <div className="flex justify-end"><button onClick={() => toggleFullscreen(ref.current)} className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white"><Maximize className="h-4 w-4" />Full screen</button></div>
        <div ref={ref} className="flex min-h-[65vh] flex-col overflow-hidden rounded-2xl bg-slate-900 text-white">
          {syllabus.header_image && <img src={syllabus.header_image} alt="" className="h-[22vh] w-full object-cover opacity-80" />}
          <div className="flex flex-1 flex-col gap-4 p-6">
            <h2 className="text-center text-[6vh] font-black leading-none text-amber-300">{syllabus.display_name || unit.unit_name}</h2>
            {shown.length === 0 ? <p className="text-center text-xl text-slate-400">No rules written for this unit yet. Add them in the Builder.</p> : (
              <ol className="mx-auto max-w-4xl space-y-3">
                {shown.map((r, i) => (
                  <li key={i} className={`flex gap-4 ${size} font-semibold leading-snug`}>
                    <span className="flex h-[5vh] w-[5vh] shrink-0 items-center justify-center rounded-full bg-amber-400 font-black text-slate-900">{i + 1}</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ol>
            )}
            {(unit.baseTeams || []).length > 0 && (
              <div className="mt-auto flex flex-wrap items-center justify-center gap-4 pt-4">
                {unit.baseTeams.map((t) => (
                  <img key={t.id} src={teamLogoUrl(unit.unit_name, t.name)} alt={t.name} title={t.name} className="h-[9vh] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <aside className="h-fit rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="font-bold text-slate-800">Pick the key rules</h3>
        <p className="mb-3 text-xs text-slate-500">Star 3–5 rules. They show on this card and on the students' Quick Rules card. With none starred, the first 5 show.</p>
        {all.length === 0 && <p className="text-sm text-slate-500">No rules yet.</p>}
        <ul className="space-y-1">
          {all.map((r, i) => (
            <li key={i}>
              <button onClick={() => toggle(r)} className={`flex w-full items-start gap-2 rounded-lg p-1.5 text-left text-sm hover:bg-slate-50 ${starred.includes(r) ? 'bg-amber-50' : ''}`}>
                <Star className={`mt-0.5 h-4 w-4 shrink-0 ${starred.includes(r) ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
                <span>{r}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
