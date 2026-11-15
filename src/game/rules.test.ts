import { describe, it, expect } from "vitest";
import { POINTS, LEVELS, getLevel, isUnlocked, unlockAfter, parseSave, START_LIVES } from "./rules";

describe("rules", () => {
  it("gift worth 50, star worth 100", () => { expect(POINTS.gift).toBe(50); expect(POINTS.star).toBe(100); });
  it("three lives", () => expect(START_LIVES).toBe(3));
  it("has 10 levels lasting 1-2 minutes", () => {
    expect(LEVELS).toHaveLength(10);
    for (const l of LEVELS) { expect(l.duration).toBeGreaterThanOrEqual(60); expect(l.duration).toBeLessThanOrEqual(120); }
  });
  it("speed grows every level", () => { for (let i = 1; i < 10; i++) expect(getLevel(i + 1).speed).toBeGreaterThan(getLevel(i).speed); });
  it("level 8 gives more reaction time and fewer double obstacles", () => {
    const level = getLevel(8);
    expect(level.speed).toBe(0.51);
    expect(level.spawnEvery).toBe(1.05);
    expect(level.doubleChance).toBe(0.25);
    expect(level.spawnEvery / level.speed).toBeGreaterThan(getLevel(7).spawnEvery / getLevel(7).speed);
  });
  it("level 8 has a lighter blizzard", () => {
    expect(getLevel(8).storm).toBe(0.65);
    expect(getLevel(8).storm).toBeLessThan(getLevel(7).storm);
  });
  it("blizzard starts at level 3", () => { expect(getLevel(2).storm).toBe(0); expect(getLevel(3).storm).toBeGreaterThan(0); });
  it("themes follow the plan", () => {
    expect([1, 2, 3, 4].map((n) => getLevel(n).theme)).toEqual(["village", "village", "village", "village"]);
    expect(getLevel(5).theme).toBe("forest"); expect(getLevel(6).theme).toBe("forest");
    expect(getLevel(7).theme).toBe("ice"); expect(getLevel(8).theme).toBe("ice");
    expect(getLevel(9).theme).toBe("polar"); expect(getLevel(10).theme).toBe("castle");
  });
  it("forest adds new obstacles", () => { expect(getLevel(5).obstacles).toContain("log"); expect(getLevel(4).obstacles).not.toContain("log"); });
  it("completing a level unlocks the next, never relocks", () => {
    expect(unlockAfter(1, 1)).toBe(2); expect(unlockAfter(2, 7)).toBe(7); expect(unlockAfter(10, 10)).toBe(10);
    expect(isUnlocked(3, 2)).toBe(false); expect(isUnlocked(2, 2)).toBe(true);
  });
  it("save survives reload and migrates old record", () => {
    const s = parseSave(JSON.stringify({ best: 900, unlocked: 4, music: false, sfx: true }), "1200");
    expect(s.best).toBe(1200); expect(s.unlocked).toBe(4); expect(s.music).toBe(false); expect(s.sfx).toBe(true);
    expect(parseSave("{bad json").unlocked).toBe(1);
  });
});
