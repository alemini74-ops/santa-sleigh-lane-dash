// Audio uses WebAudio: traditional/public-domain Christmas tunes, new arrangements, no external recordings.
import { CAROLS, melodyAtStep, type Carol } from "./carols";
export { musicStyleForLevel } from "./carols";
let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicOn = true, sfxOn = true;
let schedTimer: number | null = null;
let style = 1, nextTime = 0, step = 0;

const MUSIC_VOL = 0.35, SFX_VOL = 0.45;

export function initAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(comp);
    // Soft echo gives a warm "hall" instead of a dry toy-keyboard sound.
    const d = ctx.createDelay(1); d.delayTime.value = 0.23; const fb = ctx.createGain(); fb.gain.value = 0.28;
    const wet = ctx.createGain(); wet.gain.value = 0.3; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2500;
    musicBus.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(wet).connect(comp);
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

// Traditional Christmas melodies with newly synthesized celesta, bells and accompaniment.
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// Warm voice: detuned saws through a lowpass with gentle vibrato and soft attack.
function voice(freq: number, start: number, dur: number, vol: number, cutoff = 1800, attack = 0.03) {
  if (!ctx || !musicBus) return;
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = 0.7;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(vol, start + attack); g.gain.setTargetAtTime(vol * 0.7, start + attack, dur * 0.4);
  g.gain.setTargetAtTime(0.0001, start + dur, 0.08);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.value = freq * 0.004;
  lfo.connect(lg);
  for (const det of [-7, 7]) {
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = det;
    lg.connect(o.frequency); o.connect(f); o.start(start); o.stop(start + dur + 0.5);
  }
  lfo.start(start); lfo.stop(start + dur + 0.5);
  f.connect(g).connect(musicBus);
}
function bell(start: number, vol: number) { noise(musicBus, start, 0.12, vol, "bandpass", 9000, 7000, 3); }
// Pick a I / IV / V / vi chord (C major) that contains the melody note.
const CHORDS = [[0, 4, 7], [5, 9, 0], [7, 11, 2], [9, 0, 4]] as const;
const chordFor = (pitch: number) => CHORDS.find((c) => (c as readonly number[]).includes(pitch % 12)) ?? CHORDS[0];

function scheduleStep(t: number, s: number, sixteenth: number, carol: Carol, track: number) {
  const note = melodyAtStep(carol, s);
  if (note && note.pitch > 0) {
    const duration = note.beats * sixteenth * 4;
    voice(midi(note.pitch), t, duration * 0.85, 0.085, 2000);
    tone(musicBus, midi(note.pitch + 12), t, Math.min(duration, 0.5), "sine", 0.03);
  }
  const barSteps = carol.beatsPerBar * 4;
  const pos = s % barSteps;
  if (pos % 4 === 0) {
    const n = melodyAtStep(carol, s) ?? { pitch: 72, beats: 1 };
    const ch = chordFor(n.pitch);
    const beatLen = sixteenth * 4;
    if (pos === 0) {
      tone(musicBus, midi(36 + ch[0]), t, beatLen * 1.8, "sine", 0.16);
      tone(musicBus, midi(48 + ch[0]), t, beatLen * 1.2, "triangle", 0.05);
      ch.slice(0, 2).forEach((pc) => voice(midi(60 + pc - (pc > 7 ? 12 : 0)), t, sixteenth * barSteps * 0.75, 0.015, 750, 0.15));    } else tone(musicBus, midi(43 + ch[2] - (ch[2] > 5 ? 12 : 0)), t, beatLen * 0.9, "sine", 0.1);
  }
  // Sleigh bells on the beat (lighter for Silent Night).
  if (track !== 3 && pos % 4 === 0) bell(t, 0.025);
  if (track !== 3 && pos % 4 === 2) bell(t, 0.01);
}

export function playMusic(newStyle: number) {
  initAudio();
  if (!ctx) return;
  if (schedTimer !== null && newStyle === style) return;
  stopMusic();
  style = newStyle;
  const carol = CAROLS[Math.max(0, Math.min(CAROLS.length - 1, newStyle - 1))];
  if (!carol) return;
  const bpm = newStyle === 0 ? 108 : carol.bpm;
  const sixteenth = 60 / bpm / 4;
  console.log("AUDIO TEST", {
    bpm,
    currentTime: ctx.currentTime,
    sampleRate: ctx.sampleRate,
    state: ctx.state
  });
  nextTime = ctx.currentTime + 0.1; step = 0;
  schedTimer = window.setInterval(() => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 0.15) { scheduleStep(nextTime, step, sixteenth, carol, newStyle); nextTime += sixteenth; step++; }
  }, 60);
}
export function stopMusic() { if (schedTimer !== null) { clearInterval(schedTimer); schedTimer = null; } }

// Compatibility with the current game screens
export const startMusic = () => playMusic(1);
export const isMuted = () => !musicOn && !sfxOn;
export function setMuted(m: boolean) { setMusicOn(!m); setSfxOn(!m); }
