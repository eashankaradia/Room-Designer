import { roomToHouse } from "../house";
import { wallsOf } from "../geometry/shape";
import type { Room, Street, WallId } from "../types";
import { drivesIn } from "./drives";
import { boundaryThickness, boundaryOf, isGarden } from "./boundaries";

/**
 * The road and pavement past the front gardens and driveways of a home.
 * Places side by side on the same road share one: it is worked out for all of
 * them together, so it runs straight past, with the kerb lowered at each
 * driveway. Measured along the side it runs past (cm): `u` from the side's
 * left corner as you look at it from inside, `out` away from the plot.
 */

export const STREET_LIMITS = { pavementCm: { min: 0, max: 600 }, roadCm: { min: 200, max: 1500 } } as const;
/** How far the road is below the pavement, and the kerb where cars cross. */
export const KERB_CM = 10;
export const DROPPED_KERB_CM = 2.5;
/** The pavement across the road. */
export const FAR_PAVEMENT_CM = 180;
/** How far the road carries on past the plots in 3D, and on the plans. */
export const STREET_BEYOND_CM = 6000;
export const PLAN_BEYOND_CM = 150;
/** The same, looking at the place as a model with nothing round it. */
export const MODEL_BEYOND_CM = 300;

export interface StreetRun {
  side: WallId;
  from: number;
  to: number;
  /** Where the pavement starts, the near kerb line and the far one. */
  start: number;
  kerb: number;
  farKerb: number;
  /** Stretches of lowered kerb. */
  drops: [number, number][];
  /** The place that draws it when the whole house is drawn at once. */
  leader: string;
}

export const defaultStreet = (side: WallId, droppedKerb: boolean): Street => ({ side, pavementCm: 200, roadCm: 550, droppedKerb });

const sideInHouse = (room: Room, side: WallId) => {
  const w = wallsOf(room).find((x) => x.id === side);
  if (!w) return null;
  const a = roomToHouse(room, w.a.x, w.a.z);
  const b = roomToHouse(room, w.b.x, w.b.z);
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 1) return null;
  const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  // away from the plot: the wall's inward normal, turned round
  return { a, len, dir, out: { x: dir.z, z: -dir.x } };
};

/** How close to its edge a driveway stops for cars to cross the pavement there. */
const CROSSING_CM = 60;

type SideLine = NonNullable<ReturnType<typeof sideInHouse>>;

/** The sides of a place in one line by the road, as where they start and end along the one its road is on: a fence and an open driveway next to each other are two. */
const frontage = (o: Room, s: SideLine) =>
  wallsOf(o).flatMap((w) => {
    const t = sideInHouse(o, w.id);
    if (!t || t.out.x * s.out.x + t.out.z * s.out.z < 0.999 || Math.abs((t.a.x - s.a.x) * s.out.x + (t.a.z - s.a.z) * s.out.z) > 1) return [];
    const from = (t.a.x - s.a.x) * s.dir.x + (t.a.z - s.a.z) * s.dir.z;
    return [{ id: w.id, from, to: from + t.len }];
  });

/** Where cars come over the pavement, along the side by the road: at the driveways in a garden, or all of it. */
function crossings(o: Room, s: SideLine, from: number, to: number): [number, number][] {
  const found = drivesIn(o).flatMap((poly): [number, number][] => {
    const at = poly.map((p) => ({ u: (p.x - s.a.x) * s.dir.x + (p.z - s.a.z) * s.dir.z, out: (p.x - s.a.x) * s.out.x + (p.z - s.a.z) * s.out.z }));
    const near = at.filter((p) => p.out > -CROSSING_CM).map((p) => Math.min(to, Math.max(from, p.u)));
    const [a, b] = [Math.min(...near), Math.max(...near)];
    return b - a > 50 ? [[a, b]] : [];
  });
  return found.length ? found : [[from, to]];
}

/** Places whose sides are further apart than this are on different roads. */
const SAME_ROAD_CM = 250;

/** The road past a front garden or driveway, running `beyond` cm further each way than the plots on it. */
export function streetOf(room: Room, rooms: Room[], beyond: number): StreetRun | null {
  const here = isGarden(room) && room.street ? sideInHouse(room, room.street.side) : null;
  if (!here) return null;
  const run = { from: 0, to: here.len, start: 0, pavement: 0, road: 0, drops: [] as [number, number][], leader: "" };
  for (const o of rooms) {
    if (o.projectId !== room.projectId || !o.street || !isGarden(o)) continue;
    const s = sideInHouse(o, o.street.side);
    if (!s || s.out.x * here.out.x + s.out.z * here.out.z < 0.999) continue;
    const d = { x: s.a.x - here.a.x, z: s.a.z - here.a.z };
    const out = d.x * here.out.x + d.z * here.out.z;
    if (Math.abs(out) > SAME_ROAD_CM) continue;
    const u = d.x * here.dir.x + d.z * here.dir.z;
    run.leader ||= o.id;
    const sides = frontage(o, s);
    const [from, to] = [Math.min(...sides.map((f) => f.from)), Math.max(...sides.map((f) => f.to))];
    run.from = Math.min(run.from, u + from);
    run.to = Math.max(run.to, u + to);
    run.start = Math.max(run.start, ...sides.map((f) => out + boundaryThickness(boundaryOf(o, f.id))));
    run.pavement = Math.max(run.pavement, o.street.pavementCm);
    run.road = Math.max(run.road, o.street.roadCm);
    if (o.street.droppedKerb) run.drops.push(...crossings(o, s, from, to).map(([a, b]): [number, number] => [u + a, u + b]));
  }
  const kerb = run.start + run.pavement;
  return {
    side: room.street!.side,
    from: run.from - beyond,
    to: run.to + beyond,
    start: run.start,
    kerb,
    farKerb: kerb + run.road,
    drops: run.drops.sort((p, q) => p[0] - q[0]),
    leader: run.leader || room.id,
  };
}

/** How far the top of the near kerb is below the pavement at `u`: nothing, or lowered with a slope either side. */
export function kerbDrop(run: Pick<StreetRun, "drops">, u: number): number {
  const slope = 90;
  let k = 0;
  for (const [a, b] of run.drops) {
    const outside = Math.max(a - u, u - b, 0);
    k = Math.max(k, 1 - outside / slope);
  }
  return Math.max(0, k) * (KERB_CM - DROPPED_KERB_CM);
}

/** One room per road: the ones that draw it in the whole-house views. */
export const streetLeaders = (rooms: Room[]): Room[] => rooms.filter((r) => streetOf(r, rooms, 0)?.leader === r.id);

/** Corners of the near and far edges of the whole street in house coordinates, for framing the plan. */
export function streetCorners(room: Room, rooms: Room[], beyond: number): { x: number; z: number }[] {
  const run = streetOf(room, rooms, beyond);
  const s = run && sideInHouse(room, run.side);
  if (!run || !s) return [];
  const at = (u: number, out: number) => ({ x: s.a.x + s.dir.x * u + s.out.x * out, z: s.a.z + s.dir.z * u + s.out.z * out });
  return [at(run.from, run.start), at(run.to, run.start), at(run.to, run.farKerb + FAR_PAVEMENT_CM), at(run.from, run.farKerb + FAR_PAVEMENT_CM)];
}

/** Where the pavement starts to slope down to a lowered kerb. The ground around is left open from here, or it would show through the slope. */
export const RAMP_CM = 60;
export const KERB_WIDTH_CM = 12.5;
export const sunkFrom = (run: Pick<StreetRun, "kerb">) => Math.max(0, run.kerb - KERB_WIDTH_CM - RAMP_CM);

/** The sunken road, with the slope down to it, in house coordinates (x0, z0, x1, z1), so the ground around can be left open over it. */
export function roadRect(room: Room, rooms: Room[], beyond: number): [number, number, number, number] | null {
  const run = streetOf(room, rooms, beyond);
  const s = run && sideInHouse(room, run.side);
  if (!run || !s) return null;
  const at = (u: number, out: number) => ({ x: s.a.x + s.dir.x * u + s.out.x * out, z: s.a.z + s.dir.z * u + s.out.z * out });
  const p = at(run.from, sunkFrom(run));
  const q = at(run.to, run.farKerb);
  return [Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)];
}
