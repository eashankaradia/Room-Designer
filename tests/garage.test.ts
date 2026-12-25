import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildGarage } from "@/components/viewport/furniture/garage/buildGarage";
import { createRoom, DEFAULT_ROOM_INPUT } from "@/lib/defaults";
import { addMenuSections, isGarageRoom, searchAddMenu } from "@/lib/furniture/addMenu";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { GARAGE_BAYS, GARAGE_KINDS, garageAcross, garageGroups, garageHigh, garageLayout, garagePresets, guessGarage, hasGarageShelves, usualContents } from "@/lib/furniture/garage";
import { partsOf } from "@/lib/furniture/parts";
import { shelvingLayout } from "@/lib/furniture/shelving";
import { canOpen, storageSpaces } from "@/lib/furniture/storage";
import { STUFF_BY_KIND } from "@/lib/furniture/stuff";
import { isWallPiece } from "@/lib/geometry/drag";
import { insideRoom } from "@/lib/geometry/furniture";
import { needsSupport } from "@/lib/geometry/rest";
import { guessCategory } from "@/lib/products/retailers";
import type { FurniturePlacement, GarageBay, GarageStorageKind, ProceduralParams, Room } from "@/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Room" });
const piece = (id: string, params: Partial<ProceduralParams> = {}, patch: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const p = placementFromPreset(PRESETS.find((x) => x.id === `garage-${id}`)!, room());
  return { ...p, ...patch, params: { ...p.params, ...params } };
};
const all = garagePresets().map((g) => placementFromPreset(PRESETS.find((p) => p.id === g.id)!, room()));
const size = (p: FurniturePlacement) => {
  const box = new THREE.Box3();
  const built = buildGarage(p);
  for (const { geometry } of built.parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return { box, triangles: built.parts.reduce((n, q) => n + q.geometry.attributes.position.count / 3, 0), built };
};

describe("garage storage", () => {
  it("offers every kind, each under one heading", () => {
    const listed = garageGroups(PRESETS).flatMap((g) => g.items.map((p) => p.id));
    expect(listed.sort()).toEqual(garagePresets().map((p) => p.id).sort());
    expect(new Set(garagePresets().map((p) => p.params.garage)).size).toBe(Object.keys(GARAGE_KINDS).length);
  });

  it("draws every piece inside the size it says, light enough for a phone", () => {
    const wrong: string[] = [];
    for (const p of all) {
      const { box, triangles, built } = size(p);
      for (const q of built.parts) expect(q.geometry.attributes.position.array.every(Number.isFinite), p.name).toBe(true);
      const over = Math.max(box.max.x - p.widthCm / 2, -p.widthCm / 2 - box.min.x, box.max.y - p.heightCm - (p.params.vice && !p.params.benchBack ? 18 : 0), -box.min.y, box.max.z - p.depthCm / 2, -p.depthCm / 2 - box.min.z);
      if (over > 8) wrong.push(`${p.name} sticks out ${over.toFixed(1)}`);
      if (triangles > 60000) wrong.push(`${p.name} has ${triangles} triangles`);
    }
    expect(wrong).toEqual([]);
  });

  it("keeps shelves, drawers and doors inside the piece and off each other, with a name of their own", () => {
    for (const p of all) {
      const lay = garageLayout(p);
      expect(new Set(lay.spaces.map((s) => s.key)).size, p.name).toBe(lay.spaces.length);
      expect(new Set(lay.spaces.map((s) => s.name)).size, p.name).toBe(lay.spaces.length);
      expect(new Set(lay.fronts.map((f) => f.key)).size, p.name).toBe(lay.fronts.length);
      for (const s of lay.spaces) expect(s.x0 >= -p.widthCm / 2 && s.x1 <= p.widthCm / 2 && s.x1 > s.x0 && s.y >= 0 && s.y <= p.heightCm + 0.1 && s.clear > 0, `${p.name}: ${s.name}`).toBe(true);
      for (const [i, a] of lay.fronts.entries()) for (const b of lay.fronts.slice(i + 1)) expect(a.x1 > b.x0 + 0.1 && b.x1 > a.x0 + 0.1 && a.y1 > b.y0 + 0.1 && b.y1 > a.y0 + 0.1, `${p.name}: ${a.key} ${b.key}`).toBe(false);
    }
  });

  it("builds wall units from any row of sections", () => {
    const bays = Object.keys(GARAGE_BAYS) as GarageBay[];
    const p = piece("wall", { bays }, { widthCm: 90 * bays.length });
    const lay = garageLayout(p);
    for (const [i, bay] of bays.entries()) {
      const [x0, x1] = [-p.widthCm / 2 + i * 90, -p.widthCm / 2 + (i + 1) * 90];
      const mine = <T extends { x0: number; x1: number }>(list: T[]) => list.filter((s) => s.x0 >= x0 - 0.1 && s.x1 <= x1 + 0.1);
      expect(mine(lay.areas).length > 0, bay).toBe(["cupboards", "drawers", "desk", "tools"].includes(bay));
      expect(mine(lay.fronts).length > 0, bay).toBe(["tall", "broom", "cupboards", "drawers", "desk"].includes(bay));
      if (bay !== "tools") expect(storageSpaces(p).some((s) => s.key.startsWith(`b${i}`)), bay).toBe(true);
    }
    expect(hasGarageShelves(piece("wall", { bays: ["tools"] }))).toBe(false);
    expect(size(p).triangles).toBeLessThan(60000);
  });

  it("takes as many shelves, bays and boxes as asked for, and no more than it can hold", () => {
    expect(new Set(shelvingLayout(piece("racking", { shelves: 7 })).spaces.map((s) => s.y)).size).toBe(7);
    expect(garageAcross(piece("racking", { sections: 99 }))).toBe(5);
    expect(garageHigh(piece("lockers", { shelves: 0 }))).toBe(1);
    expect(garageLayout(piece("totes", { sections: 4, shelves: 6 })).cells).toHaveLength(24);
    expect(garageLayout(piece("chest", { shelves: 9, sections: 3 })).fronts).toHaveLength(27);
    expect(size(piece("bikes-family", { sections: 6 })).triangles).toBeLessThan(90000);
  });

  it("changes a workbench: what is under it, a tool board, wheels", () => {
    const open = garageLayout(piece("bench", { benchUnder: "open" }));
    expect(open.fronts).toEqual([]);
    expect(garageLayout(piece("bench", { benchUnder: "mixed" })).fronts.map((f) => f.kind)).toEqual(expect.arrayContaining(["door", "drawer"]));
    const tall = garageLayout(piece("bench", { benchBack: "board" }, { heightCm: 200 }));
    expect(tall.areas).toHaveLength(1);
    expect(tall.worktop).toBeLessThan(100);
    expect(garageLayout(piece("bench", { castors: true })).wheels).toBeGreaterThan(5);
  });

  it("only starts with things that exist, on shelves that exist", () => {
    for (const p of all) {
      const keys = new Set(storageSpaces(p).map((s) => s.key));
      for (const [key, what] of Object.entries(usualContents(p))) {
        expect(keys.has(key), `${p.name}: ${key}`).toBe(true);
        for (const t of what.things ?? []) expect(STUFF_BY_KIND[t.kind], t.kind).toBeTruthy();
      }
    }
  });

  it("hangs on the wall or from the ceiling, opens when it has doors, and has parts to paint", () => {
    expect(isWallPiece(piece("peg"))).toBe(true);
    expect(isWallPiece(piece("racking"))).toBe(false);
    const rack = piece("overhead");
    expect(rack.elevationCm + rack.heightCm).toBe(room().ceilingHeightCm);
    expect(needsSupport(rack)).toBe(false);
    expect(canOpen(piece("wall"))).toBe(true);
    expect(canOpen(piece("racking"))).toBe(false);
    expect(partsOf(piece("bench-board")).map((x) => x.id).sort()).toEqual(["back", "fronts", "handles", "top"]);
  });

  it("slides along rather than out through a wall when it grows", () => {
    const at = insideRoom(piece("wall", {}, { xCm: 60, zCm: 27.5, widthCm: 270, depthCm: 55 }), { lengthCm: 500, widthCm: 400 });
    expect(at).toEqual({ xCm: 135, zCm: 27.5 });
  });

  it("comes first in the Add menu of a garage", () => {
    expect(isGarageRoom({ name: "Double garage" })).toBe(true);
    expect(isGarageRoom({ name: "Kitchen" })).toBe(false);
    expect(addMenuSections(false, true).slice(0, 2).map((s) => s.id)).toEqual(["garage", "cars"]);
    expect(addMenuSections(false, true)).toHaveLength(addMenuSections(false).length);
    const names = (q: string) => searchAddMenu(addMenuSections(false), q).hits.flatMap((h) => h.items.map((p) => p.name));
    expect(names("workbench").length).toBeGreaterThan(3);
    expect(names("bicycle")).toContain("Bicycle on its stand");
  });

  it("recognises garage things from a shop", () => {
    const kinds: Array<[string, GarageStorageKind]> = [["5 Tier Boltless Racking", "racking"], ["Heavy duty workbench", "workbench"], ["Pegboard kit", "toolWall"], ["Overhead storage rack", "overhead"], ["Bike hook for wall", "bikeHooks"], ["Rolling tool chest", "toolChest"]];
    for (const [name, kind] of kinds) expect([guessCategory(name), guessGarage(name)], name).toEqual(["garageStorage", kind]);
    expect(guessCategory("Mountain bike 27.5 inch")).toBe("household");
    expect(guessCategory("Cordless drill 18V")).toBe("decoration");
    expect(guessCategory("Office chair")).toBe("officeChair");
  });
});
