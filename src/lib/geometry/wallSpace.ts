import type { ArchitecturalFeature, Room, WallId } from "../types";
import { featureFootprint, rectsOverlap, wallLength, type Rect } from "./room";
import type { ShapeRoom } from "./shape";

/** Wall left between a new window and whatever is beside it. */
export const BESIDE_CM = 10;
/** Narrower than this isn't worth squeezing a window into. */
const MIN_WINDOW_CM = 40;

type RoomLike = ShapeRoom & Pick<Room, "features">;
type Spot = { offsetCm: number; widthCm: number };

/** What takes up a wall. A balcony is on the other side of it, and its doors belong there. */
const onWall = (room: RoomLike, wall: WallId) => room.features.filter((f) => f.wall === wall && f.type !== "balcony");

/**
 * Where something new goes on a wall so that it doesn't land on what is already there: where it was
 * wanted if that is clear, else the middle of the widest clear stretch, made narrower if it has to be.
 * Things above or below it don't matter (a radiator under a window). Null when the wall is full.
 */
export function clearSpot(room: RoomLike, wall: WallId, want: Spot, y: { y0: number; y1: number }): Spot | null {
  const len = wallLength(room, wall);
  const taken = onWall(room, wall)
    .map(featureFootprint)
    .filter((r) => rectsOverlap(r, { x0: r.x0, x1: r.x1, ...y }))
    .sort((a, b) => a.x0 - b.x0);
  const end = want.offsetCm + want.widthCm;
  if (want.offsetCm >= 0 && end <= len + 0.01 && !taken.some((r) => rectsOverlap(r, { x0: want.offsetCm, x1: end, ...y }))) return want;

  let best: { x0: number; x1: number } | null = null;
  let at = BESIDE_CM;
  for (const r of [...taken, { x0: len, x1: len }]) {
    const to = r.x0 - BESIDE_CM;
    // two stretches as wide as each other: the one on the right
    if (to - at >= (best ? best.x1 - best.x0 - 0.5 : MIN_WINDOW_CM)) best = { x0: at, x1: to };
    at = Math.max(at, r.x1 + BESIDE_CM);
  }
  if (!best) return null;
  const widthCm = Math.min(want.widthCm, Math.floor(best.x1 - best.x0));
  return { widthCm, offsetCm: Math.round((best.x0 + (best.x1 - best.x0 - widthCm) / 2) * 10) / 10 };
}

const isWindow = (f: ArchitecturalFeature) => f.type === "bayWindow" || (f.type === "window" && (f.style ?? "window") === "window");

/** The windows on a wall, left to right. Glazed doors and glass walls aren't counted. */
export const windowsOn = (room: RoomLike, wall: WallId) => onWall(room, wall).filter(isWindow).sort((a, b) => a.offsetCm - b.offsetCm);

/**
 * Where each window on a wall goes to leave the same gap between them all and at both ends.
 * Null when there is only one, one is locked, they don't fit, or one would land on a door or similar.
 */
export function evenSpacing(room: RoomLike, wall: WallId): Map<string, number> | null {
  const windows = windowsOn(room, wall);
  if (windows.length < 2 || windows.some((f) => f.locked)) return null;
  const gap = (wallLength(room, wall) - windows.reduce((s, f) => s + f.widthCm, 0)) / (windows.length + 1);
  if (gap < 0) return null;
  const others: Rect[] = onWall(room, wall).filter((f) => !isWindow(f)).map(featureFootprint);
  const out = new Map<string, number>();
  let at = gap;
  for (const f of windows) {
    const offsetCm = Math.round(at * 10) / 10;
    const r = featureFootprint({ ...f, offsetCm });
    if (others.some((o) => rectsOverlap(o, r))) return null;
    out.set(f.id, offsetCm);
    at += f.widthCm + gap;
  }
  return out;
}
