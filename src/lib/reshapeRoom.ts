import type { Corner } from "./drawRoom";
import { distToSegment, newWallId, pointInRoom, wallsOf, type Pt, type Wall } from "./geometry/shape";
import { withShape } from "./geometry/shapeEdit";
import { roomToHouse } from "./house";
import type { Room, WallFinish, WallId } from "./types";

/**
 * Changing a room that's already on the house plan. Its outline is taken as
 * corners in the house, each knowing which of the room's walls starts there, so
 * once it's been pulled about every wall keeps its doors, windows, finish and
 * name. Nothing in the room moves: doors, windows and furniture stay where they
 * are in the house unless the wall they're on moves.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The room's outline in the house. */
export function outlineInHouse(room: Room): Corner[] {
  return wallsOf(room).map((w) => {
    const p = roomToHouse(room, w.a.x, w.a.z);
    return { xCm: r1(p.x), zCm: r1(p.z), wall: w.id };
  });
}

/** House point -> the room's own plan: the other way round from roomToHouse. */
function houseToRoom(r: Room, x: number, z: number): Pt {
  const { xCm: hx, zCm: hz, rotationDeg } = r.house;
  switch (rotationDeg) {
    case 90:
      return { x: z - hz, z: hx + r.widthCm - x };
    case 180:
      return { x: hx + r.lengthCm - x, z: hz + r.widthCm - z };
    case 270:
      return { x: hz + r.lengthCm - z, z: x - hx };
    default:
      return { x: x - hx, z: z - hz };
  }
}

/** Is this point of the house well inside the room, at least `clearCm` from its walls? A room too small for that counts its middle. */
export function wellInside(room: Room, at: Corner, clearCm: number): boolean {
  const p = houseToRoom(room, at.xCm, at.zCm);
  const clear = Math.min(clearCm, Math.min(room.lengthCm, room.widthCm) / 4);
  return pointInRoom(room, p) && wallsOf(room).every((w) => distToSegment(p, w.a, w.b) >= clear);
}

/** Give an outline drawn afresh the walls of the old one, where they run along the same line. */
export function keepWalls(old: Corner[], next: Corner[]): Corner[] {
  const sides = (c: Corner[]) => c.map((a, i) => ({ a, b: c[(i + 1) % c.length] }));
  const along = (s: { a: Corner; b: Corner }) => {
    const len = Math.hypot(s.b.xCm - s.a.xCm, s.b.zCm - s.a.zCm) || 1;
    return { x: (s.b.xCm - s.a.xCm) / len, z: (s.b.zCm - s.a.zCm) / len, len };
  };
  return sides(next).map((s) => {
    const d = along(s);
    let best: { wall?: string; shared: number } = { shared: 1 };
    for (const o of sides(old)) {
      const e = along(o);
      const from = { x: o.a.xCm - s.a.xCm, z: o.a.zCm - s.a.zCm };
      if (d.x * e.x + d.z * e.z < 0.999 || Math.abs(from.x * d.z - from.z * d.x) > 0.5) continue;
      const start = from.x * d.x + from.z * d.z;
      const shared = Math.min(d.len, start + e.len) - Math.max(0, start);
      if (shared > best.shared) best = { wall: o.a.wall, shared };
    }
    return { xCm: s.a.xCm, zCm: s.a.zCm, wall: best.wall };
  });
}

/** Which way a wall faces out of the room, in degrees clockwise from the plan's top. */
const facing = (w: Wall) => (Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI;

/** The room with a new outline: corners in the house, clockwise, from outlineInHouse. */
export function reshapeRoom(room: Room, corners: Corner[]): Room {
  const was = outlineInHouse(room);
  if (was.length === corners.length && was.every((c, i) => c.xCm === corners[i].xCm && c.zCm === corners[i].zCm && c.wall === corners[i].wall)) return room;

  let points = corners.map((c) => {
    const p = houseToRoom(room, c.xCm, c.zCm);
    return { xCm: r1(p.x), zCm: r1(p.z), from: c.wall };
  });
  // a rectangle starts at its top left, so the four compass walls make a plain room
  const [x0, z0] = [Math.min(...points.map((p) => p.xCm)), Math.min(...points.map((p) => p.zCm))];
  const first = points.findIndex((p) => p.xCm === x0 && p.zCm === z0);
  if (points.length === 4 && first > 0) points = [...points.slice(first), ...points.slice(0, first)];

  // a wall cut in two stays itself in its longest part; the rest are new walls that look the same
  const length = (i: number) => Math.hypot(points[(i + 1) % points.length].xCm - points[i].xCm, points[(i + 1) % points.length].zCm - points[i].zCm);
  const keeper = new Map<WallId, number>();
  points.forEach((p, i) => {
    if (p.from && (!keeper.has(p.from) || length(i) > length(keeper.get(p.from)!))) keeper.set(p.from, i);
  });
  const wallIds = points.map((p, i) => (p.from && keeper.get(p.from) === i ? p.from : newWallId()));

  const old = new Map(wallsOf(room).map((w) => [w.id, w]));
  // still in the old plan's coordinates; withShape moves everything together at the end
  const shape = { points: points.map(({ xCm, zCm }) => ({ xCm, zCm })), wallIds };
  const walls = wallsOf({ ...room, shape }).map((w, i) => ({ ...w, from: points[i].from }));

  const features = room.features.map((f) => {
    const w = old.get(f.wall);
    if (!w) return f;
    const mid = f.offsetCm + f.widthCm / 2;
    const p = { x: w.a.x + w.dir.x * mid, z: w.a.z + w.dir.z * mid };
    const same = walls.filter((n) => n.from === f.wall);
    const alike = walls.filter((n) => n.normal.x * w.normal.x + n.normal.z * w.normal.z > 0.999);
    const to = (same.length ? same : alike.length ? alike : walls).reduce((a, b) => (distToSegment(p, b.a, b.b) < distToSegment(p, a.a, a.b) ? b : a));
    const along = (p.x - to.a.x) * to.dir.x + (p.z - to.a.z) * to.dir.z;
    const offsetCm = r1(Math.max(0, Math.min(to.length - f.widthCm, along - f.widthCm / 2)));
    return { ...f, wall: to.id, offsetCm };
  });

  /** What was set for each wall, for the walls that are still there. */
  const kept = <T,>(set: Partial<Record<WallId, T>> | undefined, share: boolean) =>
    set && (Object.fromEntries(walls.flatMap((w) => (w.from && set[w.from] !== undefined && (share || w.id === w.from) ? [[w.id, set[w.from]]] : []))) as Record<WallId, T>);

  let compass = room.compass;
  const northBy = compass && old.get(compass.wall);
  if (compass && northBy) {
    // the way the whole room faces doesn't change, even if this wall now slants or is gone
    const to = walls.find((w) => w.id === compass!.wall) ?? walls[0];
    compass = { wall: to.id, bearingDeg: r1((((compass.bearingDeg + facing(to) - facing(northBy)) % 360) + 360) % 360) };
  }

  const next = withShape(
    {
      ...room,
      features,
      compass,
      wallNames: kept(room.wallNames, false),
      wallFinishes: kept<WallFinish>(room.wallFinishes, true)!,
      // every design has finishes of its own
      designs: room.designs.map((d) => ({ ...d, wallFinishes: kept<WallFinish>(d.wallFinishes, true)! })),
      ...(room.boundaries && { boundaries: kept(room.boundaries, true) }),
    },
    shape,
  );
  return { ...next, house: { ...room.house, xCm: Math.min(...corners.map((c) => c.xCm)), zCm: Math.min(...corners.map((c) => c.zCm)) } };
}

/** How many pieces were in the room before and are now outside its walls. */
export function leftOutside(before: Room, after: Room): number {
  const inside = (r: Room) => new Set(r.furniture.filter((f) => pointInRoom(r, { x: f.xCm, z: f.zCm })).map((f) => f.id));
  const now = inside(after);
  return [...inside(before)].filter((id) => !now.has(id)).length;
}
