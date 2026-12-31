import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { shadowSources, styledSources } from "../src/lib/furniture/lights";
import { LOOKS, applyLook, currentLook } from "../src/lib/furniture/looks";
import { SHADES, chooseShade, shadeFinish, shadeOf, shadePicture, shadePresets, takesShade } from "../src/lib/furniture/shades";
import { shadePoints, type SpecialShade } from "../src/components/viewport/furniture/shades";
import { applyPreset, lightOf } from "../src/lib/lighting";
import { emittersOf } from "../src/lib/lightMap";
import type { FurniturePlacement } from "../src/lib/types";

const room = { ...createRoom("p", DEFAULT_ROOM_INPUT), lighting: applyPreset("warmEvening") };
const place = (id: string) => placementFromPreset(PRESETS.find((p) => p.id === id)!, room);
const change = (f: FurniturePlacement, to: (typeof SHADES)[number]["id"]): FurniturePlacement => {
  const { params, extra } = chooseShade(f, to);
  return { ...f, ...extra, params: { ...f.params, ...params } };
};
const KINDS = ["lamp-pendant", "lamp-ceiling", "lamp-wall", "lamp-floor", "lamp-table"];

describe("lamp shades", () => {
  // when this fails: start the app, then run node scripts/previews/shades.mjs
  it("each have a small picture to choose from", () => {
    for (const s of SHADES) {
      expect(existsSync(`public${shadePicture(s.id)}`), s.id).toBe(true);
      expect(statSync(`public${shadePicture(s.id)}`).size).toBeLessThan(20_000);
    }
  });

  it("are few enough points to stay smooth on a phone, at any size", () => {
    for (const s of SHADES) {
      if (["drum", "cone", "globe", "dome", "none", "metalDome"].includes(s.id)) continue;
      for (const [r, h] of [[8, 18], [22, 30], [60, 60]]) {
        const n = shadePoints(s.id as Exclude<SpecialShade, "metalDome">, r, h);
        expect(n, s.id).toBeGreaterThan(100);
        expect(n, s.id).toBeLessThan(60_000);
      }
    }
  });

  it("give out all of a lamp's light, whatever the shade", () => {
    for (const id of KINDS)
      for (const s of SHADES) {
        const p = change(place(id), s.id);
        expect(emittersOf({ furniture: [p] }, room.lighting).reduce((n, e) => n + e.lumens, 0), `${id} ${s.id}`).toBeCloseTo(lightOf(p).lumens, 3);
        expect(shadowSources(p)).toBe(1);
      }
  });

  it("of metal send more light down than cloth does", () => {
    const down = (p: FurniturePlacement) => styledSources(p)!.filter((s) => s.kind === "spot").reduce((n, s) => n + s.share, 0);
    expect(down(change(place("lamp-pendant"), "metalDome"))).toBeGreaterThan(down(place("lamp-pendant")));
    expect(down(change(place("lamp-table"), "metalDome"))).toBeGreaterThan(0.5);
  });

  it("keep the colour picked while the stuff is the same, and come as sold when it isn't", () => {
    const own = { ...place("lamp-table"), color: "#7a2f2c", finish: { main: "velvet" as const, accent: "brass" as const } };
    expect(change(own, "pleated")).toMatchObject({ color: "#7a2f2c", finish: { main: "velvet" } });
    const metal = change(own, "metalDome");
    expect(metal.color).toBe("#3c4a42");
    expect(metal.finish).toEqual({ main: undefined, mainPolish: undefined, accent: "brass" });
    expect(change(metal, "drum").color).toBe("#f1e7d6");
  });

  it("can be chosen on plain lamps, not on spotlights, outdoor lamps or designs of their own", () => {
    for (const id of [...KINDS, "light-tripod"]) expect(takesShade(place(id)), id).toBe(true);
    for (const id of ["lamp-spot", "lamp-strip", "lamp-picture", "light-mushroom", "garden-light-lantern", "sofa-3"]) expect(takesShade(place(id)), id).toBe(false);
  });

  it("stay glass or paper when a ready-made look is picked, and the look shows as chosen", () => {
    for (const s of SHADES)
      for (const l of LOOKS) {
        const p = change(place("lamp-pendant"), s.id);
        const dressed = { ...p, ...applyLook(p, l) };
        expect(shadeOf(dressed)!.id).toBe(s.id);
        // two looks share a black metal, so either may show
        expect(LOOKS.filter((x) => applyLook(p, x).color === dressed.color).map((x) => x.id), `${s.id} ${l.id}`).toContain(currentLook(dressed));
        if (s.group === "Glass" && s.finish) expect(dressed.finish!.main).toBe(shadeFinish(p));
      }
  });

  it("are sold on lamps of their own, with no name used twice", () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of shadePresets()) expect(shadeOf(p)?.id).toBe(p.params.shade);
  });
});
