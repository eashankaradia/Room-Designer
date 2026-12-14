import type { FurniturePlacement, Room, WallSide } from "../types";
import { againstNearestWall } from "../geometry/furniture";
import { tvSize } from "./catalog";

/**
 * One-step TV mounting. Every result is only a starting position: the user can
 * still drag the TV anywhere or type exact numbers afterwards.
 */

/** Seated eye level: the screen's centre sits about here when nothing else decides. */
export const SEATED_EYE_CM = 105;
/** Gap between the top of a TV unit and the bottom of a wall-mounted screen. */
export const ABOVE_UNIT_GAP_CM = 15;

type RoomLike = Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture">;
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

export const wallLengthOf = (room: Pick<Room, "lengthCm" | "widthCm">, wall: WallSide) => (wall === "north" || wall === "south" ? room.lengthCm : room.widthCm);

/** Which wall a wall-mounted TV is on, from its rotation. */
export function tvWall(tv: Pick<FurniturePlacement, "rotationDeg">): WallSide {
  const r = (((Math.round(tv.rotationDeg / 90) * 90) % 360) + 360) % 360;
  return r === 0 ? "north" : r === 90 ? "east" : r === 180 ? "south" : "west";
}

/** Position along a wall, in cm from its west (north/south walls) or north (east/west walls) end. */
export const alongWall = (p: Pick<FurniturePlacement, "xCm" | "zCm">, wall: WallSide) => (wall === "north" || wall === "south" ? p.xCm : p.zCm);

function onWall(room: RoomLike, wall: WallSide, along: number, width: number, depth: number) {
  const len = wallLengthOf(room, wall);
  const a = width >= len ? len / 2 : Math.min(len - width / 2, Math.max(width / 2, along));
  const half = depth / 2;
  switch (wall) {
    case "north":
      return { xCm: a, zCm: half, rotationDeg: 0 };
    case "south":
      return { xCm: a, zCm: room.widthCm - half, rotationDeg: 180 };
    case "west":
      return { xCm: half, zCm: a, rotationDeg: 270 };
    case "east":
      return { xCm: room.lengthCm - half, zCm: a, rotationDeg: 90 };
  }
}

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
 */
export function mountTvOnWall(tv: Tv, room: RoomLike, opts: { wall?: WallSide; along?: number } = {}): TvMountPlan {
  const size = tvSize(tv.params.screenInches ?? 55, "wall");
  const unit = opts.wall ? null : nearestUnit(tv, room);
  let wall: WallSide;
  let along: number;
  let elevation: number;
  let note: string;
  if (unit) {
    wall = againstNearestWall(unit, room).wall;
    along = alongWall(unit, wall);
    const top = unit.elevationCm + unit.heightCm;
    elevation = Math.max(top + ABOVE_UNIT_GAP_CM, elevationForCentre(SEATED_EYE_CM, size.heightCm, room.ceilingHeightCm));
    elevation = Math.min(elevation, Math.max(0, room.ceilingHeightCm - size.heightCm - 5));
    note = `Centred over ${unit.name}, ${Math.round(elevation - top)} cm above it.`;
  } else {
    wall = opts.wall ?? againstNearestWall({ ...tv, depthCm: size.depthCm } as FurniturePlacement, room).wall;
    along = opts.along ?? alongWall(tv, wall);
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
export function moveTvAlongWall(tv: Tv, room: RoomLike, wall: WallSide, along?: number): Partial<FurniturePlacement> {
  const a = along ?? (wall === tvWall(tv) ? alongWall(tv, wall) : wallLengthOf(room, wall) / 2);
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
  const wall = tvWall(tv);
  const pos = onWall(room, wall, alongWall(tv, wall), size.widthCm, size.depthCm + 10);
  return { patch: { ...size, ...pos, elevationCm: 0, params }, note: "Standing on the floor. Add a TV unit to stand it on." };
}
