import type { FurniturePlacement } from "../types";
import { CATEGORY_META } from "../furniture/catalog";
import { isSurface, restingTop } from "../furniture/placeOn";
import { takesTv } from "../furniture/tvPlaces";
import { stairLayout } from "../furniture/stairs";
import { footprint, footprintParts, partsOverlap, type Polygon } from "./furniture";
import { isWallPiece } from "./drag";
import { baseUnder, groundUnder } from "../garden/ground";
import { GROUND_LAMPS } from "../garden/lamps";
import { sizeOf } from "../garden/terrain";
import { isShelving, openSpaces } from "../furniture/shelving";
import { hasInside, onAShelf, shelfUnder, shelvesAt, standSpaces } from "./shelves";
import { localRectToPlan } from "./furniture";

/**
 * Keeping pieces resting on something. Unless floating is switched on in
 * Settings, a piece that is moved comes to rest on whatever is under it: the
 * floor, the top of another piece (a sideboard, a sofa seat, a bed) or a stair
 * tread. Wall pieces, ceiling lights, hanging plants and curtains hang where
 * they are and are left alone.
 *
 * Climbing: small things that sit on others (a lamp, a TV, a vase) climb onto
 * the piece under their centre when dragged over it. Everything else only
 * steps down: it stays on what it is standing on while it is still over it, and
 * drops to the next thing below (in the end the floor) when moved off.
 *
 * Shelves on a wall and bookcases hold things on every shelf. Nothing climbs
 * onto them by passing underneath: getting on a shelf is up to drag.ts and
 * "Put on", and a thing on a shelf stays on that shelf.
 */

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Does this piece have to stand on something? */
export function needsSupport(p: Pick<FurniturePlacement, "category" | "params" | "heightCm">): boolean {
  if (isWallPiece(p)) return false;
  if (p.category === "curtains" || p.category === "person" || p.category === "gardenArea") return false;
  if (p.category === "lighting") return p.params.lamp === "table" || p.params.lamp === "floor" || GROUND_LAMPS.has(p.params.lamp ?? "");
  if (p.category === "appliance" && p.params.appliance === "extractor") return false;
  if (p.params.hanging) return false;
  return true;
}

interface Support {
  /** Height of the top, from the floor. */
  top: number;
  id: string;
  /** Under the piece's centre, and low enough to climb onto (not a wardrobe). */
  underCentre: boolean;
  climbable: boolean;
}

const rot = (x: number, z: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: x * c - z * s, z: x * s + z * c };
};

/** A stair tread (local rectangle) as a polygon in the room. */
function treadPolygon(st: FurniturePlacement, t: { x0: number; x1: number; z0: number; z1: number }): Polygon {
  return [
    [t.x0, t.z0],
    [t.x1, t.z0],
    [t.x1, t.z1],
    [t.x0, t.z1],
  ].map(([x, z]) => {
    const w = rot(x, z, st.rotationDeg);
    return { x: st.xCm + w.x, z: st.zCm + w.z };
  });
}

/** Everything `p` could be resting on where it is now. */
export function supportsUnder(p: FurniturePlacement, others: FurniturePlacement[]): Support[] {
  // shrink a little so a piece standing beside another, edge to edge, is not "on" it
  const mine = footprintParts({ ...p, widthCm: Math.max(1, p.widthCm - 2), depthCm: Math.max(1, p.depthCm - 2) });
  const dot = [footprint({ xCm: p.xCm, zCm: p.zCm, widthCm: 2, depthCm: 2, rotationDeg: 0 })];
  const out: Support[] = [];
  for (const o of others) {
    if (o.id === p.id || CATEGORY_META[o.category].underlay) continue;
    if (o.category === "staircase") {
      for (const t of stairLayout(o).treads) {
        const poly = [treadPolygon(o, t)];
        if (!partsOverlap(mine, poly)) continue;
        out.push({ top: r1(o.elevationCm + t.top), id: o.id, underCentre: partsOverlap(dot, poly), climbable: true });
      }
      continue;
    }
    if (isShelving(o)) {
      const under = new Set(shelvesAt(o, p));
      const tops = new Set([...under].map((s) => r1(s.top)));
      for (const s of openSpaces(o)) {
        const top = r1(o.elevationCm + s.y);
        if (!tops.has(top) && partsOverlap(mine, [localRectToPlan(o, s)])) tops.add(top);
      }
      for (const top of tops) out.push({ top, id: o.id, underCentre: [...under].some((s) => r1(s.top) === top), climbable: false });
      continue;
    }
    // shelves behind a cupboard's doors
    if (hasInside(o)) for (const s of shelvesAt(o, p)) if (s.clear !== Infinity) out.push({ top: r1(s.top), id: o.id, underCentre: true, climbable: false });
    if (!isSurface(o, p) || (isWallPiece(o) && !takesTv(o))) continue;
    const parts = footprintParts(o);
    if (!partsOverlap(mine, parts)) continue;
    out.push({ top: r1(o.elevationCm + restingTop(o)), id: o.id, underCentre: partsOverlap(dot, parts), climbable: o.heightCm <= 150 && isSurface(o) });
  }
  return out;
}

/**
 * The height `p` comes to rest at, where it is now. With `climb`, it climbs
 * onto the highest low piece under its centre; otherwise it stays at or drops
 * below its current height. 0 is the floor; in a garden, decking and patios
 * are the ground wherever they are laid.
 */
export function restHeight(p: FurniturePlacement, others: FurniturePlacement[], opts: { climb?: boolean } = {}): number {
  if (!needsSupport(p)) return p.elevationCm;
  let best = groundUnder(p, others);
  for (const s of supportsUnder(p, others)) {
    const ok = s.top <= p.elevationCm + 1.5 || (opts.climb && s.underCentre && s.climbable);
    // something can't rest on a piece that is standing on it
    if (ok && s.top > best && !restsOn(others.find((o) => o.id === s.id), p, others)) best = s.top;
  }
  return r1(best);
}

/** Lower than this, a thing isn't on top of `t`: the floor, or the bottom of a hollow in the garden that `t` stands in. */
const lowest = (t: FurniturePlacement) => 1 + Math.min(0, t.elevationCm);

/** Is `a` standing on `b` (directly or on something that is)? */
function restsOn(a: FurniturePlacement | undefined, b: FurniturePlacement, all: FurniturePlacement[], depth = 0): boolean {
  if (!a || depth > 6 || a.elevationCm < lowest(b)) return false;
  return directRiders(b, all).some((r) => r.id === a.id || restsOn(a, r, all, depth + 1));
}

/** Pieces standing right on top of `t` (their base is at its top). */
function directRiders(t: FurniturePlacement, all: FurniturePlacement[]): FurniturePlacement[] {
  if (isShelving(t)) return all.filter((r) => r.id !== t.id && needsSupport(r) && r.elevationCm >= lowest(t) && !!shelfUnder(r, t));
  const within = hasInside(t) ? all.filter((r) => r.id !== t.id && needsSupport(r) && r.elevationCm >= lowest(t) && onAShelf(r, t)) : [];
  if (!(isSurface(t) || takesTv(t) || t.category === "staircase") || (isWallPiece(t) && !takesTv(t))) return within;
  const parts = footprintParts(t);
  const top = t.elevationCm + restingTop(t);
  return all.filter((r) => {
    if (within.includes(r)) return true;
    if (r.id === t.id || !needsSupport(r) || r.elevationCm < lowest(t) || (t.category !== "staircase" && !isSurface(t, r))) return false;
    const dot = [footprint({ xCm: r.xCm, zCm: r.zCm, widthCm: 2, depthCm: 2, rotationDeg: 0 })];
    if (t.category === "staircase") {
      return stairLayout(t).treads.some((tr) => Math.abs(t.elevationCm + tr.top - r.elevationCm) < 1.5 && partsOverlap(dot, [treadPolygon(t, tr)]));
    }
    return Math.abs(top - r.elevationCm) < 1.5 && partsOverlap(dot, parts);
  });
}

/** Things standing on `t` that go with it when it moves: on it alone, not also held up by something else at that height (a worktop over several units stays). */
function carried(t: FurniturePlacement, all: FurniturePlacement[]): FurniturePlacement[] {
  if (t.category === "staircase") return [];
  return directRiders(t, all).filter((r) => !supportsUnder(r, all.filter((o) => o.id !== t.id)).some((s) => Math.abs(s.top - r.elevationCm) < 1.5));
}

const MOVE_KEYS = ["xCm", "zCm", "rotationDeg", "elevationCm", "widthCm", "depthCm", "heightCm", "params", "category"] as const;

/**
 * Apply `patch` to piece `id` and keep everything resting on something: the
 * piece settles onto what is under it, things standing on it go with it (moved,
 * turned and raised or lowered with it), and anything it was holding up that it
 * no longer is drops onto what is under that.
 */
export function moveResting(furniture: FurniturePlacement[], id: string, patch: Partial<FurniturePlacement>): FurniturePlacement[] {
  const old = furniture.find((f) => f.id === id);
  if (!old) return furniture;
  if (!MOVE_KEYS.some((k) => k in patch)) return furniture.map((f) => (f.id === id ? { ...f, ...patch } : f));
  const next: FurniturePlacement = { ...old, ...patch };
  const others = furniture.filter((f) => f.id !== id);

  // what stood on it before the change (and what stood on those, and so on)
  const ride = new Map<string, FurniturePlacement>();
  /** On shelving, which shelf each thing (or what it stands on) is on: shelves don't all move by the same amount when it is resized. */
  const rows = new Map<string, number>();
  const queue = [old];
  while (queue.length) {
    const t = queue.shift()!;
    for (const r of carried(t, furniture)) {
      if (ride.has(r.id) || r.id === id) continue;
      ride.set(r.id, r);
      const row = t.id === id ? shelfUnder(r, old)?.row : rows.get(t.id);
      if (row !== undefined) rows.set(r.id, row);
      queue.push(r);
    }
  }
  const loose = directRiders(old, furniture).filter((r) => !ride.has(r.id));

  // the piece itself settles, unless only its looks changed
  const moved = ["xCm", "zCm", "rotationDeg", "elevationCm", "widthCm", "depthCm"].some((k) => k in patch);
  if (moved && needsSupport(next)) next.elevationCm = restHeight(next, others.filter((o) => !ride.has(o.id)));

  const topOf = (t: FurniturePlacement) => t.elevationCm + (isSurface(t) || takesTv(t) ? restingTop(t) : t.heightCm);
  const dTop = topOf(next) - topOf(old);
  const shelfTops = (p: FurniturePlacement) => standSpaces(p).reduce<number[]>((a, s) => ((a[s.row] = p.elevationCm + s.y), a), []);
  const before = rows.size ? shelfTops(old) : [];
  const after = rows.size && standSpaces(next).length ? shelfTops(next) : [];
  /** How far something riding on it goes up or down. */
  const rise = (rid: string) => {
    const row = rows.get(rid);
    return row === undefined || !after.length ? dTop : after[Math.min(row, after.length - 1)] - before[row];
  };
  const dRot = next.rotationDeg - old.rotationDeg;
  let out = furniture.map((f) => {
    if (f.id === id) return next;
    if (!ride.has(f.id)) return f;
    const local = rot(f.xCm - old.xCm, f.zCm - old.zCm, -old.rotationDeg);
    const w = rot(local.x, local.z, next.rotationDeg);
    return { ...f, xCm: r1(next.xCm + w.x), zCm: r1(next.zCm + w.z), rotationDeg: r1((((f.rotationDeg + dRot) % 360) + 360) % 360), elevationCm: r1(Math.max(Math.min(0, next.elevationCm), f.elevationCm + rise(f.id))) };
  });
  // carried things that no longer fit on it (it got smaller) and things it held up with others settle where they are
  for (const r of [...loose, ...ride.values()]) {
    const cur = out.find((f) => f.id === r.id)!;
    const h = restHeight(cur, out.filter((o) => o.id !== r.id));
    if (h !== cur.elevationCm) out = out.map((f) => (f.id === r.id ? { ...f, elevationCm: h } : f));
  }
  return stayOnGround(furniture, out, next);
}

/** Does it stand on the garden's ground, going up and down with it? */
const onFoot = (f: FurniturePlacement) => needsSupport(f) || (f.category === "person" && f.params.pose !== "sit");

/**
 * Areas laid on a raised terrace, in a hollow or on a slope keep lying on it
 * when it changes or they are moved about on it.
 */
function settleAreas(before: FurniturePlacement[], after: FurniturePlacement[]): FurniturePlacement[] {
  const areas = after.filter((f) => f.category === "gardenArea").sort((a, b) => sizeOf(b) - sizeOf(a));
  let out = after;
  for (const { id } of areas) {
    const was = before.find((f) => f.id === id);
    const now = out.find((f) => f.id === id)!;
    if (!was || was.elevationCm !== now.elevationCm || Math.abs(was.elevationCm - baseUnder(was, before)) > 0.6) continue;
    const h = baseUnder(now, out);
    if (Math.abs(h - now.elevationCm) > 0.05) out = out.map((f) => (f.id === id ? { ...f, elevationCm: h } : f));
  }
  return out;
}

/** After a patio or deck is moved or changed, whatever was standing on the ground stands on the ground as it is now. */
function stayOnGround(before: FurniturePlacement[], after: FurniturePlacement[], area: Pick<FurniturePlacement, "category">): FurniturePlacement[] {
  if (area.category !== "gardenArea") return after;
  let out = settleAreas(before, after);
  for (const f of before) {
    if (!onFoot(f) || Math.abs(f.elevationCm - groundUnder(f, before)) > 1) continue;
    const g = groundUnder(f, out);
    if (Math.abs(g - f.elevationCm) > 0.05) out = moveResting(out, f.id, { elevationCm: g });
  }
  return out;
}

/** Lay a new area in the garden: on top of the terrace or in the hollow it lies in, with whatever stands there standing on it. */
export function addResting(furniture: FurniturePlacement[], item: FurniturePlacement): FurniturePlacement[] {
  if (item.category !== "gardenArea") return [...furniture, item];
  const laid = item.elevationCm ? item : { ...item, elevationCm: baseUnder(item, furniture) };
  return stayOnGround(furniture, [...furniture, laid], laid);
}

/** Take a piece away; anything standing on it drops onto what is under it. */
export function removeResting(furniture: FurniturePlacement[], id: string): FurniturePlacement[] {
  const old = furniture.find((f) => f.id === id);
  let out = furniture.filter((f) => f.id !== id);
  if (!old) return out;
  if (old.category === "gardenArea") return stayOnGround(furniture, out, old);
  // drop the things right on top first, then anything on them follows
  const queue = directRiders(old, furniture);
  for (let i = 0; i < queue.length && i < 200; i++) {
    const r = out.find((f) => f.id === queue[i].id);
    if (!r) continue;
    out = moveResting(out, r.id, { elevationCm: r.elevationCm });
  }
  return out;
}
