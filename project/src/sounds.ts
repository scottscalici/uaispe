/** Built-in soundboard sounds, made in the browser with Web Audio (no sound files, nothing
 *  copyrighted). Each returns roughly how long it lasts in ms. */

let ac: AudioContext | null = null;
export const audio = () => {
  if (!ac) ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ac.state === 'suspended') void ac.resume();
  return ac;
};

/** Master output for built-in sounds, so Stop can silence them. */
let master: GainNode | null = null;
const out = () => {
  const c = audio();
  if (!master) { master = c.createGain(); master.connect(c.destination); }
  return master;
};
export const setBuiltInVolume = (v: number) => { out().gain.value = v; };
export function stopBuiltIn() {
  if (!master) return;
  master.disconnect();
  const v = master.gain.value;
  master = null;
  out().gain.value = v;
}

const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, endFreq?: number) => {
  const c = audio(); const t = c.currentTime + start;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.setValueAtTime(vol, t + Math.max(0.02, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out()); o.start(t); o.stop(t + dur + 0.02);
  return o;
};

const noise = (start: number, dur: number, vol = 0.3, filterFreq = 2000, q = 1) => {
  const c = audio(); const t = c.currentTime + start;
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out()); s.start(t); s.stop(t + dur);
};

const whistle = (start: number, dur: number) => {
  const c = audio(); const t = c.currentTime + start;
  const o = tone(2900, start, dur, 'sine', 0.25);
  const lfo = c.createOscillator(); const lg = c.createGain();
  lfo.frequency.value = 28; lg.gain.value = 180; lfo.connect(lg).connect(o.frequency);
  lfo.start(t); lfo.stop(t + dur);
  noise(start, dur, 0.05, 3000, 2);
};

export interface BuiltInSound { id: string; name: string; emoji: string; color: string; play: () => number }

export const BUILT_IN_SOUNDS: BuiltInSound[] = [
  { id: 'whistle', name: 'Whistle', emoji: '📣', color: '#0ea5e9', play: () => { whistle(0, 0.6); return 700; } },
  { id: 'whistle3', name: 'Triple whistle', emoji: '📣', color: '#0284c7', play: () => { whistle(0, 0.25); whistle(0.35, 0.25); whistle(0.7, 0.7); return 1500; } },
  { id: 'airhorn', name: 'Air horn', emoji: '📯', color: '#dc2626', play: () => {
    [0, 0.45, 0.9].forEach((s, i) => [466, 587, 698].forEach((f) => tone(f, s, i === 2 ? 0.9 : 0.35, 'sawtooth', 0.12)));
    return 1900; } },
  { id: 'buzzer', name: 'Buzzer', emoji: '🚨', color: '#b91c1c', play: () => { tone(180, 0, 1.2, 'square', 0.2); tone(183, 0, 1.2, 'sawtooth', 0.15); return 1300; } },
  { id: 'countdown', name: '3-2-1 Go!', emoji: '⏱️', color: '#f59e0b', play: () => { [0, 1, 2].forEach((s) => tone(700, s, 0.25, 'square', 0.2)); tone(1400, 3, 0.8, 'square', 0.25); return 3900; } },
  { id: 'drumroll', name: 'Drumroll', emoji: '🥁', color: '#7c3aed', play: () => {
    let t = 0; for (let i = 0; i < 44; i++) { noise(t, 0.08, 0.12 + i * 0.006, 180, 0.8); t += 0.065; }
    noise(t, 0.6, 0.6, 250, 0.5); tone(90, t, 0.5, 'sine', 0.5, 50); noise(t, 1.2, 0.25, 5000, 0.6);
    return (t + 1.2) * 1000; } },
  { id: 'ding', name: 'Ding!', emoji: '🔔', color: '#16a34a', play: () => { tone(1318, 0, 1.2, 'sine', 0.3); tone(2636, 0, 0.6, 'sine', 0.1); return 1200; } },
  { id: 'correct', name: 'Correct', emoji: '✅', color: '#15803d', play: () => { tone(784, 0, 0.15, 'triangle', 0.3); tone(1047, 0.15, 0.35, 'triangle', 0.3); return 550; } },
  { id: 'wrong', name: 'Wrong', emoji: '❌', color: '#991b1b', play: () => { tone(220, 0, 0.35, 'square', 0.18); tone(165, 0.35, 0.6, 'square', 0.18); return 1000; } },
  { id: 'applause', name: 'Applause', emoji: '👏', color: '#ea580c', play: () => {
    for (let i = 0; i < 140; i++) noise(Math.random() * 2.6, 0.03 + Math.random() * 0.03, 0.15 + Math.random() * 0.15, 1200 + Math.random() * 2500, 1.5);
    return 2800; } },
  { id: 'fanfare', name: 'Fanfare', emoji: '🎺', color: '#ca8a04', play: () => {
    const n: [number, number, number][] = [[523, 0, 0.15], [523, 0.17, 0.15], [523, 0.34, 0.15], [659, 0.51, 0.45], [523, 0.98, 0.15], [659, 1.15, 0.2], [784, 1.37, 0.9]];
    n.forEach(([f, s, d]) => { tone(f, s, d, 'sawtooth', 0.12); tone(f * 2, s, d, 'square', 0.04); }); return 2400; } },
  { id: 'siren', name: 'Siren', emoji: '🚓', color: '#2563eb', play: () => { for (let i = 0; i < 3; i++) { tone(700, i * 0.9, 0.45, 'sawtooth', 0.12, 1300); tone(1300, i * 0.9 + 0.45, 0.45, 'sawtooth', 0.12, 700); } return 2800; } },
  { id: 'boing', name: 'Boing', emoji: '🤸', color: '#db2777', play: () => { tone(150, 0, 0.6, 'sine', 0.4, 600); tone(600, 0.2, 0.4, 'triangle', 0.1, 200); return 700; } },
  { id: 'slide', name: 'Sad trombone', emoji: '😢', color: '#64748b', play: () => {
    [[392, 0], [370, 0.45], [349, 0.9]].forEach(([f, s]) => tone(f, s, 0.4, 'sawtooth', 0.12));
    tone(330, 1.35, 1.1, 'sawtooth', 0.12, 290); return 2500; } },
  { id: 'powerup', name: 'Power up', emoji: '⚡', color: '#0891b2', play: () => { for (let i = 0; i < 10; i++) tone(300 + i * 90, i * 0.05, 0.08, 'square', 0.12); tone(1300, 0.5, 0.4, 'square', 0.12); return 950; } },
  { id: 'heartbeat', name: 'Tension', emoji: '💓', color: '#9f1239', play: () => { for (let i = 0; i < 5; i++) { tone(60, i * 0.8, 0.15, 'sine', 0.6, 40); tone(55, i * 0.8 + 0.22, 0.15, 'sine', 0.45, 38); } return 4000; } },
];
