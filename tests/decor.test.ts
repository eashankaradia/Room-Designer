import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { FURNITURE_PRESETS, PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { DECOR, guessDecor } from "../src/lib/furniture/decor";
import { placeOn, sitsOnThings, standingOn } from "../src/lib/furniture/placeOn";
import { analyseLayout, footprintParts, partsOverlap, sitsOnAPiece } from "../src/lib/geometry/furniture";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};

describe("home items", () => {
  it("lists every home item in the Add menu, the plain vase under its old id", () => {
    const decor = FURNITURE_PRESETS.filter((p) => p.category === "decoration");
    expect(decor.filter((p) => !p.params.candleKind).map((p) => p.params.decor)).toEqual(DECOR.map((d) => d.kind));
    expect(PRESETS.find((p) => p.id === "vase")?.params.decor).toBe("vase");
    expect(PRESETS.find((p) => p.id === "decor-recordPlayer")?.name).toBe("Record player");
  });

  it("puts a record player on the sideboard, with books and a speaker beside it", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 40, rotationDeg: 0 });
    const ids = ["decor-recordPlayer", "decor-speaker", "decor-booksRow", "decor-candles"];
    for (const [i, id] of ids.entries()) {
      const it = add(r, id, { xCm: 60 + i * 50, zCm: 250 });
      expect(sitsOnThings(it)).toBe(true);
      Object.assign(it, placeOn(it, sb, r));
      expect(it.elevationCm).toBe(80);
      expect(standingOn(it, r)?.id).toBe(sb.id);
      expect(sitsOnAPiece(it)).toBe(true);
    }
    const onTop = r.furniture.filter((o) => o.elevationCm === 80);
    // all four on the 160 cm top, none overlapping another
    expect(onTop.length).toBe(4);
    for (const a of onTop) for (const b of onTop) if (a !== b) expect(partsOverlap(footprintParts(a), footprintParts(b))).toBe(false);
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("lays a folded throw on a sofa seat", () => {
    const r = room();
    const sofa = add(r, "sofa-3", { xCm: 200, zCm: 60 });
    const t = add(r, "decor-throw", { xCm: 100, zCm: 250 });
    Object.assign(t, placeOn(t, sofa, r));
    expect(t.elevationCm).toBe(45);
  });

  it("recognises imported home items", () => {
    expect(guessCategory("Audio-Technica AT-LP60X Turntable")).toBe("decoration");
    expect(guessCategory("Marble bookends, set of 2")).toBe("decoration");
    expect(guessDecor("Pro-Ject Primary E Record Player")).toBe("recordPlayer");
    expect(guessDecor("Pampas grass stems")).toBe("flowers");
    expect(guessDecor("Ceramic vase")).toBe("vase");
    expect(guessDecor("Brass mantel clock")).toBe("clock");
  });
});
