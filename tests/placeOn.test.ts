import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { placeOn, sitsOnThings, standingOn, surfacesFor } from "../src/lib/furniture/placeOn";
import { analyseLayout } from "../src/lib/geometry/furniture";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};

describe("putting things on other pieces", () => {
  it("knows what sits on things", () => {
    const r = room();
    expect(sitsOnThings(add(r, "cushion"))).toBe(true);
    expect(sitsOnThings(add(r, "lamp-table"))).toBe(true);
    expect(sitsOnThings(add(r, "tv-55-stand"))).toBe(true);
    expect(sitsOnThings(add(r, "plant-snakePlant-medium"))).toBe(true);
    expect(sitsOnThings(add(r, "sofa-3"))).toBe(false);
    expect(sitsOnThings(add(r, "plant-olive-tall"))).toBe(false);
  });

  it("puts a lamp on the sideboard top, turned with it, and a second one beside it", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 40, rotationDeg: 0 });
    const lamp = add(r, "lamp-table", { xCm: 100, zCm: 200, elevationCm: 0 });
    Object.assign(lamp, placeOn(lamp, sb, r));
    expect(lamp.elevationCm).toBe(80);
    expect(lamp.xCm).toBe(200);
    expect(standingOn(lamp, r)?.id).toBe(sb.id);
    const lamp2 = add(r, "lamp-table", { xCm: 100, zCm: 250, elevationCm: 0 });
    Object.assign(lamp2, placeOn(lamp2, sb, r));
    expect(lamp2.elevationCm).toBe(80);
    expect(Math.abs(lamp2.xCm - lamp.xCm)).toBeGreaterThanOrEqual(30);
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("puts cushions against the sofa back on the seat, facing out", () => {
    const r = room();
    const sofa = add(r, "sofa-3", { xCm: 200, zCm: 200, rotationDeg: 90 });
    const c1 = add(r, "cushion");
    Object.assign(c1, placeOn(c1, sofa, r));
    expect(c1.elevationCm).toBe(45);
    expect(c1.rotationDeg).toBe(90);
    const c2 = add(r, "cushion");
    Object.assign(c2, placeOn(c2, sofa, r));
    expect(Math.hypot(c2.xCm - c1.xCm, c2.zCm - c1.zCm)).toBeGreaterThan(40);
  });

  it("puts a TV on its unit, and lists nearest surfaces first", () => {
    const r = room();
    const unit = add(r, "tv-unit", { xCm: 300, zCm: 30 });
    add(r, "coffee-rect", { xCm: 150, zCm: 200 });
    const tv = add(r, "tv-55-stand", { xCm: 280, zCm: 120 });
    expect(surfacesFor(tv, r)[0].id).toBe(unit.id);
    Object.assign(tv, placeOn(tv, unit, r));
    expect(tv.elevationCm).toBe(50);
    expect(analyseLayout(r).filter((i) => i.ids.includes(tv.id) && i.severity === "error")).toEqual([]);
  });
});
