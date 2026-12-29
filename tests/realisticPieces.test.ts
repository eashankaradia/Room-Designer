import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildBooks, type Book } from "../src/components/viewport/furniture/books";
import { block, drum, joined, moulded, tube, turned } from "../src/components/viewport/furniture/shaping";
import { plumpLeafGeometry, soilGeometry } from "../src/lib/furniture/plantModel";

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
