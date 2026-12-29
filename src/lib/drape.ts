import type { ArchitecturalFeature, FurniturePlacement, Room, WallId } from "./types";
import { CATEGORY_META } from "./furniture/catalog";
import { footprintParts } from "./geometry/furniture";
import { alongWallOf, facingRotation, offWall, wallById, wallFacedBy } from "./geometry/wallPlace";
import type { Wall } from "./geometry/shape";

/**
 * How curtains fall over what stands between them and the room: a radiator, its
 * cover, a windowsill, a low cupboard. The fabric comes away from the wall just
 * above the thing, goes out over its top and hangs straight down in front of it.
 *
 * Everything is in wall-local cm: x along the wall, y up, z out into the room.
 */
export interface DrapedBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** Curtains go over things that reach this far into the room; behind anything deeper, such as a sofa. */
export const MAX_DRAPE_CM = 65;
/** A thing this far off the wall leaves room for the curtains to hang behind it. */
const BEHIND_CM = 13;
/** Space between the fabric and what it lies on. */
const GAP_CM = 0.8;
/** Handles and knobs stand this far proud of a piece's own depth. */
const HANDLE_CM = 3.5;
/** How far above and beside a thing the fabric already clears it. */
const EDGE_CM = 1;
/** How much of their depth the folds lose where the fabric is pulled over something. */
const PULLED = 0.35;

/** Standing on the floor, these have the curtains fall behind them. On top of something that is covered, they are covered too. */
const NOT_DRAPED = new Set<FurniturePlacement["category"]>(["person", "plant", "lighting", "sofa", "armchair", "bed", "diningChair", "barStool", "officeChair", "staircase", "car", "garden", "gardenArea", "gardenWall"]);

/** What a fixed feature puts in the way of curtains on its wall, if anything. */
function featureBox(f: ArchitecturalFeature): DrapedBox | null {
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  switch (f.type) {
    case "radiator": {
      if (f.cover) {
        // the shelf on top oversails by 2 cm
        const half = f.cover.widthCm / 2 + 2;
        const mid = (x0 + x1) / 2;
        return { x0: mid - half, x1: mid + half, y0: 0, y1: f.cover.heightCm, z0: 0, z1: f.cover.depthCm + 2 };
      }
      // it hangs 4 cm off the wall, with a pipe and valve at each end
      return { x0: x0 - 5, x1: x1 + 5, y0, y1, z0: 4, z1: 4.7 + f.depthCm };
    }
    case "cupboard":
    case "chimneyBreast":
    case "structural":
      return { x0, x1, y0, y1, z0: 0, z1: f.depthCm };
    case "window":
      return f.sillDepthCm > 0 && y0 > 3 ? { x0: x0 - 4, x1: x1 + 4, y0: y0 - 2.5, y1: y0, z0: 0, z1: f.sillDepthCm } : null;
    default:
      return null;
  }
}

function pieceBox(w: Wall, p: FurniturePlacement): DrapedBox {
  const pts = footprintParts(p).flat();
  const us = pts.map((q) => alongWallOf(w, { xCm: q.x, zCm: q.z }));
  const zs = pts.map((q) => offWall(w, q));
  return { x0: Math.min(...us), x1: Math.max(...us), y0: p.elevationCm, y1: p.elevationCm + p.heightCm, z0: Math.min(...zs), z1: Math.max(...zs) };
}

/**
 * Everything on a wall that curtains hanging there go over. `topCm` is where the
 * fabric starts: things that reach up to it can't be covered.
 */
export function drapedBoxes(room: Pick<Room, "features" | "furniture" | "lengthCm" | "widthCm" | "shape">, wall: WallId, topCm: number): DrapedBox[] {
  const w = wallById(room, wall);
  if (!w) return [];
  const fits = (b: DrapedBox) => b.z1 > 0 && b.z1 <= MAX_DRAPE_CM && b.y1 <= topCm - 10 && b.x1 > 0 && b.x0 < w.length;
  const out = room.features.filter((f) => f.wall === wall).map(featureBox).filter((b): b is DrapedBox => !!b && fits(b));
  // from the floor up, so what stands on a covered piece is found after it
  for (const p of [...room.furniture].sort((a, b) => a.elevationCm - b.elevationCm)) {
    if (p.category === "curtains" || CATEGORY_META[p.category].underlay) continue;
    const b = pieceBox(w, p);
    if (!fits(b)) continue;
    const onCovered = b.y0 > 1 && out.some((o) => b.y0 >= o.y1 - 3 && b.x0 < o.x1 && b.x1 > o.x0 && b.z0 < o.z1);
    if (onCovered || (b.z0 < BEHIND_CM && !NOT_DRAPED.has(p.category))) out.push({ ...b, z1: b.z1 + HANDLE_CM });
  }
  return out;
}

/** The same for a separate pair of curtains, seen from its own middle, foot and back. */
export function drapedByPiece(room: Pick<Room, "features" | "furniture" | "lengthCm" | "widthCm" | "shape">, p: FurniturePlacement): DrapedBox[] {
  const w = wallFacedBy(room, p);
  if (Math.abs(((facingRotation(w) - p.rotationDeg + 540) % 360) - 180) > 1) return [];
  const back = offWall(w, { x: p.xCm, z: p.zCm }) - p.depthCm / 2;
  if (Math.abs(back) > 5) return [];
  const x = alongWallOf(w, p);
  return drapedBoxes(room, w.id, p.elevationCm + p.heightCm).map((b) => ({
    x0: b.x0 - x,
    x1: b.x1 - x,
    y0: b.y0 - p.elevationCm,
    y1: b.y1 - p.elevationCm,
    z0: b.z0 - back,
    z1: b.z1 - back,
  }));
}

export interface Hang {
  /** Where the middle of the fabric hangs when nothing is in the way. */
  z: number;
  /** How far the folds reach either side of that. */
  foldCm: number;
  /** Top and bottom of the fabric. */
  top: number;
  bottom: number;
}

/** How far a thing pushes the fabric out, and how far above and beside it the fabric starts to move. */
function pushOf(b: DrapedBox, h: Hang) {
  const push = Math.max(0, b.z1 + GAP_CM + h.foldCm * (1 - PULLED) - h.z);
  const edge = b.y1 + EDGE_CM;
  return { push, edge, rise: Math.max(5, Math.min(Math.max(14, push * 1.8), h.top - edge)), side: Math.max(6, push * 0.7) };
}

/** Only the things this fabric touches: it may end above them, or hang clear in front. */
export const touching = (boxes: DrapedBox[], h: Hang) => boxes.filter((b) => b.y1 > h.bottom && b.z1 + GAP_CM + h.foldCm > h.z);

/** At a point on the fabric: how far out it is pushed (cm), and how much of their depth the folds keep. */
export function drapeAt(boxes: DrapedBox[], h: Hang, x: number, y: number): { out: number; folds: number } {
  let out = 0;
  let pulled = 0;
  for (const b of boxes) {
    const { push, edge, rise, side } = pushOf(b, h);
    const above = Math.max(0, y - edge) / rise;
    const beside = Math.max(0, b.x0 - EDGE_CM - x, x - b.x1 - EDGE_CM) / side;
    if (above >= 1 || beside >= 1) continue;
    // sags in under its own weight above the thing, and eases round its sides
    const k = (1 - above) ** 2 * (1 - beside * beside * (3 - 2 * beside));
    out = Math.max(out, push * k);
    pulled = Math.max(pulled, k);
  }
  return { out, folds: 1 - PULLED * pulled };
}

/** Heights at which the fabric needs points to bend over these things, top first. */
export function drapeRows(boxes: DrapedBox[], h: Hang, even = 14): number[] {
  const ys = Array.from({ length: even + 1 }, (_, i) => h.top + ((h.bottom - h.top) * i) / even);
  for (const b of boxes) {
    const { edge, rise } = pushOf(b, h);
    for (const k of [0, 0.08, 0.2, 0.35, 0.55, 0.8]) ys.push(edge + rise * k);
  }
  return [...new Set(ys.filter((y) => y <= h.top && y >= h.bottom).map((y) => Math.round(y * 100) / 100))].sort((a, b) => b - a);
}
