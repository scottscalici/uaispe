import { useState } from 'react';
import { Award, BookOpen, Dices, HeartPulse, ListChecks, Music, Printer, Timer, Tv } from 'lucide-react';
import type {
  AttendanceMap, CalendarDay, ClassData, FitnessData, Match, SyllabusData, UnitAward, UnitData, Workout,
} from '../types';
import Scoreboard from './tools/Scoreboard';
import Timers from './tools/Timers';
import Picker from './tools/Picker';
import FillerGames from './tools/FillerGames';
import SubPlan from './tools/SubPlan';
import RuleCard from './tools/RuleCard';
import Awards from './tools/Awards';
import FitnessTracker from './tools/FitnessTracker';
import Soundboard from './tools/Soundboard';
import { todayStr } from '../gymUtils';

export type ToolTab = 'scoreboard' | 'timers' | 'sounds' | 'picker' | 'rules' | 'filler' | 'subplan' | 'awards' | 'fitness';

interface Props {
  activeClass: ClassData;
  unitData: UnitData;
  attendance: AttendanceMap;
  workouts: Workout[];
  onAddMatch: (m: Omit<Match, 'id'>) => void;
  onUpdateMatch: (id: number, updates: Partial<Match>) => void;
  onUpdateSyllabus: (s: SyllabusData) => void;
  onUpdateUnitSyllabus: (linkId: string, updater: (s: SyllabusData) => SyllabusData) => void;
  onUpdateCalendarDay: (dateStr: string, updates: Partial<CalendarDay>) => void;
  onUpdateAwards: (awards: UnitAward[]) => void;
  onUpdateFitness: (d: FitnessData) => void;
}

const TABS: { id: ToolTab; label: string; Icon: typeof Tv }[] = [
  { id: 'scoreboard', label: 'Scoreboard', Icon: Tv },
  { id: 'timers', label: 'Timers', Icon: Timer },
  { id: 'sounds', label: 'Soundboard', Icon: Music },
  { id: 'picker', label: 'Picker', Icon: Dices },
  { id: 'rules', label: 'Rule Card', Icon: BookOpen },
  { id: 'filler', label: 'Filler Games', Icon: ListChecks },
  { id: 'subplan', label: 'Sub Plan', Icon: Printer },
  { id: 'awards', label: 'Awards', Icon: Award },
  { id: 'fitness', label: 'Fitness', Icon: HeartPulse },
];

/** In-class tools for the teacher: projector scoreboard and timers, picker, rule card, filler
 *  games, sub plans, awards and fitness testing. */
export default function GymTools(p: Props) {
  const [tab, setTab] = useState<ToolTab>('scoreboard');
  const { activeClass, unitData } = p;
  const today = todayStr();
  const teamsToday = activeClass.dailyTeams?.[today]?.teams?.length ? activeClass.dailyTeams[today].teams : unitData.unit.baseTeams || [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap gap-2">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${tab === id ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {tab === 'scoreboard' ? (
        <Scoreboard key={unitData.id} unit={unitData.unit} schedule={unitData.schedule} dailyTeams={activeClass.dailyTeams || {}} onAddMatch={p.onAddMatch} onUpdateMatch={p.onUpdateMatch} />
      ) : tab === 'timers' ? (
        <Timers />
      ) : tab === 'sounds' ? (
        <Soundboard />
      ) : tab === 'picker' ? (
        <Picker roster={activeClass.roster} attendance={p.attendance} teams={teamsToday} unitName={unitData.unit.unit_name} />
      ) : tab === 'rules' ? (
        <RuleCard unit={unitData.unit} syllabus={unitData.syllabus} onUpdateSyllabus={p.onUpdateSyllabus} />
      ) : tab === 'filler' ? (
        <FillerGames units={activeClass.units || []} calendar={activeClass.masterCalendar || []} classId={activeClass.id} onUpdateUnitSyllabus={p.onUpdateUnitSyllabus} onUpdateCalendarDay={p.onUpdateCalendarDay} />
      ) : tab === 'subplan' ? (
        <SubPlan classId={activeClass.id} calendar={activeClass.masterCalendar || []} units={activeClass.units || []} roster={activeClass.roster} dailyTeams={activeClass.dailyTeams || {}} workouts={p.workouts} />
      ) : tab === 'awards' ? (
        <Awards unitName={unitData.unit.unit_name} roster={activeClass.roster} teams={unitData.unit.baseTeams || []} awards={unitData.awards || []} onChange={p.onUpdateAwards} />
      ) : (
        <FitnessTracker roster={activeClass.roster} data={activeClass.fitness} onChange={p.onUpdateFitness} />
      )}
    </div>
  );
}
