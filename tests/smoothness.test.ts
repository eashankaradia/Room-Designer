import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { overallProgress } from "../src/components/viewport/progress";
import { planPicture, planeKey } from "../src/components/viewport/mirrorPlan";
import { MAX_IMAGES, imagesEach, mirrorCount, mirrorGlow } from "../src/lib/mirrorGlow";
import type { FurniturePlacement, Room } from "../src/lib/types";
import { DEFAULT_ROOM_INPUT, createRoom } from "../src/lib/defaults";

const files = { active: false, loaded: 0, total: 0 };
const view = { stage: "ready" as const, mirrorsPending: 0, mirrorsTotal: 0, shaders: null, renderFrames: null };

describe("loading percentage", () => {
  it("shows while a change to the room is being got ready, and only then", () => {
    expect(overallProgress(view, files)).toBeNull();
    expect(overallProgress({ ...view, shaders: 0 }, files)).toEqual({ pct: 0, label: "Rendering" });
    expect(overallProgress({ ...view, shaders: 0.42 }, files)).toEqual({ pct: 42, label: "Rendering" });
    // the picture isn't there yet
    expect(overallProgress({ ...view, shaders: 1 }, files)?.pct).toBe(99);
  });
  it("only goes up while a room opens", () => {
    const steps = [
      overallProgress({ ...view, stage: "script" }, files),
      ...[null, 0.2, 0.6, 1].map((shaders) => overallProgress({ ...view, stage: "canvas", shaders }, files)),
    ].map((p) => p!.pct);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBeLessThan(100);
  });
});

describe("mirror pictures", () => {
  const glass = (x: number, z: number, turn: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, 1, z);
    o.rotation.y = turn;
    o.scale.set(50, 200, 1);
    o.updateMatrixWorld();
    return o;
  };
  it("are shared by mirrors side by side, not by ones facing another way or further back", () => {
    expect(planeKey(glass(0, 2, 0))).toBe(planeKey(glass(0.5, 2, 0)));
    expect(planeKey(glass(0, 2, 0))).not.toBe(planeKey(glass(0, 2.1, 0)));
    expect(planeKey(glass(0, 2, 0))).not.toBe(planeKey(glass(0, 2, Math.PI)));
  });
  const c = { still: true, taken: false, turn: false };
  const p = { drawn: true, full: false, fresh: true, next: true };
  it("take turns while moving, one a frame", () => {
    const moving = { ...c, still: false };
    expect(planPicture({ ...p, fresh: false }, moving)).toBe("quick");
    expect(planPicture({ ...p, fresh: false, next: false }, moving)).toBe("keep");
    expect(planPicture({ ...p, fresh: false }, { ...moving, taken: true })).toBe("keep");
    // one that has nothing to show yet can't wait
    expect(planPicture({ ...p, drawn: false }, { ...moving, taken: true })).toBe("quick");
  });
  it("are made sharp one a frame once still, then kept", () => {
    expect(planPicture(p, c)).toBe("full");
    expect(planPicture(p, { ...c, taken: true })).toBe("keep");
    expect(planPicture({ ...p, full: true }, c)).toBe("keep");
    expect(planPicture({ ...p, full: true, fresh: false }, c)).toBe("full");
    expect(planPicture({ ...p, full: true }, { ...c, turn: true })).toBe("full");
  });
});

describe("light from many mirrors", () => {
  it("counts every glass", () => {
    const f = (category: string, params = {}) => ({ category, params }) as FurniturePlacement;
    expect(mirrorCount([f("mirror"), f("wardrobe", { mirrorDoors: [1, 4, 5] }), f("dressingTable"), f("dressingTable", { withMirror: false }), f("sofa")])).toBe(5);
  });
  it("shares a few lights between them, and one mirror alone keeps them all", () => {
    expect(imagesEach(1)).toBe(MAX_IMAGES);
    expect(imagesEach(4)).toBe(1);
    expect(imagesEach(40)).toBe(1);
  });
  it("puts what is left out into the even glow", () => {
    const lamp = (id: string, xCm: number) => ({ id, name: id, category: "lighting", modelKind: "procedural", xCm, zCm: 150, elevationCm: 0, widthCm: 40, depthCm: 40, heightCm: 160, rotationDeg: 0, color: "#fff", accentColor: "#222", locked: false, owned: false, params: { lamp: "floor" }, light: { on: true, kelvin: 2700, lumens: 800 } }) as unknown as FurniturePlacement;
    const made = createRoom("p", DEFAULT_ROOM_INPUT);
    const room: Room = { ...made, lighting: { ...made.lighting, daylight: 0, fixtures: 1, overhead: true }, features: [], furniture: [lamp("a", 100), lamp("b", 300)] };
    const pose = { x: 200, y: 150, z: 1, n: [0, 0, 1] as [number, number, number], w: 80, h: 80 };
    const all = mirrorGlow(room, "sunny", pose);
    const one = mirrorGlow(room, "sunny", pose, 1);
    expect(all.images).toHaveLength(2);
    expect(one.images).toHaveLength(1);
    expect(one.diffuseLuminance).toBeGreaterThan(all.diffuseLuminance);
    expect(one.lux).toBe(all.lux);
  });
});
