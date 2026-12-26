import { beforeEach, describe, expect, it } from "vitest";
import { doorBetween, floorConnections } from "../src/lib/connections";
import { createFeature, createRoom } from "../src/lib/defaults";
import { boxCorners, freeName, roomFromCorners, settleOutline, snapBox, snapNextCorner, stopsFor, type Corner } from "../src/lib/drawRoom";
import { overlappingRooms } from "../src/lib/house";
import { otherSide } from "../src/lib/sharedDoors";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, house: Partial<HousePlacement> = {}, size = { lengthCm: 400, widthCm: 300 }, wallThicknessCm = 12): Room => ({
  ...createRoom("home", { name, ...size, ceilingHeightCm: 250, wallThicknessCm, skirtingHeightCm: 12, floorMaterial: "natural-oak", wallColor: "#fff" }),
  id: name,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});
const at = (xCm: number, zCm: number): Corner => ({ xCm, zCm });
const draw = (home: Room[], corners: Corner[], level = 0) => roomFromCorners("home", "New", corners, level, home);

describe("dragging out a room", () => {
  const kitchen = mk("Kitchen");
  const stops = stopsFor([kitchen], 0, 12);

  it("backs onto the room next to it with one wall between, and lines up with its corners", () => {
    // whichever corner the drag starts from
    for (const [a, b] of [[at(425, 8), at(705, 290)], [at(705, 290), at(425, 8)], [at(705, 8), at(425, 290)]]) {
      const { box, guides } = snapBox(a, b, stops, 20);
      expect(box).toMatchObject({ x0: 412, z0: 0, z1: 300 });
      expect((box.x1 - box.x0) % 5).toBe(0);
      expect(guides).toHaveLength(3);
    }
  });

  it("uses the thicker of the two walls", () => {
    expect(snapBox(at(430, 0), at(700, 300), stopsFor([mk("Old", {}, undefined, 30)], 0, 12), 20).box.x0).toBe(430);
  });

  it("leaves walls where they are drawn when nothing is near or catching is off", () => {
    expect(snapBox(at(901, 899), at(1203, 1152), stops, 20).box).toEqual({ x0: 900, z0: 900, x1: 1200, z1: 1155 });
    expect(snapBox(at(405, 3), at(700, 290), stops, 0).box).toEqual({ x0: 405, z0: 3, x1: 700, z1: 290 });
  });

  it("goes over the walls of the floor below", () => {
    expect(snapBox(at(6, -7), at(391, 306), stopsFor([kitchen], 1, 12), 20).box).toEqual({ x0: 0, z0: 0, x1: 400, z1: 300 });
  });

  it("fits a room of an odd size between two others", () => {
    const [w, e] = [mk("W", {}, { lengthCm: 400, widthCm: 300 }), mk("E", { xCm: 700.3 })];
    const room = draw([w, e], boxCorners(snapBox(at(420, 5), at(690, 295), stopsFor([w, e], 0, 12), 20).box));
    expect([room.house.xCm, room.lengthCm]).toEqual([412, 276.3]);
    expect(doorBetween(room, w)).not.toBeNull();
    expect(doorBetween(room, e)).not.toBeNull();
  });
});

describe("drawing corner by corner", () => {
  const kitchen = mk("Kitchen");
  const stops = stopsFor([kitchen], 0, 12);
  const tapped = (taps: Corner[]) => taps.reduce<Corner[]>((ps, t) => [...ps, snapNextCorner(ps, t, stops, 20).corner], []);

  it("keeps walls straight and wraps an L round a room without overlapping it", () => {
    // round the kitchen's south-east corner, tapped roughly and either way round
    const taps = [at(409, 4), at(655, 9), at(648, 520), at(3, 512), at(8, 310), at(415, 316)];
    for (const order of [taps, [...taps].reverse()]) {
      const corners = settleOutline(tapped(order), stops, 12);
      const xs = new Set(corners.map((c) => c.xCm));
      const zs = new Set(corners.map((c) => c.zCm));
      expect([xs.size, zs.size]).toEqual([3, 3]);
      expect(xs.has(412) && zs.has(312)).toBe(true);
      const room = draw([kitchen], corners);
      expect(overlappingRooms([kitchen, room])).toEqual([]);
      expect(doorBetween(room, kitchen)).not.toBeNull();
    }
  });
});

describe("what a drawn room is like", () => {
  it("takes its walls and ceiling from the home, on the floor it's drawn on", () => {
    const room = draw([mk("Kitchen", {}, undefined, 20)], boxCorners({ x0: 100, z0: -50, x1: 400, z1: 200 }), 1);
    expect(room).toMatchObject({ lengthCm: 300, widthCm: 250, ceilingHeightCm: 250, wallThicknessCm: 20, house: { xCm: 100, zCm: -50, level: 1, rotationDeg: 0 } });
    expect(room.shape).toBeUndefined();
  });
  it("gets a name of its own", () => {
    expect(freeName("Bedroom", [{ name: "bedroom" }, { name: "Bedroom 2" }])).toBe("Bedroom 3");
  });
});

describe("doors and connections", () => {
  it("puts a door clear of what's on either side of the wall", () => {
    const a = mk("A");
    const b = mk("B", { xCm: 412 });
    a.features = [{ ...createFeature("radiator", "east", a), offsetCm: 0, widthCm: 150 }];
    b.features = [{ ...createFeature("window", "west", b), offsetCm: 0, widthCm: 60 }];
    const door = doorBetween(a, b)!;
    // B's window is at the far end of the wall seen from A
    expect(door.offsetCm).toBeGreaterThanOrEqual(155);
    expect(door.offsetCm + door.widthCm).toBeLessThanOrEqual(235);
    expect(otherSide(a, door, [b])?.wall).toBe("west");
    b.features = [{ ...b.features[0], widthCm: 130 }];
    expect(doorBetween(a, b)).toBeNull();
  });

  it("finds rooms cut off from the rest, and how to join them", () => {
    const rooms = [mk("Hall"), mk("Study", { xCm: 412 }), mk("Snug", { zCm: 340 })];
    const c = floorConnections(rooms, 0);
    expect(c.cutOff.map((x) => x.rooms[0].name)).toEqual(["Study", "Snug"]);
    expect(c.cutOff[0].doors.map((d) => d.other.name)).toEqual(["Hall"]);
    expect(c.cutOff[1].gap).toMatchObject({ cm: 28, to: { xCm: 0, zCm: 312 } });
    expect(floorConnections([mk("Hall")], 0).cutOff).toEqual([]);
  });

  it("doesn't offer to move a room into another", () => {
    const c = floorConnections([mk("Hall"), mk("Study", { xCm: 412 }), mk("Snug", { xCm: 200, zCm: 340 })], 0);
    expect(c.cutOff.find((x) => x.rooms[0].name === "Snug")!.gap!.to).toEqual({ xCm: 200, zCm: 312 });
    const tight = floorConnections([mk("Hall"), mk("Low", { xCm: 412 }, { lengthCm: 300, widthCm: 325 }), mk("Snug", { xCm: 200, zCm: 337 })], 0);
    const gap = tight.cutOff.flatMap((x) => x.gap ?? []).find((g) => g.room.name === "Snug");
    expect(gap?.to).toBeUndefined();
  });

  it("mentions doors to nowhere and missing stairs", () => {
    const hall = mk("Hall");
    hall.features = [createFeature("door", "north", hall)];
    const landing = mk("Landing", { level: 1 });
    expect(floorConnections([hall, landing], 0).loose).toHaveLength(1);
    expect(floorConnections([hall, landing], 0).noStairs).toBeNull();
    expect(floorConnections([hall, landing], 1).noStairs).toEqual({ from: "Ground floor", to: "First floor" });
  });
});

describe("adding it to the home", () => {
  const store = () => useProjectStore.getState();
  beforeEach(() => useProjectStore.setState({ projects: [{ id: "home", name: "Home", createdAt: "", updatedAt: "" }], rooms: [mk("Hall"), mk("Study", { xCm: 412 })], activeProjectId: "home", activeRoomId: "Hall" }));

  it("joins its doors to the rooms next door, in one undo step", () => {
    const [hall, study] = store().rooms;
    let room = draw([hall, study], boxCorners({ x0: 0, z0: 312, x1: 812, z1: 600 }));
    for (const o of [hall, study]) room = { ...room, features: [...room.features, doorBetween(room, o)!] };
    useProjectStore.temporal.getState().clear();
    store().addDrawnRoom(room);
    const c = floorConnections(store().rooms, 0);
    expect(c.links).toHaveLength(2);
    expect(c.cutOff).toEqual([]);
    expect(store().activeRoomId).toBe(room.id);
    useProjectStore.temporal.getState().undo();
    expect(store().rooms.map((r) => [r.name, r.features.length])).toEqual([["Hall", 0], ["Study", 0]]);
  });
});
