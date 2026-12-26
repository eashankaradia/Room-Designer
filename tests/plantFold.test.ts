import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";

// the shapes are what's tested here; their pictures need a browser
vi.mock("@/components/viewport/garden/gardenMaterials", () => ({ leafMaterial: () => new THREE.MeshBasicMaterial(), matFor: () => new THREE.MeshBasicMaterial() }));

import { cactusGeometry, buildPlant, leafGeometry, leafSpecOf, sphereGeometry, stemGeometry, type PlantGeom, type PlantModelData } from "../src/lib/furniture/plantModel";
import { foldGeometry, foldPlant } from "../src/lib/furniture/plantFold";
import { plantPresets } from "../src/lib/furniture/plants";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { foldPlanes, foldsAtWalls, solidPart, type FoldPlane } from "../src/lib/geometry/plantWalls";
import { analyseLayout, snapPosition } from "../src/lib/geometry/furniture";
import { wallContext } from "../src/lib/geometry/wallNeighbours";
import { buildItem } from "../src/components/viewport/garden/buildItem";
import type { FurniturePlacement, PlantSpecies, Room } from "../src/lib/types";

const presets = plantPresets().filter((p) => p.params.plantSpecies !== "cactus");
type Preset = (typeof presets)[number];

const grow = (p: Preset, seed = 77) =>
  buildPlant({ species: p.params.plantSpecies!, size: p.params.plantSize, widthCm: p.widthCm, depthCm: p.depthCm, heightCm: p.heightCm, potStyle: p.params.potStyle, potCm: p.params.potCm, hanging: p.params.hanging, seed });

/** Every corner of everything drawn. */
function eachVertex(species: PlantSpecies, m: PlantModelData, fn: (v: THREE.Vector3) => void) {
  const geo: Record<PlantGeom, THREE.BufferGeometry> = { leaf: leafGeometry(leafSpecOf(species, "leaf"), "#335533"), leaf2: leafGeometry(leafSpecOf(species, "leaf2"), "#ffffff"), cyl: stemGeometry(), sphere: sphereGeometry(), column: cactusGeometry("column"), barrel: cactusGeometry("barrel") };
  const v = new THREE.Vector3();
  for (const part of m.parts) {
    const pos = geo[part.g].attributes.position;
    for (let i = 0; i < pos.count; i++) fn(v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix));
  }
}

const inFront = (planes: FoldPlane[], v: { x: number; z: number }) => Math.min(...planes.map((f) => f.nx * v.x + f.nz * v.z + f.d));
const room = (furniture: FurniturePlacement[] = [], more: Partial<Room> = {}) => ({ id: "r", lengthCm: 500, widthCm: 400, ceilingHeightCm: 240, features: [], furniture, ...more }) as unknown as Room;
const place = (id: string, at: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, { lengthCm: 500, widthCm: 400, ceilingHeightCm: 240, furniture: [] }), id: "p", xCm: 250, zCm: 200, ...at });

describe("folding leaves back from a wall", () => {
  it.each(presets.map((p) => [p.id, p] as const))("%s stays in front of the wall with its pot against it", (_id, p) => {
    const species = p.params.plantSpecies!;
    const pot = solidPart(p as unknown as FurniturePlacement);
    const wall: FoldPlane = { nx: 0, nz: 1, d: pot.depthCm / 2 };
    const corner: FoldPlane = { nx: 1, nz: 0, d: pot.widthCm / 2 };
    const free = grow(p);
    for (const planes of [[wall], [wall, corner]]) {
      const m = foldPlant(free, species, p.heightCm, planes);
      let near = Infinity;
      let top = 0;
      eachVertex(species, m, (v) => {
        near = Math.min(near, inFront(planes, v));
        top = Math.max(top, v.y);
      });
      expect(near).toBeGreaterThan(0.3);
      expect(top).toBeLessThan(p.heightCm * 1.2);
      expect(inFront(planes, m.pot)).toBeGreaterThan(Math.min(m.pot.widthCm, m.pot.depthCm) / 2 - 0.01);
      expect(m.parts.length).toBe(free.parts.length);
      // leaves keep their size: they turn, they aren't squashed
      m.parts.forEach((part, i) => {
        if (part.g === "leaf") expect(Math.abs(part.matrix.determinant())).toBeCloseTo(Math.abs(free.parts[i].matrix.determinant()), 1);
      });
    }
  });

  it("leaves a plant clear of the walls exactly as it was", () => {
    const free = grow(presets[0]);
    expect(foldPlant(free, presets[0].params.plantSpecies!, presets[0].heightCm, [])).toBe(free);
    expect(foldPlanes(room(), place("plant-monstera-medium"))).toEqual([]);
  });

  it("folds garden shrubs and flowers too", () => {
    const p = place(PRESETS.find((x) => x.params.garden === "hydrangea")!.id);
    expect(foldsAtWalls(p)).toBe(true);
    const planes = [{ nx: 0, nz: 1, d: 15 }];
    for (const part of buildItem(p)) {
      foldGeometry(part.geometry, planes, p.heightCm, !!part.leaves);
      part.geometry.computeBoundingBox();
      expect(part.geometry.boundingBox!.min.z + 15).toBeGreaterThan(0.3);
    }
  });
});

describe("which walls a plant folds against", () => {
  it("finds the wall whichever way the plant is turned", () => {
    for (const rotationDeg of [0, 90, 135]) {
      const p = place("plant-monstera-medium", { zCm: 20, rotationDeg });
      const [f, ...rest] = foldPlanes(room(), p);
      expect(rest).toEqual([]);
      expect(f.d).toBe(20);
      const a = (rotationDeg * Math.PI) / 180;
      expect(f.nx * Math.cos(a) - f.nz * Math.sin(a)).toBeCloseTo(0, 3);
      expect(f.nx * Math.sin(a) + f.nz * Math.cos(a)).toBeCloseTo(1, 3);
    }
  });

  it("folds against both walls of a corner, but only one face of an outside corner", () => {
    expect(foldPlanes(room(), place("plant-monstera-medium", { xCm: 20, zCm: 20 }))).toHaveLength(2);
    const pts = [[0, 0], [500, 0], [500, 200], [250, 200], [250, 400], [0, 400]].map(([xCm, zCm]) => ({ xCm, zCm }));
    const L = room([], { shape: { points: pts, wallIds: ["a", "b", "c", "d", "e", "f"] } });
    expect(foldPlanes(L, place("plant-monstera-medium", { xCm: 235, zCm: 180 }))).toHaveLength(1);
    expect(foldPlanes(L, place("plant-monstera-medium", { xCm: 270, zCm: 180 }))).toHaveLength(1);
  });

  it("folds against a chimney breast", () => {
    const r = room([], { features: [{ id: "c", type: "chimneyBreast", wall: "north", offsetCm: 200, widthCm: 150, depthCm: 40, elevationCm: 0, heightCm: 240, label: "Chimney breast" }] as unknown as Room["features"] });
    expect(foldPlanes(r, place("plant-monstera-medium", { xCm: 270, zCm: 60 }))).toEqual([{ nx: 0, nz: 1, d: 20 }]);
    expect(foldPlanes(r, place("plant-monstera-medium", { xCm: 180, zCm: 50 }))).toEqual([{ nx: -1, nz: 0, d: 20 }]);
  });

  it("on a deep windowsill, stays on it and folds against the glass and the sides", () => {
    const r = room([], { features: [{ id: "w", type: "window", wall: "north", offsetCm: 200, widthCm: 100, elevationCm: 90, heightCm: 110, alcoveCm: 30, sillDepthCm: 3, label: "Window" }] as unknown as Room["features"] });
    const p = place("plant-peaceLily-small", { xCm: 220, zCm: -14, elevationCm: 91.5 });
    expect(foldPlanes(r, p).map((f) => f.d)).toEqual([16, 20, 80]);
    // the same plant on the floor below folds against the wall
    expect(foldPlanes(r, { ...p, zCm: 8, elevationCm: 0 })).toEqual([{ nx: 0, nz: 1, d: 8 }]);
  });

  it("a plant leans over a fence much lower than it is", () => {
    const p = place("plant-fiddleLeafFig-tall", { zCm: 20 });
    const g = (style: string, heightCm: number) => room([], { kind: "garden", boundary: { style, heightCm, color: "#888888" } } as unknown as Partial<Room>);
    expect(foldPlanes(g("picket", 90), p)).toEqual([]);
    expect(foldPlanes(g("open", 0), p)).toEqual([]);
    expect(foldPlanes(g("closeboard", 180), p)).toHaveLength(1);
  });
});

describe("placing a plant against a wall", () => {
  const outside = (p: FurniturePlacement) => analyseLayout(room([p])).filter((i) => i.kind === "outside").length;
  it("only says a plant goes into the wall when its pot does", () => {
    expect(outside(place("plant-monstera-medium", { zCm: 12 }))).toBe(0);
    expect(outside(place("plant-monstera-medium", { zCm: 5 }))).toBe(1);
    expect(outside(place("plant-cactus-medium", { zCm: 5 }))).toBe(1);
  });
  it("snaps with its leaves touching, or its pot against the wall", () => {
    expect(snapPosition(place("plant-monstera-medium", { zCm: 43 }), room(), []).zCm).toBe(40);
    expect(snapPosition(place("plant-monstera-medium", { zCm: 14 }), room(), []).zCm).toBe(10.5);
  });
  it("still slides along the wall once pushed in", () => {
    const p = place("plant-monstera-medium", { zCm: 11 });
    expect(wallContext(room([p]), p)?.wall.id).toBe("north");
  });
});
