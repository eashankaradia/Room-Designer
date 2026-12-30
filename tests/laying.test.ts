import { describe, expect, it } from "vitest";
import { LAID, PATTERNS, isDeck, layTile, layingOf } from "../src/lib/garden/laying";
import { boundaryHeightAt, boundaryIn, boundaryThickness, heightSteps, sideHeight } from "../src/lib/garden/boundaries";
import { drawnIn, edgeStrips, mitred } from "../src/lib/geometry/edging";
import { polygonAreaCm2 } from "../src/lib/geometry/areaShape";
import { FLOOR_MATERIALS } from "../src/lib/materials/floors";
import type { FloorMaterialId } from "../src/lib/types";
import type { Pt } from "../src/lib/geometry/shape";
import { createGarden, DEFAULT_GARDEN } from "../src/lib/garden/garden";
import { contentOf, syncedDesigns } from "../src/lib/designs";
import { mergeRoom } from "../src/lib/cloud/merge";
import { pointInPolygon } from "../src/lib/geometry/shape";

const ids = Object.keys(LAID) as FloorMaterialId[];
const covered = (t: ReturnType<typeof layTile>) => t.units.reduce((n, u) => n + polygonAreaCm2(u.pts), 0) / (t.wCm * t.dCm);

describe("laying patterns", () => {
  it("cover the ground exactly, whatever the material, size and pattern", () => {
    for (const id of ids)
      for (const p of PATTERNS.filter((x) => x.for.includes(LAID[id]!.kind)))
        for (const [longCm, wideCm] of [LAID[id]!.size, ...LAID[id]!.sizes]) {
          const t = layTile(layingOf(id, { pattern: p.id, longCm, wideCm })!);
          expect(covered(t), `${id} ${p.id} ${longCm}x${wideCm}`).toBeCloseTo(1, 4);
          expect(t.units.length).toBeLessThan(4000);
        }
  });
  it("leave no point uncovered or covered twice, across the repeat too", () => {
    for (const pattern of PATTERNS.map((p) => p.id)) {
      const t = layTile(layingOf("sandstone-paving", { pattern })!);
      for (let i = 0; i < 150; i++) {
        const q = { x: ((i * 73.137) % t.wCm) + 0.0123, z: ((i * 41.719) % t.dCm) + 0.0217 };
        let n = 0;
        for (const u of t.units) for (const dx of [-t.wCm, 0, t.wCm]) for (const dz of [-t.dCm, 0, t.dCm]) if (pointInPolygon(u.pts, { x: q.x + dx, z: q.z + dz }, 0)) n++;
        expect(n, `${pattern} at ${q.x},${q.z}`).toBe(1);
      }
    }
  });
  it("slabs keep the size typed in", () => {
    const t = layTile(layingOf("porcelain-paving", { longCm: 87, wideCm: 43 })!);
    const [a, , c] = t.units[0].pts;
    expect([c.x - a.x, c.z - a.z]).toEqual([87, 43]);
  });
  it("every laid material is in the list of grounds, and decks are known as decks", () => {
    for (const id of ids) expect(FLOOR_MATERIALS.some((m) => m.id === id && m.group === "Garden"), id).toBe(true);
    expect(isDeck("deck-teak")).toBe(true);
    expect(isDeck("lawn")).toBe(false);
  });
});

describe("edges", () => {
  const L: Pt[] = [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: 200 }, { x: 200, z: 200 }, { x: 200, z: 400 }, { x: 0, z: 400 }];
  it("a border and what's inside it make up the whole shape", () => {
    const r = drawnIn(L, 20)!;
    const strips = edgeStrips(r).reduce((n, s) => n + polygonAreaCm2(s.pts), 0);
    expect(strips + polygonAreaCm2(r.inner)).toBeCloseTo(polygonAreaCm2(L), 3);
    expect(r.inner[0]).toEqual({ x: 20, z: 20 });
  });
  it("is refused where the shape is too narrow", () => {
    expect(drawnIn([{ x: 0, z: 0 }, { x: 300, z: 0 }, { x: 300, z: 30 }, { x: 0, z: 30 }], 20)).toBeNull();
  });
  it("can run outside too", () => {
    expect(mitred(L, -5).inner[0]).toEqual({ x: -5, z: -5 });
  });
});

describe("fence sides", () => {
  it("step level by level to another height", () => {
    const s = heightSteps(900, 180, 100);
    expect(s[0]).toEqual([0, 180, 180]);
    expect(s[s.length - 1]).toEqual([720, 900, 100]);
    expect(heightSteps(900, 180)).toEqual([[0, 900, 180]]);
  });
  it("a gate is no taller than the lowest fence it stands in", () => {
    const b = { ...boundaryIn("closeboard"), endHeightCm: 100 };
    expect(boundaryHeightAt(b, 900, 10, 110)).toBe(180);
    expect(boundaryHeightAt(b, 900, 800, 890)).toBe(100);
    expect(boundaryHeightAt(b, 900, 170, 270)).toBe(160);
  });
  it("use the style's own thickness until one is typed in", () => {
    expect(boundaryThickness(boundaryIn("brick"))).toBe(22);
    expect(boundaryThickness({ ...boundaryIn("brick"), thicknessCm: 33 })).toBe(33);
    const g = createGarden("p", DEFAULT_GARDEN, []);
    const side = "east" as const;
    expect(sideHeight({ ...g, boundaries: { [side]: { ...boundaryIn("closeboard"), endHeightCm: 240 } } }, side)).toBe(240);
  });
});

describe("saving", () => {
  const g = createGarden("p", DEFAULT_GARDEN, []);
  it("each design keeps its own ground, and clearing it stays cleared", () => {
    const laid = { ...g, floorMaterial: "brick-paving" as const, floorLaying: { turnDeg: 45 } };
    expect(contentOf(laid).floorLaying).toEqual({ turnDeg: 45 });
    const saved = JSON.parse(JSON.stringify({ ...laid, designs: syncedDesigns(laid) })) as typeof g;
    const cleared = JSON.parse(JSON.stringify({ ...saved, floorLaying: undefined })) as typeof g;
    expect(syncedDesigns(cleared).find((d) => d.id === g.activeDesignId)!.floorLaying).toBeUndefined();
  });
  it("fences changed on one device reach a garden changed on another", () => {
    const here = { ...g, name: "Back garden" };
    const there = { ...g, boundary: boundaryIn("brick") };
    const out = mergeRoom(g, here, there);
    expect(out.name).toBe("Back garden");
    expect(out.boundary?.style).toBe("brick");
  });
});
