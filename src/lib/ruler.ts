import type { Room } from "./types";
import { footprintParts, sitsOnAPiece } from "./geometry/furniture";
import { wallFrame, wallToPlan } from "./geometry/room";
import { outerCorners, outline } from "./geometry/shape";
import { isGarden } from "./garden/boundaries";
import { roomToHouse } from "./house";
import type { PlanFrame } from "./planView";

/** A ruler laid on the house plan. Points are house coordinates in centimetres. */

export interface Point {
  x: number;
  z: number;
}

export interface Ruler {
  a: Point;
  b: Point;
}

export type RulerPart = "a" | "b" | "body";
export type Edge = [Point, Point];

export const rulerLength = (r: Ruler) => Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z);

/** Everything on the plan worth measuring to: wall faces, doors and windows, and the sides of furniture. */
export function rulerEdges(rooms: Room[]): Edge[] {
  return rooms.flatMap((room) => {
    const place = (p: Point) => roomToHouse(room, p.x, p.z);
    const loop = (points: Point[]): Edge[] => points.map((p, i) => [place(p), place(points[(i + 1) % points.length])]);
    const t = room.wallThicknessCm;
    return [
      ...loop(outline(room)),
      ...(isGarden(room) ? [] : loop(outerCorners(room, t))),
      ...room.features
        .filter((f) => f.type === "door" || f.type === "window" || f.type === "bayWindow")
        .map((f): Edge => {
          const fr = wallFrame(room, f.wall);
          return [place(wallToPlan(fr, f.offsetCm, 0)), place(wallToPlan(fr, f.offsetCm + f.widthCm, 0))];
        }),
      ...room.furniture.filter((f) => !sitsOnAPiece(f)).flatMap((f) => footprintParts(f).flatMap((poly) => loop(poly))),
    ];
  });
}

const far = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);

function nearest(p: Point, points: Point[], reach: number): Point | null {
  let best: Point | null = null;
  for (const q of points) if (far(p, q) <= (best ? far(p, best) : reach)) best = q;
  return best;
}

function closestOn([a, b]: Edge, p: Point): Point {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const k = len2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
  return { x: a.x + dx * k, z: a.z + dz * k };
}

/** Where an edge crosses the level or upright line through `other`. */
function crossing([a, b]: Edge, other: Point, along: "x" | "z"): Point | null {
  const across = along === "x" ? "z" : "x";
  const from = a[across] - other[across];
  const to = b[across] - other[across];
  if (from === to || from * to > 0) return null;
  const k = from / (from - to);
  return along === "x" ? { x: a.x + (b.x - a.x) * k, z: other.z } : { x: other.x, z: a.z + (b.z - a.z) * k };
}

/** The corner, or failing that the edge, within reach of a point. */
const touching = (p: Point, edges: Edge[], reach: number) => nearest(p, edges.flat(), reach) ?? nearest(p, edges.map((e) => closestOn(e, p)), reach);

/**
 * Where a ruler's end goes when let go near something: a corner first, then
 * straight across from the other end to a wall or piece, then any edge.
 * Away from everything it stops on whole centimetres.
 */
export function snapEnd(p: Point, other: Point | null, edges: Edge[], reach: number): Point {
  const corner = nearest(p, edges.flat(), reach);
  if (corner) return corner;
  if (other) {
    const along = Math.abs(p.z - other.z) <= Math.abs(p.x - other.x) ? "x" : "z";
    const across = along === "x" ? "z" : "x";
    if (Math.abs(p[across] - other[across]) <= reach) {
      const straight = { ...p, [across]: other[across] };
      const hit = nearest(straight, edges.flatMap((e) => crossing(e, other, along) ?? []), reach);
      return hit ?? { ...straight, [along]: Math.round(p[along]) };
    }
  }
  return touching(p, edges, reach) ?? { x: Math.round(p.x), z: Math.round(p.z) };
}

/** The ruler after dragging one end, or all of it, by this much. `reach` 0 turns snapping off. */
export function moveRuler(start: Ruler, part: RulerPart, by: Point, edges: Edge[], reach: number): Ruler {
  const moved = (p: Point) => ({ x: p.x + by.x, z: p.z + by.z });
  const near = reach > 0 ? edges : [];
  if (part !== "body") {
    const other = part === "a" ? start.b : start.a;
    return { ...start, [part]: snapEnd(moved(start[part]), reach > 0 ? other : null, near, reach) };
  }
  // the whole ruler keeps its length and angle: whichever end is nearest something takes it there
  const pulls = [start.a, start.b].flatMap((end) => {
    const p = moved(end);
    const s = touching(p, near, reach);
    return s ? [{ x: s.x - end.x, z: s.z - end.z, off: far(p, s) }] : [];
  });
  const to = pulls.sort((m, n) => m.off - n.off)[0] ?? { x: Math.round(by.x), z: Math.round(by.z) };
  return { a: { x: start.a.x + to.x, z: start.a.z + to.z }, b: { x: start.b.x + to.x, z: start.b.z + to.z } };
}

/** A new ruler across the middle of what's on screen, a round number of centimetres long. */
export function newRuler(centre: Point, widthCm: number): Ruler {
  const step = [500, 100, 50, 10].find((n) => n <= widthCm / 2) ?? 1;
  const half = Math.max(step, Math.round(widthCm / 2 / step) * step) / 2;
  const [x, z] = [Math.round(centre.x), Math.round(centre.z)];
  return { a: { x: x - half, z }, b: { x: x + half, z } };
}

/** The stretch of the ruler within a frame, or all of it when none is. */
export function partInside(r: Ruler, frame: PlanFrame): Ruler {
  const dx = r.b.x - r.a.x;
  const dz = r.b.z - r.a.z;
  let from = 0;
  let to = 1;
  for (const [start, by, lo, hi] of [
    [r.a.x, dx, frame.x, frame.x + frame.w],
    [r.a.z, dz, frame.z, frame.z + frame.h],
  ]) {
    if (by === 0) {
      if (start < lo || start > hi) return r;
      continue;
    }
    const [k0, k1] = [(lo - start) / by, (hi - start) / by].sort((m, n) => m - n);
    from = Math.max(from, k0);
    to = Math.min(to, k1);
  }
  if (from > to) return r;
  const at = (k: number) => ({ x: r.a.x + dx * k, z: r.a.z + dz * k });
  return { a: at(from), b: at(to) };
}

/** How far apart the ruler's marks and its numbers sit, so both stay readable at any zoom. */
export function rulerMarks(pxPerCm: number) {
  const mark = [1, 5, 10, 50, 100].find((n) => n * pxPerCm >= 5) ?? 500;
  const number = [10, 50, 100, 200, 500, 1000].find((n) => n % mark === 0 && n * pxPerCm >= 36) ?? 5000;
  return { mark, number };
}
