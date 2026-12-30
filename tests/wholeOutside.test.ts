import { describe, expect, it } from "vitest";
import { createFeature, createRoom } from "@/lib/defaults";
import { roomToHouse } from "@/lib/house";
import { houseBehind } from "@/lib/garden/outside";
import { hasMoreOutside, placesOutside, pointAcross, pointFromHouse, wholeView } from "@/lib/garden/wholeOutside";
import type { HousePlacement, Room } from "@/lib/types";

const make = (id: string, lengthCm: number, widthCm: number, house: Partial<HousePlacement>, extra: Partial<Room> = {}): Room => ({
  ...createRoom("p", { name: id, lengthCm, widthCm, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 10, floorMaterial: "lawn", wallColor: "#ffffff" } as Parameters<typeof createRoom>[1]),
  id,
  house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0, ...house },
  ...extra,
});
const living = make("living", 600, 500, {});
const back = make("back", 900, 700, { xCm: -100, zCm: -712, rotationDeg: 90 }, { kind: "garden" });
const front = make("front", 700, 400, { zCm: 512 }, { kind: "garden", boundaries: { north: { style: "house", heightCm: 240, color: "#fff" } } } as Partial<Room>);
const rooms = [living, back, front];
const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));

describe("everything outside as one place", () => {
  it("gathers every place, the open one first", () => {
    expect(placesOutside(front, rooms).map((r) => r.id)).toEqual(["front", "back"]);
    expect(hasMoreOutside(front, rooms)).toBe(true);
    expect(hasMoreOutside(front, [front])).toBe(false);
  });
  it("keeps the view still going from one place to another, whichever way they are turned", () => {
    const p: [number, number, number] = [3.2, 5, -7.1];
    near(pointAcross(back, front, pointAcross(front, back, p)), p);
    // the same spot of the house plan, reached both ways
    for (const place of [front, back]) {
      const h = roomToHouse(place, place.lengthCm / 2, place.widthCm / 2);
      near(pointFromHouse(place, [h.x / 100, 0, h.z / 100]), [0, 0, 0]);
    }
    near(pointAcross(front, back, pointFromHouse(front, [1, 2, 3])), pointFromHouse(back, [1, 2, 3]));
  });
  it("looks from the place's own side of the house", () => {
    expect(wholeView(front, rooms).dir[2]).toBeGreaterThan(0.5);
    // the back garden is turned a quarter: up the plan is one of its sides
    const v = wholeView(back, rooms);
    const from = v.target.map((t, i) => t + v.dir[i] * 20) as [number, number, number];
    const middle = pointFromHouse(back, [3, 0, 2.5]);
    const own = Math.hypot(from[0], from[2]);
    expect(Math.hypot(from[0] - middle[0], from[2] - middle[2])).toBeGreaterThan(own);
  });
  it("leaves a garden's house side to the house, unless it has a door only it knows of", () => {
    expect(houseBehind(front, "north", rooms)).toBe(true);
    expect(houseBehind(front, "south", rooms)).toBe(false);
    expect(houseBehind({ ...front, features: [createFeature("door", "north", front)] }, "north", rooms)).toBe(false);
  });
});
