export const BEST_KEY = "natale-express-best";
export const POINTS = { gift: 50, star: 100 } as const;
export const POINTS_PER_LEVEL = 1000;
export const levelForScore = (score: number) => 1 + Math.floor(score / POINTS_PER_LEVEL);
export const speedForLevel = (level: number) => Math.min(0.3 + (level - 1) * 0.045, 0.75);
