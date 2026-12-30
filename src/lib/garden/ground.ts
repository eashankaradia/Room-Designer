import type { FurniturePlacement, Room } from "../types";
import { roomToHouse } from "../house";
import { turnY } from "../doorways";
import { outerCorners, pointInPolygon, type Pt, type Wall } from "../geometry/shape";
import { areaPolygon, areaPolygonInPlan, cutShape, fromPlan, inArea, outlineOf, polygonAreaCm2, toPlan } from "../geometry/areaShape";
import { isGarden } from "./boundaries";
import { houseInRoom } from "./outside";
import { digsIn, isGround, isShaped, sizeOf, stepOutline, surfaceOf } from "./terrain";

/**
 * The height of the ground in a garden: 0 on the lawn, or the top of the
 * highest patio, path or deck laid under a point, wherever on its slope or its
 * steps that is. Things stand on it, and go up and down with it. How one area
 * lies is in terrain.ts; how they lie on and in each other is here.
 */

type Area = Pick<FurniturePlacement, "id" | "category" | "xCm" | "zCm" | "widthCm" | "depthCm" | "heightCm" | "elevationCm" | "rotationDeg" | "params">;

/** Is a plan point on this area? Round ones are ovals; drawn ones are their own outline. */
export function onArea(a: Area, x: number, z: number): boolean {
  if (outlineOf(a)) return inArea(a, x, z);
  if (a.params.area === "steps" && a.params.shape === "round") return pointInPolygon(stepOutline(a, 0), fromPlan(a, { x, z }), 0.01);
  const r = (a.rotationDeg * Math.PI) / 180;
  const dx = x - a.xCm;
  const dz = z - a.zCm;
  const u = (dx * Math.cos(r) + dz * Math.sin(r)) / (a.widthCm / 2);
  const v = (-dx * Math.sin(r) + dz * Math.cos(r)) / (a.depthCm / 2);
  return a.params.shape === "round" ? u * u + v * v <= 1 : Math.abs(u) <= 1 && Math.abs(v) <= 1;
}

/** Centres of a run of stepping stones, in the piece's own frame (cm). */
export function steppingStones(widthCm: number, depthCm: number): { x: number; z: number; r: number }[] {
  const n = Math.max(1, Math.round(depthCm / 62));
  const r = Math.min(widthCm / 2, 27);
  return Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * Math.max(0, widthCm / 2 - r) * 0.7, z: -depthCm / 2 + ((i + 0.5) * depthCm) / n, r }));
}

/** Is a plan point covered, so no grass grows there? */
export function coversGrass(a: Area, x: number, z: number): boolean {
  if (outlineOf(a)) return inArea(a, x, z, 3);
  if (a.params.area !== "steppingStones") return onArea({ ...a, widthCm: a.widthCm + 6, depthCm: a.depthCm + 6 }, x, z);
  const t = (a.rotationDeg * Math.PI) / 180;
  const u = (x - a.xCm) * Math.cos(t) + (z - a.zCm) * Math.sin(t);
  const v = -(x - a.xCm) * Math.sin(t) + (z - a.zCm) * Math.cos(t);
  return steppingStones(a.widthCm, a.depthCm).some((s) => Math.hypot(u - s.x, v - s.z) < s.r + 3);
}

/**
 * How far an area is lifted (cm) where it lies over others at the same height:
 * a hair for each, so the later one is seen and the two don't flicker.
 */
export function liftOver(p: Area, all: Area[]): number {
  const flush = (o: Area) => !isShaped(o) && !isShaped(p) && Math.abs(o.elevationCm + o.heightCm - p.elevationCm - p.heightCm) < 0.6;
  const at = all.findIndex((o) => o.id === p.id);
  if (p.category !== "gardenArea" || at < 0) return 0;
  const reach = (o: Area) => Math.hypot(o.widthCm, o.depthCm) / 2;
  const under = all.slice(0, at).filter((o) => o.category === "gardenArea" && flush(o) && Math.hypot(o.xCm - p.xCm, o.zCm - p.zCm) < reach(o) + reach(p));
  return Math.min(6, under.length) * 0.2;
}

/** The outside of every room on the garden's level, in the garden's own plan. */
export function houseOutlines(garden: Room, rooms: Room[]): Pt[][] {
  const at = houseInRoom(garden);
  return rooms
    .filter((r) => r.projectId === garden.projectId && !isGarden(r) && r.house.level === garden.house.level)
    .map((r) =>
      outerCorners(r, r.wallThicknessCm).map((q) => {
        const h = roomToHouse(r, q.x, q.z);
        const g = turnY(h.x, h.z, at.turnDeg);
        return { x: g.x + at.x, z: g.z + at.z };
      }),
    );
}

/** The stretches of a garden's side, along it in cm, where a room of the house stands in place of the fence. */
export function houseAlong(wall: Pick<Wall, "a" | "dir" | "normal" | "length">, houses: Pt[][]): [number, number][] {
  // a little outside the line, where a fence would stand
  const at = (t: number): Pt => ({ x: wall.a.x + wall.dir.x * t - wall.normal.x * 4, z: wall.a.z + wall.dir.z * t - wall.normal.z * 4 });
  const start = at(0);
  const out: [number, number][] = [];
  for (const h of houses) {
    const hits = h.flatMap((p, i) => {
      const q = h[(i + 1) % h.length];
      const off = (r: Pt) => (r.x - start.x) * wall.normal.x + (r.z - start.z) * wall.normal.z;
      const [a, b] = [off(p), off(q)];
      if (a > 0 === b > 0) return [];
      const k = a / (a - b);
      return [(p.x + (q.x - p.x) * k - start.x) * wall.dir.x + (p.z + (q.z - p.z) * k - start.z) * wall.dir.z];
    });
    const cuts = [0, ...hits.filter((t) => t > 0 && t < wall.length), wall.length].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 1 && pointInPolygon(h, at((cuts[i] + cuts[i - 1]) / 2))) out.push([cuts[i - 1], cuts[i]]);
  }
  // rooms side by side make one stretch
  return out.sort((a, b) => a[0] - b[0]).reduce<[number, number][]>((m, [f, t]) => {
    const last = m[m.length - 1];
    if (last && f - last[1] < 60) last[1] = Math.max(last[1], t);
    else m.push([f, t]);
    return m;
  }, []);
}

type Placed = Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "rotationDeg"> & Partial<Pick<FurniturePlacement, "params">>;

/** The rooms standing on or near an area, in the area's own frame (cm). */
export function housesOn(p: Placed, garden: Room, rooms: Room[]): Pt[][] {
  const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
  return houseOutlines(garden, rooms)
    .map((pts) => pts.map((q) => fromPlan(p, q)))
    .filter((pts) => Math.min(...pts.map((q) => q.x)) < hw && Math.max(...pts.map((q) => q.x)) > -hw && Math.min(...pts.map((q) => q.z)) < hd && Math.max(...pts.map((q) => q.z)) > -hd);
}

/**
 * What is left of a patio, deck or lawn where the house doesn't stand on it,
 * in pieces in its own frame (cm), or null when that's all of it. One laid up
 * to a bay goes round it instead of showing through its floor.
 */
export function areaRoundHouse(p: Placed, garden: Room, rooms: Room[]): Pt[][] | null {
  const house = housesOn(p, garden, rooms);
  if (!house.length) return null;
  const shape = areaPolygon({ ...p, params: p.params ?? {} });
  const out = cutShape(shape, house);
  const left = out.reduce((n, q) => n + polygonAreaCm2(q), 0);
  // wholly under the house it is left as it is, to be seen and moved
  return left < 100 || left > polygonAreaCm2(shape) - 1 ? null : out;
}

const covers = (a: Area, x: number, z: number) => isGround(a) && onArea(a, x, z);

/** The part of the list that says what the ground is at a point: the highest area there, unless one dug into it leaves less. */
export function groundArea<A extends Area>(x: number, z: number, areas: A[]): A | null {
  const here = areas.filter((a) => a.category === "gardenArea" && covers(a, x, z));
  if (!here.length) return null;
  const height = (a: A) => a.elevationCm + surfaceOf(a).at(fromPlan(a, { x, z }));
  const dug = here.filter(digsIn);
  // inside a hollow, only what is in it counts: a deck or a flight of steps down there
  const pit = dug.length ? dug.reduce((m, a) => (sizeOf(a) < sizeOf(m) ? a : m)) : null;
  const left = pit ? here.filter((a) => a === pit || sizeOf(a) < sizeOf(pit)) : here;
  return left.reduce((m, a) => (height(a) > height(m) ? a : m));
}

/** Height of the ground at a point (cm): 0 on the lawn. */
export function groundAt(x: number, z: number, areas: Area[]): number {
  const a = groundArea(x, z, areas);
  if (!a) return 0;
  const h = a.elevationCm + surfaceOf(a).at(fromPlan(a, { x, z }));
  return digsIn(a) ? h : Math.max(0, h);
}

/** The height a piece stands at: that of the ground under its middle. */
export function groundUnder(p: { id?: string; xCm: number; zCm: number }, others: Area[]): number {
  return Math.round(groundAt(p.xCm, p.zCm, others.filter((o) => o.id !== p.id)) * 10) / 10;
}

/** Edges in plan with a point about every `gap` cm. */
function round(pts: Pt[], gap: number): Pt[] {
  return pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.min(12, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / gap)));
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
  });
}

/** Does `p` lie wholly on `o`, a bigger area? */
function liesOn(p: Area, o: Area): boolean {
  if (o.id === p.id || !isGround(o) || sizeOf(o) <= sizeOf(p) || Math.hypot(o.xCm - p.xCm, o.zCm - p.zCm) > Math.hypot(o.widthCm, o.depthCm) / 2) return false;
  return areaPolygonInPlan(p).every((q) => inArea(o, q.x, q.z, 1));
}

/** Least difference in height at which one area is laid on top of another; thinner ones just overlap, as they always did. */
const LEVEL_CM = 5;

/**
 * The height an area is laid at: 0 on the garden's own ground, or the top of
 * a raised or dug out area it lies wholly on. On a slope it is level with the
 * highest ground under it, and is built up below. Steps start where their foot is.
 */
export function baseUnder(p: Area, all: Area[]): number {
  if (p.category !== "gardenArea") return 0;
  if (p.params.area === "steps") {
    // steps stand where their foot is, however far their top reaches onto what they lead up to
    const foot = toPlan(p, { x: 0, z: p.depthCm * 0.4 });
    const h = groundAt(foot.x, foot.z, all.filter((o) => o.id !== p.id && o.params.area !== "steps"));
    return Math.abs(h) >= LEVEL_CM ? Math.round(h * 10) / 10 : 0;
  }
  const under = all.filter((o) => liesOn(p, o));
  if (!under.length) return 0;
  const hs = [{ x: p.xCm, z: p.zCm }, ...round(areaPolygonInPlan(p), 60)].map((q) => groundAt(q.x, q.z, under));
  const h = Math.max(...hs);
  return Math.abs(h) >= LEVEL_CM ? Math.round(h * 10) / 10 : 0;
}

/** Areas dug into this one, or into the garden's own ground (null): their outlines in plan, to leave out of it. */
export function dugOutOf(p: Area | null, all: Area[]): Area[] {
  if (p && !isGround(p)) return [];
  return all.filter((o) => {
    if (o.category !== "gardenArea" || o.id === p?.id || !digsIn(o)) return false;
    if (!p) return o.elevationCm + surfaceOf(o).low < 0;
    if (sizeOf(o) >= sizeOf(p) || Math.hypot(o.xCm - p.xCm, o.zCm - p.zCm) > (Math.hypot(o.widthCm, o.depthCm) + Math.hypot(p.widthCm, p.depthCm)) / 2) return false;
    return o.elevationCm + surfaceOf(o).low < p.elevationCm + surfaceOf(p).top;
  });
}

/** Does the ground round an area lie at any height but its own, so its sides have to reach it? */
export function unevenRound(p: Area, all: Area[]): Area[] {
  const reach = Math.hypot(p.widthCm, p.depthCm) / 2;
  return all.filter((o) => {
    if (o.id === p.id || !isGround(o) || Math.hypot(o.xCm - p.xCm, o.zCm - p.zCm) > reach + Math.hypot(o.widthCm, o.depthCm) / 2) return false;
    if (sizeOf(o) <= sizeOf(p)) return false;
    return isShaped(o) || Math.abs(o.elevationCm + surfaceOf(o).top - p.elevationCm) > 0.5;
  });
}
