import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { otherSide, reconcileSharedDoors } from "../src/lib/sharedDoors";
import { roomToHouse } from "../src/lib/house";
import { wallFrame, wallToPlan } from "../src/lib/geometry/room";
import type { DoorFeature, HousePlacement, Room } from "../src/lib/types";

const T = 12;
const mk = (name: string, house: Partial<HousePlacement>, size = { lengthCm: 400, widthCm: 300 }): Room => ({
  ...createRoom("home", { ...DEFAULT_ROOM_INPUT, ...size, name }),
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});
const door = (room: Room, wall: string, offsetCm: number, extra: Partial<DoorFeature> = {}) =>
  ({ ...(createFeature("door", wall, room) as DoorFeature), offsetCm, ...extra });
const add = (rooms: Room[], roomId: string, f: DoorFeature) =>
  reconcileSharedDoors(
    rooms.map((r) => (r.id === roomId ? { ...r, features: [...r.features, f] } : r)),
    "home",
    { edited: { roomId, featureId: f.id } },
  );
const edit = (rooms: Room[], roomId: string, id: string, patch: Partial<DoorFeature>) =>
  reconcileSharedDoors(
    rooms.map((r) => (r.id === roomId ? { ...r, features: r.features.map((f) => (f.id === id ? ({ ...f, ...patch } as DoorFeature) : f)) } : r)),
    "home",
    { edited: { roomId, featureId: id } },
  );
const get = (rooms: Room[], id: string) => rooms.find((r) => r.id === id)!;
/** A door's two ends in house coordinates, sorted. */
const ends = (room: Room, f: DoorFeature) => {
  const fr = wallFrame(room, f.wall);
  return [f.offsetCm, f.offsetCm + f.widthCm]
    .map((u) => wallToPlan(fr, u, 0))
    .map((p) => roomToHouse(room, p.x, p.z))
    .map((p) => [Math.round(p.x), Math.round(p.z)])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

describe("doors between rooms", () => {
  const hall = mk("Hall", {});
  const kitchen = mk("Kitchen", { xCm: 400 + T });

  it("a door on a shared wall appears in the room next door, mirrored", () => {
    const d = door(hall, "east", 50, { hinge: "left", swing: "inward" });
    const rooms = add([hall, kitchen], hall.id, d);
    const k = get(rooms, kitchen.id);
    expect(k.features).toHaveLength(1);
    const twin = k.features[0] as DoorFeature;
    expect(twin.wall).toBe("west");
    expect(twin.hinge).toBe("right");
    expect(twin.swing).toBe("outward");
    expect(twin.widthCm).toBe(d.widthCm);
    expect(twin.sharedId).toBe(d.id);
    expect(get(rooms, hall.id).features[0].sharedId).toBe(d.id);
    // same stretch of wall, x differs only by the wall thickness
    const a = ends(get(rooms, hall.id), get(rooms, hall.id).features[0] as DoorFeature);
    const b = ends(k, twin);
    expect(b.map(([x, z]) => [x - T, z])).toEqual(a.map(([x, z]) => [x, z]));
  });

  it("no twin on an outside wall or another storey", () => {
    expect(add([hall, kitchen], hall.id, door(hall, "north", 50)).find((r) => r.id === kitchen.id)!.features).toHaveLength(0);
    const upstairs = mk("Bedroom", { xCm: 400 + T, level: 1 });
    expect(add([hall, upstairs], hall.id, door(hall, "east", 50)).find((r) => r.id === upstairs.id)!.features).toHaveLength(0);
  });

  it("edits carry across, both ways", () => {
    const d = door(hall, "east", 50);
    let rooms = add([hall, kitchen], hall.id, d);
    rooms = edit(rooms, hall.id, d.id, { widthCm: 90, offsetCm: 100, color: "#223344", glazing: "half", openAngleDeg: 45 });
    let twin = get(rooms, kitchen.id).features[0] as DoorFeature;
    expect(twin).toMatchObject({ widthCm: 90, offsetCm: 300 - 100 - 90, color: "#223344", glazing: "half", openAngleDeg: 45 });
    rooms = edit(rooms, kitchen.id, twin.id, { hinge: "left", heightCm: 205 });
    const h = get(rooms, hall.id).features[0] as DoorFeature;
    expect(h).toMatchObject({ hinge: "right", heightCm: 205, offsetCm: 100 });
    twin = get(rooms, kitchen.id).features[0] as DoorFeature;
    expect(twin.hinge).toBe("left");
  });

  it("moving the door off the shared wall removes its other side", () => {
    const d = door(hall, "east", 50);
    let rooms = add([hall, kitchen], hall.id, d);
    rooms = edit(rooms, hall.id, d.id, { wall: "north" });
    expect(get(rooms, kitchen.id).features).toHaveLength(0);
    expect(get(rooms, hall.id).features[0].sharedId).toBeUndefined();
    rooms = edit(rooms, hall.id, d.id, { wall: "east" });
    expect(get(rooms, kitchen.id).features).toHaveLength(1);
  });

  it("a door already drawn on the other side becomes the same door", () => {
    const k = { ...kitchen, features: [door(kitchen, "west", 160)] };
    const rooms = add([hall, k], hall.id, door(hall, "east", 50));
    const ks = get(rooms, kitchen.id).features;
    expect(ks).toHaveLength(1);
    expect(ks[0].id).toBe(k.features[0].id);
    expect(ks[0].offsetCm).toBe(300 - 50 - ks[0].widthCm);
  });

  it("moving a room slides the door along its wall, and parting them keeps both doors unlinked", () => {
    let rooms = add([hall, kitchen], hall.id, door(hall, "east", 50));
    rooms = rooms.map((r) => (r.id === kitchen.id ? { ...r, house: { ...r.house, zCm: 40 } } : r));
    rooms = reconcileSharedDoors(rooms, "home", { movedRoomId: kitchen.id });
    expect(get(rooms, hall.id).features[0].offsetCm).toBe(50); // the hall's door stays put
    expect(get(rooms, kitchen.id).features[0].offsetCm).toBe(300 - 50 - 76 + 40);
    rooms = rooms.map((r) => (r.id === kitchen.id ? { ...r, house: { ...r.house, xCm: 600 } } : r));
    rooms = reconcileSharedDoors(rooms, "home", { movedRoomId: kitchen.id });
    expect(get(rooms, hall.id).features[0].sharedId).toBeUndefined();
    expect(get(rooms, kitchen.id).features).toHaveLength(1);
    expect(get(rooms, kitchen.id).features[0].sharedId).toBeUndefined();
  });

  it("works with turned rooms", () => {
    // landing turned a quarter: its 300 cm side runs west-east, the 400 cm side north-south
    const landing = mk("Landing", { xCm: 400 + T, rotationDeg: 90 }, { lengthCm: 300, widthCm: 400 });
    const d = door(hall, "east", 50);
    const rooms = add([hall, landing], hall.id, d);
    const l = get(rooms, landing.id);
    expect(l.features).toHaveLength(1);
    const a = ends(get(rooms, hall.id), get(rooms, hall.id).features[0] as DoorFeature);
    const b = ends(l, l.features[0] as DoorFeature);
    expect(b.map(([x, z]) => [x - T, z])).toEqual(a);
  });

  it("a door hanging past the end of the other room's wall isn't shared", () => {
    const small = mk("WC", { xCm: 400 + T }, { lengthCm: 150, widthCm: 120 });
    expect(get(add([hall, small], hall.id, door(hall, "east", 100)), small.id).features).toHaveLength(0);
    expect(get(add([hall, small], hall.id, door(hall, "east", 20)), small.id).features).toHaveLength(1);
  });

  it("finds the other side directly", () => {
    const side = otherSide(hall, { wall: "east", offsetCm: 0, widthCm: 80 }, [hall, kitchen]);
    expect(side).toMatchObject({ wall: "west", offsetCm: 220 });
    expect(side!.room.id).toBe(kitchen.id);
  });

  it("a lone half of a pair becomes a plain door", () => {
    const d = { ...door(hall, "east", 50), sharedId: "gone" };
    const rooms = reconcileSharedDoors([{ ...hall, features: [d] }, { ...kitchen, house: { ...kitchen.house, xCm: 900 } }], "home");
    expect(get(rooms, hall.id).features[0].sharedId).toBeUndefined();
  });

  it("returns the same array when nothing changes", () => {
    const rooms = [hall, kitchen];
    expect(reconcileSharedDoors(rooms, "home")).toBe(rooms);
    const linked = add(rooms, hall.id, door(hall, "east", 50));
    expect(reconcileSharedDoors(linked, "home")).toBe(linked);
  });
});
