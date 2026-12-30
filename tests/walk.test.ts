import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { footprintParts } from "../src/lib/geometry/furniture";
import { pointInPolygon } from "../src/lib/geometry/shape";
import { inTheWay } from "../src/lib/people/floor";
import type { FurniturePlacement, Room } from "../src/lib/types";
import { seatView } from "../src/lib/views";
import { SIGHT, buried, headingTo, inSight, seatOfView, seatToTake, sitPlaces, startSpot, step, turnBetween, walkFloor, walkLens } from "../src/lib/walk";

const room = (furniture: FurniturePlacement[] = [], size: Partial<Room> = {}): Room => ({ ...createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Lounge", lengthCm: 500, widthCm: 400 }), ...size, furniture });
const piece = (id: string, xCm: number, zCm: number, more: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), id: more.id ?? id, xCm, zCm, ...more });
const onSomething = (r: Room, p: { x: number; z: number }) => r.furniture.some((f) => inTheWay(f) && footprintParts(f).some((s) => pointInPolygon(s, p)));

describe("starting a walk", () => {
  it("starts on clear floor even with furniture in the middle of the room", () => {
    const r = room([piece("dining-rect", 250, 200), piece("sofa-3", 250, 350, { rotationDeg: 180 }), piece("rug-large", 250, 200)]);
    const s = startSpot(r)!;
    expect(onSomething(r, s)).toBe(false);
    expect(walkFloor(r).free(s)).toBe(true);
    expect(s.x).toBeGreaterThan(19);
    expect(s.x).toBeLessThan(481);
  });

  it("finds the one gap in a packed room, and says so when there is none", () => {
    const big = (id: string, x: number, w: number) => piece("dining-rect", x, 200, { id, widthCm: w, depthCm: 400, rotationDeg: 0 });
    const packed = room([big("a", 210, 420), big("b", 485, 30)]);
    const s = startSpot(packed)!;
    expect(s.x).toBeGreaterThan(420);
    expect(s.x).toBeLessThan(470);
    expect(startSpot(room([big("a", 250, 500)]))).toBeNull();
  });

  it("doesn't start on top of somebody", () => {
    const empty = startSpot(room())!;
    const s = startSpot(room([piece("person-girl", empty.x, empty.z)]))!;
    expect(Math.hypot(s.x - empty.x, s.z - empty.z)).toBeGreaterThan(40);
  });
});

describe("walking", () => {
  it("goes round furniture, not through it, and stays in the room", () => {
    const r = room([piece("dining-rect", 250, 200)]);
    const floor = walkFloor(r);
    let p = { x: 60, z: 210 };
    for (let i = 0; i < 80; i++) {
      p = step(r, floor, p, 14, 0);
      expect(onSomething(r, p)).toBe(false);
    }
    expect(p.x).toBeLessThan(481);
  });

  it("can always walk away from somewhere nobody can stand", () => {
    const r = room();
    const p = step(r, walkFloor(r), { x: 5, z: 200 }, 60, 0);
    expect(p.x).toBeGreaterThan(50);
  });
});

describe("sitting", () => {
  const sofa = piece("sofa-3", 250, 350, { rotationDeg: 180 });
  const chair = piece("armchair", 60, 80, { rotationDeg: 0 });
  const r = room([sofa, chair]);
  const places = sitPlaces(r, walkFloor(r), 160);

  it("puts your eyes above the seat, facing the way it faces, and gives you floor to stand on after", () => {
    const s = places.find((p) => p.seat.pieceId === "sofa-3")!;
    expect(s.eye.y).toBeGreaterThan(105);
    expect(s.eye.y).toBeLessThan(130);
    expect(Math.abs(turnBetween(s.heading, 0))).toBeLessThan(0.01);
    expect(walkFloor(r).free(s.stand)).toBe(true);
    // someone shorter sits lower
    expect(sitPlaces(r, walkFloor(r), 130)[0].eye.y).toBeLessThan(places[0].eye.y);
  });

  it("takes the seat in front of you before one as near behind you", () => {
    const at = { x: 155, z: 215 };
    expect(seatToTake(places, at, headingTo(at, { x: 60, z: 80 }))!.seat.pieceId).toBe("armchair");
    expect(seatToTake(places, at, headingTo(at, { x: 250, z: 350 }))!.seat.pieceId).toBe("sofa-3");
    expect(seatToTake([], at, 0)).toBeNull();
  });

  it("leaves out seats that are taken", () => {
    const s = places[0].seat;
    const taken = room([sofa, chair, piece("person-girl", s.xCm, s.zCm, { params: { pose: "sit" } })]);
    expect(sitPlaces(taken, walkFloor(taken), 160)).toHaveLength(places.length - 1);
  });

  it("knows a view taken from a seat", () => {
    const v = seatView(r, places[1].seat);
    const eye = { x: v.position[0] * 100 + 250, y: v.position[1] * 100, z: v.position[2] * 100 + 200 };
    expect(seatOfView(r, places, eye)?.seat).toEqual(places[1].seat);
    expect(seatOfView(r, places, { ...eye, y: 160 })).toBeNull();
  });

  it("notices a view from inside a wardrobe", () => {
    const w = room([piece("sofa-3", 100, 100, { heightCm: 210 })]);
    expect(buried(w, { x: 100, z: 100, y: 160 })).toBe(true);
    expect(buried(w, { x: 100, z: 300, y: 160 })).toBe(false);
  });
});

it("sees about 200 degrees across and 130 up and down", () => {
  expect(inSight(95, 0)).toBe(true);
  expect(inSight(-105, 0)).toBe(false);
  expect(inSight(0, 58)).toBe(true);
  expect(inSight(0, 65)).toBe(false);
  expect(inSight(0, -65)).toBe(true);
  expect(inSight(90, 50)).toBe(false);
  expect(SIGHT.side).toBe(100);
});

describe("the lens of a walk", () => {
  const across = (aspect: number) => (2 * Math.atan(Math.tan((walkLens(aspect) * Math.PI) / 360) * aspect) * 180) / Math.PI;
  it("stays as it was on a phone held upright", () => expect(walkLens(390 / 780)).toBe(70));
  it("doesn't stretch what is near the edges of a wide screen", () => {
    expect(across(16 / 9)).toBeCloseTo(84, 0);
    expect(across(4 / 3)).toBeLessThan(85);
  });
  it("still shows a good part of the room from top to bottom on a very wide one", () => expect(walkLens(4)).toBe(50));
});
