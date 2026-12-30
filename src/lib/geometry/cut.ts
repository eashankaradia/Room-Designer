import type { Pt } from "./shape";

/** Cutting flat shapes up in plan: what is left of a floor round an opening in it. */

const cross = (a: Pt, b: Pt, p: Pt) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
const area2 = (poly: Pt[]) => poly.reduce((n, p, i) => n + p.x * poly[(i + 1) % poly.length].z - poly[(i + 1) % poly.length].x * p.z, 0);
/** Slivers smaller than this (cm²) are dropped. */
const TINY = 0.01;
const real = (poly: Pt[]) => poly.length > 2 && Math.abs(area2(poly)) / 2 > TINY;

/** A convex shape split along a line: the part on each side of it. */
function split(poly: Pt[], a: Pt, b: Pt): { left: Pt[]; right: Pt[] } {
  const left: Pt[] = [];
  const right: Pt[] = [];
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const dp = cross(a, b, p) / len;
    const dq = cross(a, b, q) / len;
    if (dp >= -1e-6) left.push(p);
    if (dp <= 1e-6) right.push(p);
    if ((dp > 1e-6 && dq < -1e-6) || (dp < -1e-6 && dq > 1e-6)) {
      const t = dp / (dp - dq);
      const m = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t };
      left.push(m);
      right.push(m);
    }
  });
  return { left, right };
}

/** One convex shape against another: the part inside it, and the pieces left outside. */
export function cutConvex(poly: Pt[], cutter: Pt[]): { inside: Pt[] | null; outside: Pt[][] } {
  const c = area2(cutter) < 0 ? [...cutter].reverse() : cutter;
  let inside = poly;
  const outside: Pt[][] = [];
  for (let i = 0; i < c.length; i++) {
    const { left, right } = split(inside, c[i], c[(i + 1) % c.length]);
    if (real(right)) outside.push(right);
    if (!real(left)) return { inside: null, outside: [poly] };
    inside = left;
  }
  return { inside, outside };
}

/** What is left of some convex pieces with others cut out of them. */
export function subtract(pieces: Pt[][], cutters: Pt[][]): Pt[][] {
  return cutters.reduce((left, c) => left.flatMap((p) => cutConvex(p, c).outside), pieces);
}

/** The parts of `a` that are in `b` (both convex pieces). */
export function intersect(a: Pt[][], b: Pt[][]): Pt[][] {
  return a.flatMap((p) => b.map((c) => cutConvex(p, c).inside).filter((x): x is Pt[] => !!x));
}

export const areaOf = (pieces: Pt[][]) => pieces.reduce((n, p) => n + Math.abs(area2(p)) / 2, 0);

export interface FlatRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** The outline round rectangles that touch or overlap, square to each other: one loop, clockwise from above (inside on the right). */
export function rectsOutline(rects: FlatRect[]): Pt[] {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const rs = rects.map((r) => ({ x0: r2(r.x0), x1: r2(r.x1), z0: r2(r.z0), z1: r2(r.z1) }));
  const xs = [...new Set(rs.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const zs = [...new Set(rs.flatMap((r) => [r.z0, r.z1]))].sort((a, b) => a - b);
  const full = (i: number, k: number) => {
    if (i < 0 || k < 0 || i >= xs.length - 1 || k >= zs.length - 1) return false;
    const x = (xs[i] + xs[i + 1]) / 2;
    const z = (zs[k] + zs[k + 1]) / 2;
    return rs.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  };
  const next = new Map<string, [number, number]>();
  const edge = (i0: number, k0: number, i1: number, k1: number) => next.set(`${i0},${k0}`, [i1, k1]);
  for (let i = 0; i < xs.length - 1; i++)
    for (let k = 0; k < zs.length - 1; k++) {
      if (!full(i, k)) continue;
      if (!full(i, k - 1)) edge(i, k, i + 1, k);
      if (!full(i + 1, k)) edge(i + 1, k, i + 1, k + 1);
      if (!full(i, k + 1)) edge(i + 1, k + 1, i, k + 1);
      if (!full(i - 1, k)) edge(i, k + 1, i, k);
    }
  const first = next.keys().next().value;
  if (first === undefined) return [];
  const loop: Pt[] = [];
  let at = first.split(",").map(Number) as [number, number];
  do {
    loop.push({ x: xs[at[0]], z: zs[at[1]] });
    at = next.get(`${at[0]},${at[1]}`)!;
  } while (`${at[0]},${at[1]}` !== first && loop.length <= next.size);
  // corners only
  return loop.filter((p, i) => Math.abs(cross(loop[(i + loop.length - 1) % loop.length], p, loop[(i + 1) % loop.length])) > 1e-6);
}
