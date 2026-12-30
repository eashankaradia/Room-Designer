import { mulberry32 } from "../materials/patterns";
import { areaPolygonInPlan, fromPlan, inArea } from "../geometry/areaShape";
import { distToSegment, outline, pointInPolygon, type Pt } from "../geometry/shape";
import { groundUnder } from "./ground";
import { gardenItemOf } from "./items";
import type { FurniturePlacement, Room } from "../types";

/** Planting many at once: where each one goes, in a row, along an edge or over an area. Plan coordinates, cm. */

export interface Spot extends Pt {
  /** Which way its front faces. */
  rotationDeg: number;
}

export type PlantWhere =
  /** From the plant itself, in a direction (degrees clockwise from east). */
  | { how: "row"; count: number; directionDeg: number }
  /** Along one side of the garden or an area, or all the way round. */
  | { how: "edge"; of: string; side?: number }
  | { how: "fill"; of: string };

export interface PlantOutOptions {
  spacingCm: number;
  /** A little out of line, turned at random and not all one size, the way things grow. */
  natural: boolean;
  seed?: number;
}

/** The whole garden, where an area's id could stand. */
export const WHOLE = "garden";
export const MOST_AT_ONCE = 120;
const SIZES = [1, 0.92, 1.07, 0.97];
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Evenly along a line, first and last at its ends, as near to `gap` apart as fits. */
export function along(a: Pt, b: Pt, gap: number): Pt[] {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.round(len / gap));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }));
}

const inwards = (pts: Pt[]) => {
  const turn = pts.reduce((n, p, i) => n + p.x * pts[(i + 1) % pts.length].z - pts[(i + 1) % pts.length].x * p.z, 0);
  return turn > 0 ? 1 : -1;
};
const toEdge = (pts: Pt[], p: Pt) => Math.min(...pts.map((a, i) => distToSegment(p, a, pts[(i + 1) % pts.length])));

/** Along the inside of a shape's edge, `inset` from it, facing in. With `side`, only that one side. */
export function edgeSpots(pts: Pt[], inset: number, gap: number, side?: number): Spot[] {
  const s = inwards(pts);
  const out: Spot[] = [];
  let carry = side === undefined ? gap / 2 : 0;
  pts.forEach((a, i) => {
    if (side !== undefined && i !== side) return;
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.01) return;
    const [dx, dz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const [nx, nz] = [-dz * s, dx * s];
    const rotationDeg = ((Math.atan2(-nx, nz) * 180) / Math.PI + 360) % 360;
    const put = (at: number) => {
      const p = { x: a.x + dx * at + nx * inset, z: a.z + dz * at + nz * inset };
      // round a corner, two sides ask for the same spot
      if (pointInPolygon(pts, p) && toEdge(pts, p) > inset - 0.6 && out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > gap * 0.6)) out.push({ ...p, rotationDeg });
    };
    if (side !== undefined) {
      const room = len - inset * 2;
      if (room <= 0) put(len / 2);
      else along({ x: inset, z: 0 }, { x: len - inset, z: 0 }, gap).forEach((p) => put(p.x));
      return;
    }
    // all the way round, the spacing carries on past each corner
    let at = carry;
    for (; at <= len; at += gap) put(at);
    carry = at - len;
  });
  return out;
}

/** All over a shape, in staggered rows, no nearer its edge than `margin`. */
export function fillSpots(pts: Pt[], gap: number, margin: number): Spot[] {
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs) + margin, Math.max(...xs) - margin, Math.min(...zs) + margin, Math.max(...zs) - margin];
  const middle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const step = gap * 0.866;
  // rows are centred, so what is left over is shared between both sides
  const rows = Math.max(0, Math.floor((z1 - z0) / step + 0.001));
  const out: Spot[] = [];
  for (let r = 0; r <= rows; r++) {
    const z = middle.z + (r - rows / 2) * step;
    const cols = Math.max(0, Math.floor((x1 - x0) / gap + 0.001));
    const odd = r % 2 === 1 && cols > 0;
    for (let c = 0; c <= cols - (odd ? 1 : 0); c++) {
      const p = { x: middle.x + (c - (cols - (odd ? 1 : 0)) / 2) * gap, z };
      if (pointInPolygon(pts, p) && toEdge(pts, p) >= margin - 0.6) out.push({ ...p, rotationDeg: 0 });
    }
  }
  // too small a place for its margin still takes one, in the middle
  if (!out.length && pointInPolygon(pts, middle)) out.push({ ...middle, rotationDeg: 0 });
  return out;
}

const isBed = (f: FurniturePlacement) => f.category === "gardenArea";
/** Areas that plants can be planted in or round. */
export const plantable = (room: Pick<Room, "furniture">) => room.furniture.filter((f) => isBed(f) && f.params.area !== "pond" && f.params.area !== "steppingStones");

/** Is something already standing here? */
function taken(p: Pt, room: Pick<Room, "furniture">, clear: number, ground: boolean): boolean {
  return room.furniture.some((f) => {
    if (isBed(f)) return (f.params.area === "pond" || (ground && f.params.area !== "flowerBed")) && inArea(f, p.x, p.z);
    // under a pergola or a tree there is room to plant
    if (f.category === "person" || f.elevationCm - groundUnder(f, room.furniture) > 60 || gardenItemOf(f)?.overhead) return false;
    const q = fromPlan(f, p);
    return Math.abs(q.x) < f.widthCm / 2 + clear && Math.abs(q.z) < f.depthCm / 2 + clear;
  });
}

/** Where the new ones go, and how far apart: wider than asked where that would be more than can be planted at once. */
export function plantingPlan(plant: FurniturePlacement, where: PlantWhere, o: PlantOutOptions, room: Room): { spots: Spot[]; spacingCm: number } {
  let spacingCm = Math.max(5, o.spacingCm);
  let spots = freeSpots(plant, where, { ...o, spacingCm }, room);
  while (where.how !== "row" && spots.length > MOST_AT_ONCE) {
    spacingCm = Math.ceil(spacingCm * Math.max(1.04, where.how === "fill" ? Math.sqrt(spots.length / MOST_AT_ONCE) : spots.length / MOST_AT_ONCE));
    spots = freeSpots(plant, where, { ...o, spacingCm }, room);
  }
  return { spots, spacingCm };
}

export const plantSpots = (...a: Parameters<typeof plantingPlan>): Spot[] => plantingPlan(...a).spots;

function freeSpots(plant: FurniturePlacement, where: PlantWhere, o: PlantOutOptions, room: Room): Spot[] {
  const gap = Math.max(5, o.spacingCm);
  const rand = mulberry32((o.seed ?? 1) * 7919 + 13);
  const garden = outline(room);
  const half = Math.max(plant.widthCm, plant.depthCm) / 2;
  let spots: Spot[];
  if (where.how === "row") {
    const a = (where.directionDeg * Math.PI) / 180;
    spots = Array.from({ length: Math.max(0, Math.min(MOST_AT_ONCE, where.count)) }, (_, i) => ({ x: plant.xCm + Math.cos(a) * gap * (i + 1), z: plant.zCm + Math.sin(a) * gap * (i + 1), rotationDeg: plant.rotationDeg })).filter((p) => pointInPolygon(garden, p));
  } else {
    const area = where.of === WHOLE ? null : room.furniture.find((f) => f.id === where.of);
    if (area === undefined) return [];
    const pts = area ? areaPolygonInPlan(area) : garden;
    spots = where.how === "edge" ? edgeSpots(pts, plant.depthCm / 2 + 2, gap, where.side) : fillSpots(pts, gap, Math.min(half, gap / 2));
  }
  if (o.natural)
    spots = spots.map((p) => {
      // a row or an edge stays recognisable: less out of line than a drift
      const by = gap * (where.how === "fill" ? 0.26 : 0.1);
      const q = { x: p.x + (rand() * 2 - 1) * by, z: p.z + (rand() * 2 - 1) * by, rotationDeg: Math.round(rand() * 359) };
      return pointInPolygon(garden, q) ? q : p;
    });
  // not on top of what is there, nor in the pond or, over the whole garden, on the patio
  const others = { furniture: room.furniture.filter((f) => f.id !== (where.how === "row" ? "" : plant.id)) };
  const free = spots.filter((p) => !taken(p, others, Math.min(half, gap / 2) * 0.35, where.how === "fill" && where.of === WHOLE));
  return free.map((p) => ({ x: r1(p.x), z: r1(p.z), rotationDeg: r1(p.rotationDeg) }));
}

/** The new plants themselves, the same as the one they are copied from, all one group. */
export function plantOut(plant: FurniturePlacement, where: PlantWhere, o: PlantOutOptions, room: Room, newId: () => string): FurniturePlacement[] {
  const spots = plantSpots(plant, where, o, room);
  const groupId = newId();
  // each stands on the ground where it is; climbers hang where the first one does
  const off = plant.elevationCm - groundUnder(plant, room.furniture);
  return spots.map((s, i) => {
    const seed = i % SIZES.length;
    const k = o.natural ? SIZES[seed] : 1;
    return {
      ...structuredClone(plant),
      id: newId(),
      groupId,
      locked: false,
      owned: false,
      xCm: s.x,
      zCm: s.z,
      elevationCm: r1(groundUnder({ xCm: s.x, zCm: s.z }, room.furniture) + off),
      rotationDeg: s.rotationDeg,
      widthCm: r1(plant.widthCm * k),
      depthCm: r1(plant.depthCm * k),
      heightCm: r1(plant.heightCm * k),
      // a few shapes shared between them all, so a full bed is no heavier than a few plants to build
      params: { ...structuredClone(plant.params), seed },
    };
  });
}

/** A sensible distance apart: leaves just meeting. */
export const usualSpacing = (p: Pick<FurniturePlacement, "widthCm" | "depthCm">) => Math.max(10, Math.round(Math.max(p.widthCm, p.depthCm) * 0.95));

