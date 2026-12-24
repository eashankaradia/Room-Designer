import type { FurniturePlacement, Room, WallId } from "../types";
import { alongWallOf, nearestWallTo, onWallPos, wallById, wallFacedBy } from "../geometry/wallPlace";
import type { Wall } from "../geometry/shape";
import { tvSize } from "./catalog";
import { freePanel } from "./tvPanel";

/**
 * One-step TV mounting. Every result is only a starting position: the user can
 * still drag the TV anywhere or type exact numbers afterwards.
 */

/** Seated eye level: the screen's centre sits about here when nothing else decides. */
export const SEATED_EYE_CM = 105;
/** Gap between the top of a TV unit and the bottom of a wall-mounted screen. */
export const ABOVE_UNIT_GAP_CM = 15;

type RoomLike = Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture"> & Partial<Pick<Room, "shape" | "wallNames">>;
type Tv = Pick<FurniturePlacement, "id" | "xCm" | "zCm" | "widthCm" | "heightCm" | "depthCm" | "elevationCm" | "rotationDeg" | "params">;

const UNIT_CATEGORIES = new Set(["tvUnit", "sideboard"]);

/** The TV unit (or sideboard) closest to the TV, if the room has one. */
export function nearestUnit(tv: Pick<FurniturePlacement, "id" | "xCm" | "zCm">, room: Pick<Room, "furniture">) {
  let best: FurniturePlacement | null = null;
  let bestD = Infinity;
  for (const o of room.furniture) {
    if (o.id === tv.id || !UNIT_CATEGORIES.has(o.category)) continue;
    const d = Math.hypot(o.xCm - tv.xCm, o.zCm - tv.zCm);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** Which wall a wall-mounted TV is on, from where it is and which way it faces. */
export function tvWall(tv: Pick<FurniturePlacement, "rotationDeg" | "xCm" | "zCm">, room: RoomLike): WallId {
  return wallFacedBy(room, tv).id;
}

function wallOf(room: RoomLike, id: WallId): Wall {
  return wallById(room, id) ?? nearestWallTo(room, room.lengthCm / 2, 0);
}

function onWall(room: RoomLike, wall: WallId, along: number, width: number, depth: number) {
  return onWallPos(wallOf(room, wall), along, width, depth);
}

/** Position of a piece along a wall, from the wall's left corner. */
export const alongWall = (p: Pick<FurniturePlacement, "xCm" | "zCm">, wall: WallId, room: RoomLike) => alongWallOf(wallOf(room, wall), p);

export const wallLengthOf = (room: RoomLike, wall: WallId) => wallOf(room, wall).length;

/** Bottom of the screen so its centre is at `centreCm`, kept between the floor and the ceiling. */
export function elevationForCentre(centreCm: number, heightCm: number, ceilingCm: number) {
  return Math.round(Math.max(0, Math.min(ceilingCm - heightCm - 5, centreCm - heightCm / 2)));
}

export interface TvMountPlan {
  patch: Partial<FurniturePlacement>;
  /** Plain-language note of what was done, for the inspector. */
  note: string;
}

/**
 * Put a TV on the wall in one step. With a TV unit in the room it goes on the
 * wall behind the nearest unit, centred over it, its bottom 15 cm above the
 * unit's top (or higher, so the screen centre is at least at seated eye level).
 * Without one it goes on the nearest wall at seated eye level.
 * A TV panel comes first: the TV is centred across it, at eye level when the
 * panel reaches that far. `over: "unit"` leaves the panels out.
 */
export function mountTvOnWall(tv: Tv, room: RoomLike, opts: { wall?: WallId; along?: number; over?: "unit" } = {}): TvMountPlan {
  const size = tvSize(tv.params.screenInches ?? 55, "wall");
  const panel = opts.wall || opts.over ? null : freePanel(tv, room.furniture);
  const unit = opts.wall || panel ? null : nearestUnit(tv, room);
  let wall: WallId;
  let along: number;
  let elevation: number;
  let note: string;
  if (panel) {
    wall = wallFacedBy(room, panel).id;
    along = alongWall(panel, wall, room);
    // eye level, kept on the panel with a little of it showing above and below
    const lo = panel.elevationCm + 5;
    const hi = panel.elevationCm + panel.heightCm - size.heightCm - 5;
    elevation = hi < lo ? Math.max(0, Math.round((lo + hi) / 2)) : Math.max(lo, Math.min(hi, elevationForCentre(SEATED_EYE_CM, size.heightCm, room.ceilingHeightCm)));
    note = `Centred on ${panel.name}.`;
  } else if (unit) {
    wall = wallFacedBy(room, unit).id;
    along = alongWall(unit, wall, room);
    const top = unit.elevationCm + unit.heightCm;
    elevation = Math.max(top + ABOVE_UNIT_GAP_CM, elevationForCentre(SEATED_EYE_CM, size.heightCm, room.ceilingHeightCm));
    elevation = Math.min(elevation, Math.max(0, room.ceilingHeightCm - size.heightCm - 5));
    note = `Centred over ${unit.name}, ${Math.round(elevation - top)} cm above it.`;
  } else {
    wall = opts.wall ?? nearestWallTo(room, tv.xCm, tv.zCm).id;
    along = opts.along ?? alongWall(tv, wall, room);
    if (opts.wall && opts.along === undefined) along = wallLengthOf(room, wall) / 2;
    elevation = elevationForCentre(SEATED_EYE_CM, size.heightCm, room.ceilingHeightCm);
    note = `Screen centre at ${SEATED_EYE_CM} cm, seated eye level.`;
  }
  const pos = onWall(room, wall, along, size.widthCm, size.depthCm);
  return {
    patch: { ...size, ...pos, elevationCm: elevation, params: { ...tv.params, tvMount: "wall" } },
    note,
  };
}

/** Move a wall-mounted TV to another wall (centred) or along its wall, keeping its height. */
export function moveTvAlongWall(tv: Tv, room: RoomLike, wall: WallId, along?: number): Partial<FurniturePlacement> {
  const a = along ?? (wall === tvWall(tv, room) ? alongWall(tv, wall, room) : wallLengthOf(room, wall) / 2);
  return onWall(room, wall, a, tv.widthCm, tv.depthCm);
}

/** Put a TV back on its stand: on top of the nearest unit if there is one, otherwise on the floor where it is. */
export function standTv(tv: Tv, room: RoomLike): TvMountPlan {
  const size = tvSize(tv.params.screenInches ?? 55, "stand");
  const unit = nearestUnit(tv, room);
  const params = { ...tv.params, tvMount: "stand" as const };
  if (unit) {
    return {
      patch: { ...size, xCm: unit.xCm, zCm: unit.zCm, rotationDeg: unit.rotationDeg, elevationCm: unit.elevationCm + unit.heightCm, params },
      note: `Standing on ${unit.name}.`,
    };
  }
  // step off the wall so the deeper stand stays inside the room
  const wall = tvWall(tv, room);
  const pos = onWall(room, wall, alongWall(tv, wall, room), size.widthCm, size.depthCm + 10);
  return { patch: { ...size, ...pos, elevationCm: 0, params }, note: "Standing on the floor. Add a TV unit to stand it on." };
}
