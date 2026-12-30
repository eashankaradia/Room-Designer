import { boundaryOf, isGarden } from "../garden/boundaries";
import { nanoid } from "nanoid";
import type { Room, RoomShape, WallId } from "../types";

/**
 * Room outlines. Every room is a closed outline of interior wall faces, drawn
 * clockwise as seen from above (x east, z south). A plain rectangle is the
 * outline (0,0) (L,0) (L,W) (0,W) with walls north, east, south, west.
 */

export interface Pt {
  x: number;
  z: number;
}

export type ShapeRoom = Pick<Room, "lengthCm" | "widthCm"> & Partial<Pick<Room, "shape" | "wallNames" | "kind" | "boundary" | "boundaries">>;

export const RECT_IDS = ["north", "east", "south", "west"] as const;

export function rectShape(lengthCm: number, widthCm: number): RoomShape {
  return {
    points: [
      { xCm: 0, zCm: 0 },
      { xCm: lengthCm, zCm: 0 },
      { xCm: lengthCm, zCm: widthCm },
      { xCm: 0, zCm: widthCm },
    ],
    wallIds: [...RECT_IDS],
  };
}

export function shapeOf(room: ShapeRoom): RoomShape {
  return room.shape && room.shape.points.length >= 3 ? room.shape : rectShape(room.lengthCm, room.widthCm);
}

export function outline(room: ShapeRoom): Pt[] {
  return shapeOf(room).points.map((p) => ({ x: p.xCm, z: p.zCm }));
}

/** Twice the signed area; positive when clockwise seen from above (x right, z down on screen). */
export function signedArea2(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.z - q.x * p.z;
  }
  return a;
}

export function areaCm2(room: ShapeRoom): number {
  return Math.abs(signedArea2(outline(room))) / 2;
}

export function perimeterCm(room: ShapeRoom): number {
  return wallsOf(room).reduce((n, w) => n + w.length, 0);
}

/** Floor, ceiling and wall area in m² (for bounced-light estimates). */
export function surfaceM2(room: ShapeRoom & { ceilingHeightCm: number }): number {
  return (2 * areaCm2(room) + perimeterCm(room) * room.ceilingHeightCm) / 10000;
}

export interface Wall {
  id: WallId;
  index: number;
  /** Interior corners at the wall's left and right ends, seen from inside the room. */
  a: Pt;
  b: Pt;
  length: number;
  /** Unit direction a -> b. */
  dir: Pt;
  /** Unit normal pointing into the room. */
  normal: Pt;
}

export function wallsOf(room: ShapeRoom): Wall[] {
  const shape = shapeOf(room);
  const pts = shape.points.map((p) => ({ x: p.xCm, z: p.zCm }));
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const dir = length > 0 ? { x: (b.x - a.x) / length, z: (b.z - a.z) / length } : { x: 1, z: 0 };
    return { id: shape.wallIds[i] ?? `w${i}`, index: i, a, b, length, dir, normal: { x: -dir.z, z: dir.x } };
  });
}

export function wallById(room: ShapeRoom, id: WallId): Wall | undefined {
  return wallsOf(room).find((w) => w.id === id);
}

export function wallIds(room: ShapeRoom): WallId[] {
  return shapeOf(room).wallIds;
}

/** Compass-style default name from the way the wall faces out of the room: "North wall", "North wall 2". */
export function defaultWallNames(room: ShapeRoom): Record<WallId, string> {
  const walls = wallsOf(room);
  const facing = (w: Wall) => {
    // outward = -normal; plan north is -z
    const ang = (Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI; // 0 = faces north
    const deg = ((ang % 360) + 360) % 360;
    const names = ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"];
    return names[Math.round(deg / 45) % 8];
  };
  const counts = new Map<string, number>();
  for (const w of walls) counts.set(facing(w), (counts.get(facing(w)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out: Record<WallId, string> = {};
  // a garden has sides, and where it meets the house, the house's wall
  if (isGarden(room)) {
    const house = walls.filter((w) => boundaryOf(room, w.id).style === "house");
    for (const w of walls) {
      const f = facing(w);
      const n = (seen.get(f) ?? 0) + 1;
      seen.set(f, n);
      out[w.id] = house.includes(w) ? (house.length > 1 ? `House wall ${house.indexOf(w) + 1}` : "House wall") : counts.get(f)! > 1 ? `${f} side ${n}` : `${f} side`;
    }
    return out;
  }
  for (const w of walls) {
    const f = facing(w);
    const n = (seen.get(f) ?? 0) + 1;
    seen.set(f, n);
    out[w.id] = counts.get(f)! > 1 ? `${f} wall ${n}` : `${f} wall`;
  }
  return out;
}

/** What to call a wall: your own name, otherwise the way it faces ("North wall"). */
export function wallName(room: ShapeRoom, id: WallId): string {
  const own = room.wallNames?.[id]?.trim();
  if (own) return own;
  return defaultWallNames(room)[id] ?? "Wall";
}

/** Point in the room's floor outline (edges count as inside). */
export function pointInRoom(room: ShapeRoom, p: Pt, eps = 0.01): boolean {
  if (!room.shape) return p.x >= -eps && p.z >= -eps && p.x <= room.lengthCm + eps && p.z <= room.widthCm + eps;
  return pointInPolygon(outline(room), p, eps);
}

export function pointInPolygon(pts: Pt[], p: Pt, eps = 0.01): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (distToSegment(p, a, b) <= eps) return true;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

/** Corners where the room turns inward (an L-shape's inside corner). */
export function isReflex(pts: Pt[], i: number): boolean {
  const p = pts[(i - 1 + pts.length) % pts.length];
  const q = pts[i];
  const r = pts[(i + 1) % pts.length];
  const cross = (q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x);
  return cross < -1e-9;
}

function lineIntersect(p: Pt, d: Pt, q: Pt, e: Pt): Pt | null {
  const den = d.x * e.z - d.z * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / den;
  return { x: p.x + d.x * t, z: p.z + d.z * t };
}

/** One thickness for every wall, or a wall-by-wall lookup. */
export type WallThickness = number | ((id: WallId) => number);
const thicknessOf = (t: WallThickness, id: WallId) => (typeof t === "number" ? t : t(id));

/**
 * The outside corner of the walls at each interior corner, for walls `t` thick:
 * where the outer faces of the two walls meet (mitred). `t` can differ by wall.
 */
export function outerCorners(room: ShapeRoom, t: WallThickness): Pt[] {
  const walls = wallsOf(room);
  return walls.map((w, i) => {
    const prev = walls[(i - 1 + walls.length) % walls.length];
    const tp = thicknessOf(t, prev.id);
    const tw = thicknessOf(t, w.id);
    const p = { x: prev.a.x - prev.normal.x * tp, z: prev.a.z - prev.normal.z * tp };
    const q = { x: w.a.x - w.normal.x * tw, z: w.a.z - w.normal.z * tw };
    return lineIntersect(p, prev.dir, q, w.dir) ?? q;
  });
}

/** A wall's footprint including its thickness, mitred at both ends (plan coordinates). */
export function wallFootprint(room: ShapeRoom, id: WallId, t: number): Pt[] {
  const walls = wallsOf(room);
  const i = walls.findIndex((w) => w.id === id);
  if (i < 0) return [];
  const outer = outerCorners(room, t);
  const w = walls[i];
  return [w.a, w.b, outer[(i + 1) % walls.length], outer[i]];
}

/* ------------------------------- Editing outlines ------------------------------ */

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Make an outline clockwise and move it so its bounding box starts at (0,0). Returns the shift applied. */
export function normaliseShape(shape: RoomShape): { shape: RoomShape; dx: number; dz: number; lengthCm: number; widthCm: number } {
  let points = shape.points.map((p) => ({ ...p }));
  let ids = [...shape.wallIds];
  if (signedArea2(points.map((p) => ({ x: p.xCm, z: p.zCm }))) < 0) {
    // reversing the corner order reverses each wall too; keep each id on the same wall
    points = points.reverse();
    const n = ids.length;
    ids = Array.from({ length: n }, (_, i) => ids[(n - 2 - i + n) % n]);
  }
  const minX = Math.min(...points.map((p) => p.xCm));
  const minZ = Math.min(...points.map((p) => p.zCm));
  points = points.map((p) => ({ xCm: r1(p.xCm - minX), zCm: r1(p.zCm - minZ) }));
  const lengthCm = r1(Math.max(...points.map((p) => p.xCm)));
  const widthCm = r1(Math.max(...points.map((p) => p.zCm)));
  return { shape: { points, wallIds: ids }, dx: -minX, dz: -minZ, lengthCm, widthCm };
}

/** Split a wall in two at a distance along it from its left end (adds a corner). The left part keeps the id. */
export function splitWall(shape: RoomShape, id: WallId, atCm: number): { shape: RoomShape; newId: WallId } {
  const i = shape.wallIds.indexOf(id);
  const a = shape.points[i];
  const b = shape.points[(i + 1) % shape.points.length];
  const len = Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm);
  const t = len > 0 ? Math.max(0, Math.min(1, atCm / len)) : 0.5;
  const p = { xCm: r1(a.xCm + (b.xCm - a.xCm) * t), zCm: r1(a.zCm + (b.zCm - a.zCm) * t) };
  const newId = `w${nanoid(6)}`;
  const points = [...shape.points.slice(0, i + 1), p, ...shape.points.slice(i + 1)];
  const wallIds = [...shape.wallIds.slice(0, i + 1), newId, ...shape.wallIds.slice(i + 1)];
  return { shape: { points, wallIds }, newId };
}

/** Remove a corner, joining its two walls into one (the earlier wall keeps its id). */
export function removeCorner(shape: RoomShape, index: number): RoomShape {
  if (shape.points.length <= 3) return shape;
  const n = shape.points.length;
  const points = shape.points.filter((_, i) => i !== index);
  // wall index-1 (ending at the corner) survives; wall `index` (starting at it) goes
  const wallIds = shape.wallIds.filter((_, i) => i !== index % n);
  return { points, wallIds };
}

/** Move one corner. */
export function moveCorner(shape: RoomShape, index: number, to: { xCm: number; zCm: number }): RoomShape {
  return { ...shape, points: shape.points.map((p, i) => (i === index ? { xCm: r1(to.xCm), zCm: r1(to.zCm) } : p)) };
}

/**
 * Set a wall's length exactly by moving its right-hand corner along the wall's
 * direction, and the walls after it with it (so their lengths and angles stay),
 * up to the corner before the wall. That one wall (the "closing" wall) changes.
 * When the outline is rectilinear this keeps every right angle.
 */
export function setWallLength(shape: RoomShape, id: WallId, lengthCm: number): RoomShape {
  const n = shape.points.length;
  const i = shape.wallIds.indexOf(id);
  if (i < 0) return shape;
  const a = shape.points[i];
  const b = shape.points[(i + 1) % n];
  const len = Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm);
  if (len <= 0) return shape;
  const dx = ((b.xCm - a.xCm) / len) * (lengthCm - len);
  const dz = ((b.zCm - a.zCm) / len) * (lengthCm - len);
  // shift the corners from b onwards, stopping before the wall's start so the outline still closes:
  // the corners b .. (opposite side) move; find the run whose walls stay parallel to this wall's normal
  const moved = new Set<number>();
  for (let k = 1; k < n; k++) {
    const j = (i + k) % n;
    moved.add(j);
    // walls at right angles to the change move with it unchanged; the first wall that
    // isn't (usually the opposite, parallel wall) takes up the change in length
    const p = shape.points[j];
    const q = shape.points[(j + 1) % n];
    const wl = Math.hypot(q.xCm - p.xCm, q.zCm - p.zCm);
    if (wl > 0) {
      const cos = Math.abs(((q.xCm - p.xCm) * dx + (q.zCm - p.zCm) * dz) / (wl * Math.hypot(dx, dz) || 1));
      if (cos > 0.001) break;
    }
  }
  return { ...shape, points: shape.points.map((p, j) => (moved.has(j) ? { xCm: r1(p.xCm + dx), zCm: r1(p.zCm + dz) } : p)) };
}

/** The angle inside a corner, degrees: 90 in a rectangle, over 180 where the outline turns inward. */
export function cornerAngle(points: Array<{ xCm: number; zCm: number }>, index: number): number {
  const n = points.length;
  const [p, q, r] = [points[(index - 1 + n) % n], points[index], points[(index + 1) % n]];
  const deg = ((Math.atan2(p.zCm - q.zCm, p.xCm - q.xCm) - Math.atan2(r.zCm - q.zCm, r.xCm - q.xCm)) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/**
 * Set the angle inside a corner by swinging the wall after it, which keeps its
 * length. Its far corner moves, and the wall beyond that one stretches to meet it.
 */
export function setCornerAngle<P extends { xCm: number; zCm: number }>(points: P[], index: number, deg: number): P[] {
  const n = points.length;
  const by = ((cornerAngle(points, index) - deg) * Math.PI) / 180;
  const o = points[index];
  const far = (index + 1) % n;
  return points.map((p, i) => {
    if (i !== far) return p;
    const [dx, dz] = [p.xCm - o.xCm, p.zCm - o.zCm];
    return { ...p, xCm: Math.round((o.xCm + dx * Math.cos(by) - dz * Math.sin(by)) * 100) / 100, zCm: Math.round((o.zCm + dx * Math.sin(by) + dz * Math.cos(by)) * 100) / 100 };
  });
}

/**
 * While drawing: give the wall from corner `index` to the next an exact length.
 * It keeps its direction, and the walls drawn after it move along unchanged.
 */
export function setDrawnLength(points: Array<{ xCm: number; zCm: number }>, index: number, lengthCm: number): Array<{ xCm: number; zCm: number }> {
  const a = points[index];
  const b = points[index + 1];
  const len = a && b ? Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm) : 0;
  if (len <= 0) return points;
  const dx = ((b.xCm - a.xCm) / len) * (lengthCm - len);
  const dz = ((b.zCm - a.zCm) / len) * (lengthCm - len);
  return points.map((p, i) => (i > index ? { xCm: r1(p.xCm + dx), zCm: r1(p.zCm + dz) } : p));
}

/** Starting outlines for drawn rooms. */
export function templateShape(kind: "rect" | "L" | "T" | "bay", L: number, W: number): RoomShape {
  const P = (xCm: number, zCm: number) => ({ xCm, zCm });
  const ids = (n: number) => Array.from({ length: n }, (_, i) => (n === 4 ? RECT_IDS[i] : `w${nanoid(6)}`));
  switch (kind) {
    case "rect":
      return rectShape(L, W);
    case "L": {
      const pts = [P(0, 0), P(L, 0), P(L, W * 0.5), P(L * 0.5, W * 0.5), P(L * 0.5, W), P(0, W)];
      return { points: pts.map((p) => ({ xCm: r1(p.xCm), zCm: r1(p.zCm) })), wallIds: ids(6) };
    }
    case "T": {
      const pts = [P(0, 0), P(L, 0), P(L, W * 0.45), P(L * 0.7, W * 0.45), P(L * 0.7, W), P(L * 0.3, W), P(L * 0.3, W * 0.45), P(0, W * 0.45)];
      return { points: pts.map((p) => ({ xCm: r1(p.xCm), zCm: r1(p.zCm) })), wallIds: ids(8) };
    }
    case "bay": {
      // a square bay pushed out of the north wall (a dining bay, a sun room)
      const bw = Math.min(300, L * 0.5);
      const bd = Math.min(150, W * 0.35);
      const x0 = (L - bw) / 2;
      const pts = [P(0, bd), P(x0, bd), P(x0, 0), P(x0 + bw, 0), P(x0 + bw, bd), P(L, bd), P(L, W), P(0, W)];
      return { points: pts.map((p) => ({ xCm: r1(p.xCm), zCm: r1(p.zCm) })), wallIds: ids(8) };
    }
  }
}

export function newWallId(): WallId {
  return `w${nanoid(6)}`;
}

/** Posts filling the outside of each convex corner, where two square-ended walls leave a gap. */
export function cornerPostQuads(room: ShapeRoom, t: WallThickness): Array<{ quad: Pt[]; walls: [WallId, WallId] }> {
  const walls = wallsOf(room);
  const pts = outline(room);
  const outer = outerCorners(room, t);
  return walls.flatMap((w, i) => {
    if (isReflex(pts, i)) return [];
    const prev = walls[(i - 1 + walls.length) % walls.length];
    const p = w.a;
    const tp = thicknessOf(t, prev.id);
    const tw = thicknessOf(t, w.id);
    const quad = [p, { x: p.x - prev.normal.x * tp, z: p.z - prev.normal.z * tp }, outer[i], { x: p.x - w.normal.x * tw, z: p.z - w.normal.z * tw }];
    return [{ quad, walls: [prev.id, w.id] as [WallId, WallId] }];
  });
}

/** Push a whole wall in or out along its inward normal (positive = into the room). Its two corners move; the walls either side stretch. */
export function moveWall(shape: RoomShape, id: WallId, deltaCm: number): RoomShape {
  const n = shape.points.length;
  const i = shape.wallIds.indexOf(id);
  if (i < 0) return shape;
  const a = shape.points[i];
  const b = shape.points[(i + 1) % n];
  const len = Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm) || 1;
  const nx = -(b.zCm - a.zCm) / len;
  const nz = (b.xCm - a.xCm) / len;
  // clockwise outline in screen axes: the inward normal is (-dir.z, dir.x)
  return {
    ...shape,
    points: shape.points.map((p, k) => (k === i || k === (i + 1) % n ? { xCm: r1(p.xCm + nx * deltaCm), zCm: r1(p.zCm + nz * deltaCm) } : p)),
  };
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) && ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6));
}

/**
 * Whether an outline can be a room: at least 3 corners, every wall at least
 * `minWall` long, no walls crossing and some floor area.
 */
export function isValidOutline(points: Array<{ xCm: number; zCm: number }>, minWall = 5): boolean {
  const n = points.length;
  if (n < 3) return false;
  const pts = points.map((p) => ({ x: p.xCm, z: p.zCm }));
  if (Math.abs(signedArea2(pts)) < 100) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (Math.hypot(b.x - a.x, b.z - a.z) < minWall) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // neighbours share a corner
      if (segmentsCross(a, b, pts[j], pts[(j + 1) % n])) return false;
    }
  }
  return true;
}

/**
 * An outline from corners drawn in any order round the room. A drawn
 * axis-aligned rectangle becomes a plain room with north/east/south/west walls.
 * Corners in a straight line are kept (they may be where a wall changes).
 */
export function shapeFromCorners(points: Array<{ xCm: number; zCm: number }>): RoomShape {
  const pts = points.map((p) => ({ xCm: r1(p.xCm), zCm: r1(p.zCm) }));
  const xs = [...new Set(pts.map((p) => p.xCm))];
  const zs = [...new Set(pts.map((p) => p.zCm))];
  if (pts.length === 4 && xs.length === 2 && zs.length === 2) {
    const L = Math.abs(xs[1] - xs[0]);
    const W = Math.abs(zs[1] - zs[0]);
    const s = rectShape(L, W);
    const minX = Math.min(...xs);
    const minZ = Math.min(...zs);
    return { ...s, points: s.points.map((p) => ({ xCm: p.xCm + minX, zCm: p.zCm + minZ })) };
  }
  return { points: pts, wallIds: pts.map(() => newWallId()) };
}
