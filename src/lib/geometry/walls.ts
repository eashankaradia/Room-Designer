import type { Rect } from "./room";

/**
 * Decompose a wall elevation (rectangle [x0,x1] x [0,height]) minus a set of
 * rectangular openings into a minimal-ish set of solid rectangles.
 *
 * The wall is sliced into vertical strips at every opening edge. In each strip the
 * openings that span it are merged into vertical gaps and the solid remainder is
 * emitted. Adjacent strips with identical solid intervals are then merged.
 *
 * This produces true holes (doors and windows are real openings you can see
 * through), works with any number of openings per wall, tolerates overlapping
 * openings, and needs no CSG library.
 */
export function decomposeWall(x0: number, x1: number, height: number, openings: Rect[], epsilon = 1e-6): Rect[] {
  const clipped = openings
    .map((o) => ({
      x0: Math.max(x0, Math.min(o.x0, o.x1)),
      x1: Math.min(x1, Math.max(o.x0, o.x1)),
      y0: Math.max(0, Math.min(o.y0, o.y1)),
      y1: Math.min(height, Math.max(o.y0, o.y1)),
    }))
    .filter((o) => o.x1 - o.x0 > epsilon && o.y1 - o.y0 > epsilon);

  const xs = Array.from(new Set([x0, x1, ...clipped.flatMap((o) => [o.x0, o.x1])]))
    .filter((x) => x >= x0 - epsilon && x <= x1 + epsilon)
    .sort((a, b) => a - b);

  type Strip = { xa: number; xb: number; solids: Array<[number, number]> };
  const strips: Strip[] = [];

  for (let i = 0; i < xs.length - 1; i++) {
    const xa = xs[i];
    const xb = xs[i + 1];
    if (xb - xa <= epsilon) continue;
    const mid = (xa + xb) / 2;
    const gaps = clipped
      .filter((o) => o.x0 < mid && o.x1 > mid)
      .map((o) => [o.y0, o.y1] as [number, number])
      .sort((a, b) => a[0] - b[0]);

    // merge overlapping gaps
    const merged: Array<[number, number]> = [];
    for (const g of gaps) {
      const last = merged[merged.length - 1];
      if (last && g[0] <= last[1] + epsilon) last[1] = Math.max(last[1], g[1]);
      else merged.push([g[0], g[1]]);
    }

    const solids: Array<[number, number]> = [];
    let cursor = 0;
    for (const [g0, g1] of merged) {
      if (g0 - cursor > epsilon) solids.push([cursor, g0]);
      cursor = Math.max(cursor, g1);
    }
    if (height - cursor > epsilon) solids.push([cursor, height]);
    strips.push({ xa, xb, solids });
  }

  // Merge horizontally adjacent strips that have identical solid intervals.
  const result: Rect[] = [];
  const open = new Map<string, Rect>();
  for (const strip of strips) {
    const keys = new Set<string>();
    for (const [y0, y1] of strip.solids) {
      const key = `${y0.toFixed(4)}:${y1.toFixed(4)}`;
      keys.add(key);
      const existing = open.get(key);
      if (existing && Math.abs(existing.x1 - strip.xa) <= epsilon) {
        existing.x1 = strip.xb;
      } else {
        if (existing) result.push(existing);
        open.set(key, { x0: strip.xa, x1: strip.xb, y0, y1 });
      }
    }
    for (const [key, rect] of open) {
      if (!keys.has(key)) {
        result.push(rect);
        open.delete(key);
      }
    }
  }
  result.push(...open.values());
  return result;
}

/**
 * Horizontal runs along the bottom of a wall that are not interrupted by an
 * opening starting at floor level (used for skirting boards).
 */
export function floorRuns(x0: number, x1: number, openings: Rect[], maxHeight: number): Array<[number, number]> {
  const blocking = openings
    .filter((o) => o.y0 < maxHeight)
    .map((o) => [Math.max(x0, o.x0), Math.min(x1, o.x1)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const runs: Array<[number, number]> = [];
  let cursor = x0;
  for (const [a, b] of blocking) {
    if (a > cursor) runs.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (x1 > cursor) runs.push([cursor, x1]);
  return runs;
}

/** Horizontal runs at height `y` not interrupted by an opening that spans that height (dado and picture rails). */
export function runsAtHeight(x0: number, x1: number, openings: Rect[], y: number, halfHeight = 2): Array<[number, number]> {
  const blocking = openings
    .filter((o) => o.y0 < y + halfHeight && o.y1 > y - halfHeight)
    .map((o) => [Math.max(x0, o.x0), Math.min(x1, o.x1)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const runs: Array<[number, number]> = [];
  let cursor = x0;
  for (const [a, b] of blocking) {
    if (a > cursor) runs.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (x1 > cursor) runs.push([cursor, x1]);
  return runs;
}

/** The part of a wall its finish covers: from the floor up to y1, between x0 and x1. */
export interface FinishArea {
  x0: number;
  x1: number;
  y1: number;
}

/** Cut wall rectangles where a finish stops, saying which pieces it covers. */
export function finishParts(rects: Rect[], area: FinishArea): Array<{ r: Rect; covered: boolean }> {
  return rects.flatMap((r) => {
    const a = Math.min(r.x1, Math.max(r.x0, area.x0));
    const b = Math.max(a, Math.min(r.x1, area.x1));
    const parts: Array<{ r: Rect; covered: boolean }> = [];
    // the paint either side stays in one piece from floor to ceiling, so no joint shows in it
    if (a > r.x0) parts.push({ r: { ...r, x1: a }, covered: false });
    if (b > a) {
      const { below, above } = splitRects([{ ...r, x0: a, x1: b }], area.y1);
      parts.push(...below.map((q) => ({ r: q, covered: true })), ...above.map((q) => ({ r: q, covered: false })));
    }
    if (r.x1 > b) parts.push({ r: { ...r, x0: b }, covered: false });
    return parts;
  });
}

/** Heights along an upright strip of wall not interrupted by an opening (the ends of part-width panelling). */
export function uprightRuns(x0: number, x1: number, top: number, openings: Rect[]): Array<[number, number]> {
  return runsAtHeight(0, top, openings.map((o) => ({ x0: o.y0, x1: o.y1, y0: o.x0, y1: o.x1 })), (x0 + x1) / 2, (x1 - x0) / 2);
}

/** Split wall rectangles at a height, returning the parts below and above it. */
export function splitRects(rects: Rect[], y: number): { below: Rect[]; above: Rect[] } {
  const below: Rect[] = [];
  const above: Rect[] = [];
  for (const r of rects) {
    if (r.y1 <= y) below.push(r);
    else if (r.y0 >= y) above.push(r);
    else {
      below.push({ ...r, y1: y });
      above.push({ ...r, y0: y });
    }
  }
  return { below, above };
}
