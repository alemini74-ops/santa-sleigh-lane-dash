import Phaser from "phaser";
import bgUrl from "@/assets/game/bg.jpg";
import bgForestUrl from "@/assets/game/bg_forest.jpg";
import bgIceUrl from "@/assets/game/bg_ice.jpg";
import bgPolarUrl from "@/assets/game/bg_polar.jpg";
import bgCastleUrl from "@/assets/game/bg_castle.jpg";
import sleighUrl from "@/assets/game/sleigh.png";
import giftUrl from "@/assets/game/gift.png";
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

function applyAudioPrefs() { const s = loadSave(); setMusicOn(s.music); setSfxOn(s.sfx); }

class Boot extends Phaser.Scene {
  constructor() { super("boot"); }
  preload() {
    const bar = this.add.graphics();
    this.load.on("progress", (v: number) => { bar.clear(); bar.fillStyle(0xffd76a, 1); bar.fillRoundedRect(160, H / 2, 400 * v, 16, 8); });
    this.load.image("bg", bgUrl); this.load.image("bg_forest", bgForestUrl); this.load.image("bg_ice", bgIceUrl);
    this.load.image("bg_polar", bgPolarUrl); this.load.image("bg_castle", bgCastleUrl);
    this.load.image("sleigh", sleighUrl); this.load.image("gift", giftUrl); this.load.image("star", starUrl);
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
    this.add.text(W / 2, 430, `RECORD  ${save.best}`, { fontFamily: FONT, fontSize: "40px", color: GOLD }).setOrigin(0.5).setStroke("#0b1636", 10).setDepth(100);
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
    this.add.text(W / 2, 300, `PUNTEGGIO MIGLIORE: ${save.best}`, { fontFamily: FONT, fontSize: "36px", color: "#ffffff" }).setOrigin(0.5).setDepth(160);
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const y = 380 + (n - 1) * 66;
      const unlocked = isUnlocked(n, save.unlocked);
      const best = save.levelBest[n - 1] ?? 0;
      fitText(this.add.text(120, y, `${n}. ${getLevel(n).name}`, { fontFamily: BODY, fontSize: "27px", color: unlocked ? "#ffffff" : "#8fa3cc", fontStyle: "600" }).setDepth(160), 350);
      fitText(this.add.text(600, y, unlocked ? String(best) : "—", { fontFamily: FONT, fontSize: "30px", color: GOLD }).setOrigin(1, 0).setDepth(160), 110);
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
    updateSave({ best: Math.max(save.best, this.score) });
    this.tweens.add({ targets: this.player, angle: 25, alpha: 0.4, duration: 500 });
    this.time.delayedCall(700, () => this.scene.start("over", { score: this.score, best: Math.max(save.best, this.score), record, level: this.level }));
  }

  levelComplete() {
    this.over = true; stopMusic(); sfx.complete();
    const save = loadSave();
    const lb = [...save.levelBest]; lb[this.level - 1] = Math.max(lb[this.level - 1] ?? 0, this.score);
    updateSave({ unlocked: unlockAfter(this.level, save.unlocked), levelBest: lb, best: Math.max(save.best, this.score) });
    this.tweens.add({ targets: this.player, y: PLAYER_Y - 160, duration: 700, ease: "Cubic.out" });
    this.time.delayedCall(800, () => this.scene.start(this.level >= MAX_LEVEL ? "finale" : "complete", { score: this.score, level: this.level }));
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
  create(data: { score: number; level: number }) {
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
    playMusic(0);
    button(this, W / 2, 1000, "CONTINUA", () => { playMusic(musicStyleForLevel(data.level + 1)); this.scene.start("game", { level: data.level + 1, score: data.score, lives: START_LIVES }); });
    button(this, W / 2, 1125, "MENU", () => this.scene.start("menu"), 420, false);
  }
}

class Over extends Phaser.Scene {
  constructor() { super("over"); }
  create(data: { score: number; best: number; record: boolean; level: number }) {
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
    this.add.text(W / 2, 730, `Livello ${data.level}   ·   Record ${data.best}`, { fontFamily: BODY, fontSize: "32px", color: "#ffffff", fontStyle: "600" }).setOrigin(0.5).setDepth(160);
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

class Finale extends Phaser.Scene {
  constructor() { super("finale"); }
  create(data: { score: number }) {
    this.cameras.main.setScroll(0, -OY);
    setHorizon("castle");
    addBackground(this, "castle", -OY);
    const night = this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.55).setDepth(5);
    addSnow(this, 50, -OY);
    playMusic(3);
    const T = this.textures;
    if (!T.get("sleigh").has("santa")) {
      T.get("sleigh").add("santa", 0, 360, 20, 440, 520);
      T.get("sleigh").add("sleighLow", 0, 0, 400, 1024, 624);
      T.get("gift").add("lid", 0, 60, 40, 700, 430);
      T.get("gift").add("box", 0, 90, 400, 640, 380);
    }
    if (!T.exists("heart")) {
      const g = this.add.graphics();
      const heart = (cx: number, cy: number, s: number, c: number, a = 1) => {
        g.fillStyle(c, a);
        g.fillCircle(cx - 0.5 * s, cy - 0.25 * s, 0.56 * s); g.fillCircle(cx + 0.5 * s, cy - 0.25 * s, 0.56 * s);
        g.fillTriangle(cx - 1.04 * s, cy - 0.05 * s, cx + 1.04 * s, cy - 0.05 * s, cx, cy + 1.15 * s);
      };
      heart(128, 118, 100, 0x8a0018); heart(124, 112, 94, 0xc8102e); heart(118, 104, 80, 0xe8283f); heart(110, 94, 58, 0xff5466, 0.8);
      g.fillStyle(0xffffff, 0.75); g.fillEllipse(78, 70, 46, 26); g.fillStyle(0xffffff, 0.9); g.fillCircle(64, 66, 7);
      g.generateTexture("heart", 256, 256); g.destroy();
    }
    const groundY = 1060;

    // Giant tree with baubles and (unlit) lights
    const tx = W * 0.6, tree = this.add.image(tx, groundY - 300, "tree").setScale(0.72).setDepth(20);
    const top = tree.y - tree.displayHeight / 2;
    const star = this.add.image(tx, top + 10, "star").setScale(0.17).setDepth(23).setTint(0x776633);
    const starGlow = this.add.image(tx, top + 10, "glow").setBlendMode(Phaser.BlendModes.ADD).setScale(0).setDepth(22).setTint(0xffd76a);
    const rnd = new Phaser.Math.RandomDataGenerator(["natale"]);
    const deco: Phaser.GameObjects.Arc[] = [];
    const bulbs: { b: Phaser.GameObjects.Arc; glow: Phaser.GameObjects.Image }[] = [];
    for (let i = 0; i < 70; i++) {
      const v = rnd.realInRange(0.12, 0.9), half = v * tree.displayWidth * 0.42;
      const x = tx + rnd.realInRange(-half, half), y = top + v * tree.displayHeight * 0.85;
      if (i % 3 === 0) {
        const c = [0xd4142f, 0xf2c14e, 0xd8dde6][i % 9 === 0 ? 0 : i % 2 ? 1 : 2] ?? 0xd4142f;
        const o = this.add.circle(x, y, 9, c).setStrokeStyle(2, 0xffffff, 0.5).setDepth(21); deco.push(o);
      } else {
        const b = this.add.circle(x, y, 4, 0x3a3a2a).setDepth(22);
        const glow = this.add.image(x, y, "glow").setBlendMode(Phaser.BlendModes.ADD).setScale(0.25).setAlpha(0).setDepth(22)
          .setTint([0xffd76a, 0xff6a6a, 0x9fd0ff, 0xa8ff9a][i % 4] ?? 0xffd76a);
        bulbs.push({ b, glow });
      }
    }
    bulbs.sort((a, b) => b.b.y - a.b.y);
    const underTree: Phaser.GameObjects.Image[] = [];

    // Scene 1: sleigh glides in and lands
    const sx = 190, sy = groundY - 40;
    const sleigh = this.add.image(-260, 260, "sleigh").setScale(0.42).setDepth(40).setAngle(-8);
    const trail = this.add.particles(0, 0, "spark", { follow: sleigh, lifespan: 900, speed: { min: 20, max: 90 }, scale: { start: 1.4, end: 0 }, blendMode: "ADD", frequency: 35, tint: [0xffd76a, 0xffffff] }).setDepth(39);
    this.tweens.add({ targets: sleigh, x: sx, duration: 3200, ease: "Sine.out" });
    this.tweens.add({ targets: sleigh, y: sy, angle: 0, duration: 3200, ease: "Quad.inOut", onComplete: () => {
      trail.stop(); this.cameras.main.shake(180, 0.003);
      this.add.particles(sx, sy + 90, "flake", { speed: { min: 60, max: 200 }, angle: { min: 190, max: 350 }, lifespan: 700, scale: { start: 1.2, end: 0 }, quantity: 30, emitting: false }).setDepth(41).explode(30);
      this.time.delayedCall(500, scene3);
    } });
    this.cameras.main.setZoom(1.04);

    // Scene 3: Santa steps down, walks, unloads gifts, lights the tree
    const santa = this.add.image(0, 0, "sleigh", "santa").setScale(0.42).setDepth(42).setVisible(false);
    const scene3 = () => {
      sleigh.setFrame("sleighLow"); sleigh.setPosition(sx, sy + 200 * 0.42);
      santa.setPosition(sx + 29, sy - 97).setVisible(true);
      this.tweens.add({ targets: santa, x: sx + 120, duration: 700, ease: "Sine.out" });
      this.tweens.add({ targets: santa, y: sy - 160, duration: 330, ease: "Quad.out", yoyo: true, onComplete: () => {
        santa.y = groundY - 110; sfx.click();
        const walk = this.tweens.add({ targets: santa, y: santa.y - 10, angle: { from: -3, to: 3 }, duration: 260, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: santa, x: tx - 150, duration: 2200, ease: "Sine.inOut", onComplete: () => { walk.stop(); santa.setAngle(0); unload(); } });
      } });
    };
    const unload = () => {
      const tints = [0xffffff, 0x8fd18f, 0x8fb8ff, 0xffd76a];
      tints.forEach((tint, i) => this.time.delayedCall(i * 600, () => {
        const gft = this.add.image(santa.x, santa.y - 40, "gift").setScale(0.07).setTint(tint).setDepth(30);
        this.tweens.add({ targets: santa, angle: 6, duration: 200, yoyo: true });
        this.tweens.add({ targets: gft, x: tx - 110 + i * 70, y: groundY - 25 - (i % 2) * 10, scale: 0.09, duration: 520, ease: "Back.out", onComplete: () => sfx.gift() });
        underTree.push(gft);
      }));
      this.time.delayedCall(2600, lightUp);
    };
    const lightUp = () => {
      bulbs.forEach(({ b, glow }, i) => this.time.delayedCall(i * 45, () => {
        b.setFillStyle(0xfff3c4); this.tweens.add({ targets: glow, alpha: 0.9, duration: 300 });
        this.tweens.add({ targets: glow, alpha: 0.45, duration: 600 + (i % 5) * 120, yoyo: true, repeat: -1, delay: 300 });
      }));
      const t = bulbs.length * 45;
      this.time.delayedCall(t, () => {
        sfx.star(); star.clearTint();
        this.tweens.add({ targets: starGlow, scale: 2.4, duration: 700, ease: "Back.out" });
        this.tweens.add({ targets: night, alpha: 0.2, duration: 1500 });
        const warm = this.add.image(tx, groundY - 260, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb347).setAlpha(0).setScale(9).setDepth(19);
        this.tweens.add({ targets: warm, alpha: 0.35, duration: 1500 });
      });
      this.time.delayedCall(t + 1800, specialGift);
    };

    // Scene 4: the special gift comes to the player and opens
    const specialGift = () => {
      const cx = W / 2, cy = 1000;
      const dim = this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x000000, 0).setDepth(100);
      this.tweens.add({ targets: dim, alpha: 0.45, duration: 1400 });
      this.tweens.add({ targets: santa, angle: -5, duration: 250, yoyo: true });
      const box = this.add.image(santa.x, santa.y - 30, "gift", "box").setScale(0.08).setDepth(110);
      const lid = this.add.image(santa.x, santa.y - 30 - 335 * 0.08, "gift", "lid").setScale(0.08).setDepth(112);
      const S = 0.5, lidOff = -335 * S;
      this.tweens.add({ targets: box, x: cx, y: cy, scale: S, duration: 2000, ease: "Sine.inOut" });
      this.tweens.add({ targets: lid, x: cx, y: cy + lidOff, scale: S, duration: 2000, ease: "Sine.inOut", onComplete: () => {
        this.tweens.add({ targets: [box, lid], angle: { from: -3, to: 3 }, duration: 90, yoyo: true, repeat: 5, onComplete: () => {
          box.setAngle(0);
          sfx.complete();
          this.tweens.add({ targets: lid, x: cx + 260, y: lid.y - 260, angle: 40, alpha: 0, duration: 1100, ease: "Cubic.out" });
          const light = this.add.image(cx, cy - 90, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(0.5).setDepth(108);
          this.tweens.add({ targets: light, scaleX: 5, scaleY: 7, alpha: 0.9, duration: 900, ease: "Sine.out" });
          this.time.delayedCall(500, () => heartRise(cx, cy, light));
        } });
      } });
    };

    // Scene 5: the heart leaves the box and comes close to the player
    const heartRise = (cx: number, cy: number, light: Phaser.GameObjects.Image) => {
      const heartY = 560;
      const halo = this.add.image(cx, cy - 40, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xff3355).setScale(1).setAlpha(0.8).setDepth(109);
      const heart = this.add.image(cx, cy - 40, "heart").setScale(0.25).setDepth(109);
      const sparks = this.add.particles(0, 0, "spark", { follow: heart, emitZone: { type: "random", source: new Phaser.Geom.Circle(0, 0, 170) } as unknown as Phaser.Types.GameObjects.Particles.EmitZoneData, lifespan: 1100, speed: { min: 10, max: 60 }, scale: { start: 1.3, end: 0 }, blendMode: "ADD", frequency: 30, tint: [0xffd76a, 0xffffff] }).setDepth(111);
      this.tweens.add({ targets: [heart, halo], y: heartY, duration: 3200, ease: "Sine.inOut", onUpdate: () => { if (heart.y < cy - 150) heart.setDepth(115); halo.setDepth(heart.depth - 1); } });
      this.tweens.add({ targets: heart, scale: 1.45, duration: 3200, ease: "Sine.inOut" });
      this.tweens.add({ targets: halo, scale: 7, alpha: 0.55, duration: 3200, ease: "Sine.inOut", onComplete: () => {
        this.tweens.add({ targets: light, alpha: 0.35, duration: 1200 });
        // Gentle living heartbeat: two soft beats then a rest
        const beat = () => {
          this.tweens.chain({ targets: heart, tweens: [
            { scale: 1.58, duration: 160, ease: "Sine.out" }, { scale: 1.45, duration: 200, ease: "Sine.in" },
            { scale: 1.55, duration: 150, ease: "Sine.out" }, { scale: 1.45, duration: 380, ease: "Sine.in" },
          ] });
          this.tweens.add({ targets: halo, alpha: 0.8, duration: 200, yoyo: true });
        };
        beat(); this.time.addEvent({ delay: 1300, loop: true, callback: beat });
        sparks.setDepth(116);
        message();
      } });
    };

    // Scene 6: final message
    const message = () => {
      this.children.list.forEach((o) => { if (o instanceof Phaser.GameObjects.Image && o.frame.name === "box") this.tweens.add({ targets: o, alpha: 0, y: o.y + 80, duration: 1500, delay: 2500 }); });
      const t1 = this.add.text(W / 2, 180, "BUON NATALE!", { fontFamily: FONT, fontSize: "80px", color: GOLD, align: "center" }).setOrigin(0.5).setStroke("#b3122a", 14).setDepth(160).setAlpha(0).setScale(0.8);
      const t2 = this.add.text(W / 2, 290, "La magia più bella\nè quella che si regala.", { fontFamily: BODY, fontSize: "36px", color: "#ffffff", align: "center", fontStyle: "600" }).setOrigin(0.5).setDepth(160).setAlpha(0).setShadow(0, 3, "#000000", 8, true, true);
      this.tweens.add({ targets: t1, alpha: 1, scale: 1, duration: 900, ease: "Back.out" });
      this.tweens.add({ targets: t2, alpha: 1, duration: 1200, delay: 700 });
      this.time.delayedCall(3200, () => {
        const t3 = this.add.text(W / 2, 830, `Punteggio finale: ${data.score}`, { fontFamily: FONT, fontSize: "40px", color: "#ffffff" }).setOrigin(0.5).setDepth(160).setStroke("#0b1636", 8).setAlpha(0);
        this.tweens.add({ targets: t3, alpha: 1, duration: 600 });
        button(this, W / 2, 1010, "RIGIOCA", () => { playMusic(musicStyleForLevel(MAX_LEVEL)); this.scene.start("game", { level: MAX_LEVEL, score: 0, lives: START_LIVES }); });
        button(this, W / 2, 1140, "MENU", () => this.scene.start("menu"), 420, false).setDepth(170);
      });
    };
    void deco; void underTree;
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
