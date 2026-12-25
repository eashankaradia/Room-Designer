import type { WindowDressing } from "./types";

/** What curtains hang from: a round pole with rings, or a slim track. */
export type CurtainHanging = "pole" | "track";

/** Colours a new pole or track starts in. */
export const POLE_COLOR = "#2d2a27";
export const TRACK_COLOR = "#f2f0eb";

/** Room a pole's end and its finial, or a track's end cap, takes up past the fabric (cm). */
const END_CM: Record<CurtainHanging, number> = { pole: 8.5, track: 1 };
/** Least fabric in one curtain (cm). */
export const MIN_CURTAIN_CM = 8;

export const hangingOf = (d: Pick<WindowDressing, "hanging">): CurtainHanging => d.hanging ?? "pole";

/** Where a window sits along its wall (cm). */
export interface WindowSpot {
  offsetCm: number;
  widthCm: number;
  wallCm: number;
}

/** The widest these curtains can be: wall to wall, less the ends of the pole or track. Never narrower than the window. */
export function maxCurtainWidth(d: Pick<WindowDressing, "hanging">, w: WindowSpot): number {
  return Math.max(w.widthCm, w.wallCm - 2 * END_CM[hangingOf(d)]);
}

/**
 * Where the curtains start and end along the wall. They are centred on the
 * window, and move over instead of running through the wall in a corner.
 */
export function curtainSpan(d: Pick<WindowDressing, "hanging" | "extendCm">, w: WindowSpot): { x0: number; x1: number; widthCm: number } {
  const widthCm = Math.min(maxCurtainWidth(d, w), w.widthCm + 2 * Math.max(0, d.extendCm));
  const end = END_CM[hangingOf(d)];
  const centred = w.offsetCm + w.widthCm / 2 - widthCm / 2;
  // a window hard up in a corner is still covered, whatever the pole's end needs
  const lo = Math.min(end, w.offsetCm);
  const hi = Math.max(w.wallCm - end, w.offsetCm + w.widthCm) - widthCm;
  const x0 = Math.max(lo, Math.min(hi, centred));
  return { x0, x1: x0 + widthCm, widthCm };
}

/** The overhang each side that makes the curtains this wide altogether. */
export const extendForWidth = (widthCm: number, w: WindowSpot) => Math.max(0, (widthCm - w.widthCm) / 2);

/** Width of each curtain when drawn open: the person's own, or a sixth of the pole. Never more than half. */
export function openCurtainWidth(d: Pick<WindowDressing, "openWidthCm">, spanCm: number): number {
  return Math.min(spanCm / 2, Math.max(MIN_CURTAIN_CM, d.openWidthCm ?? Math.max(14, spanCm * 0.16)));
}

/** Width of each curtain now, between open and meeting in the middle. */
export function curtainWidth(d: Pick<WindowDressing, "openWidthCm" | "closedPct">, spanCm: number): number {
  const open = openCurtainWidth(d, spanCm);
  return open + (spanCm / 2 - open) * (Math.min(100, Math.max(0, d.closedPct)) / 100);
}

/** The colour after swapping pole and track: a starting colour changes with it, a chosen one stays. */
export function hangingColor(color: string, to: CurtainHanging): string {
  const c = color.toLowerCase();
  return c === POLE_COLOR || c === TRACK_COLOR ? (to === "track" ? TRACK_COLOR : POLE_COLOR) : color;
}
