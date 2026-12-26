import type { CabinetKind, DoorHandle, DoorStyle, FurniturePlacement, ProceduralParams } from "../types";
import { topHeight, type StoragePreset } from "./shelving";
import { DOOR_T, pairHinges, seesThrough } from "./wardrobe";

/**
 * Cabinets: cupboards, glass display cabinets, an arched one, slim shoe
 * cabinets, filing drawers, ones with curved ends, an open middle or a steel
 * frame, and ones that hang on the wall (params.mount
 * "wall"). Doors use the wardrobe's door styles and handles. Same local frame
 * as every piece: cm, front facing +Z, Y up from the base.
 */

export interface CabinetDoor {
  x0: number;
  x1: number;
  hinge: "left" | "right";
  y0: number;
  y1: number;
  style: DoorStyle;
  /** In the upper tier of a cabinet with two: its handle is near the bottom. */
  upper?: boolean;
}

export interface CabinetLayout {
  kind: CabinetKind;
  baseH: number;
  /** Front of the carcass; doors and drawers stand on it. */
  zF: number;
  /** Drawer (or tip-out flap) faces. */
  drawers: Array<{ x0: number; x1: number; y0: number; y1: number }>;
  /** The drawers' part of the front, from the bottom up. Empty (the same twice) with no drawers. */
  drawersY: [number, number];
  doors: CabinetDoor[];
  /** Doors side by side. */
  across: number;
  doorY0: number;
  doorY1: number;
  /** Height of the top laid over it. */
  topH: number;
  /** Tops of the shelves behind the doors, the floor of the cupboard first. */
  shelves: number[];
  doorStyle: DoorStyle;
  handle: DoorHandle;
  open: boolean;
  /** Curved ends: how far the curve comes in from each end. 0 for every other kind. */
  curve: number;
  /** Spaces with no front, always on show: an open middle, or the top row of a steel-framed cabinet. */
  bays: Array<{ x0: number; x1: number; y0: number; y1: number }>;
  /** Steel frame: how many spaces across and up. */
  grid: { cols: number; rows: number } | null;
  /** The inside can be seen. */
  showInside: boolean;
}

export const CABINET_KINDS: Record<CabinetKind, { label: string; note: string }> = {
  cupboard: { label: "Cupboard", note: "Doors with shelves behind them." },
  display: { label: "Glass display", note: "Glass doors and glass sides, so what is inside shows." },
  arched: { label: "Arched", note: "A rounded top, with doors to match." },
  curved: { label: "Curved ends", note: "Rounded at both front corners. Fluted doors carry on round the curve." },
  niche: { label: "Open middle", note: "Doors either side of open shelves." },
  modular: { label: "Steel frame", note: "Panels in a frame of steel tube, with an open row on top." },
  shoe: { label: "Shoe cabinet", note: "Slim, with fronts that tip out." },
  drawers: { label: "Drawers", note: "Deep drawers, for files or toys." },
};

export const cabinetKind = (p: Pick<FurniturePlacement, "params">): CabinetKind => p.params.cabinet ?? "cupboard";
export const hasCabinetDoors = (p: Pick<FurniturePlacement, "params">) => !["shoe", "drawers", "modular"].includes(cabinetKind(p));

export function cabinetLayout(p: Pick<FurniturePlacement, "params" | "widthCm" | "depthCm" | "heightCm">): CabinetLayout {
  const q = p.params;
  const kind = cabinetKind(p);
  const w = p.widthCm;
  const h = p.heightCm;
  const wall = q.mount === "wall";
  const legs = q.legs ?? "plinth";
  const baseH = wall || legs === "none" ? 0 : legs === "plinth" ? Math.min(6, h * 0.06) : Math.min(kind === "drawers" ? 6 : 15, h * 0.14);
  const topH = kind === "arched" || kind === "curved" || kind === "modular" ? 0 : topHeight(p);
  const zF = p.depthCm / 2 - DOOR_T;
  const curve = kind === "curved" ? Math.min(p.depthCm - 4, w * 0.2) : 0;
  /** Width the doors and drawers share. */
  const face = w - 2 * curve;
  const grid = (cols: number, rows: number, y0: number, y1: number) =>
    Array.from({ length: rows * cols }, (_, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return { x0: -face / 2 + (c * face) / cols, x1: -face / 2 + ((c + 1) * face) / cols, y0: y0 + (r * (y1 - y0)) / rows, y1: y0 + ((r + 1) * (y1 - y0)) / rows };
    });
  const style: DoorStyle = q.doorStyle ?? (kind === "display" || kind === "arched" ? "glass" : "flat");
  const base = { kind, baseH, zF, doorStyle: style, handle: q.handle ?? ("knob" as const), curve, bays: [], grid: null, topH, across: 0 };
  if (kind === "modular") {
    const rows = Math.max(1, Math.min(5, Math.round(q.drawers ?? h / 38)));
    const cols = Math.max(1, Math.min(5, Math.round(q.sections ?? Math.max(1, w / 60))));
    const cells = grid(cols, rows, baseH, h);
    const fronts = rows > 1 ? (rows - 1) * cols : cols;
    return { ...base, drawersY: [baseH, h], drawers: cells.slice(0, fronts), bays: cells.slice(fronts), grid: { cols, rows }, doors: [], doorY0: h, doorY1: h, shelves: [], open: false, showInside: false };
  }
  if (!hasCabinetDoors(p)) {
    const rows = Math.max(1, Math.min(6, Math.round(q.drawers ?? (h - baseH) / (kind === "shoe" ? 38 : 30))));
    const cols = Math.max(1, Math.min(4, Math.round(q.sections ?? Math.max(1, w / 80))));
    return { ...base, drawersY: [baseH, h - topH], drawers: grid(cols, rows, baseH, h - topH), doors: [], doorY0: h - topH, doorY1: h - topH, shelves: [], open: false, showInside: false };
  }
  const rows = Math.max(0, Math.min(3, Math.round(q.drawers ?? 0)));
  const drawerH = Math.min(20, (h - baseH) * 0.2);
  const over = rows > 0 && q.drawersAt === "top" && canHaveDrawersOnTop(kind);
  const doorY0 = over ? baseH : baseH + rows * drawerH;
  // two leaves meet under the top of an arch
  const n = kind === "arched" ? 2 : Math.max(1, Math.min(8, Math.round(q.sections ?? Math.max(1, face / 45))));
  const top = kind === "curved" ? h - CURVED_TOP : h - topH - (over ? rows * drawerH : 0);
  const row = (from: number, to: number, count: number) => pairHinges(count).map((hinge, i) => ({ x0: from + (i * (to - from)) / count, x1: from + ((i + 1) * (to - from)) / count, hinge }));
  // an open middle: the same doors on each side of it
  const half = kind === "niche" ? Math.max(12, w * 0.17) : 0;
  const each = Math.max(1, Math.round(n / 2));
  const columns = half ? [...row(-w / 2, -half, each), ...row(half, w / 2, each)] : row(-face / 2, face / 2, n);
  // behind an arch, the shelves stop where the curve starts
  const inside = (kind === "arched" ? h - archRise(p) : top) - doorY0;
  const spaces = q.noShelves?.length ? 1 : Math.max(1, Math.min(8, Math.round(q.shelves ?? inside / 36)));
  const open = !!q.doorsOpen;
  const shelves = Array.from({ length: spaces + (kind === "arched" ? 1 : 0) }, (_, i) => doorY0 + 1.8 + (i * (inside - 1.8)) / spaces);
  // two tiers of doors meet at the shelf nearest two fifths of the way up
  const upper = canHaveTiers(kind) && top - doorY0 > 70 ? q.upperDoors : undefined;
  const meet = doorY0 + (top - doorY0) * 0.42;
  const split = upper ? (shelves.length > 1 ? shelves.slice(1).reduce((a, b) => (Math.abs(b - meet) < Math.abs(a - meet) ? b : a)) - 0.7 : meet) : top;
  const doors: CabinetDoor[] = columns.map((c) => ({ ...c, y0: doorY0, y1: split, style }));
  if (upper && upper !== "open") doors.push(...columns.map((c) => ({ ...c, y0: split, y1: top, style: upper, upper: true })));
  return {
    ...base,
    drawers: rows ? grid(Math.max(1, Math.round(face / 70)), rows, ...(over ? ([top, h - topH] as const) : ([baseH, doorY0] as const))) : [],
    drawersY: over ? [top, h - topH] : [baseH, doorY0],
    across: columns.length,
    bays: half ? [{ x0: -half, x1: half, y0: doorY0, y1: top }] : [],
    doors,
    doorY0,
    doorY1: top,
    shelves,
    open,
    showInside: open || !!upper || seesThrough(style),
  };
}

/** Kinds whose drawers can go above the doors, and whose doors can be in two tiers. */
export const canHaveDrawersOnTop = (kind: CabinetKind) => kind === "cupboard" || kind === "display" || kind === "niche";
export const canHaveTiers = (kind: CabinetKind) => kind === "cupboard" || kind === "display";

/** Thickness of the top that runs over the doors and round the ends of a curved cabinet. */
export const CURVED_TOP = 2.4;

/** Height of the curved part of an arched cabinet. */
export const archRise = (p: Pick<FurniturePlacement, "widthCm" | "heightCm">) => Math.min(p.widthCm / 2, p.heightCm * 0.4);

/* ---------------------------------- Presets --------------------------------- */

const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const BLACK = "#2d2a27";
const WHITE = "#efece6";
const BRASS = "#b8934f";

const cabinet = (id: string, name: string, size: [number, number, number], color: string, accentColor: string, params: ProceduralParams, elevationCm = 0): StoragePreset => ({ id: `cabinet-${id}`, name, category: "cabinet", widthCm: size[0], depthCm: size[1], heightCm: size[2], elevationCm, color, accentColor, params });

const CABINETS: StoragePreset[] = [
  cabinet("display", "Glass display cabinet", [80, 40, 180], BLACK, BRASS, { cabinet: "display", sections: 2, legs: "metal", handle: "knob" }),
  cabinet("display-drawers", "Display cabinet with drawers", [100, 42, 190], WHITE, BRASS, { cabinet: "display", sections: 2, drawers: 2, legs: "plinth", handle: "knob" }),
  cabinet("arched", "Arched glass cabinet", [90, 40, 200], "#b9a58a", BLACK, { cabinet: "arched", legs: "plinth", handle: "bar" }),
  cabinet("tall", "Tall cupboard", [80, 40, 180], "#8e938f", BRASS, { cabinet: "cupboard", sections: 2, legs: "plinth", doorStyle: "shaker", handle: "knob" }),
  cabinet("dresser", "Dresser with glass doors above", [110, 42, 200], "#a7b0a0", BRASS, { cabinet: "cupboard", sections: 2, drawers: 1, legs: "plinth", doorStyle: "beaded", upperDoors: "barred", topStyle: "cornice", handle: "cup", led: true, parts: { inside: { color: "#efece6" } } }),
  cabinet("slim", "Slim cupboard", [40, 35, 180], WHITE, BLACK, { cabinet: "cupboard", sections: 1, legs: "plinth", handle: "bar" }),
  cabinet("highboard", "Highboard", [110, 42, 125], WALNUT, BLACK, { cabinet: "cupboard", sections: 2, drawers: 1, legs: "tapered", handle: "bar" }),
  cabinet("drinks", "Fluted drinks cabinet", [80, 45, 150], "#33443d", BRASS, { cabinet: "cupboard", sections: 2, legs: "metal", doorStyle: "fluted", handle: "long" }),
  cabinet("rattan", "Rattan cabinet", [90, 40, 110], OAK, BLACK, { cabinet: "cupboard", sections: 2, legs: "tapered", doorStyle: "rattan", handle: "knob" }),
  cabinet("louvred", "Louvred cabinet", [80, 40, 120], WHITE, BRASS, { cabinet: "cupboard", sections: 2, legs: "block", doorStyle: "louvred", handle: "knob" }),
  { ...cabinet("curved", "Curved fluted sideboard", [160, 45, 78], "#c19a6b", BLACK, { cabinet: "curved", sections: 2, legs: "plinth", doorStyle: "fluted", handle: "none" }), finish: { main: "oak" } },
  { ...cabinet("curved-tall", "Curved drinks cabinet, tall", [95, 45, 145], "#5d3d29", BRASS, { cabinet: "curved", sections: 2, legs: "metal", doorStyle: "fluted", handle: "long" }), finish: { main: "walnut", accent: "brass" } },
  { ...cabinet("niche", "Sideboard with an open middle", [180, 42, 82], "#5d3d29", BLACK, { cabinet: "niche", sections: 2, legs: "tapered", doorStyle: "rattan", handle: "none" }), finish: { main: "walnut" } },
  cabinet("niche-tall", "Tall cabinet with an open middle", [140, 40, 195], "#a7b0a0", BRASS, { cabinet: "niche", sections: 2, drawers: 1, legs: "plinth", doorStyle: "shaker", handle: "knob" }),
  { ...cabinet("modular", "Steel-framed sideboard", [152, 40, 78], "#d9a22e", "#dcdcdc", { cabinet: "modular", sections: 2, drawers: 2, legs: "metal", handle: "knob" }), finish: { main: "lacquer", accent: "chrome" } },
  { ...cabinet("modular-tall", "Steel-framed cabinet, tall", [78, 40, 150], "#33506b", "#dcdcdc", { cabinet: "modular", sections: 1, drawers: 4, legs: "metal", handle: "knob" }), finish: { main: "lacquer", accent: "chrome" } },
  cabinet("shoe", "Slim shoe cabinet", [75, 18, 120], WHITE, BLACK, { cabinet: "shoe", sections: 1, drawers: 3, legs: "plinth", handle: "edge" }),
  cabinet("filing", "Filing cabinet", [46, 60, 70], "#5d6a66", BRASS, { cabinet: "drawers", sections: 1, drawers: 2, legs: "none", handle: "cup" }),
  cabinet("wall", "Wall cabinet", [60, 30, 65], WHITE, BLACK, { cabinet: "cupboard", mount: "wall", sections: 2, doorStyle: "shaker", handle: "knob" }, 140),
  cabinet("wall-glass", "Glass wall cabinet", [80, 30, 60], BLACK, BRASS, { cabinet: "display", mount: "wall", sections: 2, handle: "knob" }, 140),
  cabinet("wall-long", "Floating wall unit", [150, 35, 36], OAK, BLACK, { cabinet: "cupboard", mount: "wall", sections: 3, handle: "none" }, 40),
];

export const cabinetPresets = () => CABINETS.map((p) => ({ ...p, params: { ...p.params } }));

/** The usual size and set-up for a kind, when a cabinet is switched to it. */
export const cabinetPresetFor = (kind: CabinetKind, wall: boolean) => {
  const same = CABINETS.filter((p) => p.params.cabinet === kind);
  return same.find((p) => (p.params.mount === "wall") === wall) ?? (wall ? undefined : same[0]);
};
