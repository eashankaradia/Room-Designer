import type { FurniturePlacement, Room } from "../types";
import { distToSegment, wallsOf, type ShapeRoom } from "./shape";
import { facingRotation, nearestWallTo } from "./wallPlace";
import { CATEGORY_META } from "../furniture/catalog";
import { baseUnder, groundUnder } from "../garden/ground";
import { hangsOnFence, isOverhead } from "../garden/items";
import { WALL_LAMPS } from "../garden/lamps";
import { withSills } from "../windowAlcove";
import { nearestSeat } from "../furniture/people";
import { inFrontOfWalls } from "../furniture/mediaWallTv";
import { needsSupport, restHeight } from "./rest";
import { isShelving } from "../furniture/shelving";
import { onAShelf, shelfHeightFor } from "./shelves";
import { holdsThings, footprint, footprintParts, isAccessory, partsOverlap, round, snapPosition, surfaceHeight, type SnapResult } from "./furniture";

/**
 * Where a piece goes while it is dragged (3D view and plan share this).
 *
 * - Wall pieces (wall TVs, mirrors, cabinets, wall lights, curtains) slide
 *   along the nearest wall, facing into the room, and line up with the centre
 *   of whatever stands against that wall (a TV over its unit).
 * - Pieces that stand on others (a TV on its stand, a table lamp) climb onto
 *   the top of the piece under them and centre on it when close.
 * - Everything else snaps its edges to the walls (from further away) and its
 *   edges and centre lines to other pieces.
 *
 * Distances are in cm; `pxToCm` converts the snap distances from screen pixels
 * so snapping feels the same at any zoom. Nothing here changes a piece's size.
 */
export interface DragResult extends SnapResult {
  rotationDeg: number;
  elevationCm: number;
  /** Set when dragging changes how the piece is set up (a person sits down or stands up). */
  params?: FurniturePlacement["params"];
}

/** Thresholds in screen pixels. */
const WALL_PX = 22;
const PIECE_PX = 12;

export function isWallPiece(p: Pick<FurniturePlacement, "category" | "params">) {
  if (p.category === "tv") return p.params.tvMount === "wall";
  if (p.category === "lighting") return p.params.lamp === "wall" || p.params.lamp === "picture" || WALL_LAMPS.has(p.params.lamp ?? "");
  if (hangsOnFence(p) || p.params.mount === "wall") return true;
  const meta = CATEGORY_META[p.category];
  return !!meta.wallMounted && p.params.mount !== "leaning";
}

/** Pieces that sit on top of another piece when dragged over it. */
export function isTopPiece(p: Pick<FurniturePlacement, "category" | "params" | "heightCm">) {
  if (p.category === "tv") return p.params.tvMount !== "wall";
  return isAccessory(p);
}


type DragRoom = Pick<Room, "lengthCm" | "widthCm" | "furniture" | "ceilingHeightCm"> & Partial<Pick<Room, "shape" | "features">>;

/**
 * `floating` (Settings > Let things float) leaves the height as it was; without
 * it the piece comes to rest on whatever is under it where it is dropped (see
 * rest.ts): small things climb onto what they are dragged over, everything
 * else stays on what it stands on or drops down to the floor.
 */
export function dragPlacement(p: FurniturePlacement, room: DragRoom, x: number, z: number, opts: { pxToCm: number; free?: boolean; floating?: boolean }): DragResult {
  const all = withSills(room);
  const r0 = dragFree(p, all === room.furniture ? room : { ...room, furniture: all }, x, z, opts);
  // against a wall with a TV panel on it, a piece goes in front of the panel; a TV goes in a media wall's recess
  const r = opts.free ? r0 : inFrontOfWalls({ ...p, rotationDeg: r0.rotationDeg, elevationCm: r0.elevationCm }, r0, room.furniture);
  if (opts.floating !== false || !needsSupport(p) || p.category === "person") return r;
  const others = all.filter((o) => o.id !== p.id);
  return { ...r, elevationCm: restHeight({ ...p, xCm: r.xCm, zCm: r.zCm, rotationDeg: r.rotationDeg, elevationCm: r.elevationCm }, others, { climb: isTopPiece(p) }) };
}

function dragFree(p: FurniturePlacement, room: DragRoom, x: number, z: number, opts: { pxToCm: number; free?: boolean }): DragResult {
  const others = room.furniture.filter((o) => o.id !== p.id);
  if (opts.free) return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: p.elevationCm };
  const wallTol = Math.max(12, WALL_PX * opts.pxToCm);
  const pieceTol = Math.max(5, PIECE_PX * opts.pxToCm);

  if (isWallPiece(p)) return slideOnWall(p, room, others, x, z, pieceTol);

  if (p.category === "person") {
    // drop a person onto a seat and they sit down on it; drag them off and they stand up
    const seat = nearestSeat(room, x, z, Math.max(35, 30 * opts.pxToCm), p.id);
    if (seat && p.params.pose !== "walk") {
      return { xCm: round(seat.xCm), zCm: round(seat.zCm), guides: [], rotationDeg: seat.rotationDeg, elevationCm: 0, params: { ...p.params, pose: "sit", sitCm: Math.round(seat.seatCm) } };
    }
    const pose = p.params.pose === "sit" ? "stand" : p.params.pose;
    return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: groundUnder({ id: p.id, xCm: x, zCm: z }, others), params: { ...p.params, pose } };
  }

  if (isTopPiece(p)) {
    const at = { ...p, xCm: x, zCm: z };
    // moved along the shelves it is already on, it stays on them, whatever stands below
    const along = others.some((o) => onAShelf(p, o)) ? shelfHeightFor(at, others, { climb: false }) : null;
    const under = along === null ? pieceUnder(at, others) : null;
    const shelf = along ?? (under ? null : shelfHeightFor(at, others, { climb: true }));
    if (shelf !== null) return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: round(shelf) };
    if (under) {
      const guides: SnapResult["guides"] = [];
      let nx = x;
      let nz = z;
      // centre on the unit when close, in either direction
      if (Math.abs(x - under.xCm) <= pieceTol * 2) {
        nx = under.xCm;
        guides.push({ a: { x: nx, z: under.zCm - under.depthCm / 2 }, b: { x: nx, z: under.zCm + under.depthCm / 2 } });
      }
      if (Math.abs(z - under.zCm) <= pieceTol * 2) {
        nz = under.zCm;
        guides.push({ a: { x: under.xCm - under.widthCm / 2, z: nz }, b: { x: under.xCm + under.widthCm / 2, z: nz } });
      }
      // accessories go where you drop them (a cushion in a sofa corner); a TV centres on its unit
      if (p.category !== "tv") {
        nx = x;
        nz = z;
        guides.length = 0;
      }
      return { xCm: round(nx), zCm: round(nz), guides, rotationDeg: p.category === "tv" ? under.rotationDeg : p.rotationDeg, elevationCm: under.elevationCm + surfaceHeight(under) };
    }
    if (p.category !== "tv") return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: 0 };
    const s = snapPosition({ ...p, xCm: x, zCm: z }, room, sameLayer(p, others), pieceTol, wallTol);
    return { ...s, rotationDeg: p.rotationDeg, elevationCm: 0 };
  }

  // a stool, a box, a bedside table: along the shelf it is on, or into a bookcase or media wall it fits in.
  // It isn't lifted onto a wall shelf it only passes under: "Put on" does that.
  if (needsSupport(p)) {
    const at = { ...p, xCm: x, zCm: z };
    const on = others.some((o) => onAShelf(p, o));
    const shelf = shelfHeightFor(at, on ? others : others.filter((o) => !isWallPiece(o)), { climb: !on, whole: true });
    if (shelf !== null) return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: round(shelf, 0.1) };
  }

  const s = snapPosition({ ...p, xCm: x, zCm: z }, room, sameLayer(p, others), pieceTol, wallTol);
  // a patio laid on a terrace or in a hollow stays on the ground as it is dragged about
  const laid = p.category === "gardenArea" && Math.abs(p.elevationCm - baseUnder(p, others)) < 0.6;
  return { ...s, rotationDeg: p.rotationDeg, elevationCm: laid ? baseUnder({ ...p, xCm: s.xCm, zCm: s.zCm }, others) : p.elevationCm };
}

const sameLayer = (p: FurniturePlacement, others: FurniturePlacement[]) =>
  others.filter((o) => !CATEGORY_META[o.category].underlay === !CATEGORY_META[p.category].underlay && !isWallPiece(o) && !isOverhead(o) && o.category !== "lighting");

/** The tallest piece whose footprint is under the dragged piece's centre. */
function pieceUnder(p: FurniturePlacement, others: FurniturePlacement[]) {
  let best: FurniturePlacement | null = null;
  const dot = [footprint({ xCm: p.xCm, zCm: p.zCm, widthCm: 2, depthCm: 2, rotationDeg: 0 })];
  for (const o of others) {
    if (CATEGORY_META[o.category].underlay || o.category === "lighting" || o.category === "curtains" || isWallPiece(o) || isShelving(o) || isTopPiece(o) || !holdsThings(o)) continue;
    if (o.heightCm > 150) continue;
    if (!partsOverlap(footprintParts(o), dot)) continue;
    if (!best || o.elevationCm + o.heightCm > best.elevationCm + best.heightCm) best = o;
  }
  return best;
}

/** Slide a wall piece along the nearest wall, back flush, facing into the room. */
function slideOnWall(p: FurniturePlacement, room: ShapeRoom, others: FurniturePlacement[], x: number, z: number, tol: number): DragResult {
  const w = nearestWallTo(room, x, z);
  const len = w.length;
  const half = p.widthCm / 2;
  let a = (x - w.a.x) * w.dir.x + (z - w.a.z) * w.dir.z;
  a = p.widthCm >= len ? len / 2 : Math.min(len - half, Math.max(half, a));
  const guides: SnapResult["guides"] = [];
  const at = (u: number) => ({ x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u });
  // line up with things on or near this wall: centres and edges of pieces in front of it, the wall's centre and ends
  const cands: { v: number; at: number }[] = [
    { v: len / 2, at: len / 2 },
    { v: half, at: 0 },
    { v: len - half, at: len },
  ];
  for (const o of others) {
    if (o.category === "curtains") continue;
    const pts = footprintParts(o).flat();
    const dist = Math.min(...pts.map((q) => distToSegment(q, w.a, w.b)));
    if (dist > 80) continue;
    const us = pts.map((q) => (q.x - w.a.x) * w.dir.x + (q.z - w.a.z) * w.dir.z);
    const lo = Math.min(...us);
    const hi = Math.max(...us);
    const c = (lo + hi) / 2;
    cands.push({ v: c, at: c }, { v: lo + half, at: lo }, { v: hi - half, at: hi });
  }
  let best: { v: number; at: number; d: number } | null = null;
  for (const c of cands) {
    const d = Math.abs(c.v - a);
    if (d <= tol * 1.5 && (!best || d < best.d)) best = { ...c, d };
  }
  if (best) {
    a = best.v;
    // a guide straight out from the wall into the room
    const reach = Math.min(300, Math.max(...wallsOf(room).map((o) => o.length)));
    const base = at(best.at);
    guides.push({ a: base, b: { x: base.x + w.normal.x * reach, z: base.z + w.normal.z * reach } });
  }
  // corner shelves go into whichever end of the wall is nearer, rounded side out
  let params: FurniturePlacement["params"] | undefined;
  if (p.category === "shelf" && p.params.shelf === "corner") {
    const right = a > len / 2;
    a = right ? len - half : half;
    params = { ...p.params, corner: right ? "right" : "left" };
    guides.length = 0;
  }
  const d = p.depthCm / 2;
  const pos = at(a);
  return { xCm: round(pos.x + w.normal.x * d), zCm: round(pos.z + w.normal.z * d), guides, rotationDeg: facingRotation(w), elevationCm: p.elevationCm, ...(params ? { params } : {}) };
}
