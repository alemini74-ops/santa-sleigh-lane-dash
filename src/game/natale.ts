import Phaser from "phaser";
import bgUrl from "@/assets/game/bg.jpg";
import sleighUrl from "@/assets/game/sleigh.png";
import giftUrl from "@/assets/game/gift.png";
import starUrl from "@/assets/game/star.png";
import snowmanUrl from "@/assets/game/snowman.png";
import treeUrl from "@/assets/game/tree.png";
import { initAudio, sfx, startMusic, stopMusic, isMuted, setMuted } from "./audio";
import { BEST_KEY, levelForScore, speedForLevel, POINTS } from "./rules";

const W = 720;
let H = 1280, HOR = 0, BOT = 0, PLAYER_Y = 0, PLAYER_P = 0, OY = 0;
function layout(h: number) {
  H = h; OY = (H - 1280) / 2;          // extra height on tall phones, split top/bottom
  HOR = H * 0.585;
  BOT = H + 120; PLAYER_Y = H * 0.8; PLAYER_P = (PLAYER_Y - HOR) / (BOT - HOR);
}
layout(1280);
const FONT = '"Luckiest Guy", "Fredoka", system-ui, sans-serif';
const BODY = '"Fredoka", system-ui, sans-serif';
const GOLD = "#ffd76a";

const laneX = (lane: number, p: number) => W / 2 + (lane - 1) * (34 + p * 300);
const yFor = (p: number) => HOR + (BOT - HOR) * p;

function getBest() { try { return Number(localStorage.getItem(BEST_KEY) || 0); } catch { return 0; } }
function setBest(v: number) { try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* ignore */ } }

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

function addBackground(scene: Phaser.Scene, oy = 0) {
  const bg = scene.add.image(W / 2, H / 2 + oy, "bg");
  bg.setScale(Math.max(W / bg.width, H / bg.height));
  // twinkling street lamps
  const lamps: [number, number, number][] = [[0.155, 0.49, 1.2], [0.905, 0.53, 1.1], [0.413, 0.565, 0.6], [0.745, 0.565, 0.6], [0.5, 0.25, 1.6]];
  lamps.forEach(([x, y, s], i) => {
    const gl = scene.add.image(W / 2 + (x - 0.5) * bg.displayWidth, oy + H / 2 + (y - 0.5) * bg.displayHeight, "glow").setBlendMode(Phaser.BlendModes.ADD).setScale(s).setAlpha(0.6);
    scene.tweens.add({ targets: gl, alpha: 0.95, scale: s * 1.15, duration: 900 + i * 230, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  });
  return bg;
}

function addSnow(scene: Phaser.Scene, depth = 50, oy = 0) {
  scene.add.particles(0, -20 + oy, "flake", {
    x: { min: -100, max: W + 100 }, lifespan: 9000, speedY: { min: 60, max: 160 }, speedX: { min: -40, max: 20 },
    scale: { min: 0.3, max: 1.3 }, alpha: { min: 0.5, max: 1 }, frequency: 45, quantity: 1,
  }).setDepth(depth);
}

function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, w = 420, primary = true) {
  const c = scene.add.container(x, y).setDepth(200);
  const g = scene.add.graphics();
  const h = 104;
  g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 52);
  g.fillStyle(primary ? 0xd7263d : 0x1d3a6e, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 52);
  g.fillStyle(0xffffff, 0.18); g.fillRoundedRect(-w / 2 + 10, -h / 2 + 8, w - 20, h / 2.6, 30);
  g.lineStyle(5, 0xffd76a, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 52);
  const t = scene.add.text(0, 2, label, { fontFamily: FONT, fontSize: "46px", color: "#ffffff" }).setOrigin(0.5).setShadow(0, 4, "#00000088", 4);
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

class Boot extends Phaser.Scene {
  constructor() { super("boot"); }
  preload() {
    const bar = this.add.graphics();
    this.load.on("progress", (v: number) => { bar.clear(); bar.fillStyle(0xffd76a, 1); bar.fillRoundedRect(160, H / 2, 400 * v, 16, 8); });
    this.load.image("bg", bgUrl); this.load.image("sleigh", sleighUrl); this.load.image("gift", giftUrl);
    this.load.image("star", starUrl); this.load.image("snowman", snowmanUrl); this.load.image("tree", treeUrl);
  }
  create() { makeTextures(this); this.scene.start("menu"); }
}

class Menu extends Phaser.Scene {
  constructor() { super("menu"); }
  create() {
    this.cameras.main.setScroll(0, -OY);
    addBackground(this, -OY);
    this.add.rectangle(W / 2, H / 2 - OY, W, H, 0x050a24, 0.35);
    addSnow(this, 50, -OY);
    title(this, 220);
    const s = this.add.image(W / 2, 760, "sleigh").setScale(0.42).setDepth(60);
    this.tweens.add({ targets: s, y: 740, angle: 2, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.add.text(W / 2, 470, `RECORD  ${getBest()}`, { fontFamily: FONT, fontSize: "40px", color: GOLD }).setOrigin(0.5).setStroke("#0b1636", 10).setDepth(100);
    button(this, W / 2, 1000, "GIOCA", () => { startMusic(); this.scene.start("game"); });
    this.add.text(W / 2, 1110, "Tocca a sinistra o a destra\nper cambiare corsia", { fontFamily: BODY, fontSize: "30px", color: "#ffffff", align: "center", fontStyle: "600" })
      .setOrigin(0.5).setShadow(0, 2, "#000000", 6).setDepth(100);
    const legend = this.add.container(W / 2, 1210).setDepth(100);
    const items: [string, string][] = [["gift", "+50"], ["star", "+100"], ["snowman", "evita"], ["tree", "evita"]];
    items.forEach(([k, l], i) => {
      const x = (i - 1.5) * 150;
      const im = this.add.image(x - 30, 0, k); im.setScale(54 / im.height);
      const t = this.add.text(x + 4, 0, l, { fontFamily: BODY, fontSize: "26px", color: "#ffffff", fontStyle: "700" }).setOrigin(0, 0.5).setShadow(0, 2, "#000", 4);
      legend.add([im, t]);
    });
  }
}

type Obj = { sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; lane: number; d: number; kind: "gift" | "star" | "snowman" | "tree"; base: number; done: boolean };

class Game extends Phaser.Scene {
  constructor() { super("game"); }
  lane = 1; score = 0; lives = 3; level = 1; speed = 0.3; dist = 0;
  objs: Obj[] = []; spawnT = 0; invuln = 0; paused = false; over = false;
  player!: Phaser.GameObjects.Image; pShadow!: Phaser.GameObjects.Image;
  scoreTxt!: Phaser.GameObjects.Text; levelTxt!: Phaser.GameObjects.Text; lifeIcons: Phaser.GameObjects.Image[] = [];
  road!: Phaser.GameObjects.Graphics; pauseLayer: Phaser.GameObjects.Container | undefined;
  burst!: Phaser.GameObjects.Particles.ParticleEmitter; trail!: Phaser.GameObjects.Particles.ParticleEmitter;

  create() {
    Object.assign(this, { lane: 1, score: 0, lives: 3, level: 1, speed: speedForLevel(1), dist: 0, objs: [], spawnT: 0.6, invuln: 0, paused: false, over: false, lifeIcons: [] });
    this.pauseLayer = undefined;
    addBackground(this);
    this.road = this.add.graphics().setDepth(5);

    this.pShadow = this.add.image(laneX(1, PLAYER_P), PLAYER_Y + 70, "shadow").setScale(2.4, 2).setDepth(9);
    this.player = this.add.image(laneX(1, PLAYER_P), PLAYER_Y, "sleigh").setScale(0.27).setDepth(1000);
    this.trail = this.add.particles(0, 0, "flake", {
      follow: this.player, followOffset: { x: 0, y: 90 }, lifespan: 600, speedY: { min: 80, max: 200 }, speedX: { min: -80, max: 80 },
      scale: { start: 1.6, end: 0 }, alpha: { start: 0.9, end: 0 }, frequency: 25,
    }).setDepth(999);
    this.burst = this.add.particles(0, 0, "spark", { lifespan: 700, speed: { min: 150, max: 420 }, scale: { start: 1.6, end: 0 }, blendMode: "ADD", emitting: false, tint: [0xffd76a, 0xffffff, 0xff6a6a] }).setDepth(1100);
    addSnow(this, 1050);

    // HUD
    const hud = this.add.graphics().setDepth(1200);
    hud.fillStyle(0x0b1636, 0.7); hud.fillRoundedRect(20, 40, 300, 110, 30); hud.lineStyle(3, 0xffd76a, 0.8); hud.strokeRoundedRect(20, 40, 300, 110, 30);
    this.add.text(46, 54, "PUNTI", { fontFamily: BODY, fontSize: "22px", color: GOLD, fontStyle: "700" }).setDepth(1201);
    this.scoreTxt = this.add.text(46, 80, "0", { fontFamily: FONT, fontSize: "56px", color: "#ffffff" }).setDepth(1201);
    this.levelTxt = this.add.text(W / 2, 170, "LIVELLO 1", { fontFamily: FONT, fontSize: "30px", color: "#ffffff" }).setOrigin(0.5).setStroke("#0b1636", 8).setDepth(1201);
    for (let i = 0; i < 3; i++) {
      const ic = this.add.image(380 + i * 72, 95, "sleigh").setScale(0.075).setDepth(1201);
      this.lifeIcons.push(ic);
    }
    const pb = this.add.container(W - 70, 95).setDepth(1201);
    const pg = this.add.graphics(); pg.fillStyle(0x0b1636, 0.75); pg.fillCircle(0, 0, 46); pg.lineStyle(3, 0xffd76a, 0.9); pg.strokeCircle(0, 0, 46);
    pg.fillStyle(0xffffff, 1); pg.fillRoundedRect(-16, -18, 11, 36, 4); pg.fillRoundedRect(5, -18, 11, 36, 4);
    pb.add(pg); pb.setSize(100, 100).setInteractive({ useHandCursor: true });
    pb.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.togglePause(); });

    // Controls: tap halves, swipe, keyboard
    let sx = 0, st = 0;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { sx = p.x; st = p.downTime; initAudio(); });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.paused || this.over || p.y < 170) return;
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

    this.banner("VIA!");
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

  banner(text: string) {
    const t = this.add.text(W / 2, H * 0.4, text, { fontFamily: FONT, fontSize: "96px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 16).setShadow(0, 8, "#000000aa", 10, true, true).setDepth(1300).setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 380, ease: "Back.out" });
    this.tweens.add({ targets: t, alpha: 0, y: H * 0.36, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  spawn() {
    const free = Phaser.Math.Between(0, 2);
    const lanes = [0, 1, 2];
    const obstacleCount = this.level >= 3 && Math.random() < 0.35 ? 2 : 1;
    const others = Phaser.Utils.Array.Shuffle(lanes.filter((l) => l !== free));
    const obsLanes = others.slice(0, obstacleCount);
    for (const l of lanes) {
      let kind: Obj["kind"] | null = null;
      if (obsLanes.includes(l)) kind = Math.random() < 0.5 ? "snowman" : "tree";
      else if (Math.random() < (l === free ? 0.75 : 0.35)) kind = Math.random() < 0.22 ? "star" : "gift";
      if (!kind) continue;
      const sprite = this.add.image(laneX(l, 0), HOR, kind).setOrigin(0.5, 1);
      const base = (kind === "tree" ? 300 : kind === "snowman" ? 250 : 130) / sprite.height;
      const shadow = this.add.image(laneX(l, 0), HOR, "shadow").setAlpha(0);
      this.objs.push({ sprite, shadow, lane: l, d: 0, kind, base, done: false });
    }
  }

  hit(o: Obj) {
    if (this.invuln > 0) return;
    this.lives--; this.invuln = 1.6; sfx.hit();
    this.cameras.main.shake(260, 0.014); this.cameras.main.flash(180, 255, 80, 80);
    this.burst.setParticleTint(0xffffff); this.burst.explode(30, o.sprite.x, o.sprite.y - 80);
    // snowman/tree is knocked away spinning so the crash is unmistakable
    const side = o.lane === 0 ? -1 : o.lane === 2 ? 1 : (Math.random() < 0.5 ? -1 : 1);
    this.tweens.add({ targets: o.sprite, x: o.sprite.x + side * 260, y: o.sprite.y - 220, angle: side * 220, alpha: 0, duration: 650, ease: "Cubic.out" });
    const msg = this.add.text(W / 2, H * 0.5, this.lives > 0 ? `-1 VITA\nEvita ${o.kind === "tree" ? "gli alberi" : "i pupazzi"}!` : "-1 VITA", { fontFamily: FONT, fontSize: "60px", color: "#ff5a5a", align: "center" })
      .setOrigin(0.5).setStroke("#ffffff", 10).setShadow(0, 6, "#000000aa", 8, true, true).setDepth(1300).setScale(0.4);
    this.tweens.add({ targets: msg, scale: 1, duration: 260, ease: "Back.out" });
    this.tweens.add({ targets: msg, alpha: 0, y: msg.y - 80, delay: 900, duration: 400, onComplete: () => msg.destroy() });
    const ic = this.lifeIcons[this.lives]; if (ic) this.tweens.add({ targets: ic, alpha: 0.2, scale: 0.05, duration: 300 });
    if (this.lives <= 0) this.gameOver();
  }

  collect(o: Obj) {
    const pts = POINTS[o.kind as "gift" | "star"];
    o.kind === "star" ? sfx.star() : sfx.gift();
    this.addScore(pts);
    this.burst.explode(o.kind === "star" ? 36 : 20, o.sprite.x, o.sprite.y - 50);
    this.tweens.add({ targets: o.sprite, y: o.sprite.y - 140, scale: o.sprite.scale * 0.4, alpha: 0, duration: 300, ease: "Cubic.in" });
    const t = this.add.text(o.sprite.x, o.sprite.y - 120, `+${pts}`, { fontFamily: FONT, fontSize: "54px", color: o.kind === "star" ? GOLD : "#ffffff" }).setOrigin(0.5).setStroke("#b3122a", 10).setDepth(1250);
    this.tweens.add({ targets: t, y: t.y - 120, alpha: 0, duration: 800, ease: "Cubic.out", onComplete: () => t.destroy() });
    this.tweens.add({ targets: this.scoreTxt, scale: 1.18, duration: 90, yoyo: true });
  }

  addScore(n: number) {
    this.score += n; this.scoreTxt.setText(String(this.score));
    const lv = levelForScore(this.score);
    if (lv > this.level) { this.level = lv; this.speed = speedForLevel(lv); this.levelTxt.setText(`LIVELLO ${lv}`); sfx.level(); this.banner(`LIVELLO ${lv}`); }
  }

  togglePause() {
    if (this.over) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.tweens.pauseAll(); this.trail.pause(); stopMusic();
      const c = this.add.container(0, 0).setDepth(2000);
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x050a24, 0.7).setInteractive();
      c.add(dim); c.add(panel(this, 380 + OY, 560));
      c.add(this.add.text(W / 2, 470 + OY, "PAUSA", { fontFamily: FONT, fontSize: "90px", color: GOLD }).setOrigin(0.5).setStroke("#b3122a", 14));
      c.add(button(this, W / 2, 620 + OY, "RIPRENDI", () => this.togglePause()));
      c.add(button(this, W / 2, 750 + OY, isMuted() ? "AUDIO: NO" : "AUDIO: SÌ", () => { setMuted(!isMuted()); this.togglePause(); this.togglePause(); }, 420, false));
      c.add(button(this, W / 2, 880 + OY, "MENU", () => { this.scene.start("menu"); }, 420, false));
      this.pauseLayer = c;
      this.tweens.resumeAll(); // let button intro tweens run; gameplay is frozen by `paused`
    } else {
      this.pauseLayer?.destroy(); this.pauseLayer = undefined; this.trail.resume(); startMusic();
    }
  }

  gameOver() {
    this.over = true; stopMusic(); sfx.over();
    const best = getBest(); const record = this.score > best; if (record) setBest(this.score);
    this.tweens.add({ targets: this.player, angle: 25, alpha: 0.4, duration: 500 });
    this.time.delayedCall(700, () => this.scene.start("over", { score: this.score, best: Math.max(best, this.score), record, level: this.level }));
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

  override update(_t: number, dms: number) {
    if (this.paused || this.over) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.dist += dt * this.speed;
    this.drawRoad();
    this.player.y = PLAYER_Y + Math.sin(this.time.now / 180) * 5;
    this.pShadow.x = this.player.x;
    if (this.invuln > 0) { this.invuln -= dt; this.player.setAlpha(Math.floor(this.invuln * 12) % 2 ? 0.35 : 1); if (this.invuln <= 0) this.player.setAlpha(1); }

    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.42, 1.25 - this.level * 0.07) / (this.speed / 0.3) * 1.15; }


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
          if (o.kind === "snowman" || o.kind === "tree") this.hit(o); else this.collect(o);
        }
      }
    }
    this.objs = this.objs.filter((o) => {
      if (o.d > 1.35 || (o.done && o.sprite.alpha <= 0.01)) { o.sprite.destroy(); o.shadow.destroy(); return false; }
      return true;
    });
  }
}

class Over extends Phaser.Scene {
  constructor() { super("over"); }
  create(data: { score: number; best: number; record: boolean; level: number }) {
    this.cameras.main.setScroll(0, -OY);
    addBackground(this, -OY);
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
    button(this, W / 2, 1010, "RIGIOCA", () => { startMusic(); this.scene.start("game"); });
    button(this, W / 2, 1140, "MENU", () => this.scene.start("menu"), 420, false);
  }
}

export function createGame(parent: HTMLElement) {
  const r = parent.getBoundingClientRect();
  layout(Math.round(Phaser.Math.Clamp(W * (r.height / Math.max(1, r.width)), 1280, 1600)));
  return new Phaser.Game({
    type: Phaser.AUTO, parent, width: W, height: H, backgroundColor: "#0b1636",
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true }, input: { activePointers: 2 },
    scene: [Boot, Menu, Game, Over],
  });
}
