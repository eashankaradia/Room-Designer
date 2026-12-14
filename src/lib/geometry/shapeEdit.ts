import type { ArchitecturalFeature, Room, RoomShape, WallId } from "../types";
import { normaliseShape, rectShape, removeCorner as removeCornerOf, setWallLength as setWallLengthOf, shapeOf, splitWall as splitWallOf, wallsOf } from "./shape";

/**
 * Room-level edits of the floor outline. The outline is kept clockwise with
 * its bounding box at (0,0); when that means the origin moves, everything
 * placed in the room (furniture in every design, the floor plan underlay) moves
 * with it so nothing shifts relative to the walls. Features stay on their walls.
 */
export function withShape(room: Room, shape: RoomShape): Room {
  const n = normaliseShape(shape);
  const dx = n.dx;
  const dz = n.dz;
  const shift = <T extends { xCm: number; zCm: number }>(f: T): T => (dx || dz ? { ...f, xCm: f.xCm + dx, zCm: f.zCm + dz } : f);
  return {
    ...room,
    shape: n.shape,
    lengthCm: n.lengthCm,
    widthCm: n.widthCm,
    furniture: room.furniture.map(shift),
    designs: room.designs.map((d) => (dx || dz ? { ...d, furniture: d.furniture.map(shift) } : d)),
    floorPlan: room.floorPlan && (dx || dz) ? { ...room.floorPlan, offsetXCm: room.floorPlan.offsetXCm + dx, offsetZCm: room.floorPlan.offsetZCm + dz } : room.floorPlan,
  };
}

/** Turn a rectangular room into a drawn one (same walls, same ids), ready for corners to be added. */
export function makeShaped(room: Room): Room {
  if (room.shape) return room;
  return { ...room, shape: rectShape(room.lengthCm, room.widthCm) };
}

/** Back to a plain rectangle of the outline's overall size. Only offered when the outline is a rectangle with the four standard walls. */
export function isPlainRect(room: Room): boolean {
  const s = shapeOf(room);
  if (s.points.length !== 4 || s.wallIds.join() !== "north,east,south,west") return false;
  const [a, b, c, d] = s.points;
  return a.xCm === 0 && a.zCm === 0 && b.zCm === 0 && c.xCm === b.xCm && d.xCm === 0 && d.zCm === c.zCm;
}

/**
 * Add a corner part way along a wall, making it two walls you can move apart
 * (to step a wall out for a bay, or in for a recess). Features beyond the split
 * move onto the new wall, at the same place in the room.
 */
export function splitWall(room: Room, wall: WallId, atCm: number): { room: Room; newId: WallId } {
  const base = makeShaped(room);
  const { shape, newId } = splitWallOf(shapeOf(base), wall, atCm);
  const features = base.features.map((f) => (f.wall === wall && f.offsetCm >= atCm ? { ...f, wall: newId, offsetCm: Math.round((f.offsetCm - atCm) * 10) / 10 } : f));
  return { room: withShape({ ...base, features }, shape), newId };
}

/** Take out a corner, joining its two walls. Features on the second wall move onto the first. */
export function removeCorner(room: Room, index: number): Room {
  const shape = shapeOf(room);
  if (shape.points.length <= 3) return room;
  const walls = wallsOf(room);
  const n = walls.length;
  const gone = walls[index % n];
  const keep = walls[(index - 1 + n) % n];
  const features = room.features.map((f) => (f.wall === gone.id ? { ...f, wall: keep.id, offsetCm: Math.round((f.offsetCm + keep.length) * 10) / 10 } : f));
  return withShape({ ...room, features }, removeCornerOf(shape, index));
}

/** Set one wall's length exactly; see `setWallLength` in shape.ts for which corners move. */
export function setWallLength(room: Room, wall: WallId, lengthCm: number): Room {
  return withShape(makeShaped(room), setWallLengthOf(shapeOf(makeShaped(room)), wall, lengthCm));
}

export function moveCornerTo(room: Room, index: number, to: { xCm: number; zCm: number }): Room {
  const s = shapeOf(makeShaped(room));
  return withShape(makeShaped(room), { ...s, points: s.points.map((p, i) => (i === index ? { xCm: Math.round(to.xCm * 10) / 10, zCm: Math.round(to.zCm * 10) / 10 } : p)) });
}

/** Features that no longer sit on any wall of the outline (after editing it), and ones running past their wall's end. */
export function featuresOffWalls(room: Room): ArchitecturalFeature[] {
  const walls = new Map(wallsOf(room).map((w) => [w.id, w.length]));
  return room.features.filter((f) => !walls.has(f.wall) || f.offsetCm + f.widthCm > (walls.get(f.wall) ?? 0) + 0.5);
}
