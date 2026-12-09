// Pure game rules: no Phaser / DOM imports so they stay unit-testable.
export const POINTS = { gift: 50, star: 100 } as const;
export const START_LIVES = 3;
export const MAX_LEVEL = 10;

export type Theme = "village" | "forest" | "ice" | "polar" | "castle";
export type ObstacleKind = "snowman" | "tree" | "log" | "ice";

export interface LevelDef {
  n: number;
  name: string;
  theme: Theme;
  duration: number;      // seconds to survive to complete the level
  speed: number;         // forward speed (depth units / s)
  spawnEvery: number;    // seconds between rows at this speed
  storm: number;         // 0 = calm, 1 = full blizzard
  darkness: number;      // 0..1 extra night overlay
  obstacles: ObstacleKind[];
  doubleChance: number;  // chance a row blocks two lanes
}

const NAMES = ["Villaggio di Natale", "Luci del Villaggio", "Bufera di neve", "Nevicata nel villaggio", "Foresta incantata", "Cuore della foresta", "Montagne ghiacciate", "Vento del nord", "Notte polare", "Castello di Babbo Natale"];
const THEMES: Theme[] = ["village", "village", "village", "village", "forest", "forest", "ice", "ice", "polar", "castle"];
const STORM = [0, 0, 0.45, 0, 0.4, 0.55, 0.7, 0.85, 0.8, 0.6];
const OBST: ObstacleKind[][] = [
  ["snowman", "tree"], ["snowman", "tree"], ["snowman", "tree"], ["snowman", "tree"],
  ["tree", "log", "snowman"], ["tree", "log", "snowman"],
  ["ice", "snowman", "log"], ["ice", "snowman", "log"],
  ["ice", "log", "snowman", "tree"], ["snowman", "tree", "ice", "log"],
];

export const LEVELS: LevelDef[] = NAMES.map((name, i) => ({
  n: i + 1,
  name,
  theme: THEMES[i] ?? "village",
  duration: 60 + i * 6,
  speed: 0.28 + i * 0.022,
  spawnEvery: i >= 7 ? 1.1 : Math.max(0.75, 1.3 - i * 0.06),
  storm: i === 7 ? 0.5 : i === 8 ? 0.55 : STORM[i] ?? 0,
  darkness: i === 8 ? 0.1 : 0,
  obstacles: OBST[i] ?? ["snowman", "tree"],
  doubleChance: i >= 7 ? 0.2 : i < 2 ? 0 : Math.min(0.35, 0.1 + i * 0.04),
}));

export const getLevel = (n: number): LevelDef => LEVELS[Math.min(MAX_LEVEL, Math.max(1, n)) - 1] as LevelDef;

/** Level n is playable when it is <= highest unlocked level. */
export const isUnlocked = (n: number, unlocked: number) => n >= 1 && n <= Math.min(MAX_LEVEL, unlocked);
/** Completing level n unlocks n+1 (never lowers progress). */
export const unlockAfter = (completed: number, unlocked: number) => Math.min(MAX_LEVEL, Math.max(unlocked, completed + 1));

// ---- Save data (device storage) ----
export interface SaveData { best: number; bestName: string; unlocked: number; levelBest: number[]; music: boolean; sfx: boolean; }
export const SAVE_KEY = "natale-express-save-v2";
export const LEGACY_BEST_KEY = "natale-express-best";
export const defaultSave = (): SaveData => ({ best: 0, bestName: "", unlocked: 1, levelBest: Array(MAX_LEVEL).fill(0), music: true, sfx: true });

export function parseSave(raw: string | null, legacyBest?: string | null): SaveData {
  const d = defaultSave();
  if (raw) {
    try {
      const j = JSON.parse(raw) as Partial<SaveData>;
      if (typeof j.best === "number") d.best = j.best; if (typeof j.bestName === "string") d.bestName = j.bestName.slice(0, 12);
      if (typeof j.unlocked === "number") d.unlocked = Math.min(MAX_LEVEL, Math.max(1, Math.floor(j.unlocked)));
      if (Array.isArray(j.levelBest)) d.levelBest = d.levelBest.map((_, i) => Number(j.levelBest?.[i]) || 0);
      if (typeof j.music === "boolean") d.music = j.music;
      if (typeof j.sfx === "boolean") d.sfx = j.sfx;
    } catch { /* corrupted save -> defaults */ }
  }
  const lb = Number(legacyBest);
  if (lb > d.best) d.best = lb;
  return d;
}

// Compatibility with the current endless mode
export const BEST_KEY = LEGACY_BEST_KEY;
export const levelForScore = (score: number) => 1 + Math.floor(score / 1000);
export const speedForLevel = (level: number) => Math.min(0.3 + (level - 1) * 0.045, 0.75);
