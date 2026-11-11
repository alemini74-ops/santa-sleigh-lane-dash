import { describe, it, expect } from "vitest";
import { POINTS, levelForScore, speedForLevel } from "./rules";
describe("rules", () => {
  it("gift worth 50, star worth 100", () => { expect(POINTS.gift).toBe(50); expect(POINTS.star).toBe(100); });
  it("level rises with score", () => { expect(levelForScore(0)).toBe(1); expect(levelForScore(1000)).toBe(2); });
  it("speed increases with level", () => { expect(speedForLevel(3)).toBeGreaterThan(speedForLevel(1)); });
});
