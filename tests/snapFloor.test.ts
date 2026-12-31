import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "@/lib/defaults";
import { overlappingRooms } from "@/lib/house";
import { otherSide } from "@/lib/sharedDoors";
import { snapFloor } from "@/lib/snapFloor";
import type { DoorFeature, Room } from "@/lib/types";

const T = 12;
const mk = (name: string, x: number, z: number, l: number, w: number, extra: Partial<Room> = {}): Room => {
  const r = createRoom("home", { ...DEFAULT_ROOM_INPUT, name, lengthCm: l, widthCm: w });
  return { ...r, id: name, name, wallThicknessCm: T, features: [], ...extra, house: { xCm: x, zCm: z, level: 0, rotationDeg: 0, ...extra.house } };
};
const door = (r: Room, wall: string, offsetCm: number, widthCm = 76): Room => ({ ...r, features: [...r.features, { ...createFeature("door", wall, r), id: `${r.id}-${wall}-${offsetCm}`, wall, offsetCm, widthCm } as DoorFeature] });
const at = (rooms: Room[], id: string) => rooms.find((r) => r.id === id)!;
const loose = (rooms: Room[]) => rooms.flatMap((r) => r.features.filter((f) => !f.sharedId).map((f) => f.id));

describe("closing up a floor", () => {
  it("closes a gap and makes two facing doors one", () => {
    const a = door(mk("A", 0, 0, 400, 300), "east", 100);
    const b = door(mk("B", 447, 0, 300, 300), "west", 300 - 100 - 76);
    const s = snapFloor(a, [a, b]);
    // the smaller one moves
    expect(s.moved).toEqual([{ id: "B", name: "B", cm: 35 }]);
    expect(at(s.rooms, "B").house.xCm).toBe(400 + T);
    expect(s.joined).toBe(1);
    expect(at(s.rooms, "A").features[0].sharedId).toBe(at(s.rooms, "B").features[0].sharedId);
    expect(s.rooms.flatMap((r) => r.features)).toHaveLength(2);
  });

  it("moves the one room that is out of place between its neighbours: over one, short of the others", () => {
    const hall = door(door(door(mk("Landing", 392, 0, 160, 300), "west", 100), "east", 20), "east", 180);
    const bed = door(mk("Bed", 0, 0, 415, 300), "east", 120);
    const two = door(mk("Two", 599, 0, 244, 140), "west", 40);
    const store = door(mk("Store", 599, 152, 77, 148), "west", 40);
    const s = snapFloor(bed, [hall, bed, two, store]);
    expect(s.moved).toEqual([{ id: "Landing", name: "Landing", cm: 35 }]);
    expect(loose(s.rooms)).toEqual([]);
    expect(overlappingRooms(s.rooms)).toEqual([]);
  });

  it("moves rooms already joined to it along too", () => {
    const a = mk("A", 0, 0, 500, 400);
    const b = door(mk("B", 530, 0, 200, 400), "east", 100);
    const c = door(mk("C", 742, 0, 200, 400), "west", 400 - 100 - 76);
    const s = snapFloor(a, snapFloor(b, [b, c]).rooms.concat(a));
    expect(at(s.rooms, "B").house.xCm - at(s.rooms, "A").house.xCm).toBe(512);
    expect(at(s.rooms, "C").house.xCm - at(s.rooms, "B").house.xCm).toBe(212);
    expect(loose(s.rooms)).toEqual([]);
  });

  it("slides a door that only just misses the next room", () => {
    const a = door(mk("A", 0, 0, 400, 300), "east", 5);
    const b = mk("B", 412, 15, 300, 270);
    const s = snapFloor(a, [a, b]);
    expect(s.moved).toEqual([]);
    expect(s.joined).toBe(1);
    expect(at(s.rooms, "A").features[0].offsetCm).toBeLessThanOrEqual(15);
  });

  it("joins doors in slanted walls that are a few degrees out", () => {
    const shape = (pts: [number, number][]) => ({ points: pts.map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: pts.map((_, i) => `w${i}`) });
    const a = door(mk("A", 0, 0, 183, 200, { shape: shape([[0, 0], [183, 0], [183, 120], [86, 200], [0, 200]]) }), "w2", 25);
    const b = door(mk("B", 98, 0, 400, 400, { shape: shape([[97, 0], [400, 0], [400, 400], [0, 400], [0, 202], [97, 110]]) }), "w4", 29);
    const s = snapFloor(a, [a, b]);
    expect(s.joined).toBe(1);
    expect(loose(s.rooms)).toEqual([]);
  });

  it("works for turned rooms", () => {
    const a = door(mk("A", 0, 0, 400, 300), "east", 100);
    // a quarter turn clockwise: its south wall faces west in the house
    const b = door(mk("B", 440, 0, 300, 250, { house: { xCm: 440, zCm: 0, level: 0, rotationDeg: 90 } }), "south", 124);
    const s = snapFloor(a, [a, b]);
    expect(at(s.rooms, "B").house.xCm).toBe(412);
    expect(loose(s.rooms)).toEqual([]);
  });

  it("leaves alone a floor that fits, wide gaps, other floors and doors to the outside", () => {
    const a = { ...door(mk("A", 0, 0, 400, 300), "east", 100) };
    const fits = [mk("P", 0, 0, 400, 300), mk("Q", 412, 0, 300, 300)];
    expect(snapFloor(fits[0], fits).rooms).toBe(fits);
    const far = [a, mk("Far", 520, 0, 300, 300)];
    expect(snapFloor(a, far).rooms).toBe(far);
    const up = mk("Up", 430, 0, 300, 300, { house: { xCm: 430, zCm: 0, level: 1, rotationDeg: 0 } });
    expect(snapFloor(a, [a, up]).moved).toEqual([]);
  });

  it("never parts a door that already joins two rooms, and does nothing the second time", () => {
    const a = door(mk("A", 0, 0, 400, 300), "east", 100);
    const b = mk("B", 412, 0, 300, 300);
    const c = door(mk("C", 0, 330, 712, 200), "north", 500);
    const one = snapFloor(a, [a, b, c]);
    expect(loose(one.rooms)).toEqual([]);
    expect(otherSide(at(one.rooms, "A"), at(one.rooms, "A").features[0], one.rooms)?.room.id).toBe("B");
    expect(snapFloor(at(one.rooms, "A"), one.rooms).rooms).toBe(one.rooms);
  });
});
