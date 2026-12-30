import type { FurniturePlacement, Room } from "../types";
import { roomToHouse } from "../house";
import { turnY } from "../doorways";
import { outerCorners, type Pt } from "../geometry/shape";
import { areaPolygon, cutShape, fromPlan, inArea, outlineOf, polygonAreaCm2 } from "../geometry/areaShape";
import { isGarden } from "./boundaries";
import { houseInRoom } from "./outside";

/**
 * The height of the ground in a garden: 0 on the lawn, or the top of the
 * highest patio, path or deck laid under a point. Things stand on it, and go up
 * and down with it.
 */

type Area = Pick<FurniturePlacement, "id" | "category" | "xCm" | "zCm" | "widthCm" | "depthCm" | "heightCm" | "elevationCm" | "rotationDeg" | "params">;

/** Is a plan point on this area? Round ones are ovals; drawn ones are their own outline. */
export function onArea(a: Area, x: number, z: number): boolean {
  if (outlineOf(a)) return inArea(a, x, z);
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
  const flush = (o: Area) => Math.abs(o.elevationCm + o.heightCm - p.elevationCm - p.heightCm) < 0.6;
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

export function groundUnder(p: { id?: string; xCm: number; zCm: number }, others: Area[]): number {
  let top = 0;
  for (const o of others) {
    if (o.category !== "gardenArea" || o.id === p.id) continue;
    if (o.params.area && o.params.area !== "plain") continue; // beds, ponds and stepping stones have uneven ground
    if (onArea(o, p.xCm, p.zCm)) top = Math.max(top, o.elevationCm + o.heightCm);
  }
  return Math.round(top * 10) / 10;
}
