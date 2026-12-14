import type { WallId } from "../types";
import { distToSegment, wallsOf, type Pt, type ShapeRoom, type Wall } from "./shape";

/**
 * Placing things against walls of any room outline. A piece's front points
 * along (-sin θ, cos θ) in plan for rotation θ (clockwise from above), so a
 * piece faces into the room off a wall when θ = atan2(-n.x, n.z).
 */

const norm = (d: number) => ((Math.round(d * 10) / 10) % 360 + 360) % 360;

/** Rotation that turns a piece to face into the room off this wall. */
export function facingRotation(w: Pick<Wall, "normal">): number {
  return norm((Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI);
}

export function nearestWallTo(room: ShapeRoom, x: number, z: number): Wall {
  const walls = wallsOf(room);
  let best = walls[0];
  let bestD = Infinity;
  for (const w of walls) {
    const d = distToSegment({ x, z }, w.a, w.b);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best;
}

/** Distance along a wall from its left corner. */
export function alongWallOf(w: Wall, p: { xCm: number; zCm: number }): number {
  return (p.xCm - w.a.x) * w.dir.x + (p.zCm - w.a.z) * w.dir.z;
}

/** Distance out from a wall's face into the room. */
export function offWall(w: Wall, p: Pt): number {
  return (p.x - w.a.x) * w.normal.x + (p.z - w.a.z) * w.normal.z;
}

/** Centre of a piece `width` wide and `depth` deep standing with its back on the wall, `along` cm from its left corner (kept on the wall). */
export function onWallPos(w: Wall, along: number, width: number, depth: number) {
  const a = width >= w.length ? w.length / 2 : Math.min(w.length - width / 2, Math.max(width / 2, along));
  return {
    xCm: w.a.x + w.dir.x * a + w.normal.x * (depth / 2),
    zCm: w.a.z + w.dir.z * a + w.normal.z * (depth / 2),
    rotationDeg: facingRotation(w),
  };
}

export function wallById(room: ShapeRoom, id: WallId): Wall | undefined {
  return wallsOf(room).find((w) => w.id === id);
}

/** The wall a wall-hung piece is on: the nearest wall it faces away from (falls back to the nearest wall). */
export function wallFacedBy(room: ShapeRoom, p: { xCm: number; zCm: number; rotationDeg: number }): Wall {
  const walls = wallsOf(room);
  const r = norm(p.rotationDeg);
  const facing = walls.filter((w) => Math.abs(((facingRotation(w) - r + 540) % 360) - 180) < 1);
  const pool = facing.length ? facing : walls;
  let best = pool[0];
  let bestD = Infinity;
  for (const w of pool) {
    const d = distToSegment({ x: p.xCm, z: p.zCm }, w.a, w.b);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best;
}
