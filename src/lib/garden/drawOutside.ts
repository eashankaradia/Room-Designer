import { sharedWalls } from "../connections";
import { createGarageDoor } from "../defaults";
import { OUTDOORS, wallRound, type Corner } from "../drawRoom";
import { boundsOf, fitAround, isRoomOutline } from "../drawShapes";
import { areaCm2, distToSegment, pointInRoom, shapeFromCorners, wallsOf, type Pt } from "../geometry/shape";
import { withShape } from "../geometry/shapeEdit";
import { houseBounds } from "../house";
import { keepWalls, outlineInHouse, reshapeRoom } from "../reshapeRoom";
import { houseWalls, type HouseWall } from "../sharedDoors";
import type { Boundary, Room, WallId, WallSide } from "../types";
import { boundaryIn, isGarden } from "./boundaries";
import { backed, createGarage, createGarden, DEFAULT_DRIVEWAY, DEFAULT_GARAGE, facing, frontSide, indoors, sideOfHouse } from "./garden";
import { defaultStreet } from "./street";

/**
 * Driveways and garages drawn straight onto the outside of the house plan, in
 * any shape. What the forms ask for is worked out from where they are drawn:
 * which way the garage door faces, and which side the road is on.
 */

export type OutsideKind = "driveway" | "garage";
export const OUTSIDE_NAMES: Record<OutsideKind, string> = { driveway: "Driveway", garage: "Garage" };

/** Smallest a drawn one can be. */
export const MIN_OUTSIDE_CM = { driveway: 100, garage: 200 } as const;

/** Wall round a drawn place. Ground goes right up to the house. */
export const GARAGE_WALL_CM = 12;
export const wallFor = (kind: OutsideKind) => (kind === "garage" ? GARAGE_WALL_CM : 0);

const ALL_SIDES: WallSide[] = ["north", "south", "west", "east"];
const OUT: Record<WallSide, Pt> = { north: { x: 0, z: -1 }, south: { x: 0, z: 1 }, west: { x: -1, z: 0 }, east: { x: 1, z: 0 } };
const dot = (a: Pt, b: Pt) => a.x * b.x + a.z * b.z;

/** The walls facing nearest to this way, and not running along it. */
const wallsFacing = (room: Room, side: WallSide) => houseWalls(room).filter((w) => -dot(w.normal, OUT[side]) > 0.75);

/** The side of a place the road runs past: the furthest out of those facing it, so the road never crosses the place. */
export function roadWall(room: Room, side: WallSide): WallId | null {
  const reach = (w: HouseWall) => dot(w.a, OUT[side]) + (dot(w.dir, OUT[side]) * w.length) / 2;
  return wallsFacing(room, side).sort((a, b) => reach(b) - reach(a) || b.length - a.length)[0]?.id ?? null;
}

/** How much of a wall has house or garage right behind it, cm. */
function covered(room: Room, wall: WallId, rooms: Room[]): number {
  return rooms
    .filter((r) => r.id !== room.id && !isGarden(r) && r.house.level === 0)
    .flatMap((r) => sharedWalls(room, r))
    .filter((s) => s.wall.id === wall)
    .reduce((n, s) => n + s.to - s.from, 0);
}

const houseSides = (room: Room, rooms: Room[]) => new Set(wallsOf(room).filter((w) => covered(room, w.id, rooms) > w.length / 2).map((w) => w.id));

/** Sides a door or road can go on, as the house plan is drawn. */
export const sidesOf = (room: Room): WallSide[] => ALL_SIDES.filter((s) => wallsFacing(room, s).length > 0);

/** The most likely side for the road past a driveway, or for a garage's door. */
function likely(kind: OutsideKind, room: Room, rooms: Room[]): WallSide {
  if (kind === "garage") {
    // straight onto the driveway it's drawn against
    let best: { side: WallSide; along: number } | null = null;
    for (const drive of rooms.filter((r) => r.outside === "driveway"))
      for (const s of sharedWalls(room, drive)) {
        const side = ALL_SIDES.find((x) => -dot(s.wall.normal, OUT[x]) > 0.999);
        if (side && s.to - s.from > (best?.along ?? 100)) best = { side, along: s.to - s.from };
      }
    if (best) return best.side;
  }
  const house = indoors(rooms);
  if (!house.length) return frontSide(rooms);
  const front = frontSide(rooms);
  const b = houseBounds(house);
  const q = { x0: room.house.xCm, z0: room.house.zCm, x1: room.house.xCm + room.lengthCm, z1: room.house.zCm + room.widthCm };
  // a driveway that stops short of the front of the house isn't on that road
  const reaches = { north: q.z0 <= b.z0 + 50, south: q.z1 >= b.z1 - 50, west: q.x0 <= b.x0 + 50, east: q.x1 >= b.x1 - 50 }[front];
  return [...(kind === "garage" || reaches ? [front] : []), sideOfHouse(room, rooms), ...ALL_SIDES].find((s) => wallsFacing(room, s).length && !backed(room, s, rooms)) ?? front;
}

/** The wall a garage's door goes in and where along it: in the middle of the driveway in front, or of the wall. */
function withDoor(garage: Room, side: WallSide, rooms: Room[]): Room {
  const old = garage.features.find((f) => f.type === "door" && f.garage);
  const drives = rooms.filter((r) => r.outside === "driveway");
  const onto = (id: WallId) => drives.flatMap((d) => sharedWalls(garage, d)).filter((s) => s.wall.id === id).sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  const wall = wallsFacing(garage, side).sort((a, b) => {
    const [p, q] = [onto(a.id), onto(b.id)];
    return (q ? q.to - q.from : 0) - (p ? p.to - p.from : 0) || b.length - a.length;
  })[0];
  if (!wall) return garage;
  const door = createGarageDoor(wall.id, { ...garage, features: [] }, old?.type === "door" ? old.garage : undefined);
  const drive = onto(wall.id);
  // a driveway narrower than the garage has the door over it, if it fits
  if (drive && drive.to - drive.from >= 200) {
    door.widthCm = Math.min(door.widthCm, Math.floor(drive.to - drive.from));
    door.offsetCm = Math.round((drive.from + drive.to - door.widthCm) / 2);
  }
  return { ...garage, features: [...garage.features.filter((f) => f !== old), door] };
}

/** Somewhere in the middle of the floor, whatever its shape. */
function middleOf(room: Room): Pt {
  const walls = wallsOf(room);
  const clear = (p: Pt) => (pointInRoom(room, p) ? Math.min(...walls.map((w) => distToSegment(p, w.a, w.b))) : -1);
  let best = { x: room.lengthCm / 2, z: room.widthCm / 2 };
  let most = clear(best) + 10;
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const p = { x: Math.round((room.lengthCm * i) / 12), z: Math.round((room.widthCm * j) / 12) };
      const c = clear(p);
      if (c > most) [best, most] = [p, c];
    }
  return best;
}

export interface OutsideChoices {
  /** The way the garage door faces, or where the road is; worked out when missing. */
  side?: WallSide;
  /** With the road and pavement. */
  street: boolean;
}

/** A drawn outline as a driveway or garage. `side` is the way its door or road ended up. */
export function outsideFromCorners(kind: OutsideKind, projectId: string, corners: Corner[], rooms: Room[], choices: OutsideChoices): { room: Room; side: WallSide } {
  const b = boundsOf(corners);
  const [w, d] = [b.x1 - b.x0, b.z1 - b.z0];
  const base =
    kind === "garage"
      ? createGarage(projectId, { ...DEFAULT_GARAGE, acrossCm: w, deepCm: d }, rooms)
      : createGarden(projectId, { ...DEFAULT_DRIVEWAY, street: false, lengthCm: w, widthCm: d }, rooms);
  const shaped = withShape(base, shapeFromCorners(corners));
  // its compass was set by the top wall, which a drawn shape names afresh: the wall facing nearest that way takes over
  const compass = base.compass && shaped.shape ? { wall: shaped.shape.wallIds[0], bearingDeg: Math.round((base.compass.bearingDeg + turnOf(shaped, shaped.shape.wallIds[0]) + 360) % 360) } : base.compass;
  const place: Room = { ...shaped, ...(compass && { compass }), house: { xCm: b.x0, zCm: b.z0, rotationDeg: 0, level: 0 } };
  const wanted = choices.side && wallsFacing(place, choices.side).length ? choices.side : undefined;
  const side = wanted ?? likely(kind, place, rooms);
  if (kind === "garage") {
    const at = middleOf(place);
    return { room: withDoor({ ...place, features: [], furniture: place.furniture.map((f) => ({ ...f, xCm: at.x, zCm: at.z })) }, side, rooms), side };
  }
  const road = choices.street ? roadWall(place, side) : null;
  const boundaries = Object.fromEntries([...houseSides(place, rooms)].map((id) => [id, boundaryIn("house")]));
  return { room: { ...place, boundaries, ...(road && { street: defaultStreet(road, true) }) }, side };
}

/** Which way a wall faces out, in degrees clockwise from the plan's top. */
const turnOf = (room: Room, id: WallId) => {
  const w = wallsOf(room).find((x) => x.id === id)!;
  return (Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI;
};

/** A place outside with a new outline: its road stays on the same side, and the sides against the house are the house's wall. */
export function reshapeOutside(room: Room, corners: Corner[], rooms: Room[]): Room {
  const next = reshapeRoom(room, corners);
  if (next === room || !isGarden(room)) return next;
  const was = houseSides(room, rooms);
  const now = houseSides(next, rooms);
  const origin = new Map<WallId, WallId | undefined>();
  const there = outlineInHouse(next);
  for (const n of there) origin.set(n.wall!, corners.find((c) => c.xCm === n.xCm && c.zCm === n.zCm)?.wall);
  const sides = (from: Partial<Record<WallId, Boundary>> | undefined) => {
    const out: Partial<Record<WallId, Boundary>> = {};
    for (const { wall } of there) {
      const old = origin.get(wall!);
      const kept = old ? from?.[old] : undefined;
      if (now.has(wall!) && !(old && was.has(old))) out[wall!] = boundaryIn("house");
      // no longer against the house, so there's no house wall there
      else if (kept && !(kept.style === "house" && old && was.has(old) && !now.has(wall!))) out[wall!] = kept;
    }
    return out;
  };
  const street = room.street;
  const looks = street && facing(room, street.side);
  const wall = street && (there.some((c) => c.wall === street.side) ? street.side : roadWall(next, looks ?? "north"));
  return {
    ...next,
    boundaries: sides(room.boundaries),
    designs: next.designs.map((d, i) => (room.designs[i]?.boundaries ? { ...d, boundaries: sides(room.designs[i].boundaries) } : d)),
    ...(street && wall && { street: { ...street, side: wall } }),
  };
}

/** The garden a driveway or garage is drawn over, cut back to go round it. Null when that would split it or leave little of it. */
export function makeRoomIn(garden: Room, drawn: Room, rooms: Room[]): Room | null {
  if (!isGarden(garden)) return null;
  const old = outlineInHouse(garden);
  const round = fitAround(old, [drawn], OUTDOORS, 0);
  if (!round) return null;
  const next = reshapeOutside(garden, keepWalls(old, round), [...rooms.filter((r) => r.id !== garden.id), drawn]);
  const wall = wallRound(drawn);
  const most = areaCm2(drawn) + wall * 2 * (drawn.lengthCm + drawn.widthCm + 2 * wall);
  return isRoomOutline(round) && areaCm2(garden) - areaCm2(next) <= most + areaCm2(garden) * 0.05 ? next : null;
}
