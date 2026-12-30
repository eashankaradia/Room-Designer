import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { STAIR_SHAPES, stairLayout, stairOpening, withGoing, withShape } from "../src/lib/furniture/stairs";
import { railLayout } from "../src/lib/furniture/stairRail";
import { areaOf, cutConvex, rectsOutline, subtract } from "../src/lib/geometry/cut";
import { analyseLayout, localRectToPlan } from "../src/lib/geometry/furniture";
import { outline, pointInPolygon } from "../src/lib/geometry/shape";
import { houseToRoom, roomToHouse } from "../src/lib/house";
import { walkFloor } from "../src/lib/walk";
import { connected, cutsIn, landingOver, landingRail, trianglesOf } from "../src/lib/stairwells";
import type { FurniturePlacement, HousePlacement, Room } from "../src/lib/types";

const room = (id: string, lengthCm: number, widthCm: number, house: Partial<HousePlacement>, ceilingHeightCm = 228): Room => ({
  ...createRoom("home", { name: id, lengthCm, widthCm, ceilingHeightCm, wallThicknessCm: 12, skirtingHeightCm: 10, floorMaterial: "oak-planks" as Room["floorMaterial"], wallColor: "#ffffff" }),
  id,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});
const stairs = (patch: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === "stairs-straight")!, { ...room("x", 400, 400, {}), furniture: [] }), id: "s", elevationCm: 0, rotationDeg: 0, ...patch });

/** A hall with stairs against its south wall climbing east, and a passage across their top, as in a real home: nothing over the hall. */
const passageHome = () => {
  const hall = room("Hall", 400, 200, { xCm: 100, zCm: -212 });
  hall.furniture = [stairs({ xCm: 261.5, zCm: 155, rotationDeg: 90, widthCm: 90, depthCm: 270 })];
  return [hall, room("Passage", 74, 310, { xCm: 512, zCm: -212, level: 1 })];
};
/** The same hall with a landing all over it. */
const landingHome = (patch: Partial<FurniturePlacement> = {}, up: Partial<HousePlacement> = {}) => {
  const hall = room("Hall", 400, 300, {});
  hall.furniture = [stairs({ xCm: 180, zCm: 100, rotationDeg: 90, ...patch })];
  return [hall, room("Landing", 400, 300, { level: 1, ...up })];
};
const get = (rooms: Room[], id: string) => connected(rooms).find((r) => r.id === id)!;

describe("cutting floors", () => {
  const square = [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 100 }, { x: 0, z: 100 }];
  it("leaves exactly what the opening doesn't take, wherever it is", () => {
    for (const [x0, x1, z0, z1, taken] of [[20, 60, 20, 60, 1600], [0, 40, 0, 100, 4000], [-20, 20, 50, 120, 1000], [200, 220, 0, 10, 0]]) {
      const cutter = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
      expect(areaOf(subtract(trianglesOf(square), [cutter]))).toBeCloseTo(10000 - taken, 1);
      expect(areaOf([cutConvex(square, cutter).inside ?? []])).toBeCloseTo(taken, 1);
    }
  });
  it("goes round joined rectangles once, corners only", () => {
    const L = rectsOutline([{ x0: 0, x1: 10, z0: 0, z1: 30 }, { x0: 10, x1: 40, z0: 0, z1: 10 }]);
    expect(L).toHaveLength(6);
    expect(areaOf([L])).toBeCloseTo(600);
  });
});

describe("staircase shapes", () => {
  for (const { value } of STAIR_SHAPES) {
    const p = { ...stairs(), ...withShape(stairs({ heightCm: 248 }), value) } as FurniturePlacement;
    const L = stairLayout(p);
    it(`${value}: climbs evenly to one step below the floor above`, () => {
      const tops = L.treads.map((t) => t.top);
      tops.forEach((t, i) => expect(t).toBeCloseTo((i + 1) * L.riseCm));
      expect(tops).toHaveLength(L.risers - 1);
      expect(L.riseCm * L.risers).toBeCloseTo(p.heightCm);
      expect(L.riseCm).toBeLessThanOrEqual(22);
      expect(L.goingCm).toBeGreaterThanOrEqual(22);
    });
    it(`${value}: each step meets the next, and the last one meets the floor above`, () => {
      const touch = (a: (typeof L.treads)[number], b: (typeof L.treads)[number]) => a.x0 <= b.x1 + 0.01 && b.x0 <= a.x1 + 0.01 && a.z0 <= b.z1 + 0.01 && b.z0 <= a.z1 + 0.01;
      L.treads.slice(1).forEach((t, i) => expect(touch(L.treads[i], t)).toBe(true));
      const t = L.treads[L.treads.length - 1];
      const { a, b, dir } = L.arrival;
      const edge = dir.x < 0 ? t.x0 : dir.x > 0 ? t.x1 : dir.z < 0 ? t.z0 : t.z1;
      expect(dir.x ? a.x : a.z).toBeCloseTo(edge);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(L.stairWidth);
    });
    it(`${value}: stays in its footprint, rails and all`, () => {
      const [w, d] = [p.widthCm / 2 + 0.06, p.depthCm / 2 + 0.06];
      for (const t of L.treads) expect(t.x0 >= -w && t.x1 <= w && t.z0 >= -d && t.z1 <= d).toBe(true);
      const rail = railLayout({ ...p, params: { ...p.params, banister: "both" } });
      for (const r of rail.banisters) for (const s of [r.s0, r.s1]) {
        expect(Math.abs(r.at.x + r.dir.x * s)).toBeLessThanOrEqual(w);
        expect(Math.abs(r.at.z + r.dir.z * s)).toBeLessThanOrEqual(d);
      }
    });
    it(`${value}: the opening is over every step without 2 m of headroom, and ends where you step off`, () => {
      const rects = stairOpening(p, 228);
      for (const t of L.treads) {
        const m = { x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2 };
        const under = rects.some((r) => m.x > r.x0 && m.x < r.x1 && m.z > r.z0 && m.z < r.z1);
        if (t.top > 28) expect(under).toBe(true);
      }
      const { a, dir } = L.arrival;
      for (const r of rects) {
        const beyond = Math.max((r.x0 - a.x) * dir.x, (r.x1 - a.x) * dir.x) * Math.abs(dir.x) + Math.max((r.z0 - a.z) * dir.z, (r.z1 - a.z) * dir.z) * Math.abs(dir.z);
        // a half turn has its first flight beside the way off
        if (!value.startsWith("half")) expect(beyond).toBeLessThanOrEqual(0.001);
      }
    });
  }
  it("a deeper tread or more steps keep the bottom step where it is", () => {
    for (const { value } of STAIR_SHAPES) {
      const base = { ...stairs({ rotationDeg: 90 }), ...withShape(stairs({ rotationDeg: 90, heightCm: 248 }), value) } as FurniturePlacement;
      const first = (p: FurniturePlacement) => {
        const t = stairLayout(p).treads[0];
        return localRectToPlan(p, { x0: t.x0, x1: t.x1, z0: t.z1, z1: t.z1 });
      };
      const after = { ...base, ...withGoing(base, 27) };
      expect(stairLayout(after).goingCm).toBeCloseTo(27, 0);
      first(after).forEach((q, i) => {
        expect(q.x).toBeCloseTo(first(base)[i].x, 0);
        expect(q.z).toBeCloseTo(first(base)[i].z, 0);
      });
    }
    expect(stairLayout({ ...stairs(), heightCm: 248, params: { stairSteps: 14 } }).riseCm).toBeCloseTo(248 / 14);
  });
});

describe("stairs between floors", () => {
  it("a house point goes into a room's plan and back", () => {
    for (const rotationDeg of [0, 90, 180, 270] as const) {
      const r = room("r", 300, 200, { xCm: 40, zCm: -30, rotationDeg });
      const h = roomToHouse(r, 70, 20);
      expect(houseToRoom(r, h.x, h.z)).toEqual({ x: 70, z: 20 });
    }
  });

  it("rises floor to floor, not to the ceiling, and follows the ceiling height", () => {
    const home = landingHome();
    expect(get(home, "Hall").furniture[0].heightCm).toBe(248);
    const taller = home.map((r) => (r.id === "Hall" ? { ...r, ceilingHeightCm: 260 } : r));
    expect(get(taller, "Hall").furniture[0].heightCm).toBe(280);
    expect(get(taller, "Hall").wells!.down[0].riseCm).toBe(280);
    // nothing is saved
    expect(home[0].wells).toBeUndefined();
    expect(home[0].furniture[0].heightCm).toBe(260);
  });

  it("goes to the ceiling when there is no floor above", () => {
    const [hall] = landingHome();
    const only = get([hall], "Hall");
    expect(only.furniture[0].heightCm).toBe(228);
    expect(only.wells).toBeUndefined();
  });

  it("cuts the same opening through the floor above, however either room is turned", () => {
    for (const rotationDeg of [0, 90, 180, 270] as const) {
      const landing = rotationDeg % 180 ? { lengthCm: 300, widthCm: 400 } : {};
      const home = landingHome().map((r) => (r.id === "Landing" ? { ...r, ...landing, house: { ...r.house, rotationDeg } } : r));
      const up = get(home, "Landing");
      const [w] = up.wells!.up;
      const down = get(home, "Hall").wells!.down[0];
      expect(w.arrivesIn).toBe("Landing");
      const cut = areaOf(cutsIn(up, w.parts));
      expect(cut).toBeCloseTo(areaOf([down.outline]), 0);
      expect(areaOf(subtract(trianglesOf(outline(up)), cutsIn(up, w.parts)))).toBeCloseTo(120000 - cut, 0);
      // the same place in the house, to the millimetre
      w.outline.forEach((p, i) => {
        const a = roomToHouse(up, p.x, p.z);
        const b = roomToHouse(home[0], down.outline[i].x, down.outline[i].z);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1);
      });
    }
  });

  it("the opening follows the stairs when they move, turn or change size", () => {
    const at = (patch: Partial<FurniturePlacement>) => get(landingHome(patch), "Landing").wells!.up[0].outline;
    const xs = (o: { x: number }[]) => [Math.min(...o.map((p) => p.x)), Math.max(...o.map((p) => p.x))];
    const [a, b] = [at({}), at({ xCm: 200 })];
    a.forEach((p, i) => expect(b[i].x - p.x).toBeCloseTo(20));
    expect(areaOf([at({ widthCm: 110 })])).toBeGreaterThan(areaOf([a]));
    const turned = xs(at({ rotationDeg: 0, zCm: 170 }));
    expect(turned[1] - turned[0]).toBeCloseTo(92);
  });

  it("a rail goes round every open side but the way off", () => {
    const up = get(landingHome(), "Landing");
    const [w] = up.wells!.up;
    const rail = landingRail(up, w);
    expect(rail.banisters).toHaveLength(3);
    for (const p of rail.posts) {
      expect(w.parts.some((q) => pointInPolygon(q, p))).toBe(false);
      expect(p.y1).toBe(90);
    }
    // against a wall it needs none on that side
    const atWall = get(landingHome({ zCm: 46 }), "Landing");
    expect(landingRail(atWall, atWall.wells!.up[0]).banisters).toHaveLength(2);
    expect(landingRail(up, { ...w, stair: { ...w.stair, params: { noLandingRail: true } } }).banisters).toHaveLength(0);
  });

  it("arrives through the wall of the room at the top when nothing is over the stairs", () => {
    const home = passageHome();
    const passage = get(home, "Passage");
    const [w] = passage.wells!.up;
    expect(w).toMatchObject({ arrivesIn: "Passage", uncovered: true });
    expect(w.gapCm).toBeCloseTo(15.5);
    expect(passage.wells!.gaps).toHaveLength(1);
    const [g] = passage.wells!.gaps;
    expect(g.wall).toBe("west");
    expect(g.x1 - g.x0).toBeCloseTo(90);
    expect(cutsIn(passage, w.parts)).toHaveLength(0);
    expect(landingRail(passage, w).banisters).toHaveLength(0);
    expect(analyseLayout(get(home, "Hall")).filter((i) => i.kind === "stairs")).toHaveLength(0);
  });

  it("says when there is nowhere to arrive, and offers a landing that fits", () => {
    const [hall] = passageHome();
    const far = room("Bedroom", 300, 300, { xCm: 0, zCm: 0, level: 1 });
    const says = (rooms: Room[]) => analyseLayout(get(rooms, "Hall")).filter((i) => i.kind === "stairs").map((i) => i.message);
    expect(says([hall, far])[0]).toMatch(/no room upstairs/);
    const landing = landingOver([hall, far], "Hall")!;
    expect(landing.house).toMatchObject({ level: 1, xCm: 100, zCm: -212 });
    // stairs that end hard against the landing's wall still have nowhere to step off
    expect(says([hall, far, landing])[0]).toMatch(/no floor to step onto/);
    const back = { ...hall, furniture: [{ ...hall.furniture[0], xCm: 180 }] };
    expect(says([back, far, landing])).toHaveLength(0);
    expect(landingOver([hall, { ...far, house: { ...far.house, zCm: -100 } }], "Hall")).toBeNull();
  });

  it("nobody can walk into the opening, and furniture over it is pointed out", () => {
    const home = landingHome();
    const up = get(home, "Landing");
    const floor = walkFloor(up);
    for (const p of up.wells!.up[0].parts) expect(floor.free({ x: (p[0].x + p[2].x) / 2, z: (p[0].z + p[2].z) / 2 })).toBe(false);
    const { x, z } = up.wells!.up[0].outline[0];
    const chair = { ...placementFromPreset(PRESETS.find((p) => p.category === "armchair")!, up), xCm: x + 20, zCm: z + 20 };
    expect(analyseLayout({ ...up, furniture: [chair] }).some((i) => i.kind === "stairs")).toBe(true);
  });

  it("points out a wall upstairs that crosses the opening", () => {
    const home = landingHome({}, {});
    const half = [home[0], { ...home[1], widthCm: 105 }];
    expect(get(half, "Hall").wells!.down[0].crossedBy).toBe("Landing");
    expect(get(home, "Hall").wells!.down[0].crossedBy).toBeUndefined();
  });

  it("rooms the stairs don't touch, and unchanged ones, stay the same objects", () => {
    const home = [...landingHome(), room("Shed", 200, 200, { xCm: 900 })];
    const a = connected(home);
    expect(a[2]).toBe(home[2]);
    const b = connected([home[0], home[1], { ...home[2], name: "Store" }]);
    expect(b[0]).toBe(a[0]);
    expect(b[1]).toBe(a[1]);
    expect(connected(a)).toBe(a);
  });
});
