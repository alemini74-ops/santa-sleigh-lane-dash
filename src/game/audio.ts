// Synthesized Christmas SFX + jingle music via WebAudio (no external files).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicTimer: number | null = null;
let muted = false;

export function initAudio() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}
export function isMuted() { return muted; }
export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.02);
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.3) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start: number, dur: number, vol = 0.4, freq = 600) {
  if (!ctx || !master) return;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(master);
  s.start(start);
}

export const sfx = {
  gift() { if (!ctx) return; const t = ctx.currentTime; [784, 988, 1175].forEach((f, i) => tone(f, t + i * 0.06, 0.18, "triangle", 0.25)); },
  star() { if (!ctx) return; const t = ctx.currentTime; [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.05, 0.3, "sine", 0.22)); },
  hit() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.35, 0.7, 500); tone(140, t, 0.3, "square", 0.15); },
  move() { if (!ctx) return; noise(ctx.currentTime, 0.12, 0.12, 2200); },
  level() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.09, 0.22, "triangle", 0.25)); },
  over() { if (!ctx) return; const t = ctx.currentTime; [523, 466, 392, 330].forEach((f, i) => tone(f, t + i * 0.18, 0.35, "triangle", 0.25)); },
  click() { if (!ctx) return; tone(880, ctx.currentTime, 0.08, "sine", 0.2); },
};

// Jingle Bells (public domain) melody loop
const N: Record<string, number> = { E: 659, G: 784, C: 523, D: 587, F: 698, A: 440, B: 494, g: 392 };
const MEL: [string, number][] = [
  ["E",1],["E",1],["E",2],["E",1],["E",1],["E",2],["E",1],["G",1],["C",1.5],["D",0.5],["E",4],
  ["F",1],["F",1],["F",1.5],["F",0.5],["F",1],["E",1],["E",1],["E",0.5],["E",0.5],["E",1],["D",1],["D",1],["E",1],["D",2],["G",2],
];
export function startMusic() {
  if (!ctx || musicTimer !== null) return;
  const beat = 0.22;
  const play = () => {
    if (!ctx) return;
    let t = ctx.currentTime + 0.05;
    for (const [n, l] of MEL) {
      tone(N[n] ?? 440, t, l * beat * 0.9, "triangle", 0.07);
      tone((N[n] ?? 440) / 2, t, l * beat * 0.5, "sine", 0.04);
      t += l * beat;
    }
    // sleigh bells
    for (let i = 0; i < 32; i++) noise(ctx.currentTime + 0.05 + i * beat * 1, 0.05, 0.05, 8000);
  };
  play();
  const len = MEL.reduce((a, [, l]) => a + l, 0) * 0.22 * 1000;
  musicTimer = window.setInterval(play, len);
}
export function stopMusic() {
  if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
}
