import { CATEGORY_META, typeName } from "./catalog";
import { restingTop } from "./placeOn";
import { FEATURE_META } from "../defaults";
import { footprintParts } from "../geometry/furniture";
import { featureDepth, openingRect, type Rect } from "../geometry/room";
import { wallsOf, type Pt, type Wall } from "../geometry/shape";
import { decomposeWall } from "../geometry/walls";
import { facingRotation } from "../geometry/wallPlace";
import type { FurniturePlacement, Room, WallId } from "../types";

/**
 * Projectors: where the picture lands, how big it is, and what is in its way.
 * It is thrown straight out of the front of the projector onto the first wall
 * there, and (as portable ones do by themselves) kept a straight 16:9 picture.
 */
type Piece = Pick<FurniturePlacement, "category" | "params"> & Partial<Pick<FurniturePlacement, "modelKind">>;
type Spot = Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg" | "widthCm" | "depthCm">;
type ThrowRoom = Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm"> & Partial<Pick<Room, "shape" | "kind">>;

/** Distance to the wall for each cm of picture width: usual for a small portable one. */
const THROW_RATIO = 1.2;
export const MIN_INCHES = 20;
/** The biggest that comes up by itself; bigger can be asked for. */
const USUAL_MOST = 100;
/** Kept clear of the skirting board and the ceiling, and of the corners. */
const FLOOR_GAP = 14;
const EDGE_GAP = 3;
/** The middle of the picture, unless it is moved: comfortable from a sofa. */
const MID_CM = 135;

const DIAGONAL = Math.hypot(16, 9);
export const pictureSize = (inches: number) => ({ w: (inches * 2.54 * 16) / DIAGONAL, h: (inches * 2.54 * 9) / DIAGONAL });
const inchesFor = (widthCm: number) => (widthCm * DIAGONAL) / 16 / 2.54;

export const isProjector = (p: Piece) => p.category === "decoration" && p.modelKind !== "manufacturer" && (p.params.decor === "projector" || p.params.decor === "portableProjector");

/** Middle of the lens, in the projector's own frame (cm, y up, front +z). */
export function lensOf(p: Pick<FurniturePlacement, "params" | "widthCm" | "depthCm" | "heightCm">): [number, number, number] {
  if (p.params.decor === "portableProjector") return [0, p.heightCm - barrelRadius(p), p.depthCm / 2];
  return [p.widthCm * 0.22, p.heightCm / 2 + 0.4, p.depthCm / 2];
}
/** The round body of the portable one. */
export const barrelRadius = (p: Pick<FurniturePlacement, "widthCm" | "heightCm">) => Math.min(p.widthCm * 0.4, p.heightCm * 0.38);

export interface Projection {
  wall: Wall;
  /** The picture on the wall, in wall-local cm (x from its left corner, y up). */
  rect: Rect;
  /** Its diagonal, and the biggest this wall has room for. */
  inches: number;
  maxInches: number;
  /** The biggest a real portable projector makes from here. */
  reachInches: number;
  distanceCm: number;
  /** How high its middle is, and how far that can go. */
  midCm: number;
  midRange: [number, number];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The first wall straight ahead, where on it (from its left corner) and how far off. */
function ahead(room: ThrowRoom, p: Spot): { wall: Wall; u: number; distance: number } | null {
  const r = (p.rotationDeg * Math.PI) / 180;
  const d = { x: -Math.sin(r), z: Math.cos(r) };
  let best: { wall: Wall; u: number; distance: number } | null = null;
  for (const wall of wallsOf(room)) {
    const toward = -(d.x * wall.normal.x + d.z * wall.normal.z);
    if (toward < 1e-6) continue;
    const off = (p.xCm - wall.a.x) * wall.normal.x + (p.zCm - wall.a.z) * wall.normal.z;
    const distance = off / toward;
    if (distance <= 0 || (best && distance >= best.distance)) continue;
    const u = (p.xCm + d.x * distance - wall.a.x) * wall.dir.x + (p.zCm + d.z * distance - wall.a.z) * wall.dir.z;
    if (u >= -0.01 && u <= wall.length + 0.01) best = { wall, u, distance };
  }
  return best;
}

/** Where the picture is. Null in a garden, or for one standing outside the room. */
export function projectionOf(room: ThrowRoom, p: FurniturePlacement): Projection | null {
  if (room.kind === "garden" || !isProjector(p)) return null;
  const hit = ahead(room, p);
  if (!hit) return null;
  const { wall } = hit;
  const distanceCm = Math.max(1, hit.distance - p.depthCm / 2);
  const roomW = wall.length - 2 * EDGE_GAP;
  const roomH = room.ceilingHeightCm - FLOOR_GAP - EDGE_GAP;
  const maxInches = Math.floor(inchesFor(Math.min(roomW, (roomH * 16) / 9)));
  if (maxInches < 5) return null;
  const least = Math.min(MIN_INCHES, maxInches);
  const reachInches = Math.max(1, Math.round(inchesFor(distanceCm / THROW_RATIO)));
  const inches = clamp(p.params.pictureInches ?? Math.min(reachInches, USUAL_MOST), least, maxInches);
  const { w, h } = pictureSize(inches);
  const u = clamp(hit.u, EDGE_GAP + w / 2, wall.length - EDGE_GAP - w / 2);
  const midRange: [number, number] = [FLOOR_GAP + h / 2, room.ceilingHeightCm - EDGE_GAP - h / 2];
  const midCm = clamp(p.params.pictureMidCm ?? MID_CM, ...midRange);
  return { wall, rect: { x0: u - w / 2, x1: u + w / 2, y0: midCm - h / 2, y1: midCm + h / 2 }, inches, maxInches, reachInches, distanceCm, midCm, midRange };
}

/** The next size up or down, in tens of inches. */
export function stepInches(t: Projection, way: 1 | -1): number {
  const to = way > 0 ? Math.floor(t.inches / 10 + 1.001) * 10 : Math.ceil(t.inches / 10 - 1.001) * 10;
  return clamp(to, Math.min(MIN_INCHES, t.maxInches), t.maxInches);
}

/** A point on the wall in room cm (y up), `out` cm in front of it. */
export const onWall = (w: Wall, u: number, y: number, out = 0): [number, number, number] => [w.a.x + w.dir.x * u + w.normal.x * out, y, w.a.z + w.dir.z * u + w.normal.z * out];

/** The parts of the picture that land on the wall: none on the glass of a window or through an open doorway. */
export function pictureParts(room: Pick<Room, "features">, t: Projection): Rect[] {
  const { x0, x1, y0, y1 } = t.rect;
  const holes = room.features.filter((f) => f.wall === t.wall.id).map(openingRect).filter((r): r is Rect => !!r).map((r) => ({ ...r, y0: r.y0 - y0, y1: r.y1 - y0 }));
  return decomposeWall(x0, x1, y1 - y0, holes).map((r) => ({ ...r, y0: r.y0 + y0, y1: r.y1 + y0 }));
}

/** Turned to face this wall: square on, or towards its middle when it isn't straight across from here. */
export function aimAt(room: ThrowRoom, p: Spot, id: WallId): number | null {
  const wall = wallsOf(room).find((w) => w.id === id);
  if (!wall) return null;
  const square = (facingRotation(wall) + 180) % 360;
  if (ahead(room, { ...p, rotationDeg: square })?.wall.id === id) return square;
  const mid = { x: (wall.a.x + wall.b.x) / 2 - p.xCm, z: (wall.a.z + wall.b.z) / 2 - p.zCm };
  const turned = Math.round(((Math.atan2(-mid.x, mid.z) * 180) / Math.PI + 360) * 10) / 10 % 360;
  return ahead(room, { ...p, rotationDeg: turned })?.wall.id === id ? turned : null;
}

/** The walls it could be turned to from where it is. */
export const wallsInReach = (room: ThrowRoom, p: Spot): WallId[] => wallsOf(room).filter((w) => aimAt(room, p, w.id) !== null).map((w) => w.id);

/** Nearer than this to the wall in front, the picture is too small to be what anyone meant. */
const TOO_NEAR_CM = 120;
/** Just put down: if it is up against the wall it faces, it turns to the side of the room furthest away. */
export function aimAcross(room: ThrowRoom, p: FurniturePlacement): number {
  const now = ahead(room, p);
  if (!isProjector(p) || room.kind === "garden" || (now && now.distance >= TOO_NEAR_CM)) return p.rotationDeg;
  let best = { rotationDeg: p.rotationDeg, distance: now?.distance ?? 0 };
  for (const id of wallsInReach(room, p)) {
    const rotationDeg = aimAt(room, p, id)!;
    const distance = ahead(room, { ...p, rotationDeg })!.distance;
    if (distance > best.distance + 1) best = { rotationDeg, distance };
  }
  return best.rotationDeg;
}

/** Does the line from `a` to `b` (room cm) go through this piece's box? */
function crosses(parts: Pt[][], y0: number, y1: number, a: [number, number, number], b: [number, number, number]): boolean {
  return parts.some((poly) => {
    let from = 0;
    let to = 1;
    const cut = (atA: number, atB: number) => {
      // inside where the value is 0 or more
      if (atA < 0 && atB < 0) return void (to = -1);
      if (atA < 0) from = Math.max(from, atA / (atA - atB));
      else if (atB < 0) to = Math.min(to, atA / (atA - atB));
    };
    cut(a[1] - y0, b[1] - y0);
    cut(y1 - a[1], y1 - b[1]);
    const turn = poly.reduce((s, q, i) => s + q.x * poly[(i + 1) % poly.length].z - poly[(i + 1) % poly.length].x * q.z, 0) < 0 ? -1 : 1;
    poly.forEach((q, i) => {
      const n = poly[(i + 1) % poly.length];
      const side = (x: number, z: number) => turn * ((n.x - q.x) * (z - q.z) - (n.z - q.z) * (x - q.x));
      cut(side(a[0], a[2]), side(b[0], b[2]));
    });
    return to - from > 1e-4;
  });
}

const ACROSS = 9;
const DOWN = 6;
/** A sliver at the edge isn't worth a word. */
const WORTH_SAYING = 0.04;

/** What stands between the projector and its picture, or is on the wall where it lands: the worst first. */
export function inTheWay(room: Pick<Room, "furniture" | "features">, p: FurniturePlacement, t: Projection): string[] {
  const [lx, ly, lz] = lensOf(p);
  const r = (p.rotationDeg * Math.PI) / 180;
  const lens: [number, number, number] = [p.xCm + lx * Math.cos(r) - lz * Math.sin(r), p.elevationCm + ly, p.zCm + lx * Math.sin(r) + lz * Math.cos(r)];
  const { x0, x1, y0, y1 } = t.rect;
  const spots = Array.from({ length: ACROSS * DOWN }, (_, i) => onWall(t.wall, x0 + ((x1 - x0) * ((i % ACROSS) + 0.5)) / ACROSS, y0 + ((y1 - y0) * (Math.floor(i / ACROSS) + 0.5)) / DOWN, 0.5));
  const found: Array<{ name: string; share: number }> = [];
  for (const o of room.furniture) {
    // hung from the ceiling, flat on the floor, or the thing it stands on or in
    if (o.id === p.id || o.elevationCm < 0 || CATEGORY_META[o.category].underlay) continue;
    const parts = footprintParts(o);
    // a bed is as high as its mattress: its headboard is at one end only
    const [bottom, top] = [o.elevationCm, o.elevationCm + (o.category === "bed" ? restingTop(o) : o.heightCm)];
    if (crosses(parts, bottom, top, lens, [lens[0], lens[1] - 0.2, lens[2]])) continue;
    const share = spots.filter((s) => crosses(parts, bottom, top, lens, s)).length / spots.length;
    if (share > WORTH_SAYING) found.push({ name: `the ${typeName(o.category)}`, share });
  }
  for (const f of room.features) {
    if (f.wall !== t.wall.id || !(openingRect(f) || featureDepth(f) > 2)) continue;
    const w = Math.min(x1, f.offsetCm + f.widthCm) - Math.max(x0, f.offsetCm);
    const h = Math.min(y1, f.elevationCm + f.heightCm) - Math.max(y0, f.elevationCm);
    const share = w > 0 && h > 0 ? (w * h) / ((x1 - x0) * (y1 - y0)) : 0;
    if (share > WORTH_SAYING) found.push({ name: f.label || FEATURE_META[f.type].label, share });
  }
  return [...new Set(found.sort((a, b) => b.share - a.share).map((f) => f.name))];
}
