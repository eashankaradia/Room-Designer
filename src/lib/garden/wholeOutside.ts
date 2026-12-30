import type { Room } from "../types";
import { placeNextTo, turnY } from "../doorways";
import { houseBounds, houseRect, storeyHeights } from "../house";
import { isGarden } from "./boundaries";
import { houseInRoom } from "./outside";

/**
 * Everything outside as one place in the 3D view: the house and every garden, front garden and driveway of the home,
 * drawn round the place that is open. Tapping something in another place opens that one without the view moving.
 */

type Vec = [number, number, number];
type Placed = Pick<Room, "lengthCm" | "widthCm" | "house">;

/** Every outdoor place of the home, this one first. */
export function placesOutside(place: Room, rooms: Room[]): Room[] {
  return [place, ...rooms.filter((r) => r.id !== place.id && r.projectId === place.projectId && isGarden(r))];
}

/** Is there more of the outside to show than this place: a house, or another place? */
export const hasMoreOutside = (place: Room, rooms: Room[]) => rooms.some((r) => r.id !== place.id && r.projectId === place.projectId && r.house.level >= 0);

/** A point in the 3D scene of one place, in the scene of another (both in metres from the place's middle). */
export function pointAcross(from: Placed, to: Placed, [x, y, z]: Vec): Vec {
  const at = placeNextTo(from, to);
  const p = turnY(x - at.x / 100, z - at.z / 100, -at.turnDeg);
  return [p.x, y, p.z];
}

/** A point of the house plan (metres), in the 3D scene of a place. */
export function pointFromHouse(to: Placed, [x, y, z]: Vec): Vec {
  const at = houseInRoom(to);
  const p = turnY(x * 100, z * 100, at.turnDeg);
  return [(p.x + at.x - to.lengthCm / 2) / 100, y, (p.z + at.z - to.widthCm / 2) / 100];
}

/** How far the camera stands off to one side of straight on, and how high it looks from (rise over run). */
const ASIDE_DEG = 32;
const RISE = 0.55;

/**
 * Where to look at everything outside from: the middle of it all, from this place's own side of the house so the house
 * isn't in front of it. In metres from the middle of the place; `radius` holds all of it.
 */
export function wholeView(place: Room, rooms: Room[]): { target: Vec; dir: Vec; radius: number } {
  const home = rooms.filter((r) => r.projectId === place.projectId && r.house.level >= 0);
  const indoors = home.filter((r) => !isGarden(r));
  const b = houseBounds(home);
  const mid = (q: { x0: number; x1: number; z0: number; z1: number }) => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2 });
  const c = mid(b);
  const own = mid(houseRect(place));
  const h = indoors.length ? mid(houseBounds(indoors)) : c;
  let away = { x: own.x - h.x, z: own.z - h.z };
  // a garden all the way round the house has no side of its own
  if (Math.hypot(away.x, away.z) < 100) away = { x: 0, z: 1 };
  const turned = turnY(away.x, away.z, ASIDE_DEG + place.house.rotationDeg);
  const far = Math.hypot(turned.x, turned.z);
  const heights = storeyHeights(home);
  const top = Math.max(0, ...indoors.map((r) => (heights.get(r.house.level) ?? 0) + r.ceilingHeightCm)) / 100;
  const [x, , z] = pointFromHouse(place, [c.x / 100, 0, c.z / 100]);
  const len = Math.hypot(1, RISE);
  return { target: [x, top * 0.3, z], dir: [turned.x / far / len, RISE / len, turned.z / far / len], radius: Math.hypot(b.x1 - b.x0, b.z1 - b.z0, top * 100) / 200 };
}
