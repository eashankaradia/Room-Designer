import { describe, expect, it } from "vitest";
import { decomposeWall, floorRuns } from "../src/lib/geometry/walls";
import { openingRect, rectArea, wallFrame, wallLength, wallToPlan } from "../src/lib/geometry/room";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT, validateRoomInput } from "../src/lib/defaults";
import { validateFeatures } from "../src/lib/geometry/validation";
import { herringbonePlanks } from "../src/lib/materials/patterns";
import { cm, toCm } from "../src/lib/units";
import type { Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });

describe("units", () => {
  it("converts cm to scene metres and back exactly", () => {
    expect(cm(500)).toBe(5);
    expect(cm(320)).toBe(3.2);
    expect(toCm(cm(240))).toBe(240);
  });
});

describe("room dimensions", () => {
  it("keeps the exact interior dimensions entered", () => {
    const r = room();
    expect(r.lengthCm).toBe(500);
    expect(r.widthCm).toBe(320);
    expect(r.ceilingHeightCm).toBe(240);
    expect(wallLength(r, "north")).toBe(500);
    expect(wallLength(r, "south")).toBe(500);
    expect(wallLength(r, "east")).toBe(320);
    expect(wallLength(r, "west")).toBe(320);
  });

  it("rejects out-of-range input instead of clamping it", () => {
    expect(validateRoomInput({ lengthCm: 20 }).lengthCm).toMatch(/between/);
    expect(validateRoomInput({ lengthCm: 500, widthCm: 320, ceilingHeightCm: 240 })).toEqual({});
    expect(validateRoomInput({ name: "  " }).name).toBeDefined();
  });

  it("wall frames run corner to corner around the interior, left to right as seen from inside", () => {
    const r = room();
    const corners = (["north", "east", "south", "west"] as const).map((side) => {
      const f = wallFrame(r, side);
      return [wallToPlan(f, 0, 0), wallToPlan(f, f.length, 0)];
    });
    expect(corners).toEqual([
      [{ x: 0, z: 0 }, { x: 500, z: 0 }],
      [{ x: 500, z: 0 }, { x: 500, z: 320 }],
      [{ x: 500, z: 320 }, { x: 0, z: 320 }],
      [{ x: 0, z: 320 }, { x: 0, z: 0 }],
    ]);
    // Inward normals point into the room.
    for (const side of ["north", "east", "south", "west"] as const) {
      const f = wallFrame(r, side);
      const p = wallToPlan(f, f.length / 2, 10);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(500);
      expect(p.z).toBeGreaterThan(0);
      expect(p.z).toBeLessThan(320);
      // rotationY maps local +X onto the wall direction
      expect(Math.cos(f.rotationY)).toBeCloseTo(f.dirX);
      expect(-Math.sin(f.rotationY)).toBeCloseTo(f.dirZ);
    }
  });
});

describe("wall decomposition", () => {
  it("returns a single solid for a wall without openings", () => {
    expect(decomposeWall(0, 500, 240, [])).toEqual([{ x0: 0, x1: 500, y0: 0, y1: 240 }]);
  });

  it("cuts a real hole for a window: solid area = wall - window", () => {
    const win = { x0: 190, x1: 310, y0: 90, y1: 210 };
    const solids = decomposeWall(0, 500, 240, [win]);
    const area = solids.reduce((s, r) => s + rectArea(r), 0);
    expect(area).toBeCloseTo(500 * 240 - 120 * 120);
    // nothing solid inside the window
    for (const s of solids) {
      const overlap = Math.max(0, Math.min(s.x1, win.x1) - Math.max(s.x0, win.x0)) * Math.max(0, Math.min(s.y1, win.y1) - Math.max(s.y0, win.y0));
      expect(overlap).toBe(0);
    }
  });

  it("handles multiple doors and windows on one wall, including overlapping openings", () => {
    const openings = [
      { x0: 15, x1: 91, y0: 0, y1: 198 },
      { x0: 150, x1: 270, y0: 90, y1: 210 },
      { x0: 250, x1: 350, y0: 100, y1: 200 }, // overlaps the previous one
      { x0: 400, x1: 480, y0: 0, y1: 200 },
    ];
    const solids = decomposeWall(0, 500, 240, openings);
    const area = solids.reduce((s, r) => s + rectArea(r), 0);
    const union = 76 * 198 + 120 * 120 + 100 * 100 - 20 * 100 + 80 * 200;
    expect(area).toBeCloseTo(500 * 240 - union);
  });

  it("clips openings that run past the wall end", () => {
    const solids = decomposeWall(0, 100, 240, [{ x0: 80, x1: 150, y0: 0, y1: 200 }]);
    expect(solids.reduce((s, r) => s + rectArea(r), 0)).toBeCloseTo(100 * 240 - 20 * 200);
  });

  it("interrupts skirting only at floor-level openings", () => {
    const runs = floorRuns(0, 500, [
      { x0: 15, x1: 91, y0: 0, y1: 198 },
      { x0: 190, x1: 310, y0: 90, y1: 210 },
    ], 12);
    expect(runs).toEqual([[0, 15], [91, 500]]);
  });
});

describe("features", () => {
  it("creates doors and windows whose openings match their dimensions", () => {
    const r = room();
    const door = createFeature("door", "south", r);
    const rect = openingRect(door)!;
    expect(rect.x1 - rect.x0).toBe(door.widthCm);
    expect(rect.y1 - rect.y0).toBe(door.heightCm);
    expect(rect.y0).toBe(0);
    const win = createFeature("window", "north", r);
    expect(openingRect(win)!.y0).toBe(win.elevationCm);
  });

  it("warns but does not alter features that do not fit or overlap", () => {
    const r = room();
    const a = { ...createFeature("window", "east", r), offsetCm: 250, widthCm: 120 };
    const b = { ...createFeature("door", "east", r), offsetCm: 260 };
    r.features = [a, b];
    const warnings = validateFeatures(r);
    expect(warnings.some((w) => w.featureId === a.id && /past the end/.test(w.message))).toBe(true);
    expect(warnings.some((w) => /overlap/.test(w.message))).toBe(true);
    expect(r.features[0].offsetCm).toBe(250);
  });
});

describe("herringbone pattern", () => {
  it("tiles the period square exactly once everywhere", () => {
    const L = 60;
    const w = 12;
    const period = 2 * L;
    const planks = herringbonePlanks(L, w);
    for (let i = 0; i < 400; i++) {
      const px = ((i * 37.13) % period) + 0.37;
      const py = ((i * 53.71) % period) + 0.29;
      let hits = 0;
      for (const p of planks) {
        for (const dx of [-period, 0, period]) {
          for (const dy of [-period, 0, period]) {
            if (px >= p.x + dx && px < p.x + dx + p.w && py >= p.y + dy && py < p.y + dy + p.h) hits++;
          }
        }
      }
      expect(hits).toBe(1);
    }
  });
});
