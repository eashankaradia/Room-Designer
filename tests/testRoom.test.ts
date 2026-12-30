import { describe, expect, it } from "vitest";
import { CATEGORY_ORDER } from "@/lib/furniture/catalog";
import { footprint } from "@/lib/geometry/furniture";
import { TEST_ROOMS, testHome } from "@/lib/testRoom/rooms";
import type { FurnitureCategory } from "@/lib/types";

const { rooms } = testHome();

describe("the test room", () => {
  it("has every main kind of piece", () => {
    const there = new Set(rooms.flatMap((r) => r.furniture.map((f) => f.category)));
    // the garden and garage have pages of their own (/plants-preview); these are worked out from other things
    const elsewhere = new Set<FurnitureCategory>(["garden", "gardenArea", "gardenWall", "car", "garageStorage", "staircase", "tvPanel", "other", "doormat", "bin", "officeChair", "laptop", "kitchenTall", "cushion", "curtains"]);
    expect(CATEGORY_ORDER.filter((c) => !there.has(c) && !elsewhere.has(c))).toEqual([]);
  });

  it.each(rooms.map((r) => [r.name, r] as const))("%s: everything is inside the room and nothing floats", (_, room) => {
    for (const f of room.furniture) {
      for (const p of footprint(f)) {
        expect(p.x, `${f.name} past the west or east wall`).toBeGreaterThan(-1);
        expect(p.x, `${f.name} past the west or east wall`).toBeLessThan(room.lengthCm + 1);
        expect(p.z, `${f.name} past the north or south wall`).toBeGreaterThan(-1);
        expect(p.z, `${f.name} past the north or south wall`).toBeLessThan(room.widthCm + 1);
      }
      expect(f.elevationCm + f.heightCm, f.name).toBeLessThanOrEqual(room.ceilingHeightCm + 0.01);
      expect(Number.isFinite(f.elevationCm), f.name).toBe(true);
    }
  });

  it("has two views of each room", () => {
    expect(rooms.every((r) => r.views.length === 2)).toBe(true);
    expect(new Set(TEST_ROOMS.map((r) => r.id)).size).toBe(TEST_ROOMS.length);
  });
});
