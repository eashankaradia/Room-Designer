import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { placeOn } from "../src/lib/furniture/placeOn";
import { dragPlacement } from "../src/lib/geometry/drag";
import { moveResting, needsSupport, removeResting, restHeight } from "../src/lib/geometry/rest";
import { stairLayout } from "../src/lib/furniture/stairs";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};
const get = (list: FurniturePlacement[], id: string) => list.find((f) => f.id === id)!;

describe("moved pieces rest on something", () => {
  it("knows what hangs and what stands", () => {
    const r = room();
    expect(needsSupport(add(r, "lamp-table"))).toBe(true);
    expect(needsSupport(add(r, "sofa-3"))).toBe(true);
    expect(needsSupport(add(r, "lamp-pendant"))).toBe(false);
    expect(needsSupport(add(r, "mirror"))).toBe(false);
    expect(needsSupport(add(r, "tv-65-wall"))).toBe(false);
    expect(needsSupport(add(r, "curtains"))).toBe(false);
  });

  it("a lamp slid off the sideboard drops to the floor; one still on it stays", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 40, rotationDeg: 0 });
    const lamp = add(r, "lamp-table", { xCm: 100, zCm: 200 });
    Object.assign(lamp, placeOn(lamp, sb, r));
    expect(lamp.elevationCm).toBe(80);
    const along = moveResting(r.furniture, lamp.id, { xCm: lamp.xCm + 20 });
    expect(get(along, lamp.id).elevationCm).toBe(80);
    const off = moveResting(r.furniture, lamp.id, { xCm: 200, zCm: 250 });
    expect(get(off, lamp.id).elevationCm).toBe(0);
  });

  it("a lamp dragged over a table climbs onto it; a chair dragged under it stays on the floor", () => {
    const r = room();
    const table = add(r, "dining-rect", { xCm: 250, zCm: 200 });
    const lamp = add(r, "lamp-table", { xCm: 80, zCm: 80, elevationCm: 0 });
    const chair = add(r, "dining-chair", { xCm: 80, zCm: 300 });
    expect(dragPlacement(lamp, r, 250, 200, { pxToCm: 1, floating: false }).elevationCm).toBe(table.heightCm);
    expect(dragPlacement(chair, r, 250, 200 + table.depthCm / 2 - 5, { pxToCm: 1, floating: false }).elevationCm).toBe(0);
  });

  it("something typed into mid-air drops down, unless floating", () => {
    const r = room();
    const box = add(r, "lamp-floor", { xCm: 100, zCm: 100 });
    expect(get(moveResting(r.furniture, box.id, { elevationCm: 60 }), box.id).elevationCm).toBe(0);
    expect(dragPlacement({ ...box, elevationCm: 60 }, r, 120, 120, { pxToCm: 1 }).elevationCm).toBe(60);
  });

  it("things on a piece go with it when it moves and turns, and drop when it is removed", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 100, rotationDeg: 0 });
    const lamp = add(r, "lamp-table", { xCm: 0, zCm: 0 });
    Object.assign(lamp, placeOn(lamp, sb, r));
    const dx = lamp.xCm - sb.xCm;
    const moved = moveResting(r.furniture, sb.id, { xCm: 300, zCm: 200, rotationDeg: 90 });
    const l = get(moved, lamp.id);
    expect(l.elevationCm).toBe(80);
    expect(l.xCm).toBeCloseTo(300, 0);
    expect(l.zCm).toBeCloseTo(200 + dx, 0);
    const gone = removeResting(r.furniture, sb.id);
    expect(get(gone, lamp.id).elevationCm).toBe(0);
  });

  it("a taller unit lifts what is on it", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 100 });
    const lamp = add(r, "lamp-table");
    Object.assign(lamp, placeOn(lamp, sb, r));
    expect(get(moveResting(r.furniture, sb.id, { heightCm: 90 }), lamp.id).elevationCm).toBe(90);
  });

  it("a worktop over several units stays when one unit is moved away", () => {
    const r = room();
    const a = add(r, "kitchen-base-600", { xCm: 30, zCm: 30 });
    add(r, "kitchen-base-600", { xCm: 90, zCm: 30 });
    add(r, "kitchen-base-600", { xCm: 150, zCm: 30 });
    const top = add(r, "worktop-300", { widthCm: 180, depthCm: 62, xCm: 90, zCm: 31, elevationCm: 87 });
    const out = moveResting(r.furniture, a.id, { xCm: 300, zCm: 300 });
    expect(get(out, top.id).xCm).toBe(90);
    expect(get(out, top.id).elevationCm).toBe(87);
  });

  it("a plant can stand on a stair tread", () => {
    const r = room();
    const st = add(r, "stairs-straight", { xCm: 200, zCm: 200, rotationDeg: 0, heightCm: 240 });
    const L = stairLayout(st);
    const t = L.treads[2];
    const plant = add(r, "plant-snakePlant-medium", { xCm: 200, zCm: 200 + (t.z0 + t.z1) / 2, elevationCm: 0 });
    const others = r.furniture.filter((o) => o.id !== plant.id);
    expect(restHeight(plant, others, { climb: true })).toBeCloseTo(t.top, 1);
    expect(restHeight({ ...plant, elevationCm: 150 }, others)).toBeCloseTo(t.top, 1);
  });
});
