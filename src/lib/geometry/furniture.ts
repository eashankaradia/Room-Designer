import type { ArchitecturalFeature, FurniturePlacement, Room, WallId } from "../types";
import { sillUnder } from "../windowAlcove";
import { pointInPolygon, outline, wallsOf, type ShapeRoom, type Wall } from "./shape";
import { facingRotation, nearestWallTo, offWall } from "./wallPlace";
import { CATEGORY_META } from "../furniture/catalog";
import { isGarden, placeNoun } from "../garden/boundaries";
import { GROUND_LAMPS } from "../garden/lamps";
import { gardenTop, isOverhead, isPlanting } from "../garden/items";
import { areaPolygon, cutShape, outlineOf, toPlan } from "./areaShape";
import { wallFrame, wallToPlan } from "./room";
import { wardrobeLayout } from "../furniture/wardrobe";
import { isShelving, shelvingLayout } from "../furniture/shelving";
import { isSeating, seatTop as seatingTop } from "../furniture/seating";
import { pieceTraits } from "../furniture/household";
import { dressingTop } from "../furniture/dressingTable";
import { fitsOnShelf } from "./shelves";
import { foldsAtWalls, solidPart } from "./plantWalls";
import { sofaLayout } from "../furniture/sofa";
import { mediaWallBehind } from "../furniture/mediaWallTv";
import { TV_PANEL_CM, onScreen, tvPose } from "../furniture/tvArm";
import { standingOn } from "../furniture/placeOn";
import { isWallPiece } from "./drag";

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
 * floor), plus open recliner footrests when shown open. A TV pulled out on its
 * bracket is where its screen now is.
 */
export function footprintParts(p: ShapeInput): Polygon[] {
  if ((p.category === "sofa" || p.category === "armchair") && p.params) {
    const lay = sofaLayout(p);
    if (lay.parts.length > 1 || lay.openParts.length) return [...lay.parts, ...lay.openParts].map((r) => localRectToPlan(p, r));
  }
  if (p.category === "wardrobe" && p.params && (p.params.corner === "left" || p.params.corner === "right")) {
    const lay = wardrobeLayout(p);
    if (lay.parts.length > 1) return lay.parts.map((r) => localRectToPlan(p, r));
  }
  // a garden area drawn to its own shape
  if (p.category === "gardenArea" && p.params && outlineOf(p)) return cutShape(areaPolygon(p)).map((part) => part.map((q) => toPlan(p, q)));
  const pose = p.params && tvPose(p);
  if (pose) {
    // the bracket on the wall, and the screen where it has been pulled to
    const w = p.widthCm / 2;
    const screen = ([[-w, 0], [w, 0], [w, TV_PANEL_CM], [-w, TV_PANEL_CM]] as const).map(([x, z]) => onScreen(pose, x, z));
    const a = deg(p.rotationDeg);
    return [
      localRectToPlan(p, { x0: -12, x1: 12, z0: -p.depthCm / 2, z1: pose.backZ }),
      screen.map((v) => ({ x: p.xCm + v.x * Math.cos(a) - v.z * Math.sin(a), z: p.zCm + v.x * Math.sin(a) + v.z * Math.cos(a) })),
    ];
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
  room: ShapeRoom,
  others: FurniturePlacement[],
  threshold = 8,
  wallThreshold = threshold,
): SnapResult {
  const b = bounds(footprint(p));
  const halfW = (b.maxX - b.minX) / 2;
  const halfD = (b.maxZ - b.minZ) / 2;
  // a plant goes to a wall either way: its leaves just touching, or its pot against it with the leaves folded back
  const pot = foldsAtWalls(p) ? bounds(footprint(solidPart(p))) : null;
  const wallHalves = (axis: "x" | "z") => (axis === "x" ? [halfW, ...(pot ? [(pot.maxX - pot.minX) / 2] : [])] : [halfD, ...(pot ? [(pot.maxZ - pot.minZ) / 2] : [])]);
  let x = p.xCm;
  let z = p.zCm;
  const guides: SnapResult["guides"] = [];

  // candidate target lines per axis: [value the piece's edge/centre should reach, which part]
  // walls pull from further away (wallThreshold) than other pieces do
  type Cand = { target: number; offset: number; guide: (v: number) => { a: Vec2; b: Vec2 }; tol?: number };
  const xCands: Cand[] = [
    { target: room.lengthCm / 2, offset: 0, guide: () => ({ a: { x: room.lengthCm / 2, z: 0 }, b: { x: room.lengthCm / 2, z: room.widthCm } }) },
  ];
  const zCands: Cand[] = [
    { target: room.widthCm / 2, offset: 0, guide: () => ({ a: { x: 0, z: room.widthCm / 2 }, b: { x: room.lengthCm, z: room.widthCm / 2 } }) },
  ];
  // walls running straight across or down the plan, where the piece is level with them
  for (const w of wallsOf(room)) {
    const guide = () => ({ a: w.a, b: w.b });
    if (Math.abs(w.dir.z) < 1e-6) {
      const lo = Math.min(w.a.x, w.b.x);
      const hi = Math.max(w.a.x, w.b.x);
      if (b.maxX > lo + 1 && b.minX < hi - 1) for (const half of wallHalves("z")) zCands.push({ target: w.a.z, offset: w.normal.z > 0 ? half : -half, tol: wallThreshold, guide });
    } else if (Math.abs(w.dir.x) < 1e-6) {
      const lo = Math.min(w.a.z, w.b.z);
      const hi = Math.max(w.a.z, w.b.z);
      if (b.maxZ > lo + 1 && b.minZ < hi - 1) for (const half of wallHalves("x")) xCands.push({ target: w.a.x, offset: w.normal.x > 0 ? half : -half, tol: wallThreshold, guide });
    }
  }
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
export function againstNearestWall(p: FurniturePlacement, room: ShapeRoom, gapCm = 0) {
  const w = nearestWallTo(room, p.xCm, p.zCm);
  const along = (p.xCm - w.a.x) * w.dir.x + (p.zCm - w.a.z) * w.dir.z;
  const half = p.depthCm / 2 + gapCm;
  return { wall: w.id, xCm: w.a.x + w.dir.x * along + w.normal.x * half, zCm: w.a.z + w.dir.z * along + w.normal.z * half, rotationDeg: facingRotation(w) };
}

/**
 * Put a piece against a chosen wall: turned to face into the room, its back
 * flush with that wall, keeping its position along the wall. Works for
 * L-shaped sofas too (uses the real footprint). Size is never changed.
 */
export function againstWall(p: FurniturePlacement, room: ShapeRoom, wall: WallId) {
  const w = wallsOf(room).find((x) => x.id === wall);
  if (!w) return { xCm: p.xCm, zCm: p.zCm, rotationDeg: p.rotationDeg };
  const rotationDeg = facingRotation(w);
  const turned = { ...p, rotationDeg };
  const pts = footprintParts(turned).flat();
  // back flush: the nearest point of the footprint sits on the wall face
  const minOff = Math.min(...pts.map((q) => offWall(w, q)));
  let xCm = p.xCm - w.normal.x * minOff;
  let zCm = p.zCm - w.normal.z * minOff;
  // keep it within the wall's length
  const pts2 = footprintParts({ ...turned, xCm, zCm }).flat();
  const us = pts2.map((q) => (q.x - w.a.x) * w.dir.x + (q.z - w.a.z) * w.dir.z);
  const lo = Math.min(...us);
  const hi = Math.max(...us);
  const shift = hi - lo >= w.length ? w.length / 2 - (lo + hi) / 2 : lo < 0 ? -lo : hi > w.length ? w.length - hi : 0;
  xCm += w.dir.x * shift;
  zCm += w.dir.z * shift;
  return { xCm: round(xCm), zCm: round(zCm), rotationDeg };
}

/**
 * Distances from the piece to the walls in front of, behind and beside it
 * (cm), for walls level with it. Negative = through the wall.
 */
export function wallClearances(p: FurniturePlacement, room: ShapeRoom): Record<WallId, { distance: number; from: Vec2; to: Vec2; name?: string }> {
  const pts = footprint(p);
  const out: Record<WallId, { distance: number; from: Vec2; to: Vec2 }> = {};
  for (const w of wallsOf(room)) {
    const us = pts.map((q) => (q.x - w.a.x) * w.dir.x + (q.z - w.a.z) * w.dir.z);
    const lo = Math.max(0, Math.min(...us));
    const hi = Math.min(w.length, Math.max(...us));
    if (hi - lo < 1 && room.shape) continue; // not level with this wall
    let best = pts[0];
    let bestD = Infinity;
    for (const q of pts) {
      const d = offWall(w, q);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    // measure from the middle of the facing side, where the piece is level with the wall
    const u = Math.max(lo, Math.min(hi, (lo + hi) / 2));
    const to = { x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u };
    const from = { x: to.x + w.normal.x * bestD, z: to.z + w.normal.z * bestD };
    void best;
    out[w.id] = { distance: bestD, from, to };
  }
  return out;
}

/** The nearest few walls level with a piece, by clearance (for compact readouts). */
export function nearestClearances(p: FurniturePlacement, room: ShapeRoom, n = 4) {
  const c = wallClearances(p, room);
  return Object.entries(c)
    .filter(([, v]) => v.distance > -50)
    .sort((a, b) => a[1].distance - b[1].distance)
    .slice(0, n);
}

/* ------------------------------ Spatial checks ----------------------------- */

export type SpatialSeverity = "error" | "warning" | "info";

export interface SpatialIssue {
  ids: string[];
  severity: SpatialSeverity;
  kind: "collision" | "outside" | "tooLarge" | "door" | "window" | "radiator" | "fixture" | "walkway" | "stairs";
  message: string;
  /** The door, window or radiator it's about, if any. */
  featureId?: string;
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

/** A switch, a socket, a smoke alarm: flat on its wall or ceiling, and in nothing's way. */
const isFitting = (p: FurniturePlacement) => !!pieceTraits(p)?.fitting;

/**
 * Advisory analysis of the furniture layout. Nothing here moves or blocks anything;
 * the results are shown as warnings the user can ignore.
 */
export function analyseLayout(room: Room): SpatialIssue[] {
  const issues: SpatialIssue[] = [];
  const items = room.furniture;
  const polys = new Map(items.map((p) => [p.id, footprintParts(p)]));
  const garden = isGarden(room);

  for (const p of items) {
    // people are there to judge scale, not furniture to check
    if (p.category === "person") continue;
    // branches and parasols may reach over a fence and hang above a path
    if (isOverhead(p)) continue;
    const poly = polys.get(p.id)!;
    // leaves fold back from walls: only the pot has to fit
    const solid = foldsAtWalls(p) ? footprintParts(solidPart(p)) : poly;
    // on a windowsill, in the wall is where it should be
    const onSill = sillUnder(room, p);
    const meta = CATEGORY_META[p.category];

    // larger than the room in either direction, whichever way it is turned
    const longest = Math.max(p.widthCm, p.depthCm);
    const shortest = Math.min(p.widthCm, p.depthCm);
    const roomLong = Math.max(room.lengthCm, room.widthCm);
    const roomShort = Math.min(room.lengthCm, room.widthCm);
    if (longest > roomLong || shortest > roomShort || (!garden && p.category !== "staircase" && p.elevationCm + p.heightCm > room.ceilingHeightCm + 0.1)) {
      issues.push({ ids: [p.id], severity: "error", kind: "tooLarge", message: `${p.name} is too large for this ${placeNoun(room)} (${p.widthCm} × ${p.depthCm} × ${p.heightCm} cm).` });
    } else if (!onSill && outsideRoom(solid, room)) {
      issues.push({ ids: [p.id], severity: "error", kind: "outside", message: garden ? `${p.name} goes over the edge of the ${placeNoun(room)}.` : `${p.name} extends into a wall.` });
    }

    // switches, sockets and alarms are made to go beside doors and behind furniture
    if (isFitting(p)) continue;

    for (const f of room.features) {
      if (f.id === onSill?.id) continue;
      // a shelf over a door, a radiator or a window is out of its way
      if (p.elevationCm > 0 && p.elevationCm >= f.elevationCm + f.heightCm) continue;
      const sill = f.elevationCm;
      const top = vRange(p)[1];
      if (f.type === "door") {
        // a garage door lifts over what's parked behind it
        if (f.garage) continue;
        const leaf = f.leaves === 2 ? f.widthCm / 2 : f.widthCm;
        const zone = featureZone(room, f, 0, f.swing === "inward" ? leaf : WALKWAY_CM);
        if (!meta.underlay && p.category !== "curtains" && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "door", featureId: f.id, message: `${p.name} is in the way of ${f.label}${f.swing === "inward" ? " as it swings open" : ""}.` });
        }
      } else if (f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors")) {
        const inward = f.style === "frenchDoors" && f.swing === "inward";
        const leaf = f.style === "frenchDoors" ? f.widthCm / (f.leaves === 1 ? 1 : 2) : 0;
        const zone = featureZone(room, f, 0, inward ? leaf : WALKWAY_CM);
        if (!meta.underlay && p.category !== "curtains" && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "door", featureId: f.id, message: `${p.name} is in the way of ${f.label}${inward ? " as they swing open" : ""}.` });
        }
      } else if ((f.type === "window" && f.style !== "glassWall") || f.type === "bayWindow") {
        const zone = featureZone(room, f, 0, 35, 2);
        if (p.category !== "curtains" && !meta.underlay && top > sill + 1 && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "window", featureId: f.id, message: `${p.name} blocks part of ${f.label} (it is ${Math.round(top - sill)} cm above the sill).` });
        }
      } else if (f.type === "radiator") {
        const zone = f.cover ? featureZone(room, f, 0, f.cover.depthCm, -(f.cover.widthCm - f.widthCm) / 2) : featureZone(room, f, 0, f.depthCm + 4 + 10);
        if (!meta.underlay && p.category !== "curtains" && top > (f.cover ? f.cover.heightCm : f.elevationCm) && partsOverlap(poly, [zone])) {
          issues.push({ ids: [p.id], severity: "warning", kind: "radiator", featureId: f.id, message: `${p.name} is up against ${f.label}, which blocks heat and can damage the piece.` });
        }
      } else if (f.type === "cupboard" || f.type === "chimneyBreast" || f.type === "structural") {
        const zone = featureZone(room, f, 0, f.depthCm);
        const range = [f.elevationCm, f.elevationCm + f.heightCm] as const;
        if (!meta.underlay && vOverlap(vRange(p), range) && partsOverlap(solid, [zone])) {
          issues.push({ ids: [p.id], severity: "error", kind: "fixture", featureId: f.id, message: `${p.name} overlaps ${f.label}.` });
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
      // paths cross lawns, and you sit under a parasol or a tree
      if (a.category === "gardenArea" || b.category === "gardenArea" || isOverhead(a) || isOverhead(b)) continue;
      if (isPlanting(a) && isPlanting(b)) continue;
      // lights are put in among the plants
      if ((isPlanting(a) && GROUND_LAMPS.has(b.params.lamp ?? "")) || (isPlanting(b) && GROUND_LAMPS.has(a.params.lamp ?? ""))) continue;
      if (isFitting(a) || isFitting(b)) continue;
      // LED strips are stuck onto other pieces or the wall
      if (a.params.lamp === "strip" || b.params.lamp === "strip") continue;
      const pa = polys.get(a.id)!;
      const pb = polys.get(b.id)!;
      if (partsOverlap(pa, pb)) {
        // a lamp standing on a table is fine: one rests on top of the other
        if (!vOverlap(vRange(a), vRange(b))) continue;
        // accessories (cushions, ornaments, a laptop, a kettle) sit on or against furniture
        if (isAccessory(a) || isAccessory(b)) continue;
        // a TV in the recess of a media wall is where it should be
        if ([[a, b], [b, a]].some(([t, w]) => w.category === "mediaWall" && mediaWallBehind(t, items)?.wall.id === w.id)) continue;
        // and so is one standing on a chair, a sofa or a bed, in front of its back
        if ([[a, b], [b, a]].some(([t, o]) => t.category === "tv" && standingOn(t, { furniture: [o] }))) continue;
        if (fitsOnShelf(a, b) || fitsOnShelf(b, a)) continue;
        issues.push({ ids: [a.id, b.id], severity: "error", kind: "collision", message: `${a.name} and ${b.name} overlap.` });
        continue;
      }
      if ((ma.needsCirculation || pieceTraits(a)?.big) && (mb.needsCirculation || pieceTraits(b)?.big) && a.params.mount !== "wall" && b.params.mount !== "wall") {
        const gap = partsGap(pa, pb).distance;
        if (gap > 1 && gap < WALKWAY_CM) {
          issues.push({ ids: [a.id, b.id], severity: "info", kind: "walkway", message: `${Math.round(gap)} cm between ${a.name} and ${b.name}; about ${WALKWAY_CM} cm is comfortable for walking past.` });
        }
      }
    }
  }
  issues.push(...stairIssues(room));
  return issues;
}

/** Stairs that don't come up where they should, and things standing where they do. */
function stairIssues(room: Room): SpatialIssue[] {
  const out: SpatialIssue[] = [];
  for (const w of room.wells?.down ?? []) {
    const { id, name } = w.stair;
    const say = (message: string) => out.push({ ids: [id], severity: "warning", kind: "stairs", message });
    if (!w.arrivesIn) say(w.uncovered ? `${name} comes up where there is no room upstairs.` : `There is no floor to step onto at the top of ${name}.`);
    if (w.crossedBy) say(`A wall of ${w.crossedBy} upstairs crosses the opening over ${name}.`);
  }
  for (const w of room.wells?.up ?? [])
    for (const p of room.furniture) {
      if (p.category === "person" || p.category === "curtains" || isWallPiece(p) || p.elevationCm > 100) continue;
      if (partsOverlap(footprintParts(solidPart(p)), w.parts)) out.push({ ids: [p.id], severity: "error", kind: "stairs", message: `${p.name} is over the opening for the stairs.` });
    }
  return out;
}

/** Small things that sit on, lean on or tuck into furniture, so they may overlap it. */
export function isAccessory(p: Pick<FurniturePlacement, "category" | "params" | "heightCm">): boolean {
  if (p.category === "cushion" || p.category === "decoration" || p.category === "laptop" || p.category === "monitor") return true;
  if (p.category === "plant") return p.heightCm < 70;
  if (p.category === "lighting") return p.params.lamp === "table" || p.params.lamp === "lantern";
  if (p.category === "appliance") return ["microwave", "coffeeMachine", "kettle", "toaster", "hob", "sink"].includes(p.params.appliance ?? "");
  return false;
}

/** An accessory standing on another piece (a lamp on a side table, a cushion on a sofa): left off the plans, which show the floor layout. A hob or a sink is part of the worktop, so it stays on. */
export function sitsOnAPiece(p: Pick<FurniturePlacement, "category" | "params" | "heightCm" | "elevationCm">): boolean {
  if (p.params.appliance === "hob" || p.params.appliance === "sink") return false;
  return isAccessory(p) && p.elevationCm > 1;
}

/** The room's walls and their lengths, used by the snapping UI. */
export function interiorWalls(room: ShapeRoom) {
  return wallsOf(room).map((w: Wall) => ({ wall: w.id, length: w.length }));
}

/**
 * Height of the highest surface under a piece (the top of a unit, table or
 * cabinet whose footprint it overlaps), or 0 for the floor. Used by
 * "Stand on the piece below" so a TV or lamp can sit on a unit.
 */
/** Height of the surface things rest on: the seat of a chair or sofa, the top of a dressing table below its mirror. */
export function surfaceHeight(o: FurniturePlacement): number {
  if (isSeating(o)) return seatingTop(o);
  const seat = o.params.seatHeightCm;
  if (seat && (o.category === "sofa" || o.category === "armchair" || o.category === "diningChair" || o.category === "officeChair" || o.category === "barStool")) return Math.min(seat, o.heightCm);
  const share = pieceTraits(o)?.topShare;
  if (share) return Math.round(o.heightCm * share * 10) / 10;
  const seatTop = pieceTraits(o)?.seatCm;
  if (seatTop) return Math.min(seatTop, o.heightCm * 0.7);
  if (o.category === "dressingTable") return dressingTop(o);
  if (o.category === "garden") return gardenTop(o) ?? o.heightCm;
  if (isShelving(o)) return Math.max(...shelvingLayout(o).spaces.map((s) => s.y));
  return o.heightCm;
}

/** Garden things mostly have nothing to stand things on (a tree, a shed); tables do. */
export const holdsThings = (o: Pick<FurniturePlacement, "category" | "params" | "heightCm">): boolean =>
  o.category !== "gardenWall" && o.category !== "car" && !pieceTraits(o)?.noTop && !(o.category === "cabinet" && o.params.cabinet === "arched") && !(o.category === "garden" && gardenTop(o) === null);

export function surfaceBelow(p: FurniturePlacement, room: Pick<Room, "furniture">): { heightCm: number; name: string | null; category: FurniturePlacement["category"] | null } {
  const mine = footprintParts(p);
  let best = { heightCm: 0, name: null as string | null, category: null as FurniturePlacement["category"] | null };
  for (const o of room.furniture) {
    if (o.id === p.id || CATEGORY_META[o.category].underlay || o.category === "lighting" || o.category === "curtains" || o.category === "person" || !holdsThings(o)) continue;
    const top = o.elevationCm + surfaceHeight(o);
    if (top > best.heightCm && partsOverlap(mine, footprintParts(o))) best = { heightCm: top, name: o.name, category: o.category };
  }
  return best;
}

/** A footprint reaching outside the room's outline (through a wall). */
function outsideRoom(parts: Polygon[], room: Room): boolean {
  if (!room.shape) {
    const b = bounds(parts.flat());
    return b.minX < -0.5 || b.minZ < -0.5 || b.maxX > room.lengthCm + 0.5 || b.maxZ > room.widthCm + 0.5;
  }
  const pts = outline(room);
  return parts.some(
    (poly) =>
      poly.some((q) => !pointInPolygon(pts, q, 0.5)) ||
      // a corner of the room poking into the piece (an L-shaped room's inside corner)
      pts.some((c) => pointInPolygon(poly, c, -0.5) && !poly.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 0.5)),
  );
}

/** Where a piece must stand for its footprint to be inside the room's outer walls; one bigger than the room stays centred on it. */
export function insideRoom(p: FurniturePlacement, room: Pick<Room, "lengthCm" | "widthCm">): Pick<FurniturePlacement, "xCm" | "zCm"> {
  const b = bounds(footprint(p));
  const fit = (at: number, lo: number, hi: number, size: number) => (hi - lo > size ? at + size / 2 - (lo + hi) / 2 : at + Math.max(0, -lo) - Math.max(0, hi - size));
  return { xCm: fit(p.xCm, b.minX, b.maxX, room.lengthCm), zCm: fit(p.zCm, b.minZ, b.maxZ, room.widthCm) };
}
