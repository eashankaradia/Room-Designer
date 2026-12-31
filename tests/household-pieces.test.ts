import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildHousehold } from "../src/components/viewport/furniture/household/buildHousehold";
import { SMALL_KINDS, buildSmall } from "../src/components/viewport/furniture/household/buildSmall";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { FURNITURE_PRESETS, PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { DECOR, DECOR_BY_KIND } from "../src/lib/furniture/decor";
import { HOUSEHOLD, guessHousehold, householdGroups } from "../src/lib/furniture/household";
import { nearestSeat } from "../src/lib/furniture/people";
import { isSurface, placeOn, sitsOnThings } from "../src/lib/furniture/placeOn";
import { isWallPiece } from "../src/lib/geometry/drag";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { draftFromExtraction } from "../src/lib/products/library";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Room" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};
type Parts = Array<{ geometry: THREE.BufferGeometry }>;
const boxOf = (parts: Parts) => {
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return box;
};
const triangles = (parts: Parts) => parts.reduce((n, q) => n + q.geometry.attributes.position.count / 3, 0);
/** How far off its size something is built, where that is more than `slack`. */
const off = (name: string, parts: Parts, [w, d, h]: number[], slack: number) => {
  const s = boxOf(parts).getSize(new THREE.Vector3());
  return ([["wide", s.x, w], ["deep", s.z, d], ["high", s.y, h]] as const).filter(([, got, want]) => Math.abs(got / want - 1) > slack).map(([way, got, want]) => `${name} is ${got.toFixed(1)} ${way}, not ${want}`);
};

describe("household pieces", () => {
  it("lists every piece, and every small thing that goes with them, once", () => {
    const ids = householdGroups(FURNITURE_PRESETS).flatMap((g) => g.items.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of HOUSEHOLD) expect(ids).toContain(`household-${d.kind}`);
    for (const k of SMALL_KINDS) expect(ids).toContain(`decor-${k}`);
    for (const id of ["yoga-mat", "bath-mat", "rug-runner"]) expect(ids).toContain(id);
    expect(DECOR.filter((d) => ["kitchen", "bathroom", "desk", "pets", "games", "christmas", "garage", "smart"].includes(d.group)).map((d) => d.kind).sort()).toEqual([...SMALL_KINDS].sort());
  });

  it("builds every piece about the size it says, full and empty, with no broken shapes and few enough triangles for a phone", () => {
    const wrong: string[] = [];
    for (const d of HOUSEHOLD)
      for (const filled of [true, false])
        for (const k of [1, 1.3]) {
          const [w, dp, h] = d.size.map((v) => v * k);
          const parts = buildHousehold({ category: "household", params: { household: d.kind, filled }, widthCm: w, depthCm: dp, heightCm: h });
          for (const q of parts) expect(q.geometry.attributes.position.array.every(Number.isFinite), d.kind).toBe(true);
          wrong.push(...off(`${d.kind}${filled ? "" : ", empty"}`, parts, [w, dp, h], 0.2).filter((m) => !(d.wallAtCm && d.fills && (!filled || m.includes("high")))));
          if (triangles(parts) > 40000) wrong.push(`${d.kind} has ${triangles(parts)} triangles`);
        }
    for (const kind of SMALL_KINDS) {
      const d = DECOR_BY_KIND[kind];
      const parts = buildSmall(kind, { w: d.widthCm, d: d.depthCm, h: d.heightCm });
      for (const q of parts) expect(q.geometry.attributes.position.array.every(Number.isFinite), kind).toBe(true);
      wrong.push(...off(kind, parts, [d.widthCm, d.depthCm, d.heightCm], 0.2));
      if (triangles(parts) > 25000) wrong.push(`${kind} has ${triangles(parts)} triangles`);
    }
    expect(wrong).toEqual([]);
  });

  it("stands small things on tables and mantelpieces, but not on a tree or a treadmill", () => {
    const r = room();
    const mixer = add(r, "decor-standMixer");
    expect(sitsOnThings(mixer)).toBe(true);
    expect(placeOn(mixer, add(r, "household-kitchenTrolley", { xCm: 200, zCm: 200 }), r).elevationCm).toBe(90);
    expect(placeOn(mixer, add(r, "household-fireSurround", { xCm: 200, zCm: 17 }), r).elevationCm).toBe(112);
    for (const kind of ["christmasTree", "treadmill", "cot", "clothesAirer", "wallClock"]) expect(isSurface(add(r, `household-${kind}`)), kind).toBe(false);
  });

  it("hangs a clock on the wall, seats people in a rocking chair, and advises on space by a piano", () => {
    const r = room();
    const clock = add(r, "household-wallClock");
    expect(isWallPiece(clock)).toBe(true);
    expect(clock.elevationCm).toBe(165);
    add(r, "household-rockingChair", { xCm: 200, zCm: 250 });
    expect(nearestSeat(r, 200, 250, 40)?.seatCm).toBe(44);
    r.furniture = [];
    add(r, "household-piano", { xCm: 200, zCm: 30, rotationDeg: 0 });
    add(r, "sofa-3", { xCm: 200, zCm: 150, rotationDeg: 0 });
    expect(analyseLayout(r).some((i) => i.kind === "walkway")).toBe(true);
  });

  it("recognises imported things by name, and leaves other names as they were", () => {
    const cat = (n: string) => guessCategory(n);
    expect(cat("Digital piano with stand")).toBe("household");
    expect(cat("6ft pre-lit Christmas tree")).toBe("household");
    expect(cat("KitchenAid Artisan stand mixer")).toBe("decoration");
    expect(cat("Egyptian cotton bath towel")).toBe("decoration");
    expect(cat("Extra thick yoga mat")).toBe("rug");
    for (const [n, c] of [["Freestanding bath", "bath"], ["Opal globe pendant light", "lighting"], ["Oak wine cabinet", "cabinet"], ["Folding dining chair", "diningChair"], ["Toilet", "toilet"], ["Velvet office chair", "officeChair"], ["Marble coffee table", "coffeeTable"]] as const) expect(cat(n), n).toBe(c);
    expect(guessHousehold("Children's play tent")).toBe("teepee");
    for (const [n, kind] of [["Concept rowing machine", "rowingMachine"], ["Adjustable weight bench", "weightBench"], ["Olympic barbell set", "barbell"], ["Cast iron kettlebell 16kg", "kettlebells"], ["Assault bike", "airBike"], ["Wall mounted pull up bar", "pullUpBar"], ["Folding treadmill", "treadmill"], ["Adjustable dumbbells", "adjustableDumbbells"]] as const) {
      expect(cat(n), n).toBe("household");
      expect(guessHousehold(n), n).toBe(kind);
    }
    expect(cat("Rubber gym flooring")).toBe("rug");
    const draft = draftFromExtraction({ name: "Large station wall clock", category: "household", dimensions: {}, images: [], colours: [], materials: [], sources: {}, retailer: "Shop", url: "https://example.com", status: "ok" } as never);
    expect(draft.params).toMatchObject({ household: "wallClock", mount: "wall" });
  });
});
