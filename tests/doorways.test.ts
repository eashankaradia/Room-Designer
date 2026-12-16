import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { reconcileSharedDoors } from "../src/lib/sharedDoors";
import { doorOpening, doorTransmission, doorwayBounce, doorwaysOf, placeNextTo, roomGlow, seeThrough } from "../src/lib/doorways";
import { daylightField, daylightSetup } from "../src/lib/realisticLight";
import { roomToHouse } from "../src/lib/house";
import type { DoorFeature, FurniturePlacement, HousePlacement, Room } from "../src/lib/types";

const T = 12;
const mk = (name: string, house: Partial<HousePlacement>, size = { lengthCm: 400, widthCm: 300 }): Room => ({
  ...createRoom("home", { ...DEFAULT_ROOM_INPUT, ...size, name }),
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});
const door = (room: Room, wall: string, offsetCm: number, extra: Partial<DoorFeature> = {}) => ({ ...(createFeature("door", wall, room) as DoorFeature), offsetCm, ...extra });
const night = (r: Room): Room => ({ ...r, lighting: { ...r.lighting, daylight: 0, fixtures: 1, overhead: true } });
const lamp = (r: Room, lumens: number): Room => ({
  ...r,
  furniture: [{ id: "lamp", category: "lighting", name: "Lamp", xCm: 200, zCm: 150, elevationCm: 220, widthCm: 40, depthCm: 40, heightCm: 20, rotationDeg: 0, params: { lamp: "pendant" }, light: { on: true, lumens, kelvin: 2700 } } as unknown as FurniturePlacement],
});

function pair(openAngleDeg: number, extra: Partial<DoorFeature> = {}) {
  const hall = night(mk("Hall", {}));
  const kitchen = lamp(night(mk("Kitchen", { xCm: 400 + T })), 3000);
  const d = door(hall, "east", 50, { openAngleDeg, ...extra });
  const rooms = reconcileSharedDoors([{ ...hall, features: [d] }, kitchen], "home", { edited: { roomId: hall.id, featureId: d.id } });
  return { rooms, hall: rooms[0], kitchen: rooms[1] };
}

describe("doorways into the next room", () => {
  it("a shut solid door lets nothing through; open, ajar and glazed doors do", () => {
    const h = mk("x", {});
    expect(doorTransmission(door(h, "east", 0, { openAngleDeg: 0 }))).toBe(0);
    expect(seeThrough(door(h, "east", 0, { openAngleDeg: 0 }))).toBe(false);
    expect(doorTransmission(door(h, "east", 0, { openAngleDeg: 90 }))).toBe(1);
    const ajar = doorTransmission(door(h, "east", 0, { openAngleDeg: 30 }));
    expect(ajar).toBeGreaterThan(0.1);
    expect(ajar).toBeLessThan(0.5);
    const glazed = door(h, "east", 0, { openAngleDeg: 0, glazing: "full" });
    expect(seeThrough(glazed)).toBe(true);
    expect(doorOpening(glazed).open).toBe(0);
    expect(doorTransmission(glazed)).toBeGreaterThan(0.2);
  });

  it("finds the room on the other side and its light", () => {
    const { rooms, hall } = pair(90);
    const ds = doorwaysOf(hall, rooms, null);
    expect(ds).toHaveLength(1);
    expect(ds[0].next.name).toBe("Kitchen");
    expect(ds[0].glow.luminance).toBeGreaterThan(5);
    expect(ds[0].glow.kelvin).toBeCloseTo(2700, -1);
    expect(doorwayBounce(hall, ds)).toBeGreaterThan(1);
  });

  it("a dark room next door adds no light", () => {
    const hall = night(mk("Hall", {}));
    const kitchen = night(mk("Kitchen", { xCm: 400 + T }));
    expect(roomGlow(kitchen, kitchen.lighting, null).luminance).toBe(0);
    void hall;
  });

  it("the open door brightens the floor near it on the light map, the shut door doesn't", () => {
    const open = pair(90);
    const shut = pair(0);
    const lux = (p: ReturnType<typeof pair>) => {
      const ds = doorwaysOf(p.hall, p.rooms, null);
      const glows = ds.filter((d) => d.transmission > 0).map((d) => ({ wall: d.feature.wall, rect: d.rect, luminance: d.glow.luminance, transmission: d.transmission }));
      return daylightField(p.hall, "overcast", glows, doorwayBounce(p.hall, ds)).at(360, 90, 0);
    };
    expect(lux(shut)).toBe(0);
    expect(lux(open)).toBeGreaterThan(2);
  });

  it("places the next room where it is in the house, from this room's point of view", () => {
    const a = mk("A", { xCm: 100, zCm: 50, rotationDeg: 90 });
    const b = mk("B", { xCm: 100, zCm: 50 + 400 + T, rotationDeg: 0 });
    const p = placeNextTo(a, b);
    // a's centre (plan) + the offset, turned into the house, lands on b's centre
    const ca = roomToHouse(a, a.lengthCm / 2, a.widthCm / 2);
    // house = turn(-rotation) of the local offset
    const th = (-a.house.rotationDeg * Math.PI) / 180;
    const hx = p.x * Math.cos(th) + p.z * Math.sin(th);
    const hz = -p.x * Math.sin(th) + p.z * Math.cos(th);
    const cb = roomToHouse(b, b.lengthCm / 2, b.widthCm / 2);
    expect(ca.x + hx).toBeCloseTo(cb.x, 5);
    expect(ca.z + hz).toBeCloseTo(cb.z, 5);
    expect(p.turnDeg).toBe(90);
  });

  it("uses the same time of day in the next room", () => {
    const { rooms, hall } = pair(90);
    const day = { ...hall, lighting: { ...hall.lighting, daylight: 1 } };
    const ds = doorwaysOf(day, rooms, daylightSetup(day, day.lighting, "overcast"));
    expect(ds[0].lighting.daylight).toBe(1);
  });
});
