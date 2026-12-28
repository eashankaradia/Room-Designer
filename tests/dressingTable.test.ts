import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, newLight, placementFromPreset } from "../src/lib/furniture/catalog";
import * as THREE from "three";
import { buildDressingTable, type BuiltDesign } from "../src/components/viewport/furniture/dressing/buildDressingTable";
import { storageSpaces } from "../src/lib/furniture/storage";
import { TABLE_DESIGNS, dressingMirror, dressingTop, guessTableDesign, mirrorBulbs, mirrorWings, openTableSpaces, setDressingMirror, setTableDesign } from "../src/lib/furniture/dressingTable";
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

describe("dressing table designs", () => {
  const designs = (Object.keys(TABLE_DESIGNS) as Array<keyof typeof TABLE_DESIGNS>).filter((d): d is BuiltDesign => d !== "classic");
  const boxOf = (d: BuiltDesign, p: FurniturePlacement) => {
    const box = new THREE.Box3();
    for (const { geometry } of buildDressingTable(d, p, p.params.withMirror)) {
      geometry.computeBoundingBox();
      box.union(geometry.boundingBox!);
    }
    return box;
  };

  it("each can be added ready-made, and is drawn at its own size at any size", () => {
    for (const d of designs)
      for (const by of [0.7, 1, 1.4]) {
        const base = place(`dressing-table-${d}`);
        expect(base.params.tableDesign).toBe(d);
        const p = { ...base, widthCm: base.widthCm * by, depthCm: base.depthCm * by };
        const box = boxOf(d, p);
        expect(Math.abs(box.max.x - box.min.x - p.widthCm), `${d} width`).toBeLessThan(1);
        expect(Math.abs(box.min.z + p.depthCm / 2), `${d} back`).toBeLessThan(1);
        // handles may stand out a little
        expect(box.max.z - p.depthCm / 2, `${d} front`).toBeLessThan(2.5);
        expect(box.max.z - p.depthCm / 2, `${d} front`).toBeGreaterThan(-1);
        expect(box.min.y, `${d} floor`).toBeGreaterThan(-0.05);
        expect(box.max.y, `${d} top`).toBeCloseTo(d === "shelves" ? p.heightCm : dressingTop(p), 0);
      }
  });

  it("the mirror, its wings and its lights stay over the table", () => {
    for (const d of designs)
      for (const tableMirror of ["rect", "round", "arch", "triple"] as const) {
        const p = place(`dressing-table-${d}`);
        const lit: FurniturePlacement = { ...p, params: { ...p.params, tableMirror, mirrorLights: "bulbs" } };
        const m = dressingMirror(lit)!;
        const wings = m.shape === "triple" ? 2 * mirrorWings(m).w * Math.cos(mirrorWings(m).turn) : 0;
        const shelves = openTableSpaces(lit).filter((s) => s.key !== "left").length ? 2 * (Math.min(24, p.widthCm * 0.2)) : 0;
        expect(m.w + wings + shelves, `${d} ${tableMirror}`).toBeLessThanOrEqual(p.widthCm);
        expect(m.y + m.h).toBeLessThanOrEqual(p.heightCm);
        const bulbs = mirrorBulbs(m);
        expect(bulbs.length).toBeGreaterThan(6);
        for (const [x, y] of bulbs) expect(Math.abs(x) <= m.w / 2 && y >= 0 && y <= m.h).toBe(true);
        bulbs.forEach((a, i) => bulbs.slice(i + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${d} ${tableMirror}`).toBeGreaterThan(m.band * 0.8)));
      }
  });

  it("any table can change design and back, keeping its size, colours and tabletop", () => {
    const table = place("dressing-table");
    for (const d of designs) {
      const c = setTableDesign(table, d);
      const next: FurniturePlacement = { ...table, ...c.extra, params: { ...table.params, ...c.params } };
      expect(dressingTop(next)).toBe(dressingTop(table));
      expect(dressingMirror(next), d).not.toBeNull();
      const back = setTableDesign(next, "classic");
      expect({ ...next, ...back.extra, params: { ...next.params, ...back.params } }).toEqual({ ...table, params: { ...table.params, tableDesign: undefined, tableMirror: undefined } });
      const bare = change(table, false);
      expect(setTableDesign(bare, d).extra.heightCm).toBe(bare.heightCm);
    }
  });

  it("each names its storage, and things on open shelves can be seen", () => {
    for (const d of designs) {
      const spaces = storageSpaces(place(`dressing-table-${d}`));
      expect(spaces.length, d).toBeGreaterThan(0);
      expect(new Set(spaces.map((s) => s.key)).size, d).toBe(spaces.length);
      expect(spaces.some((s) => s.visible), d).toBe(d === "scandi" || d === "shelves");
      for (const s of spaces) expect(s.clear, `${d} ${s.name}`).toBeGreaterThan(8);
    }
  });

  it("a shop's name picks the design", () => {
    expect(guessTableDesign("Hollywood Vanity Table with LED Bulbs")).toBe("hollywood");
    expect(guessTableDesign("Lift-top dressing table")).toBe("liftUp");
    expect(guessTableDesign("Kyle dressing table")).toBe("classic");
  });
});
