import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildAccessory } from "../src/components/viewport/furniture/dressing/buildAccessory";
import { buildDressing } from "../src/components/viewport/furniture/dressing/buildDressing";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { FURNITURE_PRESETS, PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { DECOR_BY_KIND } from "../src/lib/furniture/decor";
import { DRESSING, DRESSING_DECOR, dressingGroups, dressingShelving, guessDressing, isDrawnExact } from "../src/lib/furniture/dressing";
import { nearestSeat } from "../src/lib/furniture/people";
import { isSurface, placeOn, shelfChoices, sitsOnThings, standingOn } from "../src/lib/furniture/placeOn";
import { rowNames } from "../src/lib/furniture/shelving";
import { isWallPiece } from "../src/lib/geometry/drag";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { shelfUnder, takenRows } from "../src/lib/geometry/shelves";
import { moveResting } from "../src/lib/geometry/rest";
import { draftFromExtraction } from "../src/lib/products/library";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Dressing room" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};
const sizeOf = (parts: Array<{ geometry: THREE.BufferGeometry }>) => {
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return box;
};

describe("dressing room pieces", () => {
  it("lists every piece and accessory once, under a heading in the Dressing room list", () => {
    const groups = dressingGroups(FURNITURE_PRESETS);
    const ids = groups.flatMap((g) => g.items.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of DRESSING) expect(ids).toContain(`dressing-${d.kind}`);
    for (const k of DRESSING_DECOR) expect(ids).toContain(`decor-${k}`);
    // and the ones that were in the app already
    for (const id of ["wardrobe-rail", "dressing-table", "dressing-stool", "mirror-leaning", "mirror-arch-leaning"]) expect(ids).toContain(id);
    expect(FURNITURE_PRESETS.filter((p) => p.category === "decoration" && DECOR_BY_KIND[p.params.decor!].group === "dressing").length).toBe(DRESSING_DECOR.length);
  });

  /** How far off its size something is built, where that is more than `slack`. */
  const off = (name: string, parts: Array<{ geometry: THREE.BufferGeometry }>, [w, d, h]: number[], slack: number) => {
    const s = sizeOf(parts).getSize(new THREE.Vector3());
    return ([["wide", s.x, w], ["deep", s.z, d], ["high", s.y, h]] as const).filter(([, got, want]) => Math.abs(got / want - 1) > slack).map(([way, got, want]) => `${name} is ${got.toFixed(1)} ${way}, not ${want}`);
  };

  it("builds every piece about the size it says, with and without clothes, with no broken shapes", () => {
    const wrong: string[] = [];
    for (const d of DRESSING)
      for (const filled of [true, false])
        for (const k of [1, 1.4]) {
          const [w, dp, h] = d.size.map((v) => v * k);
          const p = { category: "dressingRoom" as const, params: { dressing: d.kind, filled }, widthCm: w, depthCm: dp, heightCm: h };
          const parts = buildDressing(p);
          for (const q of parts) expect(q.geometry.attributes.position.array.every(Number.isFinite), d.kind).toBe(true);
          // the model stretches the rest of the way; shelving isn't stretched, so it must be right already
          wrong.push(...off(`${d.kind}${filled ? "" : ", empty"}`, parts, [w, dp, h], isDrawnExact(p) ? 0.011 : 0.2).filter((m) => !(d.wallAtCm && m.includes("high"))));
          // a rail is only as tall as what hangs on it, but its top is always at the top
          expect(sizeOf(parts).max.y / h, d.kind).toBeGreaterThan(0.85);
          if (d.wallAtCm) expect(sizeOf(parts).min.y, d.kind).toBeGreaterThanOrEqual(-0.1);
        }
    expect(wrong).toEqual([]);
  });

  it("builds every accessory about the size it says", () => {
    const wrong: string[] = [];
    for (const kind of DRESSING_DECOR) {
      const d = DECOR_BY_KIND[kind];
      wrong.push(...off(kind, buildAccessory(kind, { w: d.widthCm, d: d.depthCm, h: d.heightCm }), [d.widthCm, d.depthCm, d.heightCm], 0.2));
    }
    expect(wrong).toEqual([]);
  });

  it("stands a handbag on a shelf of a walk-in unit, and moves it with the unit", () => {
    const r = room();
    const unit = add(r, "dressing-unitShelves", { xCm: 200, zCm: 25, rotationDeg: 0 });
    const bag = add(r, "decor-handbag", { xCm: 100, zCm: 250 });
    expect(sitsOnThings(bag)).toBe(true);
    Object.assign(bag, placeOn(bag, unit, r));
    expect(dressingShelving(unit).spaces.some((s) => Math.abs(s.y - bag.elevationCm) < 0.1)).toBe(true);
    expect(standingOn(bag, r)?.id).toBe(unit.id);
    expect(shelfChoices(bag, unit)!.options.map((o) => o.name)).toEqual(rowNames(unit));
    expect(rowNames(unit).at(-1)).toBe("On top");
    // that shelf's own folded clothes make way for it
    expect(takenRows(unit, r.furniture)).toBe(String(shelfUnder(bag, unit)!.row));
    const drawn = (taken?: Set<number>) => buildDressing(unit, taken).reduce((n, q) => n + q.geometry.attributes.position.count, 0);
    expect(drawn(new Set([shelfUnder(bag, unit)!.row]))).toBeLessThan(drawn());
    const moved = moveResting(r.furniture, unit.id, { xCm: 260 });
    expect(moved.find((o) => o.id === bag.id)?.xCm).toBeCloseTo(bag.xCm + 60, 0);
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("holds things on the island and the seats, but not on a dummy or a coat stand", () => {
    const r = room();
    const island = add(r, "dressing-island", { xCm: 200, zCm: 200 });
    const box = add(r, "decor-jewelleryBox");
    expect(placeOn(box, island, r).elevationCm).toBe(92);
    const chaise = add(r, "dressing-chaise", { xCm: 200, zCm: 330 });
    expect(placeOn(box, chaise, r).elevationCm).toBe(43);
    for (const kind of ["dressForm", "coatStand", "valetStand", "steamer", "wallRail", "pegRail"]) expect(isSurface(add(r, `dressing-${kind}`)), kind).toBe(false);
    expect(nearestSeat(r, 200, 330, 40)?.seatCm).toBe(43);
  });

  it("hangs rails on the wall and advises on space round the island", () => {
    const r = room();
    const rail = add(r, "dressing-wallRail");
    expect(isWallPiece(rail)).toBe(true);
    expect(rail.elevationCm).toBe(85);
    expect(rail.zCm).toBe(23);
    r.furniture = [];
    add(r, "dressing-unitDouble", { xCm: 200, zCm: 25, rotationDeg: 0 });
    add(r, "dressing-island", { xCm: 200, zCm: 125 });
    expect(analyseLayout(r).some((i) => i.kind === "walkway")).toBe(true);
    // units side by side are meant to touch
    r.furniture = [];
    add(r, "dressing-unitDouble", { xCm: 200, zCm: 25, rotationDeg: 0 });
    add(r, "dressing-unitLong", { xCm: 287.5, zCm: 25, rotationDeg: 0 });
    expect(analyseLayout(r)).toEqual([]);
  });

  it("recognises imported dressing room things by name", () => {
    expect(guessCategory("Three tier shoe rack, bamboo")).toBe("dressingRoom");
    expect(guessCategory("Freestanding jewellery armoire")).toBe("dressingRoom");
    expect(guessCategory("Heavy duty clothes rail")).toBe("wardrobe");
    expect(guessCategory("Velvet jewellery box")).toBe("decoration");
    expect(guessCategory("Hollywood mirror with bulbs")).toBe("decoration");
    expect(guessCategory("Leather handbag")).toBe("decoration");
    // unchanged
    expect(guessCategory("Kyle dressing table")).toBe("dressingTable");
    expect(guessCategory("Round wall mirror")).toBe("mirror");
    expect(guessDressing("Oak valet stand")).toBe("valetStand");
    const draft = draftFromExtraction({ name: "Wall-mounted clothes rail", category: "dressingRoom", dimensions: {}, images: [], colours: [], materials: [], sources: {}, retailer: "Shop", url: "https://example.com", status: "ok" } as never);
    expect(draft.params).toMatchObject({ dressing: "wallRail", mount: "wall" });
  });
});
