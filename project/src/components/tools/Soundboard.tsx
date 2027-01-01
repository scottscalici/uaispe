import { useEffect, useRef, useState } from 'react';
import { EyeOff, Loader2, Maximize, Pencil, Square, Trash2, Upload, Volume2 } from 'lucide-react';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from '../../firebase';
import { saveSoundboard, subscribeToSoundboard, type SoundboardClip, type SoundboardConfig } from '../../firestore';
import { BUILT_IN_SOUNDS, setBuiltInVolume, stopBuiltIn } from '../../sounds';
import { toggleFullscreen } from '../../gymUtils';

const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#db2777', '#0891b2', '#ea580c', '#475569'];
const MAX_MB = 10;

type Btn = { id: string; name: string; emoji?: string; color: string; kind: 'built' | 'clip' };

/** Big tap-to-play buttons: built-in sounds plus the teacher's own uploaded clips.
 *  Number keys 1-9 play the first nine buttons; Esc stops everything. */
export default function Soundboard() {
  const [config, setConfig] = useState<SoundboardConfig>({ clips: [] });
  const [volume, setVolume] = useState(0.8);
  const [playing, setPlaying] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState<{ name: string; emoji: string; color: string; file: File | null }>({ name: '', emoji: '🎵', color: COLORS[0], file: null });
  const clipAudio = useRef<Record<string, HTMLAudioElement>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeToSoundboard(setConfig), []);
  useEffect(() => {
    setBuiltInVolume(volume);
    Object.values(clipAudio.current).forEach((a) => { a.volume = volume; });
  }, [volume]);

  const hidden = config.hiddenBuiltIns || [];
  const buttons: Btn[] = [
    ...config.clips.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, color: c.color, kind: 'clip' as const })),
    ...BUILT_IN_SOUNDS.filter((s) => editing || !hidden.includes(s.id)).map((s) => ({ id: s.id, name: s.name, emoji: s.emoji, color: s.color, kind: 'built' as const })),
  ];

  const mark = (id: string, ms: number) => {
    setPlaying((p) => ({ ...p, [id]: true }));
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => setPlaying((p) => ({ ...p, [id]: false })), ms);
  };

  const play = (b: Btn) => {
    if (b.kind === 'built') {
      const s = BUILT_IN_SOUNDS.find((x) => x.id === b.id);
      if (s) mark(b.id, s.play());
      return;
    }
    const clip = config.clips.find((c) => c.id === b.id);
    if (!clip) return;
    let a = clipAudio.current[clip.id];
    if (a && !a.paused) { a.pause(); a.currentTime = 0; setPlaying((p) => ({ ...p, [clip.id]: false })); return; }
    if (!a) { a = new Audio(clip.url); clipAudio.current[clip.id] = a; a.onended = () => setPlaying((p) => ({ ...p, [clip.id]: false })); }
    a.volume = volume; a.currentTime = 0;
    void a.play().then(() => setPlaying((p) => ({ ...p, [clip.id]: true }))).catch(() => setMsg(`Couldn't play ${clip.name}.`));
  };

  const stopAll = () => {
    stopBuiltIn();
    Object.values(clipAudio.current).forEach((a) => { a.pause(); a.currentTime = 0; });
    setPlaying({});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || editing) return;
      if (e.key === 'Escape') stopAll();
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && buttons[n - 1]) play(buttons[n - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const upload = async () => {
    const f = draft.file;
    if (!f || !draft.name.trim()) { setMsg('Pick a sound file and give it a name.'); return; }
    if (!f.type.startsWith('audio/')) { setMsg('That file isn\'t a sound file. Use MP3, M4A, WAV or OGG.'); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setMsg(`That file is over ${MAX_MB} MB. Trim it to a short clip first.`); return; }
    setUploading(true); setMsg('');
    try {
      const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, '_');
      const path = `sounds/${Date.now()}_${safe}`;
      const r = storageRef(storage, path);
      await uploadBytes(r, f, { contentType: f.type, cacheControl: 'public, max-age=31536000' });
      const url = await getDownloadURL(r);
      const clip: SoundboardClip = { id: `clip_${Date.now()}`, name: draft.name.trim(), emoji: draft.emoji || undefined, color: draft.color, url, path };
      await saveSoundboard({ ...config, clips: [...config.clips, clip] });
      setDraft({ name: '', emoji: '🎵', color: COLORS[(config.clips.length + 1) % COLORS.length], file: null });
      setMsg(`Added ${clip.name}.`);
    } catch (err) {
      setMsg(`Upload failed: ${(err as Error).message}`);
    } finally {
      setUploading(false);
    }
  };

  const removeClip = async (c: SoundboardClip) => {
    if (!confirm(`Delete "${c.name}"?`)) return;
    await saveSoundboard({ ...config, clips: config.clips.filter((x) => x.id !== c.id) });
    try { await deleteObject(storageRef(storage, c.path)); } catch { /* already gone */ }
  };

  const renameClip = async (c: SoundboardClip) => {
    const name = prompt('Button name', c.name);
    if (!name?.trim()) return;
    await saveSoundboard({ ...config, clips: config.clips.map((x) => (x.id === c.id ? { ...x, name: name.trim() } : x)) });
  };

  const toggleHidden = async (id: string) => {
    const next = hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id];
    await saveSoundboard({ ...config, hiddenBuiltIns: next });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Volume2 className="h-4 w-4" />
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
        </label>
        <button onClick={stopAll} className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-bold text-white"><Square className="h-4 w-4" />Stop all</button>
        <button onClick={() => setEditing((e) => !e)} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${editing ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-700'}`}><Pencil className="h-4 w-4" />{editing ? 'Done editing' : 'Add / edit sounds'}</button>
        <span className="text-xs text-slate-400">Keys 1–9 play the first nine buttons · Esc stops</span>
        <button onClick={() => toggleFullscreen(boxRef.current)} className="ml-auto flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white"><Maximize className="h-4 w-4" />Full screen</button>
      </div>

      {editing && (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <h3 className="font-bold text-emerald-900">Add your own sound</h3>
          <p className="text-xs text-emerald-800">MP3, M4A, WAV or OGG, under {MAX_MB} MB. Short clips work best. Only add sounds you're allowed to use. Anyone with the link could play an uploaded file.</p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0] || null; setDraft((d) => ({ ...d, file: f, name: d.name || (f ? f.name.replace(/\.[^.]+$/, '') : '') })); }} className="text-sm" />
            <input value={draft.emoji} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} className="w-14 rounded-lg border px-2 py-1.5 text-center" />
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Button name" className="rounded-lg border px-3 py-1.5" />
            <div className="flex gap-1">
              {COLORS.map((c) => <button key={c} onClick={() => setDraft({ ...draft, color: c })} className={`h-7 w-7 rounded-full ${draft.color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`} style={{ background: c }} />)}
            </div>
            <button onClick={upload} disabled={uploading} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white disabled:opacity-50">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload</button>
          </div>
          <p className="text-xs text-emerald-800">While editing: built-in buttons show an eye to hide or show them. Your own buttons can be renamed or deleted.</p>
        </div>
      )}
      {msg && <p className="rounded-lg bg-slate-800 p-2 text-sm text-white">{msg}</p>}

      <div ref={boxRef} className="grid content-start gap-3 rounded-2xl bg-slate-900 p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {buttons.map((b, i) => {
          const clip = b.kind === 'clip' ? config.clips.find((c) => c.id === b.id) : undefined;
          const isHidden = b.kind === 'built' && hidden.includes(b.id);
          return (
            <div key={b.id} className={`relative ${isHidden ? 'opacity-40' : ''}`}>
              <button onClick={() => play(b)}
                className={`flex h-32 w-full flex-col items-center justify-center gap-1 rounded-2xl text-white shadow-lg transition active:scale-95 ${playing[b.id] ? 'scale-105 ring-4 ring-white' : ''}`}
                style={{ background: `linear-gradient(160deg, ${b.color}, ${b.color}cc)` }}>
                <span className="text-4xl">{b.emoji || '🎵'}</span>
                <span className="px-2 text-center text-lg font-black leading-tight">{b.name}</span>
                {i < 9 && <span className="absolute left-2 top-2 rounded bg-black/30 px-1.5 text-xs font-bold">{i + 1}</span>}
              </button>
              {editing && clip && (
                <div className="absolute right-2 top-2 flex gap-1">
                  <button onClick={() => renameClip(clip)} className="rounded bg-black/40 p-1 text-white" title="Rename"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => removeClip(clip)} className="rounded bg-black/40 p-1 text-white" title="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
              {editing && b.kind === 'built' && (
                <button onClick={() => toggleHidden(b.id)} className="absolute right-2 top-2 rounded bg-black/40 p-1 text-white" title={isHidden ? 'Show' : 'Hide'}><EyeOff className="h-4 w-4" /></button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
