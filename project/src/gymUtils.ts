import type { SyllabusData } from './types';

/** Shared helpers for the Gym Tools tab (and the student pages that reuse them). */

const normalize = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Team logo in the PE repo: teams/<unit>/<team>.png (same rule as the rest of the app). */
export const teamLogoUrl = (unitName: string, teamName: string) =>
  !teamName || teamName === 'TBD'
    ? ''
    : `https://raw.githubusercontent.com/scottscalici/PE/main/teams/${normalize(unitName || 'unknown')}/${normalize(teamName)}.png`;

export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const formatClock = (totalSeconds: number, tenths = false) => {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const base = `${m}:${String(sec).padStart(2, '0')}`;
  return tenths && s < 60 ? `${sec}.${Math.floor((s * 10) % 10)}` : base;
};

let audioCtx: AudioContext | null = null;
const ctx = () => {
  if (!audioCtx) audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
};

/** A short beep. Call from a click first so the browser allows sound. */
export function beep(freq = 880, ms = 150, volume = 0.3) {
  try {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.value = volume;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + ms / 1000);
  } catch { /* no sound available */ }
}

/** Long, loud game-over horn. */
export function buzzer() {
  try {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 220;
    g.gain.setValueAtTime(0.5, c.currentTime);
    g.gain.setValueAtTime(0.5, c.currentTime + 1.1);
    g.gain.linearRampToValueAtTime(0, c.currentTime + 1.3);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 1.3);
  } catch { /* no sound available */ }
}

/** Toggle browser full screen on an element (for the projector). */
export function toggleFullscreen(el: HTMLElement | null) {
  if (!el) return;
  if (document.fullscreenElement) void document.exitFullscreen();
  else void el.requestFullscreen?.();
}

export const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** The rules for the Quick Rules / projector card: the starred ones, else the first five. */
export const quickRulesOf = (s: SyllabusData): string[] =>
  (s.quick_rules && s.quick_rules.length ? s.quick_rules : (s.rules || []).filter((r) => r.trim()).slice(0, 5));
