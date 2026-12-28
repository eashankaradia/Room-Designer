import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import * as THREE from "three";
import { SHOTS, halfAngles, lensFor, shotFor, shotOfView, type ShotId } from "@/lib/photo/cameras";
import { DEVELOP, develop, meter } from "@/lib/photo/develop";
import { plankLayout } from "@/lib/materials/floors";
import { SURFACE_FINISHES } from "@/lib/materials/surfaces";
import { pointInRoom } from "@/lib/geometry/shape";
import { cushionGeometry } from "@/components/viewport/furniture/cushion";
import { pleatGeometry } from "@/components/viewport/features/WindowDressing";
import { softenedBox } from "@/components/viewport/photo/photoGeometry";
import textures from "@/lib/materials/textures.json";
import { DEFAULT_ROOM_INPUT, createRoom } from "@/lib/defaults";
import type { Room } from "@/lib/types";
import { photoRoom } from "./e2e/fixtures/photo-room.mjs";

const room = photoRoom(createRoom("p", DEFAULT_ROOM_INPUT)) as Room;

describe("where the photographer stands", () => {
  const ids = SHOTS.map((s) => s.id) as Exclude<ShotId, "view">[];
  it.each(ids)("%s: finds a place, level and undistorted", (id) => {
    for (const ratio of [3 / 2, 16 / 9, 4 / 5]) {
      const s = shotFor(room, id, ratio)!;
      expect(s).toBeTruthy();
      expect(s.focalMm).toBeGreaterThanOrEqual(20);
      if (!s.behindCm) expect(pointInRoom(room, s.eye)).toBe(true);
      // the lens shifts rather than the camera tilting, so walls stay upright
      if (id !== "closeup") expect(Math.abs(lensFor(s, ratio).tiltRad)).toBeLessThan(1e-9);
    }
  });
  it("takes the close-up of the piece that is selected", () => {
    const s = shotFor(room, "closeup", 1.5, "coffee")!;
    const table = room.furniture.find((p) => p.id === "coffee")!;
    expect([s.target.x, s.target.z]).toEqual([table.xCm, table.zCm]);
  });
  it("copies the view on screen only from inside the room", () => {
    expect(shotOfView(room, { position: [0, 1.4, 0], target: [1, 1.4, 0] }, 60, 1.5)).toBeTruthy();
    expect(shotOfView(room, { position: [9, 6, 9], target: [0, 0, 0] }, 45, 1.5)).toBeNull();
  });
  it("measures lenses as full-frame photographers do", () => {
    expect((Math.atan(halfAngles(24, 1.5).across) * 360) / Math.PI).toBeCloseTo(73.7, 1);
  });
});

describe("developing", () => {
  const w = 40, h = 30;
  const scene = (r: number, g: number, b: number) => {
    const px = new Float32Array(w * h * 4);
    for (let i = 0; i < w * h; i++) px.set([r, g, b, 1], i * 4);
    return px;
  };
  const plain = { ...DEVELOP, lens: 0 };
  it("exposes for the room, whatever its light", () => {
    const dim = develop(scene(2, 2, 2), w, h, plain)[0];
    const bright = develop(scene(20, 20, 20), w, h, plain)[0];
    expect(Math.abs(dim - bright)).toBeLessThanOrEqual(2);
    expect(dim).toBeGreaterThan(110);
    expect(dim).toBeLessThan(215);
  });
  it("takes most of a warm cast out by day and leaves some at night", () => {
    // how much bluer the light is made: the raw light has three times as much red
    const blue = (k: number) => meter(scene(1.6 * k, k, 0.5 * k), w, h).balance[2];
    expect(blue(3)).toBeGreaterThan(1.4);
    expect(blue(0.05)).toBeGreaterThan(1.1);
    expect(blue(0.05)).toBeLessThan(blue(3));
  });
  it("answers to brightness and warmth, and never returns nonsense", () => {
    const px = scene(1, 1, 1);
    px[0] = NaN;
    px[5] = Infinity;
    const at = (s: Partial<typeof DEVELOP>) => develop(px, w, h, { ...plain, ...s }, false, meter(px, w, h));
    const k = 4 * 200;
    expect(at({ stops: 1 })[k]).toBeGreaterThan(at({})[k]);
    expect(at({ warmth: 1 })[k] - at({ warmth: 1 })[k + 2]).toBeGreaterThan(at({})[k] - at({})[k + 2]);
  });
});

describe("surfaces", () => {
  it("has every picture it lists", () => {
    for (const [id, t] of Object.entries(textures as Record<string, { colour?: boolean; height?: boolean }>)) {
      if (t.colour) for (const f of [id, `${id}-small`]) expect(existsSync(`public/materials/${f}.webp`), f).toBe(true);
      if (t.height) expect(existsSync(`public/materials/${id}-height.webp`), id).toBe(true);
    }
  });
  it("offers the new finishes", () => {
    for (const id of ["chenille", "limestone", "granite"]) expect(SURFACE_FINISHES.some((f) => f.id === id)).toBe(true);
  });
  it("fills a plank floor exactly, so it repeats", () => {
    const rows = new Map<number, number>();
    for (const p of plankLayout(400, 11, 20)) rows.set(p.y, (rows.get(p.y) ?? 0) + p.length);
    expect(rows.size).toBe(20);
    for (const total of rows.values()) expect(total).toBeCloseTo(400, 0);
  });
});

describe("curtains", () => {
  it("fold at any width", () => {
    for (let w = 6; w < 260; w += 3.7) {
      const at = Array.from(pleatGeometry(w, 230, Math.max(2, Math.round(w / 9)), 7).getAttribute("position").array);
      expect(at.every(Number.isFinite), `${w} cm`).toBe(true);
    }
  });
});

describe("cushions", () => {
  it("keep their shape in a photo, where plain boxes get softer edges", () => {
    const cm = new THREE.Vector3(1, 1, 1);
    expect(softenedBox(new THREE.BoxGeometry(40, 30, 20), cm)).toBeTruthy();
    for (const kind of ["boxed", "knife", "loose"] as const) expect(softenedBox(cushionGeometry({ w: 40, h: 40, d: 14, kind }), cm)).toBeNull();
  });
  it.each(["boxed", "knife", "loose"] as const)("%s ones stay inside the size they are given", (kind) => {
    for (const [w, h, d] of [[72, 14, 90], [66, 40, 14], [40, 40, 14], [160, 22, 190]]) {
      const g = cushionGeometry({ w, h, d, kind });
      const size = new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute).getSize(new THREE.Vector3());
      expect(size.x).toBeLessThanOrEqual(w + 0.15);
      expect(size.y).toBeLessThanOrEqual(h + 0.15);
      expect(size.z).toBeLessThanOrEqual(d + 0.15);
      expect(size.x).toBeGreaterThan(w * 0.9);
      expect(Array.from(g.getAttribute("position").array).every(Number.isFinite)).toBe(true);
    }
  });
});
