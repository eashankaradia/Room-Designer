import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { FRAMES, frameChoice, frameCm, frameDepthCm, framesFor, mostFrameCm, mountCm, setFrameDepth, setFrameDesign } from "../src/lib/furniture/frames";
import { mould } from "../src/components/viewport/furniture/frame/moulding";
import type { FurniturePlacement, ProceduralParams } from "../src/lib/types";

const room = createRoom("p", { ...DEFAULT_ROOM_INPUT });
const piece = (id: string, params: Partial<ProceduralParams> = {}): FurniturePlacement => {
  const p = placementFromPreset(PRESETS.find((x) => x.id === id)!, room);
  return { ...p, params: { ...p.params, ...params } };
};
const choose = (f: FurniturePlacement, design: Parameters<typeof setFrameDesign>[1]): FurniturePlacement => {
  const to = setFrameDesign(f, design);
  return { ...f, ...to.extra, params: { ...f.params, ...to.params } };
};

describe("frames", () => {
  it("keeps the thickness frames had before they had designs", () => {
    expect(frameCm(piece("mirror"))).toBe(4);
    expect(frameCm(piece("mirror", { shape: "round" }))).toBe(3);
    expect(frameCm(piece("mirror", { frameWidth: "none" }))).toBe(0);
    expect(frameCm(piece("art-print"))).toBeCloseTo(2.2);
    expect(frameCm(piece("art-print", { frameWidth: "wide" }))).toBeCloseTo(5.72);
    expect(frameCm(piece("art-canvas"))).toBe(0);
  });

  it("takes an exact thickness, as far as there is still something to look at", () => {
    const f = piece("mirror", { frameCm: 7.5 });
    expect(frameCm(f)).toBe(7.5);
    expect(frameCm(piece("mirror", { frameCm: 500 }))).toBe(mostFrameCm(f));
    expect(mostFrameCm(f) * 2).toBeLessThan(f.widthCm);
  });

  it("sets the depth where each kind of piece keeps it", () => {
    // its back stays on the wall, whichever wall that is
    const wall = { ...piece("mirror"), depthCm: 3, xCm: 200, zCm: 1.5, rotationDeg: 0 };
    expect(setFrameDepth(wall, 6).extra).toEqual({ depthCm: 6, xCm: 200, zCm: 3 });
    expect(setFrameDepth({ ...wall, xCm: 1.5, zCm: 200, rotationDeg: 270 }, 6).extra).toEqual({ depthCm: 6, xCm: 3, zCm: 200 });
    const leaning = piece("mirror-leaning", setFrameDepth(piece("mirror-leaning"), 6).params);
    expect(frameDepthCm(leaning)).toBe(6);
    expect(leaning.depthCm).toBe(25);
  });

  it("shows the design that was picked, for every kind of piece", () => {
    for (const id of ["mirror", "art-print", "art-canvas", "decor-photoFrame"]) {
      const f = piece(id);
      for (const d of framesFor(f)) if (!(id.startsWith("decor") && d.id === "floating")) expect(frameChoice(choose(f, d.id))).toBe(d.id);
    }
    expect(frameChoice(choose(piece("art-print"), "canvas"))).toBe("canvas");
    expect(frameChoice(choose(piece("art-canvas"), "box"))).toBe("box");
    expect(mountCm(choose(piece("art-print"), "canvas"))).toBe(0);
  });

  it("stays inside the piece's size, in every design and shape", () => {
    for (const d of FRAMES)
      for (const shape of ["rect", "round", "arch"] as const) {
        const box = new THREE.Box3();
        for (const r of mould(shape, 60, 90, d, 6, -2, 2, 0)) {
          const pos = r.geometry.getAttribute("position");
          expect(pos.count, d.id).toBeLessThan(60000);
          for (let i = 0; i < pos.count * 3; i++) if (!Number.isFinite(pos.array[i])) throw new Error(`${d.id} ${shape} has a hole in it`);
          const g = r.geometry.clone().rotateZ(r.turn);
          g.computeBoundingBox();
          box.union(g.boundingBox!);
        }
        expect(box.max.x, `${d.id} ${shape}`).toBeLessThan(30.05);
        expect(box.max.y, `${d.id} ${shape}`).toBeLessThan(45.05);
        expect(box.min.y, `${d.id} ${shape}`).toBeGreaterThan(-45.05);
        expect(box.max.z, `${d.id} ${shape}`).toBeLessThan(2.3);
        expect(box.max.x, `${d.id} ${shape}`).toBeGreaterThan(29);
      }
  });

  it("faces outwards", () => {
    for (const shape of ["rect", "round", "arch"] as const)
      for (const r of mould(shape, 60, 90, FRAMES[0], 6, -2, 2, 0)) {
        const n = r.geometry.getAttribute("normal");
        let z = 0;
        for (let i = 0; i < n.count; i++) z += n.getZ(i);
        expect(z).toBeGreaterThan(0);
      }
  });
});
