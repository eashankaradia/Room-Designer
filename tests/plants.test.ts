import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { PLANT_ORDER, PLANT_SPECIES, plantPatch, plantSpeciesFromName, plantPresets } from "../src/lib/furniture/plants";
import { buildPlant, unitBounds } from "../src/lib/furniture/plantModel";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";

function boundsOf(species: Parameters<typeof buildPlant>[0]["species"], m: ReturnType<typeof buildPlant>) {
  const ub = unitBounds(species);
  const box = new THREE.Box3(new THREE.Vector3(m.pot.x - m.pot.widthCm / 2, m.pot.y0, m.pot.z - m.pot.depthCm / 2), new THREE.Vector3(m.pot.x + m.pot.widthCm / 2, m.pot.y0 + m.pot.heightCm, m.pot.z + m.pot.depthCm / 2));
  const tmp = new THREE.Box3();
  for (const p of m.parts) box.union(tmp.copy(ub[p.g]).applyMatrix4(p.matrix));
  return box;
}

describe("plant library", () => {
  it("has many species, each in its sizes, as presets", () => {
    expect(PLANT_ORDER.length).toBeGreaterThanOrEqual(15);
    const presets = plantPresets();
    expect(presets.length).toBe(PLANT_ORDER.reduce((n, s) => n + PLANT_SPECIES[s].sizes.length, 0));
    expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
    for (const p of presets) expect(PRESETS.some((x) => x.id === p.id)).toBe(true);
    // the original floor plant is still there, with no species (the old model)
    expect(PRESETS.find((p) => p.id === "plant")?.params.plantSpecies).toBeUndefined();
  });

  it.each(plantPresets().map((p) => [p.id, p] as const))("%s fills exactly its stored size", (_id, preset) => {
    for (const seed of [1, 77, 4242]) {
      const m = buildPlant({ species: preset.params.plantSpecies!, size: preset.params.plantSize, widthCm: preset.widthCm, depthCm: preset.depthCm, heightCm: preset.heightCm, potStyle: preset.params.potStyle, potCm: preset.params.potCm, hanging: preset.params.hanging, seed });
      const b = boundsOf(preset.params.plantSpecies!, m);
      expect(b.max.x - b.min.x).toBeCloseTo(preset.widthCm, 0);
      expect(b.max.z - b.min.z).toBeCloseTo(preset.depthCm, 0);
      expect(b.min.y).toBeCloseTo(0, 0);
      expect(b.max.y).toBeCloseTo(preset.heightCm, 0);
      expect(m.pot.widthCm).toBeLessThanOrEqual(preset.widthCm + 0.01);
      // the pot keeps its real proportions (not squashed by the fit)
      expect(m.pot.heightCm / m.pot.widthCm).toBeGreaterThan(0.12);
      expect(m.parts.length).toBeGreaterThanOrEqual(3);
      expect(m.parts.length).toBeLessThan(2500);
    }
  });

  it("hangs hanging plants from the ceiling", () => {
    const pre = PRESETS.find((p) => p.id === "plant-pothos-tall")!;
    const pl = placementFromPreset(pre, { lengthCm: 400, widthCm: 300, ceilingHeightCm: 240, furniture: [] });
    expect(pl.elevationCm).toBe(240 - pre.heightCm);
  });

  it("switching species keeps to sizes it comes in", () => {
    expect(plantPatch("bonsai", "tall").params.plantSize).toBe("medium");
    expect(plantPatch("monstera", "tall").heightCm).toBe(150);
  });

  it("recognises plants in product names", () => {
    expect(plantSpeciesFromName("Artificial Fiddle Leaf Fig Tree 150cm")).toBe("fiddleLeafFig");
    expect(plantSpeciesFromName("Monstera Deliciosa in Pot")).toBe("monstera");
    expect(plantSpeciesFromName("Faux Olive Tree")).toBe("olive");
    expect(plantSpeciesFromName("Large Planter")).toBeNull();
  });
});
