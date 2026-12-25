import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { alignFloors, ALIGN_CM, snapOnPlan, wallLines } from "../src/lib/alignFloors";
import { houseFromOutside } from "../src/lib/garden/outside";
import { storeyHeights } from "../src/lib/house";
import type { HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, house: Partial<HousePlacement> = {}, size: Partial<Room> = {}): Room => ({
  ...createRoom("home", { name, lengthCm: 400, widthCm: 300, ceilingHeightCm: 240, wallThicknessCm: 10 } as never),
  id: name,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
  ...size,
});

/** The outside of a room as drawn: [west, north, east, south]. */
function outside(rooms: Room[], id: string) {
  const a = alignFloors(rooms).get(id)!;
  const r = rooms.find((x) => x.id === id)!;
  const lines = wallLines({ ...r, house: a.house }).map((l) => ({ ...l, at: l.face + l.out * (a.walls[l.walls[0]] ?? l.thick) }));
  const far = (axis: "x" | "z", out: 1 | -1) => {
    const at = lines.filter((l) => l.axis === axis && l.out === out).map((l) => l.at * out);
    return Math.round(Math.max(...at) * out * 10) / 10;
  };
  return [far("x", -1), far("z", -1), far("x", 1), far("z", 1)];
}

describe("lining up the floors", () => {
  it("slides a floor that is a little out of place, leaving its walls alone", () => {
    const rooms = [mk("Kitchen"), mk("Bedroom", { level: 1, xCm: 18, zCm: -25 })];
    const a = alignFloors(rooms).get("Bedroom")!;
    expect(a.house).toMatchObject({ xCm: 0, zCm: 0 });
    expect(a.walls).toEqual({});
  });

  it("makes up a smaller room above with thicker walls", () => {
    const rooms = [mk("Kitchen"), mk("Bedroom", { level: 1, xCm: 15, zCm: 0 }, { lengthCm: 375 })];
    const a = alignFloors(rooms).get("Bedroom")!;
    expect(a.walls).toEqual({ west: 25, east: 20 });
    expect(outside(rooms, "Bedroom")).toEqual(outside(rooms, "Kitchen"));
  });

  it("thickens the floor below when the one above is bigger", () => {
    const rooms = [mk("Kitchen"), mk("Bedroom", { level: 1 }, { lengthCm: 430 })];
    expect(outside(rooms, "Kitchen")).toEqual(outside(rooms, "Bedroom"));
    expect(alignFloors(rooms).get("Kitchen")!.house.xCm).toBe(0);
  });

  it("keeps rooms on a floor together as it slides", () => {
    const rooms = [mk("Kitchen", {}, { lengthCm: 810 }), mk("Bed", { level: 1, xCm: 12 }), mk("Bath", { level: 1, xCm: 422 })];
    const a = alignFloors(rooms);
    expect(a.get("Bath")!.house.xCm - a.get("Bed")!.house.xCm).toBe(410);
    expect(a.get("Bed")!.house.xCm).toBe(0);
  });

  it("never grows a wall into the room next door", () => {
    // Bed's east wall is over nothing it can reach without going through Bath
    const rooms = [mk("Kitchen", {}, { lengthCm: 425 }), mk("Hall", { xCm: 435 }), mk("Bed", { level: 1 }), mk("Bath", { level: 1, xCm: 410 }, { lengthCm: 425 })];
    expect(alignFloors(rooms).get("Bed")!.walls.east).toBeUndefined();
  });

  it("leaves big steps, turned rooms' sizes and gardens as they are", () => {
    const rooms = [mk("Kitchen", {}, { lengthCm: 800 }), mk("Garden", { xCm: 830 }, { kind: "garden" }), mk("Loft", { level: 1, rotationDeg: 90 })];
    const a = alignFloors(rooms);
    expect(a.get("Garden")).toEqual({ house: rooms[1].house, walls: {}, riseCm: 0 });
    for (const t of Object.values(a.get("Loft")!.walls)) expect(t).toBeLessThanOrEqual(10 + ALIGN_CM);
    expect(outside(rooms, "Kitchen")).toEqual([-10, -10, 810, outside(rooms, "Loft")[3] > 400 ? 310 : outside(rooms, "Loft")[3]]);
  });

  it("lines a third floor up over the second, and a basement under the ground floor", () => {
    const rooms = [mk("Kitchen"), mk("Bed", { level: 1, xCm: 20 }), mk("Loft", { level: 2, xCm: 35 }, { lengthCm: 390 }), mk("Cellar", { level: -1, zCm: 30 })];
    for (const id of ["Bed", "Loft", "Cellar"]) expect(outside(rooms, id), id).toEqual(outside(rooms, "Kitchen"));
  });

  // the shapes of a real home: a dressing room 50 cm narrower than the kitchen it stands on, and 31 cm too far south
  it("sets a dressing room squarely on a many-cornered kitchen", () => {
    const shape = (pts: number[][]) => ({ points: pts.map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: pts.map((_, i) => `w${i}`) });
    const kitchen = mk("Kitchen", { xCm: 512, zCm: -424, rotationDeg: 90 }, {
      lengthCm: 744.3, widthCm: 468, wallThicknessCm: 12,
      shape: shape([[467, 0], [467, 138], [744.3, 138], [744.3, 468], [202.3, 468], [110, 371], [0, 371], [0, 138], [120, 138], [120, 0]]),
    });
    const living = mk("Living", {}, { lengthCm: 500, widthCm: 320, wallThicknessCm: 12 });
    const dressing = mk("Dressing", { xCm: 539, zCm: -24, rotationDeg: 90, level: 1 }, {
      lengthCm: 375, widthCm: 280, wallThicknessCm: 12,
      shape: shape([[0, 0], [375, 0], [375, 280], [165, 280], [165, 244], [65, 244], [65, 154], [0, 154]]),
    });
    const a = alignFloors([living, kitchen, dressing]);
    expect(a.get("Dressing")!.house.zCm).toBeCloseTo(-54.7);
    expect(a.get("Dressing")!.house.xCm).toBe(539);
    expect(a.get("Dressing")!.walls).toEqual({ w0: 35, w2: 39 });
    expect(a.get("Kitchen")!.walls).toEqual({});
  });
});

describe("the height of the floors", () => {
  it("stands each floor on the walls below", () => {
    const rooms = [mk("Kitchen"), mk("Hall", { xCm: 410 }, { ceilingHeightCm: 225 }), mk("Bed", { level: 1 }), mk("Bath", { level: 1, xCm: 410 })];
    expect(storeyHeights(rooms).get(1)).toBe(260);
    const a = alignFloors(rooms);
    expect(a.get("Kitchen")!.riseCm).toBe(0);
    expect(a.get("Hall")!.riseCm).toBe(15);
    expect(a.get("Bed")!.riseCm).toBe(0);
  });
});

describe("dragging a room on the house plan", () => {
  const kitchen = mk("Kitchen");
  it("snaps its walls over the floor below", () => {
    const bed = mk("Bed", { level: 1 }, { lengthCm: 200 });
    expect(snapOnPlan(bed, 188, 9, [kitchen], 20)).toEqual({ xCm: 200, zCm: 0, guides: [{ x: 410 }, { z: -10 }] });
  });
  it("still snaps to a nearer room on its own floor", () => {
    const bath = mk("Bath", { level: 1, xCm: 195 }, { lengthCm: 200 });
    const bed = mk("Bed", { level: 1 }, { lengthCm: 175 });
    expect(snapOnPlan(bed, 12, 100, [kitchen, bath], 20).xCm).toBe(10);
  });
});

describe("the house seen from the garden", () => {
  it("is lined up the same way, each floor meeting the one below", () => {
    const rooms = [mk("Kitchen"), mk("Bedroom", { level: 1, xCm: 15, zCm: 0 }, { lengthCm: 375 })];
    const garden = mk("Garden", { xCm: 450 }, { kind: "garden" });
    const [kitchen, bedroom] = houseFromOutside([...rooms, garden], [garden], true);
    const box = (e: { x: number; z: number }[]) => [Math.min(...e.map((p) => p.x)), Math.max(...e.map((p) => p.x)), Math.min(...e.map((p) => p.z)), Math.max(...e.map((p) => p.z))];
    expect(box(bedroom.edge)).toEqual(box(kitchen.edge));
    expect(bedroom.walls.find((w) => w.wall.id === "east")!.thick).toBe(20);
    expect(bedroom.floor + bedroom.walls[0].y0).toBe(kitchen.floor + kitchen.top);
  });
});
