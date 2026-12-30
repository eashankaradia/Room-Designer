import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildBooks, type Book } from "../src/components/viewport/furniture/books";
import { block, drum, joined, moulded, tube, turned } from "../src/components/viewport/furniture/shaping";
import { buildBunch, ornamentGeometry, vaseGeometry } from "../src/components/viewport/furniture/ornaments";
import { FLOWER_KINDS, ORNAMENTS, VASE_SHAPES, booksInStack } from "../src/lib/furniture/ornaments";
import { POT_STYLES } from "../src/lib/furniture/plants";
import { potGeometry, plumpLeafGeometry, soilGeometry } from "../src/lib/furniture/plantModel";

const boxOf = (...list: Array<THREE.BufferGeometry | null>) => {
  const b = new THREE.Box3();
  for (const g of list) if (g) b.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
  return b;
};
/** Share of the faces that look away from the middle of the shape. */
const outward = (g: THREE.BufferGeometry) => {
  const f = g.index ? g.toNonIndexed() : g;
  const p = f.attributes.position;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const mid = boxOf(f).getCenter(new THREE.Vector3());
  let out = 0;
  let all = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 1e-6) continue;
    all += n.length();
    if (n.dot(a.clone().add(b).add(c).divideScalar(3).sub(mid)) > 0) out += n.length();
  }
  return out / all;
};
const finite = (g: THREE.BufferGeometry) => ["position", "normal"].every((k) => [...(g.attributes[k].array as Float32Array)].every(Number.isFinite));

describe("books", () => {
  const stand: Book = { at: [0, 0, 0], size: [3, 24, 16], color: "#7d3b32" };
  it("fill exactly their size, standing or lying", () => {
    const g = buildBooks([stand]);
    const up = boxOf(g.cover, g.pages).getSize(new THREE.Vector3());
    expect(up.x).toBeCloseTo(3, 1);
    expect(up.y).toBeCloseTo(24, 1);
    expect(up.z).toBeCloseTo(16, 1);
    const f = buildBooks([{ ...stand, flat: true }]);
    const b = boxOf(f.cover, f.pages);
    const flat = b.getSize(new THREE.Vector3());
    expect(flat.x).toBeCloseTo(24, 1);
    expect(flat.y).toBeCloseTo(3, 1);
    expect(b.min.y).toBeCloseTo(0, 1);
    expect(b.min.x).toBeCloseTo(-12, 1);
  });
  it("a leaning book still stands on the shelf", () => {
    const b = boxOf(buildBooks([{ ...stand, lean: 0.16 }]).cover);
    expect(b.min.y).toBeCloseTo(0, 1);
    expect(b.min.x).toBeLessThan(-3);
  });
  it("a full bookcase is a handful of meshes", () => {
    const many = Array.from({ length: 200 }, (_, i): Book => ({ ...stand, at: [i * 3, 0, 0], own: i % 9 ? undefined : "main" }));
    const g = buildBooks(many);
    expect(Object.values(g).filter(Boolean).length).toBeLessThanOrEqual(5);
    expect(g.cover!.attributes.color.count).toBe(g.cover!.attributes.position.count);
    expect(g.ink!.attributes.color.count).toBe(g.ink!.attributes.position.count);
  });
});

describe("turned and moulded shapes", () => {
  it("does not fold a level inside out when it is drawn in past nothing", () => {
    const g = moulded([{ y: 0, rx: 9, rz: 5 }, { y: 0, rx: 4, rz: -20 }]);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeCloseTo(5);
    expect(g.boundingBox!.min.z).toBeCloseTo(-5);
  });
  const shapes = {
    block: () => block(-10, 10, 0, 6, -4, 4, 1),
    drum: () => drum(5, 0, 3),
    turned: () => turned([[0, 0], [4, 0], [4, 0], [3, 8], [0, 8]]),
    tube: () => tube([[0, 0, 0], [0, 10, 0]], 1),
    moulded: () => moulded([{ y: 0, rx: 5, rz: 8 }, { y: 10, rx: 9, rz: 14, cx: 9, back: 2, front: 17 }], { bottom: true, top: true }),
    joined: () => joined([drum(5, 0, 3), block(-2, 2, 0, 3, -2, 2)]),
  };
  it.each(Object.entries(shapes))("%s is sound and faces outwards", (_n, make) => {
    const g = make();
    expect(finite(g)).toBe(true);
    expect(outward(g)).toBeGreaterThan(0.95);
  });
  it("keep to the size they are given", () => {
    const s = boxOf(shapes.block());
    expect(s.min.toArray().concat(s.max.toArray()).map((v) => Math.round(v * 100) / 100)).toEqual([-10, 0, -4, 10, 6, 4]);
    const m = boxOf(shapes.moulded());
    expect(m.max.x - m.min.x).toBeCloseTo(18, 1);
    expect(m.max.z - m.min.z).toBeCloseTo(28, 1);
  });
  it("a succulent's leaf stays inside the ball it stands in for", () => {
    const b = boxOf(plumpLeafGeometry("#8aa58c"));
    for (const v of [...b.min.toArray(), ...b.max.toArray()]) expect(Math.abs(v)).toBeLessThanOrEqual(1.001);
    expect(finite(plumpLeafGeometry("#8aa58c"))).toBe(true);
    expect(finite(soilGeometry())).toBe(true);
  });
});

describe("ornaments", () => {
  const size = (...g: Array<THREE.BufferGeometry | null>) => boxOf(...g).getSize(new THREE.Vector3());
  it("every vase fills its width and height and stands on the floor", () => {
    for (const { value } of VASE_SHAPES) {
      const g = vaseGeometry(value, 10, 30);
      expect(finite(g), value).toBe(true);
      expect(boxOf(g).min.y, value).toBeCloseTo(0, 1);
      expect(Math.abs(size(g).y - 30), value).toBeLessThan(0.1);
      expect(Math.abs(size(g).x - 20), value).toBeLessThan(0.7);
    }
  });
  it("every ornament fills its size", () => {
    for (const { value, size: s } of ORNAMENTS) {
      const { main, accent } = ornamentGeometry(value, s.widthCm, s.depthCm, s.heightCm);
      expect(finite(main), value).toBe(true);
      const got = size(main, accent);
      expect(boxOf(main, accent).min.y, value).toBeCloseTo(0, 1);
      for (const [a, b] of [[got.x, s.widthCm], [got.y, s.heightCm], [got.z, s.depthCm]]) expect(Math.abs(a - b), value).toBeLessThan(b * 0.04);
    }
  });
  it("flowers stay inside their size, and reach most of its height", () => {
    for (const { value } of FLOWER_KINDS) {
      const { blooms, greens, hearts } = buildBunch(value, 30, 30, 50, 21, 3);
      const b = boxOf(blooms, greens, hearts);
      expect(finite(blooms) && finite(greens), value).toBe(true);
      expect(b.max.y, value).toBeLessThanOrEqual(50.01);
      expect(b.max.y, value).toBeGreaterThan(46);
      expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), value).toBeLessThanOrEqual(15.01);
      // light enough to stand on every shelf
      expect(blooms.attributes.position.count + greens.attributes.position.count, value).toBeLessThan(60000);
    }
  });
  it("every pot is one across and one high", () => {
    for (const { value } of POT_STYLES) {
      const s = size(potGeometry(value));
      expect(s.y, value).toBeCloseTo(1, 1);
      expect(s.x, value).toBeCloseTo(1, 1);
    }
  });
  it("a stack has as many books as asked for", () => {
    expect(booksInStack(12)).toBe(4);
    expect(booksInStack(12, 9)).toBe(9);
  });
});
