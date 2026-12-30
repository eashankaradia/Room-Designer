import { beforeEach, describe, expect, it } from "vitest";
import { linksBetween } from "../src/lib/connections";
import { wallBearing } from "../src/lib/daylight";
import { createFeature, createRoom } from "../src/lib/defaults";
import { addCorner, pullCorner, pullSide, setSide, slideRoom } from "../src/lib/drawShapes";
import type { Corner } from "../src/lib/drawRoom";
import { templateShape, wallsOf } from "../src/lib/geometry/shape";
import { withShape } from "../src/lib/geometry/shapeEdit";
import { roomToHouse } from "../src/lib/house";
import { keepWalls, leftOutside, outlineInHouse, reshapeRoom, wellInside } from "../src/lib/reshapeRoom";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { FurniturePlacement, HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, house: Partial<HousePlacement> = {}): Room => ({
  ...createRoom("home", { name, lengthCm: 400, widthCm: 300, ceilingHeightCm: 250, wallThicknessCm: 12, skirtingHeightCm: 12, floorMaterial: "natural-oak", wallColor: "#fff" }),
  id: name,
  house: { xCm: 100, zCm: 50, rotationDeg: 0, level: 0, ...house },
});
const TURNS = [0, 90, 180, 270] as const;
/** A room with a window in its north wall, a piece, a finish and a compass. */
const lived = (rotationDeg: HousePlacement["rotationDeg"]): Room => {
  const r = mk("Lounge", { rotationDeg });
  const f = { id: "sofa", xCm: 90, zCm: 200 } as FurniturePlacement;
  return {
    ...r,
    features: [{ ...createFeature("window", "north", r), offsetCm: 250, widthCm: 100 }],
    furniture: [f],
    wallFinishes: { east: { ...r.wallFinish } },
    wallNames: { south: "Garden wall" },
    compass: { wall: "north", bearingDeg: 30 },
  };
};
const windowAt = (r: Room) => {
  const f = r.features[0];
  const w = wallsOf(r).find((x) => x.id === f.wall)!;
  const m = f.offsetCm + f.widthCm / 2;
  return roomToHouse(r, w.a.x + w.dir.x * m, w.a.z + w.dir.z * m);
};
const sofaAt = (r: Room) => roomToHouse(r, r.furniture[0].xCm, r.furniture[0].zCm);
const side = (c: Corner[], wall: string) => c.findIndex((p) => p.wall === wall);
/** Pull a wall out of the room by this much. */
const out = (c: Corner[], i: number, cm: number) => {
  const [a, b] = [c[i], c[(i + 1) % c.length]];
  const len = Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm);
  return pullSide(c, i, { x: ((b.zCm - a.zCm) / len) * cm, z: (-(b.xCm - a.xCm) / len) * cm }, [], 14).corners;
};

describe("changing a room on the house plan", () => {
  it.each(TURNS)("keeps everything where it is in the house when walls are pulled (turned %i)", (turn) => {
    const room = lived(turn);
    expect(reshapeRoom(room, outlineInHouse(room))).toBe(room);
    // west moves the room's own corner, so what's in it has to be carried
    const next = reshapeRoom(room, out(outlineInHouse(room), side(outlineInHouse(room), "west"), 60));
    expect([next.lengthCm, next.widthCm, next.shape]).toEqual([460, 300, undefined]);
    expect(windowAt(next)).toEqual(windowAt(room));
    expect(sofaAt(next)).toEqual(sofaAt(room));
    expect(next.wallNames).toEqual({ south: "Garden wall" });
    expect(Object.keys(next.wallFinishes)).toEqual(["east"]);
    expect(next.compass).toEqual(room.compass);
    // the window goes with its own wall
    const north = reshapeRoom(room, out(outlineInHouse(room), side(outlineInHouse(room), "north"), 40));
    expect(north.features[0]).toMatchObject({ wall: "north", offsetCm: 250 });
    expect(sofaAt(north)).toEqual(sofaAt(room));
  });

  it.each(TURNS)("makes an L of it, with the window on its half of the wall (turned %i)", (turn) => {
    const room = lived(turn);
    const c = outlineInHouse(room);
    const i = side(c, "north");
    const split = addCorner(c, i);
    const next = reshapeRoom(room, out(split, i, 80));
    expect(next.shape?.points).toHaveLength(6);
    expect(new Set(next.shape!.wallIds).size).toBe(6);
    expect(windowAt(next)).toEqual(windowAt(room));
    expect(next.shape!.wallIds).toEqual(expect.arrayContaining(["north", "east", "south", "west"]));
    // the other half, with the window on it
    const other = reshapeRoom(room, out(split, i + 1, 80));
    const moved = windowAt(other);
    expect(Math.hypot(moved.x - windowAt(room).x, moved.z - windowAt(room).z)).toBeCloseTo(80);
  });

  it("gives both halves of a wall its finish, in every design", () => {
    const base = lived(0);
    const finish = { ...base.wallFinish };
    const room = { ...base, wallFinishes: { north: finish }, designs: base.designs.map((d) => ({ ...d, wallFinishes: { north: finish } })) };
    const c = outlineInHouse(room);
    const next = reshapeRoom(room, out(addCorner(c, side(c, "north")), side(c, "north"), 80));
    expect(room.designs.length).toBeGreaterThan(0);
    for (const set of [next.wallFinishes, ...next.designs.map((d) => d.wallFinishes)]) expect(Object.keys(set)).toHaveLength(2);
  });

  it("keeps true north when the wall it's set by slants", () => {
    const room = lived(0);
    const next = reshapeRoom(room, pullCorner(outlineInHouse(room), 0, { x: 0, z: -100 }, [], 14).corners);
    expect(wallBearing(next.compass, "east", next)).toBeCloseTo(wallBearing(room.compass, "east", room), 0);
  });

  it("types a length, and says when a window or a piece no longer fits", () => {
    const room = lived(0);
    const next = reshapeRoom(room, setSide(outlineInHouse(room), 1, 150, []));
    expect(next.widthCm).toBe(150);
    expect(leftOutside(room, next)).toBe(1);
    expect(leftOutside(room, room)).toBe(0);
  });

  it("leaves a corner part way along another wall alone", () => {
    const room = lived(0);
    const c = addCorner(outlineInHouse(room), 2);
    expect(out(c, 1, 50)).toHaveLength(5);
  });

  it("keeps walls that run along the same line when it's cut to fit", () => {
    const c = outlineInHouse(mk("A"));
    const L = withShape(mk("A"), templateShape("L", 400, 300)).shape!.points.map((p) => ({ xCm: p.xCm + 100, zCm: p.zCm + 50 }));
    expect(keepWalls(c, L).map((p) => p.wall)).toEqual(["north", "east", undefined, undefined, "south", "west"]);
  });

  it("tells a tap on a room from one at its walls", () => {
    for (const rotationDeg of TURNS) {
      const r = mk("A", { rotationDeg });
      expect(wellInside(r, { xCm: 200, zCm: 200 }, 30)).toBe(true);
      expect(wellInside(r, { xCm: 110, zCm: 200 }, 30)).toBe(false);
      expect(wellInside(r, { xCm: 90, zCm: 200 }, 30)).toBe(false);
    }
  });
});

describe("saving it", () => {
  const store = () => useProjectStore.getState();
  beforeEach(() => {
    const [a, b] = [mk("A", { xCm: 0, zCm: 0 }), mk("B", { xCm: 412, zCm: 0 })];
    a.features = [{ ...createFeature("door", "east", a), offsetCm: 20 }];
    useProjectStore.setState({ projects: [{ id: "home", name: "Home", createdAt: "", updatedAt: "" }], rooms: [a], activeProjectId: "home", activeRoomId: "A" });
    store().addDrawnRoom(b);
    useProjectStore.temporal.getState().clear();
  });
  const save = (id: string, fn: (c: Corner[]) => Corner[]) => {
    const r = store().rooms.find((x) => x.id === id)!;
    store().saveReshaped(reshapeRoom(r, fn(outlineInHouse(r))));
  };

  it("keeps doors joined while the walls still meet, in one undo step", () => {
    expect(linksBetween(store().rooms)).toHaveLength(1);
    save("B", (c) => out(c, 0, 50));
    expect(store().rooms[1]).toMatchObject({ widthCm: 350, house: { xCm: 412, zCm: -50 } });
    expect(linksBetween(store().rooms)).toHaveLength(1);
    useProjectStore.temporal.getState().undo();
    expect(store().rooms[1].widthCm).toBe(300);
    save("B", (c) => slideRoom(c, { x: 100, z: 0 }, [], 14).corners);
    expect(linksBetween(store().rooms)).toHaveLength(0);
  });
});
