import { isValidOutline } from "./shape";
import type { Pt } from "./shape";

/**
 * What runs along the edge of a shape: border rows, nosings and edging, with
 * mitred corners. Outlines are clockwise seen from above, in cm.
 */

/** A shape and the same shape drawn in by `d`, corner for corner. */
export function mitred(pts: Pt[], d: number): { outer: Pt[]; inner: Pt[] } {
  const outer = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q.x - p.x, q.z - p.z) > 0.05; });
  const n = outer.length;
  const inner = outer.map((p, i) => {
    const a = outer[(i - 1 + n) % n];
    const b = outer[(i + 1) % n];
    const l1 = Math.hypot(p.x - a.x, p.z - a.z);
    const l2 = Math.hypot(b.x - p.x, b.z - p.z);
    // inward normals of the sides either side
    const m = { x: -(p.z - a.z) / l1 - (b.z - p.z) / l2, z: (p.x - a.x) / l1 + (b.x - p.x) / l2 };
    const l = Math.max(0.4, m.x * m.x + m.z * m.z);
    return { x: p.x + (m.x * 2 * d) / l, z: p.z + (m.z * 2 * d) / l };
  });
  return { outer, inner };
}

/** The same, or null where the shape is too narrow for it and the sides would pass each other. */
export function drawnIn(pts: Pt[], d: number): { outer: Pt[]; inner: Pt[] } | null {
  const r = mitred(pts, d);
  const n = r.outer.length;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [r.outer[i], r.outer[(i + 1) % n], r.inner[i], r.inner[(i + 1) % n]];
    if ((b.x - a.x) * (e.x - c.x) + (b.z - a.z) * (e.z - c.z) <= 0) return null;
  }
  return isValidOutline(r.inner.map((p) => ({ xCm: p.x, zCm: p.z })), 0) ? r : null;
}

/** One side's part of a border row: its corners, and how far along the edge it starts. */
export interface EdgeStrip {
  pts: Pt[];
  a: Pt;
  /** The way the side runs. */
  dir: Pt;
  at: number;
}

/** A row `d` wide just inside the edge, one mitred strip to each side. */
export function edgeStrips(r: { outer: Pt[]; inner: Pt[] }): EdgeStrip[] {
  let at = 0;
  return r.outer.map((a, i) => {
    const k = (i + 1) % r.outer.length;
    const b = r.outer[k];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const strip = { pts: [a, b, r.inner[k], r.inner[i]], a, dir: { x: (b.x - a.x) / l, z: (b.z - a.z) / l }, at };
    at += l;
    return strip;
  });
}
