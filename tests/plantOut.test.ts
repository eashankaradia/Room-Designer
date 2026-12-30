import { beforeEach, describe, expect, it } from "vitest";
import { alongWith, together } from "@/lib/furniture/groups";
import { placementFromPreset } from "@/lib/furniture/catalog";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { gardenPresets } from "@/lib/garden/items";
import { MOST_AT_ONCE, WHOLE, edgeSpots, fillSpots, plantOut, plantingPlan, plantSpots } from "@/lib/garden/plantOut";
import { outline, pointInPolygon } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FurniturePlacement, Room } from "@/lib/types";

const garden: Room = { ...createGarden("home", DEFAULT_GARDEN, []), id: "g", lengthCm: 1000, widthCm: 800, furniture: [] };
const lavender = (id = "p", xCm = 200, zCm = 200): FurniturePlacement => ({ ...placementFromPreset(gardenPresets().find((p) => p.params.garden === "lavender")!, garden), id, xCm, zCm, elevationCm: 0, rotationDeg: 0 });
const bed = (): FurniturePlacement => ({ ...lavender("bed", 500, 400), category: "gardenArea", widthCm: 400, depthCm: 200, heightCm: 4, params: { area: "flowerBed", ground: "soil" } });
let n = 0;
const id = () => `new${n++}`;
const square = [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: 400 }, { x: 0, z: 400 }];
const L = [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: 200 }, { x: 200, z: 200 }, { x: 200, z: 400 }, { x: 0, z: 400 }];

describe("planting many at once", () => {
  it("fills a shape without leaving it, evenly spaced", () => {
    for (const shape of [square, L]) {
      const spots = fillSpots(shape, 50, 25);
      expect(spots.length).toBeGreaterThan(20);
      for (const [i, p] of spots.entries()) {
        expect(pointInPolygon(shape, p)).toBe(true);
        for (const q of spots.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(49.9);
      }
    }
    expect(fillSpots(L, 50, 25).length).toBeLessThan(fillSpots(square, 50, 25).length);
    expect(fillSpots([{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 20 }, { x: 0, z: 20 }], 90, 45)).toHaveLength(1);
  });

  it("goes along an edge, set in from it and facing in, whichever way the shape was drawn", () => {
    for (const shape of [square, [...square].reverse()]) {
      const top = shape.findIndex((p, i) => p.z === 0 && shape[(i + 1) % 4].z === 0);
      const spots = edgeSpots(shape, 30, 60, top);
      expect(spots.length).toBeGreaterThanOrEqual(6);
      for (const p of spots) {
        expect(p.z).toBeCloseTo(30);
        expect(p.rotationDeg % 360).toBeCloseTo(0); // its front is to the south, away from the top edge
      }
    }
    const left = edgeSpots(square, 30, 60, 3);
    expect(left[0].x).toBeCloseTo(30);
    expect(left[0].rotationDeg).toBeCloseTo(270); // front to the east
    const round = edgeSpots(L, 20, 40);
    expect(round.length).toBeGreaterThan(25);
    for (const p of round) expect(pointInPolygon(L, p)).toBe(true);
  });

  it("makes a row from the plant itself, stopping at the edge of the garden", () => {
    expect(plantSpots(lavender(), { how: "row", count: 4, directionDeg: 90 }, { spacingCm: 50, natural: false }, garden).map((p) => [p.x, p.z])).toEqual([[200, 250], [200, 300], [200, 350], [200, 400]]);
    expect(plantSpots(lavender(), { how: "row", count: 50, directionDeg: 0 }, { spacingCm: 100, natural: false }, garden)).toHaveLength(8);
  });

  it("keeps off what is already there, out of the pond, and off the patio", () => {
    const pond: FurniturePlacement = { ...bed(), id: "pond", params: { area: "pond" } };
    const patio: FurniturePlacement = { ...bed(), id: "patio", params: { area: "plain", ground: "sandstone-paving" } };
    const o = { spacingCm: 100, natural: false };
    const open = plantSpots(lavender(), { how: "fill", of: WHOLE }, o, garden).length;
    for (const area of [pond, patio]) {
      const spots = plantSpots(lavender(), { how: "fill", of: WHOLE }, o, { ...garden, furniture: [area] });
      expect(spots.length).toBeLessThan(open);
      expect(spots.some((p) => Math.abs(p.x - 500) < 200 && Math.abs(p.z - 400) < 100)).toBe(false);
    }
    // asked for more than can be planted at once, they are spread wider rather than left off one end
    const many = plantingPlan(lavender(), { how: "fill", of: WHOLE }, { spacingCm: 20, natural: false }, garden);
    expect(many.spots.length).toBeLessThanOrEqual(MOST_AT_ONCE);
    expect(many.spacingCm).toBeGreaterThan(60);
    expect(Math.max(...many.spots.map((p) => p.z))).toBeGreaterThan(650);
    // but a patio chosen by name can have pots on it
    expect(plantSpots(lavender(), { how: "fill", of: "patio" }, o, { ...garden, furniture: [patio] }).length).toBeGreaterThan(5);
  });

  it("scatters naturally, the same way each time, and stays in the garden", () => {
    const room = { ...garden, furniture: [bed()] };
    const plant = lavender();
    const a = plantOut(plant, { how: "fill", of: "bed" }, { spacingCm: 45, natural: true }, room, id);
    const b = plantOut(plant, { how: "fill", of: "bed" }, { spacingCm: 45, natural: true }, room, id);
    expect(a.length).toBeGreaterThan(15);
    expect(a.map((p) => [p.xCm, p.zCm])).toEqual(b.map((p) => [p.xCm, p.zCm]));
    expect(new Set(a.map((p) => p.groupId)).size).toBe(1);
    expect(new Set(a.map((p) => p.heightCm)).size).toBeGreaterThan(1);
    for (const p of a) expect(pointInPolygon(outline(room), { x: p.xCm, z: p.zCm })).toBe(true);
  });
});

describe("pieces that go together", () => {
  const furniture = [lavender("a", 100, 100), { ...lavender("b", 200, 100), groupId: "x" }, { ...lavender("c", 300, 100), groupId: "x" }];
  beforeEach(() => {
    useUIStore.setState({ picked: [], picking: false, selection: null });
    useProjectStore.setState({ rooms: [{ ...garden, furniture }], activeRoomId: "g", activeProjectId: "home" });
    useProjectStore.temporal.getState().clear();
  });
  const at = (k: string) => {
    const f = useProjectStore.getState().rooms[0].furniture.find((x) => x.id === k)!;
    return [f.xCm, f.zCm, f.rotationDeg];
  };

  it("are a group, or those chosen now, with their groups", () => {
    expect(together(furniture, "a").map((f) => f.id)).toEqual(["a"]);
    expect(together(furniture, "b").map((f) => f.id)).toEqual(["b", "c"]);
    expect(together(furniture, "a", ["a", "b"]).map((f) => f.id)).toEqual(["a", "b", "c"]);
  });

  it("turn about the one that is turned", () => {
    expect(alongWith(furniture, "b", { xCm: 200, zCm: 100, rotationDeg: 90 })).toEqual({ c: { xCm: 200, zCm: 200, rotationDeg: 90 } });
  });

  it("move in one step that one undo takes back, leaving a locked one behind", () => {
    useProjectStore.getState().updateFurniture("g", "b", { xCm: 250, zCm: 160 });
    expect(at("c")).toEqual([350, 160, 0]);
    expect(at("a")).toEqual([100, 100, 0]);
    useProjectStore.temporal.getState().undo();
    expect([at("b"), at("c")]).toEqual([[200, 100, 0], [300, 100, 0]]);
    useProjectStore.getState().updateFurniture("g", "c", { locked: true });
    useProjectStore.getState().updateFurniture("g", "b", { xCm: 250 });
    expect(at("c")).toEqual([300, 100, 0]);
  });

  it("changing how one looks leaves the others alone", () => {
    useProjectStore.getState().updateFurniture("g", "b", { color: "#123456" });
    expect(useProjectStore.getState().rooms[0].furniture.filter((f) => f.color === "#123456")).toHaveLength(1);
  });

  it("are copied as a group of their own, and deleted together", () => {
    const copies = useProjectStore.getState().duplicateMany("g", ["b", "c"]);
    const all = useProjectStore.getState().rooms[0].furniture;
    expect(copies).toHaveLength(2);
    const groups = new Set(all.filter((f) => copies.includes(f.id)).map((f) => f.groupId));
    expect(groups.size).toBe(1);
    expect(groups.has("x")).toBe(false);
    useProjectStore.getState().deleteMany("g", copies);
    expect(useProjectStore.getState().rooms[0].furniture.map((f) => f.id)).toEqual(["a", "b", "c"]);
  });

  it("are chosen one tap at a time, and forgotten when nothing is selected", () => {
    const ui = useUIStore.getState;
    ui().select({ kind: "furniture", id: "a" });
    ui().setPicking(true);
    ui().pick("b");
    expect(ui().picked).toEqual(["a", "b"]);
    ui().pick("a");
    expect(ui().picked).toEqual(["b"]);
    ui().select(null);
    expect([ui().picked, ui().picking]).toEqual([[], false]);
  });
});
