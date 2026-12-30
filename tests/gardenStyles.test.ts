import { beforeEach, describe, expect, it } from "vitest";
import type { FurniturePlacement, Room } from "@/lib/types";
import { GARDEN_PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { GARDEN_STYLES, layOut, restyle } from "@/lib/garden/styles";
import { gardenItemOf } from "@/lib/garden/items";
import { groundUnder } from "@/lib/garden/ground";
import { roomNotices } from "@/lib/geometry/notices";
import { footprintParts, partsOverlap } from "@/lib/geometry/furniture";
import { outline, pointInPolygon } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";

const base: Room = { ...createGarden("home", DEFAULT_GARDEN, []), id: "g", lengthCm: 1000, widthCm: 1200, furniture: [] };
const corners = (pts: [number, number][]) => ({ points: pts.map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: pts.map((_, i) => `w${i}`) });
const GARDENS: Record<string, Room> = {
  "an ordinary one": base,
  "a small one": { ...base, lengthCm: 450, widthCm: 500 },
  "a long thin one": { ...base, lengthCm: 520, widthCm: 2400 },
  "a big one": { ...base, lengthCm: 2200, widthCm: 2600 },
  "an L": { ...base, lengthCm: 1400, widthCm: 1200, boundaries: undefined, shape: corners([[0, 0], [1400, 0], [1400, 1200], [700, 1200], [700, 600], [0, 600]]) },
  "a slanted one": { ...base, lengthCm: 1100, widthCm: 1000, boundaries: undefined, shape: corners([[0, 0], [900, 0], [1100, 1000], [100, 900]]) },
};
let n = 0;
const id = () => `n${n++}`;
const piece = (pid: string, patch: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(GARDEN_PRESETS.find((p) => p.id === pid)!, base), id: id(), xCm: 500, zCm: 600, ...patch });

describe("laying out a garden in a style", () => {
  for (const [what, garden] of Object.entries(GARDENS))
    it(`fits ${what}: everything inside, on the ground, and nothing standing in anything else`, () => {
      for (const s of GARDEN_STYLES) {
        const out = layOut(garden, [], s.id, id).furniture;
        expect(out.some((f) => f.name === "Patio"), s.id).toBe(true);
        expect(out.length).toBeLessThan(180);
        const things = out.filter((f) => f.category !== "gardenArea");
        for (const f of things) expect(Math.abs(f.elevationCm - groundUnder(f, out)), `${s.id} ${f.name}`).toBeLessThan(0.2);
        const solid = things.filter((f) => !gardenItemOf(f)?.heading && !gardenItemOf(f)?.overhead);
        for (const [i, f] of solid.entries()) {
          for (const q of footprintParts(f).flat()) expect(pointInPolygon(outline(garden), q, 1), `${s.id} ${f.name}`).toBe(true);
          for (const o of solid.slice(i + 1)) if (f.category !== "lighting" && o.category !== "lighting") expect(partsOverlap(footprintParts(f), footprintParts(o)), `${s.id} ${f.name} ${o.name}`).toBe(false);
        }
      }
    });

  it("leaves what you own where it is, and lays nothing else on it", () => {
    const mine = piece("garden-shed", { owned: true, xCm: 300, zCm: 900 });
    for (const s of GARDEN_STYLES) {
      const out = layOut({ ...base, furniture: [mine, piece("garden-tree")] }, [], s.id, id).furniture;
      expect(out.find((f) => f.id === mine.id)).toEqual(mine);
      for (const o of out) if (o.id !== mine.id && o.category !== "gardenArea" && !gardenItemOf(o)?.heading && !gardenItemOf(o)?.overhead) expect(partsOverlap(footprintParts(mine), footprintParts(o)), `${s.id} ${o.name}`).toBe(false);
    }
  });

  it("gives nothing to put right, and one bed where borders meet at a corner", () => {
    for (const s of GARDEN_STYLES) {
      const garden = { ...base, ...layOut(base, [], s.id, id) };
      expect(roomNotices(garden).showing.map((x) => x.message), s.id).toEqual([]);
      expect(garden.furniture.filter((f) => f.name === "Border")).toHaveLength(1);
    }
  });

  it("puts furniture in it whenever there is room", () => {
    for (const s of GARDEN_STYLES) expect(layOut(base, [], s.id, id).furniture.filter((f) => ["seating", "structures"].includes(gardenItemOf(f)?.group ?? "")).length, s.id).toBeGreaterThan(0);
  });
});

describe("a style in your own layout", () => {
  it("changes materials and nothing about where or how big anything is", () => {
    const room = { ...base, furniture: [piece("garden-area-patio"), piece("garden-area-raised-patio", { xCm: 200 }), piece("garden-area-decking"), piece("garden-diningSet"), piece("garden-lavender"), piece("garden-area-patio", { locked: true })] };
    for (const s of GARDEN_STYLES) {
      const r = restyle(room, s.id);
      const where = (fs: FurniturePlacement[]) => fs.map((f) => [f.id, f.xCm, f.zCm, f.widthCm, f.depthCm, f.heightCm, f.elevationCm, f.rotationDeg]);
      expect(where(r.furniture)).toEqual(where(room.furniture));
      expect(r.furniture[0].params.ground).toBe(s.paving.ground);
      expect(r.furniture[2].params.ground).toBe(s.deck.ground);
      expect(r.furniture[4]).toEqual(room.furniture[4]);
      expect(r.furniture[5]).toEqual(room.furniture[5]);
      expect(r.boundary!.style).toBe(s.fence.style);
      expect(r.boundary!.heightCm).toBe(room.boundary!.heightCm);
      expect(r.boundaries!.north).toEqual(room.boundaries!.north);
    }
  });
});

describe("as a new design", () => {
  beforeEach(() => useProjectStore.setState({ rooms: [structuredClone(base)] }));
  it("keeps the design you had, and goes with one undo", () => {
    const store = useProjectStore;
    const before = store.getState().rooms[0];
    store.temporal.getState().clear();
    const made = store.getState().addStyledDesign("g", "english", "new");
    const after = store.getState().rooms[0];
    expect(after.activeDesignId).toBe(made);
    expect(after.designs).toHaveLength(before.designs.length + 1);
    expect(after.designs[0].furniture).toEqual(before.furniture);
    expect(after.furniture.length).toBeGreaterThan(10);
    store.temporal.getState().undo();
    expect(store.getState().rooms[0].designs).toHaveLength(before.designs.length);
    expect(store.getState().rooms[0].activeDesignId).toBe(before.activeDesignId);
  });
});
