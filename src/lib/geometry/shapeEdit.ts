import type { ArchitecturalFeature, HousePlacement, Room, RoomShape, WallId } from "../types";
import { boundaryOf, isGarden } from "../garden/boundaries";
import { roomToHouse } from "../house";
import { distToSegment, moveWall as moveWallOf, normaliseShape, rectShape, removeCorner as removeCornerOf, setWallLength as setWallLengthOf, shapeFromCorners, shapeOf, splitWall as splitWallOf, wallsOf, type Wall } from "./shape";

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
  // a plain rectangle with the four compass walls needs no outline: it keeps its length and width fields
  const plain = isPlainRect({ ...room, shape: n.shape, lengthCm: n.lengthCm, widthCm: n.widthCm });
  return {
    ...room,
    // a garden stays where it is against the house when its far corner moves out or in
    ...(isGarden(room) && room.house ? { house: keptInPlace(room, dx, dz, n) } : {}),
    shape: plain ? undefined : n.shape,
    lengthCm: n.lengthCm,
    widthCm: n.widthCm,
    furniture: room.furniture.map(shift),
    designs: room.designs.map((d) => (dx || dz ? { ...d, furniture: d.furniture.map(shift) } : d)),
    floorPlan: room.floorPlan && (dx || dz) ? { ...room.floorPlan, offsetXCm: room.floorPlan.offsetXCm + dx, offsetZCm: room.floorPlan.offsetZCm + dz } : room.floorPlan,
  };
}

/** Where a reshaped place goes on the house plan for what hasn't been reshaped to stay put. */
function keptInPlace(room: Room, dx: number, dz: number, size: { lengthCm: number; widthCm: number }): HousePlacement {
  const was = roomToHouse(room, 0, 0);
  const now = roomToHouse({ ...room, lengthCm: size.lengthCm, widthCm: size.widthCm }, dx, dz);
  return { ...room.house, xCm: Math.round((room.house.xCm + was.x - now.x) * 10) / 10, zCm: Math.round((room.house.zCm + was.z - now.z) * 10) / 10 };
}

/** Make a plain garden longer or wider by its far sides: the side against the house, and what's by it, stays put. */
export function resizeGarden(room: Room, size: Partial<Pick<Room, "lengthCm" | "widthCm">>): Room {
  const [l, w] = [size.lengthCm ?? room.lengthCm, size.widthCm ?? room.widthCm];
  const house = (side: WallId) => boundaryOf(room, side).style === "house";
  const x = house("east") && !house("west") ? room.lengthCm - l : 0;
  const z = house("south") && !house("north") ? room.widthCm - w : 0;
  const flat = rectShape(l, w);
  return withShape(room, { ...flat, points: flat.points.map((p) => ({ xCm: p.xCm + x, zCm: p.zCm + z })) });
}

/** What stands along each side of a garden, in every design, after its sides have changed. */
function withSides(room: Room, change: <T>(sides: Partial<Record<WallId, T>>) => Partial<Record<WallId, T>>): Pick<Room, "boundaries" | "designs"> {
  return {
    boundaries: room.boundaries && change(room.boundaries),
    designs: room.designs.map((d) => (d.boundaries ? { ...d, boundaries: change(d.boundaries) } : d)),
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
  // both halves of a garden's side keep the fence that stood along it
  const sides = isGarden(base) ? withSides(base, (all) => (all[wall] ? { ...all, [newId]: all[wall] } : all)) : {};
  return { room: withShape({ ...base, ...sides, features }, shape), newId };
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

/** Push a wall in or out (positive = into the room), keeping its features where they are along it. */
export function pushWall(room: Room, wall: WallId, deltaCm: number): Room {
  const base = makeShaped(room);
  return withShape(base, moveWallOf(shapeOf(base), wall, deltaCm));
}

/**
 * Replace the outline with newly drawn corners (in the room's plan
 * coordinates). Doors, windows and other features move to the nearest new
 * wall at the same place; wall names, finishes and the compass follow the
 * nearest new wall facing the same way.
 */
export function redrawRoom(room: Room, corners: Array<{ xCm: number; zCm: number }>): Room {
  const old = wallsOf(room);
  const drawn = shapeFromCorners(corners);
  const fresh = wallsOf({ lengthCm: room.lengthCm, widthCm: room.widthCm, shape: normaliseShape(drawn).shape });
  const n = normaliseShape(drawn);
  const toNew = (p: { x: number; z: number }) => ({ x: p.x + n.dx, z: p.z + n.dz });
  const sameFacing = (a: Wall, b: Wall) => a.normal.x * b.normal.x + a.normal.z * b.normal.z > 0.999;
  const nearest = (p: { x: number; z: number }, like?: Wall) => {
    let best: Wall | undefined;
    let bd = Infinity;
    for (const w of fresh) {
      if (like && !sameFacing(w, like)) continue;
      const d = distToSegment(p, w.a, w.b);
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return best;
  };
  const features = room.features.map((f) => {
    const w = old.find((o) => o.id === f.wall);
    if (!w) return f;
    const mid = f.offsetCm + f.widthCm / 2;
    const p = toNew({ x: w.a.x + w.dir.x * mid, z: w.a.z + w.dir.z * mid });
    const to = nearest(p, w) ?? nearest(p);
    if (!to) return f;
    const along = (p.x - to.a.x) * to.dir.x + (p.z - to.a.z) * to.dir.z;
    const offsetCm = Math.round(Math.max(0, Math.min(to.length - f.widthCm, along - f.widthCm / 2)) * 10) / 10;
    return { ...f, wall: to.id, offsetCm };
  });
  const remap = new Map<WallId, WallId>();
  for (const w of old) {
    const to = nearest(toNew({ x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 }), w);
    if (to && !remap.has(w.id)) remap.set(w.id, to.id);
  }
  const mapKeys = <T,>(rec: Partial<Record<WallId, T>> | undefined): Partial<Record<WallId, T>> | undefined => {
    if (!rec) return rec;
    const out: Partial<Record<WallId, T>> = {};
    for (const [k, v] of Object.entries(rec)) {
      const to = remap.get(k);
      if (to && v !== undefined && out[to] === undefined) out[to] = v as T;
    }
    return out;
  };
  let compass = room.compass;
  if (compass) {
    const to = remap.get(compass.wall);
    const was = old.find((w) => w.id === compass!.wall);
    if (to) compass = { ...compass, wall: to };
    else if (was && fresh[0]) {
      // no new wall faces the same way: keep the room's true orientation via the first wall
      const ang = (w: Wall) => (Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI;
      compass = { ...compass, wall: fresh[0].id, bearingDeg: (((compass.bearingDeg + ang(fresh[0]) - ang(was)) % 360) + 360) % 360 };
    }
  }
  return withShape(
    {
      ...room,
      ...(isGarden(room) ? { ...withSides(room, (all) => mapKeys(all) ?? all), street: room.street && { ...room.street, side: remap.get(room.street.side) ?? room.street.side } } : {}),
      features,
      wallNames: mapKeys(room.wallNames) as Room["wallNames"],
      wallFinishes: mapKeys(room.wallFinishes) as Room["wallFinishes"],
      compass,
    },
    drawn,
  );
}
