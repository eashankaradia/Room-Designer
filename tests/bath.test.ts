import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { bathLayout } from "../src/lib/furniture/bathroom";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { mirrorHand } from "../src/lib/furniture/flip";
import { copyLook } from "../src/lib/furniture/looks";
import { partsOf } from "../src/lib/furniture/parts";
import { placeOn } from "../src/lib/furniture/placeOn";
import type { FurniturePlacement, ProceduralParams } from "../src/lib/types";

const room = () => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test" });
const piece = (id: string, patch: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), ...patch });
const bath = (params: ProceduralParams = {}, patch: Partial<FurniturePlacement> = {}) => piece("bath-bath-builtIn", { widthCm: 188, depthCm: 65, params: { bath: "builtIn", fittingSide: "left", ...params }, ...patch });

describe("a shelf at the end of a bath", () => {
  it("leaves baths without one as they were", () => {
    expect(bathLayout(bath())).toEqual({ tapEnd: -1, tub: { x0: -94, x1: 94 }, shelf: null });
    expect(partsOf(bath())).toEqual([]);
  });

  it("goes at the end asked for, out of the bath's own length", () => {
    expect(bathLayout(bath({ endShelf: "far" }))).toMatchObject({ tub: { x0: -94, x1: 74 }, shelf: { x0: 74, x1: 94 } });
    expect(bathLayout(bath({ endShelf: "taps" }))).toMatchObject({ tub: { x0: -74, x1: 94 }, shelf: { x0: -94, x1: -74 } });
    expect(bathLayout(bath({ endShelf: "taps", fittingSide: "right", endShelfCm: 30 }))).toMatchObject({ tub: { x0: -94, x1: 64 } });
    expect(partsOf(bath({ endShelf: "far" })).map((p) => p.id)).toEqual(["shelf"]);
  });

  it("always leaves a bath to lie in, and only built-in baths have one", () => {
    const l = bathLayout(bath({ endShelf: "far", endShelfCm: 60 }, { widthCm: 130 }));
    expect(l.tub.x1 - l.tub.x0).toBe(100);
    expect(bathLayout(bath({ endShelf: "far" }, { widthCm: 100 })).shelf).toBeNull();
    expect(bathLayout(bath({ endShelf: "far", bath: "freestanding" })).shelf).toBeNull();
  });

  it("stays by the taps when the bath is flipped, and isn't copied with a look", () => {
    const f = bath({ endShelf: "taps" });
    expect(bathLayout({ ...f, ...mirrorHand(f) }).shelf).toMatchObject({ x0: 74, x1: 94 });
    expect(copyLook(f, bath()).params!.endShelf).toBeUndefined();
  });

  it("is where things put on the bath go, one after another, whichever way the bath is turned", () => {
    for (const rotationDeg of [0, 90]) {
      const r = room();
      const b = bath({ endShelf: "far" }, { id: "b", xCm: 200, zCm: 200, elevationCm: 0, rotationDeg });
      r.furniture = [b];
      for (const id of ["one", "two"]) {
        const it = piece("decor-soapSet", { id });
        const put = { ...it, ...placeOn(it, b, r) };
        r.furniture.push(put);
        const along = rotationDeg ? put.zCm - 200 : put.xCm - 200;
        expect(along).toBeCloseTo(84);
        expect(put.elevationCm).toBe(55);
      }
      const [, one, two] = r.furniture;
      expect(Math.hypot(one.xCm - two.xCm, one.zCm - two.zCm)).toBeGreaterThan(18);
    }
  });
});
