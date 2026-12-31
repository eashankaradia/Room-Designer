import { describe, expect, it } from "vitest";
import { createFeature, createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { areaOf } from "../src/lib/geometry/cut";
import { openingRect } from "../src/lib/geometry/room";
import { validateFeatures } from "../src/lib/geometry/validation";
import { decomposeWall } from "../src/lib/geometry/walls";
import { connected } from "../src/lib/stairwells";
import { apertures } from "../src/lib/realisticLight";
import { balconyLayout, createRail, openCorner, railPieces, railingLayout, standing } from "../src/lib/wallRail";
import type { BalconyFeature, HousePlacement, RailingFeature, Room } from "../src/lib/types";

const room = (id: string, lengthCm: number, widthCm: number, house: Partial<HousePlacement>): Room => ({
  ...createRoom("home", { name: id, lengthCm, widthCm, ceilingHeightCm: 228, wallThicknessCm: 12, skirtingHeightCm: 10, floorMaterial: "oak-planks" as Room["floorMaterial"], wallColor: "#ffffff" }),
  id,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});

/** A hall whose stairs climb east beside an L-shaped landing: over the stairs there is no room, and two of the landing's walls are round that space. */
const home = () => {
  const hall = room("Hall", 400, 200, { xCm: 100, zCm: -212 });
  hall.furniture = [{ ...placementFromPreset(PRESETS.find((p) => p.id === "stairs-straight")!, hall), id: "s", elevationCm: 0, xCm: 261.5, zCm: 155, rotationDeg: 90, widthCm: 90, depthCm: 270 }];
  const landing: Room = {
    ...room("Landing", 195, 322, { xCm: 392, zCm: -224, level: 1 }),
    shape: { points: [[195, 322], [120, 322], [120, 82], [0, 82], [0, 0], [195, 0]].map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: ["south", "side", "over", "west", "north", "east"] },
  };
  return [hall, landing];
};
const withRail = (wall: string, rooms = home()) => {
  const f = createRail("railing", wall, rooms[1], rooms) as RailingFeature;
  const all = [rooms[0], { ...rooms[1], features: [...rooms[1].features, f] }];
  const joined = connected(all);
  return { f, hall: joined[0], landing: joined[1] };
};

describe("a handrail instead of a wall", () => {
  it("opens the wall from floor to ceiling, however high the rail", () => {
    const { f } = withRail("over");
    expect([f.offsetCm, f.widthCm]).toEqual([0, 120]);
    expect(decomposeWall(0, 120, 228, [openingRect(f)!])).toEqual([]);
    expect(f.outside).toBeUndefined();
  });
  it("looks down on the stairs, and both rooms know it", () => {
    const { f, hall, landing } = withRail("over");
    expect(landing.wells!.over).toMatchObject([{ stairId: "s", featureId: f.id, wall: "over", x0: 0, x1: 120 }]);
    const [down] = hall.wells!.down;
    expect(down.hall!.floorOf).toBe("Landing");
    // the back of the wall is 15 cm short of the opening: that strip has a floor
    expect(areaOf(down.hall!.ledge)).toBeGreaterThan(15 * 246);
    // seen from upstairs it is the same space
    expect(areaOf(landing.wells!.up[0].hall!.ledge)).toBeCloseTo(areaOf(down.hall!.ledge), 0);
    // no wall between the railing and the stairs: the back of the landing's wall is at z = 94 in the hall's plan
    for (const [a, b] of down.hall!.walls) if (Math.abs(a.z - b.z) < 0.1 && Math.abs(a.z - 94) < 1) expect(Math.max(a.x, b.x)).toBeLessThan(292.5);
  });
  it("leaves the way clear where the stairs arrive through it", () => {
    const { f, landing } = withRail("side");
    const [gap] = landing.wells!.gaps.filter((g) => g.wall === "side");
    const pieces = railPieces(landing, f);
    expect(pieces.length).toBe(2);
    for (const p of pieces) expect(p.x1 <= gap.x0 + 0.01 || p.x0 >= gap.x1 - 0.01).toBe(true);
  });
  it("a wall longer than the stairs only opens beside them", () => {
    const { f, landing } = withRail("side");
    expect(f.widthCm).toBeLessThan(240);
    expect(landing.wells!.over[0]).toMatchObject({ x0: f.offsetCm, x1: expect.closeTo(f.offsetCm + f.widthCm, 0) });
  });
  it("without one, nothing about the stairs changes", () => {
    const [hall, landing] = connected(home());
    expect(landing.wells!.over).toEqual([]);
    expect(hall.wells!.down[0].hall).toBeUndefined();
  });
  it("leaves standing only the part of a wall it does not replace", () => {
    expect(standing(withRail("over").landing, "over")).toEqual([]);
    const { f, landing } = withRail("side");
    expect(standing(landing, "side")).toEqual([[f.offsetCm + f.widthCm, 240]].map(([x, y]) => (f.offsetCm > 1 ? [0, f.offsetCm] : [x, y])));
    expect(standing(landing, "west")).toEqual([[0, 82]]);
  });
  it("keeps clear of a door already in the wall", () => {
    const rooms = home();
    rooms[1].features = [{ ...createFeature("door", "side", rooms[1]), offsetCm: 7, widthCm: 76 }];
    const { f, landing } = withRail("side", rooms);
    expect(f.offsetCm).toBeGreaterThan(83);
    expect(validateFeatures(landing)).toEqual([]);
  });
  it("carries on round a corner when the next wall has gone too", () => {
    const r = room("Loft", 300, 200, { level: 1 });
    const rail = (wall: string) => ({ ...createFeature("railing", wall, r), id: wall }) as RailingFeature;
    const both = { ...r, features: [rail("north"), rail("east")] };
    expect(openCorner(both, "north", "east")).toBe(true);
    expect(openCorner(both, "east", "south")).toBe(false);
    const n = railingLayout(both, both.features[0], 12);
    const e = railingLayout(both, both.features[1], 12);
    // the two rails meet in the middle of the corner, on one post
    expect(n.banisters[0].s1).toBeCloseTo(306);
    expect(e.banisters[0].s0).toBeCloseTo(-6);
    expect(n.posts.length + e.posts.length).toBe(3);
  });
  it("lets daylight in only when it is open to the outdoors", () => {
    const r = room("Loft", 300, 200, { level: 1 });
    const f = createRail("railing", "north", r, [r]) as RailingFeature;
    expect(f).toMatchObject({ outside: true, heightCm: 110 });
    expect(apertures({ ...r, features: [f] })[0].rect).toEqual({ x0: 0, x1: 300, y0: 0, y1: 228 });
    expect(apertures({ ...r, features: [{ ...f, outside: undefined }] })).toEqual([]);
  });
});

describe("balconies", () => {
  const r = room("Bedroom", 400, 300, { level: 1 });
  const door = { ...createFeature("door", "north", r), offsetCm: 20, widthCm: 150 };
  it("goes outside the widest doors, and cuts nothing", () => {
    const f = createRail("balcony", "north", { ...r, features: [door] }, [r]) as BalconyFeature;
    expect(f.offsetCm).toBe(0);
    expect(openingRect(f)).toBeNull();
    expect(validateFeatures({ ...r, features: [door, f] })).toEqual([]);
  });
  it("has a rail on its three open sides, inside its edge; a shallow one only across", () => {
    const f = createFeature("balcony", "north", r) as BalconyFeature;
    const L = balconyLayout(f, 12);
    expect(L.banisters).toHaveLength(3);
    for (const p of L.posts) {
      expect(p.x).toBeGreaterThanOrEqual(f.offsetCm);
      expect(p.x).toBeLessThanOrEqual(f.offsetCm + f.widthCm);
      expect(p.z).toBeGreaterThanOrEqual(-12 - f.depthCm);
      expect(p.z).toBeLessThan(-12);
    }
    expect(balconyLayout({ ...f, depthCm: 10 }, 12).banisters).toHaveLength(1);
  });
});
