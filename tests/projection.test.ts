import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { putOn } from "../src/lib/furniture/placeOn";
import { aimAt, inTheWay, isProjector, pictureParts, pictureSize, projectionOf, stepInches, wallsInReach } from "../src/lib/furniture/projection";
import { glowOf, isOn, switched } from "../src/lib/furniture/switches";
import { emittersOf } from "../src/lib/lightMap";
import { changeRoom, roomControls } from "../src/lib/roomControls";
import type { ArchitecturalFeature, FurniturePlacement, Room } from "../src/lib/types";

const room: Room = { ...createRoom("p", DEFAULT_ROOM_INPUT), lengthCm: 500, widthCm: 400, ceilingHeightCm: 240, features: [], furniture: [] };
const piece = (id: string, over: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room), id, elevationCm: 0, rotationDeg: 0, ...over });
const beamer = (over: Partial<FurniturePlacement> = {}) => piece("decor-portableProjector", { xCm: 250, zCm: 50, elevationCm: 60, ...over });
const sized = (p: FurniturePlacement, pictureInches: number) => ({ ...p, params: { ...p.params, pictureInches } });

describe("a projector's picture", () => {
  it("lands on the wall in front of it, straight ahead", () => {
    const t = projectionOf(room, beamer())!;
    expect(t.wall.id).toBe("south");
    expect((t.rect.x0 + t.rect.x1) / 2).toBeCloseTo(250);
    expect(projectionOf(room, beamer({ xCm: 60, zCm: 200, rotationDeg: 270 }))!.wall.id).toBe("east");
    expect((t.rect.x1 - t.rect.x0) / (t.rect.y1 - t.rect.y0)).toBeCloseTo(16 / 9);
  });

  it("is bigger from further away, until a size is chosen", () => {
    const [near, far] = [projectionOf(room, beamer({ zCm: 220 }))!, projectionOf(room, beamer({ zCm: 100 }))!];
    expect(far.inches).toBeGreaterThan(near.inches);
    expect(projectionOf(room, sized(beamer({ zCm: 220 }), 90))!.inches).toBe(90);
    expect(pictureSize(100).w).toBeCloseTo(221.4, 1);
  });

  it("never runs off the wall, however big it is asked to be", () => {
    for (const xCm of [20, 250, 480]) {
      const t = projectionOf(room, sized(beamer({ xCm }), 400))!;
      expect(t.inches).toBe(t.maxInches);
      expect(t.rect.x0).toBeGreaterThan(0);
      expect(t.rect.x1).toBeLessThan(500);
      expect(t.rect.y0).toBeGreaterThan(0);
      expect(t.rect.y1).toBeLessThan(240);
    }
  });

  it("goes up and down in tens of inches", () => {
    const t = projectionOf(room, sized(beamer(), 73))!;
    expect([stepInches(t, 1), stepInches(t, -1)]).toEqual([80, 70]);
    const u = projectionOf(room, sized(beamer(), 80))!;
    expect([stepInches(u, 1), stepInches(u, -1)]).toEqual([90, 70]);
    expect(stepInches({ ...u, inches: u.maxInches }, 1)).toBe(u.maxInches);
    expect(stepInches({ ...u, inches: 20 }, -1)).toBe(20);
  });

  it("can be turned to any wall it can see", () => {
    expect(wallsInReach(room, beamer()).sort()).toEqual(["east", "north", "south", "west"]);
    for (const id of ["north", "east", "south", "west"]) expect(projectionOf(room, beamer({ rotationDeg: aimAt(room, beamer(), id)! }))!.wall.id).toBe(id);
  });

  it("isn't drawn over a window", () => {
    const window = { id: "w", type: "window", wall: "south", offsetCm: 200, widthCm: 100, elevationCm: 90, heightCm: 100, label: "Window 1" } as unknown as ArchitecturalFeature;
    const t = projectionOf(room, sized(beamer(), 90))!;
    const area = (rs: Array<{ x0: number; x1: number; y0: number; y1: number }>) => rs.reduce((n, r) => n + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
    const hidden = 100 * (Math.min(190, t.rect.y1) - Math.max(90, t.rect.y0));
    expect(area([t.rect]) - area(pictureParts({ features: [window] }, t))).toBeCloseTo(hidden);
    expect(inTheWay({ furniture: [], features: [window] }, beamer(), t)).toEqual(["Window 1"]);
  });

  it("says what is in its way, and not what it stands on", () => {
    const p = beamer({ elevationCm: 45, zCm: 60 });
    const table = piece("coffee-rect", { xCm: 250, zCm: 60, heightCm: 45 });
    const robe = piece(PRESETS.find((x) => x.category === "wardrobe")!.id, { xCm: 250, zCm: 360, rotationDeg: 180 });
    const t = projectionOf(room, p)!;
    expect(inTheWay({ furniture: [p, table], features: [] }, p, t)).toEqual([]);
    expect(inTheWay({ furniture: [p, table, robe], features: [] }, p, t)).toEqual(["the wardrobe"]);
    const bed = piece(PRESETS.find((x) => x.category === "bed")!.id, { xCm: 250, zCm: 220 });
    expect(inTheWay({ furniture: [p, bed], features: [] }, beamer({ elevationCm: 90 }), t)).toEqual([]);
    expect(inTheWay({ furniture: [p, { ...robe, xCm: 60, zCm: 60 }], features: [] }, p, t)).toEqual([]);
  });
});

describe("a projector in the room", () => {
  it("shines across the room from what it is put on, even something facing the near wall", () => {
    const desk = piece("desk", { xCm: 250, zCm: 40, rotationDeg: 180 });
    const p = { ...beamer(), ...putOn(beamer({ xCm: 100, zCm: 300 }), desk, { ...room, furniture: [desk] }) };
    expect(p.elevationCm).toBeCloseTo(desk.heightCm, 0);
    expect(projectionOf(room, p)!.wall.id).toBe("south");
  });

  it("lights the room from its picture when on, and not when off", () => {
    const p = beamer();
    expect(isProjector(p) && isOn(p)).toBe(true);
    expect(isOn(piece("decor-projector"))).toBe(false);
    const [e] = emittersOf({ ...room, furniture: [p] }, room.lighting);
    expect(e.z).toBeCloseTo(398, 0);
    expect(e.x).toBeCloseTo(250, 0);
    expect(emittersOf({ ...room, furniture: [{ ...p, params: switched(p, false) }] }, room.lighting)).toEqual([]);
    const turned = beamer({ xCm: 60, zCm: 200, rotationDeg: 270 });
    expect(emittersOf({ ...room, furniture: [turned] }, room.lighting)[0].x).toBeCloseTo(498, 0);
    expect(glowOf(turned, room)!.kind).toBe("panel");
  });

  it("goes on and off with the room's screens", () => {
    const r = { ...room, furniture: [beamer()] };
    expect(roomControls(r).screens).toEqual({ count: 1, on: 1 });
    expect(roomControls(changeRoom(r, { screensOn: false })).screens.on).toBe(0);
  });
});
