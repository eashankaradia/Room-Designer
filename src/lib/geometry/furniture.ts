import type { ArchitecturalFeature, FurniturePlacement, Room, WallSide } from "../types";
import { CATEGORY_META } from "../furniture/catalog";
import { wallFrame, wallToPlan, wallLength } from "./room";
import { sofaLayout } from "../furniture/sofa";

/**
 * 2D (plan) geometry for furniture. Everything is in centimetres, in room plan
 * coordinates: X west -> east, Z north -> south. Rotation is clockwise seen from
 * above, so a piece's local +X (width) maps to (cos r, sin r) and its local +Z
 * (front) maps to (-sin r, cos r).
 */
export interface Vec2 {
  x: number;
  z: number;
}

export type Polygon = Vec2[];

export const deg = (d: number) => (d * Math.PI) / 180;

/** Corners of a placement's footprint, clockwise from back-left. */
export function footprint(p: Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "rotationDeg">): Polygon {
  const r = deg(p.rotationDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  const hw = p.widthCm / 2;
  const hd = p.depthCm / 2;
  const local: Vec2[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return local.map((v) => ({ x: p.xCm + v.x * c - v.z * s, z: p.zCm + v.x * s + v.z * c }));
}

/** Plan polygon for a rectangle given in a placement's local frame. */
export function localRectToPlan(p: Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">, r: { x0: number; x1: number; z0: number; z1: number }): Polygon {
  const a = deg(p.rotationDeg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const local: Vec2[] = [
    { x: r.x0, z: r.z0 },
    { x: r.x1, z: r.z0 },
    { x: r.x1, z: r.z1 },
    { x: r.x0, z: r.z1 },
  ];
  return local.map((v) => ({ x: p.xCm + v.x * c - v.z * s, z: p.zCm + v.x * s + v.z * c }));
}

type ShapeInput = Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "heightCm" | "rotationDeg" | "category" | "params">;

/**
 * The floor a piece really covers, as convex parts. Most pieces are one
 * rectangle; chaise and corner sofas are an L (so the space inside the L is free
 * floor), plus open recliner footrests when shown open.
 */
export function footprintParts(p: ShapeInput): Polygon[] {
  if ((p.category === "sofa" || p.category === "armchair") && p.params) {
    const lay = sofaLayout(p);
    if (lay.parts.length > 1 || lay.openParts.length) return [...lay.parts, ...lay.openParts].map((r) => localRectToPlan(p, r));
  }
  return [footprint(p)];
}

export function partsOverlap(a: Polygon[], b: Polygon[]): boolean {
  return a.some((pa) => b.some((pb) => polygonsOverlap(pa, pb)));
}

export function partsGap(a: Polygon[], b: Polygon[]) {
  let best = { distance: Infinity, from: a[0][0], to: b[0][0] };
  for (const pa of a) for (const pb of b) {
    const g = polygonGap(pa, pb);
    if (g.distance < best.distance) best = g;
  }
  return best;
}

export function bounds(poly: Polygon) {
  const xs = poly.map((p) => p.x);
  const zs = poly.map((p) => p.z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function rectPolygon(x0: number, z0: number, x1: number, z1: number): Polygon {
  return [
    { x: Math.min(x0, x1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), z: Math.max(z0, z1) },
    { x: Math.min(x0, x1), z: Math.max(z0, z1) },
  ];
}

function axes(poly: Polygon): Vec2[] {
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const ex = q.x - p.x;
    const ez = q.z - p.z;
    const len = Math.hypot(ex, ez) || 1;
    return { x: -ez / len, z: ex / len };
  });
}

/** Separating-axis test for convex polygons. Touching edges do not count as overlap. */
export function polygonsOverlap(a: Polygon, b: Polygon, epsilon = 0.05): boolean {
  for (const axis of [...axes(a), ...axes(b)]) {
    const pa = a.map((p) => p.x * axis.x + p.z * axis.z);
    const pb = b.map((p) => p.x * axis.x + p.z * axis.z);
    if (Math.max(...pa) <= Math.min(...pb) + epsilon || Math.max(...pb) <= Math.min(...pa) + epsilon) return false;
  }
  return true;
}

function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

/** Shortest gap between two convex polygons (0 when they overlap), with the closest points. */
export function polygonGap(a: Polygon, b: Polygon): { distance: number; from: Vec2; to: Vec2 } {
  if (polygonsOverlap(a, b)) return { distance: 0, from: a[0], to: a[0] };
  let best = { distance: Infinity, from: a[0], to: b[0] };
  const test = (pts: Polygon, poly: Polygon, flip: boolean) => {
    for (const p of pts) {
      for (let i = 0; i < poly.length; i++) {
        const q = closestOnSegment(p, poly[i], poly[(i + 1) % poly.length]);
        const d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d < best.distance) best = flip ? { distance: d, from: q, to: p } : { distance: d, from: p, to: q };
      }
    }
  };
  test(a, b, false);
  test(b, a, true);
  return best;
}

/* -------------------------------- Snapping -------------------------------- */

export interface SnapResult {
  xCm: number;
  zCm: number;
  /** Plan-space guide segments to draw for each snap that fired. */
  guides: Array<{ a: Vec2; b: Vec2 }>;
}

/**
 * Snap a placement's footprint (axis-aligned bounds) to the room's interior walls
 * and to the edges and centre lines of other pieces, when within `threshold` cm.
 */
export function snapPosition(
  p: FurniturePlacement,
  room: Pick<Room, "lengthCm" | "widthCm">,
  others: FurniturePlacement[],
  threshold = 8,
  wallThreshold = threshold,
): SnapResult {
  const b = bounds(footprint(p));
  const halfW = (b.maxX - b.minX) / 2;
  const halfD = (b.maxZ - b.minZ) / 2;
  let x = p.xCm;
  let z = p.zCm;
  const guides: SnapResult["guides"] = [];

  // candidate target lines per axis: [value the piece's edge/centre should reach, which part]
  // walls pull from further away (wallThreshold) than other pieces do
  type Cand = { target: number; offset: number; guide: (v: number) => { a: Vec2; b: Vec2 }; tol?: number };
  const xCands: Cand[] = [
    { target: 0, offset: halfW, tol: wallThreshold, guide: () => ({ a: { x: 0, z: 0 }, b: { x: 0, z: room.widthCm } }) },
    { target: room.lengthCm, offset: -halfW, tol: wallThreshold, guide: () => ({ a: { x: room.lengthCm, z: 0 }, b: { x: room.lengthCm, z: room.widthCm } }) },
    { target: room.lengthCm / 2, offset: 0, guide: () => ({ a: { x: room.lengthCm / 2, z: 0 }, b: { x: room.lengthCm / 2, z: room.widthCm } }) },
  ];
  const zCands: Cand[] = [
    { target: 0, offset: halfD, tol: wallThreshold, guide: () => ({ a: { x: 0, z: 0 }, b: { x: room.lengthCm, z: 0 } }) },
    { target: room.widthCm, offset: -halfD, tol: wallThreshold, guide: () => ({ a: { x: 0, z: room.widthCm }, b: { x: room.lengthCm, z: room.widthCm } }) },
    { target: room.widthCm / 2, offset: 0, guide: () => ({ a: { x: 0, z: room.widthCm / 2 }, b: { x: room.lengthCm, z: room.widthCm / 2 } }) },
  ];
  for (const o of others) {
    if (o.id === p.id) continue;
    const ob = bounds(footprint(o));
    const vx = (v: number) => ({ a: { x: v, z: Math.min(ob.minZ, b.minZ) }, b: { x: v, z: Math.max(ob.maxZ, b.maxZ) } });
    const vz = (v: number) => ({ a: { x: Math.min(ob.minX, b.minX), z: v }, b: { x: Math.max(ob.maxX, b.maxX), z: v } });
    // align edges, sit side by side, align centres
    xCands.push(
      { target: ob.minX, offset: halfW, guide: vx },
      { target: ob.maxX, offset: -halfW, guide: vx },
      { target: ob.minX, offset: -halfW, guide: vx },
      { target: ob.maxX, offset: halfW, guide: vx },
      { target: (ob.minX + ob.maxX) / 2, offset: 0, guide: vx },
    );
    zCands.push(
      { target: ob.minZ, offset: halfD, guide: vz },
      { target: ob.maxZ, offset: -halfD, guide: vz },
      { target: ob.minZ, offset: -halfD, guide: vz },
      { target: ob.maxZ, offset: halfD, guide: vz },
      { target: (ob.minZ + ob.maxZ) / 2, offset: 0, guide: vz },
    );
  }

  const pick = (value: number, cands: Cand[]) => {
    let best: { v: number; d: number; c: Cand } | null = null;
    for (const c of cands) {
      const v = c.target + c.offset;
      const d = Math.abs(v - value);
      // a wall wins over a piece at the same distance
      const score = c.tol !== undefined ? d - 0.01 : d;
      if (d <= (c.tol ?? threshold) && (!best || score < best.d)) best = { v, d: score, c };
    }
    return best;
  };
  const bx = pick(x, xCands);
  if (bx) {
    x = bx.v;
    guides.push(bx.c.guide(bx.c.target));
  }
  const bz = pick(z, zCands);
  if (bz) {
    z = bz.v;
    guides.push(bz.c.guide(bz.c.target));
  }
  return { xCm: round(x), zCm: round(z), guides };
}

export const round = (v: number, step = 0.5) => Math.round(v / step) * step;

/**
 * Put a piece flat against the nearest wall: back to the wall, facing into the room.
 * Returns the new position and rotation; the piece's size is untouched.
 */
export function againstNearestWall(p: FurniturePlacement, room: Pick<Room, "lengthCm" | "widthCm">, gapCm = 0) {
  const d: Record<WallSide, number> = {
    north: p.zCm,
    south: room.widthCm - p.zCm,
    west: p.xCm,
    east: room.lengthCm - p.xCm,
  };
  const wall = (Object.keys(d) as WallSide[]).reduce((a, b) => (d[a] <= d[b] ? a : b));
  const half = p.depthCm / 2 + gapCm;
  switch (wall) {
    case "north":
      return { wall, xCm: p.xCm, zCm: half, rotationDeg: 0 };
    case "south":
      return { wall, xCm: p.xCm, zCm: room.widthCm - half, rotationDeg: 180 };
    case "west":
      return { wall, xCm: half, zCm: p.zCm, rotationDeg: 270 };
    case "east":
      return { wall, xCm: room.lengthCm - half, zCm: p.zCm, rotationDeg: 90 };
  }
}

/**
 * Put a piece against a chosen wall: turned to face into the room, its back
 * flush with that wall, keeping its position along the wall. Works for
 * L-shaped sofas too (uses the real footprint). Size is never changed.
 */
export function againstWall(p: FurniturePlacement, room: Pick<Room, "lengthCm" | "widthCm">, wall: WallSide) {
  const rotationDeg = { north: 0, east: 90, south: 180, west: 270 }[wall];
  const turned = { ...p, rotationDeg };
  const b = bounds(footprintParts(turned).flat());
  let { xCm, zCm } = p;
  if (wall === "north") zCm += -b.minZ;
  if (wall === "south") zCm += room.widthCm - b.maxZ;
  if (wall === "west") xCm += -b.minX;
  if (wall === "east") xCm += room.lengthCm - b.maxX;
  // keep it inside the wall's length
  const b2 = bounds(footprintParts({ ...turned, xCm, zCm }).flat());
  if (wall === "north" || wall === "south") xCm += b2.minX < 0 ? -b2.minX : b2.maxX > room.lengthCm ? room.lengthCm - b2.maxX : 0;
  else zCm += b2.minZ < 0 ? -b2.minZ : b2.maxZ > room.widthCm ? room.widthCm - b2.maxZ : 0;
  return { xCm: round(xCm), zCm: round(zCm), rotationDeg };
}

/** Distances from the piece's bounds to each interior wall (cm). Negative = through the wall. */
export function wallClearances(p: FurniturePlacement, room: Pick<Room, "lengthCm" | "widthCm">) {
  const b = bounds(footprint(p));
  return {
    north: { distance: b.minZ, from: { x: (b.minX + b.maxX) / 2, z: b.minZ }, to: { x: (b.minX + b.maxX) / 2, z: 0 } },
    south: { distance: room.widthCm - b.maxZ, from: { x: (b.minX + b.maxX) / 2, z: b.maxZ }, to: { x: (b.minX + b.maxX) / 2, z: room.widthCm } },
    west: { distance: b.minX, from: { x: b.minX, z: (b.minZ + b.maxZ) / 2 }, to: { x: 0, z: (b.minZ + b.maxZ) / 2 } },
    east: { distance: room.lengthCm - b.maxX, from: { x: b.maxX, z: (b.minZ + b.maxZ) / 2 }, to: { x: room.lengthCm, z: (b.minZ + b.maxZ) / 2 } },
  };
}

/* ------------------------------ Spatial checks ----------------------------- */

export type SpatialSeverity = "error" | "warning" | "info";

export interface SpatialIssue {
  ids: string[];
  severity: SpatialSeverity;
  kind: "collision" | "outside" | "tooLarge" | "door" | "window" | "radiator" | "fixture" | "walkway";
  message: string;
}

/** Recommended clear width for walking between large pieces (cm). */
export const WALKWAY_CM = 60;

const vRange = (p: FurniturePlacement) => [p.elevationCm, p.elevationCm + p.heightCm] as const;
const vOverlap = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[1] - 0.1 && b[0] < a[1] - 0.1;

/** Plan zone in front of a feature, from the wall face `n0` to `n1` cm into the room. */
function featureZone(room: Room, f: ArchitecturalFeature, n0: number, n1: number, inset = 0): Polygon {
  const frame = wallFrame(room, f.wall);
  return [
    wallToPlan(frame, f.offsetCm + inset, n0),
    wallToPlan(frame, f.offsetCm + f.widthCm - inset, n0),
    wallToPlan(frame, f.offsetCm + f.widthCm - inset, n1),
    wallToPlan(frame, f.offsetCm + inset, n1),
  ];
}

/**
 * Advisory analysis of the furniture layout. Nothing here moves or blocks anything;
 * the results are shown as warnings the user can ignore.
 */
export function analyseLayout(room: Room): SpatialIssue[] {
  const issues: SpatialIssue[] = [];
  const items = room.furniture;
  const polys = new Map(items.map((p) => [p.id, footprintParts(p)]));

  for (const p of items) {
    // people are there to judge scale, not furniture to check
    if (p.category === "person") continue;
    const poly = polys.get(p.id)!;
    const b = bounds(poly.flat());
    const meta = CATEGORY_META[p.category];

    // larger than the room in either direction, whichever way it is turned
    const longest = Math.max(p.widthCm, p.depthCm);
    const shortest = Math.min(p.widthCm, p.depthCm);
    const roomLong = Math.max(room.lengthCm, room.widthCm);
    const roomShort = Math.min(room.lengthCm, room.widthCm);
    if (longest > roomLong || shortest > roomShort || p.elevationCm + p.heightCm > room.ceilingHeightCm + 0.1) {
      issues.push({ ids: [p.id], severity: "error", kind: "tooLarge", message: `${p.name} is too large for this room (${p.widthCm} × ${p.depthCm} × ${p.heightCm} cm).` });
    } else if (b.minX < -0.5 || b.minZ < -0.5 || b.maxX > room.lengthCm + 0.5 || b.maxZ > room.widthCm + 0.5) {
      issues.push({ ids: [p.id], severity: "error", kind: "outside", message: `${p.name} extends into a wall.` });
    }

    for (const f of room.features) {
      const sill = f.elevationCm;
      const top = vRange(p)[1];
      if (f.type === "door") {
        const leaf = f.leaves === 2 ? f.widthCm / 2 : f.widthCm;
        const zone = featureZone(room, f, 0, f.swing === "inward" ? leaf : WALKWAY_CM);
        if (!meta.underlay && p.category !== "curtains" && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "door", message: `${p.name} is in the way of ${f.label}${f.swing === "inward" ? " as it swings open" : ""}.` });
        }
      } else if (f.type === "window" || f.type === "bayWindow") {
        const zone = featureZone(room, f, 0, 35, 2);
        if (p.category !== "curtains" && !meta.underlay && top > sill + 1 && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "window", message: `${p.name} blocks part of ${f.label} (it is ${Math.round(top - sill)} cm above the sill).` });
        }
      } else if (f.type === "radiator") {
        const zone = f.cover ? featureZone(room, f, 0, f.cover.depthCm, -(f.cover.widthCm - f.widthCm) / 2) : featureZone(room, f, 0, f.depthCm + 4 + 10);
        if (!meta.underlay && p.category !== "curtains" && top > (f.cover ? f.cover.heightCm : f.elevationCm) && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "radiator", message: `${p.name} is up against ${f.label}, which blocks heat and can damage the piece.` });
        }
      } else if (f.type === "cupboard" || f.type === "chimneyBreast" || f.type === "structural") {
        const zone = featureZone(room, f, 0, f.depthCm);
        const range = [f.elevationCm, f.elevationCm + f.heightCm] as const;
        if (!meta.underlay && vOverlap(vRange(p), range) && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "error", kind: "fixture", message: `${p.name} overlaps ${f.label}.` });
        }
      }
    }
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const ma = CATEGORY_META[a.category];
      const mb = CATEGORY_META[b.category];
      // rugs sit under everything; only rug-on-rug counts
      if ((ma.underlay || mb.underlay) && !(ma.underlay && mb.underlay)) continue;
      // curtains hang against the wall; furniture in front of them is normal
      if (a.category === "curtains" || b.category === "curtains") continue;
      if (a.category === "person" || b.category === "person") continue;
      // LED strips are stuck onto other pieces or the wall
      if (a.params.lamp === "strip" || b.params.lamp === "strip") continue;
      const pa = polys.get(a.id)!;
      const pb = polys.get(b.id)!;
      if (partsOverlap(pa, pb)) {
        // a lamp standing on a table is fine: one rests on top of the other
        if (!vOverlap(vRange(a), vRange(b))) continue;
        issues.push({ ids: [a.id, b.id], severity: "error", kind: "collision", message: `${a.name} and ${b.name} overlap.` });
        continue;
      }
      if (ma.needsCirculation && mb.needsCirculation) {
        const gap = partsGap(pa, pb).distance;
        if (gap > 1 && gap < WALKWAY_CM) {
          issues.push({ ids: [a.id, b.id], severity: "info", kind: "walkway", message: `${Math.round(gap)} cm between ${a.name} and ${b.name}; about ${WALKWAY_CM} cm is comfortable for walking past.` });
        }
      }
    }
  }
  return issues;
}

/** Plan positions of the four interior corners, used by the snapping UI. */
export function interiorWalls(room: Pick<Room, "lengthCm" | "widthCm">) {
  return (["north", "east", "south", "west"] as WallSide[]).map((w) => ({ wall: w, length: wallLength(room, w) }));
}

/**
 * Height of the highest surface under a piece (the top of a unit, table or
 * cabinet whose footprint it overlaps), or 0 for the floor. Used by
 * "Stand on the piece below" so a TV or lamp can sit on a unit.
 */
/** Height of the surface things rest on: the seat of a chair or sofa, the top of a dressing table below its mirror. */
function surfaceHeight(o: FurniturePlacement): number {
  const seat = o.params.seatHeightCm;
  if (seat && (o.category === "sofa" || o.category === "armchair" || o.category === "diningChair" || o.category === "officeChair" || o.category === "barStool")) return Math.min(seat, o.heightCm);
  if (o.category === "dressingTable" && o.params.withMirror !== false) return Math.min(o.heightCm, 76);
  return o.heightCm;
}

export function surfaceBelow(p: FurniturePlacement, room: Pick<Room, "furniture">): { heightCm: number; name: string | null; category: FurniturePlacement["category"] | null } {
  const mine = footprintParts(p);
  let best = { heightCm: 0, name: null as string | null, category: null as FurniturePlacement["category"] | null };
  for (const o of room.furniture) {
    if (o.id === p.id || CATEGORY_META[o.category].underlay || o.category === "lighting" || o.category === "curtains" || o.category === "person") continue;
    const top = o.elevationCm + surfaceHeight(o);
    if (top > best.heightCm && partsOverlap(mine, footprintParts(o))) best = { heightCm: top, name: o.name, category: o.category };
  }
  return best;
}
