import { describe, expect, it } from "vitest";
import type { AreaOutline, FurniturePlacement } from "@/lib/types";
import { areaOfCm2, areaPolygon, bowSide, curveLength, cutShape, edgeOfCm, inArea, inset, outlineInPlan, placedOutline, polygonAreaCm2, pushSide, removePoint, setSideLength, sideLength, snapToShapes, splitSide, validArea } from "@/lib/geometry/areaShape";
import { cornerAngle, setCornerAngle } from "@/lib/geometry/shape";

const area = (o?: AreaOutline, extra: Partial<FurniturePlacement> = {}) =>
  ({ xCm: 0, zCm: 0, widthCm: 400, depthCm: 300, rotationDeg: 0, ...extra, params: { area: "plain", ...(o ? { outline: o } : {}), ...extra.params } }) as FurniturePlacement;
const pts = (...list: number[][]): AreaOutline => ({ points: list.map(([xCm, zCm]) => ({ xCm, zCm })) });
const L = pts([0, 0], [400, 0], [400, 100], [150, 100], [150, 300], [0, 300]);
const laid = (o: AreaOutline, rotationDeg = 0) => {
  const p = area(undefined, { rotationDeg });
  return { ...p, ...placedOutline(p, o) } as FurniturePlacement;
};

describe("garden areas drawn to their own shape", () => {
  it("leaves plain and round areas as they were", () => {
    expect(areaPolygon(area())).toEqual([{ x: -200, z: -150 }, { x: 200, z: -150 }, { x: 200, z: 150 }, { x: -200, z: 150 }]);
    expect(areaOfCm2(area(undefined, { params: { shape: "round" } }))).toBeCloseTo(Math.PI * 200 * 150, 3);
  });

  it("measures an L exactly", () => {
    const p = laid(L);
    expect([p.widthCm, p.depthCm, p.xCm, p.zCm]).toEqual([400, 300, 200, 150]);
    expect(areaOfCm2(p)).toBeCloseTo(400 * 100 + 150 * 200, 3);
    expect(edgeOfCm(p)).toBeCloseTo(1400, 3);
    expect(inArea(p, 100, 250)).toBe(true);
    expect(inArea(p, 300, 250)).toBe(false);
  });

  it("keeps its points where they were put, turned or not, however often it is edited", () => {
    for (const deg of [0, 30, 137]) {
      let p = laid(L, deg);
      for (let i = 0; i < 20; i++) p = { ...p, ...placedOutline(p, outlineInPlan(p)) } as FurniturePlacement;
      outlineInPlan(p).points.forEach((q, i) => {
        expect(Math.abs(q.xCm - L.points[i].xCm)).toBeLessThan(0.1);
        expect(Math.abs(q.zCm - L.points[i].zCm)).toBeLessThan(0.1);
      });
    }
  });

  it("stretches with the piece", () => {
    const p = { ...laid(L), widthCm: 800 };
    expect(areaOfCm2(p)).toBeCloseTo(2 * 70000, 1);
    expect(sideLength(outlineInPlan(p), 0)).toBeCloseTo(800, 1);
  });

  it("bows a side into a true arc", () => {
    const o = bowSide(pts([0, 0], [200, 0], [200, 100], [0, 100]), 0, 100);
    const p = laid(o);
    expect(p.depthCm).toBeCloseTo(200, 1);
    expect(areaOfCm2(p) / (20000 + (Math.PI * 100 * 100) / 2)).toBeCloseTo(1, 2);
    expect(curveLength(o, 0) / (Math.PI * 100)).toBeCloseTo(1, 2);
    const inwards = laid(bowSide(pts([0, 0], [200, 0], [200, 100], [0, 100]), 0, -40));
    expect(areaOfCm2(inwards)).toBeLessThan(20000);
    // a corner added on the arc leaves its line where it was
    expect(polygonAreaCm2(areaPolygon(laid(splitSide(o, 0)))) / areaOfCm2(p)).toBeCloseTo(1, 2);
  });

  it("adds, moves and removes corners, and types lengths", () => {
    const sq = pts([0, 0], [400, 0], [400, 300], [0, 300]);
    const more = splitSide(sq, 0, 120);
    expect(more.points[1]).toMatchObject({ xCm: 120, zCm: 0 });
    expect(removePoint(more, 1).points).toEqual(sq.points);
    expect(removePoint(pts([0, 0], [9, 0], [9, 9]), 0).points).toHaveLength(3);
    expect(sideLength(setSideLength(sq, 0, 525), 0)).toBeCloseTo(525, 1);
    expect(polygonAreaCm2(areaPolygon(laid(pushSide(sq, 0, -50))))).toBeCloseTo(400 * 350, 0);
  });

  it("makes a path of even width, bends and all", () => {
    const path: AreaOutline = { ...pts([0, 0], [400, 0], [400, 300]), pathCm: 100 };
    expect(areaOfCm2(laid(path))).toBeCloseTo(450 * 100 + 250 * 100, 0);
    const curved: AreaOutline = { ...pts([0, 0], [200, 80], [400, 0], [600, 80]), pathCm: 90, smooth: true };
    expect(validArea(curved)).toBe(true);
    expect(areaOfCm2(laid(curved)) / 90).toBeGreaterThan(630);
    expect(areaOfCm2(laid(curved)) / 90).toBeLessThan(720);
  });

  it("refuses outlines that cross themselves", () => {
    expect(validArea(L)).toBe(true);
    expect(validArea(pts([0, 0], [100, 100], [100, 0], [0, 100]))).toBe(false);
    expect(validArea({ ...pts([0, 0], [300, 0], [300, 200], [150, 200], [150, -200]), pathCm: 60 })).toBe(false);
  });

  it("cuts into convex pieces that cover it exactly, less what stands on it", () => {
    const sum = (parts: ReturnType<typeof cutShape>) => parts.reduce((n, q) => n + polygonAreaCm2(q), 0);
    const p = laid(bowSide(L, 1, 60), 20);
    expect(sum(cutShape(areaPolygon(p)))).toBeCloseTo(areaOfCm2(p), 0);
    const sq = areaPolygon(area());
    expect(sum(cutShape(sq, [[{ x: -50, z: -200 }, { x: 50, z: -200 }, { x: 50, z: 0 }, { x: -50, z: 0 }]]))).toBeCloseTo(120000 - 15000, 0);
  });

  it("draws a bed's soil in from its edging", () => {
    expect(polygonAreaCm2(inset(areaPolygon(area()), 10))).toBeCloseTo(380 * 280, 0);
    expect(polygonAreaCm2(inset(areaPolygon(laid(L)), 10))).toBeCloseTo(70000 - 1400 * 10 + 400, -1);
    expect(inset(areaPolygon(area(undefined, { widthCm: 15 })), 10)).toEqual([]);
  });

  it("snaps to corners before sides, and to nothing far off", () => {
    const sq = areaPolygon(area());
    expect(snapToShapes({ xCm: 195, zCm: 146 }, [sq], 12)).toEqual({ xCm: 200, zCm: 150 });
    expect(snapToShapes({ xCm: 195, zCm: 20 }, [sq], 12)).toEqual({ xCm: 200, zCm: 20 });
    expect(snapToShapes({ xCm: 101, zCm: 21 }, [sq], 12, { xCm: 100, zCm: 20 })).toEqual({ xCm: 100, zCm: 20 });
    // along a side it keeps to the grid
    expect(snapToShapes({ xCm: 196.3, zCm: 21.2 }, [sq], 12, { xCm: 195, zCm: 20 })).toEqual({ xCm: 200, zCm: 20 });
  });
});

describe("corner angles", () => {
  it("reads and sets the inside angle, keeping the next side's length", () => {
    expect(L.points.map((_, i) => Math.round(cornerAngle(L.points, i)))).toEqual([90, 90, 90, 270, 90, 90]);
    const sq = pts([0, 0], [400, 0], [400, 300], [0, 300]);
    const out = setCornerAngle(sq.points, 1, 110);
    expect(cornerAngle(out, 1)).toBeCloseTo(110, 1);
    expect(sideLength({ points: out }, 1)).toBeCloseTo(300, 1);
  });
});
