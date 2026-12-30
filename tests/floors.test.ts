import { beforeEach, describe, expect, it } from "vitest";
import { createFeature, createRoom } from "../src/lib/defaults";
import { floorChoices, floorsInUse, overlappingRooms, placeOnLevel, roomOptions, roomsByFloor } from "../src/lib/house";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, house: Partial<HousePlacement> = {}, size = { lengthCm: 400, widthCm: 300 }): Room => ({
  ...createRoom("home", { name, ...size, ceilingHeightCm: 240, wallThicknessCm: 10 } as never),
  id: name,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});

describe("where a room lands on another floor", () => {
  it("goes straight up when the spot is free, keeping its turn", () => {
    const bed = mk("Bedroom", { xCm: 120, zCm: 40, rotationDeg: 90 });
    expect(placeOnLevel(bed, 1, [mk("Kitchen"), mk("Bath", { xCm: 900, level: 1 })])).toEqual({ xCm: 120, zCm: 40, rotationDeg: 90, level: 1 });
  });

  it("goes to the nearest free spot sharing a wall when it is taken", () => {
    const bed = mk("Bedroom", { xCm: 300 });
    const bath = mk("Bath", { level: 1 });
    expect(placeOnLevel(bed, 1, [bath])).toEqual({ xCm: 410, zCm: 0, rotationDeg: 0, level: 1 });
  });

  it("never overlaps, however full the floor is", () => {
    const there = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => mk(`R${i}${j}`, { xCm: i * 410, zCm: j * 310, level: 1 })));
    const bed = mk("Bedroom", { xCm: 420, zCm: 320 });
    const landed = { ...bed, house: placeOnLevel(bed, 1, there) };
    expect(overlappingRooms([landed, ...there])).toEqual([]);
  });

  it("offers a basement, every floor and a new one on top", () => {
    expect(floorChoices([mk("A")])).toEqual([-1, 0, 1]);
    expect(floorChoices([mk("A"), mk("B", { level: 2 })])).toEqual([-1, 0, 1, 2, 3]);
  });
});

describe("moving a room to another floor", () => {
  const store = () => useProjectStore.getState();
  const level = (id: string) => store().rooms.find((r) => r.id === id)!.house.level;
  const project = { id: "home", name: "Home", createdAt: "", updatedAt: "" } as never;
  beforeEach(() => useProjectStore.setState({ projects: [project], activeProjectId: "home", rooms: [mk("Kitchen"), mk("Hall", { xCm: 410 })] }));

  it("moves only that room, and one undo brings it back", () => {
    useProjectStore.temporal.getState().clear();
    store().moveRoomToFloor("Hall", 1);
    expect([level("Hall"), level("Kitchen")]).toEqual([1, 0]);
    useProjectStore.temporal.getState().undo();
    expect(level("Hall")).toBe(0);
  });

  it("keeps a shared door in both rooms but no longer links them", () => {
    store().addFeature("Kitchen", { ...createFeature("door", "east", store().rooms[0]), offsetCm: 100 });
    const doors = () => store().rooms.flatMap((r) => r.features);
    expect(doors().filter((f) => f.sharedId)).toHaveLength(2);
    store().moveRoomToFloor("Hall", 1);
    expect(doors()).toHaveLength(2);
    expect(doors().some((f) => f.sharedId)).toBe(false);
  });

  it("leaves gardens and locked houses alone", () => {
    useProjectStore.setState({ rooms: [{ ...mk("Garden"), kind: "garden" }, mk("Hall")] });
    store().moveRoomToFloor("Garden", 1);
    expect(level("Garden")).toBe(0);
    store().setHouseLocked("home", true);
    store().moveRoomToFloor("Hall", 1);
    expect(level("Hall")).toBe(0);
  });
});

describe("floors that can be looked at on their own", () => {
  it("are the ones with rooms, bottom to top, once each", () => {
    expect(floorsInUse([mk("Loft", { level: 2 }), mk("Hall"), mk("Cellar", { level: -1 }), mk("Kitchen", { xCm: 410 })])).toEqual([-1, 0, 2]);
    expect(floorsInUse([])).toEqual([]);
  });
});

describe("rooms that overlap", () => {
  const at = (id: string, lengthCm: number, widthCm: number, xCm: number, zCm: number, points?: [number, number][]) =>
    ({ id, name: id, lengthCm, widthCm, wallThicknessCm: 12, ceilingHeightCm: 240, house: { xCm, zCm, rotationDeg: 0 as const, level: 0 }, shape: points && { points: points.map(([x, z]) => ({ xCm: x, zCm: z })), wallIds: points.map((_, i) => `w${i}`) } });
  const bay: [number, number][] = [[0, 0], [300, 0], [300, 100], [400, 100], [400, 300], [300, 300], [300, 400], [0, 400]];
  const round: [number, number][] = [[0, 0], [500, 0], [500, 400], [0, 400], [0, 320], [100, 320], [100, 80], [0, 80]];

  it("leaves alone a garden that goes round a bay", () => {
    expect(overlappingRooms([at("kitchen", 400, 400, 0, 0, bay), at("garden", 500, 400, 312, 0, round)])).toEqual([]);
  });
  it("still finds ones that really cross", () => {
    expect(overlappingRooms([at("kitchen", 400, 400, 0, 0, bay), at("garden", 500, 400, 270, 0, round)])).toHaveLength(1);
    expect(overlappingRooms([at("a", 300, 300, 0, 0), at("b", 300, 300, 290, 0)])).toHaveLength(1);
  });
});

describe("rooms listed by floor", () => {
  const attic = mk("Attic", { level: 2 });
  const bed = mk("Bedroom", { level: 1 });
  const garden = { ...mk("Garden"), kind: "garden" as const };
  const garage = { ...mk("Garage"), outside: "garage" as never };

  it("goes from the top floor down, with outside last and rooms in their own order", () => {
    const floors = roomsByFloor([garden, mk("Kitchen"), bed, garage, attic, mk("Hall"), mk("Cellar", { level: -1 })]);
    expect(floors.map((f) => `${f.name}: ${f.rooms.map((r) => r.name).join(", ")}`)).toEqual(["Second floor: Attic", "First floor: Bedroom", "Ground floor: Kitchen, Hall", "Basement: Cellar", "Outside: Garden, Garage"]);
  });

  it("names the floors in a drop-down only when there's more than one", () => {
    expect(roomOptions([mk("Kitchen"), bed]).map((o) => o.group)).toEqual(["First floor", "Ground floor"]);
    expect(roomOptions([mk("Kitchen"), mk("Hall")]).map((o) => o.group)).toEqual([undefined, undefined]);
  });
});
