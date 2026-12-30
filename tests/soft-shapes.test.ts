import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { armGeometry, paddedGeometry, scatterGeometry } from "@/components/viewport/furniture/upholstery";
import { boardGeometry } from "@/components/viewport/furniture/board";
import { rugGeometry } from "@/components/viewport/furniture/RugModel";

const sizeOf = (g: THREE.BufferGeometry) => {
  expect(Array.from(g.getAttribute("position").array).every(Number.isFinite)).toBe(true);
  return new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute).getSize(new THREE.Vector3());
};
const within = (g: THREE.BufferGeometry, w: number, h: number, d: number, by = 0.2) => {
  const s = sizeOf(g);
  expect(s.x).toBeLessThanOrEqual(w + by);
  expect(s.y).toBeLessThanOrEqual(h + by);
  expect(s.z).toBeLessThanOrEqual(d + by);
  // and it fills the space it was given
  expect(s.x).toBeGreaterThan(w * 0.85);
  expect(s.z).toBeGreaterThan(d * 0.6);
};

describe("detailed shapes keep the size they are given", () => {
  it.each(["smooth", "buttoned", "channelled"] as const)("%s padding", (tufting) => within(paddedGeometry({ w: 80, h: 45, d: 16, r: 3.5, swell: 0.6, tufting, seed: 2 }), 80, 45, 16));
  it.each(["square", "round", "bolster"] as const)("a %s scatter cushion", (shape) => within(scatterGeometry(shape, 45, 45, 14, 3).body, 45, 45, 14));
  it.each(["square", "round", "rolled"] as const)("a %s arm", (style) => {
    const g = armGeometry(20, 12, 62, 90, style);
    const box = new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute);
    expect(box.max.y).toBeLessThanOrEqual(62.2);
    expect(box.min.y).toBeGreaterThanOrEqual(11.8);
    expect(sizeOf(g).x).toBeLessThanOrEqual(20.2);
  });
  it("boards, shared between boards alike", () => {
    within(boardGeometry(60, 70, 1.8), 60, 70, 1.8, 0.001);
    expect(boardGeometry(60, 70, 1.8)).toBe(boardGeometry(60, 70, 1.8));
  });
  it.each([false, true])("rugs, round: %s", (round) => {
    const g = rugGeometry(200, 200, 1.5, round, 0.12);
    within(g, 200, 1.5, 200, 0.01);
    // it faces up, or it would not be seen
    const n = g.getAttribute("normal");
    const p = g.getAttribute("position");
    let up = 0, middle = 0;
    for (let i = 0; i < n.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 80) { middle++; if (n.getY(i) > 0.9) up++; }
    expect(up).toBe(middle);
  });
});
