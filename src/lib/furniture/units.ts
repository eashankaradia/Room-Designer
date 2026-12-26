import type { FurniturePlacement } from "../types";
import { seesThrough } from "./wardrobe";

/**
 * Boxes of doors and drawers: TV units, sideboards, bedside tables, chests of
 * drawers and fitted kitchen units. One layout says where every door, drawer
 * and open space is, for the 3D model (which opens them) and for what is kept
 * inside (see storage.ts).
 *
 * Local frame as for every piece: cm, front facing +Z, Y up from the base.
 */

type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

export type HandleSpot = "top" | "bottom" | "left" | "right" | "middle";

export interface UnitCell {
  /** Stays the same when other parts of the piece change, so what is kept in it is found again. */
  key: string;
  /** "solid" is an appliance: it doesn't open. */
  kind: "door" | "drawer" | "open" | "solid";
  /** Built in behind the front, when it is an appliance. */
  appliance?: "oven" | "fridge" | "freezer" | "other";
  col: number;
  /** Counted from the bottom. */
  row: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  hinge: "left" | "right";
  handleAt: HandleSpot;
  /** Drawers: how many are stacked in this column. */
  stack: number;
}

export interface UnitLayout {
  cells: UnitCell[];
  /** The box behind the fronts. */
  y0: number;
  y1: number;
  zB: number;
  zF: number;
  columns: number;
}

/** Thickness of the carcass boards. */
export const BOARD = 1.6;
/** A kitchen front's thickness: it stands within the unit's depth. */
export const KITCHEN_DOOR_T = 1.9;

const PLAIN = new Set(["tvUnit", "sideboard", "bedsideTable", "chestOfDrawers"]);
export const isPlainUnit = (p: Pick<Input, "category">) => PLAIN.has(p.category);
export const isKitchenUnit = (p: Pick<Input, "category">) => p.category === "kitchenBase" || p.category === "kitchenWall" || p.category === "kitchenTall";
export const isUnit = (p: Pick<Input, "category">) => isPlainUnit(p) || isKitchenUnit(p);

export const plainLegHeight = (p: Input) => {
  const style = p.params.legs ?? "plinth";
  return style === "plinth" ? Math.min(7, p.heightCm * 0.06) : style === "none" ? 0 : Math.min(p.category === "tvUnit" ? 12 : 16, p.heightCm * 0.25);
};
export const kitchenPlinth = (p: Input) => (p.category === "kitchenWall" ? 0 : Math.min(15, p.heightCm * 0.2));

export function unitLayout(p: Input): UnitLayout {
  return isKitchenUnit(p) ? kitchenLayout(p) : plainLayout(p);
}

function plainLayout(p: Input): UnitLayout {
  const { widthCm: w, depthCm: d } = p;
  // a thick top takes its share of the height
  const h = p.heightCm - (p.params.topStyle === "thick" ? Math.min(4, p.heightCm * 0.1) : 0);
  const y0 = plainLegHeight(p);
  const fronts = p.params.fronts ?? "doors";
  const sections = Math.max(1, Math.round(p.params.sections ?? Math.max(1, Math.round(w / 60))));
  const innerH = h - y0 - 2;
  const colW = (w - 2) / sections;
  const cells: UnitCell[] = [];
  for (let i = 0; i < sections; i++) {
    const x0 = -w / 2 + 1 + i * colW;
    const kind = fronts === "mixed" ? (sections >= 3 && i === Math.floor(sections / 2) ? "drawers" : "doors") : fronts;
    const base = { col: i, x0, x1: x0 + colW, hinge: i % 2 === 0 ? ("left" as const) : ("right" as const) };
    if (kind === "drawers") {
      const n = Math.max(1, Math.min(8, Math.round(innerH / (p.category === "chestOfDrawers" ? 20 : 18))));
      const dh = innerH / n;
      for (let j = 0; j < n; j++) cells.push({ ...base, key: `c${i}d${j}`, kind: "drawer", row: j, y0: y0 + 1 + j * dh, y1: y0 + 1 + (j + 1) * dh, handleAt: "middle", stack: n });
    } else cells.push({ ...base, key: `c${i}`, kind: kind === "open" ? "open" : "door", row: 0, y0: y0 + 1, y1: y0 + 1 + innerH, handleAt: base.hinge === "left" ? "right" : "left", stack: 1 });
  }
  return { cells, y0, y1: h, zB: -d / 2, zF: d / 2, columns: sections };
}

function kitchenLayout(p: Input): UnitLayout {
  const { widthCm: w, depthCm: d, heightCm: h, category: kind } = p;
  const built = p.params.builtIn ?? "none";
  const fronts = p.params.fronts ?? (kind === "kitchenBase" ? "mixed" : "doors");
  const sections = Math.max(1, Math.round(p.params.sections ?? (w > 70 ? 2 : 1)));
  const plinth = kitchenPlinth(p);
  const cells: UnitCell[] = [];
  const whole = { col: 0, x0: -w / 2, x1: w / 2, hinge: "left" as const, stack: 1 };
  const one = (key: string, k: UnitCell["kind"], row: number, y0: number, y1: number, handleAt: HandleSpot, appliance?: UnitCell["appliance"]) => cells.push({ ...whole, key, kind: k, row, y0, y1, handleAt, ...(appliance ? { appliance } : {}) });
  const doors = (key: string, row: number, y0: number, y1: number, handleAt: HandleSpot) => {
    for (let i = 0; i < sections; i++)
      // a pair of doors opens from the middle; one left over opens from its right
      cells.push({ key: `${key}${i}`, kind: "door", col: i, row, x0: -w / 2 + (w * i) / sections, x1: -w / 2 + (w * (i + 1)) / sections, y0, y1, hinge: i % 2 === 0 ? "left" : "right", handleAt, stack: 1 });
  };
  if (kind === "kitchenBase") {
    if (built === "oven") {
      one("oven", "solid", 0, plinth, h - 14, "top", "oven");
      one("t", "drawer", 1, h - 14, h, "top");
    } else if (built === "fridge") one("fridge", "door", 0, plinth, h, "top", "fridge");
    else if (built !== "none") one("built", "solid", 0, plinth, h, "top", "other");
    else if (fronts === "drawers") {
      const n = Math.max(2, Math.min(4, sections));
      const step = (h - plinth) / n;
      for (let i = 0; i < n; i++) cells.push({ ...whole, key: `d${i}`, kind: "drawer", row: i, y0: plinth + i * step, y1: plinth + (i + 1) * step, handleAt: "top", stack: n });
    } else if (fronts === "open") one("o", "open", 0, plinth, h, "top");
    else if (fronts === "mixed") {
      doors("b", 0, plinth, h - 16, "top");
      one("t", "drawer", 1, h - 16, h, "top");
    } else doors("b", 0, plinth, h, "top");
  } else if (kind === "kitchenWall") {
    if (fronts === "open") one("o", "open", 0, 0, h, "bottom");
    else doors("b", 0, 0, h, "bottom");
  } else {
    const span = h - plinth;
    if (built === "oven" || built === "doubleOven" || built === "ovenMicrowave") {
      const top = plinth + Math.min(span, 150);
      const bottom = top - (built === "oven" ? 60 : 98);
      one("b0", "door", 0, plinth, bottom, "top");
      one("oven", "solid", 1, bottom, built === "oven" ? top : bottom + 60, "top", "oven");
      if (built !== "oven") one("oven2", "solid", 2, bottom + 60, top, "top", "oven");
      one("u0", "door", 3, top, h, "bottom");
    } else if (built === "fridgeFreezer") {
      const split = plinth + span * 0.42;
      one("freezer", "door", 0, plinth, split, "top", "freezer");
      one("fridge", "door", 1, split, h, "bottom", "fridge");
    } else if (built === "fridge") one("fridge", "door", 0, plinth, h, sections > 1 ? "top" : "right", "fridge");
    else {
      const split = plinth + span * 0.4;
      doors("b", 0, plinth, split, "top");
      doors("u", 1, split, h, "bottom");
    }
  }
  return { cells: cells.filter((c) => c.y1 - c.y0 > 1), y0: plinth, y1: h, zB: -d / 2, zF: d / 2 - (cells.some((c) => c.kind === "open") ? 0 : KITCHEN_DOOR_T), columns: Math.max(...cells.map((c) => c.col)) + 1 };
}

/**
 * Shown open, doors swing and drawers slide out. In a piece with something put
 * in its drawers, only those drawers open; with doors as well, drawers with
 * nothing in them stay shut.
 */
export function drawerIsOpen(p: Pick<Input, "params">, key: string, drawers: string[], hasDoors: boolean): boolean {
  if (!p.params.doorsOpen) return false;
  const full = (k: string) => !!p.params.contents?.[k]?.things?.length;
  return drawers.some(full) ? full(key) : !hasDoors;
}

/** Can the inside of this part be seen? Its front is open, or it has none. */
export function isHollow(p: Input, c: UnitCell, lay: UnitLayout = unitLayout(p)): boolean {
  if (c.kind === "open") return true;
  if (c.kind === "door") return !!p.params.doorsOpen || seesThrough(p.params.doorStyle);
  if (c.kind !== "drawer") return false;
  return drawerIsOpen(p, c.key, lay.cells.filter((o) => o.kind === "drawer").map((o) => o.key), lay.cells.some((o) => o.kind === "door"));
}

/** How far a drawer slides out when open: the lower ones further, so you can see into each. */
export const drawerPull = (depth: number, row: number, stack: number) => depth * (stack > 1 ? 0.72 - (0.47 * row) / (stack - 1) : 0.55);

/** How many shelf spaces a door hides, or an open space has. */
export function shelvesIn(p: Pick<Input, "category" | "params">, c: UnitCell): number {
  if (p.params.noShelves?.includes(c.key)) return 1;
  const h = c.y1 - c.y0;
  if (c.kind === "open") return isKitchenUnit(p) ? 3 : 2;
  if (c.kind !== "door") return 1;
  return Math.max(1, Math.min(6, Math.round(h / 34)));
}
