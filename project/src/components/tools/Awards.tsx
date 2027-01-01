import { useState } from 'react';
import { Plus, Trash2, Trophy } from 'lucide-react';
import type { Player, Team, UnitAward } from '../../types';

interface Props {
  unitName: string;
  roster: Player[];
  teams: Team[];
  awards: UnitAward[];
  onChange: (awards: UnitAward[]) => void;
}

const PRESETS: { title: string; emoji: string }[] = [
  { title: 'Champions', emoji: '🏆' },
  { title: 'MVP', emoji: '⭐' },
  { title: 'Best Teammate', emoji: '🤝' },
  { title: 'Hustle Award', emoji: '⚡' },
  { title: 'Sportsmanship', emoji: '🙌' },
  { title: 'Most Improved', emoji: '📈' },
  { title: 'Play of the Unit', emoji: '🎯' },
];

/** End-of-unit awards for this class. Students see them on their Teams & Schedule page. */
export default function Awards({ unitName, roster, teams, awards, onChange }: Props) {
  const [title, setTitle] = useState('MVP');
  const [emoji, setEmoji] = useState('⭐');
  const [players, setPlayers] = useState<string[]>([]);
  const [teamName, setTeamName] = useState('');
  const [note, setNote] = useState('');

  const add = () => {
    if (!title.trim() || (players.length === 0 && !teamName)) return;
    onChange([...awards, { id: `aw_${Date.now()}`, title: title.trim(), emoji, playerIds: players, teamName: teamName || undefined, note: note.trim() || undefined }]);
    setPlayers([]); setTeamName(''); setNote('');
  };

  const nameOf = (id: string) => roster.find((p) => p.id === id)?.name || '(removed)';
  const sorted = [...roster].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="font-bold text-slate-800">Give an award for {unitName}</h3>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.title} onClick={() => { setTitle(p.title); setEmoji(p.emoji); }} className={`rounded-full px-3 py-1 text-sm font-semibold ${title === p.title ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-600'}`}>{p.emoji} {p.title}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={emoji} onChange={(e) => setEmoji(e.target.value)} className="w-14 rounded-lg border px-2 py-1.5 text-center" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Award name" className="flex-1 rounded-lg border px-3 py-1.5" />
        </div>
        {teams.length > 0 && (
          <select value={teamName} onChange={(e) => setTeamName(e.target.value)} className="w-full rounded-lg border px-3 py-1.5">
            <option value="">No team (students only)</option>
            {teams.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
        )}
        <div>
          <div className="mb-1 text-sm font-semibold text-slate-600">Students ({players.length} picked)</div>
          <div className="grid max-h-56 grid-cols-2 gap-1 overflow-auto rounded-lg border p-2 text-sm">
            {sorted.map((p) => (
              <label key={p.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={players.includes(p.id)} onChange={(e) => setPlayers(e.target.checked ? [...players, p.id] : players.filter((x) => x !== p.id))} />
                {p.name}
              </label>
            ))}
          </div>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? (optional, students will see this)" className="w-full rounded-lg border px-3 py-1.5" />
        <button onClick={add} className="flex items-center gap-1 rounded-lg bg-blue-600 px-4 py-2 font-bold text-white"><Plus className="h-4 w-4" />Add award</button>
        <p className="text-xs text-slate-400">Tip: run a student vote first from the Polls tab, then enter the winners here.</p>
      </div>

      <div className="space-y-2">
        <h3 className="flex items-center gap-2 font-bold text-slate-800"><Trophy className="h-5 w-5 text-amber-500" />Awards given ({awards.length})</h3>
        {awards.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500">None yet.</p>}
        {awards.map((a) => (
          <div key={a.id} className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <div className="text-3xl">{a.emoji || '🏅'}</div>
            <div className="flex-1">
              <div className="font-black text-amber-900">{a.title}</div>
              <div className="text-sm text-slate-700">{[a.teamName, ...a.playerIds.map(nameOf)].filter(Boolean).join(', ')}</div>
              {a.note && <div className="text-xs italic text-slate-500">{a.note}</div>}
            </div>
            <button onClick={() => onChange(awards.filter((x) => x.id !== a.id))} className="text-slate-400 hover:text-red-600" title="Remove"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
