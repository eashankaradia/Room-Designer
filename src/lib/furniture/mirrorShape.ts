import type { FurniturePlacement } from "../types";

export type MirrorShape = "rect" | "round" | "arch" | "organic";

/** How a mirror is cut. Round and oval are the same shape: an ellipse filling its width and height. */
export function mirrorShape(p: Pick<FurniturePlacement, "params">): MirrorShape {
  const s = p.params.shape;
  return s === "arch" || s === "organic" ? s : s === "round" || s === "oval" ? "round" : "rect";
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

/** An uneven pebble, filling 1 × 1 about the origin. `t` runs once round it, anticlockwise from the right. */
const pebble = (t: number): [number, number] => {
  const a = t * 2 * Math.PI;
  const r = 1 + 0.12 * Math.cos(2 * a + 0.7) + 0.075 * Math.cos(3 * a - 1.1) + 0.025 * Math.cos(5 * a + 2);
  return [r * Math.cos(a), r * Math.sin(a)];
};
const spread = (() => {
  const pts = Array.from({ length: 720 }, (_, i) => pebble(i / 720));
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
})();
export function organicAt(t: number): [number, number] {
  const [x, y] = pebble(t);
  return [(x - spread.x0) / (spread.x1 - spread.x0) - 0.5, (y - spread.y0) / (spread.y1 - spread.y0) - 0.5];
}

/** Outline of any shape, w × h cm, centred on the origin and anticlockwise. `radius` rounds a rectangle's corners. */
export function outlineOf(shape: MirrorShape, w: number, h: number, radius = 0): Array<[number, number]> {
  if (shape === "arch") return archOutline(w, h);
  if (shape === "round") return Array.from({ length: 96 }, (_, i) => [(w / 2) * Math.cos((i / 48) * Math.PI), (h / 2) * Math.sin((i / 48) * Math.PI)]);
  if (shape === "organic") return Array.from({ length: 128 }, (_, i) => organicAt(i / 128)).map(([x, y]) => [x * w, y * h]);
  const r = Math.min(radius, w / 2 - 0.01, h / 2 - 0.01);
  if (r <= 0.05) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  return [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].flatMap(([sx, sy, from]) =>
    Array.from({ length: 13 }, (_, i): [number, number] => {
      const a = ((from + i * 7.5) * Math.PI) / 180;
      return [sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a)];
    }),
  );
}
