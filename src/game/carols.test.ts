import { describe, expect, it } from "vitest";
import { CAROLS, melodyAtStep, musicStyleForLevel } from "./carols";

describe("Christmas music", () => {
  it("changes song every two levels", () => {
    expect(Array.from({ length: 10 }, (_, i) => musicStyleForLevel(i + 1))).toEqual([1,1,2,2,3,3,4,4,5,5]);
  });
  it("uses five distinct recognizable Christmas classics", () => {
    expect(CAROLS.map(c => c.name)).toEqual(["Jingle Bells", "Deck the Halls", "Silent Night", "We Wish You a Merry Christmas", "Joy to the World"]);
  });
  it("preserves Jingle Bells opening pitches and held-note rhythm", () => {
    const carol = CAROLS[0];
    if (!carol) throw new Error("Missing carol");
    expect([0,4,8,16].map(step => melodyAtStep(carol, step))).toEqual([
      { pitch:76, beats:1 }, { pitch:76, beats:1 }, { pitch:76, beats:2 }, { pitch:76, beats:1 },
    ]);
    expect(melodyAtStep(carol,12)).toBeUndefined();
    const length = carol.notes.reduce((sum,[,beats])=>sum+beats*4,0);
    expect(melodyAtStep(carol,length)).toEqual(melodyAtStep(carol,0));
  });
});