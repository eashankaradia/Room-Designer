import { describe, expect, it } from "vitest";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { shelfGlow } from "../src/lib/furniture/shelfGlow";
import type { ShelfGlow } from "../src/lib/types";

const piece = (id: string, ledGlow?: ShelfGlow) => {
  const p = placementFromPreset(PRESETS.find((x) => x.id === id)!, { lengthCm: 500, widthCm: 500, ceilingHeightCm: 240, furniture: [] });
  return { ...p, params: { ...p.params, led: true, ledGlow } };
};

describe("which way shelf lights glow", () => {
  it("glows below a floating shelf unless told otherwise", () => {
    const p = piece("shelf-floating");
    expect(shelfGlow(p)).toMatchObject([{ y0: -45, y1: 0 }]);
    expect(shelfGlow(p)[0].up).toBeFalsy();
  });
  it("glows above it, or on both sides", () => {
    const p = piece("shelf-floating", "above");
    expect(shelfGlow(p)).toMatchObject([{ y0: p.heightCm, y1: p.heightCm + 45, up: true }]);
    expect(shelfGlow(piece("shelf-floating", "both"))).toHaveLength(2);
  });
  it("never glows through the ceiling", () => {
    const p = { ...piece("shelf-floating", "above"), elevationCm: 220 };
    expect(shelfGlow(p, 240)[0].y1 + p.elevationCm).toBe(240);
  });
  it("glows up from the bottom of every space of a bookcase", () => {
    const down = shelfGlow(piece("bookcase-tall"));
    const up = shelfGlow(piece("bookcase-tall", "above"));
    expect(up).toEqual(down.map((a) => ({ ...a, up: true })));
    expect(shelfGlow(piece("bookcase-tall", "both"))).toHaveLength(down.length * 2);
  });
});
