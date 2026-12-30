import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { draped, folded } from "@/components/viewport/furniture/dressing/garments";
import { buildDressing } from "@/components/viewport/furniture/dressing/buildDressing";
import { dressKit, hang, pair, type DressKit, type Garment, type ShoeKind } from "@/components/viewport/furniture/dressing/shapes";
import { PRESETS } from "@/lib/furniture/catalog";

function measure(k: DressKit) {
  const box = new THREE.Box3();
  let triangles = 0;
  let volume = 0;
  let sound = true;
  for (const { geometry: g } of k.merged()) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    const p = g.getAttribute("position");
    triangles += p.count / 3;
    for (const a of ["position", "normal", "color"]) sound &&= g.getAttribute(a).array.every(Number.isFinite);
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i += 3) volume += a.fromBufferAttribute(p, i).dot(b.fromBufferAttribute(p, i + 1).cross(c.fromBufferAttribute(p, i + 2))) / 6;
  }
  return { box, triangles, volume, sound };
}

describe("clothes", () => {
  it.each(["shirt", "dress", "coat", "trousers"] as Garment[])("a hanging %s keeps to its room and its length", (kind) => {
    for (let seed = 0; seed < 12; seed++) {
      const k = dressKit(seed);
      hang(k, kind, "#3d4a5c", 0, 200, 0, 21, 90, seed);
      const { box, triangles, sound } = measure(k);
      expect(sound).toBe(true);
      expect(Math.max(box.max.z, -box.min.z)).toBeLessThan(23);
      expect(Math.max(box.max.x, -box.min.x)).toBeLessThan(6);
      expect(box.min.y).toBeGreaterThan(200 - 4.4 - 92);
      expect(box.min.y).toBeLessThan(200 - 85);
      expect(triangles).toBeLessThan(2200);
    }
  });

  it("folded and draped cloth faces outwards, or it would be see-through", () => {
    const a = dressKit(1);
    folded(a, { mat: "knit", color: "#ffffff" }, 0, 0, 0, 30, 30, 5);
    expect(measure(a).volume).toBeGreaterThan(30 * 30 * 5 * 0.6);
    const b = dressKit(1);
    draped(b, { mat: "knit", color: "#ffffff" }, -20, 20, 50, 40, { bar: 1, thick: 1 });
    expect(measure(b).volume).toBeGreaterThan(40 * 90 * 0.6);
  });

  it.each(["heels", "trainers", "ankleBoots", "flats"] as ShoeKind[])("%s stand on the shelf", (kind) => {
    const k = dressKit(1);
    pair(k, kind, 0, 10, 0, 27, { mat: "leather", color: "#2a2422" }, { mat: "leather", color: "#3a2c23" });
    const { box, triangles, sound } = measure(k);
    expect(sound).toBe(true);
    expect(box.min.y).toBeGreaterThan(9.8);
    expect(box.min.y).toBeLessThan(10.2);
    expect(box.max.z - box.min.z).toBeLessThan(30);
    expect(triangles).toBeLessThan(3600);
  });

  it("a full walk-in unit stays light enough for a phone", () => {
    for (const p of PRESETS.filter((q) => q.category === "dressingRoom")) {
      const t = buildDressing({ ...p, params: { ...p.params, filled: true } }).reduce((n, q) => n + q.geometry.getAttribute("position").count / 3, 0);
      expect(t, p.id).toBeLessThan(75000);
    }
  });
});

describe("people's files", () => {
  it.each(["guy", "girl", "boy", "little-girl"])("%s has its shape, and its hair last so a plain figure can go without", (name) => {
    const b = readFileSync(`public/people/${name}.bin`);
    const n = b.readUInt32LE(0);
    const head = JSON.parse(b.subarray(4, 4 + n).toString());
    const at = (k: string) => 4 + n + head.arrays[k][0];
    const count = head.arrays.index[1];
    expect(count / 3).toBeLessThan(42000);
    const parts = Array.from({ length: count / 3 }, (_, i) => head.parts[b[at("part") + b.readUInt16LE(at("index") + i * 6)]]);
    const first = parts.indexOf("hair");
    expect(new Set(parts.slice(first))).toEqual(new Set(["hair"]));
    for (const p of ["skin", "top", "bottom", "shoe", "eye"]) expect(parts.slice(0, first)).toContain(p);
    for (const k of ["colour", "relief", "rough"]) expect(readFileSync(`public/people/${name}-${k}.webp`).subarray(8, 12).toString()).toBe("WEBP");
  });
});
