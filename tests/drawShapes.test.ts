import { describe, expect, it } from "vitest";
import { doorBetween } from "../src/lib/connections";
import { createRoom } from "../src/lib/defaults";
import { boxCorners, roomFromCorners, stopsFor, type Box, type Corner } from "../src/lib/drawRoom";
import { addCorner, boundsOf, DRAW_SHAPES, fitAround, inOrder, isRoomOutline, mirrored, pullCorner, pullSide, setSide, shapeInBox, slideRoom, turned } from "../src/lib/drawShapes";
import { signedArea2 } from "../src/lib/geometry/shape";
import { overlappingRooms } from "../src/lib/house";
import type { HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, house: Partial<HousePlacement> = {}, size = { lengthCm: 400, widthCm: 300 }, wallThicknessCm = 12): Room => ({
  ...createRoom("home", { name, ...size, ceilingHeightCm: 250, wallThicknessCm, skirtingHeightCm: 12, floorMaterial: "natural-oak", wallColor: "#fff" }),
  id: name,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
});
const box = (x0: number, z0: number, x1: number, z1: number): Box => ({ x0, z0, x1, z1 });
const list = (c: Corner[]) => c.map((p) => [p.xCm, p.zCm]);
const area = (c: Corner[]) => signedArea2(c.map((p) => ({ x: p.xCm, z: p.zCm }))) / 2;
const kitchen = mk("Kitchen");
const stops = stopsFor([kitchen], 0, 12);

describe("shapes to drag out", () => {
  it("fills the dragged box with a sound clockwise outline, however it's turned", () => {
    for (const { id } of DRAW_SHAPES)
      for (const b of [box(412, 0, 812, 303), box(-50.5, 20, 49.5, 120)]) {
        let c = shapeInBox(id, b);
        expect(boundsOf(c)).toEqual(b);
        for (let i = 0; i < 4; i++) {
          expect(isRoomOutline(c)).toBe(true);
          expect(area(c)).toBeGreaterThan(0);
          expect(area(mirrored(c))).toBeCloseTo(area(c));
          c = turned(c);
        }
        expect(boundsOf(c)).toEqual(b);
      }
  });
});

describe("changing the outline", () => {
  const plain = boxCorners(box(412, 0, 812, 300));

  it("makes an L by adding a corner and pulling half the wall", () => {
    const split = addCorner(plain, 1);
    const { corners } = pullSide(split, 1, { x: 148, z: 9 }, stops, 14);
    expect(list(corners)).toEqual([[412, 0], [962, 0], [962, 150], [812, 150], [812, 300], [412, 300]]);
    // and pushing it back makes a plain box again
    expect(list(inOrder(pullSide(corners, 1, { x: -146, z: 0 }, stops, 14).corners))).toEqual(list(plain));
  });

  it("catches a pulled wall on the room next door", () => {
    const away = boxCorners(box(450, 0, 812, 300));
    const { corners, guides } = pullSide(away, 3, { x: -30, z: 0 }, stops, 14);
    expect(boundsOf(corners).x0).toBe(412);
    expect(guides).toEqual([{ x: 412 }]);
    expect(boundsOf(pullSide(away, 3, { x: -30, z: 0 }, stops, 0).corners).x0).toBe(420);
  });

  it("moves one corner for a slanted wall, and squares it up again", () => {
    const slant = pullCorner(plain, 2, { x: -101, z: 3 }, stops, 14).corners;
    expect(list(slant)[2]).toEqual([712, 300]);
    expect(isRoomOutline(slant)).toBe(true);
    expect(list(pullCorner(slant, 2, { x: 95, z: 0 }, stops, 14).corners)).toEqual(list(plain));
  });

  it("types a length without pulling the room off its neighbour", () => {
    expect(boundsOf(setSide(plain, 0, 350, stops))).toEqual(box(412, 0, 762, 300));
    const left = boxCorners(box(-312, 0, -12, 300));
    expect(boundsOf(setSide(left, 0, 350, stops))).toEqual(box(-362, 0, -12, 300));
    expect(boundsOf(setSide(left, 2, 350, stops))).toEqual(box(-362, 0, -12, 300));
  });

  it("changes one part of an L and keeps every corner square", () => {
    const L = shapeInBox("L", box(412, 0, 812, 300));
    const longer = setSide(L, 1, 200, stops);
    expect(list(longer)).toEqual([[412, 0], [812, 0], [812, 200], [612, 200], [612, 300], [412, 300]]);
  });

  it("slides the whole room up against another", () => {
    const { corners } = slideRoom(shapeInBox("L", box(600, 40, 900, 340)), { x: -180, z: -33 }, stops, 14);
    expect(boundsOf(corners)).toEqual(box(412, 0, 712, 300));
  });

  it("knows when walls cross or pinch the room shut", () => {
    const U = shapeInBox("U", box(0, 0, 400, 300));
    expect(isRoomOutline(pullSide(U, 2, { x: 0, z: 150 }, [], 14).corners)).toBe(false);
    expect(isRoomOutline(pullSide(U, 2, { x: 0, z: 200 }, [], 14).corners)).toBe(false);
    expect(isRoomOutline(pullSide(U, 2, { x: 0, z: 60 }, [], 14).corners)).toBe(true);
  });
});

describe("fitting round other rooms", () => {
  const fit = (c: Corner[], rooms: Room[]) => fitAround(c, rooms, 0, 12);

  it("turns a box dragged over a room's corner into an L one wall away from it", () => {
    const c = fit(boxCorners(box(200, 100, 700, 600)), [kitchen])!;
    expect(list(c)).toHaveLength(6);
    expect(c).toContainEqual({ xCm: 412, zCm: 312 });
    const room = roomFromCorners("home", "New", c, 0, [kitchen]);
    expect(overlappingRooms([kitchen, room])).toEqual([]);
    expect(doorBetween(room, kitchen)).not.toBeNull();
  });

  it("goes round thicker walls, turned rooms and several rooms at once", () => {
    const thick = mk("Thick", { rotationDeg: 90 }, undefined, 30); // 300 across, 400 down
    expect(fit(boxCorners(box(100, 200, 600, 700)), [thick])).toContainEqual({ xCm: 330, zCm: 430 });
    const study = mk("Study", { xCm: 600 });
    const T = fit(boxCorners(box(0, 150, 1000, 600)), [kitchen, study])!;
    expect(T).toHaveLength(8);
    expect(boundsOf(T)).toEqual(box(0, 150, 1000, 600));
  });

  it("drops slivers, and gives up on a room in the middle or no room left", () => {
    expect(boundsOf(fit(boxCorners(box(-30, 200, 400, 600)), [kitchen])!)).toEqual(box(-30, 312, 400, 600));
    expect(fit(boxCorners(box(-200, -200, 700, 700)), [kitchen])).toBeNull();
    expect(fit(boxCorners(box(20, 20, 300, 200)), [kitchen])).toBeNull();
    const slant = boxCorners(box(200, 100, 700, 600)).map((c, i) => (i === 2 ? { xCm: 750, zCm: 650 } : c));
    expect(fit(slant, [kitchen])).toBeNull();
  });
});
