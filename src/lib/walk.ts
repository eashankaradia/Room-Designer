import { groundAt } from "./garden/ground";
import type { ArchitecturalFeature, FurniturePlacement, Room, SavedView } from "./types";
import { seatsIn, type Seat } from "./furniture/people";
import { footprintParts } from "./geometry/furniture";
import { wallFrame, wallToPlan } from "./geometry/room";
import { pointInPolygon, pointInRoom, type Pt } from "./geometry/shape";
import { distanceToWall } from "./views";
import { seatedChair } from "./people/chairs";
import { Floor, inTheWay, type FloorRoom } from "./people/floor";
import { seatPlaces } from "./people/places";

/**
 * Walking round a room at eye level: where you start, where you can go, what
 * you can sit on and how much you see. Plan centimetres; headings are radians
 * clockwise from north (-Z), as the walking camera turns.
 */

/** You squeeze past things closer than the room's people do, or some of a full room couldn't be reached. */
const SLIM = { wall: 20, piece: 12, low: 5 };
/** When even that leaves nowhere to stand. */
const THIN = { wall: 8, piece: 3, low: 1 };

export function walkFloor(room: FloorRoom): Floor {
  const floor = new Floor(room, SLIM);
  return floor.area.some((a) => a > 0) ? floor : new Floor(room, THIN);
}

/** The way from one point to another, as a heading. */
export const headingTo = (a: Pt, b: Pt) => Math.atan2(b.x - a.x, -(b.z - a.z));
const ahead = (h: number): Pt => ({ x: Math.sin(h), z: -Math.cos(h) });
/** The nearest way round from one heading to another. */
export const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Is this point inside something: a view saved before a wardrobe was put there? */
export function buried(room: FloorRoom, p: Pt & { y: number }): boolean {
  return room.furniture.some((f) => inTheWay(f) && f.elevationCm < p.y && f.elevationCm + f.heightCm > p.y && footprintParts(f).some((shape) => pointInPolygon(shape, p)));
}

/** Room enough round you to feel you are standing in the open (cm). */
const OPEN = 90;

/**
 * Where a walk starts: on clear floor, never on, in or under furniture, with
 * space round it, looking down the longest open stretch. Null only when the
 * room has no clear floor at all.
 */
export function startSpot(room: FloorRoom, floor = walkFloor(room)): (Pt & { heading: number }) | null {
  const size = new Map<number, number>();
  for (const a of floor.area) if (a) size.set(a, (size.get(a) ?? 0) + 1);
  const most = Math.max(0, ...size.values());
  const main = [...size].find(([, n]) => n === most)?.[0];
  if (!main) return null;
  const others = room.furniture.filter((f) => f.category === "person");
  /** How far the floor stays clear in a direction. */
  const clear = (p: Pt, h: number, max: number) => {
    const d = ahead(h);
    let n = 0;
    while (n < max && floor.free({ x: p.x + d.x * (n + 10), z: p.z + d.z * (n + 10) })) n += 10;
    return n;
  };
  const cells: number[] = [];
  floor.area.forEach((a, n) => a === main && cells.push(n));
  const every = Math.max(1, Math.floor(cells.length / 350));
  const around = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
  let best: (Pt & { heading: number }) | null = null;
  let top = -Infinity;
  for (let i = 0; i < cells.length; i += every) {
    const p = floor.centre(cells[i]);
    const space = Math.min(...around.map((h) => clear(p, h, OPEN)));
    const met = others.some((o) => Math.hypot(o.xCm - p.x, o.zCm - p.z) < 60) ? 200 : 0;
    for (const h of around) {
      const d = ahead(h);
      const score = space * 1.5 + clear(p, h, 250) * 0.5 + Math.min(600, distanceToWall(room, p.x, p.z, d.x, d.z)) * 0.3 - met;
      if (score > top) {
        top = score;
        best = { ...p, heading: h };
      }
    }
  }
  return best;
}

/** One step, sliding along whatever is in the way instead of stopping dead. */
export function step(room: FloorRoom, floor: Floor, from: Pt, dx: number, dz: number): Pt {
  const far = Math.hypot(dx, dz);
  if (!far) return from;
  let p = from;
  const n = Math.ceil(far / 4);
  for (let i = 0; i < n; i++) {
    const next = [0, 25, -25, 50, -50, 75, -75]
      .map((deg) => {
        const a = (deg * Math.PI) / 180;
        const k = Math.cos(a) / n;
        return { x: p.x + (dx * Math.cos(a) - dz * Math.sin(a)) * k, z: p.z + (dx * Math.sin(a) + dz * Math.cos(a)) * k };
      })
      // somewhere nobody can stand (a saved view hard against a wall): any way out will do
      .find((q) => floor.free(q) || (!floor.free(p) && pointInRoom(room, q)));
    if (!next) break;
    p = next;
  }
  return p;
}

/* ------------------------------- Sitting down ------------------------------ */

/** Eyes above the seat for someone whose eyes are 160 cm up when they stand. */
const SEATED_EYES = 72;
const STANDING_EYES = 160;
/** Leaning back: the eyes are a little behind the middle of the seat. */
const LEAN = 12;

export interface SitPlace {
  seat: Seat;
  /** Where your eyes are, and the way you face. */
  eye: Pt & { y: number };
  heading: number;
  /** Where you stand before sitting down and after getting up. */
  stand: Pt;
  /** A chair that is pulled out, or drawn up, while you sit on it: which pieces move, and by how much. */
  chair: { ids: string[]; by: Pt } | null;
}

function sitPlace(room: FloorRoom, seat: Seat, stand: Pt, eyeHeightCm: number): SitPlace {
  const a = (seat.rotationDeg * Math.PI) / 180;
  const f = { x: -Math.sin(a), z: Math.cos(a) };
  const c = seatedChair(room, seat);
  const back = c?.seated ?? 0;
  const by = { x: -f.x * back, z: -f.z * back };
  return {
    seat,
    eye: { x: seat.xCm + by.x - f.x * LEAN, z: seat.zCm + by.z - f.z * LEAN, y: seat.seatCm + SEATED_EYES * (eyeHeightCm / STANDING_EYES) },
    heading: Math.atan2(f.x, -f.z),
    stand,
    chair: c && back ? { ids: c.ids, by } : null,
  };
}

/** Everywhere you can sit: not where someone already does. */
export function sitPlaces(room: FloorRoom, floor: Floor, eyeHeightCm: number): SitPlace[] {
  const taken = room.furniture.filter((f) => f.category === "person" && f.params.pose === "sit");
  const stands = new Map(seatPlaces(room, floor).map((s) => [`${s.xCm},${s.zCm}`, s.stand]));
  return seatsIn(room).flatMap((s) => {
    if (taken.some((t) => Math.hypot(t.xCm - s.xCm, t.zCm - s.zCm) < 15)) return [];
    const stand = stands.get(`${s.xCm},${s.zCm}`) ?? floor.nearest({ x: s.xCm, z: s.zCm });
    return stand ? [sitPlace(room, s, stand, eyeHeightCm)] : [];
  });
}

/** The seat you mean: the nearest, counting those in front of you as nearer than those behind. */
export function seatToTake(places: SitPlace[], at: Pt, heading: number): SitPlace | null {
  const cost = (p: SitPlace) => {
    const to = { x: p.seat.xCm, z: p.seat.zCm };
    return Math.hypot(to.x - at.x, to.z - at.z) * (1.5 - 0.5 * Math.cos(turnBetween(heading, headingTo(at, to))));
  };
  return places.reduce<SitPlace | null>((best, p) => (!best || cost(p) < cost(best) ? p : best), null);
}

/** Has a piece got anywhere to sit? */
export const canSitOn = (p: FurniturePlacement) => seatsIn({ furniture: [p] }).length > 0;

/** The seat a saved view was taken from, if it was: views are kept as a place and a height only. */
export function seatOfView(room: Room, places: SitPlace[], eye: Pt & { y: number }): SitPlace | null {
  const near = places.filter((p) => Math.hypot(p.seat.xCm - eye.x, p.seat.zCm - eye.z) < 40 && Math.abs(p.eye.y - eye.y) < 12);
  return near.sort((a, b) => Math.hypot(a.seat.xCm - eye.x, a.seat.zCm - eye.z) - Math.hypot(b.seat.xCm - eye.x, b.seat.zCm - eye.z))[0] ?? null;
}

/* ------------------------------- Side vision ------------------------------- */

/**
 * What a pair of eyes takes in while looking straight ahead, in degrees from
 * the middle: about 100 to either side, 60 up (the brow is in the way) and 70
 * down. The usual figures for an adult.
 */
export const SIGHT = { side: 100, up: 60, down: 70 };

/** Is something this far to the side and up (degrees, from straight ahead) in sight? */
export function inSight(side: number, up: number): boolean {
  return (side / SIGHT.side) ** 2 + (up / (up > 0 ? SIGHT.up : SIGHT.down)) ** 2 <= 1;
}

/* --------------------------------- Pace ----------------------------------- */

/**
 * Getting up to speed and slowing down again: the speed after `dt` seconds of
 * heading for `target`, and how far that takes you. Worked out exactly, so it
 * comes to the same however many pictures a second are drawn.
 */
export function pace(speed: number, target: number, dt: number, settle: number): { speed: number; moved: number } {
  const left = Math.exp(-dt / settle);
  return { speed: target + (speed - target) * left, moved: target * dt + (speed - target) * settle * (1 - left) };
}

/* ----------------------------- To the next room ---------------------------- */

/** How far inside the next room you come to a stand (cm). */
const STEP_IN = 75;

/** Just inside the door `twin` of the next room, looking in: a view to walk on from. */
export function viewThrough(next: Room, twin: ArchitecturalFeature, eyeHeightCm: number): SavedView {
  const frame = wallFrame(next, twin.wall);
  const u = twin.offsetCm + twin.widthCm / 2;
  const door = wallToPlan(frame, u, 0);
  const into = wallToPlan(frame, u, 100);
  const inside = wallToPlan(frame, u, STEP_IN);
  const at = walkFloor(next).nearest(inside) ?? inside;
  // a terrace outside the door may be raised
  const under = groundAt(at.x, at.z, next.furniture.filter((f) => f.category === "gardenArea"));
  const y = (Math.min(eyeHeightCm, next.ceilingHeightCm - 10) + under) / 100;
  const scene = (p: Pt): [number, number, number] => [(p.x - next.lengthCm / 2) / 100, y, (p.z - next.widthCm / 2) / 100];
  return { id: "through", name: "", mode: "walk", projection: "perspective", position: scene(at), target: scene({ x: at.x + into.x - door.x, z: at.z + into.z - door.z }), createdAt: "" };
}

/** The most a walk shows from top to bottom and from side to side (degrees). */
const LENS = { tall: 70, wide: 84, least: 50 };
/**
 * How much of the room a walk shows from top to bottom, for a view this many
 * times as wide as it is tall. 70 degrees suits a phone held upright, but on a
 * wide screen it took in over 100 from side to side, which stretches whatever
 * is near the edges, and what is outside the windows most of all.
 */
export function walkLens(aspect: number): number {
  const rad = Math.PI / 180;
  const fits = (2 * Math.atan(Math.tan((LENS.wide / 2) * rad) / Math.max(0.1, aspect))) / rad;
  return Math.min(LENS.tall, Math.max(LENS.least, fits));
}
