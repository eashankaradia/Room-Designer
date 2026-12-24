import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { cabinetLayout } from "../src/lib/furniture/cabinets";
import { placeOn, shelfChoices, standingOn } from "../src/lib/furniture/placeOn";
import { rowNames, shelvingLayout } from "../src/lib/furniture/shelving";
import { dragPlacement, isWallPiece } from "../src/lib/geometry/drag";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { moveResting, removeResting } from "../src/lib/geometry/rest";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => ({ ...createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test" }), features: [], furniture: [] });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};
const STORAGE = PRESETS.filter((p) => ["shelf", "bookcase", "cabinet"].includes(p.category));

describe("shelves, bookcases and cabinets", () => {
  it("has plenty of each, all with their own names", () => {
    const n = (c: string) => STORAGE.filter((p) => p.category === c).length;
    expect(n("shelf")).toBeGreaterThanOrEqual(10);
    expect(n("bookcase")).toBeGreaterThanOrEqual(8);
    expect(n("cabinet")).toBeGreaterThanOrEqual(10);
    expect(new Set(STORAGE.map((p) => p.name)).size).toBe(STORAGE.length);
  });

  it("keeps every board, shelf and front inside the piece's own size", () => {
    for (const p of STORAGE) {
      const [w, d, h] = [p.widthCm / 2 + 0.01, p.depthCm / 2 + 0.01, p.heightCm + 0.01];
      const boxes =
        p.category === "cabinet"
          ? [...cabinetLayout(p).doors.map((o) => ({ ...o, y0: cabinetLayout(p).doorY0, y1: cabinetLayout(p).doorY1, z0: 0, z1: 0 })), ...cabinetLayout(p).drawers.map((o) => ({ ...o, z0: 0, z1: 0 }))]
          : [...shelvingLayout(p).boards, ...shelvingLayout(p).panels, ...shelvingLayout(p).spaces.map((s) => ({ ...s, y0: s.y, y1: s.y }))];
      expect(boxes.length, p.id).toBeGreaterThan(0);
      for (const b of boxes) {
        expect(b.x1, p.id).toBeGreaterThan(b.x0);
        expect(b.x0, p.id).toBeGreaterThanOrEqual(-w);
        expect(b.x1, p.id).toBeLessThanOrEqual(w);
        expect(b.z0, p.id).toBeGreaterThanOrEqual(-d);
        expect(b.z1, p.id).toBeLessThanOrEqual(d);
        expect(b.y0, p.id).toBeGreaterThanOrEqual(0);
        expect(b.y1, p.id).toBeLessThanOrEqual(h);
      }
    }
  });

  it("puts shelves and wall cabinets on the wall, and the rest on the floor", () => {
    const r = room();
    const s = add(r, "shelf-floating");
    expect(isWallPiece(s)).toBe(true);
    expect([s.zCm, s.elevationCm]).toEqual([11.5, 140]);
    const c = add(r, "cabinet-wall");
    expect(isWallPiece(c)).toBe(true);
    expect([c.zCm, c.elevationCm]).toEqual([15, 140]);
    expect(isWallPiece(add(r, "cabinet-tall"))).toBe(false);
    expect(isWallPiece(add(r, "bookcase-tall"))).toBe(false);
  });

  it("stands a vase on a wall shelf, and takes it along when the shelf moves", () => {
    const r = room();
    const s = add(r, "shelf-floating");
    const v = add(r, "vase");
    Object.assign(v, placeOn(v, s, r));
    expect(v.elevationCm).toBe(144);
    expect(standingOn(v, r)?.id).toBe(s.id);
    expect(analyseLayout(r).filter((i) => i.severity !== "info")).toEqual([]);
    const f = moveResting(r.furniture, s.id, { xCm: s.xCm + 50, elevationCm: 160 });
    expect(f.find((o) => o.id === v.id)).toMatchObject({ xCm: v.xCm + 50, elevationCm: 164 });
    // the shelf taken down, the vase ends up on the floor
    expect(removeResting(r.furniture, s.id).find((o) => o.id === v.id)!.elevationCm).toBe(0);
  });

  it("uses every shelf of a bookcase, and lets you choose which", () => {
    const r = room();
    const b = add(r, "bookcase-tall");
    const v = add(r, "decor-photoFrame");
    Object.assign(v, placeOn(v, b, r));
    const at = shelfChoices(v, standingOn(v, r))!;
    expect(at.options.map((o) => o.name)).toEqual(["Bottom shelf", "Shelf 2", "Shelf 3", "Shelf 4", "Top shelf", "On top"]);
    expect(rowNames(b)).toHaveLength(6);
    const heights = at.options.map((o) => placeOn(v, b, r, o.row).elevationCm);
    expect(heights).toEqual([...heights].sort((x, y) => x - y));
    expect(new Set(heights).size).toBe(6);
    // a taller bookcase carries things up with the shelf they are on
    Object.assign(v, placeOn(v, b, r, 2));
    const grown = moveResting(r.furniture, b.id, { heightCm: 230 });
    const nb = grown.find((o) => o.id === b.id)!;
    expect(grown.find((o) => o.id === v.id)!.elevationCm).toBeCloseTo(shelvingLayout(nb).spaces.find((s) => s.row === 2)!.y, 0);
  });

  it("fills cubes one at a time without warnings, even with a box that isn't an ornament", () => {
    const r = room();
    const c = add(r, "bookcase-cubes");
    for (const id of ["decor-basket", "decor-records", "vase", "box", "decor-radio"]) {
      const p = add(r, id, id === "box" ? { widthCm: 30, depthCm: 30, heightCm: 30 } : id === "decor-basket" ? { widthCm: 32, depthCm: 34, heightCm: 30 } : {});
      Object.assign(p, placeOn(p, c, r));
      expect(standingOn(p, r)?.id, id).toBe(c.id);
    }
    const on = r.furniture.slice(1);
    expect(new Set(on.map((p) => `${p.xCm},${p.elevationCm}`)).size).toBe(on.length);
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("dragged along its shelf a vase stays on it, over the sideboard below too; dragged off it drops", () => {
    const r = room();
    const sb = add(r, "sideboard", { xCm: 200, zCm: 22.5 });
    const s = add(r, "shelf-floating-long", { xCm: 200 });
    const v = add(r, "vase");
    Object.assign(v, placeOn(v, s, r));
    const go = (p: FurniturePlacement, x: number, z: number) => dragPlacement(p, r, x, z, { pxToCm: 0.2, floating: false }).elevationCm;
    expect(go(v, 230, 12)).toBe(144);
    expect(go(v, 230, 35)).toBe(sb.heightCm);
    expect(go(v, 230, 150)).toBe(0);
    // one on the sideboard isn't lifted onto the shelf above it
    const v2 = { ...v, id: "v2", xCm: 150, zCm: 30, elevationCm: 80 };
    expect(go(v2, 170, 14)).toBe(80);
    // and a deep basket on the floor stays under a shelf
    r.furniture = [s];
    expect(go({ ...v, id: "b", widthCm: 40, depthCm: 40, elevationCm: 0 }, 200, 20)).toBe(0);
  });

  it("corner shelves go into the nearer corner, rounded side out", () => {
    const r = room();
    const s = add(r, "shelf-corner");
    expect(s.xCm).toBe(15);
    const d = dragPlacement(s, r, r.lengthCm - 60, 10, { pxToCm: 0.2 });
    expect(d.xCm).toBe(r.lengthCm - 15);
    expect(d.params?.corner).toBe("right");
  });

  it("a shelf over a door or radiator isn't in its way", () => {
    const r = room();
    r.features = [
      { id: "d", type: "door", label: "Door", wall: "north", offsetCm: 100, elevationCm: 0, widthCm: 80, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#fff" },
      { id: "r", type: "radiator", label: "Radiator", wall: "north", offsetCm: 250, elevationCm: 12, widthCm: 80, heightCm: 60, depthCm: 10, style: "panel", color: "#fff" },
    ];
    add(r, "shelf-floating", { xCm: 140, elevationCm: 210 });
    add(r, "shelf-bracket", { xCm: 290, elevationCm: 90 });
    expect(analyseLayout(r)).toEqual([]);
    r.furniture[0].elevationCm = 140;
    expect(analyseLayout(r).map((i) => i.kind)).toEqual(["door"]);
  });

  it("recognises imported shelves, bookcases and cabinets", () => {
    expect(guessCategory("LACK Wall shelf, white, 110x26 cm")).toBe("shelf");
    expect(guessCategory("Oak floating shelves")).toBe("shelf");
    expect(guessCategory("BILLY Bookcase, white")).toBe("bookcase");
    expect(guessCategory("KALLAX Shelving unit")).toBe("bookcase");
    expect(guessCategory("Arched display cabinet")).toBe("cabinet");
    expect(guessCategory("Oak sideboard")).toBe("sideboard");
    expect(guessCategory("Bathroom mirror cabinet")).toBe("mirrorCabinet");
    expect(guessCategory("Bookshelf speaker")).toBe("decoration");
  });
});
