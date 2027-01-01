import { useState } from 'react';
import { HeartHandshake, Lock, Save } from 'lucide-react';
import type { Player, TeamNotes } from '../types';

interface Props {
  notes: TeamNotes | undefined;
  roster: Player[];
  onSave: (n: TeamNotes) => void;
}

/** Teacher-only notes on who works well together and who to keep apart. Never shown to
 *  students (it lives only in the private class record). */
export default function TeamNotesCard({ notes, roster, onSave }: Props) {
  const [text, setText] = useState(notes?.text || '');
  const [open, setOpen] = useState(false);
  const name = (id: string) => roster.find((p) => p.id === id)?.name || '?';
  const dirty = text !== (notes?.text || '');
  const chips = (lists: string[][] | undefined, cls: string, label: string) =>
    (lists || []).length > 0 && (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-bold text-slate-500">{label}</span>
        {(lists || []).map((l, i) => <span key={i} className={`rounded-full px-2 py-0.5 font-semibold ${cls}`}>{l.map(name).join(' + ')}</span>)}
      </div>
    );

  return (
    <div className="mb-4 rounded-xl border border-rose-200 bg-white shadow-sm">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 p-3 text-left">
        <HeartHandshake className="h-5 w-5 text-rose-500" />
        <span className="font-bold text-slate-800">Team notes</span>
        <span className="flex items-center gap-1 text-xs text-slate-400"><Lock className="h-3 w-3" />teacher only</span>
        <span className="ml-auto text-xs text-slate-500">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-slate-100 p-3">
          {chips(notes?.apart, 'bg-red-100 text-red-700', 'Keep apart:')}
          {chips(notes?.pairs, 'bg-emerald-100 text-emerald-700', 'Together:')}
          {chips(notes?.groups, 'bg-sky-100 text-sky-700', 'Friend groups:')}
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} placeholder="Who works well together, who to keep apart, anything to remember when making teams."
            className="w-full rounded-lg border border-slate-300 p-2 font-mono text-sm" />
          <div className="flex items-center gap-2">
            <button disabled={!dirty} onClick={() => onSave({ ...(notes || { text: '' }), text })} className="flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-40"><Save className="h-4 w-4" />Save notes</button>
            <span className="text-xs text-slate-500">Claude reads these notes when building teams. The coloured lists above are what it follows exactly; ask Claude to update them if they change.</span>
          </div>
        </div>
      )}
    </div>
  );
}
