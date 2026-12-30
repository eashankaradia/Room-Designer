import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { unpackCar } from "@/components/viewport/car/carShape";
import { addMenuSections } from "@/lib/furniture/addMenu";
import { CARS } from "@/lib/furniture/cars";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { isSurface } from "@/lib/furniture/placeOn";

const read = (file: string) => {
  const b = readFileSync(`public/cars/${file}.bin`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe.each(CARS)("$name", (car) => {
  const { file, shape, ground } = unpackCar(read(car.file));
  const parts = Object.values(shape);

  it("is its real size, standing on the ground in the middle of its piece", () => {
    const box = new THREE.Box3();
    for (const g of parts) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    const [w, d, h] = car.size;
    expect(Math.abs(box.max.x - box.min.x - w)).toBeLessThan(2);
    expect(Math.abs(box.max.y - h)).toBeLessThan(2);
    expect(Math.abs(box.min.y)).toBeLessThan(0.5);
    // the number plate and badges stand a little proud of the bumper
    expect(Math.abs(box.max.z - box.min.z - d)).toBeLessThan(6);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(6);
    expect(file.wheels[0][2]).toBeGreaterThan(0);
  });

  it("is light enough for a phone", () => {
    const triangles = parts.reduce((n, g) => n + g.index!.count / 3, 0);
    expect(triangles).toBeLessThan(80000);
    expect(parts.length).toBeLessThanOrEqual(6);
    expect(read(car.file).byteLength).toBeLessThan(500 * 1024);
  });

  it("is darker where little light gets in, and its shade on the ground fades out to nothing", () => {
    const light = (g: THREE.BufferGeometry) => Array.from({ length: g.getAttribute("color").count }, (_, i) => g.getAttribute("color").getX(i));
    const paint = light(shape.paint!);
    // panels keep their colour; the back of a wheel is nearly black
    expect(paint.reduce((a, b) => a + b) / paint.length).toBeGreaterThan(0.8);
    expect(Math.min(...light(shape.alloy!))).toBeLessThan(0.45);
    const dark = Array.from(ground.getAttribute("dark").array);
    const p = ground.getAttribute("position");
    expect(Math.max(...dark)).toBeGreaterThan(0.6);
    ground.computeBoundingBox();
    const { max } = ground.boundingBox!;
    expect(dark.filter((_, i) => Math.abs(p.getX(i)) === max.x || Math.abs(p.getZ(i)) === max.z).every((d) => d === 0)).toBe(true);
  });

  it("has every panel facing the way its light does", () => {
    const g = shape.paint!;
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const [a, b, c, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3());
    let wrong = 0;
    for (let i = 0; i < g.index!.count; i += 3) {
      const [i0, i1, i2] = [0, 1, 2].map((k) => g.index!.getX(i + k));
      a.fromBufferAttribute(p, i0), b.fromBufferAttribute(p, i1), c.fromBufferAttribute(p, i2);
      u.copy(b).sub(a).cross(v.copy(c).sub(a));
      if (u.dot(v.fromBufferAttribute(n, i0)) < 0) wrong++;
    }
    expect(wrong / (g.index!.count / 3)).toBeLessThan(0.01);
  });
});

describe("cars as pieces", () => {
  const presets = PRESETS.filter((p) => p.category === "car");

  it("are offered for the driveway, the garden and the garage", () => {
    for (const garden of [true, false]) expect(addMenuSections(garden).find((s) => s.id === "cars")?.groups[0].items).toEqual(presets);
  });

  it("are the household's own, and nothing is put down on them", () => {
    const car = placementFromPreset(presets[0], { lengthCm: 600, widthCm: 600, ceilingHeightCm: 240, furniture: [] });
    expect(car.owned).toBe(true);
    expect(isSurface(car)).toBe(false);
  });
});
