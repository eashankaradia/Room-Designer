import { describe, expect, it } from "vitest";
import type { FurniturePlacement } from "@/lib/types";
import { GARDEN_PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { baseUnder, dugOutOf, groundAt, groundUnder } from "@/lib/garden/ground";
import { blend, digsIn, isShaped, stepSizes, steepness, surfaceOf } from "@/lib/garden/terrain";
import { addResting, moveResting, removeResting } from "@/lib/geometry/rest";
import { outlineInPlan, placedOutline, splitSide } from "@/lib/geometry/areaShape";

const room = { ...createGarden("home", DEFAULT_GARDEN, []), lengthCm: 2000, widthCm: 2000, furniture: [] };
let n = 0;
const piece = (id: string, patch: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const p = placementFromPreset(GARDEN_PRESETS.find((q) => q.id === id)!, room);
  return { ...p, id: `p${++n}`, xCm: 1000, zCm: 1000, rotationDeg: 0, elevationCm: 0, ...patch, params: { ...p.params, ...patch.params } };
};
const patio = (patch: Partial<FurniturePlacement> = {}) => piece("garden-area-patio", { heightCm: 4, ...patch });
const chair = (patch: Partial<FurniturePlacement> = {}) => piece("garden-gardenDiningChair", patch);
const height = (all: FurniturePlacement[], id: string) => all.find((f) => f.id === id)!.elevationCm;

describe("how an area lies", () => {
  it("is flat at its own thickness unless something else is asked for", () => {
    const p = patio();
    expect(isShaped(p)).toBe(false);
    expect(groundAt(1100, 1100, [p])).toBe(4);
    expect(groundAt(1500, 1100, [p])).toBe(0);
  });

  it("slopes evenly, the way it is turned", () => {
    const p = patio({ params: { terrain: { slope: { riseCm: 40, towardsDeg: 90 } } } });
    expect(groundAt(801, 1000, [p])).toBeCloseTo(4.1, 0);
    expect(groundAt(1000, 900, [p])).toBeCloseTo(24, 1);
    expect(groundAt(1199, 1000, [p])).toBeCloseTo(43.9, 0);
    // turned a quarter: the way up is now down the plan
    const q = { ...p, rotationDeg: 90 };
    expect(groundAt(1000, 1190, [q])).toBeGreaterThan(40);
    expect(steepness(p)).toBe(10);
  });

  it("runs smoothly between corners of different heights, and exactly along its sides", () => {
    const flat = patio();
    const o = outlineInPlan(flat);
    o.points[0].upCm = 60;
    const p = { ...flat, ...placedOutline(flat, o) };
    const [a, b] = o.points;
    expect(groundAt(a.xCm + 0.2, a.zCm + 0.2, [p])).toBeCloseTo(64, 0);
    expect(groundAt((a.xCm + b.xCm) / 2, a.zCm + 0.01, [p])).toBeCloseTo(34, 0);
    const mid = groundAt(1000, 1000, [p]);
    expect(mid).toBeGreaterThan(8);
    expect(mid).toBeLessThan(34);
    // a corner added half way along keeps the height it has there
    expect(splitSide(o, 0).points[1].upCm).toBe(30);
  });

  it("blends L shapes without going outside the heights it was given", () => {
    const l = [{ x: 0, z: 0 }, { x: 200, z: 0 }, { x: 200, z: 100 }, { x: 100, z: 100 }, { x: 100, z: 200 }, { x: 0, z: 200 }];
    const h = blend(l, [0, 0, 0, 50, 0, 0]);
    for (let x = 5; x < 200; x += 10) for (let z = 5; z < 200; z += 10) if (x < 100 || z < 100) expect(h({ x, z })).toBeGreaterThanOrEqual(0);
    expect(h({ x: 100, z: 100 })).toBe(50);
    expect(blend(l, [7, 7, 7, 7, 7, 7])({ x: 40, z: 60 })).toBeCloseTo(7, 6);
  });

  it("comes down to the lawn over a bank", () => {
    const p = patio({ heightCm: 60, params: { terrain: { bankCm: 80 } } });
    expect(groundAt(1000, 1000, [p])).toBeCloseTo(60, 5);
    expect(groundAt(801, 1000, [p])).toBeLessThan(1);
    expect(groundAt(840, 1000, [p])).toBeCloseTo(30, 0);
  });
});

describe("steps", () => {
  it("rise evenly from the front", () => {
    const s = piece("garden-area-steps", { widthCm: 150, depthCm: 105, heightCm: 45, params: { stepCount: 3 } });
    expect(stepSizes(s)).toMatchObject({ count: 3, riserCm: 15, treadCm: 35, easy: true });
    expect(groundAt(1000, 1050, [s])).toBe(15);
    expect(groundAt(1000, 1000, [s])).toBe(30);
    expect(groundAt(1000, 950, [s])).toBe(45);
  });
});

describe("hollows", () => {
  const pit = () => patio({ params: { terrain: { sunkCm: 45 } } });
  it("lower the ground, through the lawn and the patio they are dug into", () => {
    const p = pit();
    expect(digsIn(p)).toBe(true);
    expect(surfaceOf(p).low).toBe(-45);
    const round = patio({ widthCm: 900, depthCm: 900 });
    expect(groundAt(1000, 1000, [round, p])).toBe(-45);
    expect(groundAt(1000, 1000, [p, round])).toBe(-45);
    expect(groundAt(1000, 1300, [round, p])).toBe(4);
    expect(dugOutOf(round, [round, p])).toEqual([p]);
    expect(dugOutOf(null, [round, p])).toEqual([p]);
    expect(dugOutOf(p, [round, p])).toEqual([]);
  });
  it("hold decks and steps on their floor", () => {
    const p = pit();
    const steps = piece("garden-area-steps", { widthCm: 100, depthCm: 90, heightCm: 45, zCm: 885 });
    const all = addResting([p], steps);
    expect(height(all, steps.id)).toBe(-45);
    expect(groundAt(1000, 853, all)).toBe(0);
  });
});

describe("what stands on it", () => {
  it("goes up and down with the ground, and so does what stands on that", () => {
    const p = patio();
    const table = piece("garden-gardenTable", { elevationCm: 4 });
    const lamp = piece("garden-light-lantern", { elevationCm: 4 + table.heightCm });
    let all = moveResting([p, table, lamp], p.id, { params: { ...p.params, terrain: { sunkCm: 100 } } });
    expect(height(all, table.id)).toBe(-100);
    expect(height(all, lamp.id)).toBeCloseTo(table.heightCm - 100, 1);
    all = moveResting(all, table.id, { xCm: 1050 });
    expect(all.find((f) => f.id === lamp.id)).toMatchObject({ xCm: 1050, elevationCm: Math.round((table.heightCm - 100) * 10) / 10 });
    all = removeResting(all, p.id);
    expect(height(all, table.id)).toBe(0);
  });

  it("stands at the height of the slope where it is dragged to", () => {
    const p = patio({ params: { terrain: { slope: { riseCm: 40, towardsDeg: 90 } } } });
    const c = chair({ elevationCm: 24 });
    const all = moveResting([p, c], c.id, { xCm: 1150 });
    expect(height(all, c.id)).toBeCloseTo(39, 0);
  });

  it("is laid on the terrace it lies on, and follows it", () => {
    const terrace = patio({ widthCm: 800, depthCm: 800, heightCm: 60 });
    const top = patio({ widthCm: 200, depthCm: 200 });
    const all = addResting([terrace, chair({ elevationCm: 60 })], top);
    expect(height(all, top.id)).toBe(60);
    expect(all.find((f) => f.category !== "gardenArea")!.elevationCm).toBe(64);
    const lower = moveResting(all, terrace.id, { heightCm: 30 });
    expect(height(lower, top.id)).toBe(30);
    expect(lower.find((f) => f.category !== "gardenArea")!.elevationCm).toBe(34);
    // and is back on the lawn when it is moved off it
    expect(height(moveResting(lower, top.id, { xCm: 1700 }), top.id)).toBe(0);
  });

  it("leaves thin areas overlapping as they always have", () => {
    const lawn = patio({ widthCm: 800, depthCm: 800, heightCm: 2 });
    expect(baseUnder(patio({ widthCm: 200, depthCm: 200 }), [lawn])).toBe(0);
  });

  it("grows in the soil of a raised bed, and beside a low one", () => {
    const bed = piece("garden-area-flower-bed", { heightCm: 45 });
    expect(groundUnder({ xCm: 1000, zCm: 1000 }, [bed])).toBeCloseTo(43.5, 1);
    expect(groundUnder({ xCm: 1000, zCm: 1000 }, [{ ...bed, heightCm: 6 }])).toBe(0);
  });
});
