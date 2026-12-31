import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { candleSet, waxGeometry } from "../src/components/viewport/furniture/candles";
import { FURNITURE_PRESETS } from "../src/lib/furniture/catalog";
import { CANDLE_KINDS, flamesOf } from "../src/lib/furniture/ornaments";
import { glowOf, isOn, switched } from "../src/lib/furniture/switches";
import type { CandleKind, FurniturePlacement } from "../src/lib/types";

/** Everything of a design as it is drawn, and how many vertices that is. */
function measure(kind: CandleKind, w: number, d: number, h: number, count?: number) {
  const { parts, candles } = candleSet(kind, w, d, h, count);
  const all = [...parts.map((p) => p.g), ...candles.flatMap((c) => waxGeometry(c)?.translate(c.x, c.y, c.z) ?? [])];
  const box = new THREE.Box3();
  for (const g of all) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
  // the wick stands 1.2 above the wax
  for (const c of candles) box.expandByPoint(new THREE.Vector3(c.x, c.y + c.h + 1.2, c.z));
  return { box, candles, finite: all.every((g) => Array.from(g.attributes.position.array).every(Number.isFinite) && Array.from(g.attributes.normal.array).every(Number.isFinite)), vertices: all.reduce((n, g) => n + g.attributes.position.count, 0) };
}

describe("candles", () => {
  const sizes = CANDLE_KINDS.flatMap((k) => [1, 1.6].map((by) => ({ ...k, w: k.size.widthCm * by, d: k.size.depthCm * by, h: k.size.heightCm * by })));
  it.each(sizes)("$value fills its size at $w x $d x $h", ({ value, w, d, h }) => {
    const { box, candles, finite, vertices } = measure(value, w, d, h);
    expect(finite).toBe(true);
    expect(vertices).toBeLessThan(60000);
    expect(candles.length).toBe(flamesOf(value));
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(Math.abs(box.max.y - h)).toBeLessThan(0.1);
    // never outside its footprint, and reaching close to its edges
    for (const [lo, hi, size] of [[box.min.x, box.max.x, w], [box.min.z, box.max.z, d]]) {
      expect(Math.max(hi, -lo)).toBeLessThan(size / 2 + 0.15);
      expect(hi - lo).toBeGreaterThan(size * 0.85);
    }
    for (const c of candles) expect(c.h).toBeGreaterThan(0.4);
  });

  it("stands as many in a row as asked for, with no two touching", () => {
    for (const k of CANDLE_KINDS.filter((c) => c.row))
      for (const n of [1, 2, 3, 4, 5]) {
        const w = (k.size.widthCm / 3) * n;
        const { box, candles, vertices } = measure(k.value, w, k.size.depthCm, k.size.heightCm, n);
        expect(candles.length, k.value).toBe(n);
        expect(vertices, k.value).toBeLessThan(60000);
        expect(Math.max(box.max.x, -box.min.x), k.value).toBeLessThan(w / 2 + 0.15);
        for (let i = 1; i < n; i++) expect(candles[i].x - candles[i - 1].x, k.value).toBeGreaterThan(candles[i].r + candles[i - 1].r);
      }
  });

  it("lists every design in the Add menu, unlit, and each gives the light of its flames", () => {
    const listed = FURNITURE_PRESETS.filter((p) => p.params.decor === "candles");
    expect(listed.map((p) => p.params.candleKind ?? "pillars").sort()).toEqual(CANDLE_KINDS.map((c) => c.value).sort());
    for (const p of listed) {
      const piece = { ...p, modelKind: "procedural" } as unknown as FurniturePlacement;
      expect(isOn(piece), p.id).toBe(false);
      expect(isOn({ ...piece, params: switched(piece, true) }), p.id).toBe(true);
      expect(glowOf(piece)!.lumens, p.id).toBe(12 * flamesOf(p.params.candleKind));
    }
  });
});
