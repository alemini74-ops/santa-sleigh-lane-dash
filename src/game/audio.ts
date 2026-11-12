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

// ---------- Original procedural music ----------
// Style 0: menu/finale  1: levels 1-2 cheerful  2: level 3 storm  3+: levels 4-10, faster and denser.
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// I - vi - IV - V in C major (cheerful) / i - VI - III - VII in A minor (storm)
const PROG_MAJOR = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
const PROG_MINOR = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
// Original melody contour (scale-degree offsets into the current chord + passing tones)
const MEL_A = [2, -1, 1, 0, 2, 3, 2, -1, 1, 0, -1, 0, 1, -1, 0, -1];
const MEL_B = [0, 1, 2, 3, 2, 1, 2, -1, 3, 2, 1, 0, 1, 2, 0, -1];

function scheduleStep(t: number, s: number, sixteenth: number) {
  const minor = style === 2 || style >= 8;
  const prog = minor ? PROG_MINOR : PROG_MAJOR;
  const bar = Math.floor(s / 16) % 4, pos = s % 16;
  const chord = prog[bar] ?? [60, 64, 67];
  const root = chord[0] ?? 60;
  const intensity = Math.min(1, style / 8);
  // bass
  if (pos % 4 === 0) tone(musicBus, midi(root - 24), t, sixteenth * 3.5, "triangle", 0.16);
  if (style >= 3 && pos % 4 === 2) tone(musicBus, midi(root - 12), t, sixteenth * 1.5, "triangle", 0.09);
  // arpeggio (denser with intensity)
  if (pos % (style >= 4 ? 1 : 2) === 0) {
    const n = chord[(pos >> (style >= 4 ? 0 : 1)) % 3] ?? root;
    tone(musicBus, midi(n + 12), t, sixteenth * 1.4, "sine", 0.045 + intensity * 0.02);
  }
  // melody on eighths
  if (pos % 2 === 0) {
    const contour = (Math.floor(s / 64) % 2 === 0 ? MEL_A : MEL_B)[(pos / 2 + bar * 2) % 16] ?? -1;
    if (contour >= 0) {
      const scale = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
      const deg = ((chord.indexOf(root) + contour * 2) % 7 + 7) % 7;
      const m = root + 12 + (scale[deg] ?? 0);
      tone(musicBus, midi(m), t, sixteenth * 1.8, style === 2 ? "sawtooth" : "triangle", style === 2 ? 0.035 : 0.07);
      tone(musicBus, midi(m + 12), t, sixteenth * 0.8, "sine", 0.02); // bell sparkle
    }
  }
  // sleigh bells / percussion
  if (pos % 2 === 1 || style >= 5) noise(musicBus, t, 0.05, 0.03 + intensity * 0.03, "highpass", 7000);
  if (style >= 3 && pos % 8 === 4) noise(musicBus, t, 0.12, 0.08, "bandpass", 1800, 900);
  if (style >= 2 && pos % 4 === 0) tone(musicBus, 90, t, 0.15, "sine", 0.12 + intensity * 0.06, 45);
  // storm drone
  if (style === 2 && pos === 0 && bar % 2 === 0) noise(musicBus, t, sixteenth * 32, 0.05, "bandpass", 250, 700, 2);
}

export function playMusic(newStyle: number) {
  initAudio();
  if (!ctx) return;
  if (schedTimer !== null && newStyle === style) return;
  stopMusic();
  style = newStyle;
  const bpm = style === 0 ? 108 : 112 + Math.max(0, style - 1) * 7;
  const sixteenth = 60 / bpm / 4;
  nextTime = ctx.currentTime + 0.1; step = 0;
  schedTimer = window.setInterval(() => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 0.25) { scheduleStep(nextTime, step, sixteenth); nextTime += sixteenth; step++; }
  }, 60);
}
export function stopMusic() { if (schedTimer !== null) { clearInterval(schedTimer); schedTimer = null; } }
/** Music style for a level: 1-2 cheerful, 3 storm, 4-10 progressively faster. */
export const musicStyleForLevel = (n: number) => (n <= 2 ? 1 : n === 3 ? 2 : n);

// Compatibility with the current game screens
export const startMusic = () => playMusic(1);
export const isMuted = () => !musicOn && !sfxOn;
export function setMuted(m: boolean) { setMusicOn(!m); setSfxOn(!m); }
