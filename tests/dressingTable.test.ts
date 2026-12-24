import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, newLight, placementFromPreset } from "../src/lib/furniture/catalog";
import { dressingMirror, dressingTop, mirrorBulbs, setDressingMirror } from "../src/lib/furniture/dressingTable";
import { styledSources } from "../src/lib/furniture/lights";
import { surfaceHeight } from "../src/lib/geometry/furniture";
import { LAMP_META, applyPreset, isLight, lampOf, switchLights } from "../src/lib/lighting";
import { emittersOf } from "../src/lib/lightMap";
import { emitterLuxOn, mirrorCount } from "../src/lib/mirrorGlow";
import type { FurniturePlacement } from "../src/lib/types";

const room = { ...createRoom("p", DEFAULT_ROOM_INPUT), lighting: applyPreset("warmEvening") };
const place = (id: string) => placementFromPreset(PRESETS.find((p) => p.id === id)!, room);
const change = (p: FurniturePlacement, on: boolean): FurniturePlacement => {
  const c = setDressingMirror(p, on);
  return { ...p, ...c.extra, params: { ...p.params, ...c.params } };
};

describe("dressing table mirror", () => {
  it("comes off and goes back on without moving the tabletop", () => {
    const table = place("dressing-table");
    const bare = change(table, false);
    expect(dressingMirror(bare)).toBeNull();
    expect(mirrorCount([bare])).toBe(0);
    expect(bare.heightCm).toBe(dressingTop(table));
    expect(surfaceHeight(bare)).toBe(surfaceHeight(table));
    const back = change(bare, true);
    expect(dressingMirror(back)).toEqual(dressingMirror(table));
    expect(surfaceHeight(back)).toBe(surfaceHeight(table));
  });

  it("the ready-made one without a mirror matches taking it off", () => {
    expect(place("dressing-table-plain").heightCm).toBe(change(place("dressing-table"), false).heightCm);
  });
});

describe("lights on a dressing table's mirror", () => {
  const lit = place("dressing-table-lights");
  it("make it a light that switches like any other", () => {
    expect(isLight(place("dressing-table"))).toBe(false);
    expect(isLight(lit)).toBe(true);
    expect(LAMP_META[lampOf(lit)].label).toBe("Mirror lights");
    expect(lit.light).toEqual(newLight(lit.params));
    const lumens = (f: FurniturePlacement[]) => emittersOf({ furniture: f }, room.lighting).reduce((n, e) => n + e.lumens, 0);
    expect(lumens([lit])).toBeCloseTo(lit.light!.lumens, 3);
    expect(lumens(switchLights([lit], room.lighting, lit.id, false).furniture)).toBe(0);
  });
  it("go with the mirror when it is taken off", () => {
    const bare = change(lit, false);
    expect(isLight(bare)).toBe(false);
    expect(styledSources(bare)).toBeNull();
    expect(isLight(change(bare, true))).toBe(true);
  });
  it("are one light however many bulbs, so phones stay smooth", () => expect(styledSources(lit)).toHaveLength(1));
  it("light whoever sits in front, not the mirror itself", () => {
    const m = dressingMirror(lit)!;
    const p = { ...lit, xCm: 200, zCm: 100 };
    const glassZ = p.zCm + m.z + m.d / 2;
    const lux = (z: number, n: [number, number, number]) => emittersOf({ furniture: [p] }, room.lighting).reduce((s, e) => s + emitterLuxOn(e, { x: 200, y: m.y + m.h / 2, z, n }), 0);
    expect(lux(glassZ + 60, [0, 0, -1])).toBeGreaterThan(100);
    expect(lux(glassZ, [0, 0, 1])).toBe(0);
  });
  it("sit on the frame, clear of each other", () => {
    for (const widthCm of [60, 110, 160]) {
      const m = dressingMirror({ ...lit, widthCm })!;
      const bulbs = mirrorBulbs(m);
      for (const [x, y] of bulbs) expect(Math.abs(x) > m.w / 2 - m.band || y > m.h - m.band).toBe(true);
      bulbs.forEach((a, i) => bulbs.slice(i + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(m.band * 0.8)));
    }
  });
});
