import type { BookcaseKind, CellFront, FurnitureCategory, FurniturePlacement, ProceduralParams, ShelfKind } from "../types";
import type { LRect } from "./sofa";
import { dressingShelving, hasDressingShelves } from "./dressing";
import { hasHollows, mediaWallShelving } from "./mediaWall";
import { garageShelving, hasGarageShelves, isGarage } from "./garage";

/**
 * Shelves that go up on a wall, and bookcases that stand on the floor. The 3D
 * model, the plan and the places things can stand (every shelf, not just the
 * top) all come from one layout.
 *
 * Local frame as for every piece (cm): X = width, Y up from the piece's base,
 * Z = depth, front facing +Z, back against the wall at -Z.
 */

export interface Board extends LRect {
  y0: number;
  y1: number;
  /** The back, which can have a colour of its own. */
  back?: boolean;
}

/** Somewhere things can stand: one shelf, or one cube of a cube unit. */
export interface ShelfSpace extends LRect {
  /** 0 is the lowest shelf. */
  row: number;
  /** Height of the shelf's top above the piece's base. */
  y: number;
  /** Room above it, to the next shelf (Infinity on top). */
  clear: number;
  /** Doors, drawers or a basket fill it: nothing of the person's own stands there. */
  front?: CellFront;
}

export interface ShelvingLayout {
  /** Boards things stand on, lowest first. */
  boards: Board[];
  /** Sides, uprights between cubes, back and plinth. */
  panels: Board[];
  spaces: ShelfSpace[];
  rows: number;
  /** Height of the cupboard at the bottom, for a bookcase with one. */
  cupboardH: number;
  /** Height of the legs or plinth, and of the top laid over it, for a bookcase. */
  baseH?: number;
  topH?: number;
}

type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

export interface ShelvingType {
  label: string;
  note: string;
  /** Shelves (or rows of cubes) it can have; left out, it has one. */
  counts?: [number, number];
}

export const SHELF_KINDS: Record<ShelfKind, ShelvingType> = {
  floating: { label: "Floating", note: "One board with hidden fixings. Set the width to fit an alcove." },
  ledge: { label: "Picture ledge", note: "Shallow, with a lip at the front so frames can lean on it." },
  bracket: { label: "On brackets", note: "Main colour is the board, second colour the brackets." },
  hooks: { label: "With hooks", note: "A shelf with coat hooks underneath." },
  cube: { label: "Cube", note: "A box on the wall. Put things inside it or on top." },
  tiered: { label: "Wall bookshelf", note: "Shelves between two sides, open at the back.", counts: [1, 6] },
  rails: { label: "On rails", note: "Boards on metal uprights fixed to the wall.", counts: [1, 7] },
  pipe: { label: "Pipe", note: "Boards held by metal pipes.", counts: [1, 6] },
  corner: { label: "Corner", note: "Rounded shelves that fit into a corner of the room.", counts: [1, 6] },
};

export const BOOKCASE_KINDS: Record<BookcaseKind, ShelvingType> = {
  classic: { label: "Bookcase", note: "Sides, a back and shelves.", counts: [1, 8] },
  cubes: { label: "Cube storage", note: "A grid of open cubes.", counts: [1, 6] },
  ladder: { label: "Ladder", note: "Leans back towards the wall, so the shelves get shallower going up.", counts: [2, 7] },
  frame: { label: "Metal frame", note: "Open all round: boards in a metal frame.", counts: [2, 7] },
  cupboard: { label: "With cupboard", note: "Open shelves above, a cupboard below.", counts: [1, 6] },
};

/** Pieces with shelves things can stand on: wall shelves, bookcases, a dressing room's walk-in units and shoe rack, garage storage with shelves or a worktop, and media walls with an alcove or shelves. */
export const isShelving = (p: Pick<FurniturePlacement, "category" | "params">): boolean => p.category === "shelf" || p.category === "bookcase" || hasDressingShelves(p) || hasGarageShelves(p) || (p.category === "mediaWall" && hasHollows(p));

export function shelfKind(p: Pick<Input, "params" | "heightCm">): ShelfKind {
  return p.params.shelf ?? (p.heightCm <= 15 ? "floating" : "tiered");
}
export const bookcaseKind = (p: Pick<Input, "params">): BookcaseKind => p.params.bookcase ?? "classic";

/** The kinds a piece can be switched between, and the one it is. */
export function shelvingKinds(p: Input): { kind: string; type: ShelvingType; all: Array<[string, ShelvingType]> } {
  if (p.category === "shelf") {
    const kind = shelfKind(p);
    return { kind, type: SHELF_KINDS[kind], all: Object.entries(SHELF_KINDS) };
  }
  const kind = bookcaseKind(p);
  return { kind, type: BOOKCASE_KINDS[kind], all: Object.entries(BOOKCASE_KINDS) };
}

/** Shelves one above another. */
export function shelfCount(p: Input): number {
  const range = shelvingKinds(p).type.counts;
  if (!range) return 1;
  const usual = Math.round(p.heightCm / (p.category === "shelf" ? 30 : 36));
  return Math.max(range[0], Math.min(range[1], Math.round(p.params.shelves ?? usual)));
}

/** Columns side by side: cubes, or the uprights in a wide bookcase. */
export function columnsOf(p: Pick<Input, "category" | "params" | "widthCm">): number {
  if (p.category === "bookcase" && bookcaseKind(p) === "cubes") return cubeColumns(p);
  if (p.category === "shelf") return p.params.shelf === "cube" ? 1 : Math.max(1, Math.min(6, Math.round(p.params.sections ?? 1)));
  return Math.max(1, Math.min(6, Math.round(p.params.sections ?? p.widthCm / 100)));
}

/** Kinds with sides, so each space can have a door, a drawer or a basket. */
export const hasCells = (p: Pick<Input, "category" | "params" | "heightCm">): boolean =>
  p.category === "bookcase" ? ["classic", "cubes", "cupboard"].includes(bookcaseKind(p)) : p.category === "shelf" && ["cube", "tiered"].includes(shelfKind(p));

/** The key of a space: its row from the bottom, then how far along. The same as in storage.ts. */
export const spaceKey = (spaces: ShelfSpace[], s: ShelfSpace) => `s${s.row}c${spaces.filter((o) => o.row === s.row).indexOf(s)}`;

/** Doors or drawers anywhere on it? */
export const hasShelfFronts = (p: Input): boolean =>
  (p.category === "bookcase" && bookcaseKind(p) === "cupboard") || (hasCells(p) && shelvingLayout(p).spaces.some((s) => s.front && s.front !== "basket"));

/** Where each of n gaps between shelves (with the board under it) starts, from 0 at the bottom to 1 at the top. */
function gapEdges(p: Pick<Input, "params">, n: number, board: number): number[] {
  const { shelfSpacing: how = "even", shelfGaps: own } = p.params;
  const weight = (i: number) => {
    if (how === "own" && own?.length === n) return Math.max(5, own[i]) + board;
    const up = n > 1 ? i / (n - 1) : 0;
    return how === "tallBottom" ? 1.6 - up : how === "tallTop" ? 0.6 + up : 1;
  };
  const w = Array.from({ length: n }, (_, i) => weight(i));
  const sum = w.reduce((a, b) => a + b, 0);
  let at = 0;
  return [0, ...w.map((x, i) => (i === n - 1 ? 1 : (at += x) / sum))];
}

/** The gaps between the shelves now, lowest first (cm). */
export function gapsNow(p: Input): number[] {
  const { spaces } = shelvingLayout(p);
  return [...new Set(spaces.filter((s) => s.clear !== Infinity).map((s) => s.row))].sort((a, b) => a - b).map((r) => Math.round(spaces.find((s) => s.row === r)!.clear * 10) / 10);
}

/** One gap made `cm` high: the others share what is left, as they did before. */
export function withGap(gaps: number[], i: number, cm: number): number[] {
  const LEAST = 8;
  const total = gaps.reduce((a, b) => a + b, 0);
  const to = Math.max(LEAST, Math.min(total - LEAST * (gaps.length - 1), cm));
  // room over what every other gap keeps at least
  const spare = total - to - LEAST * (gaps.length - 1);
  const had = gaps.reduce((a, g, j) => (j === i ? a : a + Math.max(0.01, g - LEAST)), 0);
  return gaps.map((g, j) => Math.round((j === i ? to : LEAST + (Math.max(0.01, g - LEAST) / had) * spare) * 10) / 10);
}

const THICKNESS = { thin: 0.6, standard: 1, chunky: 1.9 };
/** Height of the top laid over a bookcase or cabinet. */
export const topHeight = (p: Pick<Input, "params" | "heightCm">): number => Math.min({ flush: 0, overhang: 2.4, thick: 5, cornice: 7 }[p.params.topStyle ?? "flush"], p.heightCm * 0.1);

/** What is behind the shelves, chosen or not. */
export function backOf(p: Pick<Input, "category" | "params" | "heightCm">): "none" | "plain" | "boarded" {
  const usual = p.category === "bookcase" ? bookcaseKind(p) !== "cubes" : shelfKind(p) === "cube";
  return p.params.backPanel ?? (usual ? "plain" : "none");
}

/** Height a bookcase stands off the floor. */
function baseHeight(p: Input): number {
  const usual = bookcaseKind(p) === "cubes" ? "none" : "plinth";
  const legs = p.params.legs ?? usual;
  return legs === "none" ? 0 : legs === "plinth" ? Math.min(6, p.heightCm * 0.06) : Math.min(16, p.heightCm * 0.14);
}

export function cubeColumns(p: Pick<Input, "params" | "widthCm">): number {
  return Math.max(1, Math.min(8, Math.round(p.params.sections ?? p.widthCm / 37)));
}

export function shelvingLayout(p: Input): ShelvingLayout {
  if (p.category === "dressingRoom") return dressingShelving(p);
  if (p.category === "mediaWall") return mediaWallShelving(p);
  if (isGarage(p)) {
    const { spaces, names } = garageShelving(p);
    return { boards: [], panels: [], spaces, rows: names.length, cupboardH: 0 };
  }
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const n = shelfCount(p);
  const full: LRect = { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
  const boards: Board[] = [];
  const panels: Board[] = [];
  const spaces: ShelfSpace[] = [];
  let cupboardH = 0;
  const thick = THICKNESS[p.params.boardThickness ?? "standard"];
  const cells = hasCells(p) ? p.params.cells : undefined;
  let baseH: number | undefined;
  let topH = 0;

  /** Every board is somewhere to stand things, with room up to the board above. */
  const standOn = (area: (b: Board) => LRect = (b) => b) => {
    boards.forEach((b, i) => {
      const above = boards[i + 1];
      const { x0, x1, z0, z1 } = area(b);
      spaces.push({ x0, x1, z0, z1, row: i, y: b.y1, clear: above ? above.y0 - b.y1 : Infinity });
    });
  };
  /** A carcass from y0 to the top: two sides, `rows` spaces and `cols` columns. */
  const carcass = (y0: number, rows: number, cols: number, board: number) => {
    const back = backOf(p) !== "none";
    const top = h - topH;
    // never so thick that there is no room left between the boards
    const t = Math.min(board * thick, (top - y0) / (rows * 3), w / (cols * 4));
    panels.push({ ...full, x1: -w / 2 + t, y0, y1: top }, { ...full, x0: w / 2 - t, y0, y1: top });
    if (back) panels.push({ ...full, x0: -w / 2 + t, x1: w / 2 - t, z1: -d / 2 + 0.8, y0, y1: top, back: true });
    const edges = gapEdges(p, rows, t).map((e) => y0 + e * (top - y0 - t));
    const inner = { ...full, x0: -w / 2 + t, x1: w / 2 - t, z0: back ? -d / 2 + 0.8 : -d / 2 };
    for (let i = 0; i <= rows; i++) boards.push({ ...inner, y0: edges[i], y1: edges[i] + t });
    const cw = (w - t) / cols;
    for (let c = 1; c < cols; c++) panels.push({ ...inner, x0: -w / 2 + c * cw, x1: -w / 2 + c * cw + t, y0: y0 + t, y1: top - t });
    for (let i = 0; i < rows; i++)
      for (let c = 0; c < cols; c++) spaces.push({ ...inner, x0: -w / 2 + c * cw + t, x1: -w / 2 + (c + 1) * cw, row: i, y: edges[i] + t, clear: edges[i + 1] - edges[i] - t, ...(cells?.[`s${i}c${c}`] ? { front: cells[`s${i}c${c}`] } : {}) });
    spaces.push({ ...full, row: rows, y: h, clear: Infinity });
  };

  if (p.category === "shelf") {
    const kind = shelfKind(p);
    const t = Math.min(2.4 * thick, h * 0.3);
    if (kind === "floating") {
      boards.push({ ...full, y0: 0, y1: h });
      standOn();
    } else if (kind === "ledge") {
      boards.push({ ...full, y0: 0, y1: Math.min(1.5, h * 0.4) });
      panels.push({ ...full, z0: d / 2 - Math.min(1.2, d * 0.2), y0: 0, y1: Math.min(h, 4) }, { ...full, z1: -d / 2 + Math.min(1.2, d * 0.2), y0: 0, y1: h });
      standOn((b) => ({ ...b, z0: panels[1].z1, z1: panels[0].z0 }));
    } else if (kind === "bracket" || kind === "hooks") {
      boards.push({ ...full, y0: h - t, y1: h });
      if (kind === "hooks") panels.push({ ...full, z1: -d / 2 + 1.8, x0: -w / 2 + 2, x1: w / 2 - 2, y0: Math.max(0, h - t - 13), y1: h - t });
      standOn();
    } else if (kind === "cube") {
      carcass(0, 1, 1, Math.min(1.8, w * 0.08, h * 0.08));
    } else if (kind === "tiered") {
      carcass(0, n, columnsOf(p), 1.8);
    } else {
      // boards up a wall: on rails and pipes the metal carries on above the top board
      const over = kind === "corner" ? 0 : Math.min(12, h * 0.1);
      const under = kind === "corner" ? 0 : Math.min(6, h * 0.05);
      const edges = gapEdges(p, Math.max(1, n - 1), t);
      for (let i = 0; i < n; i++) {
        const y0 = n > 1 ? under + edges[i] * (h - over - under - t) : h - over - t;
        boards.push({ ...full, z0: kind === "rails" ? -d / 2 + 1.5 : -d / 2, y0, y1: y0 + t });
      }
      // a rounded corner board: what fits in the quarter circle, in the corner
      standOn(kind === "corner" ? () => (p.params.corner === "right" ? { ...full, x0: w / 2 - w * 0.7, z1: -d / 2 + d * 0.7 } : { ...full, x1: -w / 2 + w * 0.7, z1: -d / 2 + d * 0.7 }) : undefined);
    }
  } else {
    const kind = bookcaseKind(p);
    if (kind === "classic" || kind === "cupboard") {
      baseH = baseHeight(p);
      topH = topHeight(p);
      if ((p.params.legs ?? "plinth") === "plinth") panels.push({ ...full, x0: -w / 2 + 1, x1: w / 2 - 1, z0: -d / 2 + 1, z1: d / 2 - 2, y0: 0, y1: baseH });
      if (kind === "cupboard") cupboardH = Math.max(baseH + 20, Math.min(h - 40, p.params.cupboardCm ?? Math.min(85, h * 0.4)));
      carcass(kind === "cupboard" ? cupboardH - 2 : baseH, n, columnsOf(p), 2);
    } else if (kind === "cubes") {
      baseH = baseHeight(p);
      topH = topHeight(p);
      if (p.params.legs === "plinth") panels.push({ ...full, x0: -w / 2 + 1, x1: w / 2 - 1, z0: -d / 2 + 1, z1: d / 2 - 2, y0: 0, y1: baseH });
      carcass(baseH, n, cubeColumns(p), Math.min(3.5, w * 0.05));
    } else {
      const t = 2.4 * thick;
      const y0 = Math.min(10, h * 0.08);
      const top = kind === "ladder" ? h - Math.min(18, h * 0.12) : h;
      const edges = gapEdges(p, n - 1, t);
      for (let i = 0; i < n; i++) {
        const by = y0 + edges[i] * (top - y0 - t);
        const depth = kind === "ladder" ? ladderDepth(d, h, by + t) : d;
        const side = kind === "ladder" ? 2.4 : 0;
        boards.push({ x0: -w / 2 + side, x1: w / 2 - side, z0: -d / 2, z1: -d / 2 + depth, y0: by, y1: by + t });
      }
      standOn();
    }
  }
  return { boards, panels, spaces, rows: Math.max(...spaces.map((s) => s.row)) + 1, cupboardH, baseH, topH };
}

/** The spaces the person's own things can stand in: the ones without a door, drawer or basket. */
export const openSpaces = (p: Input): ShelfSpace[] => shelvingLayout(p).spaces.filter((s) => !s.front);

/** How far a ladder shelf reaches out at height y: the full depth at the floor, a third of it at the top. */
export function ladderDepth(d: number, h: number, y: number) {
  return d * (1 - (2 / 3) * Math.min(1, y / h));
}

/** "Bottom shelf", "Shelf 2", "On top": the shelves of a piece, lowest first. */
export function rowNames(p: Input): string[] {
  if (isGarage(p)) return garageShelving(p).names;
  if (p.category === "mediaWall") return mediaWallShelving(p).names;
  const lay = shelvingLayout(p);
  const inside = lay.spaces.some((s) => s.clear === Infinity && s.y >= p.heightCm - 0.1) && lay.panels.length > 0 ? lay.rows - 1 : lay.rows;
  return Array.from({ length: lay.rows }, (_, i) => (i >= inside ? "On top" : inside === 1 ? "Inside" : i === 0 ? "Bottom shelf" : i === inside - 1 ? "Top shelf" : `Shelf ${i + 1}`));
}

/* ---------------------------------- Presets --------------------------------- */

export interface StoragePreset {
  id: string;
  name: string;
  category: "shelf" | "bookcase" | "cabinet";
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm?: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
  finish?: FurniturePlacement["finish"];
}

const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const BLACK = "#2d2a27";
const WHITE = "#efece6";
const BRASS = "#b8934f";
const SAGE = "#8f9a83";

const shelf = (id: string, name: string, size: [number, number, number], elevationCm: number, color: string, accentColor: string, params: ProceduralParams): StoragePreset => ({ id: `shelf-${id}`, name, category: "shelf", widthCm: size[0], depthCm: size[1], heightCm: size[2], elevationCm, color, accentColor, params });
const bookcase = (id: string, name: string, size: [number, number, number], color: string, accentColor: string, params: ProceduralParams): StoragePreset => ({ id: `bookcase-${id}`, name, category: "bookcase", widthCm: size[0], depthCm: size[1], heightCm: size[2], color, accentColor, params });

/** Ready-made shelving. The first of each kind is the size that kind takes when picked in the panel. */
const SHELVING: StoragePreset[] = [
  shelf("floating", "Floating shelf", [80, 23, 4], 140, OAK, OAK, { shelf: "floating" }),
  shelf("floating-long", "Long floating shelf", [120, 23, 4], 140, WHITE, WHITE, { shelf: "floating" }),
  shelf("beam", "Chunky beam shelf", [100, 20, 8], 130, WALNUT, WALNUT, { shelf: "floating" }),
  shelf("ledge", "Picture ledge", [90, 11, 7], 130, WHITE, WHITE, { shelf: "ledge" }),
  shelf("bracket", "Shelf on brackets", [90, 22, 20], 130, OAK, BLACK, { shelf: "bracket" }),
  shelf("hooks", "Shelf with coat hooks", [80, 20, 22], 150, OAK, BLACK, { shelf: "hooks" }),
  shelf("cube", "Cube wall shelf", [35, 24, 35], 130, WHITE, WHITE, { shelf: "cube" }),
  shelf("tiered", "Wall bookshelf", [80, 22, 90], 100, OAK, OAK, { shelf: "tiered", shelves: 3 }),
  shelf("rails", "Shelves on wall rails", [100, 25, 130], 70, OAK, BLACK, { shelf: "rails", shelves: 4 }),
  shelf("pipe", "Industrial pipe shelves", [100, 25, 100], 90, "#8a6a4c", BLACK, { shelf: "pipe", shelves: 3 }),
  shelf("corner", "Corner shelves", [30, 30, 80], 110, WHITE, WHITE, { shelf: "corner", shelves: 3, corner: "left" }),
  bookcase("tall", "Tall bookcase", [80, 30, 200], OAK, OAK, { bookcase: "classic", shelves: 5 }),
  bookcase("narrow", "Narrow bookcase", [40, 30, 200], WHITE, WHITE, { bookcase: "classic", shelves: 5 }),
  bookcase("low", "Low bookcase", [100, 30, 85], WHITE, WHITE, { bookcase: "classic", shelves: 2 }),
  bookcase("cubes", "Cube storage, 2 × 4", [77, 39, 147], WHITE, WHITE, { bookcase: "cubes", sections: 2, shelves: 4 }),
  bookcase("cubes-low", "Low cube storage, 4 × 2", [147, 39, 77], OAK, OAK, { bookcase: "cubes", sections: 4, shelves: 2 }),
  bookcase("cubes-large", "Large cube storage, 4 × 4", [147, 39, 147], WHITE, WHITE, { bookcase: "cubes", sections: 4, shelves: 4 }),
  { ...bookcase("cubes-doors", "Cube storage with doors and baskets", [147, 39, 87], OAK, BLACK, { bookcase: "cubes", sections: 4, shelves: 2, legs: "hairpin", handle: "finger", cells: { s0c0: "basket", s0c1: "door", s0c2: "door", s0c3: "basket", s1c1: "drawers" }, parts: { fronts: { color: SAGE } } }), finish: { main: "oak" } },
  { ...bookcase("lit", "Lit bookcase with a cornice", [120, 34, 220], "#33443d", BRASS, { bookcase: "cupboard", shelves: 4, sections: 2, doorStyle: "raised", handle: "disc", topStyle: "cornice", backPanel: "boarded", shelfSpacing: "tallBottom", led: true }) },
  bookcase("ladder", "Ladder shelf", [60, 42, 180], OAK, BLACK, { bookcase: "ladder", shelves: 5 }),
  bookcase("frame", "Metal frame shelving", [100, 35, 180], WALNUT, BLACK, { bookcase: "frame", shelves: 5 }),
  bookcase("frame-brass", "Brass frame shelving", [80, 33, 170], WHITE, BRASS, { bookcase: "frame", shelves: 5 }),
  bookcase("cupboard", "Bookcase with cupboard", [90, 38, 210], SAGE, BRASS, { bookcase: "cupboard", shelves: 4, doorStyle: "shaker", handle: "knob" }),
];

export const shelvingPresets = () => SHELVING.map((p) => ({ ...p, params: { ...p.params } }));

/** The usual size, params and colours for a kind, when a piece is switched to it. */
export const shelvingPresetFor = (category: FurnitureCategory, kind: string) => SHELVING.find((p) => p.category === category && (p.params.shelf ?? p.params.bookcase) === kind);
