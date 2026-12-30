import type { DoorDesign, FittingFinish, FrameWeight, GlassKind, SurfaceFinishId, WindowFeature, WindowOpening } from "./types";

/* What doors, windows and curtains come in. */

export const DOOR_DESIGNS: Array<{ value: DoorDesign; label: string }> = [
  { value: "two", label: "Two panels" },
  { value: "four", label: "Four panels" },
  { value: "six", label: "Six panels" },
  { value: "shaker", label: "Shaker" },
  { value: "ladder", label: "Five across" },
  { value: "boarded", label: "Cottage boards" },
  { value: "flush", label: "Flat" },
];

/** A band of panels across a door: from and to as shares of its height, and how many side by side. */
export interface PanelBand {
  from: number;
  to: number;
  across: number;
}

/** The panels of a door without glass, from the floor up. */
export const DOOR_PANELS: Record<DoorDesign, PanelBand[]> = {
  two: [{ from: 0.09, to: 0.51, across: 1 }, { from: 0.59, to: 0.95, across: 1 }],
  four: [{ from: 0.1, to: 0.4, across: 2 }, { from: 0.49, to: 0.94, across: 2 }],
  six: [{ from: 0.1, to: 0.36, across: 2 }, { from: 0.45, to: 0.76, across: 2 }, { from: 0.81, to: 0.94, across: 2 }],
  shaker: [{ from: 0.1, to: 0.44, across: 1 }, { from: 0.52, to: 0.94, across: 1 }],
  ladder: [0, 1, 2, 3, 4].map((i) => ({ from: 0.09 + i * 0.174, to: 0.09 + i * 0.174 + 0.134, across: 1 })),
  boarded: [],
  flush: [],
};
/** Panels that are plain and flat, without a moulding round them. */
export const FLAT_PANELS: ReadonlySet<DoorDesign> = new Set<DoorDesign>(["shaker", "ladder"]);

type Timber = SurfaceFinishId | "painted";
/** What doors and window frames are made of. */
export const TIMBERS: Array<{ value: Timber; label: string }> = [
  { value: "painted", label: "Painted" },
  { value: "oak", label: "Oak" },
  { value: "ash", label: "Pale ash" },
  { value: "pine", label: "Pine" },
  { value: "teak", label: "Teak" },
  { value: "cherry", label: "Cherry" },
  { value: "walnut", label: "Walnut" },
  { value: "darkOak", label: "Smoked oak" },
];

/** Window frames also come in aluminium. */
export type FrameMaterial = Timber | "aluminium";
export const FRAME_MATERIALS: Array<{ value: FrameMaterial; label: string }> = [TIMBERS[0], { value: "aluminium", label: "Aluminium" }, ...TIMBERS.slice(1)];

export const FRAME_WEIGHTS: Array<{ value: FrameWeight | "usual"; label: string }> = [
  { value: "slim", label: "Slim" },
  { value: "usual", label: "Usual" },
  { value: "wide", label: "Wide" },
];
/** How much wider or narrower everything that holds the glass is. */
export const heftOf = (f: { frame?: FrameWeight }) => (f.frame === "slim" ? 0.62 : f.frame === "wide" ? 1.4 : 1);

export const GLASS_KINDS: Array<{ value: GlassKind | "clear"; label: string }> = [
  { value: "clear", label: "Clear" },
  { value: "tinted", label: "Tinted" },
  { value: "frosted", label: "Frosted" },
  { value: "leaded", label: "Leaded" },
];
/** The share of the light through clear glass that this kind lets in. */
export const glassLets = (g: GlassKind | undefined) => (g === "tinted" ? 0.55 : g === "frosted" ? 0.88 : g === "leaded" ? 0.92 : 1);

export const FITTINGS: Array<{ value: FittingFinish; label: string }> = [
  { value: "nickel", label: "Satin nickel" },
  { value: "chrome", label: "Chrome" },
  { value: "brass", label: "Brushed brass" },
  { value: "bronze", label: "Dark bronze" },
  { value: "blackMetal", label: "Black" },
];

/** Curtain fabrics, and the share of the light behind them that glows through. */
export const CURTAIN_FABRICS: Array<{ value: SurfaceFinishId; label: string; glow: number }> = [
  { value: "linen", label: "Linen", glow: 0.3 },
  { value: "wool", label: "Wool", glow: 0.14 },
  { value: "velvet", label: "Velvet", glow: 0.06 },
  { value: "chenille", label: "Chenille", glow: 0.1 },
  { value: "herringbone", label: "Herringbone", glow: 0.18 },
  { value: "tweed", label: "Tweed", glow: 0.12 },
  { value: "stripe", label: "Striped", glow: 0.28 },
  { value: "check", label: "Checked", glow: 0.28 },
];

/* ---------------------------- Window styles ---------------------------- */

export type WindowStyle = "single" | "double" | "triple" | "georgian" | "sash" | "georgianSash" | "fixed";
type Style = Required<Pick<WindowFeature, "opens" | "paneColumns" | "paneRows">>;

export const WINDOW_STYLES: Record<WindowStyle, Style & { label: string }> = {
  single: { label: "Single casement", opens: "casement", paneColumns: 1, paneRows: 1 },
  double: { label: "Double casement", opens: "casement", paneColumns: 2, paneRows: 1 },
  triple: { label: "Triple casement", opens: "casement", paneColumns: 3, paneRows: 1 },
  georgian: { label: "Georgian casement", opens: "casement", paneColumns: 4, paneRows: 3 },
  sash: { label: "Sliding sash", opens: "sash", paneColumns: 1, paneRows: 2 },
  georgianSash: { label: "Georgian sash", opens: "sash", paneColumns: 3, paneRows: 4 },
  fixed: { label: "Fixed, no opening", opens: "fixed", paneColumns: 1, paneRows: 1 },
};

/** The style a window matches, or null when its panes were set by hand. */
export function windowStyleOf(f: { opens?: WindowOpening; paneColumns: number; paneRows: number }): WindowStyle | null {
  const hit = Object.entries(WINDOW_STYLES).find(([, s]) => s.opens === (f.opens ?? "casement") && s.paneColumns === f.paneColumns && s.paneRows === f.paneRows);
  return (hit?.[0] as WindowStyle | undefined) ?? null;
}
