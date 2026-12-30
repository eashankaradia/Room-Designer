import { describe, expect, it } from "vitest";
import type { FurniturePlacement, Room } from "@/lib/types";
import { GARDEN_PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { gardenCost, gardenQuantities, groundParts, lineCost, withPrice } from "@/lib/garden/quantities";
import { houseAlong } from "@/lib/garden/ground";
import { wallsOf } from "@/lib/geometry/shape";
import { boundaryIn } from "@/lib/garden/boundaries";

const base: Room = { ...createGarden("home", { ...DEFAULT_GARDEN, againstHouse: false }, []), id: "g", lengthCm: 1000, widthCm: 800, furniture: [], boundaries: undefined, boundary: boundaryIn("closeboard"), features: [] };
let n = 0;
const piece = (id: string, patch: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const p = placementFromPreset(GARDEN_PRESETS.find((q) => q.id === id)!, base);
  return { ...p, id: `p${++n}`, xCm: 500, zCm: 400, rotationDeg: 0, elevationCm: 0, ...patch, params: { ...p.params, ...patch.params } };
};
const measure = (furniture: FurniturePlacement[], patch: Partial<Room> = {}) => gardenQuantities({ ...base, ...patch, furniture }, [], []);
const kind = (q: ReturnType<typeof measure>, k: string) => q.sizes.byKind.find((b) => b.kind === k)?.m2 ?? 0;
const line = (q: ReturnType<typeof measure>, key: string) => q.lines.find((l) => l.key.startsWith(key));
const total = (q: ReturnType<typeof measure>) => q.sizes.byKind.reduce((t, b) => t + b.m2, 0);

describe("what a garden measures", () => {
  it("counts every bit of ground once, whatever lies on what", () => {
    const patio = piece("garden-area-patio"); // 4 × 3 m
    const deck = piece("garden-area-decking", { xCm: 600 }); // 4 × 3 m, 1 m along, and higher
    const pond = piece("garden-area-pond", { xCm: 200, zCm: 700 });
    const q = measure([patio, deck, pond]);
    expect(kind(q, "decking")).toBeCloseTo(12, 3);
    expect(kind(q, "patio")).toBeCloseTo(3, 3);
    expect(kind(q, "water")).toBeCloseTo((Math.PI * 2.4 * 1.7) / 4, 3);
    expect(total(q)).toBeCloseTo(80, 1);
    expect(q.sizes.areaM2).toBe(80);
    expect(q.sizes.edgeM).toBe(36);
  });

  it("leaves out what hangs over the edge of the garden", () => {
    const q = measure([piece("garden-area-patio", { xCm: 0 })]);
    expect(kind(q, "patio")).toBeCloseTo(6, 3);
    expect(total(q)).toBeCloseTo(80, 2);
  });

  it("sees a sunken area in a patio, and a round one at its true size", () => {
    const patio = piece("garden-area-patio", { widthCm: 600, depthCm: 600 });
    const pit = piece("garden-area-sunken-seating", { widthCm: 300, depthCm: 200 });
    const parts = groundParts({ ...base, furniture: [patio, pit] }, []);
    expect(parts.find((p) => p.area?.id === pit.id)!.cm2).toBeCloseTo(60000, 0);
    expect(parts.find((p) => p.area?.id === patio.id)!.cm2).toBeCloseTo(300000, 0);
    expect(kind(measure([piece("garden-area-patio-round")]), "patio")).toBeCloseTo((Math.PI * 9) / 4, 5);
  });

  it("measures an area drawn to a shape of its own", () => {
    const outline = { points: [{ xCm: -200, zCm: -150 }, { xCm: 200, zCm: -150 }, { xCm: 200, zCm: 0 }, { xCm: 0, zCm: 0 }, { xCm: 0, zCm: 150 }, { xCm: -200, zCm: 150 }] };
    expect(kind(measure([piece("garden-area-patio", { params: { outline } })]), "patio")).toBeCloseTo(9, 3);
  });
});

describe("what to order", () => {
  it("allows for cutting, and more for herringbone", () => {
    const plain = piece("garden-area-patio", { params: { ground: "porcelain-paving" } });
    const q = measure([plain]);
    expect(line(q, "paving:porcelain")).toMatchObject({ measured: { unit: "m²" }, order: { amount: 14, unit: "m²" } });
    expect(line(q, "paving:porcelain")!.measured!.amount).toBeCloseTo(12, 3);
    expect(line(q, "sub-base")!.order).toEqual({ amount: 2.4, unit: "tonnes" });
    const herring = measure([{ ...plain, params: { ...plain.params, laying: { pattern: "herringbone" } } }]);
    expect(line(herring, "paving:porcelain")!.how).toContain("15%");
  });

  it("gives decking in metres of board, and gravel by weight", () => {
    const q = measure([piece("garden-area-decking", { xCm: 250 }), piece("garden-area-gravel-area", { xCm: 800 })]);
    // 12 m² + 10% over boards 12 cm wide and 6 mm apart
    expect(line(q, "deck:")!.order).toEqual({ amount: 105, unit: "m" });
    expect(line(q, "loose:gravel")!.order).toEqual({ amount: 0.5, unit: "tonnes" });
  });

  it("counts fences by side, without the gate, the house or an open side", () => {
    const gate = { type: "door", id: "gate", wall: "east", label: "Gate", offsetCm: 100, widthCm: 100, heightCm: 180, elevationCm: 0 } as Room["features"][number];
    const q = measure([], { features: [gate], boundaries: { north: boundaryIn("house"), west: boundaryIn("open"), south: { ...boundaryIn("brick"), heightCm: 200 } } });
    expect(q.sizes.boundaryM).toBeCloseTo(17, 5);
    expect(line(q, "fence:closeboard")).toMatchObject({ measured: { amount: 7, unit: "m" }, order: { amount: 4, unit: "panels" } });
    expect(line(q, "wall:brick")!.order).toEqual({ amount: 22, unit: "m²" });
    expect(line(q, "gate:")!.order.amount).toBe(1);
  });

  it("has no fence where a room of the house stands on the line", () => {
    const wall = wallsOf(base)[0]; // the top side, left to right
    const room = (x0: number, x1: number, z = 0) => [{ x: x0, z: z - 300 }, { x: x1, z: z - 300 }, { x: x1, z }, { x: x0, z }];
    expect(houseAlong(wall, [room(200, 500), room(510, 700)])).toEqual([[200, 700]]);
    expect(houseAlong(wall, [room(-100, 300, 80)])).toEqual([[0, 300]]);
    // a garden a little way off keeps its fence
    expect(houseAlong(wall, [room(200, 500, -40)])).toEqual([]);
  });

  it("estimates digging out and building up", () => {
    const q = measure([piece("garden-area-sunken-seating", { xCm: 250 }), piece("garden-area-raised-patio", { xCm: 750 })]);
    expect(line(q, "dig")!.order.amount).toBeCloseTo(3.6 * 3.6 * 0.42, 0);
    expect(line(q, "fill")!.order.amount).toBeCloseTo(12 * 0.45, 0);
    expect(line(q, "retaining:stone")!.order.amount).toBeCloseTo(6.5, 1);
  });

  it("counts plants and furniture you don't own", () => {
    const l = piece("garden-lavender");
    const q = measure([l, { ...l, id: "b" }, { ...l, id: "c", owned: true }]);
    expect(q.lines.filter((x) => x.group === "Plants and furniture")).toMatchObject([{ counted: true, order: { amount: 2, unit: "each" } }]);
  });
});

describe("your prices", () => {
  it("adds up what has a price and says how much hasn't", () => {
    const q = measure([piece("garden-area-patio", { params: { ground: "porcelain-paving" } })]);
    const paving = line(q, "paving:")!;
    let prices = withPrice(undefined, paving.key, 40);
    expect(lineCost(paving, prices)).toEqual({ amount: 560, currency: "GBP" });
    expect(gardenCost(q.lines, prices)).toEqual({ totals: [{ amount: 560, currency: "GBP" }], unpriced: q.lines.length - 1 });
    prices = withPrice(prices, paving.key, null);
    expect(prices).toBeUndefined();
  });
});
