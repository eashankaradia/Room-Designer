import type { FurniturePlacement } from "../types";
import { isShelving, shelvingLayout, type ShelfSpace } from "../furniture/shelving";
import { footprint, localRectToPlan, partsOverlap } from "./furniture";

/** Standing things on shelves: which shelf of a wall shelf or bookcase a piece is on, or would go on. */

type Spot = Pick<FurniturePlacement, "xCm" | "zCm">;

/** The shelves of `o` (one per cube, for cube units) with this spot over them, lowest first. */
export function shelvesAt(o: FurniturePlacement, at: Spot): Array<ShelfSpace & { top: number }> {
  if (!isShelving(o)) return [];
  const dot = [footprint({ ...at, widthCm: 1, depthCm: 1, rotationDeg: 0 })];
  return shelvingLayout(o)
    .spaces.filter((s) => partsOverlap(dot, [localRectToPlan(o, s)]))
    .map((s) => ({ ...s, top: o.elevationCm + s.y }));
}

const EPS = 1.5;

/** The shelf of `o` that `p` is standing on, if it is. */
export const shelfUnder = (p: Spot & Pick<FurniturePlacement, "elevationCm">, o: FurniturePlacement) => shelvesAt(o, p).find((s) => Math.abs(s.top - p.elevationCm) < EPS);

/** Standing on one of its shelves, in the space it has there. */
export function fitsOnShelf(p: FurniturePlacement, o: FurniturePlacement): boolean {
  const s = shelfUnder(p, o);
  return !!s && p.heightCm <= s.clear + 0.5;
}

/** Rows of `o` that something in the room stands on, as "0,3". */
export const takenRows = (o: FurniturePlacement, others: FurniturePlacement[]): string =>
  [...new Set(others.flatMap((f) => (f.id !== o.id && f.elevationCm > o.elevationCm ? shelfUnder(f, o)?.row ?? [] : [])))].sort((a, b) => a - b).join(",");

/**
 * The shelf height for a small thing dragged to where it is now over `others`:
 * the shelf nearest its own height that it fits on. `climb` lets it get onto
 * shelving it isn't on yet; things too deep for a shelf (a basket on the floor
 * below one) never do.
 */
export function shelfHeightFor(p: FurniturePlacement, others: FurniturePlacement[], opts: { climb: boolean }): number | null {
  let best: number | null = null;
  for (const o of others) {
    const here = shelvesAt(o, p).filter((s) => p.heightCm <= s.clear + 0.5 && Math.min(p.depthCm, p.widthCm) <= s.z1 - s.z0 + 6);
    if (!here.length) continue;
    if (!opts.climb && !here.some((s) => Math.abs(s.top - p.elevationCm) < EPS)) continue;
    for (const s of here) if (best === null || Math.abs(s.top - p.elevationCm) < Math.abs(best - p.elevationCm)) best = s.top;
  }
  return best;
}
