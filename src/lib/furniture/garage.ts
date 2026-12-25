import type { FurniturePlacement, GarageBay, GarageStorageKind, ProceduralParams, SpaceContents, ToolBoardStyle, ToolSet } from "../types";
import type { HandleSpot } from "./units";
import type { Board, ShelfSpace } from "./shelving";

/**
 * Garage storage (category "garageStorage", params.garage): racking, workbenches,
 * tool walls, a run of units you make up section by section, tool chests,
 * lockers, tote racks, ceiling racks and bike hooks. One layout says where
 * every shelf, door, drawer and tool board is, for the 3D model
 * (viewport/furniture/garage), the plan, the places things stand and what is
 * kept in each part (storage.ts).
 *
 * Local frame as for every piece: cm, front facing +Z, Y up from the base.
 */

type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

/** What a plain part is made of. "top" is the worktop's or shelves' own material, "board" the tool board's. */
export type GarageMat = "main" | "accent" | "top" | "board" | "metal";
export interface GarageBlock extends Board {
  mat: GarageMat;
  /** Shelves drawn as wire mesh rather than a board. */
  wire?: boolean;
}

/** A door or drawer front. Its back is at `z`. */
export interface GarageFront {
  key: string;
  kind: "door" | "drawer";
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  /** How deep the space behind it is. */
  depth: number;
  hinge: "left" | "right";
  handleAt: HandleSpot;
  col: number;
  row: number;
  stack: number;
}

/** Part of a piece that something is kept in, before storage.ts gives it the rest of a StorageSpace. */
export interface GarageSpace {
  key: string;
  name: string;
  kind: "shelf" | "drawer" | "rail";
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  clear: number;
  /** Behind a door (its key), in a drawer (its key), out in the open, or in something that never opens. */
  behind?: string;
  shut?: boolean;
}

export interface ToolArea {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Face of the board. */
  z: number;
  style: ToolBoardStyle;
  /** How far things on it may stick out. */
  reach: number;
}

export interface GarageLayout {
  kind: GarageStorageKind;
  blocks: GarageBlock[];
  fronts: GarageFront[];
  areas: ToolArea[];
  /** Plastic boxes in a tote rack or small parts bins, one per cell. */
  cells: Array<{ x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }>;
  /** Everywhere something can be kept or stood. */
  spaces: GarageSpace[];
  /** Height of wheels under it. */
  wheels: number;
  /** Height of the worktop, for a piece with one. */
  worktop?: number;
  /** Middles of the hooks along a bike rack, and heights of the arms of a wall rack. */
  hooks: number[];
}

export interface GarageType {
  label: string;
  note: string;
  /** Sections side by side, and shelves or rows one above another. */
  across?: { label: string; range: [number, number] };
  high?: { label: string; range: [number, number] };
  /** What the "show things" switch says. */
  fills: string;
  castors?: boolean;
}

export const GARAGE_KINDS: Record<GarageStorageKind, GarageType> = {
  racking: { label: "Racking", note: "Main colour is the uprights, second colour the beams.", across: { label: "Bays", range: [1, 5] }, high: { label: "Shelves", range: [2, 7] }, fills: "Show things on the shelves" },
  wallSystem: { label: "Garage wall units", note: "Build it section by section. Main colour is the units, second colour the handles.", fills: "Show tools and things on it" },
  workbench: { label: "Workbench", note: "Main colour is the frame, second colour the handles.", fills: "Show tools and things on it", castors: true },
  toolWall: { label: "Tool wall", note: "Main colour is the board, second colour the hooks and shelves.", high: { label: "Shelves", range: [0, 3] }, fills: "Show tools on it" },
  toolChest: { label: "Tool chest", note: "Main colour is the chest, second colour the handles.", high: { label: "Drawers", range: [3, 9] }, across: { label: "Drawers across", range: [1, 3] }, fills: "Show things on it", castors: true },
  lockers: { label: "Lockers", note: "Main colour is the lockers, second colour the handles.", across: { label: "Across", range: [1, 6] }, high: { label: "High", range: [1, 5] }, fills: "Show things inside" },
  totes: { label: "Storage box rack", note: "Main colour is the boxes, second colour the lids.", across: { label: "Boxes across", range: [1, 5] }, high: { label: "Boxes high", range: [2, 6] }, fills: "Show the boxes" },
  overhead: { label: "Ceiling rack", note: "Hangs from the ceiling: park or walk underneath. Main colour is the frame, second colour the mesh.", fills: "Show boxes on it" },
  bikeHooks: { label: "Bike hooks", note: "Bikes hang by the front wheel. Main colour is the rail, second colour the bikes.", across: { label: "Bikes", range: [1, 6] }, fills: "Show bikes" },
  bikeStand: { label: "Bike stand", note: "Bikes stand side by side, front wheel in. Main colour is the stand, second colour the bikes.", across: { label: "Bikes", range: [1, 6] }, fills: "Show bikes" },
  binWall: { label: "Small parts bins", note: "For screws, nails and fixings. Main colour is the bins, second colour the panel.", across: { label: "Bins across", range: [2, 10] }, high: { label: "Bins high", range: [2, 10] }, fills: "Show screws in them" },
  wallRack: { label: "Timber and ladder rack", note: "Arms on the wall for long things. Main colour is the arms.", high: { label: "Arms high", range: [1, 6] }, fills: "Show timber and pipes" },
};

/** What one section of the wall units can be. */
export const GARAGE_BAYS: Record<GarageBay, string> = {
  tall: "Tall cupboard",
  broom: "Broom cupboard",
  cupboards: "Cupboards and worktop",
  drawers: "Drawers and worktop",
  desk: "Desk with a wall cupboard",
  shelves: "Open shelves",
  tools: "Tool board",
  boxes: "Storage boxes",
};
export const TOOL_BOARDS: Record<ToolBoardStyle, string> = { peg: "Pegboard", slat: "Slat wall", rail: "Rails", mesh: "Wire mesh", plain: "Plain board" };
export const TOOL_SETS: Record<ToolSet, string> = { hand: "Hand tools", power: "Power tools", garden: "Garden tools", sports: "Sports kit", mixed: "A bit of everything" };
export const MAX_BAYS = 8;

export const isGarage = (p: Pick<Input, "category">): boolean => p.category === "garageStorage";
export const garageKind = (p: Pick<Input, "params">): GarageStorageKind => p.params.garage ?? "racking";
export const baysOf = (p: Pick<Input, "params">): GarageBay[] => (p.params.bays?.length ? p.params.bays.slice(0, MAX_BAYS) : ["tall", "drawers", "cupboards"]);
export const toolBoardOf = (p: Pick<Input, "params">): ToolBoardStyle => p.params.toolBoard ?? "peg";
/** Does it have a tool board on it as it is now? */
export const hasToolBoard = (p: Input): boolean => garageLayout(p).areas.length > 0;

/** Worktops and racking boards are timber until changed, a tool chest's top a rubber mat, and a box rack's frame its uprights' dark steel. */
export const garageTop = (p: Pick<Input, "params">): string => ({ toolChest: "#2a2c2e", totes: "#8d9194" } as Partial<Record<GarageStorageKind, string>>)[garageKind(p)] ?? "#c39a6b";
export const TOOL_BOARD = "#d8d6d0";

const whole = (v: number, [a, b]: [number, number]) => Math.max(a, Math.min(b, Math.round(v)));
export function garageAcross(p: Input): number {
  const kind = garageKind(p);
  const each: Partial<Record<GarageStorageKind, number>> = { racking: 120, toolChest: 90, lockers: 40, totes: 48, bikeHooks: 42, bikeStand: 42, binWall: 13 };
  const range = GARAGE_KINDS[kind].across?.range;
  return range ? whole(p.params.sections ?? p.widthCm / (each[kind] ?? 100), range) : 1;
}
export function garageHigh(p: Input): number {
  const kind = garageKind(p);
  const usual: Partial<Record<GarageStorageKind, number>> = { racking: p.heightCm / 42, toolChest: 5, lockers: p.heightCm / 90, totes: p.heightCm / 36, binWall: p.heightCm / 10, wallRack: p.heightCm / 30, toolWall: 0 };
  const range = GARAGE_KINDS[kind].high?.range;
  return range ? whole(p.params.shelves ?? usual[kind] ?? 1, range) : 1;
}

const side = (i: number, n: number) => (n === 1 ? "" : n === 2 ? ["Left", "Right"][i] : n === 3 ? ["Left", "Middle", "Right"][i] : `Section ${i + 1}`);
const level = (i: number, n: number, what: string) => (n === 1 ? what[0].toUpperCase() + what.slice(1) : i === 0 ? `Bottom ${what}` : i === n - 1 ? `Top ${what}` : n === 3 ? `Middle ${what}` : `${what[0].toUpperCase() + what.slice(1)} ${i + 1} from the bottom`);
const join = (a: string, b: string) => (a ? `${a}, ${b[0].toLowerCase()}${b.slice(1)}` : b);

const T = 2;
/** Fronts stand this proud of the box behind them (see StyledFront). */
const FRONT = 2;

export function garageLayout(p: Input): GarageLayout {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const kind = garageKind(p);
  const zB = -d / 2;
  const zF = d / 2;
  const L = -w / 2;
  const R = w / 2;
  const cols = garageAcross(p);
  const rows = garageHigh(p);
  const out: GarageLayout = { kind, blocks: [], fronts: [], areas: [], cells: [], spaces: [], wheels: 0, hooks: [] };
  const block = (mat: GarageMat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, wire?: boolean) => {
    if (x1 - x0 > 0.05 && y1 - y0 > 0.05 && z1 - z0 > 0.05) out.blocks.push({ mat, x0, x1, y0, y1, z0, z1, ...(wire ? { wire } : {}) });
  };
  const board = (x0: number, x1: number, y0: number, y1: number, reach: number, at = zB) => {
    if (x1 - x0 < 10 || y1 - y0 < 15) return;
    block("board", x0, x1, y0, y1, at, at + 1.5);
    out.areas.push({ x0, x1, y0, y1, z: at + 1.5, style: toolBoardOf(p), reach });
  };
  /** An open box: sides, back, top and bottom. */
  const carcass = (x0: number, x1: number, y0: number, y1: number, z1: number, topToo = true) => {
    block("main", x0, x0 + T, y0, y1, zB, z1);
    block("main", x1 - T, x1, y0, y1, zB, z1);
    block("main", x0 + T, x1 - T, y0, y1, zB, zB + 1);
    block("main", x0 + T, x1 - T, y0, y0 + T, zB + 1, z1);
    if (topToo) block("main", x0 + T, x1 - T, y1 - T, y1, zB + 1, z1);
  };
  /** A cupboard with one or two doors and n shelf spaces (or a rail) behind them. */
  const cupboard = (key: string, where: string, x0: number, x1: number, y0: number, y1: number, z1: number, n: number, o: { col?: number; row?: number; single?: boolean; rail?: boolean; handle?: "top" | "bottom" | "side" } = {}) => {
    carcass(x0, x1, y0, y1, z1);
    const doors = o.single || x1 - x0 < 62 ? 1 : 2;
    for (let i = 0; i < doors; i++) {
      const hinge = doors === 2 && i === 1 ? ("right" as const) : ("left" as const);
      const at: HandleSpot = o.handle && o.handle !== "side" ? o.handle : hinge === "left" ? "right" : "left";
      out.fronts.push({ key: `${key}${i ? "b" : ""}`, kind: "door", x0: x0 + ((x1 - x0) * i) / doors, x1: x0 + ((x1 - x0) * (i + 1)) / doors, y0, y1, z: z1, depth: z1 - zB, hinge, handleAt: at, col: o.col ?? 0, row: o.row ?? 0, stack: 1 });
    }
    const space = { x0: x0 + T + 0.5, x1: x1 - T - 0.5, z0: zB + 1.5, z1: z1 - 1.5, behind: key };
    if (o.rail) {
      // a high shelf with a rail or hooks under it, and the floor of the cupboard
      const shelfY = y1 - Math.min(36, (y1 - y0) * 0.25);
      block("main", x0 + T, x1 - T, shelfY - 1.5, shelfY, zB + 1, z1 - 1);
      out.spaces.push({ ...space, key: `${key}top`, name: join(where, "Top shelf"), kind: "shelf", y: shelfY, clear: y1 - T - shelfY });
      out.spaces.push({ ...space, key: `${key}rail`, name: join(where, "Hanging space"), kind: "rail", y: y0 + T + 6, clear: shelfY - 5 - y0 - T - 6 });
      return;
    }
    const step = (y1 - T - y0 - T) / n;
    for (let i = n - 1; i >= 0; i--) {
      const y = y0 + T + i * step;
      if (i) block("main", x0 + T, x1 - T, y - 1.5, y, zB + 1, z1 - 1);
      out.spaces.push({ ...space, key: `${key}s${i}`, name: join(where, level(i, n, "shelf")), kind: "shelf", y, clear: step - 1.5 });
    }
  };
  const drawers = (key: string, where: string, x0: number, x1: number, y0: number, y1: number, z1: number, n: number, col = 0) => {
    carcass(x0, x1, y0, y1, z1);
    // deeper ones at the bottom, as on a real chest
    const share = Array.from({ length: n }, (_, i) => 1 + ((n - 1 - i) / Math.max(1, n - 1)) * 0.9);
    const unit = (y1 - y0) / share.reduce((a, b) => a + b, 0);
    let y = y0;
    const made: GarageSpace[] = [];
    share.forEach((s, i) => {
      const top = y + s * unit;
      const k = `${key}${i}`;
      out.fronts.push({ key: k, kind: "drawer", x0, x1, y0: y, y1: top, z: z1, depth: z1 - zB, hinge: "left", handleAt: s * unit < 16 ? "middle" : "top", col, row: i, stack: n });
      made.push({ key: k, name: join(where, level(i, n, "drawer")), kind: "drawer", x0: x0 + T + 2, x1: x1 - T - 2, z0: zB + 3.5, z1: z1 - 1.5, y: y + 2.8, clear: s * unit - 5, behind: k });
      y = top;
    });
    out.spaces.push(...made.reverse());
  };
  const open = (key: string, name: string, x0: number, x1: number, y: number, clear: number, z0 = zB, z1 = zF, kindOf: GarageSpace["kind"] = "shelf") => out.spaces.push({ key, name, kind: kindOf, x0, x1, z0, z1, y, clear });

  switch (kind) {
    case "racking": {
      const post = 4;
      const step = (h - 10) / (rows - 1);
      const deck = p.params.deck ?? "board";
      for (let c = 0; c <= cols; c++) {
        const x = L + ((w - post) * c) / cols;
        for (const z of [zB, zF - post]) {
          // an L-shaped steel angle
          block("main", x, x + post, 0, h, z === zB ? z : z + post - 0.6, z === zB ? z + 0.6 : z + post);
          block("main", c === cols ? x + post - 0.6 : x, c === cols ? x + post : x + 0.6, 0, h, z, z + post);
        }
      }
      for (let r = 0; r < rows; r++) {
        const y1 = 10 + r * step;
        for (const z of [zB + 0.6, zF - 2.4]) block("accent", L + 0.6, R - 0.6, y1 - 6, y1 - 1.6, z, z + 1.8);
        for (let c = 0; c < cols; c++) {
          const x0 = L + ((w - post) * c) / cols + (c ? post / 2 : 0.6);
          const x1 = L + ((w - post) * (c + 1)) / cols + (c === cols - 1 ? post - 0.6 : post / 2);
          block(deck === "steel" ? "main" : deck === "wire" ? "metal" : "top", x0 + 0.1, x1 - 0.1, y1 - 1.6, y1, zB + 0.7, zF - 0.7, deck === "wire");
          open(`s${r}c${c}`, join(side(c, cols), level(r, rows, "shelf")), x0 + 3, x1 - 3, y1, r === rows - 1 ? Infinity : step - 6);
        }
      }
      break;
    }
    case "wallSystem": {
      const bays = baysOf(p);
      const bw = w / bays.length;
      const plinth = Math.min(8, h * 0.05);
      const top = Math.min(92, h * 0.5);
      const zf = zF - FRONT;
      const upperD = Math.min(d, Math.max(28, d * 0.6));
      const upper0 = Math.min(h - 30, Math.max(top + 45, h - 75));
      bays.forEach((bay, i) => {
        const x0 = L + i * bw;
        const x1 = x0 + bw;
        const where = bays.length > 1 ? `Section ${i + 1}` : "";
        const key = `b${i}`;
        const tallShelves = Math.max(2, Math.round((h - plinth) / 42));
        if (bay === "tall" || bay === "broom") {
          block("main", x0 + 1, x1 - 1, 0, plinth, zB + 1, zf - 4);
          cupboard(key, where, x0, x1, plinth, h, zf, tallShelves, { col: i, rail: bay === "broom" });
          open(`${key}on`, join(where, "On top"), x0, x1, h, Infinity);
        } else if (bay === "shelves") {
          block("main", x0 + 1, x1 - 1, 0, plinth, zB + 1, zF - 3);
          carcass(x0, x1, plinth, h, zF);
          const step = (h - T - plinth - T) / tallShelves;
          for (let s = tallShelves - 1; s >= 0; s--) {
            const y = plinth + T + s * step;
            if (s) block("main", x0 + T, x1 - T, y - T, y, zB + 1, zF - 0.5);
            open(`${key}s${s}`, join(where, level(s, tallShelves, "shelf")), x0 + T + 0.5, x1 - T - 0.5, y, step - T, zB + 1);
          }
          open(`${key}on`, join(where, "On top"), x0, x1, h, Infinity);
        } else if (bay === "tools") board(x0 + 0.3, x1 - 0.3, plinth, h, d - 2);
        else if (bay === "boxes") {
          const n = Math.max(2, Math.round(h / 38));
          boxes(x0, x1, 0, h, Math.max(1, Math.round(bw / 48)), n, `${key}t`, where);
          open(`${key}on`, join(where, "On top"), x0, x1, h, Infinity);
        } else {
          if (bay === "desk") {
            // held by a panel at each end
            block("main", x0, x0 + T, 0, top - 4, zB, zf);
            block("main", x1 - T, x1, 0, top - 4, zB, zf);
            block("main", x0 + T, x1 - T, top - 24, top - 4, zB, zB + T);
          } else {
            block("main", x0 + 1, x1 - 1, 0, plinth, zB + 1, zf - 4);
            if (bay === "drawers") drawers(`${key}d`, where, x0, x1, plinth, top - 4, zf, 4, i);
            else cupboard(key, where, x0, x1, plinth, top - 4, zf, 2, { col: i, handle: "top" });
          }
          block("top", x0, x1, top - 4, top, zB, zF);
          out.worktop = top;
          const hasUpper = bay !== "drawers" && h - upper0 >= 30;
          board(x0 + 0.3, x1 - 0.3, top + 1, hasUpper ? upper0 - 1 : h, Math.min(12, d * 0.25));
          open(`${key}w`, join(where, "Worktop"), x0, x1, top, hasUpper ? upper0 - top : Infinity, zB + 2);
          if (hasUpper) {
            cupboard(`${key}u`, join(where, "Wall cupboard"), x0, x1, upper0, h, zB + upperD - FRONT, 2, { col: i, row: 1, handle: "bottom" });
            open(`${key}on`, join(where, "On top"), x0, x1, h, Infinity, zB, zB + upperD);
          }
        }
      });
      break;
    }
    case "workbench": {
      const back = (p.params.benchBack ?? "none") === "board" && h > 110;
      const top = back ? Math.min(92, h * 0.55) : h;
      const thick = 5;
      const wheels = p.params.castors ? 10 : 0;
      const under = p.params.benchUnder ?? "shelf";
      const zf = zF - 4;
      out.wheels = wheels;
      out.worktop = top;
      const leg = 6;
      const y1 = top - thick;
      block("top", L, R, y1, top, zB, zF);
      const legs = () => {
        for (const x of [L + 1, R - 1 - leg]) for (const z of [zB + 1, zf - leg]) block("main", x, x + leg, wheels, y1, z, z + leg);
        for (const z of [zB + 2, zf - 4]) block("main", L + 1 + leg, R - 1 - leg, y1 - 8, y1, z, z + 3);
        for (const x of [L + 2, R - 5]) block("main", x, x + 3, y1 - 8, y1, zB + 1 + leg, zf - leg);
      };
      if (under === "open" || under === "shelf") {
        legs();
        if (under === "shelf") {
          const y = wheels + 18;
          block("top", L + 2, R - 2, y - 2, y, zB + 2, zf - 1);
          for (const z of [zB + 2, zf - 4]) block("main", L + 1 + leg, R - 1 - leg, y - 7, y - 2, z, z + 3);
          open("under", "Shelf underneath", L + 8, R - 8, y, y1 - 8 - y, zB + 3, zf - 2);
        }
      } else {
        const y0 = wheels + (wheels ? 0 : 6);
        if (!wheels) block("main", L + 3, R - 3, 0, y0, zB + 2, zf - 5);
        const n = Math.max(1, Math.round(w / 65));
        for (let i = 0; i < n; i++) {
          const x0 = L + 1 + ((w - 2) * i) / n;
          const x1 = L + 1 + ((w - 2) * (i + 1)) / n;
          const asDrawers = under === "drawers" || (under === "mixed" && i % 2 === 0);
          if (asDrawers) drawers(`c${i}d`, side(i, n), x0, x1, y0, y1, zf, 4, i);
          else cupboard(`c${i}`, side(i, n), x0, x1, y0, y1, zf, 2, { col: i, single: true, handle: "side" });
        }
      }
      if (back) {
        for (const x of [L, R - 3]) block("main", x, x + 3, top, h, zB, zB + 3);
        board(L + 3, R - 3, top + 2, h, Math.min(12, d * 0.25), zB + 0.5);
      }
      open("top", "Worktop", L, R, top, back ? h - top : Infinity, back ? zB + 3 : zB);
      break;
    }
    case "toolWall": {
      board(L, R, 0, h, d - 1.5);
      // it is all board: that takes the main colour
      out.blocks[0] && (out.blocks[0].mat = "main");
      const depth = Math.max(4, d - 1.5);
      for (let i = rows - 1; i >= 0; i--) {
        const y = 4 + i * 26;
        if (y > h - 12) continue;
        block("accent", L + 2, R - 2, y - 1.2, y, zB + 1.5, zF);
        block("accent", L + 2, R - 2, y, y + 2, zF - 0.6, zF);
        open(`s${i}`, level(i, rows, "shelf"), L + 3, R - 3, y, i === rows - 1 ? Math.max(20, h - y) : 24, zB + 1.5, zB + 1.5 + depth - 0.6);
      }
      if (out.areas[0] && rows) out.areas[0].y0 = Math.min(h - 15, 4 + rows * 26);
      break;
    }
    case "toolChest": {
      const wheels = p.params.castors === false ? 0 : 12;
      out.wheels = wheels;
      const zf = zF - FRONT;
      const foot = wheels || 4;
      if (!wheels) block("main", L + 3, R - 3, 0, foot, zB + 2, zf - 4);
      const top = h - 3;
      for (let c = 0; c < cols; c++) drawers(cols > 1 ? `d${c}x` : "d", side(c, cols), L + (w * c) / cols, L + (w * (c + 1)) / cols, foot, top, zf, rows, c);
      block("top", L, R, top, h, zB, zF);
      out.worktop = h;
      open("top", "On top", L, R, h, Infinity);
      break;
    }
    case "lockers": {
      const zf = zF - FRONT;
      const foot = 6;
      block("main", L + 1, R - 1, 0, foot, zB + 1, zf - 3);
      const step = (h - foot) / rows;
      for (let r = rows - 1; r >= 0; r--)
        for (let c = 0; c < cols; c++) {
          const [x0, x1, y0, y1] = [L + (w * c) / cols, L + (w * (c + 1)) / cols, foot + r * step, foot + (r + 1) * step];
          const name = rows === 1 ? `Locker ${c + 1}` : `Locker ${(rows - 1 - r) * cols + c + 1}`;
          cupboard(`l${r}c${c}`, name, x0, x1, y0, y1, zf, step > 60 ? 2 : 1, { col: c, row: r, single: true, rail: step > 120, handle: "side" });
        }
      open("on", "On top", L, R, h, Infinity);
      break;
    }
    case "totes": {
      boxes(L, R, 0, h, cols, rows, "t", "");
      open("on", "On top", L, R, h, Infinity);
      break;
    }
    case "overhead": {
      const y = 5;
      for (const z of [zB, zF - 3]) block("main", L, R, 1, y - 0.8, z, z + 3);
      for (const x of [L, R - 3]) block("main", x, x + 3, 1, y - 0.8, zB + 3, zF - 3);
      const n = Math.max(2, Math.round(w / 100) + 1);
      for (let i = 0; i < n; i++) {
        const x = L + ((w - 3) * i) / (n - 1);
        if (i && i < n - 1) block("main", x, x + 3, 1, y - 0.8, zB + 3, zF - 3);
        for (const z of [zB, zF - 3]) block("main", x, x + 3, y - 0.8, h, z, z + 3);
        block("main", x - (i === n - 1 ? 2 : 0), x + (i === n - 1 ? 3 : 5), h - 0.6, h, zB, zF);
      }
      block("metal", L + 0.5, R - 0.5, y - 0.8, y, zB + 0.5, zF - 0.5, true);
      open("deck", "Rack", L + 5, R - 5, y, h - y - 2, zB + 3, zF - 3);
      break;
    }
    case "bikeHooks": {
      block("main", L, R, h - 14, h - 4, zB, zB + 2.5);
      for (let i = 0; i < cols; i++) out.hooks.push(L + (w * (i + 0.5)) / cols);
      break;
    }
    case "bikeStand": {
      const rail = 3;
      for (const z of [zB + 2, zB + Math.min(48, d * 0.3)]) block("main", L, R, 0, rail, z, z + rail);
      for (let i = 0; i < cols; i++) out.hooks.push(L + (w * (i + 0.5)) / cols);
      break;
    }
    case "binWall": {
      block("accent", L, R, 0, h, zB, zB + 1);
      const [cw, ch] = [w / cols, h / rows];
      for (let r = rows - 1; r >= 0; r--) {
        for (let c = 0; c < cols; c++) out.cells.push({ x0: L + c * cw + 0.4, x1: L + (c + 1) * cw - 0.4, y0: r * ch + ch * 0.12, y1: r * ch + ch * 0.8, z0: zB + 1, z1: zF });
        out.spaces.push({ key: `r${r}`, name: level(r, rows, "row"), kind: "drawer", x0: L, x1: R, z0: zB + 1, z1: zF, y: r * ch, clear: ch, shut: true });
      }
      break;
    }
    case "wallRack": {
      const n = Math.max(2, Math.round(w / 90) + 1);
      for (let i = 0; i < n; i++) {
        const x = L + 6 + ((w - 12) * i) / (n - 1);
        block("main", x - 2, x + 2, 0, h, zB, zB + 2.5);
        for (let r = 0; r < rows; r++) {
          const y = 4 + ((h - 8) * r) / rows;
          block("main", x - 1.5, x + 1.5, y, y + 3, zB + 2.5, zF);
          block("main", x - 1.5, x + 1.5, y + 3, y + 6, zF - 1.5, zF);
        }
      }
      for (let r = 0; r < rows; r++) {
        const y = 4 + ((h - 8) * r) / rows + 3;
        out.hooks.push(y);
        out.spaces.push({ key: `a${r}`, name: level(r, rows, "arms"), kind: "shelf", x0: L, x1: R, z0: zB + 3, z1: zF - 2, y, clear: (h - 8) / rows - 5, shut: true });
      }
      break;
    }
  }
  return out;

  /** A rack of lidded plastic boxes hanging by their rims between uprights. */
  function boxes(x0: number, x1: number, y0: number, y1: number, nc: number, nr: number, key: string, where: string) {
    const t = 2.5;
    for (let c = 0; c <= nc; c++) {
      const x = x0 + ((x1 - x0 - t) * c) / nc;
      for (const z of [zB, zF - t]) block("top", x, x + t, y0, y1 - 2, z, z + t);
      for (let r = 0; r < nr; r++) {
        const ry = y0 + ((y1 - y0 - 2) * (r + 1)) / nr - 6;
        block("top", x - (c ? 1.2 : 0), x + t + (c < nc ? 1.2 : 0), ry, ry + 2, zB + t, zF - t);
      }
    }
    block("top", x0, x1, y1 - 2, y1, zB, zF);
    for (let r = nr - 1; r >= 0; r--)
      for (let c = 0; c < nc; c++) {
        const cy = y0 + ((y1 - y0 - 2) * r) / nr;
        const ch = (y1 - y0 - 2) / nr;
        const cx = x0 + ((x1 - x0 - t) * c) / nc + t;
        const cw = (x1 - x0 - t) / nc - t;
        out.cells.push({ x0: cx + 0.6, x1: cx + cw - 0.6, y0: cy + 3, y1: cy + ch - 1.6, z0: zB + 1, z1: zF - 1 });
        out.spaces.push({ key: `${key}${r}c${c}`, name: join(where, join(side(c, nc), level(r, nr, "box"))), kind: "drawer", x0: cx, x1: cx + cw, z0: zB, z1: zF, y: cy, clear: ch, shut: true });
      }
  }
}

/** Shelves and tops in the open, where a person's own things can stand: one row for each height with its own name. */
export function garageShelving(p: Input): { spaces: ShelfSpace[]; names: string[] } {
  const free = garageLayout(p).spaces.filter((s) => s.kind === "shelf" && !s.behind && !s.shut).sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const racks = garageKind(p) === "racking";
  const names: string[] = [];
  const spaces = free.map((s) => {
    // the bays of a rack share their levels; everything else has places of its own
    const name = racks && garageAcross(p) > 1 ? s.name.split(", ").slice(1).join(", ").replace(/^./, (c) => c.toUpperCase()) : s.name;
    if (!names.includes(name)) names.push(name);
    return { row: names.indexOf(name), y: s.y, clear: s.clear, x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 };
  });
  return { spaces, names };
}
const ON_WALL: ReadonlySet<GarageStorageKind> = new Set<GarageStorageKind>(["toolWall", "bikeHooks", "binWall", "wallRack"]);
/** Is this kind fixed to the wall, clear of the floor? */
export const garageOnWall = (kind: GarageStorageKind): boolean => ON_WALL.has(kind);
const FLAT: ReadonlySet<GarageStorageKind> = new Set<GarageStorageKind>(["bikeHooks", "bikeStand", "binWall", "wallRack"]);
/** Does it have a shelf, worktop or top to stand things on? */
export function hasGarageShelves(p: Pick<Input, "category" | "params">): boolean {
  if (!isGarage(p)) return false;
  const kind = garageKind(p);
  if (kind === "toolWall") return Math.round(p.params.shelves ?? 0) > 0;
  if (kind === "wallSystem") return baysOf(p).some((b) => b !== "tools");
  return !FLAT.has(kind);
}
/** How garage storage behaves in a room; null for everything else. */
export const garageTraits = (p: Pick<Input, "category" | "params">) => (isGarage(p) ? { noTop: !hasGarageShelves(p), big: ["wallSystem", "workbench", "racking", "toolChest", "lockers", "totes"].includes(garageKind(p)) } : null);

export const hasGarageFronts = (p: Input): boolean => isGarage(p) && garageLayout(p).fronts.length > 0;

/* -------------------------- What is on it to begin with ------------------------- */

const USUAL: string[][] = [["storageBoxes"], ["paint", "tools"], ["carCare", "storageBoxes"], ["powerTools", "screws"], ["camping", "sportsBalls"], ["sprayPaint", "tools", "screws"]];

/** Ready-made things for shelves and drawers nobody has filled yet, so a new piece looks in use. */
export function usualContents(p: Input): Record<string, SpaceContents> {
  const lay = garageLayout(p);
  const out: Record<string, SpaceContents> = {};
  if (lay.kind === "toolChest" || lay.kind === "toolWall") return out;
  if (lay.kind === "overhead") return { deck: { things: Array.from({ length: Math.max(1, Math.round(p.widthCm / 80)) }, (_, i) => ({ kind: i % 3 === 1 ? "camping" : "storageBoxes" })) } };
  let n = 0;
  for (const s of lay.spaces) {
    if (s.shut || s.kind !== "shelf" || s.clear < 12) continue;
    // worktops stay clear to work on, and nothing is piled on top of tall things
    if (s.clear === Infinity && (s.y > 190 || s.name.toLowerCase().includes("worktop") || s.name.toLowerCase().includes("on top"))) continue;
    if (s.key.endsWith("w") || s.key === "top") continue;
    const things = USUAL[n++ % USUAL.length].map((kind) => ({ kind }));
    out[s.key] = { things: s.x1 - s.x0 < 45 ? things.slice(0, 1) : things };
  }
  return out;
}

/* ---------------------------------- Presets --------------------------------- */

const GRAPHITE = "#3b3f43";
const STEEL = "#a9adb0";
const RED = "#b3322c";
const BLUE = "#2f5a86";
const BLACK = "#26282a";
const ORANGE = "#d9742b";
const WHITE = "#eceae5";
const GREEN = "#4b6652";

export interface GaragePreset {
  id: string;
  name: string;
  category: "garageStorage";
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
}
const make = (id: string, name: string, size: [number, number, number], color: string, accentColor: string, garage: GarageStorageKind, params: ProceduralParams = {}, elevationCm = 0): GaragePreset => ({ id: `garage-${id}`, name, category: "garageStorage", widthCm: size[0], depthCm: size[1], heightCm: size[2], elevationCm, color, accentColor, params: { garage, ...params } });

/** Ready-made garage storage. The first of each kind is what that kind starts as when picked in the panel. */
const GARAGE: GaragePreset[] = [
  make("racking", "Garage racking", [120, 50, 180], BLUE, ORANGE, "racking", { sections: 1, shelves: 5, deck: "board" }),
  make("racking-wide", "Garage racking, two bays", [240, 50, 180], GRAPHITE, STEEL, "racking", { sections: 2, shelves: 4, deck: "board" }),
  make("racking-wire", "Wire shelving on a steel frame", [120, 45, 180], STEEL, STEEL, "racking", { sections: 1, shelves: 5, deck: "wire" }),
  make("racking-slim", "Slim steel shelving", [90, 30, 180], STEEL, STEEL, "racking", { sections: 1, shelves: 5, deck: "steel" }),
  make("wall", "Garage wall units, three sections", [270, 55, 210], GRAPHITE, STEEL, "wallSystem", { bays: ["tall", "drawers", "cupboards"], handle: "long", toolSet: "hand" }),
  make("wall-large", "Garage wall units, five sections", [450, 60, 215], WHITE, BLACK, "wallSystem", { bays: ["tall", "cupboards", "drawers", "shelves", "broom"], handle: "bar", toolSet: "mixed" }),
  make("wall-red", "Red workshop units", [280, 55, 205], RED, STEEL, "wallSystem", { bays: ["drawers", "desk", "drawers", "tall"], handle: "long", toolBoard: "peg", toolSet: "hand" }),
  make("cupboard", "Tall steel cupboard", [90, 45, 190], GRAPHITE, STEEL, "wallSystem", { bays: ["tall"], handle: "bar" }),
  make("broom", "Broom and tool cupboard", [60, 45, 190], STEEL, BLACK, "wallSystem", { bays: ["broom"], handle: "bar" }),
  make("bench", "Workbench with a shelf", [150, 65, 90], GRAPHITE, STEEL, "workbench", { benchUnder: "shelf", vice: true }),
  make("bench-drawers", "Workbench with drawers", [180, 65, 90], RED, STEEL, "workbench", { benchUnder: "drawers", handle: "long", vice: true }),
  make("bench-board", "Workbench with a tool board", [180, 65, 200], BLUE, STEEL, "workbench", { benchUnder: "mixed", benchBack: "board", handle: "bar", toolSet: "hand", vice: true }),
  make("bench-rolling", "Workbench on wheels", [120, 60, 92], BLACK, STEEL, "workbench", { benchUnder: "mixed", castors: true, handle: "long" }),
  make("chest", "Tool chest on wheels", [70, 46, 100], RED, STEEL, "toolChest", { shelves: 6, sections: 1, castors: true, handle: "long" }),
  make("chest-wide", "Wide tool chest", [142, 50, 105], BLACK, STEEL, "toolChest", { shelves: 6, sections: 2, castors: true, handle: "long" }),
  make("peg", "Pegboard tool wall", [120, 14, 100], "#d8d4cb", STEEL, "toolWall", { toolBoard: "peg", toolSet: "hand", mount: "wall" }, 95),
  make("slat", "Slat wall with shelves", [180, 24, 160], "#c8cbcd", STEEL, "toolWall", { toolBoard: "slat", toolSet: "power", shelves: 2, mount: "wall" }, 50),
  make("garden-tools", "Garden tool rail", [160, 16, 165], "#b58d62", BLACK, "toolWall", { toolBoard: "rail", toolSet: "garden", mount: "wall" }, 20),
  make("sports", "Sports kit wall", [150, 26, 160], GREEN, BLACK, "toolWall", { toolBoard: "mesh", toolSet: "sports", shelves: 1, mount: "wall" }, 30),
  make("totes", "Storage box rack, nine boxes", [150, 65, 140], BLACK, "#e0a92e", "totes", { sections: 3, shelves: 3 }),
  make("totes-tall", "Tall storage box rack", [102, 65, 200], "#7f8a92", BLUE, "totes", { sections: 2, shelves: 5 }),
  make("overhead", "Ceiling storage rack", [200, 100, 70], STEEL, STEEL, "overhead", { hanging: true }),
  make("bikes", "Bike hooks for two", [100, 112, 190], BLACK, BLUE, "bikeHooks", { sections: 2, mount: "wall" }, 15),
  make("bikes-family", "Bike hooks for four", [180, 112, 190], BLACK, RED, "bikeHooks", { sections: 4, mount: "wall" }, 15),
  make("bike-stand", "Bike stand for three", [150, 172, 106], STEEL, BLUE, "bikeStand", { sections: 3 }),
  make("lockers", "Steel lockers", [90, 45, 180], "#7f8f99", BLACK, "lockers", { sections: 3, shelves: 1, doorStyle: "louvred", handle: "knob" }),
  make("locker-cubes", "Cube lockers", [120, 45, 180], ORANGE, BLACK, "lockers", { sections: 3, shelves: 4, handle: "knob" }),
  make("bins", "Small parts bins", [90, 14, 70], BLUE, STEEL, "binWall", { sections: 6, shelves: 6, mount: "wall" }, 110),
  make("timber", "Timber and ladder rack", [180, 32, 110], GRAPHITE, STEEL, "wallRack", { shelves: 3, mount: "wall" }, 110),
];

export const garagePresets = () => GARAGE.map((p) => ({ ...p, params: { ...p.params } }));
export const garagePresetFor = (kind: GarageStorageKind) => GARAGE.find((p) => p.params.garage === kind)!;

const GROUPS: Array<[title: string, kinds: GarageStorageKind[]]> = [
  ["Racking and shelves", ["racking", "totes", "overhead"]],
  ["Garage units and cupboards", ["wallSystem", "lockers"]],
  ["Workbenches and tool chests", ["workbench", "toolChest"]],
  ["On the wall", ["toolWall", "binWall", "wallRack"]],
  ["Bike storage", ["bikeHooks", "bikeStand"]],
];
/** Garage storage under its headings in the Add menu. */
export const garageGroups = <X extends { category: string; params: ProceduralParams }>(presets: X[]): Array<{ title: string; items: X[] }> =>
  GROUPS.map(([title, kinds]) => ({ title, items: presets.filter((p) => p.category === "garageStorage" && kinds.includes(p.params.garage ?? "racking")) }));

/** Best guess at which kind of garage storage an imported product is, from its name. */
export function guessGarage(name: string): GarageStorageKind {
  const hints: Array<[RegExp, GarageStorageKind]> = [
    [/overhead|ceiling/i, "overhead"],
    [/work ?bench/i, "workbench"],
    [/tool (chest|cabinet|trolley|box chest)|roller cab/i, "toolChest"],
    [/peg ?board|slat ?wall|tool (wall|board|rail|rack)/i, "toolWall"],
    [/locker/i, "lockers"],
    [/bike (stand|floor)/i, "bikeStand"],
    [/bike|bicycle|cycle/i, "bikeHooks"],
    [/parts bins?|storage bins?|louvre/i, "binWall"],
    [/tote|box rack/i, "totes"],
    [/timber|ladder|lumber/i, "wallRack"],
    [/cabinet|cupboard/i, "wallSystem"],
  ];
  return hints.find(([re]) => re.test(name))?.[1] ?? "racking";
}
