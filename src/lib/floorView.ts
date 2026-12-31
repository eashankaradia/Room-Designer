import { planUpBearing } from "./daylight";
import { placeNextTo, turnY } from "./doorways";
import { houseBounds, houseRect, houseToRoom, isOutside, roomToHouse } from "./house";
import { outsideWallsOf, type WallBack } from "./outsideWalls";
import { isGarden } from "./garden/boundaries";
import { houseWalls } from "./sharedDoors";
import { pointInRoom } from "./geometry/shape";
import type { FurniturePlacement, Room, WallId } from "./types";

/**
 * A whole floor in the room's own 3D view: every room of the floor is drawn round the one that is open. Tapping something
 * in another room opens that room without the view moving, so everything on the floor can be changed in one go.
 */

type Vec = [number, number, number];
type Placed = Pick<Room, "lengthCm" | "widthCm" | "house">;

const sharedIds = (r: Room) => r.features.flatMap((f) => ("sharedId" in f && f.sharedId ? [f.sharedId] : []));

/** Every room on this room's floor, in the order they are saved: a garage counts when it has a door into one of them. Never empty. */
export function floorRooms(room: Room, rooms: Room[]): Room[] {
  if (isGarden(room)) return [room];
  const level = rooms.filter((r) => r.projectId === room.projectId && r.house.level === room.house.level && !isGarden(r));
  const indoors = level.filter((r) => !isOutside(r));
  const doors = new Set(indoors.flatMap(sharedIds));
  const floor = level.filter((r) => !isOutside(r) || sharedIds(r).some((id) => doors.has(id)));
  return floor.some((r) => r.id === room.id) ? floor : [room];
}

/** What is behind every wall of a floor drawn on its own: rooms of the home that aren't drawn hide nothing. */
export function floorBacks(floor: Room[], rooms: Room[]): Map<string, Record<WallId, WallBack>> {
  const drawn = new Set(floor.map((r) => r.id));
  const { level } = floor[0].house;
  const all = outsideWallsOf(rooms.filter((r) => r.projectId === floor[0].projectId && (drawn.has(r.id) || r.house.level !== level || isGarden(r))));
  return new Map(floor.map((r) => [r.id, all.get(r.id)!]));
}

/** Doors with a room of the floor on both sides, so both would draw them. */
export function doorsWithin(floor: Room[]): Set<string> {
  const once = new Set<string>();
  const both = new Set<string>();
  for (const id of floor.flatMap(sharedIds)) (once.has(id) ? both : once).add(id);
  return both;
}

/** Walls further apart than this have a gap between them, not one wall. */
const SAME_WALL_CM = 40;

/** The walls of `next` that stand back to back with a wall of `open`: they'd be in front of the open room whenever they faced you. */
export function wallsAgainst(open: Room, next: Room): Set<WallId> {
  const mine = houseWalls(open);
  return new Set(
    houseWalls(next)
      .filter((w) =>
        mine.some((m) => {
          if (m.normal.x * w.normal.x + m.normal.z * w.normal.z > -0.999) return false;
          const apart = (m.a.x - w.a.x) * m.normal.x + (m.a.z - w.a.z) * m.normal.z;
          if (apart < -5 || apart > SAME_WALL_CM) return false;
          const along = (p: { x: number; z: number }) => (p.x - m.a.x) * m.dir.x + (p.z - m.a.z) * m.dir.z;
          const a = along(w.a);
          const b = along({ x: w.a.x + w.dir.x * w.length, z: w.a.z + w.dir.z * w.length });
          return Math.min(m.length, Math.max(a, b)) - Math.max(0, Math.min(a, b)) > 1;
        }),
      )
      .map((w) => w.id),
  );
}

export interface FloorFrame {
  target: Vec;
  dir: Vec;
  radius: number;
  /** How wide and how deep the floor is on the house plan (metres). */
  span: [number, number];
  /** The compass bearing of the open room's plan "up", the same way for the whole house, so the sun stays put going from room to room. */
  upDeg: number;
}

/** Where a whole floor is looked at from. The same way round whichever of its rooms is open, as on the house plan. */
const LOOK: Record<"orbit" | "dollhouse" | "top", Vec> = {
  orbit: [0.55, 0.9, 0.8],
  // steeper than for one room, to see over the walls between them
  dollhouse: [0.4, 1.35, 0.75],
  top: [0, 1, 0.0001],
};

/** The view of a whole floor, in metres from the middle of the open room. */
export function floorFrame(room: Room, floor: Room[], view: keyof typeof LOOK): FloorFrame {
  const b = houseBounds(floor);
  const own = houseRect(room);
  const at = turnY((b.x0 + b.x1) / 2 - (own.x0 + own.x1) / 2, (b.z0 + b.z1) / 2 - (own.z0 + own.z1) / 2, room.house.rotationDeg);
  const [x, y, z] = LOOK[view];
  const d = turnY(x, z, room.house.rotationDeg);
  const span: [number, number] = [(b.x1 - b.x0) / 100, (b.z1 - b.z0) / 100];
  const oriented = floor.find((r) => r.compass);
  const houseUp = oriented ? planUpBearing(oriented.compass, oriented) - oriented.house.rotationDeg : 0;
  return { target: [at.x / 100, 0, at.z / 100], dir: [d.x, y, d.z], radius: Math.hypot(...span) / 2, span, upDeg: houseUp + room.house.rotationDeg };
}

/* ------------------------- From one room to another ------------------------- */

type Spot = Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">;

/** A point of one room's plan (cm), in the plan of another. */
export function planAcross(from: Placed, to: Placed, p: { x: number; z: number }) {
  const h = roomToHouse(from, p.x, p.z);
  return houseToRoom(to, h.x, h.z);
}

/** A piece's place in one room, in the plan of another: the same spot of the house, facing the same way. */
export function spotAcross<T extends Spot>(from: Placed, to: Placed, p: T): T {
  const at = planAcross(from, to, { x: p.xCm, z: p.zCm });
  const deg = p.rotationDeg + from.house.rotationDeg - to.house.rotationDeg;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { ...p, xCm: r1(at.x), zCm: r1(at.z), rotationDeg: r1(((deg % 360) + 360) % 360) };
}

/** The other room of the floor this point of a room's plan is in, if it has left its own. */
export function roomUnder(room: Room, floor: Room[], p: { x: number; z: number }): Room | null {
  if (pointInRoom(room, p)) return null;
  return floor.find((r) => r.id !== room.id && pointInRoom(r, planAcross(room, r, p))) ?? null;
}

/** Where a room of the floor is drawn from the middle of the open one: metres, and the turn in radians. */
export function drawnAt(open: Room, r: Room): { position: Vec; turn: number } {
  const p = placeNextTo(open, r);
  return { position: [p.x / 100, 0, p.z / 100], turn: (p.turnDeg * Math.PI) / 180 };
}
