import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

// the shapes are what's tested here; their pictures need a browser
vi.mock("@/components/viewport/garden/gardenMaterials", () => ({ leafMaterial: () => new THREE.MeshBasicMaterial(), matFor: () => new THREE.MeshBasicMaterial() }));

import { buildItem } from "@/components/viewport/garden/buildItem";
import { addMenuSections, searchAddMenu, sectionItems } from "@/lib/furniture/addMenu";
import { FURNITURE_LIMITS, placementFromPreset, presetsFor } from "@/lib/furniture/catalog";
import { analyseLayout } from "@/lib/geometry/furniture";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { GARDEN_ITEMS, gardenPresets, hangsOnFence } from "@/lib/garden/items";
import { GARDEN_PLANTS, PLANT_HEADINGS } from "@/lib/garden/plants";

const garden = { lengthCm: 1000, widthCm: 1000, ceilingHeightCm: 240, furniture: [] };
const presets = gardenPresets();
const placed = (kind: string) => ({ ...placementFromPreset(presets.find((p) => p.params.garden === kind)!, garden), id: "one" });
const measure = (p: ReturnType<typeof placed>) => {
  const box = new THREE.Box3();
  let triangles = 0;
  for (const { geometry } of buildItem(p)) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  }
  return { box, triangles };
};

describe("garden plants", () => {
  it("each fills its size, stands on the ground and is light enough for a phone", () => {
    for (const { kind } of GARDEN_PLANTS) {
      const p = placed(kind);
      const { box, triangles } = measure(p);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.max(-box.min.x, box.max.x), `${kind} width`).toBeCloseTo(p.widthCm / 2, 1);
      if (hangsOnFence(p)) {
        expect(box.min.z, `${kind} back`).toBeCloseTo(-p.depthCm / 2, 1);
        expect(size.z, `${kind} depth`).toBeCloseTo(p.depthCm, 1);
      } else expect(Math.max(-box.min.z, box.max.z), `${kind} depth`).toBeCloseTo(p.depthCm / 2, 1);
      expect(box.max.y, `${kind} height`).toBeCloseTo(p.heightCm, 1);
      expect(box.min.y, `${kind} foot`).toBeGreaterThan(-p.heightCm * 0.2 - 2);
      expect(triangles, `${kind} triangles`).toBeGreaterThan(200);
      expect(triangles, `${kind} triangles`).toBeLessThan(16000);
    }
  });

  it("still fills its size when that is changed", () => {
    for (const kind of ["oak", "fern", "wisteria", "tulips", "windowBox"]) {
      const { box } = measure({ ...placed(kind), widthCm: 77, depthCm: 51, heightCm: 133 });
      expect(Math.max(-box.min.x, box.max.x), kind).toBeCloseTo(38.5, 1);
      expect(box.max.y, kind).toBeCloseTo(133, 1);
    }
  });

  it("is within the sizes a piece can have, and starts in a colour it offers", () => {
    for (const p of GARDEN_ITEMS.filter((i) => i.heading)) {
      expect(p.heightCm, p.name).toBeLessThanOrEqual(FURNITURE_LIMITS.heightCm.max);
      expect(p.parts, p.name).toHaveLength(2);
      if (p.mainPicks) expect(p.mainPicks.map(([, hex]) => hex), p.name).toContain(p.color);
      if (p.picks) expect(p.picks.map(([, hex]) => hex), p.name).toContain(p.accentColor);
    }
    expect(new Set(GARDEN_ITEMS.map((i) => i.name)).size).toBe(GARDEN_ITEMS.length);
  });

  it("can be planted close together, but not in the shed", () => {
    const room = { ...createGarden("g", DEFAULT_GARDEN, []), lengthCm: 1000, widthCm: 1000 };
    const overlaps = (...kinds: string[]) => analyseLayout({ ...room, furniture: kinds.map((k, i) => ({ ...placed(k), id: `p${i}`, xCm: 500 + i * 10, zCm: 500 })) }).filter((i) => i.kind === "collision").length;
    expect(overlaps("peonies", "foxgloves")).toBe(0);
    expect(overlaps("peonies", "shed")).toBe(1);
  });

  it("climbers start on a wall, trees on the ground", () => {
    expect(placed("ivy").zCm).toBe(placed("ivy").depthCm / 2);
    expect(placed("oak").zCm).toBe(500);
  });

  it("is listed in the garden's Add menu under its heading, and nowhere indoors", () => {
    const sections = addMenuSections(true);
    for (const h of Object.values(PLANT_HEADINGS)) expect(sections.find((s) => s.id === `garden-${h.group}`)!.groups.some((g) => g.title === h.title && g.items.length > 1), h.title).toBe(true);
    expect(sectionItems(sections.find((s) => s.id === "garden-trees")!).length).toBeGreaterThan(30);
    const found = (q: string) => searchAddMenu(sections, q).hits.flatMap((h) => h.items.map((p) => p.name));
    expect(found("climbers")).toContain("Wisteria");
    expect(found("palm").slice(0, 2)).toEqual(["Fan palm", "Date palm"]);
    expect(presetsFor(false).some((p) => p.params.garden)).toBe(false);
  });
});
