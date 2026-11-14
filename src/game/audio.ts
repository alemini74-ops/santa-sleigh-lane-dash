// All audio is synthesized live with WebAudio: original melodies, no copyrighted music, no files.
let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicOn = true, sfxOn = true;
let schedTimer: number | null = null;
let style = 1, nextTime = 0, step = 0;

const MUSIC_VOL = 0.5, SFX_VOL = 0.7;

export function initAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? SFX_VOL : 0; sfxBus.connect(comp);
  }
  if (ctx.state === "suspended") void ctx.resume();
}
export const audioPrefs = () => ({ music: musicOn, sfx: sfxOn });
export function setMusicOn(v: boolean) { musicOn = v; if (ctx && musicBus) musicBus.gain.setTargetAtTime(v ? MUSIC_VOL : 0, ctx.currentTime, 0.05); }
export function setSfxOn(v: boolean) { sfxOn = v; if (ctx && sfxBus) sfxBus.gain.setTargetAtTime(v ? SFX_VOL : 0, ctx.currentTime, 0.05); }

function tone(bus: GainNode | null, freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.3, slideTo?: number) {
  if (!ctx || !bus) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(bus); o.start(start); o.stop(start + dur + 0.05);
}
let noiseBuf: AudioBuffer | null = null;
function noise(bus: GainNode | null, start: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1?: number, q = 1) {
  if (!ctx || !bus) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, start);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, start + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.3, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  s.connect(f).connect(g).connect(bus); s.start(start, Math.random()); s.stop(start + dur + 0.05);
}
const now = () => (ctx ? ctx.currentTime : 0);

export const sfx = {
  gift() { const t = now(); [784, 988, 1175].forEach((f, i) => tone(sfxBus, f, t + i * 0.055, 0.18, "triangle", 0.22)); },
  star() { const t = now(); [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(sfxBus, f, t + i * 0.045, 0.35, "sine", 0.18)); },
  hit() { const t = now(); noise(sfxBus, t, 0.4, 0.8, "lowpass", 900, 120); tone(sfxBus, 180, t, 0.35, "square", 0.12, 60); },
  move() { noise(sfxBus, now(), 0.14, 0.12, "bandpass", 1800, 4000, 2); },
  wind(strength = 1) { const t = now(); noise(sfxBus, t, 2.2, 0.25 * strength, "bandpass", 300, 1400, 3); noise(sfxBus, t + 0.4, 1.6, 0.15 * strength, "bandpass", 900, 350, 4); },
  warning() { const t = now(); [0, 0.3].forEach((d) => tone(sfxBus, 660, t + d, 0.22, "square", 0.08, 440)); },
  complete() { const t = now(); [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(sfxBus, f, t + i * 0.1, 0.4, "triangle", 0.2)); [1568, 2093].forEach((f) => tone(sfxBus, f, t + 0.7, 0.9, "sine", 0.12)); },
  over() { const t = now(); [523, 466, 392, 330].forEach((f, i) => tone(sfxBus, f, t + i * 0.18, 0.35, "triangle", 0.22)); },
  click() { tone(sfxBus, 880, now(), 0.08, "sine", 0.18); },
  level() { sfx.complete(); },
};

// ---------- Original Christmas-style procedural music ----------
// 5 original carol-flavored tracks, one every 2 levels: 1-2 village, 3-4 storm,
// 5-6 forest, 7-8 ice, 9-10 finale. Style 0 = menu (slow village). All original melodies.
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// I - vi - IV - V (major) / i - VI - III - VII (minor)
const PROG_MAJOR = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
const PROG_MINOR = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const SCALE_MAJOR = [0, 2, 4, 5, 7, 9, 11];
const SCALE_MINOR = [0, 2, 3, 5, 7, 8, 10];

interface MusicStyle {
  bpm: number; minor: boolean; transpose: number;
  lead: OscillatorType; leadVol: number;
  bells: number; arpEvery: number; driving: boolean; drone: boolean;
  mel: number[][];
}
// Original bell-like melodic phrases (scale degrees, -1 = rest), 8 eighth-notes per bar, 2 alternating phrases per track.
const STYLES: MusicStyle[] = [
  { bpm: 116, minor: false, transpose: 0, lead: "triangle", leadVol: 0.07, bells: 0.045, arpEvery: 2, driving: false, drone: false,
    mel: [[0, 2, 4, 4, 5, 4, 2, -1], [4, 5, 6, 6, 5, 4, 2, 0]] },
  { bpm: 132, minor: true, transpose: 0, lead: "sawtooth", leadVol: 0.035, bells: 0.05, arpEvery: 1, driving: true, drone: true,
    mel: [[0, -1, 3, 2, 1, -1, 0, -1], [5, 4, 3, 2, 3, 4, 2, 1]] },
  { bpm: 124, minor: false, transpose: 7, lead: "sine", leadVol: 0.075, bells: 0.055, arpEvery: 2, driving: false, drone: false,
    mel: [[4, 2, 0, 2, 4, -1, 5, 4], [6, 5, 4, 2, 4, 5, 4, 2]] },
  { bpm: 140, minor: true, transpose: 2, lead: "square", leadVol: 0.03, bells: 0.06, arpEvery: 1, driving: true, drone: false,
    mel: [[6, 5, 4, 5, 6, -1, 4, 3], [3, 4, 5, 6, 5, 4, 3, 1]] },
  { bpm: 150, minor: false, transpose: 5, lead: "triangle", leadVol: 0.08, bells: 0.07, arpEvery: 1, driving: true, drone: false,
    mel: [[0, 4, 6, 4, 5, 6, 4, -1], [6, 5, 4, 5, 6, 4, 2, 0]] },
];

function scheduleStep(t: number, s: number, sixteenth: number, cfg: MusicStyle) {
  const prog = cfg.minor ? PROG_MINOR : PROG_MAJOR;
  const bar = Math.floor(s / 16) % 4, pos = s % 16;
  const chord = prog[bar] ?? [60, 64, 67];
  const root = (chord[0] ?? 60) + cfg.transpose;
  // bass
  if (pos % 4 === 0) tone(musicBus, midi(root - 24), t, sixteenth * 3.5, "triangle", 0.16);
  if (cfg.driving && pos % 4 === 2) tone(musicBus, midi(root - 12), t, sixteenth * 1.5, "triangle", 0.09);
  // arpeggio
  if (pos % cfg.arpEvery === 0) {
    const n = chord[(pos >> (cfg.arpEvery === 1 ? 0 : 1)) % 3] ?? 60;
    tone(musicBus, midi(n + 12 + cfg.transpose), t, sixteenth * 1.4, "sine", 0.05);
  }
  // melody on eighths, alternating the two phrases every 4 bars
  if (pos % 2 === 0) {
    const phrase = cfg.mel[Math.floor(s / 64) % 2] ?? cfg.mel[0] ?? [];
    const deg = phrase[(pos / 2 + bar * 2) % 8] ?? -1;
    if (deg >= 0) {
      const scale = cfg.minor ? SCALE_MINOR : SCALE_MAJOR;
      const m = root + 12 + (scale[deg % 7] ?? 0);
      tone(musicBus, midi(m), t, sixteenth * 1.8, cfg.lead, cfg.leadVol);
      tone(musicBus, midi(m + 12), t, sixteenth * 0.8, "sine", 0.022); // bell sparkle
    }
  }
  // sleigh bells / percussion
  if (pos % 2 === 1) noise(musicBus, t, 0.05, cfg.bells, "highpass", 7500);
  if (cfg.driving && pos % 8 === 4) noise(musicBus, t, 0.12, 0.08, "bandpass", 1800, 900);
  if (cfg.driving && pos % 4 === 0) tone(musicBus, 90, t, 0.15, "sine", 0.14, 45);
  // storm drone
  if (cfg.drone && pos === 0 && bar % 2 === 0) noise(musicBus, t, sixteenth * 32, 0.05, "bandpass", 250, 700, 2);
}

export function playMusic(newStyle: number) {
  initAudio();
  if (!ctx) return;
  if (schedTimer !== null && newStyle === style) return;
  stopMusic();
  style = newStyle;
  const cfg = STYLES[Math.max(0, Math.min(STYLES.length - 1, newStyle - 1))] as MusicStyle;
  const bpm = newStyle === 0 ? 104 : cfg.bpm;
  const sixteenth = 60 / bpm / 4;
  nextTime = ctx.currentTime + 0.1; step = 0;
  schedTimer = window.setInterval(() => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 0.25) { scheduleStep(nextTime, step, sixteenth, cfg); nextTime += sixteenth; step++; }
  }, 60);
}
export function stopMusic() { if (schedTimer !== null) { clearInterval(schedTimer); schedTimer = null; } }
/** A new original Christmas-style track every 2 levels: 1-2, 3-4, 5-6, 7-8, 9-10. */
export const musicStyleForLevel = (n: number) => Math.min(5, Math.max(1, Math.ceil(n / 2)));

// Compatibility with the current game screens
export const startMusic = () => playMusic(1);
export const isMuted = () => !musicOn && !sfxOn;
export function setMuted(m: boolean) { setMusicOn(!m); setSfxOn(!m); }
