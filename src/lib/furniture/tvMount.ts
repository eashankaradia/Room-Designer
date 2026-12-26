import type { FurniturePlacement, Room, WallId } from "../types";
import { alongWallOf, nearestWallTo, onWallPos, wallById, wallFacedBy } from "../geometry/wallPlace";
import type { Wall } from "../geometry/shape";
import { tvSize } from "./catalog";
import { bearingTo } from "./swivel";
import { maxTurn, pulledSetting } from "./tvArm";
import { mediaWallBehind, freeMediaWall, placeInMediaWall } from "./mediaWallTv";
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
 * A media wall comes first: the TV goes in its recess. Then a TV panel: the TV is centred across it, at eye level when the
 * panel reaches that far. `over: "unit"` leaves both out;
 * `media` is the media wall to go in, `panel` the TV panel to go on.
 */
export function mountTvOnWall(tv: Tv, room: RoomLike, opts: { wall?: WallId; along?: number; over?: "unit"; media?: string; panel?: string } = {}): TvMountPlan {
  const size = tvSize(tv.params.screenInches ?? 55, tv.params.tvArm ? "arm" : "wall");
  const media = room.furniture.find((o) => o.id === opts.media) ?? (opts.wall || opts.over || opts.panel ? null : freeMediaWall(tv, room.furniture));
  if (media) {
    const params = { ...tv.params, tvMount: "wall" as const };
    return { patch: { ...size, ...placeInMediaWall({ ...tv, ...size, params } as FurniturePlacement, media), params }, note: `In ${media.name}.` };
  }
  const panel = room.furniture.find((o) => o.id === opts.panel) ?? (opts.wall || opts.over ? null : freePanel(tv, room.furniture));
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
  // in front of a media wall it was in, not inside it
  const media = mediaWallBehind(tv as FurniturePlacement, room.furniture);
  const inFront = media?.wall.depthCm ?? 0;
  // step off the wall so the deeper stand stays inside the room
  const wall = tvWall(tv, room);
  const pos = onWall(room, wall, alongWall(tv, wall, room), size.widthCm, size.depthCm + 10 + 2 * inFront);
  return { patch: { ...size, ...pos, elevationCm: 0, params }, note: "Standing on the floor. Add a TV unit to stand it on." };
}

export type TvMountKind = "stand" | "wall" | "arm";
export const tvMountKind = (tv: Pick<Tv, "params">): TvMountKind => (tv.params.tvMount !== "wall" ? "stand" : tv.params.tvArm ? "arm" : "wall");

/**
 * Change what holds a TV up. One already on the wall stays exactly where it is
 * and only swaps its bracket; a pull-out one starts pulled out, so you can see it.
 */
export function mountTvAs(tv: Tv, room: RoomLike, kind: TvMountKind): Partial<FurniturePlacement> {
  if (kind === "stand") return standTv(tv, room).patch;
  const arm = kind === "arm";
  const params = { ...tv.params, tvArm: arm, tvPulled: arm };
  if (tv.params.tvMount !== "wall") return mountTvOnWall({ ...tv, params }, room).patch;
  const depthCm = tvSize(tv.params.screenInches ?? 55, kind).depthCm;
  // its back stays on the wall
  const out = (depthCm - tv.depthCm) / 2;
  const rot = (tv.rotationDeg * Math.PI) / 180;
  return { depthCm, xCm: r1(tv.xCm - Math.sin(rot) * out), zCm: r1(tv.zCm + Math.cos(rot) * out), params };
}

const r1 = (v: number) => Math.round(v * 10) / 10;

const SEATS = ["sofa", "armchair", "bed"];

/** The seat a TV would be turned to: the nearest sofa, else armchair, else bed. */
export function seatToFace(tv: Pick<Tv, "xCm" | "zCm">, room: Pick<Room, "furniture">): FurniturePlacement | null {
  const far = (o: FurniturePlacement) => Math.hypot(o.xCm - tv.xCm, o.zCm - tv.zCm);
  return room.furniture.filter((o) => SEATS.includes(o.category)).sort((a, b) => SEATS.indexOf(a.category) - SEATS.indexOf(b.category) || far(a) - far(b))[0] ?? null;
}

/** How far to turn a pulled-out TV so it faces a piece, as far as its bracket and the wall let it. */
export function turnToFace(tv: FurniturePlacement, target: Pick<FurniturePlacement, "xCm" | "zCm">): number {
  const { outCm } = pulledSetting(tv);
  const rot = (tv.rotationDeg * Math.PI) / 180;
  const ahead = outCm - tv.depthCm / 2;
  const from = { xCm: tv.xCm - Math.sin(rot) * ahead, zCm: tv.zCm + Math.cos(rot) * ahead };
  const by = ((((bearingTo(from, target.xCm, target.zCm) - tv.rotationDeg) % 360) + 540) % 360) - 180;
  const most = maxTurn(tv.widthCm, outCm);
  return Math.round(Math.max(-most, Math.min(most, by)));
}
