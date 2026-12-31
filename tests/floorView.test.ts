import { beforeEach, describe, expect, it } from "vitest";
import { createFeature, createRoom } from "@/lib/defaults";
import { roomToHouse } from "@/lib/house";
import { doorsWithin, floorBacks, floorFrame, floorRooms, roomUnder, spotAcross, wallsAgainst } from "@/lib/floorView";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FurniturePlacement, HousePlacement, Room } from "@/lib/types";

const make = (id: string, lengthCm: number, widthCm: number, house: Partial<HousePlacement>, extra: Partial<Room> = {}): Room => ({
  ...createRoom("p", { name: id, lengthCm, widthCm, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 10, floorMaterial: "lawn", wallColor: "#ffffff" } as Parameters<typeof createRoom>[1]),
  id,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
  ...extra,
});
const door = (id: string, wall: string, sharedId: string) => ({ ...createFeature("door", wall, make("r", 500, 400, {})), id, sharedId }) as Room["features"][number];
const piece = (id: string, xCm: number, zCm: number, extra: Partial<FurniturePlacement> = {}): FurniturePlacement =>
  ({ id, name: id, category: "coffeeTable", modelKind: "procedural", widthCm: 100, depthCm: 60, heightCm: 40, xCm, zCm, elevationCm: 0, rotationDeg: 0, color: "#999999", locked: false, owned: false, params: {}, ...extra }) as FurniturePlacement;

const living = make("living", 500, 400, {}, { features: [door("d1", "east", "s1")] });
// turned a quarter: its own north side faces east
const kitchen = make("kitchen", 400, 300, { xCm: 512, rotationDeg: 90 }, { features: [door("d2", "south", "s1")] });
const bed = make("bed", 500, 400, { level: 1 });
const garden = make("garden", 900, 700, { zCm: 412 }, { kind: "garden" });
const shed = make("shed", 300, 300, { xCm: 2000 }, { outside: "garage" } as Partial<Room>);
const rooms = [living, kitchen, bed, garden, shed];

describe("a whole floor", () => {
  it("is every room on that floor, without gardens or a garage on its own", () => {
    expect(floorRooms(living, rooms).map((r) => r.id)).toEqual(["living", "kitchen"]);
    expect(floorRooms(bed, rooms).map((r) => r.id)).toEqual(["bed"]);
    expect(floorRooms(garden, rooms).map((r) => r.id)).toEqual(["garden"]);
    expect(floorRooms(shed, rooms).map((r) => r.id)).toEqual(["shed"]);
  });
  it("takes in a garage with a door into the house", () => {
    const garage = make("garage", 300, 400, { xCm: -312 }, { outside: "garage", features: [door("d3", "east", "s2")] } as Partial<Room>);
    const joined = { ...living, features: [...living.features, door("d4", "west", "s2")] };
    const all = [joined, kitchen, garage];
    expect(floorRooms(joined, all).map((r) => r.id)).toEqual(["living", "kitchen", "garage"]);
    expect(floorRooms(garage, all)).toHaveLength(3);
    expect([...doorsWithin(floorRooms(garage, all))].sort()).toEqual(["s1", "s2"]);
  });
  it("knows the wall between two rooms, whichever way they are turned", () => {
    expect([...wallsAgainst(living, kitchen)]).toEqual(["south"]);
    expect([...wallsAgainst(kitchen, living)]).toEqual(["east"]);
    const backs = floorBacks([living, kitchen], rooms);
    expect(backs.get("living")!.east.covered.length).toBeGreaterThan(0);
    expect(backs.get("living")!.west.covered).toEqual([]);
  });
  it("is looked at the same way round from every room", () => {
    const inHouse = (r: Room) => {
      const f = floorFrame(r, [living, kitchen], "dollhouse");
      const at = (x: number, z: number) => roomToHouse(r, x * 100 + r.lengthCm / 2, z * 100 + r.widthCm / 2);
      const [t, e] = [at(f.target[0], f.target[2]), at(f.target[0] + f.dir[0], f.target[2] + f.dir[2])];
      return [t.x, t.z, e.x, e.z];
    };
    inHouse(living).forEach((v, i) => expect(v).toBeCloseTo(inHouse(kitchen)[i], 4));
  });
  it("has the sun in the same place whichever room is open", () => {
    const west = { ...living, compass: { wall: "north", bearingDeg: 270 } } as Room;
    const up = (r: Room) => (((floorFrame(r, [west, kitchen], "top").upDeg - r.house.rotationDeg) % 360) + 360) % 360;
    expect(up(west)).toBe(270);
    expect(up(kitchen)).toBe(270);
  });
  it("finds the room a piece is dragged into, and keeps it facing the same way", () => {
    expect(roomUnder(living, rooms.slice(0, 2), { x: 250, z: 200 })).toBeNull();
    expect(roomUnder(living, rooms.slice(0, 2), { x: 600, z: 100 })?.id).toBe("kitchen");
    const there = spotAcross(living, kitchen, { xCm: 600, zCm: 100, rotationDeg: 0 });
    expect(there.rotationDeg).toBe(270);
    expect(spotAcross(kitchen, living, there)).toEqual({ xCm: 600, zCm: 100, rotationDeg: 0 });
  });
});

describe("moving a piece into another room", () => {
  beforeEach(() => {
    const table = piece("table", 200, 200);
    const vase = piece("vase", 210, 200, { category: "decoration", widthCm: 12, depthCm: 12, heightCm: 20, elevationCm: 40, params: { decor: "vase" } as FurniturePlacement["params"] });
    useUIStore.setState({ picked: [] });
    useProjectStore.setState({ rooms: [{ ...living, furniture: [table, vase, piece("other", 400, 300)] }, kitchen] });
  });
  const inRoom = (id: string) => useProjectStore.getState().rooms.find((r) => r.id === id)!.furniture;

  it("takes what stands on it along, and leaves the rest", () => {
    expect(useProjectStore.getState().moveToRoom("living", "table", "kitchen", { xCm: 150, zCm: 120, rotationDeg: 90 })).toBe(true);
    expect(inRoom("living").map((f) => f.id)).toEqual(["other"]);
    expect(inRoom("kitchen").map((f) => f.id).sort()).toEqual(["table", "vase"]);
    const vase = inRoom("kitchen").find((f) => f.id === "vase")!;
    // it was 10 cm to the right of the middle; with the table turned it is 10 cm further down the plan
    expect([vase.xCm, vase.zCm, vase.elevationCm].map(Math.round)).toEqual([150, 130, 40]);
  });
  it("undoes in one step", () => {
    const temporal = useProjectStore.temporal.getState();
    temporal.clear();
    useProjectStore.getState().moveToRoom("living", "table", "kitchen", { xCm: 150, zCm: 120, rotationDeg: 0 });
    temporal.undo();
    expect(inRoom("living")).toHaveLength(3);
    expect(inRoom("kitchen")).toHaveLength(0);
  });
  it("leaves a locked piece, or a room somebody else has locked, alone", () => {
    useProjectStore.getState().setAllFurnitureLocked("living", true);
    expect(useProjectStore.getState().moveToRoom("living", "table", "kitchen", { xCm: 150, zCm: 120, rotationDeg: 0 })).toBe(false);
    expect(inRoom("living")).toHaveLength(3);
  });
});
