import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { buildPeninsula, buildRun, unitWidths } from "../src/lib/furniture/kitchen";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { wallById } from "../src/lib/geometry/shape";
import type { Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Kitchen", lengthCm: 500, widthCm: 400 });

describe("fitted kitchen", () => {
  it("fills a run with 60 cm units and one odd one", () => {
    expect(unitWidths(300)).toEqual([60, 60, 60, 60, 60]);
    expect(unitWidths(340)).toEqual([60, 60, 60, 60, 60, 40]);
    expect(unitWidths(310)).toEqual([60, 60, 60, 60, 70]);
    expect(unitWidths(20)).toEqual([20]);
  });

  it("a full run along a wall sits flush, inside the room and with no clashes", () => {
    const r = room();
    const pieces = buildRun(r, { wall: "north", fromCm: 0, lengthCm: 500, wallUnits: true, sink: true, hob: true, tallStart: "fridge", tallEnd: "oven" });
    const base = pieces.filter((p) => p.category === "kitchenBase");
    expect(base.reduce((n, p) => n + p.widthCm, 0)).toBe(380);
    expect(pieces.filter((p) => p.category === "kitchenTall")).toHaveLength(2);
    expect(pieces.some((p) => p.params.builtIn === "dishwasher")).toBe(true);
    expect(pieces.some((p) => p.params.builtIn === "oven" && p.category === "kitchenBase")).toBe(true);
    expect(pieces.some((p) => p.params.appliance === "sink")).toBe(true);
    // backs against the north wall (z = 0), facing into the room
    for (const p of base) expect(p.zCm - p.depthCm / 2).toBeCloseTo(0);
    const worktop = pieces.find((p) => p.category === "worktop")!;
    expect(worktop.widthCm).toBe(380);
    expect(worktop.elevationCm).toBe(87);
    const issues = analyseLayout({ ...r, furniture: pieces }).filter((i) => i.severity === "error");
    expect(issues.map((i) => i.message)).toEqual([]);
  });

  it("a peninsula runs into the room with stools under the bar", () => {
    const r = room();
    const pieces = buildPeninsula(r, { wall: "west", fromCm: 100, lengthCm: 180, cupboardsFace: "left", overhangCm: 30, stools: 3 });
    const w = wallById(r, "west")!;
    const units = pieces.filter((p) => p.category === "kitchenBase");
    expect(units.reduce((n, p) => n + p.widthCm, 0)).toBe(180);
    // the units run out from the west wall (x from 0 to 180)
    expect(Math.min(...units.map((u) => u.xCm - u.widthCm / 2))).toBeCloseTo(0);
    expect(Math.max(...units.map((u) => u.xCm + u.widthCm / 2))).toBeCloseTo(180);
    expect(pieces.filter((p) => p.category === "barStool")).toHaveLength(3);
    expect(w).toBeTruthy();
    const issues = analyseLayout({ ...r, furniture: pieces }).filter((i) => i.severity === "error");
    expect(issues.map((i) => i.message)).toEqual([]);
  });
});
