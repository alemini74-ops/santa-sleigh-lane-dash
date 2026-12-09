import Phaser from "phaser";
import bgUrl from "@/assets/game/bg.jpg";
import bgForestUrl from "@/assets/game/bg_forest.jpg";
import bgIceUrl from "@/assets/game/bg_ice.jpg";
import bgPolarUrl from "@/assets/game/bg_polar.jpg";
import bgCastleUrl from "@/assets/game/bg_castle.jpg";
import sleighUrl from "@/assets/game/sleigh.png";
import giftUrl from "@/assets/game/gift.png";
import santaUrl from "@/assets/game/santa.png";
import santaFinaleUrl from "@/assets/game/santa-finale.png";
import finaleMusicUrl from "@/assets/audio/finale-nor.wav";
import starUrl from "@/assets/game/star.png";
import snowmanUrl from "@/assets/game/snowman.png";
import treeUrl from "@/assets/game/tree.png";
import logUrl from "@/assets/game/log.png";
import iceUrl from "@/assets/game/ice.png";
import { initAudio, sfx, playMusic, stopMusic, setMusicOn, setSfxOn, musicStyleForLevel } from "./audio";
import { POINTS, START_LIVES, MAX_LEVEL, getLevel, isUnlocked, unlockAfter, type Theme, type ObstacleKind } from "./rules";
import { loadSave, updateSave } from "./save";

const W = 720;
let H = 1280, HOR = 0, BOT = 0, PLAYER_Y = 0, PLAYER_P = 0, OY = 0;
function layout(h: number) {
  H = h; OY = (H - 1280) / 2;          // extra height on tall phones, split top/bottom
  BOT = H + 120; PLAYER_Y = H * 0.8;
  setHorizon("village");
}
const HORF: Record<Theme, number> = { village: 0.585, forest: 0.52, ice: 0.4, polar: 0.4, castle: 0.48 };
function setHorizon(theme: Theme) { HOR = H * HORF[theme]; PLAYER_P = (PLAYER_Y - HOR) / (BOT - HOR); }
layout(1280);
const FONT = '"Luckiest Guy", "Fredoka", system-ui, sans-serif';
const BODY = '"Fredoka", system-ui, sans-serif';
const GOLD = "#ffd76a";

function fitText(text: Phaser.GameObjects.Text, width: number, peakScale = 1) {
  text.setScale(Math.min(1, width / Math.max(1, text.width)) / peakScale);
  return text;
}

const BG_KEY: Record<Theme, string> = { village: "bg", forest: "bg_forest", ice: "bg_ice", polar: "bg_polar", castle: "bg_castle" };
const OB_SIZE: Record<ObstacleKind, number> = { tree: 300, snowman: 250, log: 270, ice: 240 };
const OB_NAME: Record<ObstacleKind, string> = { tree: "gli alberi", snowman: "i pupazzi", log: "i tronchi", ice: "il ghiaccio" };

const laneX = (lane: number, p: number) => W / 2 + (lane - 1) * (34 + p * 300);
const yFor = (p: number) => HOR + (BOT - HOR) * p;

function makeTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // soft snowflake
  for (let r = 8; r > 0; r--) { g.fillStyle(0xffffff, 0.14 * (9 - r) / 8); g.fillCircle(8, 8, r); }
  g.generateTexture("flake", 16, 16); g.clear();
  // warm glow
  for (let r = 64; r > 0; r -= 2) { g.fillStyle(0xffc860, 0.025); g.fillCircle(64, 64, r); }
  g.generateTexture("glow", 128, 128); g.clear();
  // sparkle
  g.fillStyle(0xffffff, 1); g.fillCircle(6, 6, 3); g.fillStyle(0xfff1a8, 0.5); g.fillCircle(6, 6, 6);
  g.generateTexture("spark", 12, 12); g.clear();
  // shadow
  for (let r = 40; r > 0; r -= 2) { g.fillStyle(0x0a1030, 0.03); g.fillEllipse(64, 24, r * 3, r); }
  g.generateTexture("shadow", 128, 48);
  g.destroy();
}

function addBackground(scene: Phaser.Scene, theme: Theme = "village", oy = 0) {
  const bg = scene.add.image(W / 2, H / 2 + oy, BG_KEY[theme]);
  bg.setScale(Math.max(W / bg.width, H / bg.height));
  if (theme === "village") {
    // twinkling street lamps
    const lamps: [number, number, number][] = [[0.155, 0.49, 1.2], [0.905, 0.53, 1.1], [0.413, 0.565, 0.6], [0.745, 0.565, 0.6], [0.5, 0.25, 1.6]];
    lamps.forEach(([x, y, s], i) => {
      const gl = scene.add.image(W / 2 + (x - 0.5) * bg.displayWidth, oy + H / 2 + (y - 0.5) * bg.displayHeight, "glow").setBlendMode(Phaser.BlendModes.ADD).setScale(s).setAlpha(0.6);
      scene.tweens.add({ targets: gl, alpha: 0.95, scale: s * 1.15, duration: 900 + i * 230, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    });
  }
  return bg;
}

function addSnow(scene: Phaser.Scene, depth = 50, oy = 0, intensity = 0, snowfall = false) {
  scene.add.particles(0, -20 + oy, "flake", {
    x: { min: -100, max: W + 100 }, lifespan: 9000, speedY: { min: 60, max: 160 }, speedX: { min: -40, max: 20 },
    scale: { min: 0.3, max: 1.3 }, alpha: { min: 0.5, max: 1 }, frequency: snowfall ? 22 : 45, quantity: 1,
  }).setDepth(depth);
  if (intensity > 0) {
    // Full-height diagonal snow is visible immediately, not only once flakes reach the road.
    // Short-lived, translucent flakes keep the obstacles readable during gusts.
    return scene.add.particles(0, oy, "flake", {
      x: { min: 0, max: W + 300 }, y: { min: 200, max: H },
      lifespan: 1800, speedY: { min: 100, max: 220 }, speedX: { min: -620, max: -340 },
      scaleX: { min: 3, max: 6 }, scaleY: { min: 0.6, max: 1.2 }, rotate: -20,
      alpha: { start: 0.9, end: 0 }, frequency: 24, quantity: 2 + Math.round(intensity * 2),
    }).setDepth(depth);
  }
  return undefined;
}

function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, w = 420, primary = true, h = 104, fontSize = 46) {
  const c = scene.add.container(x, y).setDepth(200);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2, -h / 2 + 8, w, h, h / 2);
  g.fillStyle(primary ? 0xd7263d : 0x1d3a6e, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.fillStyle(0xffffff, 0.18); g.fillRoundedRect(-w / 2 + 10, -h / 2 + 8, w - 20, h / 2.6, h / 3);
  g.lineStyle(5, 0xffd76a, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const t = scene.add.text(0, 2, label, { fontFamily: FONT, fontSize: `${fontSize}px`, color: "#ffffff" }).setOrigin(0.5).setShadow(0, 4, "#00000088", 4);
  c.add([g, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { scene.tweens.add({ targets: c, scale: 0.94, duration: 70, yoyo: true }); });
  c.on("pointerup", () => { initAudio(); sfx.click(); onClick(); });
  scene.tweens.add({ targets: c, scale: { from: 0.7, to: 1 }, alpha: { from: 0, to: 1 }, duration: 380, ease: "Back.out" });
  return c;
}

function title(scene: Phaser.Scene, y: number, size = 112) {
  const a = scene.add.text(W / 2, y, "NATALE", { fontFamily: FONT, fontSize: `${size}px`, color: "#ffffff" })
    .setOrigin(0.5).setStroke("#b3122a", 18).setShadow(0, 10, "#00000099", 12, true, true).setDepth(100);
  const b = scene.add.text(W / 2, y + size * 0.95, "EXPRESS", { fontFamily: FONT, fontSize: `${size * 0.82}px`, color: GOLD })
    .setOrigin(0.5).setStroke("#6b2a00", 16).setShadow(0, 10, "#00000099", 12, true, true).setDepth(100);
  scene.tweens.add({ targets: [a, b], y: "-=10", duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
}

function panel(scene: Phaser.Scene, y: number, h: number) {
  const g = scene.add.graphics().setDepth(150);
  g.fillStyle(0x0b1636, 0.82); g.fillRoundedRect(70, y, W - 140, h, 40);
  g.lineStyle(4, 0xffd76a, 0.9); g.strokeRoundedRect(70, y, W - 140, h, 40);
  return g;
}

/** Padlock icon drawn with graphics (UI, not a sprite placeholder). */
function padlock(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics();
  g.lineStyle(7, 0xffd76a, 1); g.beginPath(); g.arc(x, y - 14, 16, Math.PI, 0); g.strokePath();
  g.fillStyle(0xffd76a, 1); g.fillRoundedRect(x - 24, y - 14, 48, 40, 10);
  g.fillStyle(0x0b1636, 1); g.fillCircle(x, y + 4, 6); g.fillRect(x - 3, y + 4, 6, 12);
  return g;
}

/** Finestra per scrivere il proprio nome quando si fa un nuovo record. */
function askName(title: string, initial: string, done: (name: string) => void) {
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(5,10,36,0.75);font-family:Fredoka,system-ui,sans-serif;";
  const box = document.createElement("div");
  box.style.cssText = "background:#0b1636;border:3px solid #ffd76a;border-radius:24px;padding:24px;width:min(86vw,360px);text-align:center;color:#ffffff;";
  const h = document.createElement("div");
  h.textContent = title;
  h.style.cssText = "font-size:28px;font-weight:700;color:#ffd76a;margin-bottom:6px;";
  const sub = document.createElement("div");
  sub.textContent = "Scrivi il tuo nome";
  sub.style.cssText = "font-size:18px;margin-bottom:14px;";
  const input = document.createElement("input");
  input.maxLength = 12;
  input.value = initial;
  input.placeholder = "Il tuo nome";
  input.style.cssText = "width:100%;box-sizing:border-box;font-size:22px;padding:12px;border-radius:14px;border:2px solid #4a5a80;text-align:center;";
  const ok = document.createElement("button");
  ok.textContent = "SALVA";
  ok.style.cssText = "margin-top:16px;width:100%;font-size:22px;font-weight:700;padding:12px;border:0;border-radius:999px;background:#d7263d;color:#ffffff;cursor:pointer;";
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    const v = input.value.trim().slice(0, 12) || "Anonimo";
    ov.remove();
    done(v);
  };
  ok.onclick = finish;
  input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") finish(); };
  box.append(h, sub, input, ok);
  ov.append(box);
  document.body.append(ov);
  setTimeout(() => input.focus(), 60);
}

function askRecordName() {
  let last = "";
  try { last = localStorage.getItem("natale-express-name") ?? ""; } catch { /* private mode */ }
  askName("NUOVO RECORD!", last, (n) => {
    try { localStorage.setItem("natale-express-name", n); } catch { /* private mode */ }
    updateSave({ bestName: n });
  });
}
function applyAudioPrefs() { const s = loadSave(); setMusicOn(s.music); setSfxOn(s.sfx); }

class Boot extends Phaser.Scene {
  constructor() { super("boot"); }
  preload() {
    const bar = this.add.graphics();
    this.load.on("progress", (v: number) => { bar.clear(); bar.fillStyle(0xffd76a, 1); bar.fillRoundedRect(160, H / 2, 400 * v, 16, 8); });
    this.load.image("bg", bgUrl); this.load.image("bg_forest", bgForestUrl); this.load.image("bg_ice", bgIceUrl);
    this.load.image("bg_polar", bgPolarUrl); this.load.image("bg_castle", bgCastleUrl);
    this.load.image("sleigh", sleighUrl); this.load.image("gift", giftUrl); this.load.image("star", starUrl);
    this.load.image("santa", santaUrl);
    this.load.image("santa-finale", santaFinaleUrl);
    this.load.audio("finale-music", finaleMusicUrl);
    this.load.image("snowman", snowmanUrl); this.load.image("tree", treeUrl); this.load.image("log", logUrl); this.load.image("ice", iceUrl);
  }
  create() { makeTextures(this); applyAudioPrefs(); this.scene.start("menu"); }
}

class Menu extends Phaser.Scene {
  constructor() { super("menu"); }
  create() {
    this.cameras.main.setScroll(0, -OY);
    setHorizon("village");
    addBackground(this, "village", -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.35);
    addSnow(this, 50, -OY);
    title(this, 190);
    const save = loadSave();
    this.add.text(W / 2, 430, `RECORD  ${save.best}${save.bestName ? "  " + save.bestName.toUpperCase() : ""}`, { fontFamily: FONT, fontSize: "40px", color: GOLD }).setOrigin(0.5).setStroke("#0b1636", 10).setDepth(100);
    const s = this.add.image(W / 2, 650, "sleigh").setScale(0.4).setDepth(60);
    this.tweens.add({ targets: s, y: 630, angle: 2, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // music starts on the first touch (browser gesture rule)
    this.input.once("pointerdown", () => { initAudio(); playMusic(0); });

    button(this, W / 2, 860, "GIOCA", () => { playMusic(musicStyleForLevel(save.unlocked)); this.scene.start("game", { level: save.unlocked, score: 0, lives: START_LIVES }); });
    button(this, W / 2, 985, "LIVELLI", () => this.scene.start("levels"), 420, false);
    button(this, W / 2, 1110, "RECORD", () => this.scene.start("records"), 420, false);

    const toggles = this.add.container(W / 2, 1215).setDepth(200);
    const mk = (x: number, label: () => string, on: () => boolean, flip: (v: boolean) => void) => {
      const b = button(this, x, 0, label(), () => { flip(!on()); (b.getAt(1) as Phaser.GameObjects.Text).setText(label()); }, 270, false, 84, 34);
      toggles.add(b);
    };
    mk(-145, () => `MUSICA: ${loadSave().music ? "ON" : "OFF"}`, () => loadSave().music, (v) => { setMusicOn(v); updateSave({ music: v }); if (v) playMusic(0); });
    mk(145, () => `SUONI: ${loadSave().sfx ? "ON" : "OFF"}`, () => loadSave().sfx, (v) => { setSfxOn(v); updateSave({ sfx: v }); });

    const legend = this.add.container(W / 2, 1300).setDepth(100);
    const items: [string, string][] = [["gift", "+50"], ["star", "+100"], ["snowman", "evita"], ["tree", "evita"]];
    items.forEach(([k, l], i) => {
      const x = (i - 1.5) * 150;
      const im = this.add.image(x - 30, 0, k); im.setScale(54 / im.height);
      const t = this.add.text(x + 4, 0, l, { fontFamily: BODY, fontSize: "26px", color: "#ffffff", fontStyle: "700" }).setOrigin(0, 0.5).setShadow(0, 2, "#000", 4);
      legend.add([im, t]);
    });
  }
}

class Levels extends Phaser.Scene {
  constructor() { super("levels"); }
  create() {
    this.cameras.main.setScroll(0, -OY);
    setHorizon("village");
    addBackground(this, "village", -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.5);
    addSnow(this, 50, -OY);
    this.add.text(W / 2, 150, "LIVELLI", { fontFamily: FONT, fontSize: "84px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 14).setShadow(0, 8, "#00000099", 10, true, true).setDepth(100);
    const save = loadSave();
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const col = (n - 1) % 2, row = Math.floor((n - 1) / 2);
      const x = W / 2 + (col - 0.5) * 300, y = 300 + row * 165;
      const def = getLevel(n);
      if (isUnlocked(n, save.unlocked)) {
        const b = button(this, x, y, `LIVELLO ${n}`, () => { playMusic(musicStyleForLevel(n)); this.scene.start("game", { level: n, score: 0, lives: START_LIVES }); }, 280, n === save.unlocked, 110, 38);
      const sub = fitText(this.add.text(0, 66, def.name, { fontFamily: BODY, fontSize: "19px", color: "#cfe0ff", fontStyle: "600" }).setOrigin(0.5, 0), 270);
        b.add(sub);
      } else {
        const c = this.add.container(x, y).setDepth(200).setAlpha(0.55);
        const g = this.add.graphics();
        g.fillStyle(0x0b1636, 0.9); g.fillRoundedRect(-140, -55, 280, 110, 55);
        g.lineStyle(4, 0x4a5a80, 1); g.strokeRoundedRect(-140, -55, 280, 110, 55);
        const t = this.add.text(0, -12, `LIVELLO ${n}`, { fontFamily: FONT, fontSize: "34px", color: "#8fa3cc" }).setOrigin(0.5);
        c.add([g, t, padlock(this, 0, 26)]);
      }
    }
    button(this, W / 2, 1190, "INDIETRO", () => this.scene.start("menu"), 420, false);
  }
}

class Records extends Phaser.Scene {
  constructor() { super("records"); }
  create() {
    this.cameras.main.setScroll(0, -OY);
    setHorizon("village");
    addBackground(this, "village", -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.5);
    addSnow(this, 50, -OY);
    this.add.text(W / 2, 150, "RECORD", { fontFamily: FONT, fontSize: "84px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 14).setShadow(0, 8, "#00000099", 10, true, true).setDepth(100);
    const save = loadSave();
    panel(this, 240, 830);
    this.add.text(W / 2, 300, `MIGLIORE: ${save.best}${save.bestName ? "  " + save.bestName : ""}`, { fontFamily: FONT, fontSize: "36px", color: "#ffffff" }).setOrigin(0.5).setDepth(160);
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const y = 380 + (n - 1) * 66;
      const unlocked = isUnlocked(n, save.unlocked);
      const best = save.levelBest[n - 1] ?? 0;
      fitText(this.add.text(120, y, `${n}. ${getLevel(n).name}`, { fontFamily: BODY, fontSize: "27px", color: unlocked ? "#ffffff" : "#8fa3cc", fontStyle: "600" }).setDepth(160), 350);
      fitText(this.add.text(600, y, unlocked ? String(best) : "-", { fontFamily: FONT, fontSize: "30px", color: GOLD }).setOrigin(1, 0).setDepth(160), 110);
    }
    button(this, W / 2, 1160, "INDIETRO", () => this.scene.start("menu"), 420, false);
  }
}

type Obj = { sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; lane: number; d: number; kind: "gift" | "star" | ObstacleKind; base: number; done: boolean };

class Game extends Phaser.Scene {
  constructor() { super("game"); }
  lane = 1; score = 0; lives = START_LIVES; level = 1; speed = 0.3; dist = 0; elapsed = 0;
  objs: Obj[] = []; spawnT = 0; invuln = 0; paused = false; over = false; gustT = 8;
  player!: Phaser.GameObjects.Image; pShadow!: Phaser.GameObjects.Image;
  scoreTxt!: Phaser.GameObjects.Text; levelTxt!: Phaser.GameObjects.Text; lifeIcons: Phaser.GameObjects.Image[] = [];
  road!: Phaser.GameObjects.Graphics; pauseLayer: Phaser.GameObjects.Container | undefined; uiTap!: boolean;
  burst!: Phaser.GameObjects.Particles.ParticleEmitter; trail!: Phaser.GameObjects.Particles.ParticleEmitter;
  progBar!: Phaser.GameObjects.Graphics;
  stormSnow: Phaser.GameObjects.Particles.ParticleEmitter | undefined;

  create(data: { level?: number; score?: number; lives?: number }) {
    const def = getLevel(data.level ?? 1);
    setHorizon(def.theme);
    Object.assign(this, {
      lane: 1, score: data.score ?? 0, lives: data.lives ?? START_LIVES, level: def.n, speed: def.speed,
      dist: 0, elapsed: 0, objs: [], spawnT: 0.6, invuln: 0, paused: false, over: false, gustT: 6, lifeIcons: [], uiTap: false,
    });
    this.pauseLayer = undefined;
    addBackground(this, def.theme);
    if (def.darkness > 0) this.add.rectangle(W / 2, H / 2, W, H, 0x0a1030, def.darkness).setDepth(4);
    this.road = this.add.graphics().setDepth(5);

    this.pShadow = this.add.image(laneX(1, PLAYER_P), PLAYER_Y + 70, "shadow").setScale(2.4, 2).setDepth(9);
    this.player = this.add.image(laneX(1, PLAYER_P), PLAYER_Y, "sleigh").setScale(0.27).setDepth(1000);
    this.trail = this.add.particles(0, 0, "flake", {
      follow: this.player, followOffset: { x: 0, y: 90 }, lifespan: 600, speedY: { min: 80, max: 200 }, speedX: { min: -80, max: 80 },
      scale: { start: 1.6, end: 0 }, alpha: { start: 0.9, end: 0 }, frequency: 25,
    }).setDepth(999);
    this.burst = this.add.particles(0, 0, "spark", { lifespan: 700, speed: { min: 150, max: 420 }, scale: { start: 1.6, end: 0 }, blendMode: "ADD", emitting: false, tint: [0xffd76a, 0xffffff, 0xff6a6a] }).setDepth(1100);
    this.stormSnow = addSnow(this, 1050, 0, def.storm, def.n === 4);
    if (def.storm > 0) this.add.rectangle(W / 2, H / 2, W, H, 0xeaf2ff, 0.04 + def.storm * 0.1).setDepth(1150);

    // HUD
    const hud = this.add.graphics().setDepth(1200);
    hud.fillStyle(0x0b1636, 0.7); hud.fillRoundedRect(20, 40, 300, 110, 30); hud.lineStyle(3, 0xffd76a, 0.8); hud.strokeRoundedRect(20, 40, 300, 110, 30);
    this.add.text(46, 54, "PUNTI", { fontFamily: BODY, fontSize: "22px", color: GOLD, fontStyle: "700" }).setDepth(1201);
    this.scoreTxt = this.add.text(46, 80, String(this.score), { fontFamily: FONT, fontSize: "56px", color: "#ffffff" }).setDepth(1201);
    this.levelTxt = this.add.text(W / 2, 100, `LIVELLO ${def.n}`, { fontFamily: FONT, fontSize: "34px", color: "#ffffff" }).setOrigin(0.5).setStroke("#0b1636", 8).setDepth(1201);
    this.add.text(W / 2, 140, def.name, { fontFamily: BODY, fontSize: "24px", color: "#cfe0ff", fontStyle: "600" }).setOrigin(0.5).setShadow(0, 2, "#000", 4).setDepth(1201);
    this.progBar = this.add.graphics().setDepth(1201);
    for (let i = 0; i < START_LIVES; i++) {
      const ic = this.add.image(440 + i * 60, 60, "sleigh").setScale(0.055).setDepth(1201).setAlpha(i < this.lives ? 1 : 0.2);
      this.lifeIcons.push(ic);
    }
    const pb = this.add.container(W - 70, 95).setDepth(1201);
    const pg = this.add.graphics(); pg.fillStyle(0x0b1636, 0.75); pg.fillCircle(0, 0, 46); pg.lineStyle(3, 0xffd76a, 0.9); pg.strokeCircle(0, 0, 46);
    pg.fillStyle(0xffffff, 1); pg.fillRoundedRect(-16, -18, 11, 36, 4); pg.fillRoundedRect(5, -18, 11, 36, 4);
    pb.add(pg); pb.setSize(100, 100).setInteractive({ useHandCursor: true });
    pb.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.togglePause(); });

    // Controls: tap halves, swipe, keyboard
    let sx = 0, st = 0;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { sx = p.x; st = p.downTime; this.uiTap = false; initAudio(); });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.paused || this.over || p.y < 170) return;
      if (this.uiTap) { this.uiTap = false; return; } // taps on UI buttons never steer the sleigh
      const dx = p.x - sx;
      if (Math.abs(dx) > 40 && p.upTime - st < 400) this.move(dx > 0 ? 1 : -1);
      else this.move(p.x < W / 2 ? -1 : 1);
    });
    this.input.keyboard?.on("keydown-LEFT", () => this.move(-1));
    this.input.keyboard?.on("keydown-RIGHT", () => this.move(1));
    this.input.keyboard?.on("keydown-A", () => this.move(-1));
    this.input.keyboard?.on("keydown-D", () => this.move(1));
    this.input.keyboard?.on("keydown-P", () => this.togglePause());
    this.input.keyboard?.on("keydown-ESC", () => this.togglePause());
    this.game.events.on(Phaser.Core.Events.BLUR, this.autoPause, this);
    this.events.once("shutdown", () => this.game.events.off(Phaser.Core.Events.BLUR, this.autoPause, this));

    this.banner(`LIVELLO ${def.n}`);
    if (def.storm > 0) this.time.delayedCall(1400, () => { if (!this.over && !this.paused) { sfx.warning(); this.banner("ATTENZIONE: BUFERA IN ARRIVO!", 56); } });
    (window as unknown as { __game: unknown }).__game = this;
  }

  autoPause() { if (!this.paused && !this.over) this.togglePause(); }

  move(dir: number) {
    if (this.paused || this.over) return;
    const n = Phaser.Math.Clamp(this.lane + dir, 0, 2);
    if (n === this.lane) { this.tweens.add({ targets: this.player, x: this.player.x + dir * 18, duration: 60, yoyo: true }); return; }
    this.lane = n; sfx.move();
    this.tweens.killTweensOf(this.player);
    this.tweens.add({ targets: this.player, x: laneX(n, PLAYER_P), duration: 160, ease: "Cubic.out" });
    this.tweens.add({ targets: this.player, angle: dir * 9, duration: 90, yoyo: true, ease: "Sine.out" });
  }

  banner(text: string, size = 96) {
    const t = this.add.text(W / 2, H * 0.4, text, { fontFamily: FONT, fontSize: `${size}px`, color: GOLD, align: "center", wordWrap: { width: W - 120, useAdvancedWrap: true } }).setOrigin(0.5).setStroke("#b3122a", 16).setShadow(0, 8, "#000000aa", 10, true, true).setDepth(1300);
    const scale = Math.min(1, (W - 100) / t.width);
    t.setScale(scale * 0.3);
    this.tweens.add({ targets: t, scale, duration: 380, ease: "Cubic.out" });
    this.tweens.add({ targets: t, alpha: 0, y: H * 0.36, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  spawn() {
    const def = getLevel(this.level);
    const free = Phaser.Math.Between(0, 2);
    const lanes = [0, 1, 2];
    const obstacleCount = Math.random() < def.doubleChance ? 2 : 1;
    const others = Phaser.Utils.Array.Shuffle(lanes.filter((l) => l !== free));
    const obsLanes = others.slice(0, obstacleCount);
    for (const l of lanes) {
      let kind: Obj["kind"] | null = null;
      if (obsLanes.includes(l)) kind = def.obstacles[Phaser.Math.Between(0, def.obstacles.length - 1)] ?? "snowman";
      else if (Math.random() < (l === free ? 0.75 : 0.35)) kind = Math.random() < 0.22 ? "star" : "gift";
      if (!kind) continue;
      const sprite = this.add.image(laneX(l, 0), HOR, kind).setOrigin(0.5, 1);
      const base = (kind === "gift" || kind === "star" ? 130 : OB_SIZE[kind]) / sprite.height;
      const shadow = this.add.image(laneX(l, 0), HOR, "shadow").setAlpha(0);
      this.objs.push({ sprite, shadow, lane: l, d: 0, kind, base, done: false });
    }
  }

  hit(o: Obj) {
    if (this.invuln > 0) return;
    this.lives--; this.invuln = 1.6; sfx.hit();
    this.cameras.main.shake(260, 0.014); this.cameras.main.flash(180, 255, 80, 80);
    this.burst.setParticleTint(0xffffff); this.burst.explode(30, o.sprite.x, o.sprite.y - 80);
    // the obstacle is knocked away spinning so the crash is unmistakable
    const side = o.lane === 0 ? -1 : o.lane === 2 ? 1 : (Math.random() < 0.5 ? -1 : 1);
    this.tweens.add({ targets: o.sprite, x: o.sprite.x + side * 260, y: o.sprite.y - 220, angle: side * 220, alpha: 0, duration: 650, ease: "Cubic.out" });
    const msg = this.add.text(W / 2, H * 0.5, this.lives > 0 ? `-1 VITA\nEvita ${OB_NAME[o.kind as ObstacleKind]}!` : "-1 VITA", { fontFamily: FONT, fontSize: "60px", color: "#ff5a5a", align: "center" })
      .setOrigin(0.5).setStroke("#ffffff", 10).setShadow(0, 6, "#000000aa", 8, true, true).setDepth(1300).setScale(0.4);
    const messageScale = Math.min(1, (W - 100) / msg.width);
    this.tweens.add({ targets: msg, scale: messageScale, duration: 260, ease: "Cubic.out" });
    this.tweens.add({ targets: msg, alpha: 0, y: msg.y - 80, delay: 900, duration: 400, onComplete: () => msg.destroy() });
    const ic = this.lifeIcons[this.lives]; if (ic) this.tweens.add({ targets: ic, alpha: 0.2, scale: 0.05, duration: 300 });
    if (this.lives <= 0) this.gameOver();
  }

  collect(o: Obj) {
    const pts = POINTS[o.kind as "gift" | "star"];
    o.kind === "star" ? sfx.star() : sfx.gift();
    this.score += pts; this.scoreTxt.setText(String(this.score));
    this.burst.explode(o.kind === "star" ? 36 : 20, o.sprite.x, o.sprite.y - 50);
    this.tweens.add({ targets: o.sprite, y: o.sprite.y - 140, scale: o.sprite.scale * 0.4, alpha: 0, duration: 300, ease: "Cubic.in" });
    const t = this.add.text(o.sprite.x, o.sprite.y - 120, `+${pts}`, { fontFamily: FONT, fontSize: "54px", color: o.kind === "star" ? GOLD : "#ffffff" }).setOrigin(0.5).setStroke("#b3122a", 10).setDepth(1250);
    t.x = Phaser.Math.Clamp(t.x, t.width / 2 + 20, W - t.width / 2 - 20);
    this.tweens.add({ targets: t, y: t.y - 120, alpha: 0, duration: 800, ease: "Cubic.out", onComplete: () => t.destroy() });
    this.tweens.add({ targets: this.scoreTxt, scale: 1.18, duration: 90, yoyo: true });
  }

  togglePause() {
    if (this.over) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.tweens.pauseAll(); this.trail.pause(); stopMusic();
      const c = this.add.container(0, 0).setDepth(2000);
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x050a24, 0.7).setInteractive();
      c.add(dim); c.add(panel(this, 340 + OY, 700));
      c.add(this.add.text(W / 2, 430 + OY, "PAUSA", { fontFamily: FONT, fontSize: "90px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 14));
      c.add(button(this, W / 2, 580 + OY, "RIPRENDI", () => { this.uiTap = true; this.togglePause(); }));
      const refresh = () => { this.togglePause(); this.togglePause(); };
      c.add(button(this, W / 2, 705 + OY, `MUSICA: ${loadSave().music ? "ON" : "OFF"}`, () => { const v = !loadSave().music; setMusicOn(v); updateSave({ music: v }); refresh(); }, 420, false));
      c.add(button(this, W / 2, 830 + OY, `SUONI: ${loadSave().sfx ? "ON" : "OFF"}`, () => { const v = !loadSave().sfx; setSfxOn(v); updateSave({ sfx: v }); refresh(); }, 420, false));
      c.add(button(this, W / 2, 955 + OY, "MENU", () => { this.scene.start("menu"); }, 420, false));
      this.pauseLayer = c;
      this.tweens.resumeAll(); // let button intro tweens run; gameplay is frozen by `paused`
    } else {
      this.pauseLayer?.destroy(); this.pauseLayer = undefined; this.trail.resume();
      if (loadSave().music) playMusic(musicStyleForLevel(this.level));
    }
  }

  gameOver() {
    this.over = true; stopMusic(); sfx.over();
    const save = loadSave();
    const record = this.score > save.best;
    updateSave({ best: Math.max(save.best, this.score), bestName: record ? "" : save.bestName });
    this.tweens.add({ targets: this.player, angle: 25, alpha: 0.4, duration: 500 });
    this.time.delayedCall(700, () => this.scene.start("over", { score: this.score, best: Math.max(save.best, this.score), record, level: this.level }));
  }

  levelComplete() {
    this.over = true; stopMusic(); sfx.complete();
    const save = loadSave();
    const lb = [...save.levelBest]; lb[this.level - 1] = Math.max(lb[this.level - 1] ?? 0, this.score);
    const record = this.score > save.best; updateSave({ unlocked: unlockAfter(this.level, save.unlocked), levelBest: lb, best: Math.max(save.best, this.score), bestName: record ? "" : save.bestName });
    this.tweens.add({ targets: this.player, y: PLAYER_Y - 160, duration: 700, ease: "Cubic.out" });
    this.time.delayedCall(800, () => this.scene.start(this.level >= MAX_LEVEL ? "finale" : "complete", { score: this.score, level: this.level, record }));
  }

  drawRoad() {
    const g = this.road; g.clear();
    const off = (this.dist * 2) % 1;
    for (let i = 0; i < 14; i++) {
      const d0 = (i + off) / 14, d1 = (i + off + 0.45) / 14;
      const p0 = d0 * d0, p1 = d1 * d1;
      for (const b of [0.5, 1.5]) {
        const x0 = laneX(b, p0), x1 = laneX(b, p1);
        g.lineStyle(2 + p1 * 10, 0xffffff, 0.12 + p1 * 0.3);
        g.lineBetween(x0, yFor(p0), x1, yFor(p1));
      }
    }
  }

  drawProgress() {
    const def = getLevel(this.level);
    const g = this.progBar; g.clear();
    const w = 420, x = W / 2 - w / 2, y = 176;
    g.fillStyle(0x0b1636, 0.7); g.fillRoundedRect(x, y, w, 18, 9);
    g.fillStyle(0xffd76a, 1); g.fillRoundedRect(x + 3, y + 3, (w - 6) * Math.min(1, this.elapsed / def.duration), 12, 6);
  }

  override update(_t: number, dms: number) {
    if (this.paused || this.over) return;
    const dt = Math.min(dms / 1000, 0.05);
    const def = getLevel(this.level);
    this.elapsed += dt;
    this.dist += dt * this.speed;
    this.drawRoad();
    this.drawProgress();
    this.player.y = PLAYER_Y + Math.sin(this.time.now / 180) * 5;
    this.pShadow.x = this.player.x;
    if (this.invuln > 0) { this.invuln -= dt; this.player.setAlpha(Math.floor(this.invuln * 12) % 2 ? 0.35 : 1); if (this.invuln <= 0) this.player.setAlpha(1); }

    // wind gusts push the sleigh sideways during the storm
    if (def.storm > 0) {
      this.gustT -= dt;
      if (this.gustT <= 0) {
        this.gustT = 6 + Math.random() * 4;
        sfx.wind(def.storm);
        if (this.stormSnow) {
          const snow = this.stormSnow;
          snow.setFrequency(8);
          this.time.delayedCall(1500, () => { if (snow.active) snow.setFrequency(24); });
        }
        const push = (Math.random() < 0.5 ? -1 : 1) * 45 * def.storm;
        this.tweens.add({ targets: this.player, x: this.player.x + push, duration: 420, yoyo: true, ease: "Sine.inOut" });
        this.cameras.main.shake(300, 0.004 * def.storm);
      }
    }

    if (this.elapsed >= def.duration) { this.levelComplete(); return; }

    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = def.spawnEvery / (this.speed / 0.3) * 1.15; }

    for (const o of this.objs) {
      const prevP = o.d * o.d;
      o.d += dt * this.speed;
      const p = o.d * o.d;
      const s = o.base * (0.06 + p * 0.94) * 1.25;
      if (!o.done) {
        o.sprite.setPosition(laneX(o.lane, p), yFor(p)).setScale(s).setAlpha(Math.min(1, o.d * 6));
        if (o.kind === "star") o.sprite.angle = Math.sin(this.time.now / 200) * 12;
        if (o.kind === "gift") o.sprite.y -= Math.abs(Math.sin(this.time.now / 160 + o.lane)) * 14 * p;
        o.shadow.setPosition(o.sprite.x, yFor(p) - 6).setScale(s * o.sprite.width / 128 * 0.9, s * 2.2).setAlpha(Math.min(0.9, o.d * 4));
        o.sprite.setDepth(10 + p * 1000); o.shadow.setDepth(9 + p * 1000);
        // crossing test: never skipped on slow frames
        if (p >= PLAYER_P - 0.03 && prevP < PLAYER_P + 0.03 && o.lane === this.lane) {
          o.done = true; o.shadow.setVisible(false);
          if (o.kind === "gift" || o.kind === "star") this.collect(o); else this.hit(o);
        }
      }
    }
    this.objs = this.objs.filter((o) => {
      if (o.d > 1.35 || (o.done && o.sprite.alpha <= 0.01)) { o.sprite.destroy(); o.shadow.destroy(); return false; }
      return true;
    });
  }
}

class Complete extends Phaser.Scene {
  constructor() { super("complete"); }
  create(data: { score: number; level: number; record?: boolean }) { if (data.record) this.time.delayedCall(1300, askRecordName);
    this.cameras.main.setScroll(0, -OY);
    const def = getLevel(data.level);
    setHorizon(def.theme);
    addBackground(this, def.theme, -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.55);
    addSnow(this, 50, -OY);
    panel(this, 300, 620);
    this.add.text(W / 2, 400, "LIVELLO\nCOMPLETATO!", { fontFamily: FONT, fontSize: "80px", color: GOLD, align: "center" }).setOrigin(0.5).setStroke("#b3122a", 14).setDepth(160);
    this.add.text(W / 2, 570, "PUNTEGGIO", { fontFamily: BODY, fontSize: "28px", color: GOLD, fontStyle: "700" }).setOrigin(0.5).setDepth(160);
    const s = this.add.text(W / 2, 645, "0", { fontFamily: FONT, fontSize: "100px", color: "#ffffff" }).setOrigin(0.5).setDepth(160);
    this.tweens.addCounter({ from: 0, to: data.score, duration: 900, ease: "Cubic.out", onUpdate: (tw) => s.setText(String(Math.round(tw.getValue() ?? 0))) });
    this.add.text(W / 2, 745, `Livello ${data.level + 1} sbloccato!`, { fontFamily: BODY, fontSize: "32px", color: "#ffffff", fontStyle: "600" }).setOrigin(0.5).setDepth(160);
    this.add.particles(W / 2, 500, "spark", { speed: { min: 100, max: 320 }, lifespan: 900, scale: { start: 1.4, end: 0 }, blendMode: "ADD", frequency: 70, tint: [0xffd76a, 0xffffff] }).setDepth(155);
    stopMusic();

    this.sound.play("finale-music", {
      loop: true,
      volume: 0.55,
    });
    button(this, W / 2, 1000, "CONTINUA", () => { playMusic(musicStyleForLevel(data.level + 1)); this.scene.start("game", { level: data.level + 1, score: data.score, lives: START_LIVES }); });
    button(this, W / 2, 1125, "MENU", () => this.scene.start("menu"), 420, false);
  }
}

class Over extends Phaser.Scene {
  constructor() { super("over"); }
  create(data: { score: number; best: number; record: boolean; level: number }) { if (data.record) this.time.delayedCall(1000, askRecordName);
    this.cameras.main.setScroll(0, -OY);
    const def = getLevel(data.level);
    setHorizon(def.theme);
    addBackground(this, def.theme, -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.55);
    addSnow(this, 50, -OY);
    title(this, 150, 90);
    panel(this, 380, 520);
    this.add.text(W / 2, 450, "GAME OVER", { fontFamily: FONT, fontSize: "72px", color: "#ffffff" }).setOrigin(0.5).setStroke("#b3122a", 12).setDepth(160);
    this.add.text(W / 2, 545, "PUNTEGGIO", { fontFamily: BODY, fontSize: "28px", color: GOLD, fontStyle: "700" }).setOrigin(0.5).setDepth(160);
    const s = this.add.text(W / 2, 620, "0", { fontFamily: FONT, fontSize: "110px", color: "#ffffff" }).setOrigin(0.5).setDepth(160);
    this.tweens.addCounter({ from: 0, to: data.score, duration: 900, ease: "Cubic.out", onUpdate: (tw) => s.setText(String(Math.round(tw.getValue() ?? 0))) });
    this.add.text(W / 2, 730, `Livello ${data.level}   -   Record ${data.best}`, { fontFamily: BODY, fontSize: "32px", color: "#ffffff", fontStyle: "600" }).setOrigin(0.5).setDepth(160);
    if (data.record) {
      const r = this.add.text(W / 2, 820, "NUOVO RECORD!", { fontFamily: FONT, fontSize: "54px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 10).setDepth(160);
      this.tweens.add({ targets: r, scale: 1.12, duration: 500, yoyo: true, repeat: -1 });
      this.add.particles(W / 2, 820, "spark", { speed: { min: 100, max: 300 }, lifespan: 900, scale: { start: 1.4, end: 0 }, blendMode: "ADD", frequency: 60, tint: [0xffd76a, 0xffffff] }).setDepth(155);
    }
    playMusic(0);
    button(this, W / 2, 1010, "RIGIOCA", () => { playMusic(musicStyleForLevel(data.level)); this.scene.start("game", { level: data.level, score: 0, lives: START_LIVES }); });
    button(this, W / 2, 1140, "MENU", () => this.scene.start("menu"), 420, false);
  }
}


/**
 * NATALE EXPRESS — Finale (versione rivista)
 *
 * COME USARLO
 * Sostituisci TUTTA la `class Finale extends Phaser.Scene { ... }` in
 * src/game/natale.ts con questa (dalla riga "class Finale" fino alla sua
 * parentesi graffa di chiusura). I vecchi metodi walkTo / lightBulb /
 * magicTrail / firework / ensureCinematicTextures / drawSanta / heartPoints
 * non servono più: qui dentro c'è già tutto.
 *
 * Usa solo cose che esistono già nel tuo file: W, H, OY, FONT, BODY, fitText,
 * button, addSnow, sfx, stopMusic, playMusic, musicStyleForLevel, MAX_LEVEL,
 * START_LIVES e le texture "glow", "spark", "santa-finale", "finale-music".
 *
 * Il testo "NØR" è scritto con l'escape \u00D8, così non dipende dalla
 * codifica con cui salvi il file.
 */
/**
 * NATALE EXPRESS — Finale (versione rivista)
 *
 * COME USARLO
 * Sostituisci TUTTA la `class Finale extends Phaser.Scene { ... }` in
 * src/game/natale.ts con questa (dalla riga "class Finale" fino alla sua
 * parentesi graffa di chiusura). I vecchi metodi walkTo / lightBulb /
 * magicTrail / firework / ensureCinematicTextures / drawSanta / heartPoints
 * non servono più: qui dentro c'è già tutto.
 *
 * Usa solo cose che esistono già nel tuo file: W, H, OY, FONT, BODY, fitText,
 * button, addSnow, sfx, stopMusic, playMusic, musicStyleForLevel, MAX_LEVEL,
 * START_LIVES e le texture "glow", "spark", "santa-finale", "finale-music".
 *
 * Il testo "NØR" è scritto con l'escape \u00D8, così non dipende dalla
 * codifica con cui salvi il file.
 */
class Finale extends Phaser.Scene {
  constructor() { super("finale"); }

  create(data: { score?: number; record?: boolean }) { if (data?.record) this.time.delayedCall(7600, askRecordName);
    const score = Math.max(0, Math.floor(data?.score ?? 0));

    const cam = this.cameras.main;
    cam.setScroll(0, -OY);
    cam.fadeIn(900, 7, 20, 47);

    this.ensureHeartTexture();
    this.buildSky();
    this.buildGround();

    // Neve: una dietro a Babbo Natale e una leggera davanti
    addSnow(this, 60, -OY, 0, true);
    addSnow(this, 150, -OY, 0, false);

    // Scintille dorate che salgono dal basso, per tutta la scena
    this.add.particles(0, H - OY + 20, "spark", {
      x: { min: 0, max: W },
      speedY: { min: -140, max: -50 },
      speedX: { min: -14, max: 14 },
      lifespan: 6000,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffd76a, 0xffffff, 0xffb347],
      blendMode: "ADD",
      frequency: 240,
    }).setDepth(90);

    // Musica del finale (si ferma da sola quando la scena finisce)
    stopMusic();
    if (this.cache.audio.exists("finale-music")) {
      this.sound.play("finale-music", { loop: true, volume: 0.55 });
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sound.stopByKey("finale-music");
    });

    const { santa, heart, bob } = this.buildSantaAndHeart();
    this.buildTitle(score);
    this.buildButtons();

    // Dondolio dolce: Babbo Natale e il cuore si muovono insieme
    this.tweens.add({
      targets: bob,
      v: 12,
      duration: 2200,
      delay: 2000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.inOut",
      onUpdate: () => {
        santa.y = 480 - bob.v;
        heart.y = 620 - bob.v;
      },
    });

    // Fuochi d'artificio dietro a Babbo Natale
    this.time.delayedCall(3000, () => {
      this.launchFirework();
      this.time.addEvent({
        delay: 1300,
        loop: true,
        callback: () => {
          this.launchFirework();
          if (Math.random() < 0.35) this.time.delayedCall(250, () => this.launchFirework());
        },
      });
    });
  }

  // ───────────────────────── Cielo e paesaggio ─────────────────────────

  private buildSky() {
    const top = -OY;

    // Gradiente notte: blu profondo in alto, più chiaro verso l'orizzonte
    const sky = this.add.graphics().setDepth(-20);
    sky.fillGradientStyle(0x030a1f, 0x030a1f, 0x1d3f82, 0x1d3f82, 1);
    sky.fillRect(0, top, W, H);

    // Stelle che brillano
    for (let i = 0; i < 90; i++) {
      const star = this.add.image(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(top, top + Math.floor(H * 0.7)),
        "spark",
      )
        .setDepth(-15)
        .setScale(Phaser.Math.FloatBetween(0.25, 0.8))
        .setAlpha(Phaser.Math.FloatBetween(0.4, 0.95));
      this.tweens.add({
        targets: star,
        alpha: Phaser.Math.FloatBetween(0.08, 0.3),
        duration: Phaser.Math.Between(900, 2600),
        delay: Phaser.Math.Between(0, 2000),
        yoyo: true,
        repeat: -1,
        ease: "Sine.inOut",
      });
    }

    // Aurora boreale: grandi bagliori colorati che ondeggiano
    const auroras: [number, number, number][] = [
      [0x5dffc0, 260, 0.24],
      [0x8a7dff, 380, 0.2],
      [0x3fd0ff, 200, 0.16],
    ];
    auroras.forEach(([tint, y, alpha], i) => {
      const a = this.add.image(W / 2 + (i - 1) * 90, y, "glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(tint)
        .setScale(8, 2.2)
        .setAlpha(alpha)
        .setAngle(-8 + i * 6)
        .setDepth(-13);
      this.tweens.add({
        targets: a,
        x: a.x + 70,
        alpha: alpha * 0.55,
        duration: 7000 + i * 1500,
        yoyo: true,
        repeat: -1,
        ease: "Sine.inOut",
      });
    });

    // Luna con alone e due crateri
    this.add.image(590, 170, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xcfe3ff)
      .setScale(3.2)
      .setAlpha(0.5)
      .setDepth(-12);
    this.add.circle(590, 170, 44, 0xfff6dc).setDepth(-11);
    this.add.circle(576, 160, 9, 0xe6dcc0, 0.6).setDepth(-10);
    this.add.circle(604, 184, 6, 0xe6dcc0, 0.6).setDepth(-10);
  }

  private buildGround() {
    // Colline innevate in fondo; il rettangolo sotto copre anche i telefoni alti
    const g = this.add.graphics().setDepth(-8);
    g.fillStyle(0x112650, 1);
    g.fillEllipse(W * 0.2, 1190, 900, 360);
    g.fillStyle(0x183266, 1);
    g.fillEllipse(W * 0.85, 1215, 800, 300);
    g.fillRect(0, 1235, W, H);

    // Collina di neve DAVANTI a Babbo Natale: nasconde il bordo tagliato
    // dell'immagine e fa da palco per titolo e pulsanti.
    const snow = this.add.graphics().setDepth(105);
    snow.fillStyle(0x4f78c4, 1);
    snow.fillEllipse(W / 2, 942, 1380, 520); // bordo chiaro, si vede solo in cima
    snow.fillStyle(0x24468a, 1);
    snow.fillEllipse(W / 2, 950, 1400, 520);
    snow.fillRect(0, 1150, W, H);
  }

  // ───────────────────────── Babbo Natale e cuore ─────────────────────────

  private buildSantaAndHeart() {
    const cy = 500;

    // Alone caldo dietro a Babbo Natale
    const halo = this.add.image(W / 2, cy, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffc860)
      .setScale(0)
      .setAlpha(0)
      .setDepth(30);
    this.tweens.add({
      targets: halo,
      scale: 6.5,
      alpha: 0.5,
      duration: 2000,
      delay: 300,
      ease: "Sine.out",
      onComplete: () => {
        this.tweens.add({
          targets: halo,
          scale: 7.2,
          alpha: 0.38,
          duration: 2400,
          yoyo: true,
          repeat: -1,
          ease: "Sine.inOut",
        });
      },
    });

    // Raggi di luce che ruotano lentamente
    const rays = this.add.graphics({ x: W / 2, y: cy })
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(31)
      .setAlpha(0);
    rays.fillStyle(0xffd76a, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 1100;
      rays.fillTriangle(
        0, 0,
        Math.cos(a - 0.08) * r, Math.sin(a - 0.08) * r,
        Math.cos(a + 0.08) * r, Math.sin(a + 0.08) * r,
      );
    }
    this.tweens.add({ targets: rays, alpha: 0.06, duration: 2500, delay: 800 });
    this.tweens.add({ targets: rays, angle: 360, duration: 90000, repeat: -1 });

    // Babbo Natale entra con dissolvenza
    const santa = this.add.image(W / 2, cy, "santa-finale")
      .setDepth(100)
      .setAlpha(0);
    santa.setScale(520 / santa.width);
    this.tweens.add({
      targets: santa,
      alpha: 1,
      y: 480,
      duration: 1600,
      delay: 400,
      ease: "Sine.out",
    });

    // Cuore dorato tra le mani, con alone che pulsa
    const heart = this.add.container(W / 2, 620)
      .setDepth(120)
      .setScale(0.04)
      .setAlpha(0);
    const heartGlow = this.add.image(0, 0, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd36a)
      .setScale(3.2)
      .setAlpha(0.55);
    const heartSprite = this.add.image(0, 0, "xmas-heart");
    heart.add([heartGlow, heartSprite]);

    this.time.delayedCall(2300, () => {
      sfx.complete();
      this.burst(W / 2, 620, 40, 120, 340, undefined, 172);
      this.tweens.add({
        targets: heart,
        scale: 1.05,
        alpha: 1,
        duration: 1500,
        ease: "Back.out",
        onComplete: () => {
          this.tweens.add({
            targets: heart,
            scale: 1.16,
            duration: 850,
            yoyo: true,
            repeat: -1,
            ease: "Sine.inOut",
          });
          this.tweens.add({
            targets: heartGlow,
            alpha: 0.25,
            duration: 850,
            yoyo: true,
            repeat: -1,
            ease: "Sine.inOut",
          });
          // Piccole scintille che escono dal cuore
          this.time.addEvent({
            delay: 1100,
            loop: true,
            callback: () => this.burst(heart.x, heart.y, 10, 60, 170, undefined, 172),
          });
        },
      });
    });

    return { santa, heart, bob: { v: 0 } };
  }

  // ───────────────────────── Titolo, messaggio, punteggio ─────────────────────────

  private buildTitle(score: number) {
    // Alone dorato dietro al marchio
    const titleGlow = this.add.image(W / 2, 830, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd76a)
      .setScale(5, 1.2)
      .setAlpha(0)
      .setDepth(190);

    const brand = this.add.text(W / 2, 830, "N\u00D8R STUDIO", {
      fontFamily: FONT,
      fontSize: "52px",
      color: "#ffd76a",
      align: "center",
    })
      .setOrigin(0.5)
      .setDepth(195)
      .setAlpha(0)
      .setStroke("#7a4a00", 8)
      .setShadow(0, 6, "#000000aa", 8, true, true);
    fitText(brand, W - 80);
    const brandScale = brand.scaleX;
    brand.setScale(brandScale * 0.7);

    this.tweens.add({
      targets: brand,
      alpha: 1,
      scale: brandScale,
      duration: 900,
      delay: 4300,
      ease: "Back.out",
    });
    this.tweens.add({ targets: titleGlow, alpha: 0.3, duration: 1200, delay: 4300 });

    // Frase finale, tutta in italiano
    const message = this.add.text(W / 2, 908, "La magia del Natale vive nel cuore di tutti!", {
      fontFamily: BODY,
      fontSize: "28px",
      color: "#ffffff",
      align: "center",
    })
      .setOrigin(0.5)
      .setDepth(195)
      .setAlpha(0)
      .setShadow(0, 3, "#000000aa", 6, true, true);
    fitText(message, W - 70);
    this.tweens.add({
      targets: message,
      alpha: 1,
      y: 892,
      duration: 1000,
      delay: 5000,
      ease: "Sine.out",
    });

    // Punteggio finale che sale contando
    const scoreText = this.add.text(W / 2, 950, "PUNTEGGIO: 0", {
      fontFamily: FONT,
      fontSize: "34px",
      color: "#ffffff",
      align: "center",
    })
      .setOrigin(0.5)
      .setDepth(195)
      .setAlpha(0)
      .setStroke("#0a1030", 6);
    fitText(scoreText, W - 100);
    const counter = { v: 0 };
    this.tweens.add({ targets: scoreText, alpha: 1, duration: 600, delay: 5600 });
    this.tweens.add({
      targets: counter,
      v: score,
      duration: 1600,
      delay: 5600,
      ease: "Cubic.out",
      onUpdate: () => {
        scoreText.setText(`PUNTEGGIO: ${Math.round(counter.v).toLocaleString("it-IT")}`);
      },
    });
  }

  private buildButtons() {
    this.time.delayedCall(6400, () => {
      button(this, W / 2, 1040, "RIGIOCA", () => {
        playMusic(musicStyleForLevel(MAX_LEVEL));
        this.scene.start("game", {
          level: MAX_LEVEL,
          score: 0,
          lives: START_LIVES,
        });
      });

      button(this, W / 2, 1160, "MENU", () => {
        this.scene.start("menu");
      }, 420, false);
    });
  }

  // ───────────────────────── Effetti ─────────────────────────

  /** Esplosione di scintille. */
  private burst(
    x: number,
    y: number,
    count: number,
    minSpeed = 80,
    maxSpeed = 280,
    tints: number[] = [0xffd76a, 0xffffff, 0xff5a7a, 0x9dffc8],
    depth = 172,
  ) {
    const e = this.add.particles(x, y, "spark", {
      speed: { min: minSpeed, max: maxSpeed },
      angle: { min: 0, max: 360 },
      lifespan: 1000,
      gravityY: 120,
      scale: { start: 1.8, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: "ADD",
      frequency: -1,
      tint: tints,
    }).setDepth(depth);
    e.explode(count);
    this.time.delayedCall(1300, () => e.destroy());
  }

  /** Un razzo sale dal basso e scoppia nel cielo, dietro a Babbo Natale. */
  private launchFirework() {
    const palettes = [
      [0xffd76a, 0xffffff, 0xffb347],
      [0xff5a7a, 0xffffff, 0xff9db0],
      [0x9dffc8, 0xffffff, 0x5dffc0],
      [0x8ab4ff, 0xffffff, 0xc7b8ff],
    ];
    const palette = Phaser.Utils.Array.GetRandom(palettes) as number[];

    // Ai lati di Babbo Natale, così si vedono bene
    const left = Math.random() < 0.5;
    const x = left ? Phaser.Math.Between(50, 170) : Phaser.Math.Between(550, 670);
    const y = Phaser.Math.Between(120, 480);

    const rocket = this.add.image(x, 900, "spark")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(palette[0] as number)
      .setScale(1.2)
      .setDepth(159);

    this.tweens.add({
      targets: rocket,
      y,
      duration: 650,
      ease: "Cubic.out",
      onUpdate: () => {
        const t = this.add.image(rocket.x, rocket.y, "spark")
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(palette[0] as number)
          .setScale(0.7)
          .setDepth(159);
        this.tweens.add({
          targets: t,
          alpha: 0,
          scale: 0.1,
          duration: 350,
          onComplete: () => t.destroy(),
        });
      },
      onComplete: () => {
        rocket.destroy();
        this.burst(x, y, 36, 90, 300, palette, 160);
        const flash = this.add.image(x, y, "glow")
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(palette[0] as number)
          .setScale(3)
          .setAlpha(0.6)
          .setDepth(158);
        this.tweens.add({
          targets: flash,
          alpha: 0,
          scale: 4.5,
          duration: 500,
          onComplete: () => flash.destroy(),
        });
      },
    });
  }

  // ───────────────────────── Texture ─────────────────────────

  /** Crea il cuore dorato solo se non esiste già. */
  private ensureHeartTexture() {
    if (this.textures.exists("xmas-heart")) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffb000, 1);
    g.fillPoints(this.heartShape(150, 134, 8.2), true);
    g.fillStyle(0xffd76a, 1);
    g.fillPoints(this.heartShape(150, 134, 7.5), true);
    g.fillStyle(0xfff6d0, 0.9);
    g.fillPoints(this.heartShape(146, 120, 3.2), true);
    g.fillStyle(0xffffff, 0.7);
    g.fillEllipse(104, 96, 36, 16);
    g.generateTexture("xmas-heart", 300, 280);
    g.destroy();
  }

  private heartShape(cx: number, cy: number, s: number) {
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push({ x: cx + x * s, y: cy - y * s });
    }
    return pts;
  }
}

export function createGame(parent: HTMLElement) {
  const r = parent.getBoundingClientRect();
  layout(Math.round(Phaser.Math.Clamp(W * (r.height / Math.max(1, r.width)), 1280, 1600)));
  return new Phaser.Game({
    type: Phaser.AUTO, parent, width: W, height: H, backgroundColor: "#0b1636",
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true }, input: { activePointers: 2 },
    scene: [Boot, Menu, Levels, Records, Game, Complete, Over, Finale],
  });
}
