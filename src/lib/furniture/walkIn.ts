import type { FurniturePlacement, PartLook, ProceduralParams, SurfaceFinishId, WalkIn } from "../types";
import type { PartDef } from "./parts";

/**
 * Walk-in showers: every choice about them, and where each piece of one is.
 * The model, the plan and the panel all read `walkInLayout`, so they agree.
 * In centimetres from the middle of the footprint, back wall at -depth / 2.
 * The closed end is the side `fittingSide` names; you walk in at the other.
 */

type Input = Pick<FurniturePlacement, "params" | "widthCm" | "depthCm" | "heightCm">;
export type WalkInChoices = Required<Omit<WalkIn, "panelCm">>;

const USUAL: WalkInChoices = {
  layout: "panel", glass: "clear", frame: "slim", brace: "wall", towelRail: false, tray: "low", drain: "back", slats: false,
  lining: "none", tiles: "slab", store: "none", bottles: true, seat: "none", set: "bar", head: "round", headCm: 20, at: "back",
};

type Options<K extends keyof WalkInChoices> = Array<{ value: WalkInChoices[K]; label: string }>;
export const WALK_IN_OPTIONS = {
  layout: [{ value: "panel", label: "One panel in front" }, { value: "turned", label: "One panel, turned in at the end" }, { value: "corner", label: "Front and end glass" }, { value: "pair", label: "Two panels, way in between" }, { value: "open", label: "No glass, open wet room" }] as Options<"layout">,
  glass: [{ value: "clear", label: "Clear" }, { value: "band", label: "Clear with a frosted band" }, { value: "frosted", label: "Frosted" }, { value: "fluted", label: "Fluted" }, { value: "smoked", label: "Smoked grey" }, { value: "bronze", label: "Bronze" }] as Options<"glass">,
  frame: [{ value: "none", label: "Frameless" }, { value: "slim", label: "Floor channel only" }, { value: "full", label: "Framed all round" }, { value: "grid", label: "Grid, like a steel window" }] as Options<"frame">,
  brace: [{ value: "wall", label: "To wall" }, { value: "ceiling", label: "To ceiling" }, { value: "none", label: "None" }] as Options<"brace">,
  tray: [{ value: "level", label: "Level" }, { value: "low", label: "Low tray" }, { value: "step", label: "Step up" }] as Options<"tray">,
  drain: [{ value: "back", label: "Long, at the back" }, { value: "end", label: "Long, at the closed end" }, { value: "square", label: "Square, in the middle" }, { value: "round", label: "Round, in the middle" }] as Options<"drain">,
  lining: [{ value: "none", label: "None" }, { value: "back", label: "Back" }, { value: "both", label: "Both" }] as Options<"lining">,
  tiles: [{ value: "slab", label: "Large slabs, no joints" }, { value: "large", label: "Large squares, 60 cm" }, { value: "metro", label: "Metro, 20 × 7.5 cm" }, { value: "upright", label: "Upright, 7.5 × 20 cm" }, { value: "square", label: "Small squares, 10 cm" }] as Options<"tiles">,
  store: [{ value: "none", label: "None" }, { value: "niche", label: "Niche set into the wall" }, { value: "corner", label: "Corner shelves" }, { value: "ledge", label: "Long shelf" }] as Options<"store">,
  seat: [{ value: "none", label: "None" }, { value: "bench", label: "Built-in bench" }, { value: "fold", label: "Fold-down seat" }, { value: "stool", label: "Stool" }] as Options<"seat">,
  set: [{ value: "bar", label: "Rain head and hand shower" }, { value: "hidden", label: "Controls set into the wall" }, { value: "ceiling", label: "Rain head from the ceiling" }, { value: "hand", label: "Hand shower on a rail" }, { value: "column", label: "Column with body jets" }] as Options<"set">,
  head: [{ value: "round", label: "Round" }, { value: "square", label: "Square" }] as Options<"head">,
  at: [{ value: "back", label: "Back wall" }, { value: "end", label: "Closed end" }] as Options<"at">,
};
export const HEAD_SIZES = [20, 25, 30, 40];

/** The choices as they are drawn: what is left out filled in, and what can't be together put right. */
export function walkInOf(f: Pick<FurniturePlacement, "params">): WalkInChoices {
  const c: WalkInChoices = { ...USUAL, ...f.params.walkIn };
  // glass at the closed end leaves no wall there to tile or to fix a shower to
  if (c.layout === "corner") {
    c.at = "back";
    if (c.lining === "both") c.lining = "back";
  }
  // a niche needs something to be set into
  if (c.store === "niche" && c.lining === "none") c.lining = "back";
  return c;
}

/** The shortest and longest front glass that still leaves a way in. */
export function panelRange(f: Input): [number, number] {
  const { layout } = walkInOf(f);
  const most = layout === "pair" ? (f.widthCm - 45) / 2 : f.widthCm - 45;
  return [Math.min(20, Math.max(5, most)), Math.max(5, most)];
}

export function panelCm(f: Input): number {
  const w = f.widthCm;
  const own = f.params.walkIn?.panelCm;
  const [lo, hi] = panelRange(f);
  if (own !== undefined) return Math.min(hi, Math.max(lo, own));
  return walkInOf(f).layout === "pair" ? Math.max(lo, (w - 60) / 2) : Math.min(w - 50, Math.max(70, w * 0.62));
}

/** A sheet of glass, standing along the front or running front to back, on its centre line. */
export interface Pane {
  along: "x" | "z";
  /** Its place across the other way. */
  at: number;
  from: number;
  to: number;
  /** The end nobody holds up, if it has one. */
  free?: number;
}
export interface Span { x0: number; x1: number; y0: number; y1: number }

export interface WalkInLayout {
  c: WalkInChoices;
  /** Which way the closed end is: 1 right, -1 left. */
  s: 1 | -1;
  panes: Pane[];
  /** Height of the tray, and of the floor you stand on. */
  trayCm: number;
  floorY: number;
  /** The face of the back wall and of the closed end, in front of any lining. */
  backZ: number;
  endX: number;
  /** How thick the lining behind and at the end is; 0 for none. */
  backT: number;
  endT: number;
  /** Where along the back wall (or, at the end, front to back) the shower is. */
  showerAt: number;
  /** The niche or long shelf along the back wall. */
  hold?: Span;
  drain: { x0: number; x1: number; z0: number; z1: number };
  seat?: { x0: number; x1: number; z0: number; z1: number; y: number; /** Fold-down seats: fixed to the end wall, or to the back one where the end is glass. */ on: "end" | "back" };
}

const GLASS_IN = 4;
const LINING = 1.2;
const NICHE = 10;
export const SEAT_CM = 46;

export function walkInLayout(f: Input): WalkInLayout {
  const { widthCm: w, depthCm: d, heightCm: h } = f;
  const c = walkInOf(f);
  const s = f.params.fittingSide === "right" ? 1 : -1;
  const backT = c.lining === "none" ? 0 : c.store === "niche" ? Math.min(NICHE, d * 0.2) : LINING;
  const endT = c.lining === "both" ? LINING : 0;
  const backZ = -d / 2 + backT;
  const endX = s * (w / 2 - endT);
  const front = d / 2 - GLASS_IN;
  const len = panelCm(f);
  const free = s * (w / 2 - len);
  const sorted = (a: number, b: number) => ({ from: Math.min(a, b), to: Math.max(a, b) });

  const panes: Pane[] = [];
  if (c.layout === "corner") {
    const end = s * (w / 2 - GLASS_IN);
    panes.push({ along: "x", at: front, ...sorted(end, free), free }, { along: "z", at: end, from: backZ, to: front });
  } else if (c.layout !== "open") panes.push({ along: "x", at: front, ...sorted(endX, free), free });
  if (c.layout === "turned") panes.push({ along: "z", at: free, from: front - Math.min(30, d / 3), to: front });
  if (c.layout === "pair") panes.push({ along: "x", at: front, ...sorted(-s * (w / 2), -free), free: -free });

  const trayCm = c.tray === "level" ? 0.8 : c.tray === "step" ? 12 : 3;
  const floorY = c.tray === "level" ? trayCm : trayCm - 0.8;

  // measured towards the closed end: the shower is behind the middle of the glass, and shelves go on the way-in side of it
  const u = c.layout === "pair" ? 0 : w / 2 - (c.layout === "open" ? Math.min(w - 50, Math.max(70, w * 0.62)) : len) / 2;
  const showerAt = c.at === "end" ? 0 : s * Math.max(-w / 2 + 14, Math.min(w / 2 - (c.store === "corner" ? 34 : 14), u));
  let hold: Span | undefined;
  if (c.store === "niche" || c.store === "ledge") {
    const lo = -w / 2 + 6;
    const hi = c.at === "end" ? w / 2 - 6 : s * showerAt - 17;
    const wide = Math.min(60, hi - lo);
    const mid = c.at === "end" ? 0 : hi - wide / 2;
    // on a narrow shower there is no room beside it
    if (wide >= 18) {
      const y0 = Math.min(108, h * 0.55);
      hold = { x0: Math.min(s * (mid - wide / 2), s * (mid + wide / 2)), x1: Math.max(s * (mid - wide / 2), s * (mid + wide / 2)), y0, y1: c.store === "niche" ? Math.min(y0 + 32, h - 10) : y0 + 2 };
    }
  }

  const drain =
    c.drain === "back" ? { x0: -w / 2 + 6, x1: w / 2 - 6, z0: backZ + 6, z1: backZ + 9 }
    : c.drain === "end" ? { x0: endX - s * 7.5 - 1.5, x1: endX - s * 7.5 + 1.5, z0: backZ + 6, z1: front - 6 }
    : { x0: -6, x1: 6, z0: -6, z1: 6 };

  const inner = c.layout === "corner" ? s * (w / 2 - GLASS_IN - 1) : endX;
  const box = (deep: number, z0: number, z1: number) => ({ x0: Math.min(inner, inner - s * deep), x1: Math.max(inner, inner - s * deep), z0, z1 });
  const mid = (backZ + front) / 2;
  const seat: WalkInLayout["seat"] =
    c.seat === "bench" ? { ...box(Math.min(35, w * 0.3), backZ, front - 1), y: SEAT_CM, on: "end" }
    : c.seat === "stool" ? { ...box(34, mid - 14, mid + 14), x0: Math.min(inner - s * 6, inner - s * 40), x1: Math.max(inner - s * 6, inner - s * 40), y: SEAT_CM, on: "end" }
    : c.seat === "fold" ? (c.layout === "corner" ? { x0: Math.min(inner - s * 3, inner - s * 43), x1: Math.max(inner - s * 3, inner - s * 43), z0: backZ, z1: backZ + 32, y: SEAT_CM, on: "back" } : { ...box(32, mid - 20, mid + 20), y: SEAT_CM, on: "end" })
    : undefined;
  return { c, s, panes, trayCm, floorY, backZ, endX, backT, endT, showerAt, hold, drain, seat };
}

/** The joints between tiles on a wall `w` wide and `h` high, from its bottom left corner, leaving out a hole. */
export function tileJoints(tiles: WalkInChoices["tiles"], w: number, h: number, hole?: Span, joint = 0.3): Span[] {
  if (tiles === "slab") return [];
  const [tw, th] = tiles === "large" ? [60, 60] : tiles === "metro" ? [20, 7.5] : tiles === "upright" ? [7.5, 20] : [10, 10];
  const out: Span[] = [];
  const j = joint / 2;
  const add = (r: Span) => {
    if (r.x1 - r.x0 < 0.01 || r.y1 - r.y0 < 0.01) return;
    if (!hole || r.x1 <= hole.x0 || r.x0 >= hole.x1 || r.y1 <= hole.y0 || r.y0 >= hole.y1) return void out.push(r);
    // what is left of it either side of the hole
    if (r.x1 - r.x0 > r.y1 - r.y0) {
      if (r.x0 < hole.x0) out.push({ ...r, x1: hole.x0 });
      if (r.x1 > hole.x1) out.push({ ...r, x0: hole.x1 });
    } else {
      if (r.y0 < hole.y0) out.push({ ...r, y1: hole.y0 });
      if (r.y1 > hole.y1) out.push({ ...r, y0: hole.y1 });
    }
  };
  for (let y = th; y < h - 1; y += th) add({ x0: 0, x1: w, y0: y - j, y1: y + j });
  if (tiles !== "metro") for (let x = tw; x < w - 1; x += tw) add({ x0: x - j, x1: x + j, y0: 0, y1: h });
  else
    for (let row = 0; row * th < h; row++)
      for (let x = row % 2 ? tw / 2 : tw; x < w - 0.5; x += tw) add({ x0: x - j, x1: x + j, y0: row * th + j, y1: Math.min(h, (row + 1) * th - j) });
  return out;
}

export const LINING_LOOK: PartLook = { color: "#eceeea", finish: "ceramic" };
export const GROUT_LOOK: PartLook = { color: "#a5a39c" };
export const SEAT_LOOK: PartLook = { color: "#a8713f", finish: "teak" };

/** The parts of a walk-in shower that can have a colour and material of their own. */
export function walkInParts(f: Pick<FurniturePlacement, "params">): PartDef[] {
  const c = walkInOf(f);
  const comes = (id: PartDef["id"], label: string, look: PartLook): PartDef => ({ id, label, follows: look.color, finish: look.finish });
  const timber = [c.seat !== "none" && "Seat", c.slats && "slats"].filter(Boolean).join(" and ");
  return [
    ...(c.lining === "none" ? [] : [comes("lining", c.tiles === "slab" ? "Wall panels" : "Wall tiles", LINING_LOOK)]),
    ...(c.lining === "none" || c.tiles === "slab" ? [] : [comes("grout", "Grout", GROUT_LOOK)]),
    ...(c.store === "corner" || c.store === "ledge" ? [{ id: "shelf", label: c.store === "corner" ? "Corner shelves" : "Long shelf", follows: "accent" } as PartDef] : []),
    ...(timber ? [comes("seat", timber === "slats" ? "Floor slats" : timber, SEAT_LOOK)] : []),
  ];
}

export interface WalkInDesign {
  id: string;
  label: string;
  color: string;
  accentColor: string;
  finish?: { main?: SurfaceFinishId; accent?: SurfaceFinishId };
  walkIn?: WalkIn;
  parts?: ProceduralParams["parts"];
}

const CHROME = { accentColor: "#cfd2d4" };
const BLACK = { accentColor: "#262422" };
const BRASS = { accentColor: "#b8934f" };

/** Ready-made walk-in showers. Each sets everything but the size, the side and the length of the glass. */
export const WALK_IN_DESIGNS: WalkInDesign[] = [
  { id: "simple", label: "Simple glass", color: "#e4e1da", ...CHROME },
  { id: "blackGrid", label: "Black grid", color: "#f3f2ee", ...BLACK, finish: { accent: "blackMetal" }, walkIn: { frame: "grid", brace: "none", lining: "both", tiles: "metro", store: "niche", head: "round", headCm: 25 }, parts: { lining: { color: "#f4f4f0", finish: "ceramic" }, grout: { color: "#8d8f8e" } } },
  { id: "marble", label: "Marble and brass", color: "#efebe5", ...BRASS, finish: { main: "marble", accent: "brass" }, walkIn: { frame: "none", tray: "level", drain: "end", lining: "both", tiles: "slab", store: "niche", set: "hidden", headCm: 30 }, parts: { lining: { color: "#efebe5", finish: "marble" } } },
  { id: "spa", label: "Spa", color: "#d6cbb8", ...BLACK, finish: { main: "limestone", accent: "blackMetal" }, walkIn: { frame: "none", brace: "ceiling", tray: "level", slats: true, lining: "both", tiles: "large", store: "ledge", seat: "bench", set: "ceiling", head: "square", headCm: 40 }, parts: { lining: { color: "#d6cbb8", finish: "limestone" }, grout: { color: "#b7ab97" } } },
  { id: "fluted", label: "Fluted glass", color: "#efede8", ...BRASS, finish: { accent: "agedBrass" }, walkIn: { glass: "fluted", frame: "full", brace: "none", lining: "both", tiles: "upright", store: "ledge", set: "hidden", headCm: 25 }, parts: { lining: { color: "#8fa596", finish: "ceramic" }, grout: { color: "#dcdcd2" } } },
  { id: "slate", label: "Dark slate", color: "#5c6266", accentColor: "#b9bcbd", finish: { main: "slate", accent: "steel" }, walkIn: { glass: "smoked", frame: "none", tray: "level", lining: "both", tiles: "large", store: "niche", set: "hidden", head: "square", headCm: 30 }, parts: { lining: { color: "#5c6266", finish: "slate" }, grout: { color: "#3c4043" } } },
  { id: "wetRoom", label: "Open wet room", color: "#d9d4ca", ...CHROME, finish: { main: "terrazzo" }, walkIn: { layout: "open", tray: "level", drain: "square", lining: "both", tiles: "square", store: "corner", seat: "fold", set: "bar", headCm: 25 }, parts: { lining: { color: "#e7ece9", finish: "ceramic" }, grout: { color: "#aeb5b3" } } },
  { id: "family", label: "Family", color: "#f6f5f1", ...CHROME, walkIn: { layout: "turned", glass: "band", towelRail: true, lining: "both", tiles: "slab", store: "corner", seat: "stool", set: "bar" }, parts: { lining: { color: "#e9ecea", finish: "ceramic" } } },
];

type Styled = Pick<FurniturePlacement, "params" | "color" | "accentColor" | "finish">;
export function applyWalkInDesign(f: Pick<FurniturePlacement, "params">, to: WalkInDesign): Styled {
  const own = f.params.walkIn?.panelCm;
  const walkIn = to.walkIn || own !== undefined ? { ...to.walkIn, ...(own !== undefined && { panelCm: own }) } : undefined;
  return { color: to.color, accentColor: to.accentColor, finish: { main: to.finish?.main ?? "plain", accent: to.finish?.accent ?? "plain" }, params: { ...f.params, walkIn, parts: to.parts } };
}

const said = (v: unknown): string =>
  v && typeof v === "object" ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}:${said(x)}`)}}` : String(v);

/** The ready-made design a shower still is, if nothing about it was changed since. */
export function currentWalkInDesign(f: Styled): string | undefined {
  const as = (x: Styled) => said([x.color, x.accentColor, x.finish?.main ?? "plain", x.finish?.accent ?? "plain", x.finish?.mainPolish, x.finish?.accentPolish, walkInOf(x), x.params.parts ?? {}]);
  const now = as(f);
  return WALK_IN_DESIGNS.find((d) => as(applyWalkInDesign(f, d)) === now)?.id;
}
