import { describe, expect, it } from "vitest";
import { drapeAt, drapeRows, drapedBoxes, drapedByPiece, touching, type DrapedBox, type Hang } from "@/lib/drape";
import { createFeature } from "@/lib/defaults";
import { onWallPos, wallById } from "@/lib/geometry/wallPlace";
import { pleatGeometry } from "@/components/viewport/features/WindowDressing";
import type { FurnitureCategory, FurniturePlacement, RadiatorFeature, Room } from "@/lib/types";

const shell = { lengthCm: 400, widthCm: 350, ceilingHeightCm: 240 };
const radiator = { ...createFeature("radiator", "north", { ...shell, features: [] } as unknown as Room), offsetCm: 150, widthCm: 100 } as RadiatorFeature;
const room = (features: Room["features"], furniture: FurniturePlacement[] = []) => ({ ...shell, features, furniture }) as unknown as Room;
const piece = (category: FurnitureCategory, along: number, w: number, d: number, h: number, elevationCm = 0, off = 0) => {
  const at = onWallPos(wallById(room([]), "north")!, along, w, d + off * 2);
  return { id: category, category, widthCm: w, depthCm: d, heightCm: h, elevationCm, params: {}, ...at } as unknown as FurniturePlacement;
};
const TOP = 214;
const hang: Hang = { z: 9, foldCm: 5, top: TOP, bottom: 1 };

describe("what curtains go over", () => {
  it("a radiator, out to its front", () => {
    const [b] = drapedBoxes(room([radiator]), "north", TOP);
    expect(b).toMatchObject({ x0: 145, x1: 255, y1: 75 });
    expect(b.z1).toBeCloseTo(14.7);
    expect(drapedBoxes(room([radiator]), "south", TOP)).toEqual([]);
  });
  it("the cover, when it has one", () => {
    const cover = { style: "slatted" as const, color: "#fff", widthCm: 110, heightCm: 83, depthCm: 22 };
    expect(drapedBoxes(room([{ ...radiator, cover }]), "north", TOP)[0]).toMatchObject({ y1: 83, z1: 24 });
  });
  it("low furniture and what stands on it, but not a sofa, a lamp on the floor or a tall wardrobe", () => {
    const unit = piece("sideboard", 200, 120, 40, 75);
    const vase = piece("decoration", 200, 15, 15, 30, 75, 14);
    const found = drapedBoxes(room([], [vase, unit, piece("sofa", 200, 200, 60, 80), piece("lighting", 60, 30, 30, 150), piece("wardrobe", 340, 100, 60, 210)]), "north", TOP);
    expect(found.map((b) => b.y1)).toEqual([75, 105]);
  });
  it("hangs behind something that stands away from the wall", () => {
    expect(drapedBoxes(room([], [piece("sideboard", 200, 120, 40, 75, 0, 20)]), "north", TOP)).toEqual([]);
  });
  it("is measured from a separate pair of curtains too", () => {
    const [b] = drapedByPiece(room([radiator]), piece("curtains", 200, 180, 12, 220, 2));
    expect(b).toMatchObject({ x0: -55, x1: 55, y1: 73 });
  });
});

describe("how they fall", () => {
  const boxes = drapedBoxes(room([radiator]), "north", TOP);
  it("straight down at the rail and beside it, out in front of it and on down to the floor", () => {
    expect(drapeAt(boxes, hang, 200, 200)).toEqual({ out: 0, folds: 1 });
    expect(drapeAt(boxes, hang, 100, 40)).toEqual({ out: 0, folds: 1 });
    const front = drapeAt(boxes, hang, 200, 40).out;
    expect(hang.z + front).toBeGreaterThan(boxes[0].z1);
    expect(drapeAt(boxes, hang, 200, 2).out).toBe(front);
    const over = drapeAt(boxes, hang, 200, 82).out;
    expect(over).toBeGreaterThan(0);
    expect(over).toBeLessThan(front);
  });
  it("leaves curtains alone that end above it", () => {
    expect(touching(boxes, { ...hang, bottom: 90 })).toEqual([]);
    expect(touching(boxes, hang)).toHaveLength(1);
  });

  const deep: DrapedBox = { x0: 140, x1: 260, y0: 0, y1: 75, z0: 0, z1: 45 };
  for (const [name, b, width, depth] of [["radiator, drawn", boxes[0], 90, 4.8], ["radiator, open", boxes[0], 30, 7.8], ["sideboard", deep, 90, 4.8]] as const)
    it(`never goes through a ${name}`, () => {
      const h: Hang = { ...hang, foldCm: depth * 0.68 };
      const x = 170;
      const g = pleatGeometry(width, TOP - 1, 9, depth, { boxes: [b], hang: h, x });
      const p = g.attributes.position;
      const idx = g.index!;
      let inside = 0;
      // the corners and the middle of every little triangle
      for (let i = 0; i < idx.count; i += 3) {
        const v = [0, 1, 2].map((k) => idx.getX(i + k)).map((j) => [p.getX(j) + x, p.getY(j) + (TOP + 1) / 2, p.getZ(j) + h.z]);
        for (const q of [...v, v[0].map((_, k) => (v[0][k] + v[1][k] + v[2][k]) / 3)]) if (q[0] > b.x0 && q[0] < b.x1 && q[1] < b.y1 && q[2] < b.z1) inside++;
      }
      expect(inside).toBe(0);
      expect(p.count).toBeLessThan(6000);
      const rows = drapeRows([b], h);
      expect(rows[0]).toBe(TOP);
      expect(rows.at(-1)).toBe(1);
    });
});
