import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reliefPixels } from "@/components/viewport/surfaceMaterials";
import { panelGeometry } from "@/components/viewport/furniture/TvPanelModel";
import { SURFACE_FINISHES, polished, surfaceFinish, takesPolish } from "@/lib/materials/surfaces";
import { SWATCHES, SWATCH_COLUMNS, swatchStyle } from "@/lib/materials/swatches";
import pictures from "@/lib/materials/textures.json";
import { applyLook, currentLook, isCloth, LOOKS } from "@/lib/furniture/looks";
import { partLook, partsOf, setPart } from "@/lib/furniture/parts";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";

const piece = (id: string) => placementFromPreset(PRESETS.find((p) => p.id === id)!, { lengthCm: 500, widthCm: 400, ceilingHeightCm: 240, furniture: [] });

/** A height picture `size` across, white where `high` says so. */
const heights = (size: number, high: (x: number, y: number) => boolean) => {
  const d = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) d.fill(high(x, y) ? 255 : 0, (y * size + x) * 4, (y * size + x) * 4 + 4);
  return d;
};

describe("relief drawn from height pictures", () => {
  it("leans nowhere on a flat surface", () => {
    const d = heights(8, () => true);
    reliefPixels(d, 8, 0.1, 10, [1, 1]);
    for (let i = 0; i < d.length; i += 4) expect([d[i], d[i + 1]].every((v) => Math.abs(v - 128) <= 1)).toBe(true);
  });
  it("leans opposite ways on the two sides of a ridge, and joins up at the edges", () => {
    const d = heights(16, (x) => x >= 6 && x < 10);
    reliefPixels(d, 16, 0.5, 10, [1, 1]);
    const lean = (x: number) => d[(8 * 16 + x) * 4] - 128;
    expect(Math.sign(lean(5))).toBe(-Math.sign(lean(10)));
    expect(Math.abs(lean(5))).toBeGreaterThan(5);
    expect(Math.abs(lean(0))).toBeLessThanOrEqual(1);
  });
  it("is duller in the hollows than on top where the finish says so", () => {
    const d = heights(16, (x) => x < 8);
    reliefPixels(d, 16, 0.1, 10, [1.2, 0.8]);
    expect(d[(8 * 16 + 12) * 4 + 2]).toBeGreaterThan(d[(8 * 16 + 3) * 4 + 2]);
  });
});

describe("grain", () => {
  it("follows the strips of a panel that is wider than it is tall", () => {
    for (const panelStyle of ["fluted", "slats"] as const) {
      const { front } = panelGeometry({ panelStyle }, 120, 240, 4);
      // 0 is along the strips, which the panel is then turned to stand upright
      expect(front.getAttribute("grain").getX(0)).toBe(0);
    }
  });
});

describe("shine", () => {
  it("runs from matt to gloss on wood and on metal, and leaves a finish alone until chosen", () => {
    for (const id of ["oak", "brass"] as const) {
      const def = surfaceFinish(id);
      const r = (["matt", "satin", "gloss"] as const).map((p) => polished(def, p).roughness);
      expect(r[0]).toBeGreaterThan(r[1]);
      expect(r[1]).toBeGreaterThan(r[2]);
      expect(polished(def, undefined).roughness).toBe(def.roughness);
    }
  });
  it("is offered on hard materials and leather, not on cloth, cane or glass", () => {
    expect(["oak", "brass", "marble", "leather", undefined].every((id) => takesPolish(id as never))).toBe(true);
    expect(["linen", "velvet", "wool", "rattan", "clearGlass"].some((id) => takesPolish(id as never))).toBe(false);
  });
  it("is kept for the piece and each part, and carries to parts that match", () => {
    const f = { ...piece("sideboard"), finish: { main: "oak" as const, mainPolish: "gloss" as const } };
    const fronts = partsOf(f).find((d) => d.id === "fronts")!;
    expect(partLook(f, fronts)).toMatchObject({ finish: "oak", polish: "gloss", own: false });
    const own = { ...f, params: { ...f.params, ...setPart(f.params, "fronts", { color: "#ffffff", finish: "lacquer", polish: "matt" }) } };
    expect(partLook(JSON.parse(JSON.stringify(own)), fronts)).toMatchObject({ polish: "matt", own: true });
  });
  it("goes when a ready-made look is put on, and a look given a shine is no longer that look", () => {
    const f = { ...piece("sideboard"), finish: { mainPolish: "gloss" as const } };
    const styled = { ...f, ...applyLook(f, LOOKS[0]) };
    expect(styled.finish?.mainPolish).toBeUndefined();
    expect(currentLook(styled)).toBe(LOOKS[0].id);
    expect(currentLook({ ...styled, finish: { ...styled.finish, mainPolish: "gloss" } })).toBeUndefined();
  });
  it("knows cloth from board", () => {
    expect(isCloth(piece("sideboard"), "main")).toBe(false);
    expect(isCloth({ category: "sofa", params: {} }, "main")).toBe(true);
    expect(isCloth({ category: "sofa", params: {} }, "accent")).toBe(false);
  });
});

describe("the material picker", () => {
  it("has a place on the sheet for every finish, no two the same", () => {
    expect(SWATCHES).toHaveLength(SURFACE_FINISHES.length);
    expect(new Set(SWATCHES.map((id) => swatchStyle(id).backgroundPosition)).size).toBe(SURFACE_FINISHES.length);
    expect(SWATCH_COLUMNS).toBeGreaterThan(1);
    expect(existsSync("public/materials/swatches.webp")).toBe(true);
  });
  it("has small and large pictures for every surface that says it has them", () => {
    for (const [id, p] of Object.entries(pictures) as Array<[string, { colour?: boolean; height?: boolean }]>)
      for (const end of [...(p.colour ? ["", "-small"] : []), ...(p.height ? ["-height", "-height-small"] : [])]) expect(existsSync(`public/materials/${id}${end}.webp`), id + end).toBe(true);
  });
});
