import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { boundaryIn, boundaryOf } from "../src/lib/garden/boundaries";
import { createGarden, DEFAULT_GARDEN } from "../src/lib/garden/garden";
import { areaRoundHouse, coversGrass, groundUnder, houseOutlines, liftOver, onArea } from "../src/lib/garden/ground";
import { roomToHouse } from "../src/lib/house";
import { areaOfCm2, placedOutline, polygonAreaCm2 } from "../src/lib/geometry/areaShape";
import { footprintParts } from "../src/lib/geometry/furniture";
import { wallsOf } from "../src/lib/geometry/shape";
import { moveCornerTo, pushWall, redrawRoom, removeCorner, resizeGarden, splitWall } from "../src/lib/geometry/shapeEdit";
import { inTheWay } from "../src/lib/people/floor";
import type { FurniturePlacement, HousePlacement, Room } from "../src/lib/types";

const kitchen: Room = { ...createRoom("home", { ...DEFAULT_ROOM_INPUT, name: "Kitchen", lengthCm: 500, widthCm: 320 }), house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 } };
const garden = (rotationDeg: HousePlacement["rotationDeg"] = 0): Room => {
  const g = createGarden("home", DEFAULT_GARDEN, [kitchen]);
  return { ...g, house: { ...g.house, rotationDeg } };
};
/** Where the garden's corners are on the house plan. */
const corners = (r: Room) => wallsOf(r).map((w) => roomToHouse(r, w.a.x, w.a.z));
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z) < 0.2;

describe("changing a garden's outline", () => {
  it("leaves every other corner where it was against the house, whichever way the garden is turned", () => {
    for (const deg of [0, 90, 180, 270] as const) {
      const g = garden(deg);
      const before = corners(g);
      for (const [i, dx, dz] of [[0, -150, -80], [1, 200, -60], [2, 120, 90], [3, -70, 140]]) {
        const p = wallsOf(g)[i].a;
        const after = corners(moveCornerTo(g, i, { xCm: p.x + dx, zCm: p.z + dz }));
        after.forEach((q, k) => k !== i && expect(near(q, before[k]), `${deg} ${i} ${k}`).toBe(true));
        expect(near(after[i], before[i])).toBe(false);
      }
    }
  });

  it("carries what's in the garden along, so it stays put too", () => {
    const g = { ...garden(90), furniture: [{ id: "t", category: "garden", xCm: 100, zCm: 200, widthCm: 50, depthCm: 50, heightCm: 50, elevationCm: 0, rotationDeg: 0, params: {} } as unknown as FurniturePlacement] };
    const out = pushWall(g, "west", -100);
    const at = (r: Room) => roomToHouse(r, r.furniture[0].xCm, r.furniture[0].zCm);
    expect(near(at(out), at(g))).toBe(true);
  });

  it("grows a plain garden away from the house, not into it", () => {
    for (const side of ["north", "south", "east", "west"] as const) {
      const base = garden();
      const g: Room = { ...base, boundary: boundaryIn("closeboard"), boundaries: { [side]: { ...boundaryIn("closeboard"), style: "house" } } };
      const wall = (r: Room) => { const w = wallsOf(r).find((x) => x.id === side)!; return roomToHouse(r, (w.a.x + w.b.x) / 2, (w.a.z + w.b.z) / 2); };
      const out = resizeGarden(g, side === "north" || side === "south" ? { widthCm: g.widthCm + 300 } : { lengthCm: g.lengthCm + 300 });
      expect(near(wall(out), wall(g)), side).toBe(true);
      expect(out.shape).toBeUndefined();
    }
  });

  it("keeps the fence on both halves of a side, and on the sides of a garden drawn again, in every design", () => {
    const hedge = { ...boundaryIn("hedge"), heightCm: 150 };
    const base = garden();
    const g: Room = { ...base, boundaries: { ...base.boundaries, east: hedge }, designs: base.designs.map((d) => ({ ...d, boundaries: { ...d.boundaries, east: hedge } })) };
    const { room, newId } = splitWall(g, "east", 200);
    expect([boundaryOf(room, "east"), boundaryOf(room, newId)]).toEqual([hedge, hedge]);
    expect(room.designs[0].boundaries?.[newId]).toEqual(hedge);
    const again = redrawRoom(g, [{ xCm: 0, zCm: 0 }, { xCm: 600, zCm: 0 }, { xCm: 600, zCm: 500 }, { xCm: 300, zCm: 700 }, { xCm: 0, zCm: 500 }]);
    const east = wallsOf(again).find((w) => w.normal.x < -0.99)!;
    expect(boundaryOf(again, east.id)).toEqual(hedge);
    expect(again.designs[0].boundaries?.[east.id]).toEqual(hedge);
    expect(removeCorner(room, 2).shape?.points ?? [1, 2, 3, 4]).toHaveLength(4);
  });

  it("leaves indoor rooms' place on the house plan to the house plan", () => {
    expect(moveCornerTo(kitchen, 0, { xCm: -50, zCm: 0 }).house).toEqual(kitchen.house);
  });
});

describe("areas of their own shape in a garden", () => {
  const area = (id: string, points: number[][], extra: Partial<FurniturePlacement> = {}) => {
    const p = { id, name: id, category: "gardenArea", modelKind: "procedural", xCm: 0, zCm: 0, widthCm: 1, depthCm: 1, heightCm: 15, elevationCm: 0, rotationDeg: 0, color: "#fff", accentColor: "#fff", params: { area: "plain" }, ...extra } as FurniturePlacement;
    return { ...p, ...placedOutline(p, { points: points.map(([xCm, zCm]) => ({ xCm, zCm })) }) };
  };
  const L = area("l", [[100, 100], [500, 100], [500, 200], [250, 200], [250, 400], [100, 400]]);

  it("holds things up only where it is", () => {
    expect(groundUnder({ xCm: 150, zCm: 350 }, [L])).toBe(15);
    expect(groundUnder({ xCm: 400, zCm: 350 }, [L])).toBe(0);
    expect(onArea(L, 400, 150)).toBe(true);
    expect([coversGrass(L, 252, 300), coversGrass(L, 262, 300)]).toEqual([true, false]);
  });

  it("covers its own floor, for people walking round a pond", () => {
    const pond = area("p", [[100, 100], [500, 100], [500, 200], [250, 200], [250, 400], [100, 400]], { params: { area: "pond" } });
    expect(inTheWay(pond)).toBe(true);
    expect(footprintParts(pond).reduce((n, q) => n + polygonAreaCm2(q), 0)).toBeCloseTo(areaOfCm2(pond), 0);
  });

  it("goes round the house", () => {
    const g = garden();
    const house = houseOutlines(g, [g, kitchen])[0];
    const [x0, x1] = [Math.min(...house.map((q) => q.x)), Math.max(...house.map((q) => q.x))];
    const z1 = Math.max(...house.map((q) => q.z));
    const p = area("a", [[x0 - 100, z1 - 100], [x1 + 100, z1 - 100], [x1 + 100, z1 + 200], [x0 - 100, z1 + 200]]);
    const left = areaRoundHouse(p, g, [g, kitchen])!;
    expect(left.reduce((n, q) => n + polygonAreaCm2(q), 0)).toBeCloseTo((x1 - x0 + 200) * 300 - (x1 - x0) * 100, -1);
  });

  it("lifts an area a hair over the ones it lies on at the same height", () => {
    const over = area("o", [[200, 100], [600, 100], [600, 300], [200, 300]]);
    expect(liftOver(L, [L, over])).toBe(0);
    expect(liftOver(over, [L, over])).toBeGreaterThan(0);
    expect(liftOver({ ...over, heightCm: 40 }, [L, over])).toBe(0);
  });
});
