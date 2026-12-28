import type { FurniturePlacement } from "../types";
import { isShelving, openSpaces, type ShelfSpace } from "../furniture/shelving";
import { insideShelves, isOnTop, storageSpaces, type StorageSpace } from "../furniture/storage";
import { footprint, footprintParts, holdsThings, localRectToPlan, partsOverlap } from "./furniture";

/** Standing things on shelves: which shelf of a wall shelf, bookcase or cupboard a piece is on, or would go on. */

type Spot = Pick<FurniturePlacement, "xCm" | "zCm">;

/** Does it have shelves behind its doors that things can stand on? */
export const hasInside = (o: FurniturePlacement): boolean => insideShelves(o).length > 0;

/** Everywhere things can stand on a piece with shelves: for a cupboard or wardrobe, the shelves inside and then its top. */
export function standSpaces(o: FurniturePlacement): ShelfSpace[] {
  if (isShelving(o)) return openSpaces(o);
  const inside = insideShelves(o);
  if (!inside.length || !canStandOnTop(o)) return inside;
  return [...inside, { x0: -o.widthCm / 2, x1: o.widthCm / 2, z0: -o.depthCm / 2, z1: o.depthCm / 2, row: inside.length, y: o.heightCm, clear: Infinity }];
}
/** A cupboard on the wall, a kitchen wall unit and an arched cabinet only take things inside. */
const canStandOnTop = (o: FurniturePlacement) => o.params.mount !== "wall" && o.category !== "kitchenWall" && holdsThings(o);

/** The shelves of `o` (one per cube, for cube units) with this spot over them, lowest first. */
export function shelvesAt(o: FurniturePlacement, at: Spot): Array<ShelfSpace & { top: number }> {
  const spaces = standSpaces(o);
  if (!spaces.length) return [];
  const dot = [footprint({ ...at, widthCm: 1, depthCm: 1, rotationDeg: 0 })];
  return spaces
    .filter((s) => partsOverlap(dot, [localRectToPlan(o, s)]))
    .map((s) => ({ ...s, top: o.elevationCm + s.y }));
}

const EPS = 1.5;

/** Can all of this stand in this space, give or take a little sticking out in front? */
export const fitsShelf = (p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">, s: ShelfSpace): boolean => p.heightCm <= Math.min(s.clear + 0.5, TALLEST_ON_TOP_CM) && p.widthCm <= s.x1 - s.x0 + 0.5 && p.depthCm <= s.z1 - s.z0 + 6;
/** Taller than this it isn't something you would stand on a shelf. */
const TALLEST_ON_TOP_CM = 120;

/** The shelf of `o` that `p` is standing on, if it is. */
export const shelfUnder = (p: Spot & Pick<FurniturePlacement, "elevationCm">, o: FurniturePlacement) => shelvesAt(o, p).find((s) => Math.abs(s.top - p.elevationCm) < EPS);

/** On a shelf of shelving, or on one inside a cupboard; standing on top of a cupboard doesn't count. */
export function onAShelf(p: FurniturePlacement, o: FurniturePlacement): boolean {
  const s = shelfUnder(p, o);
  return !!s && (isShelving(o) || s.clear !== Infinity);
}

/** Standing on one of its shelves, in the space it has there. */
export function fitsOnShelf(p: FurniturePlacement, o: FurniturePlacement): boolean {
  const s = shelfUnder(p, o);
  return !!s && p.heightCm <= s.clear + 0.5;
}

/** Shut away behind a cupboard's doors, where nothing it gives out reaches the room. */
export const shutIn = (p: FurniturePlacement, furniture: FurniturePlacement[]): boolean =>
  p.elevationCm > 0 &&
  furniture.some((o) => {
    if (o.id === p.id || isShelving(o) || !hasInside(o)) return false;
    const s = shelfUnder(p, o);
    if (!s || s.clear === Infinity) return false;
    const key = insideShelves(o).find((i) => i.row === s.row)?.key;
    return storageSpaces(o).some((i) => i.key === key && !i.visible);
  });

/** Rows of `o` that something in the room stands on, as "0,3". */
export const takenRows = (o: FurniturePlacement, others: FurniturePlacement[]): string =>
  [...new Set(others.flatMap((f) => (f.id !== o.id && f.elevationCm > o.elevationCm ? shelfUnder(f, o)?.row ?? [] : [])))].sort((a, b) => a - b).join(",");

/**
 * The shelf height for a small thing dragged to where it is now over `others`:
 * the shelf nearest its own height that it fits on. `climb` lets it get onto
 * shelving it isn't on yet; things too deep for a shelf (a basket on the floor
 * below one) never do. `whole` is for bigger things (a stool, a box): they only
 * go where all of them fits, and don't climb on top. Nothing climbs into a cupboard: that is up to "Put it on".
 */
export function shelfHeightFor(p: FurniturePlacement, others: FurniturePlacement[], opts: { climb: boolean; whole?: boolean }): number | null {
  let best: number | null = null;
  for (const o of others) {
    const open = isShelving(o);
    const here = shelvesAt(o, p).filter((s) => (open || s.clear !== Infinity) && p.heightCm <= s.clear + 0.5 && (opts.whole ? fitsShelf(p, s) && !(opts.climb && s.clear === Infinity) : Math.min(p.depthCm, p.widthCm) <= s.z1 - s.z0 + 6));
    if (!here.length) continue;
    if ((!opts.climb || !open) && !here.some((s) => Math.abs(s.top - p.elevationCm) < EPS)) continue;
    for (const s of here) if (best === null || Math.abs(s.top - p.elevationCm) < Math.abs(best - p.elevationCm)) best = s.top;
  }
  return best;
}

/**
 * Where the person's own pieces stand on this piece's shelves: stretches along
 * each shelf, by its key (see storage.ts), as JSON, or "" for none.
 */
export function standingIn(o: FurniturePlacement, others: FurniturePlacement[]): string {
  const near = others.filter((f) => f.id !== o.id && f.elevationCm > o.elevationCm && f.elevationCm < o.elevationCm + o.heightCm + EPS && onAShelf(f, o));
  return stretches(o, storageSpaces(o).filter((s) => !isOnTop(s.key)), near);
}

/** The same for its own top (shelving's is among its shelves). */
export function standingOnTop(o: FurniturePlacement, others: FurniturePlacement[]): string {
  const top = o.elevationCm + o.heightCm;
  return stretches(o, storageSpaces(o).filter((s) => isOnTop(s.key)), others.filter((f) => f.id !== o.id && Math.abs(f.elevationCm - top) < EPS));
}

/** Both of them. */
export const standingAnywhere = (o: FurniturePlacement, others: FurniturePlacement[]): string => {
  const [a, b] = [standingIn(o, others), standingOnTop(o, others)];
  return a && b ? JSON.stringify({ ...JSON.parse(a), ...JSON.parse(b) }) : a || b;
};

function stretches(o: FurniturePlacement, spaces: StorageSpace[], near: FurniturePlacement[]): string {
  if (!near.length) return "";
  const out: Record<string, Array<[number, number]>> = {};
  const r = (-o.rotationDeg * Math.PI) / 180;
  for (const s of spaces) {
    if (s.kind !== "shelf" || !s.drawn) continue;
    const { cx, cz, yaw } = s.run ?? { cx: 0, cz: 0, yaw: 0 };
    for (const f of near) {
      if (Math.abs(o.elevationCm + s.y - f.elevationCm) >= EPS) continue;
      const pts = footprintParts(f).flat().map((q) => {
        const x = (q.x - o.xCm) * Math.cos(r) - (q.z - o.zCm) * Math.sin(r) - cx;
        const z = (q.x - o.xCm) * Math.sin(r) + (q.z - o.zCm) * Math.cos(r) - cz;
        // out of the piece's frame, into that of the arm the shelf is in
        return { x: x * Math.cos(yaw) - z * Math.sin(yaw), z: x * Math.sin(yaw) + z * Math.cos(yaw) };
      });
      const x0 = Math.min(...pts.map((q) => q.x));
      const x1 = Math.max(...pts.map((q) => q.x));
      if (x1 <= s.x0 || x0 >= s.x1 || Math.max(...pts.map((q) => q.z)) <= s.z0 || Math.min(...pts.map((q) => q.z)) >= s.z1) continue;
      (out[s.key] ??= []).push([Math.round(x0), Math.round(x1)]);
    }
  }
  return Object.keys(out).length ? JSON.stringify(out) : "";
}
