import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { cameraFrame, cameraHolding, fitCamera, isZoomedIn, planPoint } from "../src/lib/planView";
import { moveRuler, newRuler, partInside, rulerEdges, rulerLength, rulerMarks, snapEnd } from "../src/lib/ruler";
import type { Room } from "../src/lib/types";

const frame = { x: -100, z: -100, w: 1000, h: 600 };
const phone = { w: 400, h: 800 };

describe("looking around the house plan", () => {
  it("starts with the whole plan, centred", () => {
    const c = fitCamera(frame, phone);
    expect(c).toEqual({ x: 400, z: 200, scale: 0.4 });
    expect(cameraFrame(c, phone)).toEqual({ x: -100, z: -800, w: 1000, h: 2000 });
  });

  it("keeps the spot under the fingers while zooming", () => {
    const at = { x: 120, y: 500 };
    const spot = planPoint(fitCamera(frame, phone), phone, at);
    const c = cameraHolding(spot, at, 1.2, frame, phone);
    const now = planPoint(c, phone, at);
    expect(now.x).toBeCloseTo(spot.x);
    expect(now.z).toBeCloseTo(spot.z);
    expect(isZoomedIn(c, frame, phone)).toBe(true);
  });

  it("stops at the whole plan, and can't be dragged away from it", () => {
    expect(cameraHolding({ x: 0, z: 0 }, { x: 200, y: 400 }, 0.01, frame, phone).scale).toBe(0.4);
    expect(cameraHolding({ x: 0, z: 0 }, { x: 9000, y: 400 }, 1, frame, phone).x).toBe(-100);
  });
});

describe("the ruler", () => {
  const room: Room = { ...createRoom("home", { name: "Kitchen", lengthCm: 400, widthCm: 300, ceilingHeightCm: 240, wallThicknessCm: 10 } as never), house: { xCm: 50, zCm: 20, rotationDeg: 90, level: 0 } };
  const edges = rulerEdges([room]);

  it("measures a turned room from wall to wall", () => {
    // turned a quarter, the 300 cm side runs across
    let r = { a: { x: 57, z: 200 }, b: { x: 200, z: 200 } };
    r = moveRuler(r, "a", { x: -4, z: 1 }, edges, 10);
    r = moveRuler(r, "b", { x: 146, z: 3 }, edges, 10);
    expect(r).toEqual({ a: { x: 50, z: 200 }, b: { x: 350, z: 200 } });
    expect(rulerLength(r)).toBe(300);
  });

  it("goes to a corner first, and stops on whole centimetres in the open", () => {
    expect(snapEnd({ x: 56, z: 26 }, { x: 200, z: 24 }, edges, 9)).toEqual({ x: 50, z: 20 });
    expect(snapEnd({ x: 180.4, z: 150.7 }, null, edges, 9)).toEqual({ x: 180, z: 151 });
  });

  it("keeps its length and angle when all of it moves", () => {
    const start = { a: { x: 100, z: 100 }, b: { x: 220, z: 150 } };
    const r = moveRuler(start, "body", { x: -47, z: 0.3 }, edges, 10);
    expect(r.a.x).toBe(50);
    expect(rulerLength(r)).toBeCloseTo(rulerLength(start));
  });

  it("goes exactly where it's dragged with snapping off", () => {
    expect(moveRuler({ a: { x: 60, z: 100 }, b: { x: 200, z: 100 } }, "a", { x: -7, z: 2 }, edges, 0).a).toEqual({ x: 53, z: 102 });
  });

  it("finds the stretch that is on screen", () => {
    const r = { a: { x: 0, z: 50 }, b: { x: 500, z: 50 } };
    expect(partInside(r, { x: 300, z: 0, w: 100, h: 100 })).toEqual({ a: { x: 300, z: 50 }, b: { x: 400, z: 50 } });
    expect(partInside(r, { x: 300, z: 200, w: 100, h: 100 })).toBe(r);
  });

  it("starts a round length and keeps its numbers readable at any zoom", () => {
    expect(rulerLength(newRuler({ x: 10.2, z: 5 }, 1130))).toBe(500);
    for (const scale of [0.05, 0.2, 0.4, 1, 3, 5]) {
      const { mark, number } = rulerMarks(scale);
      expect(mark * scale).toBeGreaterThanOrEqual(5);
      expect(number * scale).toBeGreaterThanOrEqual(36);
      expect(number % mark).toBe(0);
    }
  });
});
