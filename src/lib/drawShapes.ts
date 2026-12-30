import { boxCorners, catchOn, MIN_ROOM_CM, OUTDOORS, wallRound, type Axis, type Box, type Corner, type Guide, type Stop } from "./drawRoom";
import { isGarden } from "./garden/boundaries";
import { distToSegment, isValidOutline, outerCorners, pointInPolygon, setWallLength, signedArea2, templateShape, type Pt } from "./geometry/shape";
import { roomToHouse } from "./house";
import type { Room } from "./types";

/**
 * Rooms on the house plan that aren't plain boxes: shapes to drag out, and
 * changing a drawn outline before it's added. Outlines are corners in house
 * coordinates (cm), clockwise from above; side i runs from corner i to the next.
 */

export type DrawShape = "box" | "L" | "T" | "U" | "bay" | "corners";

export const DRAW_SHAPES: { id: DrawShape; label: string }[] = [
  { id: "box", label: "Rectangle" },
  { id: "L", label: "L-shape" },
  { id: "T", label: "T-shape" },
  { id: "U", label: "U-shape" },
  { id: "bay", label: "With a bay" },
  { id: "corners", label: "Corner by corner" },
];

/** Shapes with short sides need more room than a plain box. */
export const MIN_SHAPE_CM = 100;
export const minSizeOf = (shape: DrawShape) => (shape === "box" || shape === "corners" ? MIN_ROOM_CM : MIN_SHAPE_CM);

/** Closest two sides of a room can be: nearer than this and the room is pinched shut. */
const PINCH_CM = 10;
const r1 = (n: number) => Math.round(n * 10) / 10;
const to5 = (n: number) => Math.round(n / 5) * 5;
const pt = (c: Corner): Pt => ({ x: c.xCm, z: c.zCm });

/** The space a drawn outline takes up. */
export function boundsOf(corners: Corner[]): Box {
  const xs = corners.map((c) => c.xCm);
  const zs = corners.map((c) => c.zCm);
  return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
}

/** The shape filling a dragged box. Its outside walls stay on the box; the ones inside land on whole 5 cm. */
export function shapeInBox(shape: DrawShape, b: Box): Corner[] {
  if (shape === "box" || shape === "corners") return boxCorners(b);
  const [L, W] = [b.x1 - b.x0, b.z1 - b.z0];
  const points = shape === "U" ? uShape(L, W) : templateShape(shape, L, W).points;
  const inside = (n: number, full: number) => (n <= 0 ? 0 : Math.abs(n - full) < 0.2 ? full : to5(n));
  return points.map((p) => ({ xCm: r1(b.x0 + inside(p.xCm, L)), zCm: r1(b.z0 + inside(p.zCm, W)) }));
}

const uShape = (L: number, W: number): Corner[] =>
  [[0, 0], [L * 0.35, 0], [L * 0.35, W * 0.5], [L * 0.65, W * 0.5], [L * 0.65, 0], [L, 0], [L, W], [0, W]].map(([xCm, zCm]) => ({ xCm, zCm }));

/** The same outline going clockwise from above; a plain box starts at its top left, as rooms do. */
export function inOrder(corners: Corner[]): Corner[] {
  const c = signedArea2(corners.map(pt)) < 0 ? [...corners].reverse() : corners;
  if (!isBox(c)) return c;
  const b = boundsOf(c);
  const first = c.findIndex((p) => p.xCm === b.x0 && p.zCm === b.z0);
  return [...c.slice(first), ...c.slice(0, first)];
}

export const isBox = (c: Corner[]) => c.length === 4 && new Set(c.map((p) => p.xCm)).size === 2 && new Set(c.map((p) => p.zCm)).size === 2;

/** Can this outline be a room: no sides crossing, and nowhere pinched shut. */
export function isRoomOutline(corners: Corner[]): boolean {
  if (!isValidOutline(corners, PINCH_CM)) return false;
  const n = corners.length;
  return corners.every((c, k) => corners.every((a, i) => i === k || (i + 1) % n === k || distToSegment(pt(c), pt(a), pt(corners[(i + 1) % n])) >= PINCH_CM));
}

const partWay = (c: Corner[], i: number) => distToSegment(pt(c[i]), pt(c[(i - 1 + c.length) % c.length]), pt(c[(i + 1) % c.length])) < 0.3;

/** Without corners that sit on top of each other or part way along a straight side, apart from any to `keep`. */
export function tidyCorners(corners: Corner[], keep?: Set<Corner>): Corner[] {
  let out = corners;
  for (let going = true; going && out.length > 3; ) {
    const n = out.length;
    const at = out.findIndex((c, i) => !keep?.has(c) && partWay(out, i));
    going = at >= 0;
    if (!going) break;
    // the side before takes in the one after; if it had no length of its own, it becomes that one
    const before = (at - 1 + n) % n;
    const { wall } = out[at];
    const empty = Math.hypot(out[at].xCm - out[before].xCm, out[at].zCm - out[before].zCm) < 0.3;
    out = out.map((c, i) => (i === before && wall && (empty || !c.wall) ? { ...c, wall } : c)).filter((_, i) => i !== at);
  }
  return out;
}

/** Which way a side faces, if it runs straight across or down the plan. */
function facing(a: Corner, b: Corner): { axis: Axis; at: number; span: [number, number]; out: 1 | -1 } | null {
  if (Math.abs(a.xCm - b.xCm) < 0.1) return { axis: "x", at: a.xCm, span: [Math.min(a.zCm, b.zCm), Math.max(a.zCm, b.zCm)], out: b.zCm > a.zCm ? 1 : -1 };
  if (Math.abs(a.zCm - b.zCm) < 0.1) return { axis: "z", at: a.zCm, span: [Math.min(a.xCm, b.xCm), Math.max(a.xCm, b.xCm)], out: b.xCm > a.xCm ? -1 : 1 };
  return null;
}

const sideOf = (c: Corner[], i: number) => facing(c[i], c[(i + 1) % c.length]);
const guideAt = (axis: Axis, at: number): Guide => (axis === "x" ? { x: at } : { z: at });
const nearest = (values: number[], to: number, tol: number) => values.filter((v) => Math.abs(v - to) <= tol).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];

export interface Edited {
  corners: Corner[];
  guides: Guide[];
}

/**
 * Pull a side straight in or out by how far the finger has gone. It catches on
 * the rooms around and lines up with the room's own corners. Where the next
 * side carries straight on from it, a step is made between the two.
 */
export function pullSide(corners: Corner[], i: number, by: { x: number; z: number }, stops: Stop[], tol: number): Edited {
  const n = corners.length;
  const [a, b] = [corners[i], corners[(i + 1) % n]];
  const len = Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm) || 1;
  const out = { x: (b.zCm - a.zCm) / len, z: -(b.xCm - a.xCm) / len };
  let far = by.x * out.x + by.z * out.z;
  const guides: Guide[] = [];
  const side = facing(a, b);
  if (tol <= 0) far = Math.round(far);
  else {
    const to = side && side.at + far * side.out;
    const others = side ? corners.filter((_, k) => k !== i && k !== (i + 1) % n).map((c) => (side.axis === "x" ? c.xCm : c.zCm)) : [];
    const caught = side && (catchOn(stops, side.axis, to!, tol, side.span, side.out) ?? nearest(others, to!, tol / 2) ?? null);
    if (caught !== null) {
      far = (caught - side!.at) * side!.out;
      guides.push(guideAt(side!.axis, caught));
    } else far = to5(far);
  }
  const moved = (c: Corner): Corner => ({ ...c, xCm: r1(c.xCm + out.x * far), zCm: r1(c.zCm + out.z * far) });
  const straightOn = (p: Corner, q: Corner) => Math.abs((q.xCm - p.xCm) * out.x + (q.zCm - p.zCm) * out.z) < 0.02 * Math.hypot(q.xCm - p.xCm, q.zCm - p.zCm);
  const next = corners.flatMap((c, k) => {
    if (k === i) return straightOn(corners[(i - 1 + n) % n], a) ? [{ ...c, wall: undefined }, moved(c)] : [moved(c)];
    if (k === (i + 1) % n) return straightOn(b, corners[(i + 2) % n]) ? [{ ...moved(c), wall: undefined }, c] : [moved(c)];
    return [c];
  });
  // corners already part way along other walls are there for a reason
  const keep = new Set(corners.filter((_, k) => k !== i && k !== (i + 1) % n && partWay(corners, k)));
  return { corners: far ? tidyCorners(next, keep) : corners, guides };
}

/** Move one corner: square with the corners either side when nearly so, caught on the rooms around, or in 5 cm steps. */
export function pullCorner(corners: Corner[], i: number, by: { x: number; z: number }, stops: Stop[], tol: number): Edited {
  const n = corners.length;
  const c = corners[i];
  const guides: Guide[] = [];
  const beside = [corners[(i - 1 + n) % n], corners[(i + 1) % n]];
  const along = (axis: Axis, was: number, move: number, other: number, square: number[]) => {
    if (tol <= 0) return Math.round(was + move);
    const caught = nearest(square, was + move, tol) ?? catchOn(stops, axis, was + move, tol, [other, other]);
    if (caught === null) return r1(was + to5(move));
    guides.push(guideAt(axis, caught));
    return caught;
  };
  const to = {
    xCm: along("x", c.xCm, by.x, c.zCm + by.z, beside.map((p) => p.xCm)),
    zCm: along("z", c.zCm, by.z, c.xCm + by.x, beside.map((p) => p.zCm)),
  };
  return { corners: corners.map((p, k) => (k === i ? { ...p, ...to } : p)), guides };
}

/** Move the whole room, catching on the rooms around. */
export function slideRoom(corners: Corner[], by: { x: number; z: number }, stops: Stop[], tol: number): Edited {
  const guides: Guide[] = [];
  const along = (axis: Axis, move: number, across: number) => {
    if (tol <= 0) return Math.round(move);
    let best: { move: number; at: number } | null = null;
    corners.forEach((_, i) => {
      const s = sideOf(corners, i);
      if (s?.axis !== axis) return;
      const at = catchOn(stops, axis, s.at + move, tol, [s.span[0] + across, s.span[1] + across], s.out);
      if (at !== null && (!best || Math.abs(at - s.at - move) < Math.abs(best.move - move))) best = { move: at - s.at, at };
    });
    // assigned inside the loop, which the compiler can't see
    const caught = best as { move: number; at: number } | null;
    if (!caught) return to5(move);
    guides.push(guideAt(axis, caught.at));
    return caught.move;
  };
  const x = along("x", by.x, by.z);
  const z = along("z", by.z, x);
  return { corners: corners.map((c) => ({ ...c, xCm: r1(c.xCm + x), zCm: r1(c.zCm + z) })), guides };
}

/** A new corner half way along a side, so either half can be pulled in or out. */
export function addCorner(corners: Corner[], i: number): Corner[] {
  const [a, b] = [corners[i], corners[(i + 1) % corners.length]];
  const half = to5(Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm) / 2) / (Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm) || 1);
  const mid = { xCm: r1(a.xCm + (b.xCm - a.xCm) * half), zCm: r1(a.zCm + (b.zCm - a.zCm) * half) };
  // both halves are still the same wall, until one is pulled away
  return [...corners.slice(0, i + 1), { ...mid, wall: a.wall }, ...corners.slice(i + 1)];
}

/**
 * Give a side an exact length. The sides after it move along, unless that would
 * pull the room off a neighbour's wall: then the ones before it move instead.
 */
export function setSide(corners: Corner[], i: number, lengthCm: number, stops: Stop[]): Corner[] {
  const n = corners.length;
  const ids = corners.map((_, k) => String(k));
  const backs = (k: number) => {
    const s = sideOf(corners, (k + n) % n);
    return !!s && stops.some((o) => o.kind === "back" && o.axis === s.axis && o.out === s.out && Math.abs(o.at - s.at) < 0.5 && Math.min(o.to, s.span[1]) > Math.max(o.from, s.span[0]));
  };
  const at = (points: Corner[]) => corners.map((c, k) => ({ ...c, xCm: points[k].xCm, zCm: points[k].zCm }));
  if (!backs(i + 1) || backs(i - 1)) return at(setWallLength({ points: corners, wallIds: ids }, String(i), lengthCm).points);
  // the same outline read the other way round, so its other end moves
  const back = { points: [...corners].reverse(), wallIds: ids.map((_, k) => String((2 * n - 2 - k) % n)) };
  return at(setWallLength(back, String(i), lengthCm).points.reverse());
}

/** The room the other way round, left to right, in the same place. */
export function mirrored(corners: Corner[]): Corner[] {
  const b = boundsOf(corners);
  return inOrder(corners.map((c) => ({ xCm: r1(b.x0 + b.x1 - c.xCm), zCm: c.zCm })));
}

/** A quarter turn clockwise about the room's top left corner, keeping every length. */
export function turned(corners: Corner[]): Corner[] {
  const b = boundsOf(corners);
  return inOrder(corners.map((c) => ({ xCm: r1(b.x0 + (b.z1 - c.zCm)), zCm: r1(b.z0 + (c.xCm - b.x0)) })));
}

/**
 * The drawn room with the rooms it runs over cut out of it, one wall away from
 * them: a box dragged over the corner of a room becomes an L round it. Null when
 * that isn't one room of a useful size, or when anything is at an angle.
 */
export function fitAround(corners: Corner[], rooms: Room[], level: number, thick: number): Corner[] | null {
  const b = boundsOf(corners);
  const blocks = rooms
    .filter((r) => (level === OUTDOORS ? r.house.level === 0 : !isGarden(r) && r.house.level === level))
    .map((r) => outerCorners(r, Math.max(thick, wallRound(r))).map((p) => roomToHouse(r, p.x, p.z)))
    .filter((ps) => ps.some((p) => p.x > b.x0) && ps.some((p) => p.x < b.x1) && ps.some((p) => p.z > b.z0) && ps.some((p) => p.z < b.z1));
  const here = corners.map(pt);
  const square = (ps: Pt[]) => ps.every((p, i) => Math.abs(p.x - ps[(i + 1) % ps.length].x) < 0.1 || Math.abs(p.z - ps[(i + 1) % ps.length].z) < 0.1);
  if (![here, ...blocks].every(square)) return null;

  // cut the plan into cells along every wall, and keep the ones that are free
  const cuts = (get: (p: Pt) => number, lo: number, hi: number) => [...new Set([here, ...blocks].flat().map((p) => r1(get(p))).filter((v) => v >= lo && v <= hi))].sort((p, q) => p - q);
  const xs = cuts((p) => p.x, b.x0, b.x1);
  const zs = cuts((p) => p.z, b.z0, b.z1);
  const [nx, nz] = [xs.length - 1, zs.length - 1];
  const free = Array.from({ length: nx }, (_, i) =>
    Array.from({ length: nz }, (_, j) => {
      const mid = { x: (xs[i] + xs[i + 1]) / 2, z: (zs[j] + zs[j + 1]) / 2 };
      return pointInPolygon(here, mid) && !blocks.some((ps) => pointInPolygon(ps, mid));
    }),
  );
  const isFree = (i: number, j: number) => !!free[i]?.[j];
  // strips too narrow to stand in aren't worth keeping
  const run = (i: number, j: number, di: number, dj: number) => {
    let [p, q] = [i, j];
    while (isFree(p - di, q - dj)) [p, q] = [p - di, q - dj];
    let size = 0;
    for (; isFree(p, q); p += di, q += dj) size += di ? xs[p + 1] - xs[p] : zs[q + 1] - zs[q];
    return size;
  };
  const wide = free.map((col, i) => col.map((f, j) => f && run(i, j, 1, 0) >= MIN_ROOM_CM && run(i, j, 0, 1) >= MIN_ROOM_CM));

  // the biggest piece that hangs together
  let best: { cells: Set<string>; area: number } | null = null;
  const seen = new Set<string>();
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      if (!wide[i][j] || seen.has(`${i},${j}`)) continue;
      const cells = new Set<string>([`${i},${j}`]);
      let area = 0;
      for (const cell of cells) {
        const [p, q] = cell.split(",").map(Number);
        area += (xs[p + 1] - xs[p]) * (zs[q + 1] - zs[q]);
        for (const [u, v] of [[p + 1, q], [p - 1, q], [p, q + 1], [p, q - 1]]) if (wide[u]?.[v]) cells.add(`${u},${v}`);
      }
      cells.forEach((c) => seen.add(c));
      if (!best || area > best.area) best = { cells, area };
    }
  if (!best) return null;

  // walk round its edge, clockwise
  const { cells } = best;
  const steps = new Map<string, [number, number]>();
  let edges = 0;
  const edge = (from: [number, number], to: [number, number]) => {
    edges++;
    steps.set(from.join(), to);
  };
  for (const cell of cells) {
    const [i, j] = cell.split(",").map(Number);
    if (!cells.has(`${i},${j - 1}`)) edge([i, j], [i + 1, j]);
    if (!cells.has(`${i + 1},${j}`)) edge([i + 1, j], [i + 1, j + 1]);
    if (!cells.has(`${i},${j + 1}`)) edge([i + 1, j + 1], [i, j + 1]);
    if (!cells.has(`${i - 1},${j}`)) edge([i, j + 1], [i, j]);
  }
  const start = [...steps.keys()][0];
  const round: Corner[] = [];
  let at = start;
  do {
    const [i, j] = at.split(",").map(Number);
    round.push({ xCm: xs[i], zCm: zs[j] });
    at = steps.get(at)!.join();
  } while (at !== start && round.length <= edges);
  // edges left over mean a hole in the middle, or two parts that only touch at a corner
  if (round.length !== edges) return null;
  const out = inOrder(tidyCorners(round));
  return isRoomOutline(out) ? out : null;
}
