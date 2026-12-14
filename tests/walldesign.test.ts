import { describe, expect, it } from "vitest";
import { stairLayout, MAX_RISE_CM } from "../src/lib/furniture/stairs";
import { mediaWallLayout } from "../src/lib/furniture/mediaWall";
import { PANELLING } from "../src/lib/materials/walls";

const stair = (params: object, w = 90, d = 300, h = 260) => ({ widthCm: w, depthCm: d, heightCm: h, params });

describe("staircase layout", () => {
  it("a straight stair climbs from the front to the back within regulation rise", () => {
    const s = stairLayout(stair({ stairShape: "straight" }));
    expect(s.riseCm).toBeLessThanOrEqual(MAX_RISE_CM);
    expect(s.treads.length).toBe(s.risers - 1);
    expect(s.treads[0].z1).toBeCloseTo(150);
    expect(s.treads.at(-1)!.z0).toBeCloseTo(-150);
    expect(s.treads.at(-1)!.top + s.riseCm).toBeCloseTo(260);
  });

  it("a stair turning left climbs the right side, lands in the back corner and heads left", () => {
    const s = stairLayout(stair({ stairShape: "turnLeft", stairWidthCm: 90 }, 190, 230));
    const landing = s.treads.find((t) => t.landing)!;
    expect(landing.x1).toBeCloseTo(95);
    expect(landing.z0).toBeCloseTo(-115);
    expect(s.flights[1].dir).toEqual({ x: -1, z: 0 });
    expect(s.treads.at(-1)!.x0).toBeCloseTo(-95);
    expect(s.treads.at(-1)!.top + s.riseCm).toBeCloseTo(260);
    const right = stairLayout(stair({ stairShape: "turnRight", stairWidthCm: 90 }, 190, 230));
    expect(right.treads.find((t) => t.landing)!.x0).toBeCloseTo(-95);
    expect(right.flights[1].dir.x).toBe(1);
  });
});

describe("media wall", () => {
  it("cuts a TV recess wider than the TV with the fire below it", () => {
    const m = mediaWallLayout({ widthCm: 300, depthCm: 35, heightCm: 240, params: { recessInches: 65, fire: true } });
    expect(m.tv!.x1 - m.tv!.x0).toBeGreaterThan(144);
    expect(m.fire!.y1).toBeLessThanOrEqual(m.tv!.y0);
    expect(m.shelves).toHaveLength(0);
  });
  it("shelves sit either side, clear of the TV recess", () => {
    const m = mediaWallLayout({ widthCm: 320, depthCm: 35, heightCm: 240, params: { recessInches: 65, sideShelves: true } });
    expect(m.shelves).toHaveLength(2);
    expect(m.shelves[0].x1).toBeLessThan(m.tv!.x0);
    expect(m.shelves[1].x0).toBeGreaterThan(m.tv!.x1);
  });
});

it("offers the new panelling styles", () => {
  expect(PANELLING.map((p) => p.id)).toEqual(expect.arrayContaining(["boardBatten", "fluted", "grid", "arched"]));
});
