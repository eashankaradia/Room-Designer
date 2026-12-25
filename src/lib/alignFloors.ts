import { houseSize, roomToHouse, SLAB_CM, snapRoom, storeyHeights, type HouseSnap } from "./house";
import { wallsOf } from "./geometry/shape";
import type { HousePlacement, Room, WallId } from "./types";

/**
 * Lining the floors of the house up in 3D. Rooms are measured one at a time, so
 * a floor never sits quite over the one below. For the picture of the whole
 * house (nothing is saved, and no room changes size inside):
 *
 *  1. each floor slides as one piece, by a little, to where its walls best meet
 *     the walls of the floor next to it (the ground floor stays put);
 *  2. what is still out is made up by thicker walls, always outwards;
 *  3. walls under a taller neighbour's floor carry on up to meet it.
 */

/** The most a floor slides, or a wall thickens, to line up. Further out than this is taken as meant. */
export const ALIGN_CM = 40;
/** Walls passing over each other by less than this have nothing to line up. */
const MIN_OVERLAP_CM = 30;

type AlignRoom = Pick<Room, "id" | "lengthCm" | "widthCm" | "wallThicknessCm" | "ceilingHeightCm"> & Partial<Pick<Room, "kind" | "shape">> & { house: HousePlacement };

/** A straight run of a room's wall in the house, facing out along one axis. */
export interface WallLine {
  roomId: string;
  level: number;
  walls: WallId[];
  axis: "x" | "z";
  /** Which way it faces out of the room along the axis. */
  out: 1 | -1;
  /** Where the room's inside face is, along the axis. */
  face: number;
  thick: number;
  /** The stretch it covers along the other axis. */
  from: number;
  to: number;
}

const outer = (l: WallLine) => l.face + l.out * l.thick;
const overlap = (a: WallLine, b: WallLine) => Math.min(a.to, b.to) - Math.max(a.from, b.from);
const sameWay = (a: WallLine, b: WallLine) => a.axis === b.axis && a.out === b.out;
const meets = (a: WallLine, b: WallLine) => overlap(a, b) >= Math.min(MIN_OVERLAP_CM, a.to - a.from, b.to - b.from);

/** The straight walls of a room, in house coordinates; walls in one line count as one. Slanted walls are left out. */
export function wallLines(room: AlignRoom): WallLine[] {
  const lines: WallLine[] = [];
  for (const w of wallsOf(room)) {
    const a = roomToHouse(room, w.a.x, w.a.z);
    const b = roomToHouse(room, w.b.x, w.b.z);
    const axis = Math.abs(a.x - b.x) < 0.1 ? "x" : Math.abs(a.z - b.z) < 0.1 ? "z" : null;
    if (!axis || w.length < 0.1) continue;
    // clockwise from above: the outside is to the left of the way the wall runs
    const out = axis === "x" ? (b.z > a.z ? 1 : -1) : b.x > a.x ? -1 : 1;
    const [p, q] = axis === "x" ? [a.z, b.z] : [a.x, b.x];
    const line: WallLine = { roomId: room.id, level: room.house.level, walls: [w.id], axis, out, face: a[axis], thick: room.wallThicknessCm, from: Math.min(p, q), to: Math.max(p, q) };
    const joined = lines.find((l) => sameWay(l, line) && Math.abs(l.face - line.face) < 0.1 && overlap(l, line) > -0.1);
    if (joined) {
      joined.walls.push(w.id);
      joined.from = Math.min(joined.from, line.from);
      joined.to = Math.max(joined.to, line.to);
    } else lines.push(line);
  }
  return lines;
}

/**
 * How far one floor should slide along an axis so its walls sit over those of
 * the floor beside it. Every wall counts the same, so a room narrower than the
 * one below keeps its place between that room's walls instead of being pushed
 * against the longer one.
 */
function bestSlide(moving: WallLine[], still: WallLine[], axis: "x" | "z"): number {
  const offs = moving
    .filter((m) => m.axis === axis)
    .map((m) => still.filter((s) => sameWay(m, s) && meets(m, s)).map((s) => outer(s) - outer(m)).filter((o) => Math.abs(o) <= ALIGN_CM))
    .filter((o) => o.length);
  // what is left out of line after sliding by d
  const left = (d: number) => offs.reduce((n, o) => n + Math.min(...o.map((v) => Math.abs(v - d))), 0);
  let best = 0;
  let least = left(0);
  for (const d of offs.flat().sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const n = left(d);
    // equally good means the shorter slide, so nothing moves without a reason
    if (n < least - 1) [best, least] = [d, n];
  }
  return best;
}

const slid = (l: WallLine, d: { x: number; z: number }): WallLine => {
  const along = l.axis === "x" ? d.z : d.x;
  return { ...l, face: l.face + d[l.axis], from: l.from + along, to: l.to + along };
};

/** How much further out a wall can go before it would show inside another room on its floor. */
function roomToGrow(line: WallLine, sameFloor: WallLine[]): number {
  let free = Infinity;
  for (const o of sameFloor) {
    if (o.axis !== line.axis || o.out === line.out) continue;
    // its corner posts reach past both ends
    if (Math.min(line.to + line.thick, o.to) - Math.max(line.from - line.thick, o.from) < 1) continue;
    const gap = (o.face - line.face) * line.out;
    if (gap > 0) free = Math.min(free, gap - line.thick);
  }
  return Math.max(0, free);
}

export interface AlignedRoom {
  /** Where the room is drawn in the house. */
  house: HousePlacement;
  /** Walls drawn thicker than the room's own, in cm. */
  walls: Record<WallId, number>;
  /** How far the walls carry on above the ceiling to meet the floor above, in cm. */
  riseCm: number;
}

/** Every room's place, wall thicknesses and wall height for a house whose floors line up. Gardens stay as they are. */
export function alignFloors(rooms: AlignRoom[]): Map<string, AlignedRoom> {
  const indoors = rooms.filter((r) => r.kind !== "garden");
  const lines = new Map<number, WallLine[]>();
  for (const r of indoors) lines.set(r.house.level, [...(lines.get(r.house.level) ?? []), ...wallLines(r)]);
  const levels = [...lines.keys()].sort((a, b) => a - b);

  // 1. slide: outwards from the ground floor (or the lowest floor above it), each against the one before
  const slides = new Map<number, { x: number; z: number }>();
  const start = Math.max(0, levels.findIndex((l) => l >= 0));
  const settle = (i: number, against: number) => {
    const still = lines.get(levels[against])!;
    const d = { x: 0, z: 0 };
    // sliding one way changes which walls pass over each other the other way, so go round again
    for (let turn = 0; turn < 2; turn++)
      for (const axis of ["x", "z"] as const) d[axis] += bestSlide(lines.get(levels[i])!.map((l) => slid(l, d)), still, axis);
    for (const axis of ["x", "z"] as const) if (Math.abs(d[axis]) > ALIGN_CM) d[axis] = 0;
    slides.set(levels[i], d);
    lines.set(levels[i], lines.get(levels[i])!.map((l) => slid(l, d)));
  };
  for (let i = start + 1; i < levels.length; i++) settle(i, i - 1);
  for (let i = start - 1; i >= 0; i--) settle(i, i + 1);

  // 2. thicken: walls over one another all go out to the furthest one
  const walls = new Map<string, Record<WallId, number>>();
  const all = levels.flatMap((l) => lines.get(l)!);
  const nextTo = (a: WallLine, b: WallLine) => Math.abs(levels.indexOf(a.level) - levels.indexOf(b.level)) === 1 && sameWay(a, b) && meets(a, b);
  const reach = new Map(all.map((l) => [l, Math.min(ALIGN_CM, roomToGrow(l, lines.get(l.level)!))]));
  const done = new Set<WallLine>();
  for (const lead of [...all].sort((a, b) => outer(b) * b.out - outer(a) * a.out)) {
    if (done.has(lead)) continue;
    done.add(lead);
    const queue = [lead];
    while (queue.length) {
      const at = queue.pop()!;
      for (const l of all) {
        if (done.has(l) || !nextTo(at, l)) continue;
        const out = (outer(lead) - outer(l)) * l.out;
        if (out < 0 || out > reach.get(l)! + 0.01) continue;
        done.add(l);
        queue.push(l);
        if (out > 0.01) walls.set(l.roomId, { ...walls.get(l.roomId), ...Object.fromEntries(l.walls.map((id) => [id, l.thick + out])) });
      }
    }
  }

  // 3. carry the walls up to the floor above
  const base = storeyHeights(rooms);
  const placed = new Map(rooms.map((r) => {
    const d = (r.kind !== "garden" && slides.get(r.house.level)) || { x: 0, z: 0 };
    return [r.id, { ...r.house, xCm: r.house.xCm + d.x, zCm: r.house.zCm + d.z }] as const;
  }));
  const covers = (a: AlignRoom, b: AlignRoom) => {
    const [p, q] = [placed.get(a.id)!, placed.get(b.id)!];
    const [s, t] = [houseSize(a), houseSize(b)];
    return p.xCm < q.xCm + t.w && q.xCm < p.xCm + s.w && p.zCm < q.zCm + t.d && q.zCm < p.zCm + s.d;
  };
  return new Map(rooms.map((r) => {
    const { level } = r.house;
    const under = r.kind !== "garden" && indoors.some((o) => o.house.level === level + 1 && covers(o, r));
    const riseCm = under ? Math.max(0, base.get(level + 1)! - base.get(level)! - SLAB_CM - r.ceilingHeightCm) : 0;
    return [r.id, { house: placed.get(r.id)!, walls: walls.get(r.id) ?? {}, riseCm }] as const;
  }));
}

/**
 * Snap a room dragged on the house plan: to the other rooms on its floor
 * (`snapRoom`), or to have its walls over those of the floor below or above,
 * whichever is nearer.
 */
export function snapOnPlan(moving: AlignRoom, x: number, z: number, others: AlignRoom[], tolerance: number): HouseSnap {
  const snap = snapRoom(moving, x, z, others, tolerance);
  if (moving.kind === "garden") return snap;
  const near = others.filter((o) => o.kind !== "garden" && Math.abs(o.house.level - moving.house.level) === 1).flatMap(wallLines);
  const best: Partial<Record<"x" | "z", { by: number; guide: number }>> = {};
  for (const m of wallLines({ ...moving, house: { ...moving.house, xCm: x, zCm: z } }))
    for (const o of near) {
      if (!sameWay(m, o) || !meets(m, o)) continue;
      const by = outer(o) - outer(m);
      if (Math.abs(by) <= tolerance && Math.abs(by) < Math.abs(best[m.axis]?.by ?? Infinity)) best[m.axis] = { by, guide: outer(o) };
    }
  const onFloorX = snap.guides.find((g) => g.x !== undefined);
  const onFloorZ = snap.guides.find((g) => g.z !== undefined);
  const useX = best.x && (!onFloorX || Math.abs(best.x.by) < Math.abs(snap.xCm - x));
  const useZ = best.z && (!onFloorZ || Math.abs(best.z.by) < Math.abs(snap.zCm - z));
  const guideX = useX ? { x: best.x!.guide } : onFloorX;
  const guideZ = useZ ? { z: best.z!.guide } : onFloorZ;
  return {
    xCm: useX ? Math.round(x + best.x!.by) : snap.xCm,
    zCm: useZ ? Math.round(z + best.z!.by) : snap.zCm,
    guides: [guideX, guideZ].filter((g) => g !== undefined),
  };
}
