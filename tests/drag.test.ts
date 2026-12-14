import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { dragPlacement } from "../src/lib/geometry/drag";
import type { Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room", lengthCm: 500, widthCm: 320 } as typeof DEFAULT_ROOM_INPUT);
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;

describe("dragging", () => {
  it("pulls a sofa's back onto a wall from about 20 px away", () => {
    const r = room();
    const sofa = { ...placementFromPreset(preset("sofa-3"), r), rotationDeg: 0 };
    // depth 95: back edge 15 cm from the north wall
    const s = dragPlacement(sofa, r, 250, 95 / 2 + 15, { pxToCm: 1 });
    expect(s.zCm).toBe(95 / 2);
    expect(s.guides.length).toBeGreaterThan(0);
    // far from everything: left alone
    const free = dragPlacement(sofa, r, 250, 160, { pxToCm: 1 });
    expect(free.zCm).toBe(160);
  });

  it("lines a piece up with the edge of another", () => {
    const r = room();
    const unit = { ...placementFromPreset(preset("tv-unit"), r), xCm: 200, zCm: 200, rotationDeg: 0 };
    r.furniture.push(unit);
    const side = { ...placementFromPreset(preset("side-table"), r), rotationDeg: 0 };
    const s = dragPlacement(side, r, 200 + unit.widthCm / 2 + side.widthCm / 2 + 6, 120, { pxToCm: 1 });
    expect(s.xCm).toBe(200 + unit.widthCm / 2 + side.widthCm / 2);
  });

  it("slides a wall TV along the nearest wall and centres it over the unit", () => {
    const r = room();
    const unit = { ...placementFromPreset(preset("tv-unit"), r), xCm: 180, zCm: 320 - 20, rotationDeg: 180 };
    r.furniture.push(unit);
    const tv = placementFromPreset(preset("tv-65-wall"), r);
    const s = dragPlacement(tv, r, 186, 280, { pxToCm: 1 });
    expect(s.rotationDeg).toBe(180);
    expect(s.zCm).toBeCloseTo(320 - tv.depthCm / 2);
    expect(s.xCm).toBe(180);
    const east = dragPlacement(tv, r, 480, 150, { pxToCm: 1 });
    expect(east.rotationDeg).toBe(90);
    expect(east.xCm).toBeCloseTo(500 - tv.depthCm / 2);
  });

  it("puts a TV on a stand onto the unit it is dragged over", () => {
    const r = room();
    const unit = { ...placementFromPreset(preset("tv-unit"), r), xCm: 250, zCm: 300, rotationDeg: 180 };
    r.furniture.push(unit);
    const tv = placementFromPreset(preset("tv-55-stand"), r);
    const s = dragPlacement(tv, r, 255, 298, { pxToCm: 1 });
    expect(s.elevationCm).toBe(unit.elevationCm + unit.heightCm);
    expect(s.xCm).toBe(250);
    expect(s.rotationDeg).toBe(180);
    expect(dragPlacement(tv, r, 100, 100, { pxToCm: 1 }).elevationCm).toBe(0);
  });
});

describe("against a chosen wall", async () => {
  const { againstWall } = await import("../src/lib/geometry/furniture");
  it("puts the back on the picked wall, facing in, for straight and corner sofas", () => {
    const r = room();
    const sofa = { ...placementFromPreset(preset("sofa-3"), r), xCm: 250, zCm: 100, rotationDeg: 0 };
    expect(againstWall(sofa, r, "east")).toEqual({ xCm: 500 - 95 / 2, zCm: 105, rotationDeg: 90 }); // 210 wide: kept inside the wall
    const corner = { ...placementFromPreset(preset("sofa-corner"), r), xCm: 250, zCm: 160, rotationDeg: 90 };
    const s = againstWall(corner, r, "north");
    expect(s.rotationDeg).toBe(0);
    expect(s.zCm).toBeCloseTo(241 / 2);
  });
});
