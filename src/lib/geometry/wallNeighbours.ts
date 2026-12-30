import type { ArchitecturalFeature, FurniturePlacement, Room, WallId } from "../types";
import { CATEGORY_META, typeName } from "../furniture/catalog";
import { FEATURE_META } from "../defaults";
import { footprintParts } from "./furniture";
import { depthBehind, inFrontOfWalls } from "../furniture/mediaWallTv";
import { distToSegment, wallsOf, type Wall } from "./shape";
import { foldsAtWalls, solidPart } from "./plantWalls";
import { facingRotation, offWall, wallFacedBy } from "./wallPlace";

/**
 * Placing a piece relative to the other things on its wall: doors, windows,
 * radiators and the pieces standing or hanging against it. Everything is in
 * wall-local cm, seen standing in the room facing the wall: x runs from the
 * wall's left corner, y up from the floor.
 *
 * Every helper returns a one-off move. Nothing is linked: if the door moves
 * later, the piece stays where it is.
 */

type RoomLike = Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture" | "features"> & Partial<Pick<Room, "shape">>;

/** How far a piece's back may stand off the wall and still count as on it. */
const ON_WALL_CM = 5;
/** How far another piece may stand off the wall and still count as something on it. */
const NEAR_WALL_CM = 30;

export interface WallThing {
  /** "f:<id>" for a feature, "p:<id>" for a piece. */
  key: string;
  kind: "feature" | "piece";
  id: string;
  /** Short name: the feature's label ("Door 1") or the piece's type ("sofa", "sofa 2"). */
  name: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface WallContext {
  wall: Wall;
  /** The selected piece's span on the wall. */
  self: { x0: number; x1: number; y0: number; y1: number };
  /** Everything else on the wall, left to right. */
  things: WallThing[];
  /** Nearest thing to the left / right that is level with the piece (their heights overlap). */
  left: WallThing | null;
  right: WallThing | null;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const along = (w: Wall, x: number, z: number) => (x - w.a.x) * w.dir.x + (z - w.a.z) * w.dir.z;
const levelWith = (a: { y0: number; y1: number }, b: { y0: number; y1: number }) => a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;

/**
 * Round pieces that stand on the floor and look the same whichever way they
 * are turned (floor lamps, floor plants): they count as on any wall they
 * stand against, whatever their rotation.
 */
export function turnsFree(p: Pick<FurniturePlacement, "category" | "params" | "elevationCm">): boolean {
  if (p.elevationCm > 1) return false;
  if (p.category === "lighting") return p.params.lamp === "floor";
  if (p.category === "plant") return !p.params.hanging;
  return false;
}

/** The wall a free-turning piece stands against: the closest one its edge is within 5 cm of. In a corner, `prefer` (the wall being looked at) wins, then the one it faces away from. */
function wallBeside(room: RoomLike, p: FurniturePlacement, prefer?: WallId): Wall | null {
  const pts = footprintParts(p).flat();
  const facing = wallFacedBy(room, p);
  // a plant's leaves fold back from the wall, so it may stand as close as its pot allows
  const pot = foldsAtWalls(p) ? footprintParts(solidPart(p)).flat() : null;
  let best: { w: Wall; d: number } | null = null;
  for (const w of wallsOf(room)) {
    const u = along(w, p.xCm, p.zCm);
    if (u < 0 || u > w.length || offWall(w, { x: p.xCm, z: p.zCm }) <= 0) continue;
    const d = Math.min(...pts.map((q) => offWall(w, q)));
    if (pot ? d > ON_WALL_CM || Math.min(...pot.map((q) => offWall(w, q))) < -ON_WALL_CM : Math.abs(d) > ON_WALL_CM) continue;
    const score = Math.abs(d) - (w.id === facing.id ? 0.5 : 0) - (w.id === prefer ? 10 : 0);
    if (!best || score < best.d) best = { w, d: score };
  }
  return best?.w ?? null;
}

/** The wall a piece has its back against (within 5 cm, facing into the room), or null. Floor lamps and floor plants: the wall they stand against, whichever way they're turned. */
export function wallBehind(room: RoomLike, p: FurniturePlacement, prefer?: WallId): Wall | null {
  if (turnsFree(p)) return wallBeside(room, p, prefer);
  const w = wallFacedBy(room, p);
  if (!w) return null;
  if (Math.abs(((facingRotation(w) - p.rotationDeg + 540) % 360) - 180) > 1) return null;
  const off = (p.xCm - w.a.x) * w.normal.x + (p.zCm - w.a.z) * w.normal.z - p.depthCm / 2 - depthBehind(p, room.furniture);
  return Math.abs(off) <= ON_WALL_CM ? w : null;
}

function featureThing(f: ArchitecturalFeature): WallThing {
  return {
    key: `f:${f.id}`,
    kind: "feature",
    id: f.id,
    name: f.label || FEATURE_META[f.type].label,
    x0: f.offsetCm,
    x1: f.offsetCm + f.widthCm,
    y0: f.elevationCm,
    y1: f.elevationCm + f.heightCm,
  };
}

/** A piece's span along a wall, if it stands within 30 cm of it. */
function pieceSpan(w: Wall, o: FurniturePlacement, room: RoomLike) {
  const pts = footprintParts(o).flat();
  const dist = Math.min(...pts.map((q) => distToSegment(q, w.a, w.b)));
  // a TV on the front of a media wall is on the wall too
  if (dist > NEAR_WALL_CM + (o.category === "tv" ? depthBehind(o, room.furniture) : 0)) return null;
  const us = pts.map((q) => along(w, q.x, q.z));
  const x0 = Math.min(...us);
  const x1 = Math.max(...us);
  if (x1 <= 0.5 || x0 >= w.length - 0.5) return null;
  return { x0, x1 };
}

const SKIP = new Set(["rug", "doormat", "person", "cushion", "laptop"]);

/** Everything on the wall a piece is against, and its nearest level neighbours. Null when it isn't against a wall. `prefer`: the wall being looked at, for a lamp or plant standing in a corner. */
export function wallContext(room: RoomLike, p: FurniturePlacement, prefer?: WallId): WallContext | null {
  const wall = wallBehind(room, p, prefer);
  if (!wall) return null;
  const mid = along(wall, p.xCm, p.zCm);
  // a free-turning piece may stand at any angle: measure its span along the wall from its footprint
  const half = turnsFree(p) ? Math.max(...footprintParts(p).flat().map((q) => Math.abs(along(wall, q.x, q.z) - mid))) : p.widthCm / 2;
  const self = { x0: mid - half, x1: mid + half, y0: p.elevationCm, y1: p.elevationCm + p.heightCm };

  const things: WallThing[] = room.features.filter((f) => f.wall === wall.id && f.type !== "balcony").map(featureThing);
  const pieces: (WallThing & { type: string })[] = [];
  for (const o of room.furniture) {
    if (o.id === p.id || SKIP.has(o.category) || CATEGORY_META[o.category].underlay) continue;
    if (o.category === "lighting" && o.elevationCm < 0) continue; // ceiling lights
    const s = pieceSpan(wall, o, room);
    if (!s) continue;
    pieces.push({ key: `p:${o.id}`, kind: "piece", id: o.id, name: typeName(o.category), type: o.category, ...s, y0: o.elevationCm, y1: o.elevationCm + o.heightCm });
  }
  pieces.sort((a, b) => a.x0 - b.x0);
  // number repeats left to right: "picture 1", "picture 2"
  const counts = new Map<string, number>();
  for (const t of pieces) counts.set(t.type, (counts.get(t.type) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const t of pieces) {
    if ((counts.get(t.type) ?? 0) < 2) continue;
    const n = (seen.get(t.type) ?? 0) + 1;
    seen.set(t.type, n);
    t.name = `${t.name} ${n}`;
  }
  for (const t of pieces) things.push({ key: t.key, kind: t.kind, id: t.id, name: t.name, x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1 });
  things.sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);

  let left: WallThing | null = null;
  let right: WallThing | null = null;
  for (const t of things) {
    if (!levelWith(t, self)) continue;
    if (t.x1 <= self.x0 + 1 && (!left || t.x1 > left.x1)) left = t;
    if (t.x0 >= self.x1 - 1 && (!right || t.x0 < right.x0)) right = t;
  }
  return { wall, self, things, left, right };
}

/** Gaps to the nearest level things on each side, or to the corners when there's nothing there. */
export function gapsOf(ctx: WallContext) {
  return {
    left: r1(ctx.self.x0 - (ctx.left?.x1 ?? 0)),
    right: r1((ctx.right?.x0 ?? ctx.wall.length) - ctx.self.x1),
  };
}

/** How wide the piece is along its wall. */
const spanOf = (ctx: WallContext) => ctx.self.x1 - ctx.self.x0;

/** Move a piece along its wall so its left edge is at `x0` (kept on the wall). */
export function moveTo(ctx: WallContext, p: FurniturePlacement, x0: number): { xCm: number; zCm: number } {
  const w = ctx.wall;
  const width = spanOf(ctx);
  const left = width >= w.length ? (w.length - width) / 2 : Math.max(0, Math.min(w.length - width, x0));
  const d = left - ctx.self.x0;
  return { xCm: r1(p.xCm + w.dir.x * d), zCm: r1(p.zCm + w.dir.z * d) };
}

/** Leave `gap` cm between the piece and the thing (or corner) on its left. */
export const gapLeft = (ctx: WallContext, p: FurniturePlacement, gap: number) => moveTo(ctx, p, (ctx.left?.x1 ?? 0) + gap);

/** Leave `gap` cm between the piece and the thing (or corner) on its right. */
export const gapRight = (ctx: WallContext, p: FurniturePlacement, gap: number) => moveTo(ctx, p, (ctx.right?.x0 ?? ctx.wall.length) - gap - spanOf(ctx));

/** Centre the piece in the space between its neighbours (or the corners). */
export const centreBetween = (ctx: WallContext, p: FurniturePlacement) => moveTo(ctx, p, ((ctx.left?.x1 ?? 0) + (ctx.right?.x0 ?? ctx.wall.length) - spanOf(ctx)) / 2);

export type AlignAcross = "centre" | "left" | "right";
export type AlignUp = "top" | "bottom" | "middle";

/** Line the piece up with a thing on the wall, side to side. */
export function alignAcross(ctx: WallContext, p: FurniturePlacement, t: WallThing, how: AlignAcross) {
  const w = spanOf(ctx);
  const x0 = how === "left" ? t.x0 : how === "right" ? t.x1 - w : (t.x0 + t.x1 - w) / 2;
  return moveTo(ctx, p, x0);
}

/** Bottom of the piece so it lines up with a thing on the wall, up and down (kept between floor and ceiling). */
export function alignUp(p: FurniturePlacement, t: WallThing, how: AlignUp, ceilingCm: number): number {
  const y0 = how === "top" ? t.y1 - p.heightCm : how === "bottom" ? t.y0 : (t.y0 + t.y1 - p.heightCm) / 2;
  return clampUp(y0, p.heightCm, ceilingCm);
}

/** Bottom of the piece so it hangs `gap` cm above a thing (its top). */
export const gapAbove = (p: FurniturePlacement, t: WallThing, gap: number, ceilingCm: number) => clampUp(t.y1 + gap, p.heightCm, ceilingCm);

/** Bottom of the piece so its top is `gap` cm below a thing. */
export const gapBelow = (p: FurniturePlacement, t: WallThing, gap: number, ceilingCm: number) => clampUp(t.y0 - gap - p.heightCm, p.heightCm, ceilingCm);

const clampUp = (y0: number, h: number, ceilingCm: number) => r1(Math.max(0, Math.min(Math.max(0, ceilingCm - h), y0)));

/** How the piece sits against a thing, in words: "centred on it", "12 cm right of its centre". */
export function relationTo(ctx: WallContext, t: WallThing): { across: string; up: string } {
  const s = ctx.self;
  const dc = r1((s.x0 + s.x1) / 2 - (t.x0 + t.x1) / 2);
  const across = Math.abs(dc) < 0.5 ? "Centred on it" : `Centre ${Math.abs(Math.round(dc))} cm ${dc > 0 ? "right" : "left"} of its centre`;
  let up: string;
  if (s.y0 >= t.y1 - 0.5) up = `${Math.round(s.y0 - t.y1)} cm above it`;
  else if (s.y1 <= t.y0 + 0.5) up = `${Math.round(t.y0 - s.y1)} cm below it`;
  else if (Math.abs(s.y1 - t.y1) < 0.5) up = "Tops level";
  else if (Math.abs(s.y0 - t.y0) < 0.5) up = "Bottoms level";
  else up = `Top ${Math.abs(Math.round(s.y1 - t.y1))} cm ${s.y1 > t.y1 ? "higher" : "lower"} than its top`;
  return { across, up };
}

/* ------------------------------ Flat wall view ----------------------------- */

/** Pieces shown in the flat view of a wall: those standing or hanging within 30 cm of it. */
export function onWallForFlat(room: RoomLike, wall: Wall, o: FurniturePlacement): boolean {
  if (SKIP.has(o.category) || CATEGORY_META[o.category].underlay) return false;
  if (o.category === "lighting" && o.elevationCm < 0) return false;
  return !!pieceSpan(wall, o, room);
}

export interface FlatDrag {
  xCm: number;
  zCm: number;
  elevationCm: number;
  /** Wall-local lines that lined up, for drawing: vertical at x, or horizontal at y. */
  snaps: { x?: number; y?: number }[];
}

/**
 * Drag a piece flat against a wall: `u` is where its centre would go along the
 * wall, `y` where its bottom would go (ignored for pieces that stand on the
 * floor). Snaps its edges and centre to the edges and centres of everything
 * else on the wall, to butting up against them, and to the wall's centre and
 * corners; hung pieces also snap their top, middle and bottom.
 */
export function flatDrag(room: RoomLike, wall: Wall, p: FurniturePlacement, u: number, y: number, opts: { hangs: boolean; tolCm: number; free?: boolean }): FlatDrag {
  const ctx = wallContext(room, p, wall.id);
  const onIt = !!ctx && ctx.wall.id === wall.id;
  const things = onIt ? ctx.things : [];
  const width = onIt ? spanOf(ctx) : p.widthCm;
  const half = width / 2;
  const len = wall.length;
  let c = width >= len ? len / 2 : Math.max(half, Math.min(len - half, u));
  let bottom = opts.hangs ? Math.max(0, Math.min(Math.max(0, room.ceilingHeightCm - p.heightCm), y)) : p.elevationCm;
  const snaps: FlatDrag["snaps"] = [];
  if (!opts.free) {
    // side to side: [centre the piece would get, the line to draw]
    const xs: [number, number][] = [[len / 2, len / 2], [half, 0], [len - half, len]];
    for (const t of things) {
      const mid = (t.x0 + t.x1) / 2;
      xs.push([mid, mid], [t.x0 + half, t.x0], [t.x1 - half, t.x1], [t.x1 + half, t.x1], [t.x0 - half, t.x0]);
    }
    let best: [number, number] | null = null;
    for (const s of xs) if (Math.abs(s[0] - c) <= opts.tolCm && (!best || Math.abs(s[0] - c) < Math.abs(best[0] - c))) best = s;
    if (best && best[0] >= half - 0.01 && best[0] <= len - half + 0.01) {
      c = best[0];
      snaps.push({ x: best[1] });
    }
    if (opts.hangs) {
      const h = p.heightCm;
      const ys: [number, number][] = [];
      for (const t of things) {
        ys.push([t.y1 - h, t.y1], [t.y0, t.y0], [(t.y0 + t.y1 - h) / 2, (t.y0 + t.y1) / 2], [t.y1, t.y1], [t.y0 - h, t.y0]);
      }
      let by: [number, number] | null = null;
      for (const s of ys) if (s[0] >= 0 && Math.abs(s[0] - bottom) <= opts.tolCm && (!by || Math.abs(s[0] - bottom) < Math.abs(by[0] - bottom))) by = s;
      if (by) {
        bottom = by[0];
        snaps.push({ y: by[1] });
      }
    }
  }
  // a free-turning piece keeps its distance out from the wall; others go back flush
  const off = onIt && turnsFree(p) ? offWall(wall, { x: p.xCm, z: p.zCm }) : p.depthCm / 2;
  const at = {
    xCm: r1(wall.a.x + wall.dir.x * c + wall.normal.x * off),
    zCm: r1(wall.a.z + wall.dir.z * c + wall.normal.z * off),
    elevationCm: r1(bottom),
    snaps,
  };
  return inFrontOfWalls({ ...p, elevationCm: at.elevationCm }, at, room.furniture);
}
