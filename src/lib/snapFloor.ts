import { wallLines, type WallLine } from "./alignFloors";
import { floorRooms } from "./floorView";
import { isOutside, overlappingRooms } from "./house";
import { isShareable, otherSide, reconcileSharedDoors } from "./sharedDoors";
import type { Room } from "./types";

/**
 * Closing up a floor. Rooms are measured and placed one at a time, so one can
 * end up a little away from its neighbours, or over them. Their doors then
 * don't meet: each room has its own, with a gap between. Here rooms move, as
 * little as they can, until walls that nearly meet are one wall apart, and
 * doors that face each other become one door. No room changes size or shape.
 */

/** Walls out of place by more than this are taken as meant. */
export const CLOSE_CM = 45;
/** Out by this or less, a door still joins both rooms and nobody can see it. */
const FINE_CM = 2;
/** Walls passing each other by less than this have nothing to line up. */
const PASS_CM = 30;
/** How far a door slides along its wall to come out in the room behind. */
const SLIDE_CM = 15;

export interface FloorSnap {
  rooms: Room[];
  /** Rooms that moved, and how far. */
  moved: { id: string; name: string; cm: number }[];
  /** Doors that open into the room next door now, and didn't before. */
  joined: number;
}

/** Two walls back to back: `b` should be `apart` further along the axis than `a`. */
interface Pair {
  a: string;
  b: string;
  /** What `b` has to move, less what `a` moves, to be in place. */
  off: number;
}

function pairsAlong(axis: "x" | "z", rooms: Room[]): Pair[] {
  const lines = rooms.map((r) => wallLines(r).filter((l) => l.axis === axis));
  const pairs: Pair[] = [];
  const passes = (a: WallLine, b: WallLine) => Math.min(a.to, b.to) - Math.max(a.from, b.from) >= Math.min(PASS_CM, a.to - a.from, b.to - b.from);
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++)
      for (const a of lines[i])
        for (const b of lines[j]) {
          if (a.out === b.out || !passes(a, b)) continue;
          const off = a.face + a.out * Math.max(a.thick, b.thick) - b.face;
          if (Math.abs(off) <= CLOSE_CM) pairs.push({ a: a.roomId, b: b.roomId, off });
        }
  return pairs;
}

const left = (pairs: Pair[], at: Map<string, number>) => pairs.reduce((n, p) => n + Math.min(CLOSE_CM, Math.abs(p.off + (at.get(p.a) ?? 0) - (at.get(p.b) ?? 0))), 0);

/** Every room held in place by this one, through walls that already meet, but for the wall being closed. */
function heldWith(id: string, pairs: Pair[], but: Pair): Set<string> {
  const held = new Set([id]);
  const queue = [id];
  while (queue.length) {
    const at = queue.pop()!;
    for (const p of pairs) {
      if (p === but || Math.abs(p.off) > FINE_CM || (p.a !== at && p.b !== at)) continue;
      const other = p.a === at ? p.b : p.a;
      if (!held.has(other)) queue.push(other);
      held.add(other);
    }
  }
  return held;
}

const linked = (rooms: Room[]) => new Set(rooms.flatMap((r) => r.features.flatMap((f) => (f.sharedId ? [f.sharedId] : []))));
const area = (r: Room) => r.lengthCm * r.widthCm;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Move these rooms, keeping every door that joins two rooms. Null when that can't be done, or a room would end up over another. */
function shifted(all: Room[], ids: Set<string>, axis: "x" | "z", by: number, floor: Set<string>): Room[] | null {
  const key = axis === "x" ? "xCm" : "zCm";
  const projectId = all.find((r) => ids.has(r.id))!.projectId;
  let next = all.map((r) => (ids.has(r.id) ? { ...r, house: { ...r.house, [key]: r1(r.house[key] + by) } } : r));
  const before = linked(all);
  for (const id of ids) next = reconcileSharedDoors(next, projectId, { movedRoomId: id });
  const after = linked(next);
  if ([...before].some((id) => !after.has(id))) return null;
  const over = (rooms: Room[]) => new Set(overlappingRooms(rooms.filter((r) => floor.has(r.id))).map(([a, b]) => `${a.id} ${b.id}`));
  const was = over(all);
  return [...over(next)].some((pair) => !was.has(pair)) ? null : next;
}

/** Slide doors that only just miss the room behind them, so they come out in it. */
function slideDoors(rooms: Room[], floor: Set<string>): Room[] {
  const there = rooms.filter((r) => floor.has(r.id));
  let slid = false;
  const next = rooms.map((room) => {
    if (!floor.has(room.id)) return room;
    let features = room.features;
    for (const f of room.features) {
      if (f.sharedId || !isShareable(f) || ("leadsOutside" in f && f.leadsOutside) || otherSide(room, f, there)) continue;
      const free = (offsetCm: number) => offsetCm >= 0 && !features.some((o) => o.id !== f.id && o.wall === f.wall && o.offsetCm < offsetCm + f.widthCm && offsetCm < o.offsetCm + o.widthCm);
      for (let n = 1; n <= SLIDE_CM * 2; n++) {
        const offsetCm = r1(f.offsetCm + (n % 2 ? 1 : -1) * Math.ceil(n / 2));
        const at = { ...f, offsetCm };
        const back = free(offsetCm) ? otherSide(room, at, there) : null;
        if (!back) continue;
        features = features.map((o) => (o.id === f.id ? at : o));
        break;
      }
    }
    if (features === room.features) return room;
    slid = true;
    return { ...room, features, updatedAt: new Date().toISOString() };
  });
  return slid ? next : rooms;
}

/** This room's floor with its gaps closed and its doors joined. `rooms` comes back as it was when there is nothing to do. */
export function snapFloor(room: Room, rooms: Room[]): FloorSnap {
  const floor = new Set(floorRooms(room, rooms).filter((r) => !isOutside(r)).map((r) => r.id));
  let now = rooms;
  if (floor.size > 1)
    for (const axis of ["x", "z"] as const) {
      const start = now.filter((r) => floor.has(r.id));
      const size = new Map(start.map((r) => [r.id, area(r)]));
      const pairs = pairsAlong(axis, start);
      const at = new Map<string, number>();
      // each time round makes the floor fit better, so it always ends
      for (let turn = 0; turn < start.length * 2; turn++) {
        const was = left(pairs, at);
        const here = pairs.map((p) => ({ ...p, off: p.off + (at.get(p.a) ?? 0) - (at.get(p.b) ?? 0) }));
        const tries = here.flatMap((p) => {
          if (Math.abs(p.off) <= FINE_CM || Math.abs(p.off) > CLOSE_CM) return [];
          return ([[p.a, -p.off], [p.b, p.off]] as const).flatMap(([id, by]) => {
            const other = id === p.a ? p.b : p.a;
            return [new Set([id]), heldWith(id, here, p)].filter((ids) => !ids.has(other)).map((ids) => {
              const then = new Map(at);
              for (const i of ids) then.set(i, (then.get(i) ?? 0) + by);
              return { ids, by, then, gain: was - left(pairs, then), size: [...ids].reduce((n, i) => n + size.get(i)!, 0) };
            });
          });
        });
        const best = tries
          .filter((t) => t.gain > FINE_CM && [...t.then.values()].every((d) => Math.abs(d) <= CLOSE_CM))
          // the smaller room moves when either would do
          .sort((a, b) => (Math.abs(b.gain - a.gain) > 0.5 ? b.gain - a.gain : a.size - b.size));
        let done = false;
        for (const t of best) {
          const next = shifted(now, t.ids, axis, t.by, floor);
          if (!next) continue;
          now = next;
          for (const [id, d] of t.then) at.set(id, d);
          done = true;
          break;
        }
        if (!done) break;
      }
    }
  now = slideDoors(now, floor);
  now = reconcileSharedDoors(now, room.projectId);
  const before = linked(rooms);
  const was = new Map(rooms.map((r) => [r.id, r.house]));
  const moved = now.flatMap((r) => {
    const h = was.get(r.id)!;
    const cm = Math.hypot(r.house.xCm - h.xCm, r.house.zCm - h.zCm);
    return cm > 0.05 ? [{ id: r.id, name: r.name, cm: Math.round(cm) }] : [];
  });
  return { rooms: now, moved, joined: [...linked(now)].filter((id) => !before.has(id)).length };
}
