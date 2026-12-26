import { createFeature } from "./defaults";
import { isGarden } from "./garden/boundaries";
import type { Pt } from "./geometry/shape";
import { isOutside, levelName, overlappingRooms } from "./house";
import { houseWalls, isShareable, otherSide, type HouseWall } from "./sharedDoors";
import type { ArchitecturalFeature, DoorFeature, Room, WallId } from "./types";

/**
 * How the rooms on a floor join up: which doors link which rooms, and what
 * stands in the way of walking from any room to any other. Nothing here
 * changes a room; the fixes are worked out for someone to say yes to.
 */

/** Narrowest stretch of wall worth putting a door in. */
const MIN_DOOR_CM = 60;
/** Clear wall left between a new door and whatever is next to it. */
const DOOR_MARGIN_CM = 5;
/** Rooms further apart than this aren't meant to be touching. */
const NEARLY_CM = 100;
/** How much further apart than their wall two rooms can be and still share it (as in sharedDoors.ts). */
const SHARE_SLACK_CM = 3;

const dot = (a: Pt, b: Pt) => a.x * b.x + a.z * b.z;

export interface Facing {
  wall: HouseWall;
  otherWall: HouseWall;
  /** The stretch of `wall` that has the other wall behind it. */
  from: number;
  to: number;
  /** Between the two inside faces. */
  gap: number;
}

/** The walls of two rooms that face each other across no more than `within` cm. */
export function facingWalls(room: Room, other: Room, within: number): Facing[] {
  const out: Facing[] = [];
  const others = houseWalls(other);
  for (const wall of houseWalls(room))
    for (const otherWall of others) {
      if (dot(wall.normal, otherWall.normal) > -0.999) continue;
      const away = { x: otherWall.a.x - wall.a.x, z: otherWall.a.z - wall.a.z };
      const gap = -dot(away, wall.normal);
      if (gap < 0.5 || gap > within) continue;
      // the other wall runs the opposite way
      const end = dot(away, wall.dir);
      const from = Math.max(0, end - otherWall.length);
      const to = Math.min(wall.length, end);
      if (to - from > 1) out.push({ wall, otherWall, from, to, gap });
    }
  return out;
}

const shareWithin = (a: Room, b: Room) => Math.max(a.wallThicknessCm, b.wallThicknessCm) + SHARE_SLACK_CM;

/** The walls two rooms share. */
export const sharedWalls = (room: Room, other: Room) => facingWalls(room, other, shareWithin(room, other));

/** Where a door from one room into another could go: the longest clear stretch of a wall they share, near its end. */
export function doorSpot(room: Room, other: Room): { wall: WallId; offsetCm: number; widthCm: number } | null {
  let best: { wall: WallId; offsetCm: number; widthCm: number; clear: number } | null = null;
  for (const s of sharedWalls(room, other)) {
    const end = dot({ x: s.otherWall.a.x - s.wall.a.x, z: s.otherWall.a.z - s.wall.a.z }, s.wall.dir);
    const taken = [
      ...room.features.filter((f) => f.wall === s.wall.id && f.type !== "socket").map((f) => [f.offsetCm, f.offsetCm + f.widthCm]),
      ...other.features.filter((f) => f.wall === s.otherWall.id && f.type !== "socket").map((f) => [end - f.offsetCm - f.widthCm, end - f.offsetCm]),
    ].sort((a, b) => a[0] - b[0]);
    let at = s.from;
    for (const [from, to] of [...taken, [s.to + DOOR_MARGIN_CM, Infinity]]) {
      const clear = from - DOOR_MARGIN_CM - at;
      const widthCm = Math.min(76, Math.floor(clear));
      if (widthCm >= MIN_DOOR_CM && (!best || clear > best.clear)) best = { wall: s.wall.id, offsetCm: Math.round((at + Math.min(10, clear - widthCm)) * 10) / 10, widthCm, clear };
      at = Math.max(at, to + DOOR_MARGIN_CM);
    }
  }
  return best && { wall: best.wall, offsetCm: best.offsetCm, widthCm: best.widthCm };
}

/** A new door from one room into another, or null when there's no clear wall between them for one. */
export function doorBetween(room: Room, other: Room): DoorFeature | null {
  const spot = doorSpot(room, other);
  if (!spot) return null;
  const door = { ...createFeature("door", spot.wall, room), ...spot } as DoorFeature;
  return otherSide(room, door, [other]) ? door : null;
}

export interface Link {
  id: string;
  a: string;
  b: string;
  /** The ends of the door in the wall of room `a`, in the house. */
  from: Pt;
  to: Pt;
}

const inHouse = (room: Room, f: ArchitecturalFeature): [Pt, Pt] | null => {
  const w = houseWalls(room).find((x) => x.id === f.wall);
  if (!w) return null;
  const at = (u: number) => ({ x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u });
  return [at(f.offsetCm), at(f.offsetCm + f.widthCm)];
};

/** Every door between two of these rooms. */
export function linksBetween(rooms: Room[]): Link[] {
  const first = new Map<string, { room: Room; f: ArchitecturalFeature }>();
  const links: Link[] = [];
  for (const room of rooms)
    for (const f of room.features) {
      if (!f.sharedId || !isShareable(f)) continue;
      const seen = first.get(f.sharedId);
      if (!seen) first.set(f.sharedId, { room, f });
      else if (seen.room.id !== room.id) {
        const ends = inHouse(seen.room, seen.f);
        if (ends) links.push({ id: f.sharedId, a: seen.room.id, b: room.id, from: ends[0], to: ends[1] });
      }
    }
  return links;
}

export interface DoorOffer {
  room: Room;
  other: Room;
}

export interface CutOff {
  rooms: Room[];
  /** Rooms next to it a door could open into. */
  doors: DoorOffer[];
  /** The nearest room, when it isn't quite touching. `to` is where the cut-off room would go to meet it, if nothing is in the way. */
  gap?: { room: Room; other: Room; cm: number; to?: { xCm: number; zCm: number } };
}

export interface FloorConnections {
  links: Link[];
  /** Rooms you can't walk to from the rest of the floor. */
  cutOff: CutOff[];
  /** Doors that open onto neither a room nor, as far as we know, the outside. */
  loose: { room: Room; door: DoorFeature }[];
  /** The two floors with no stairs between them. */
  noStairs: { from: string; to: string } | null;
}

const isHall = (r: Room) => /\b(hall|hallway|landing|corridor|passage|entrance)\b/i.test(r.name);
/** The best room to open a door into: a hall or landing, otherwise the one with most wall in common. */
export function bestNeighbour(room: Room, others: Room[]): Room | undefined {
  const common = (o: Room) => sharedWalls(room, o).reduce((n, s) => n + s.to - s.from, 0);
  return [...others].sort((a, b) => Number(isHall(b)) - Number(isHall(a)) || common(b) - common(a))[0];
}

/** How far a room has to go to share a wall with another it nearly touches. */
function nearlyTouching(room: Room, others: Room[], floor: Room[], canMove: boolean): CutOff["gap"] {
  let best: { other: Room; s: Facing; over: number } | null = null;
  for (const other of others)
    for (const s of facingWalls(room, other, NEARLY_CM)) {
      const over = s.gap - Math.max(room.wallThicknessCm, other.wallThicknessCm);
      if (over > SHARE_SLACK_CM && s.to - s.from >= MIN_DOOR_CM && (!best || over < best.over)) best = { other, s, over };
    }
  if (!best) return undefined;
  const { other, s, over } = best;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const to = { xCm: r1(room.house.xCm - s.wall.normal.x * over), zCm: r1(room.house.zCm - s.wall.normal.z * over) };
  const there = { ...room, house: { ...room.house, ...to } };
  const clashes = overlappingRooms([there, ...floor.filter((r) => r.id !== room.id)]).some((pair) => pair.some((r) => r.id === room.id));
  return { room, other, cm: r1(over), ...(canMove && !clashes ? { to } : {}) };
}

/** How the rooms on one floor of a home join up. */
export function floorConnections(home: Room[], level: number): FloorConnections {
  const floor = home.filter((r) => !isGarden(r) && r.house.level === level);
  const links = linksBetween(floor);
  // rooms you can walk between, as groups
  const group = new Map(floor.map((r) => [r.id, r.id]));
  for (const l of links) {
    const [keep, gone] = [group.get(l.a)!, group.get(l.b)!];
    if (keep !== gone) for (const [id, g] of group) if (g === gone) group.set(id, keep);
  }
  const groups = [...new Set(group.values())]
    .map((g) => floor.filter((r) => group.get(r.id) === g))
    // a garage is often reached from the drive, so it needn't join the house
    .filter((g) => g.some((r) => !isOutside(r)))
    .sort((a, b) => b.length - a.length || Number(b.some(isHall)) - Number(a.some(isHall)));
  const cutOff = groups.slice(1).map((rooms): CutOff => {
    const rest = floor.filter((r) => !rooms.includes(r));
    const doors = rooms.flatMap((room) => rest.filter((other) => doorBetween(room, other)).map((other) => ({ room, other })));
    doors.sort((a, b) => Number(isHall(b.other)) - Number(isHall(a.other)));
    const gap = doors.length ? undefined : rooms.map((r) => nearlyTouching(r, rest, floor, rooms.length === 1)).filter((g) => !!g).sort((a, b) => a.cm - b.cm)[0];
    return { rooms, doors, gap };
  });
  const loose = floor.filter((r) => !isOutside(r)).flatMap((room) => room.features.flatMap((f) => (f.type === "door" && !f.sharedId && !f.leadsOutside && !f.garage ? [{ room, door: f }] : [])));

  // stairs stand on the lower of the two floors
  const towards = level > 0 ? level - 1 : level + 1;
  const lower = Math.min(level, towards);
  const has = (l: number) => home.some((r) => !isOutside(r) && r.house.level === l);
  const stairs = home.some((r) => !isOutside(r) && r.house.level === lower && r.furniture.some((f) => f.category === "staircase"));
  const noStairs = level !== 0 && has(level) && has(towards) && !stairs ? { from: levelName(lower), to: levelName(lower + 1) } : null;
  return { links, cutOff, loose, noStairs };
}
