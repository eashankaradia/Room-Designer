import { nanoid } from "nanoid";
import { roomToHouse } from "./house";
import { wallsOf, type Pt } from "./geometry/shape";
import type { ArchitecturalFeature, Boundary, DoorFeature, Room, WallId, WindowFeature } from "./types";

/**
 * Doors between rooms. When a door sits in a wall that backs onto another room
 * in the house plan, that room gets the same door from its side: same size,
 * height and look, hung on the same hinges, swinging the same way. The two
 * copies share a `sharedId`, and any edit to one is carried to the other.
 *
 * Rules:
 *  - Adding or editing a door: its other side follows it. If the door is moved
 *    off the shared wall (or to another wall), the old other side is removed and
 *    a new one is made wherever it now backs onto a room.
 *  - Deleting a door deletes both sides.
 *  - Moving, turning or reshaping a room: a shared door stays where it is in
 *    the house and slides along the moved room's wall. If the rooms no longer
 *    meet there, both doors are kept but no longer linked.
 *  - Rooms placed against each other: a door in one gets its other side in the
 *    other room; a door already drawn there in the same place becomes its other
 *    side instead of a second door.
 */

const HOUSE_WALL: Boundary = { style: "house", heightCm: 260, color: "#a4553c" };

type SharedFeature = DoorFeature | WindowFeature;

/** Doors, plus glazed doors (French and sliding doors) drawn as windows. */
export function isShareable(f: ArchitecturalFeature): f is SharedFeature {
  return f.type === "door" || (f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors"));
}

export interface HouseWall {
  id: WallId;
  a: Pt;
  dir: Pt;
  normal: Pt;
  length: number;
}

/** A room's walls in house coordinates (interior faces). */
export function houseWalls(room: Room): HouseWall[] {
  return wallsOf(room).map((w) => {
    const a = roomToHouse(room, w.a.x, w.a.z);
    const b = roomToHouse(room, w.b.x, w.b.z);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const dir = length > 0 ? { x: (b.x - a.x) / length, z: (b.z - a.z) / length } : { x: 1, z: 0 };
    // quarter turns keep handedness, so the inward normal keeps its formula
    return { id: w.id, a, dir, normal: { x: -dir.z, z: dir.x }, length };
  });
}

/** The same feature without its link to another room. */
export function withoutShare<T extends ArchitecturalFeature>(f: T): T {
  const copy = { ...f };
  delete copy.sharedId;
  if (copy.type === "door") delete copy.toGarden;
  return copy;
}

const dot = (a: Pt, b: Pt) => a.x * b.x + a.z * b.z;
const sub = (a: Pt, b: Pt) => ({ x: a.x - b.x, z: a.z - b.z });
const along = (w: HouseWall, u: number) => ({ x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u });

/** Slanted walls drawn one room at a time are never quite at the same angle: up to 8 degrees out, they are still one wall. */
const FACING = -0.99;

/** How far a door may hang past the end of the other room's wall and still be shared. */
const END_TOLERANCE = 2;

export interface OtherSide {
  room: Room;
  wall: WallId;
  /** Left edge of the door, seen from inside the other room. */
  offsetCm: number;
}

/**
 * Where a door in `room` comes out on the other side of its wall: the room on
 * the same storey whose wall backs onto it (faces apart by no more than the
 * thicker wall, or `reach`), if the whole door fits on that wall.
 */
export function otherSide(room: Room, f: Pick<ArchitecturalFeature, "wall" | "offsetCm" | "widthCm">, rooms: Room[], reach = 0): OtherSide | null {
  const w = houseWalls(room).find((x) => x.id === f.wall);
  if (!w) return null;
  const p0 = along(w, f.offsetCm);
  const p1 = along(w, f.offsetCm + f.widthCm);
  const mid = along(w, f.offsetCm + f.widthCm / 2);
  let best: (OtherSide & { gap: number }) | null = null;
  for (const o of rooms) {
    if (o.id === room.id || o.projectId !== room.projectId || o.house.level !== room.house.level) continue;
    const maxGap = Math.max(room.wallThicknessCm + 3, o.wallThicknessCm + 3, reach);
    for (const ow of houseWalls(o)) {
      if (dot(ow.normal, w.normal) > FACING) continue; // walls must face each other
      const gap = dot(sub(ow.a, mid), ow.normal);
      if (gap < 0.5 || gap > maxGap) continue;
      const u0 = dot(sub(p1, ow.a), ow.dir); // the door's right end is the other side's left
      const u1 = dot(sub(p0, ow.a), ow.dir);
      if (u0 < -END_TOLERANCE || u1 > ow.length + END_TOLERANCE) continue;
      if (!best || gap < best.gap) {
        const offsetCm = Math.round(Math.min(Math.max(0, u0), Math.max(0, ow.length - f.widthCm)) * 10) / 10;
        best = { room: o, wall: ow.id, offsetCm, gap };
      }
    }
  }
  return best && { room: best.room, wall: best.wall, offsetCm: best.offsetCm };
}

/** The door as seen from the other side: hinges and swing mirror, everything else is the same. */
export function mirrorDoor(source: SharedFeature, side: OtherSide, sharedId: string, existing?: ArchitecturalFeature): SharedFeature {
  const base = { ...source, id: existing?.id ?? nanoid(), wall: side.wall, offsetCm: side.offsetCm, sharedId };
  if (source.type === "door") {
    return { ...base, type: "door", hinge: source.hinge === "left" ? "right" : "left", swing: source.swing === "inward" ? "outward" : "inward" } as DoorFeature;
  }
  // a window's curtains belong to one side only
  const dressing = existing?.type === "window" ? existing.dressing : undefined;
  return { ...(base as WindowFeature), swing: source.swing === "inward" ? "outward" : "inward", dressing };
}

/** Does `b` already show the same door as `a` from the other side (so no update is needed)? */
function sameDoor(a: SharedFeature, b: ArchitecturalFeature) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Two doors on the same wall covering some of the same stretch. */
const overlaps = (f: ArchitecturalFeature, wall: WallId, offsetCm: number, widthCm: number) =>
  f.wall === wall && f.offsetCm < offsetCm + widthCm - 1 && offsetCm < f.offsetCm + f.widthCm - 1;

export interface ReconcileOptions {
  /** A door that was just added or edited: its other side follows it. */
  edited?: { roomId: string; featureId: string };
  /** A room that was moved, turned or reshaped: shared doors keep their place in the other room. */
  movedRoomId?: string;
}

/**
 * Bring every shared door in one home in step. Returns the same array when
 * nothing changed. Rooms that change get a fresh updatedAt.
 */
export function reconcileSharedDoors(rooms: Room[], projectId: string, opts: ReconcileOptions = {}, now = new Date().toISOString()): Room[] {
  const inHome = rooms.filter((r) => r.projectId === projectId);
  if (inHome.length < 1) return rooms;
  // working copy: room id -> features
  const feats = new Map(inHome.map((r) => [r.id, r.features] as const));
  const changed = new Set<string>();
  const roomOf = new Map(inHome.map((r) => [r.id, r] as const));
  const current = () => inHome.map((r) => (changed.has(r.id) ? { ...r, features: feats.get(r.id)! } : r));
  const setFeatures = (roomId: string, fn: (fs: ArchitecturalFeature[]) => ArchitecturalFeature[]) => {
    feats.set(roomId, fn(feats.get(roomId)!));
    changed.add(roomId);
  };
  const find = (roomId: string, id: string) => feats.get(roomId)!.find((f) => f.id === id);
  const replace = (roomId: string, f: ArchitecturalFeature) => {
    const old = find(roomId, f.id);
    if (old && sameDoor(f as SharedFeature, old)) return;
    setFeatures(roomId, (fs) => (old ? fs.map((x) => (x.id === f.id ? f : x)) : [...fs, f]));
  };
  const unlink = (roomId: string, id: string) =>
    setFeatures(roomId, (fs) => fs.map((x) => (x.id === id ? withoutShare(x) : x)));

  // 1. Pairs that are already linked.
  const groups = new Map<string, { roomId: string; id: string }[]>();
  for (const r of inHome)
    for (const f of r.features) if (f.sharedId) groups.set(f.sharedId, [...(groups.get(f.sharedId) ?? []), { roomId: r.id, id: f.id }]);
  for (const [sharedId, members] of groups) {
    const usable = members.filter((m) => isShareable(find(m.roomId, m.id)!));
    const m0 = usable[0];
    const m1 = m0 && usable.find((m) => m.roomId !== m0.roomId);
    // a door whose other side is gone (or extra copies, say from a duplicated room) is a plain door again
    for (const m of members) if (m !== m0 && m !== m1) unlink(m.roomId, m.id);
    if (!m0 || !m1) {
      if (m0) unlink(m0.roomId, m0.id);
      continue;
    }
    let src = m0;
    let dst = m1;
    if (opts.edited && m1.roomId === opts.edited.roomId && m1.id === opts.edited.featureId) [src, dst] = [m1, m0];
    else if (!opts.edited && opts.movedRoomId === m0.roomId) [src, dst] = [m1, m0];
    const source = find(src.roomId, src.id) as SharedFeature;
    const side = otherSide({ ...roomOf.get(src.roomId)!, features: feats.get(src.roomId)! }, source, current());
    if (side && side.room.id === dst.roomId) {
      replace(dst.roomId, mirrorDoor(source, side, sharedId, find(dst.roomId, dst.id)));
    } else if (opts.edited && src.id === opts.edited.featureId) {
      // the door was moved away from that wall: its old other side goes with it
      setFeatures(dst.roomId, (fs) => fs.filter((x) => x.id !== dst.id));
      unlink(src.roomId, src.id);
    } else {
      unlink(src.roomId, src.id);
      unlink(dst.roomId, dst.id);
    }
  }

  // 2. Doors with no other side yet: the edited one first, then in room order.
  const todo: { roomId: string; id: string }[] = [];
  if (opts.edited) todo.push({ roomId: opts.edited.roomId, id: opts.edited.featureId });
  for (const r of inHome) for (const f of feats.get(r.id)!) if (!(opts.edited && f.id === opts.edited.featureId && r.id === opts.edited.roomId)) todo.push({ roomId: r.id, id: f.id });
  for (const t of todo) {
    const f = find(t.roomId, t.id);
    if (!f || f.sharedId || !isShareable(f)) continue;
    const side = otherSide({ ...roomOf.get(t.roomId)!, features: feats.get(t.roomId)! }, f, current());
    if (!side) continue;
    // a door already drawn there becomes this door's other side
    const there = feats.get(side.room.id)!.find((x) => !x.sharedId && isShareable(x) && overlaps(x, side.wall, side.offsetCm, f.widthCm));
    const sharedId = f.id;
    setFeatures(t.roomId, (fs) => fs.map((x) => (x.id === f.id ? { ...x, sharedId } : x)));
    replace(side.room.id, mirrorDoor({ ...f, sharedId }, side, sharedId, there));
  }

  // 3. Doors onto a garden are marked on both sides, so their glass keeps letting daylight into the room.
  const gardenDoors = new Set<string>();
  for (const r of inHome) if (r.kind === "garden") for (const f of feats.get(r.id)!) if (f.sharedId) gardenDoors.add(f.sharedId);
  for (const r of inHome)
    for (const f of feats.get(r.id)!) {
      if (f.type !== "door" || !!f.toGarden === !!(f.sharedId && gardenDoors.has(f.sharedId))) continue;
      const { toGarden, ...rest } = f;
      replace(r.id, toGarden ? rest : { ...f, toGarden: true });
    }

  // 4. The side of a driveway a garage opens onto is the garage's front, not a fence or nothing.
  const fronts = new Map<string, WallId[]>();
  for (const r of inHome) {
    if (r.kind !== "garden") continue;
    const sides = feats.get(r.id)!.filter((f) => f.type === "door" && f.garage && f.sharedId && (r.boundaries?.[f.wall] ?? r.boundary)?.style !== "house").map((f) => f.wall);
    if (sides.length) fronts.set(r.id, sides);
  }

  if (!changed.size && !fronts.size) return rooms;
  return rooms.map((r) => {
    const sides = fronts.get(r.id);
    if (!sides && !changed.has(r.id)) return r;
    const boundaries = sides && { boundaries: { ...r.boundaries, ...Object.fromEntries(sides.map((w) => [w, HOUSE_WALL])) } };
    return { ...r, ...boundaries, features: feats.get(r.id)!, updatedAt: now };
  });
}

/** The room on the other side of a shared door, for showing "Shared with Kitchen". */
export function sharedWith(rooms: Room[], roomId: string, f: ArchitecturalFeature): Room | null {
  if (!f.sharedId) return null;
  return rooms.find((r) => r.id !== roomId && r.features.some((x) => x.sharedId === f.sharedId)) ?? null;
}
