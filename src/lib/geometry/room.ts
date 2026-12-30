import type { ArchitecturalFeature, Room, WallId } from "../types";
import { areaCm2, wallById, wallsOf, type ShapeRoom } from "./shape";

/**
 * Room coordinate system (centimetres, plan view, looking down):
 *
 *            north wall (z = 0)
 *      (0,0) +----------------+ (L,0)
 *            |                |
 *  west wall |     room       | east wall
 *            |                |
 *      (0,W) +----------------+ (L,W)
 *            south wall (z = W)
 *
 * X runs west -> east along the room LENGTH, Z runs north -> south along the room WIDTH.
 * Y is up from the finished floor. These are interior (finished-surface) dimensions,
 * which is what you measure with a tape in a real room. Walls are built outward.
 *
 * Each wall has a local frame as seen from INSIDE the room facing it:
 *  - u: along the wall from its left corner to its right corner
 *  - v: up
 *  - n: into the room (inward normal)
 */
export interface WallFrame {
  side: WallId;
  /** Interior left corner in room plan coords (cm). */
  originX: number;
  originZ: number;
  /** Unit direction of u in plan coords. */
  dirX: number;
  dirZ: number;
  /** Unit inward normal in plan coords. */
  normalX: number;
  normalZ: number;
  /** Interior face length (cm). */
  length: number;
  /** Rotation about +Y (radians) that maps local +X onto the wall direction. */
  rotationY: number;
}

export function wallLength(room: ShapeRoom, side: WallId): number {
  return wallById(room, side)?.length ?? 0;
}

export function wallFrame(room: ShapeRoom, side: WallId): WallFrame {
  const w = wallById(room, side) ?? wallsOf(room)[0];
  return {
    side: w.id,
    originX: w.a.x,
    originZ: w.a.z,
    dirX: w.dir.x,
    dirZ: w.dir.z,
    normalX: w.normal.x,
    normalZ: w.normal.z,
    length: w.length,
    rotationY: -Math.atan2(w.dir.z, w.dir.x),
  };
}

/** Every wall's frame, in order round the room. */
export function wallFrames(room: ShapeRoom): WallFrame[] {
  return wallsOf(room).map((w) => wallFrame(room, w.id));
}

/** Convert a wall-local point (u along wall, n into room) to room plan coordinates (cm). */
export function wallToPlan(frame: WallFrame, u: number, n: number): { x: number; z: number } {
  return {
    x: frame.originX + frame.dirX * u + frame.normalX * n,
    z: frame.originZ + frame.dirZ * u + frame.normalZ * n,
  };
}

/** Features that cut a hole through the wall. */
export function isOpening(f: ArchitecturalFeature): boolean {
  return f.type === "door" || f.type === "window" || f.type === "bayWindow" || f.type === "alcove" || f.type === "railing";
}

/** Higher than any ceiling: an opening that goes all the way up. */
export const OPEN_TOP_CM = 10000;

/** Wall-local rectangle of the hole a feature cuts, or null if it doesn't cut the wall. */
export function openingRect(f: ArchitecturalFeature): Rect | null {
  if (!isOpening(f)) return null;
  // the wall is gone, however high the ceiling
  if (f.type === "railing") return { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: 0, y1: OPEN_TOP_CM };
  if (f.type === "bayWindow") {
    // The whole bay is open to the room from the floor up to the window head.
    return { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: 0, y1: f.elevationCm + f.heightCm };
  }
  return { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: f.elevationCm, y1: f.elevationCm + f.heightCm };
}

/** How far a wall-mounted feature projects into the room (cm). */
export function featureDepth(f: ArchitecturalFeature): number {
  switch (f.type) {
    case "radiator":
      return f.cover ? f.cover.depthCm : f.depthCm;
    case "cupboard":
    case "chimneyBreast":
    case "structural":
      return f.depthCm;
    case "socket":
      return 1;
    case "window":
      return f.sillDepthCm;
    default:
      return 0;
  }
}

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** What a feature takes up on its wall. */
export function featureFootprint(f: ArchitecturalFeature): Rect {
  return {
    x0: f.offsetCm,
    x1: f.offsetCm + f.widthCm,
    y0: f.type === "bayWindow" ? 0 : f.elevationCm,
    // nothing can hang where the wall is gone
    y1: f.type === "railing" ? OPEN_TOP_CM : f.elevationCm + f.heightCm,
  };
}

export function rectArea(r: Rect): number {
  return Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
}

export function rectsOverlap(a: Rect, b: Rect, epsilon = 0.01): boolean {
  return a.x0 < b.x1 - epsilon && b.x0 < a.x1 - epsilon && a.y0 < b.y1 - epsilon && b.y0 < a.y1 - epsilon;
}

export function floorAreaM2(room: ShapeRoom): number {
  return areaCm2(room) / 10000;
}

export function volumeM3(room: ShapeRoom & Pick<Room, "ceilingHeightCm">): number {
  return (areaCm2(room) * room.ceilingHeightCm) / 1_000_000;
}
