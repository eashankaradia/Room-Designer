import { describe, expect, it } from "vitest";
import { areaRoundHouse } from "../src/lib/garden/ground";
import { beforeAll as comesBefore } from "../src/lib/garden/outside";
import type { Room } from "../src/lib/types";
import { signedArea2 } from "../src/lib/geometry/shape";

describe("a patio laid across where the house stands", () => {
  const base = { projectId: "home", wallThicknessCm: 12, ceilingHeightCm: 240 };
  // the bay's outer walls cover 0..138 across and 123..494 down of the garden
  const kitchen = { ...base, id: "k", lengthCm: 400, widthCm: 347, house: { xCm: 726 - 400, zCm: 135, rotationDeg: 0, level: 0 } } as unknown as Room;
  const garden = { ...base, id: "g", kind: "garden", lengthCm: 900, widthCm: 800, house: { xCm: 600, zCm: 0, rotationDeg: 0, level: 0 } } as unknown as Room;
  const patio = (xCm: number, zCm: number, widthCm: number, depthCm: number, rotationDeg = 0) => ({ xCm, zCm, widthCm, depthCm, rotationDeg });
  const area = (p: ReturnType<typeof patio>, g = garden, k = kitchen) => {
    const left = areaRoundHouse(p, g, [g, k]);
    return left && Math.round(left.reduce((n, pts) => n + Math.abs(signedArea2(pts)) / 2, 0));
  };

  it("goes round the house", () => {
    expect(area(patio(111, 267, 182, 500))).toBe(182 * 500 - 118 * 371);
    // the same patio turned a quarter
    expect(area(patio(111, 267, 500, 182, 90))).toBe(182 * 500 - 118 * 371);
  });
  it("is left whole clear of the house, or all under it", () => {
    expect(area(patio(500, 400, 300, 300))).toBeNull();
    expect(area(patio(60, 300, 40, 40))).toBeNull();
    expect(area(patio(111, 267, 182, 500), garden, { ...kitchen, house: { ...kitchen.house, level: 1 } })).toBeNull();
  });
});

describe("looking into a room from outside", () => {
  const room = { edge: [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: 400 }, { x: 0, z: 400 }], floor: 0, top: 240 };
  it("leaves out a room between you and the window", () => {
    expect(comesBefore(room, { x: -500, y: 300, z: 200 }, [{ x: 800, y: 110, z: 200 }])).toBe(true);
    // over its roof, or past its side, it isn't in between
    expect(comesBefore(room, { x: -500, y: 2000, z: 200 }, [{ x: 800, y: 500, z: 200 }])).toBe(false);
    expect(comesBefore(room, { x: -500, y: 300, z: 900 }, [{ x: 800, y: 110, z: 900 }])).toBe(false);
  });
});
