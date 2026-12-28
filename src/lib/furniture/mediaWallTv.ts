import type { FurniturePlacement } from "../types";
import { tvSize } from "./catalog";
import { mediaFrontAt, mediaWallHollows, mediaWallLayout, type Hollow, type Opening } from "./mediaWall";
import { against, frame, goesInFront, inFrontOfPanels, isHung, isTvPanel, panelDepthBehind, sameWay, settlePanels, type Move, type Piece } from "./tvPanel";

/**
 * TVs, and anything else that hangs, in media walls.
 *
 * A wall TV that is over a media wall's recess goes into it: its back on the
 * back of the recess, centred when it arrives, and the recess is cut to its
 * size. Anywhere else over the media wall, or when the recess can't take it, it
 * hangs on the front, so it is never buried. Pictures, mirrors, clocks and the
 * like go to the back of the alcove, or of a side shelf, wherever they fit, and
 * otherwise on the front. (Things that stand use the shelves: see mediaWallShelving.) Moving or resizing the media wall
 * takes the TV along; sliding the TV off, or taking the media wall away, puts
 * it back on the room's wall. `settleTvWalls` keeps that true after any change.
 */

const r1 = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const isMediaWall = (p: Pick<FurniturePlacement, "category">) => p.category === "mediaWall";
const isTv = (p: Pick<FurniturePlacement, "category">) => p.category === "tv";
const hangs = (p: Pick<FurniturePlacement, "category" | "params">) => isHung(p) && goesInFront(p) && !isTvPanel(p) && !isMediaWall(p);

/** Plaster showing round a TV in its recess, at least. */
const ROUND_TV_CM = 1;
/** How far above or below the recess a TV's middle may be and still be meant for it. */
const NEAR_RECESS_CM = 30;

type Size = Pick<FurniturePlacement, "widthCm" | "heightCm">;

/** The screen size a recess is cut for so that this TV fits, from its real width and height. */
export function recessFor(tv: Size): number {
  const one = tvSize(100, "wall");
  // tvSize is the diagonal's share plus a 2 cm bezel
  return Math.ceil(Math.max((tv.widthCm - 2) / (one.widthCm - 2), (tv.heightCm - 2) / (one.heightCm - 2)) * 100 - 0.1);
}

const fits = (tv: Size, o: Opening) => tv.widthCm <= o.x1 - o.x0 - 2 * ROUND_TV_CM && tv.heightCm <= o.y1 - o.y0 - 2 * ROUND_TV_CM;

const withRecess = (wall: FurniturePlacement, recessInches: number): FurniturePlacement => ({ ...wall, params: { ...wall.params, recessInches } });

/** Is the middle of a TV over the recess? `across` from the media wall's centre, `mid` up from its foot. */
const over = (o: Opening, across: number, mid: number) => across > o.x0 && across < o.x1 && mid > o.y0 - NEAR_RECESS_CM && mid < o.y1 + NEAR_RECESS_CM;

/** The hollow a hanging piece is over, if it fits in it. */
function hollowFor(p: Piece, wall: FurniturePlacement, across: number): Hollow | null {
  const mid = middle(p, wall);
  if (isTv(p)) {
    const alcove = mediaWallHollows(wall).find((h) => h.key === "alcove");
    return alcove && over(alcove, across, mid) && fits(p, alcove) ? alcove : null;
  }
  return mediaWallHollows(wall).find((h) => across > h.x0 && across < h.x1 && mid > h.y0 && mid < h.y1 && fits(p, h)) ?? null;
}

/** The face of a media wall behind a piece `across` from its centre: the sides of a chimney breast are set back. */
const frontBehind = (wall: FurniturePlacement, p: Size, across: number) => mediaFrontAt(wall, across - p.widthCm / 2, across + p.widthCm / 2);

const middle = (tv: Piece, wall: Piece) => tv.elevationCm + tv.heightCm / 2 - wall.elevationCm;

export interface InMediaWall {
  wall: FurniturePlacement;
  /** The alcove or shelf it is in; null when it is on the front. */
  hollow: Hollow | null;
  /** From the room's wall to the back of the TV. */
  depthCm: number;
}

/** The media wall a hanging piece is in or on, if any. */
export function mediaWallBehind(tv: Piece, furniture: FurniturePlacement[]): InMediaWall | null {
  if (!hangs(tv)) return null;
  for (const wall of furniture) {
    if (!isMediaWall(wall)) continue;
    const a = against(wall, tv);
    if (!a) continue;
    const o = hollowFor(tv, wall, a.across);
    if (o && Math.abs(a.back - o.depth) < 0.3) return { wall, hollow: o, depthCm: o.depth };
    const front = frontBehind(wall, tv, a.across);
    if (Math.abs(a.back - front) < 0.3) return { wall, hollow: null, depthCm: front };
  }
  return null;
}

/** The TV in (or on) a media wall. */
export const tvInMediaWall = (wall: Pick<FurniturePlacement, "id">, furniture: FurniturePlacement[]) => furniture.find((f) => isTv(f) && mediaWallBehind(f, furniture)?.wall.id === wall.id) ?? null;

/** The nearest media wall with no other TV in it. */
export function freeMediaWall(tv: Pick<FurniturePlacement, "id" | "xCm" | "zCm">, furniture: FurniturePlacement[]): FurniturePlacement | null {
  const far = (o: FurniturePlacement) => Math.hypot(o.xCm - tv.xCm, o.zCm - tv.zCm);
  return furniture.filter((o) => isMediaWall(o) && (tvInMediaWall(o, furniture)?.id ?? tv.id) === tv.id).sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** How far a piece stands off the room's wall because of the TV panel or media wall behind it. */
export const depthBehind = (p: Piece, furniture: FurniturePlacement[]) => mediaWallBehind(p, furniture)?.depthCm ?? panelDepthBehind(p, furniture);

/** The nearest place to (x, y), for a piece's middle, with all of it inside a hollow. */
function within(p: Size, o: Opening, x: number, y: number): [number, number] {
  const w = p.widthCm / 2 + ROUND_TV_CM;
  const h = p.heightCm / 2 + ROUND_TV_CM;
  return [clamp(x, o.x0 + w, o.x1 - w), clamp(y, o.y0 + h, o.y1 - h)];
}

type At = Pick<FurniturePlacement, "xCm" | "zCm" | "elevationCm">;

/** A spot on a media wall as a place in the room: across from its centre, the TV's back `back` cm off the room's wall, its middle `mid` cm above the media wall's foot. */
function spot(wall: Piece, tv: Piece, across: number, back: number, mid: number): At {
  const f = frame(wall.rotationDeg);
  const out = back - wall.depthCm / 2 + tv.depthCm / 2;
  return { xCm: r1(wall.xCm + f.ax * across + f.nx * out), zCm: r1(wall.zCm + f.az * across + f.nz * out), elevationCm: r1(Math.max(0, wall.elevationCm + mid - tv.heightCm / 2)) };
}

/** Where a hanging piece goes on a media wall it is over, and the media wall with its recess cut to it. Null when it isn't over it. `arriving`: it wasn't in the recess before, or has changed size. */
function seat(tv: FurniturePlacement, wall: FurniturePlacement, arriving: boolean): { at: At; wall: FurniturePlacement } | null {
  const a = against(wall, tv);
  // well in front of it or behind it is somewhere else
  if (!a || a.back < -1.5 || a.back > wall.depthCm + 0.5) return null;
  const mid = middle(tv, wall);
  const front = frontBehind(wall, tv, a.across);
  if (!isTv(tv)) {
    const h = tv.locked ? null : hollowFor(tv, wall, a.across);
    if (!h) return { at: spot(wall, tv, a.across, front, mid), wall };
    const [x, y] = within(tv, h, a.across, mid);
    return { at: spot(wall, tv, x, h.depth, y), wall };
  }
  let o = mediaWallLayout(wall).tv;
  if (o && over(o, a.across, mid)) {
    const cut = withRecess(wall, recessFor(tv));
    const to = mediaWallLayout(cut).tv;
    if (arriving && !wall.locked && wall.params.recessInches !== cut.params.recessInches && to && fits(tv, to)) {
      wall = cut;
      o = to;
    }
    if (fits(tv, o)) {
      const near = within(tv, o, a.across, mid);
      const [x, y] = arriving && !tv.locked ? [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2] : near;
      // a locked TV only goes in if it already lines up
      if (!tv.locked || (Math.abs(near[0] - a.across) < 0.1 && Math.abs(near[1] - mid) < 0.1)) return { at: spot(wall, tv, x, o.depth, y), wall };
    }
  }
  return { at: spot(wall, tv, a.across, front, mid), wall };
}

/** Where a dragged piece goes so it is in front of a TV panel, or in a media wall's recess, rather than buried. */
export function inFrontOfWalls<T extends { xCm: number; zCm: number; elevationCm: number }>(p: FurniturePlacement, at: T, furniture: FurniturePlacement[]): T {
  const out = inFrontOfPanels(p, at, furniture);
  if (!hangs(p)) return out;
  const was = furniture.find((f) => f.id === p.id);
  const from = was && mediaWallBehind(was, furniture);
  for (const wall of furniture) {
    if (!isMediaWall(wall)) continue;
    const s = seat({ ...p, ...out }, wall, !(from?.hollow && from.wall.id === wall.id));
    if (s) return { ...out, ...s.at };
  }
  return out;
}

const differs = (a: At, b: At) => Math.abs(a.xCm - b.xCm) > 0.05 || Math.abs(a.zCm - b.zCm) > 0.05 || Math.abs(a.elevationCm - b.elevationCm) > 0.05;

/** Everything about a media wall that decides where its TV goes. */
const shapeOf = (w: FurniturePlacement) => JSON.stringify([w.xCm, w.zCm, w.rotationDeg, w.elevationCm, w.widthCm, w.heightCm, w.depthCm, mediaWallLayout(w)]);
const poseOf = (t: FurniturePlacement) => JSON.stringify([t.xCm, t.zCm, t.rotationDeg, t.elevationCm, t.widthCm, t.heightCm, t.depthCm]);

function settleMediaWalls(before: FurniturePlacement[], after: FurniturePlacement[], move: Move): FurniturePlacement[] {
  if (before === after || !(before.some(isMediaWall) || after.some(isMediaWall))) return after;
  const walls = (all: FurniturePlacement[]) => all.filter(isMediaWall).map(shapeOf).join();
  const wallsChanged = walls(before) !== walls(after);
  let out = after;
  for (const { id } of after.filter(hangs)) {
    let tv = out.find((f) => f.id === id)!;
    const prev = before.find((f) => f.id === id);
    const moved = !prev || !hangs(prev) || poseOf(prev) !== poseOf(tv);
    // leave things alone that this change has nothing to do with
    if (!moved && !wallsChanged) continue;
    const was = prev ? mediaWallBehind(prev, before) : null;
    const now = was && out.find((f) => f.id === was.wall.id);
    if (prev && was && now && !moved && !tv.locked) {
      // the media wall moved or changed shape: what hangs there keeps its place in its hollow, or on the front
      const a = against(was.wall, prev)!;
      const h0 = was.hollow;
      const h1 = h0 && mediaWallHollows(now).find((h) => h.key === h0.key);
      const by = (k: "x" | "y") => (h0 && h1 ? (h1[`${k}0`] + h1[`${k}1`] - h0[`${k}0`] - h0[`${k}1`]) / 2 : 0);
      const at = spot(now, tv, a.across + by("x"), h1 ? h1.depth : frontBehind(now, tv, a.across + by("x")), middle(prev, was.wall) + by("y"));
      tv = { ...tv, ...at, rotationDeg: r1((((tv.rotationDeg + now.rotationDeg - was.wall.rotationDeg) % 360) + 360) % 360) };
    } else if (was && sameWay(tv.rotationDeg, was.wall.rotationDeg)) {
      // it is off the media wall unless a recess or front takes it below: back to the room's wall
      const f = frame(was.wall.rotationDeg);
      const back = (tv.xCm - was.wall.xCm) * f.nx + (tv.zCm - was.wall.zCm) * f.nz - tv.depthCm / 2 + was.wall.depthCm / 2;
      if (Math.abs(back - was.depthCm) < 0.3) tv = { ...tv, xCm: r1(tv.xCm - f.nx * was.depthCm), zCm: r1(tv.zCm - f.nz * was.depthCm) };
    }
    const resized = !!prev && (prev.widthCm !== tv.widthCm || prev.heightCm !== tv.heightCm);
    for (const wall of out.filter(isMediaWall)) {
      const s = seat(tv, wall, resized || !(was?.hollow && was.wall.id === wall.id));
      if (!s) continue;
      tv = { ...tv, ...s.at };
      if (s.wall !== wall) out = out.map((f) => (f.id === wall.id ? s.wall : f));
      break;
    }
    const cur = out.find((f) => f.id === id)!;
    if (differs(tv, cur) || tv.rotationDeg !== cur.rotationDeg) out = move(out, id, { xCm: tv.xCm, zCm: tv.zCm, elevationCm: tv.elevationCm, rotationDeg: tv.rotationDeg });
  }
  return out;
}

const plainMove: Move = (all, id, to) => all.map((f) => (f.id === id ? { ...f, ...to } : f));

/** After a change to the furniture: what hangs on TV panels and in media walls goes where it belongs (see settlePanels). */
export const settleTvWalls = (before: FurniturePlacement[], after: FurniturePlacement[], carryId?: string, move: Move = plainMove) =>
  settleMediaWalls(before, settlePanels(before, after, carryId, move), move);

/** The middle of a media wall's recess for a TV of this size (its front, at the recess's usual height, when there is none). */
export function placeInMediaWall(tv: FurniturePlacement, wall: FurniturePlacement): At & Pick<FurniturePlacement, "rotationDeg"> {
  const o = mediaWallLayout(wall).tv ?? mediaWallLayout(withRecess(wall, recessFor(tv))).tv!;
  const aimed = { ...tv, rotationDeg: wall.rotationDeg, ...spot(wall, tv, (o.x0 + o.x1) / 2, 0, (o.y0 + o.y1) / 2) };
  return { ...(seat(aimed, wall, true)?.at ?? aimed), rotationDeg: wall.rotationDeg };
}
