import { beforeEach, describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { boxCorners, OUTDOORS, snapBox, stopsFor, type Corner } from "../src/lib/drawRoom";
import { pullSide, shapeInBox } from "../src/lib/drawShapes";
import { boundaryOf } from "../src/lib/garden/boundaries";
import { makeRoomIn, outsideFromCorners, reshapeOutside, wallFor, type OutsideKind } from "../src/lib/garden/drawOutside";
import { DEFAULT_FRONT_GARDEN } from "../src/lib/garden/garden";
import { streetOf } from "../src/lib/garden/street";
import { pointInRoom, wallsOf } from "../src/lib/geometry/shape";
import { houseWalls } from "../src/lib/sharedDoors";
import { houseRect, overlappingRooms, storeyOf } from "../src/lib/house";
import { outlineInHouse } from "../src/lib/reshapeRoom";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { Room } from "../src/lib/types";

const store = () => useProjectStore.getState();
let projectId = "";
/** A 700 x 500 house whose walls are 10 thick: outside faces at -10, 710 and -10, 510. */
beforeEach(() => {
  useProjectStore.setState({ projects: [], rooms: [], activeProjectId: null, activeRoomId: null } as never);
  projectId = store().ensureProject();
  const lounge = createRoom(projectId, { name: "Lounge", lengthCm: 700, widthCm: 500, ceilingHeightCm: 240, wallThicknessCm: 10, skirtingHeightCm: 10, floorMaterial: "natural-oak", wallColor: "#fff" });
  useProjectStore.setState({ rooms: [lounge], activeRoomId: lounge.id });
});
const drag = (kind: OutsideKind, x0: number, z0: number, x1: number, z1: number) => boxCorners(snapBox({ xCm: x0, zCm: z0 }, { xCm: x1, zCm: z1 }, stopsFor(store().rooms, OUTDOORS, wallFor(kind)), 20).box);
const draw = (kind: OutsideKind, corners: Corner[], choices = {}) => outsideFromCorners(kind, projectId, corners, store().rooms, { street: true, ...choices });
const add = (r: Room, changed?: Room[]) => (store().addDrawnRoom(r, changed), store().rooms.find((x) => x.id === r.id)!);
const L: Corner[] = [[0, -600], [700, -600], [700, -10], [400, -10], [400, -300], [0, -300]].map(([xCm, zCm]) => ({ xCm, zCm }));
const wayOut = (r: Room, id: string) => {
  const n = houseWalls(r).find((w) => w.id === id)!.normal;
  return [Math.round(-n.x) + 0, Math.round(-n.z) + 0];
};

describe("drawing outside", () => {
  it("catches a driveway on the outside face of the house, with the road across from it", () => {
    const c = drag("driveway", 300, -560, 700, -3);
    expect(Math.max(...c.map((p) => p.zCm))).toBe(-10);
    expect(Math.max(...c.map((p) => p.xCm))).toBe(710);
    const { room, side } = draw("driveway", c);
    expect(side).toBe("north");
    expect(storeyOf(room)).toBe("outside");
    expect(room.street).toMatchObject({ side: "north", droppedKerb: true });
    expect(boundaryOf(room, "south").style).toBe("house");
    expect(boundaryOf(room, "north").style).toBe("open");
    expect(draw("driveway", c, { street: false }).room.street).toBeUndefined();
  });

  it("leaves one wall between a garage and the house, and none between it and the driveway", () => {
    add(draw("driveway", drag("driveway", 720, -560, 1100, -10)).room);
    const c = drag("garage", 725, 5, 1090, 600);
    expect(c[0]).toMatchObject({ xCm: 712, zCm: 2 });
    const { room, side } = draw("garage", c);
    expect(side).toBe("north");
    const garage = add(room);
    const drive = store().rooms.find((r) => r.outside === "driveway")!;
    expect(garage.features[0]).toMatchObject({ garage: { opens: "sectional" }, wall: "north" });
    expect(garage.features[0].sharedId).toBeTruthy();
    expect(drive.features.find((f) => f.sharedId === garage.features[0].sharedId)).toBeTruthy();
    expect(overlappingRooms(store().rooms)).toEqual([]);
  });

  it("puts the door on whichever side is asked for, on a drawn shape too", () => {
    const l = shapeInBox("L", { x0: 1000, z0: 0, x1: 1600, z1: 700 });
    for (const [side, out] of [["north", [0, -1]], ["south", [0, 1]], ["west", [-1, 0]], ["east", [1, 0]]] as const) {
      const { room } = draw("garage", l, { side });
      const doors = room.features.filter((f) => f.type === "door");
      expect(doors).toHaveLength(1);
      expect(wayOut(room, doors[0].wall)).toEqual(out);
      expect(doors[0].offsetCm + doors[0].widthCm).toBeLessThanOrEqual(wallsOf(room).find((w) => w.id === doors[0].wall)!.length);
      expect(pointInRoom(room, { x: room.furniture[0].xCm, z: room.furniture[0].zCm })).toBe(true);
    }
  });

  it("runs the road past the furthest side of an L-shaped driveway, never through it", () => {
    const { room } = draw("driveway", L);
    expect(houseRect(room)).toMatchObject({ x0: 0, z0: -600, x1: 700, z1: -10 });
    const w = houseWalls(room).find((x) => x.id === room.street!.side)!;
    expect(w.a.z).toBe(-600);
    expect(streetOf(room, [...store().rooms, room], 0)).toMatchObject({ from: 0, to: 700 });
    // the side by the house is the house's wall; the step in it isn't
    expect(wallsOf(room).filter((x) => boundaryOf(room, x.id).style === "house")).toHaveLength(1);
  });
});

describe("a driveway drawn over the front garden", () => {
  const garden = () => store().rooms.find((r) => r.outside === "frontGarden")!;
  beforeEach(() => void store().addGarden({ ...DEFAULT_FRONT_GARDEN, lengthCm: 720, side: "north" }));

  it("can be cut out of it, in one step to undo", () => {
    const { room } = draw("driveway", drag("driveway", 400, -608, 712, -8));
    const before = garden();
    expect(overlappingRooms([before, room])).toHaveLength(1);
    const cut = makeRoomIn(before, room, store().rooms)!;
    expect(overlappingRooms([cut, room])).toEqual([]);
    expect(houseRect(cut)).toMatchObject({ x0: houseRect(before).x0, z0: houseRect(before).z0, z1: houseRect(before).z1, x1: houseRect(room).x0 });
    add(room, [cut]);
    expect(garden().lengthCm).toBeLessThan(720);
    expect(boundaryOf(garden(), "south").style).toBe("house");
    useProjectStore.temporal.getState().undo();
    expect(garden().lengthCm).toBe(720);
    expect(store().rooms.some((r) => r.outside === "driveway")).toBe(false);
  });

  it("isn't cut out when that would split the garden in two", () => {
    const { room } = draw("driveway", drag("driveway", 250, -608, 500, -8));
    expect(makeRoomIn(garden(), room, store().rooms)).toBeNull();
  });
});

describe("changing the shape of a driveway", () => {
  it("keeps its road, and the house's wall only where it meets the house", () => {
    const drive = add(draw("driveway", drag("driveway", 300, -560, 700, -3)).room);
    const c = outlineInHouse(drive);
    const south = c.findIndex((p) => p.wall === "south");
    const away = reshapeOutside(drive, pullSide(c, south, { x: 0, z: -100 }, [], 5).corners, store().rooms);
    expect(boundaryOf(away, "south").style).toBe("open");
    expect(away.street?.side).toBe("north");
    const back = outlineInHouse(away);
    const again = reshapeOutside(away, pullSide(back, back.findIndex((p) => p.wall === "south"), { x: 0, z: 100 }, [], 5).corners, store().rooms);
    expect(boundaryOf(again, "south").style).toBe("house");
    expect(houseRect(again)).toEqual(houseRect(drive));
  });
});
