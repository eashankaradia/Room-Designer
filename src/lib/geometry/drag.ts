import type { FurniturePlacement, Room, WallSide } from "../types";
import { CATEGORY_META } from "../furniture/catalog";
import { nearestSeat } from "../furniture/people";
import { bounds, footprint, footprintParts, partsOverlap, round, snapPosition, type SnapResult, type Vec2 } from "./furniture";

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
  if (p.category === "lighting") return p.params.lamp === "wall";
  const meta = CATEGORY_META[p.category];
  return !!meta.wallMounted && p.params.mount !== "leaning";
}

/** Pieces that sit on top of another piece when dragged over it. */
export function isTopPiece(p: Pick<FurniturePlacement, "category" | "params">) {
  if (p.category === "tv") return p.params.tvMount !== "wall";
  if (p.category === "lighting") return p.params.lamp === "table";
  return false;
}

const WALL_ROT: Record<WallSide, number> = { north: 0, east: 90, south: 180, west: 270 };

function nearestWall(x: number, z: number, room: Pick<Room, "lengthCm" | "widthCm">): WallSide {
  const d: Record<WallSide, number> = { north: z, south: room.widthCm - z, west: x, east: room.lengthCm - x };
  return (Object.keys(d) as WallSide[]).reduce((a, b) => (d[a] <= d[b] ? a : b));
}

export function dragPlacement(
  p: FurniturePlacement,
  room: Pick<Room, "lengthCm" | "widthCm" | "furniture" | "ceilingHeightCm">,
  x: number,
  z: number,
  opts: { pxToCm: number; free?: boolean },
): DragResult {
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
    return { xCm: round(x), zCm: round(z), guides: [], rotationDeg: p.rotationDeg, elevationCm: 0, params: { ...p.params, pose } };
  }

  if (isTopPiece(p)) {
    const under = pieceUnder({ ...p, xCm: x, zCm: z }, others);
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
      return { xCm: round(nx), zCm: round(nz), guides, rotationDeg: under.rotationDeg, elevationCm: under.elevationCm + under.heightCm };
    }
    const s = snapPosition({ ...p, xCm: x, zCm: z }, room, sameLayer(p, others), pieceTol, wallTol);
    return { ...s, rotationDeg: p.rotationDeg, elevationCm: p.category === "tv" || p.params.lamp === "table" ? 0 : p.elevationCm };
  }

  const s = snapPosition({ ...p, xCm: x, zCm: z }, room, sameLayer(p, others), pieceTol, wallTol);
  return { ...s, rotationDeg: p.rotationDeg, elevationCm: p.elevationCm };
}

const sameLayer = (p: FurniturePlacement, others: FurniturePlacement[]) =>
  others.filter((o) => !CATEGORY_META[o.category].underlay === !CATEGORY_META[p.category].underlay && !isWallPiece(o) && o.category !== "lighting");

/** The tallest piece whose footprint is under the dragged piece's centre. */
function pieceUnder(p: FurniturePlacement, others: FurniturePlacement[]) {
  let best: FurniturePlacement | null = null;
  const dot = [footprint({ xCm: p.xCm, zCm: p.zCm, widthCm: 2, depthCm: 2, rotationDeg: 0 })];
  for (const o of others) {
    if (CATEGORY_META[o.category].underlay || o.category === "lighting" || o.category === "curtains" || isWallPiece(o) || isTopPiece(o)) continue;
    if (o.heightCm > 150) continue;
    if (!partsOverlap(footprintParts(o), dot)) continue;
    if (!best || o.elevationCm + o.heightCm > best.elevationCm + best.heightCm) best = o;
  }
  return best;
}

/** Slide a wall piece along the nearest wall, back flush, facing into the room. */
function slideOnWall(p: FurniturePlacement, room: Pick<Room, "lengthCm" | "widthCm">, others: FurniturePlacement[], x: number, z: number, tol: number): DragResult {
  const wall = nearestWall(x, z, room);
  const along = wall === "north" || wall === "south";
  const len = along ? room.lengthCm : room.widthCm;
  const half = p.widthCm / 2;
  let a = along ? x : z;
  a = p.widthCm >= len ? len / 2 : Math.min(len - half, Math.max(half, a));
  const guides: SnapResult["guides"] = [];
  // line up with things on or near this wall: centres and edges of pieces in front of it, the wall's centre and ends
  const cands: { v: number; at: number }[] = [
    { v: len / 2, at: len / 2 },
    { v: half, at: 0 },
    { v: len - half, at: len },
  ];
  for (const o of others) {
    if (o.category === "curtains") continue;
    const b = bounds(footprintParts(o).flat());
    const dist = wall === "north" ? b.minZ : wall === "south" ? room.widthCm - b.maxZ : wall === "west" ? b.minX : room.lengthCm - b.maxX;
    if (dist > 80) continue;
    const c = along ? (b.minX + b.maxX) / 2 : (b.minZ + b.maxZ) / 2;
    const lo = along ? b.minX : b.minZ;
    const hi = along ? b.maxX : b.maxZ;
    cands.push({ v: c, at: c }, { v: lo + half, at: lo }, { v: hi - half, at: hi });
  }
  let best: { v: number; at: number; d: number } | null = null;
  for (const c of cands) {
    const d = Math.abs(c.v - a);
    if (d <= tol * 1.5 && (!best || d < best.d)) best = { ...c, d };
  }
  if (best) {
    a = best.v;
    const line: [Vec2, Vec2] = along ? [{ x: best.at, z: 0 }, { x: best.at, z: room.widthCm }] : [{ x: 0, z: best.at }, { x: room.lengthCm, z: best.at }];
    guides.push({ a: line[0], b: line[1] });
  }
  const d = p.depthCm / 2;
  const pos =
    wall === "north" ? { xCm: a, zCm: d } : wall === "south" ? { xCm: a, zCm: room.widthCm - d } : wall === "west" ? { xCm: d, zCm: a } : { xCm: room.lengthCm - d, zCm: a };
  return { xCm: round(pos.xCm), zCm: round(pos.zCm), guides, rotationDeg: WALL_ROT[wall], elevationCm: p.elevationCm };
}
