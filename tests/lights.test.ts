import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { LIGHT_STYLES, lightGroups, pictureLightLayout, shadowSources, styledSources } from "../src/lib/furniture/lights";
import { LAMP_META, applyPreset, isLight, lampOf, lightOf, pointCandela, switchLights } from "../src/lib/lighting";
import { directLux, emittersOf } from "../src/lib/lightMap";
import { emitterLuxOn } from "../src/lib/mirrorGlow";
import { needsSupport } from "../src/lib/geometry/rest";
import { isWallPiece } from "../src/lib/geometry/drag";

const room = { ...createRoom("p", DEFAULT_ROOM_INPUT), lighting: applyPreset("warmEvening") };
const place = (id: string) => placementFromPreset(PRESETS.find((p) => p.id === id)!, room);
// a dressing table with a lit mirror and a monitor with a light bar are listed with the furniture, not the lights
const lit = PRESETS.filter((p) => isLight(p) && p.category !== "dressingTable" && p.category !== "monitor");

describe("light designs", () => {
  it.each(Object.keys(LIGHT_STYLES))("%s gives out exactly its lumens", (style) => {
    const p = place(`light-${style}`);
    const sources = styledSources(p)!;
    expect(sources.reduce((n, s) => n + s.share, 0)).toBeCloseTo(1, 6);
    for (const s of sources) expect(Math.hypot(...s.dir)).toBeCloseTo(1, 6);
    expect(emittersOf({ furniture: [p] }, room.lighting).reduce((n, e) => n + e.lumens, 0)).toBeCloseTo(LIGHT_STYLES[style as keyof typeof LIGHT_STYLES].lumens, 3);
    expect(lampOf(p)).toBe(LIGHT_STYLES[style as keyof typeof LIGHT_STYLES].lamp);
  });

  it("hang from the ceiling, go on the wall or stand, like the plain kinds", () => {
    for (const id of ["light-track", "light-flush"]) expect(place(id).elevationCm + place(id).heightCm).toBe(room.ceilingHeightCm);
    for (const id of ["light-upDown", "light-swing", "lamp-picture"]) {
      expect(isWallPiece(place(id))).toBe(true);
      expect(place(id).zCm).toBe(place(id).depthCm / 2);
    }
    for (const id of ["light-arc", "light-desk"]) expect(needsSupport(place(id))).toBe(true);
    expect(needsSupport(place("light-chandelier"))).toBe(false);
  });

  it("are each in one group of the menu", () => {
    const listed = lightGroups(PRESETS).flatMap((g) => g.items.map((p) => p.id));
    expect(listed.sort()).toEqual(lit.map((p) => p.id).sort());
  });
});

describe("pendants", () => {
  const pendants = ["lamp-pendant", "light-chandelier", "light-cluster", "light-row", "light-bar"];
  it.each(pendants)("%s lights what is below it far more than an even glow would", (id) => {
    const p = { ...place(id), xCm: 200, zCm: 150 };
    const emitters = emittersOf({ furniture: [p] }, room.lighting);
    const lumens = emitters.reduce((n, e) => n + e.lumens, 0);
    expect(lumens).toBeCloseTo(lightOf(p).lumens, 3);
    const table = 75;
    const lux = emitters.reduce((n, e) => n + directLux(e, 200, 150, table), 0);
    const even = pointCandela(lumens) / ((p.elevationCm - table) / 100) ** 2;
    expect(lux).toBeGreaterThan(2 * even);
  });
  it("lights a table about as well as a spotlight does", () => {
    const lux = (id: string) => emittersOf({ furniture: [{ ...place(id), xCm: 200, zCm: 150 }] }, room.lighting).reduce((n, e) => n + directLux(e, 200, 150, 75), 0);
    expect(lux("lamp-pendant") / lux("lamp-spot")).toBeGreaterThan(0.5);
  });
  it("still glows all round, and only its beam casts shadows", () => {
    const p = { ...place("lamp-pendant"), xCm: 200, zCm: 150 };
    const wall = { x: 0, z: 150, y: p.elevationCm + 20, n: [1, 0, 0] as [number, number, number] };
    expect(emittersOf({ furniture: [p] }, room.lighting).reduce((n, e) => n + emitterLuxOn(e, wall), 0)).toBeGreaterThan(0);
    expect(shadowSources(p)).toBe(1);
  });
});

describe("pictures with a light above", () => {
  const p = place("art-lit-portrait");
  it("are lights: listed, switched and lit like any other", () => {
    expect(p.category).toBe("wallArt");
    expect(isLight(p)).toBe(true);
    expect(LAMP_META[lampOf(p)].label).toBe("Picture light");
    const off = switchLights([p], room.lighting, null, false).furniture;
    expect(lightOf(off[0]).on).toBe(false);
    expect(emittersOf({ furniture: off }, room.lighting)).toHaveLength(0);
    expect(emittersOf({ furniture: [p] }, room.lighting).length).toBeGreaterThan(0);
  });
  it("an ordinary picture gives no light", () => {
    const plain = place("art-print");
    expect(isLight(plain)).toBe(false);
    expect(plain.light).toBeUndefined();
    expect(emittersOf({ furniture: [plain] }, room.lighting)).toHaveLength(0);
  });
  it("shine on the picture, whichever wall it is on", () => {
    const l = pictureLightLayout(p);
    expect(l.y).toBeGreaterThan(p.heightCm);
    for (const rotationDeg of [0, 90, 180, 270]) {
      const q = { ...p, rotationDeg, xCm: 200, zCm: 150 };
      const r = (rotationDeg * Math.PI) / 180;
      const n: [number, number, number] = [-Math.sin(r), 0, Math.cos(r)];
      const pose = { x: q.xCm + (n[0] * q.depthCm) / 2, z: q.zCm + (n[2] * q.depthCm) / 2, y: q.elevationCm + q.heightCm / 2, n };
      const lux = emittersOf({ furniture: [q] }, room.lighting).reduce((s, e) => s + emitterLuxOn(e, pose), 0);
      expect(lux).toBeGreaterThan(80);
      expect(lux).toBeLessThan(1500);
    }
  });
});
