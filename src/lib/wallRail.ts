import { createFeature } from "./defaults";
import { POST_CM, type RailLayout, type RailRun } from "./furniture/stairRail";
import { isOpening, openingRect } from "./geometry/room";
import { wallsOf, type Wall } from "./geometry/shape";
import { connected, isStairs } from "./stairwells";
import { isOutsideAt, outsideWallsOf } from "./outsideWalls";
import type { BalconyFeature, RailDress, RailingFeature, Room, WallId } from "./types";

/**
 * Handrails where a wall has been taken away, and balconies. Everything is in
 * the wall's own frame, as features are: x along the wall, z into the room, the
 * wall's body between -t and 0. The plan and both 3D models draw from these.
 */

/** A balcony shallower than this can't be stood on: it is a rail across the doors. */
export const JULIET_CM = 25;
/** How thick a balcony is. */
export const BALCONY_SLAB_CM = 18;
export const isJuliet = (f: Pick<BalconyFeature, "depthCm">) => f.depthCm < JULIET_CM;
/** Shorter than this, a length of rail isn't worth having. */
const SHORTEST_CM = 14;
/** Room for a door's frame beside a rail. */
const ARCHITRAVE_CM = 6;

type Thick = (id: WallId) => number;
export type Span = [number, number];

/** What is left of `spans` without `cuts`. */
export function without(spans: Span[], cuts: Span[]): Span[] {
  return cuts.reduce((left, [a, b]) => left.flatMap(([x, y]): Span[] => (b <= x || a >= y ? [[x, y]] : ([[x, a], [b, y]] as Span[]).filter(([p, q]) => q - p > 0.01))), spans);
}

const railingsOn = (room: Pick<Room, "features">, wall: WallId) => room.features.filter((f): f is RailingFeature => f.type === "railing" && f.wall === wall);

/** Has the wall been taken away all along this stretch of it? */
export const railed = (room: Pick<Room, "features">, g: { wall: WallId; x0: number; x1: number }) => railingsOn(room, g.wall).some((f) => f.offsetCm <= g.x0 + 1 && f.offsetCm + f.widthCm >= g.x1 - 1);

/** The stretches of a wall that are still there, between its handrails. */
export function standing(room: Room, wall: WallId): Span[] {
  const w = wallsOf(room).find((x) => x.id === wall);
  return w ? without([[0, w.length]], railingsOn(room, wall).map((f): Span => [f.offsetCm, f.offsetCm + f.widthCm])).filter(([a, b]) => b - a > 1) : [];
}

/** Is a wall taken away right up to its start, or its end? */
function openTo(room: Pick<Room, "features">, w: Wall, end: "start" | "end"): boolean {
  return railingsOn(room, w.id).some((f) => (end === "start" ? f.offsetCm <= 1 : f.offsetCm + f.widthCm >= w.length - 1));
}

/** Are both walls at a corner taken away there, so nothing stands in it? `a` comes before `b` round the room. */
export function openCorner(room: Room, a: WallId, b: WallId): boolean {
  const walls = wallsOf(room);
  const [wa, wb] = [walls.find((w) => w.id === a), walls.find((w) => w.id === b)];
  return !!wa && !!wb && openTo(room, wa, "end") && openTo(room, wb, "start");
}

/** How far past a wall's end its rail goes (or, below 0, stops short), and whether it meets the next wall's rail there. */
function atCorner(room: Room, i: number, end: "start" | "end", thick: Thick): { past: number; meets: boolean } {
  const walls = wallsOf(room);
  const n = walls.length;
  const w = walls[i];
  const o = walls[(i + (end === "end" ? 1 : n - 1)) % n];
  const [p, q] = end === "end" ? [w, o] : [o, w];
  const sin = p.dir.x * q.dir.z - p.dir.z * q.dir.x;
  const cos = p.dir.x * q.dir.x + p.dir.z * q.dir.z;
  const meets = openTo(room, o, end === "end" ? "start" : "end");
  if (Math.abs(sin) < 0.2) return { past: 0, meets: false };
  // the lines down the middles of the two walls cross here
  if (meets) return { past: (thick(o.id) / 2 - (thick(w.id) / 2) * cos) / sin, meets };
  // at an inside corner the next wall's own body is in the way
  return { past: sin < 0 ? -thick(o.id) : 0, meets };
}

/** A stretch of a railing's opening: `x0` to `x1` is its floor, and the rail along it. */
export interface RailPiece {
  x0: number;
  x1: number;
  /** It carries on round the corner. */
  meets: { start: boolean; end: boolean };
}

/** The lengths of rail in an opening: all of it, but for doors in it and where stairs come up through it. */
export function railPieces(room: Room, f: RailingFeature, thick: Thick = () => room.wallThicknessCm): RailPiece[] {
  const walls = wallsOf(room);
  const i = walls.findIndex((w) => w.id === f.wall);
  if (i < 0) return [];
  const len = walls[i].length;
  const [a, b] = [Math.max(0, f.offsetCm), Math.min(len, f.offsetCm + f.widthCm)];
  if (b - a < 1) return [];
  const start = a <= 1 ? atCorner(room, i, "start", thick) : null;
  const end = b >= len - 1 ? atCorner(room, i, "end", thick) : null;
  const [x0, x1] = [a - (start?.past ?? 0), b + (end?.past ?? 0)];
  const cuts: Span[] = [
    ...room.features.filter((o) => o.id !== f.id && o.wall === f.wall && o.type !== "railing" && isOpening(o)).map((o): Span => [o.offsetCm, o.offsetCm + o.widthCm]),
    ...(room.wells?.gaps ?? []).filter((g) => g.wall === f.wall).map((g): Span => [g.x0, g.x1]),
  ];
  return without([[x0, x1]], cuts)
    .filter(([p, q]) => q - p >= SHORTEST_CM)
    .map(([p, q]) => ({ x0: p, x1: q, meets: { start: p === x0 && !!start?.meets, end: q === x1 && !!end?.meets } }));
}

const level = (at: { x: number; z: number }, dir: { x: number; z: number }, out: { x: number; z: number }, s0: number, s1: number): RailRun => ({ at, dir, s0, s1, y0: 0, slope: 0, going: 0, rise: 0, treads: 0, out });

/** The rail along the middle of where the wall was. */
export function railingLayout(room: Room, f: RailingFeature, t: number, thick?: Thick): RailLayout {
  const L: RailLayout = { heightCm: f.heightCm, banisters: [], posts: [], handrails: [], risers: [] };
  const z = -t / 2;
  const post = (x: number) => L.posts.push({ x, z, y0: 0, y1: f.heightCm });
  for (const p of railPieces(room, f, thick)) {
    const s0 = p.meets.start ? p.x0 : p.x0 + POST_CM / 2;
    const s1 = p.meets.end ? p.x1 : p.x1 - POST_CM / 2;
    L.banisters.push(level({ x: 0, z }, { x: 1, z: 0 }, { x: 0, z: -1 }, s0, s1));
    // the post in a corner belongs to the wall that starts there
    post(s0);
    if (!p.meets.end) post(s1);
  }
  return L;
}

/** The rail round a balcony: across the front and back to the wall at each end, or only across for a Juliet balcony. */
export function balconyLayout(f: BalconyFeature, t: number): RailLayout {
  const L: RailLayout = { heightCm: f.heightCm, banisters: [], posts: [], handrails: [], risers: [] };
  const h = POST_CM / 2;
  const [x0, x1] = [f.offsetCm + h, f.offsetCm + f.widthCm - h];
  const wall = -t - h;
  const front = isJuliet(f) ? wall - Math.max(0, f.depthCm - POST_CM) : -t - f.depthCm + h;
  const post = (x: number, z: number) => L.posts.push({ x, z, y0: 0, y1: f.heightCm });
  L.banisters.push(level({ x: 0, z: front }, { x: 1, z: 0 }, { x: 0, z: -1 }, x0, x1));
  post(x0, front);
  post(x1, front);
  if (isJuliet(f)) return L;
  for (const [x, out] of [[x0, -1], [x1, 1]]) {
    L.banisters.push(level({ x, z: wall }, { x: 0, z: -1 }, { x: out, z: 0 }, 0, wall - front));
    post(x, wall);
  }
  return L;
}

/** The longest stretch of a wall with no doors or windows in it, and no other room up against the back of it. */
export function freeStretch(room: Room, wall: WallId, rooms: Room[]): Span | null {
  const w = wallsOf(room).find((x) => x.id === wall);
  if (!w) return null;
  const covered = outsideWallsOf(rooms).get(room.id)?.[wall]?.covered ?? [];
  const taken: Span[] = [
    ...room.features.filter((f) => f.wall === wall && f.type !== "balcony").map((f): Span => [(openingRect(f)?.x0 ?? f.offsetCm) - ARCHITRAVE_CM, f.offsetCm + f.widthCm + ARCHITRAVE_CM]),
    ...covered.map((c): Span => [c.x0, c.x1]),
  ];
  const best = without([[0, w.length]], taken).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  return best && best[1] - best[0] >= 30 ? best : null;
}

/** The look of the rail on the stairs in a home, if it has one: the nearest floors first. */
function stairsLook(room: Room, home: Room[]): RailDress | null {
  const stairs = [...home].sort((a, b) => Math.abs(a.house.level - room.house.level + 0.5) - Math.abs(b.house.level - room.house.level + 0.5)).flatMap((r) => r.furniture.filter(isStairs))[0];
  if (!stairs) return null;
  const { railStyle, railColor, railFinish, railShape, barColor, postTop } = stairs.params;
  return { accentColor: stairs.accentColor, ...(stairs.finish?.accent ? { finish: { accent: stairs.finish.accent } } : {}), params: { railStyle, railColor, railFinish, railShape, barColor, postTop, banister: "right" } };
}

/** A new handrail or balcony on a wall. A handrail takes all of the wall that can be opened up, and matches the stairs. */
export function createRail(type: "railing" | "balcony", wall: WallId, room: Room, all: Room[]): RailingFeature | BalconyFeature {
  const home = all.filter((r) => r.projectId === room.projectId);
  const f = createFeature(type, wall, room) as RailingFeature | BalconyFeature;
  if (f.type === "balcony") {
    // round the widest way out there is
    const door = room.features.filter((x) => x.wall === wall && (x.type === "door" || (x.type === "window" && x.style && x.style !== "window"))).sort((a, b) => b.widthCm - a.widthCm)[0];
    const len = wallsOf(room).find((w) => w.id === wall)!.length;
    if (door) f.offsetCm = Math.round(Math.max(0, Math.min(len - f.widthCm, door.offsetCm + door.widthCm / 2 - f.widthCm / 2)));
    return f;
  }
  const free = freeStretch(room, wall, home);
  if (free) Object.assign(f, { offsetCm: Math.round(free[0] * 10) / 10, widthCm: Math.round((free[1] - free[0]) * 10) / 10 });
  const look = stairsLook(room, home);
  if (look) f.rail = look;
  // looking down on the stairs, it is indoors whatever is beyond them
  const over = connected(home.map((r) => (r.id === room.id ? { ...r, features: [...room.features, f] } : r))).find((r) => r.id === room.id)?.wells?.over.find((o) => o.featureId === f.id);
  // past the stairs there would be nothing to see over it
  if (over) Object.assign(f, { offsetCm: Math.round(over.x0 * 10) / 10, widthCm: Math.round((over.x1 - over.x0) * 10) / 10 });
  const outside = !over && isOutsideAt(outsideWallsOf(home).get(room.id)?.[wall], f.offsetCm + f.widthCm / 2);
  if (outside) Object.assign(f, { outside: true, heightCm: room.house.level > 0 ? 110 : 90 });
  return f;
}
