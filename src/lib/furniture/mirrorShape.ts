import type { FurniturePlacement } from "../types";

export type MirrorShape = "rect" | "round" | "arch";

/** How a mirror is cut. Round and oval are the same shape: an ellipse filling its width and height. */
export function mirrorShape(p: Pick<FurniturePlacement, "params">): MirrorShape {
  const s = p.params.shape;
  return s === "arch" ? "arch" : s === "round" || s === "oval" ? "round" : "rect";
}

/**
 * How much of an arched mirror's height the curve takes, cm: half the width, so
 * the top is a true half circle. A mirror too low for that gets a flatter curve.
 */
export const archRise = (w: number, h: number) => Math.min(w / 2, h);

/**
 * Outline of an arched mirror, w × h cm, centred on the origin: straight sides,
 * flat bottom, curved top. Anticlockwise from the bottom left. Taking the same
 * amount off both sides, the bottom and the top leaves a rim of even width,
 * which is how the glass sits inside its frame.
 */
export function archOutline(w: number, h: number, segments = 48): Array<[number, number]> {
  const rise = archRise(w, h);
  const spring = h / 2 - rise;
  const pts: Array<[number, number]> = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
  ];
  // with no straight sides, the curve starts right on the bottom corners
  const flat = rise >= h;
  for (let i = flat ? 1 : 0; i <= segments - (flat ? 1 : 0); i++) {
    const a = (Math.PI * i) / segments;
    pts.push([(w / 2) * Math.cos(a), spring + rise * Math.sin(a)]);
  }
  return pts;
}

/** Share of its width × height that an arched mirror covers. */
export const archShare = (w: number, h: number) => 1 - ((1 - Math.PI / 4) * archRise(w, h)) / h;
