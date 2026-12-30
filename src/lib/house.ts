import { outline, pointInPolygon, type ShapeRoom } from "./geometry/shape";
import type { HousePlacement, Room } from "./types";

/**
 * The house plan: every room keeps its own plan coordinates (cm, NW interior
 * corner at 0,0) and is placed in the house by `room.house`: the north-west
 * corner of its turned interior, a quarter-turn rotation (clockwise from
 * above) and a storey. Rooms never change size or shape here.
 */

type R = Pick<Room, "lengthCm" | "widthCm" | "wallThicknessCm" | "ceilingHeightCm"> & Partial<Pick<Room, "kind" | "outside">> & { house: HousePlacement };

/** Outdoors, or the garage: these have their own place on the house plan, "Outside", though they stand on the ground floor. */
export const isOutside = (r: Partial<Pick<Room, "kind" | "outside">>): boolean => r.kind === "garden" || !!r.outside;

/** A page of the house plan: a floor of the house, or everything outside it. */
export type Storey = number | "outside";
export const storeyOf = (r: Partial<Pick<Room, "kind" | "outside">> & { house: Pick<HousePlacement, "level"> }): Storey => (isOutside(r) ? "outside" : r.house.level);
export const storeyName = (s: Storey) => (s === "outside" ? "Outside" : levelName(s));

/** Rooms as every list of them shows: floor by floor, top floor first, then everything outside. */
export function roomsByFloor<T extends Parameters<typeof storeyOf>[0]>(rooms: T[]): { storey: Storey; name: string; rooms: T[] }[] {
  const height = (s: Storey) => (s === "outside" ? -Infinity : s);
  return [...new Set(rooms.map(storeyOf))].sort((a, b) => (height(a) < height(b) ? 1 : -1)).map((storey) => ({ storey, name: storeyName(storey), rooms: rooms.filter((r) => storeyOf(r) === storey) }));
}

/** The same, as options for a drop-down. The floors are only named once there's more than one. */
export function roomOptions(rooms: (Parameters<typeof storeyOf>[0] & Pick<Room, "id" | "name">)[]) {
  const floors = roomsByFloor(rooms);
  return floors.flatMap((f) => f.rooms.map((r) => ({ value: r.id, label: r.name, group: floors.length > 1 ? f.name : undefined })));
}

/** Interior size as laid out in the house (turned a quarter turn swaps length and width). */
export function houseSize(r: Pick<Room, "lengthCm" | "widthCm"> & { house: Pick<HousePlacement, "rotationDeg"> }) {
  return r.house.rotationDeg % 180 ? { w: r.widthCm, d: r.lengthCm } : { w: r.lengthCm, d: r.widthCm };
}

/** Interior rectangle in house coordinates. */
export function houseRect(r: Pick<Room, "lengthCm" | "widthCm"> & { house: HousePlacement }) {
  const { w, d } = houseSize(r);
  return { x0: r.house.xCm, z0: r.house.zCm, x1: r.house.xCm + w, z1: r.house.zCm + d };
}

/** Room plan point -> house point. */
export function roomToHouse(r: Pick<Room, "lengthCm" | "widthCm"> & { house: HousePlacement }, x: number, z: number) {
  const { xCm: hx, zCm: hz, rotationDeg } = r.house;
  switch (rotationDeg) {
    case 90:
      return { x: hx + r.widthCm - z, z: hz + x };
    case 180:
      return { x: hx + r.lengthCm - x, z: hz + r.widthCm - z };
    case 270:
      return { x: hx + z, z: hz + r.lengthCm - x };
    default:
      return { x: hx + x, z: hz + z };
  }
}

/** House point -> room plan point. */
export function houseToRoom(r: Pick<Room, "lengthCm" | "widthCm"> & { house: HousePlacement }, x: number, z: number) {
  const dx = x - r.house.xCm;
  const dz = z - r.house.zCm;
  switch (r.house.rotationDeg) {
    case 90:
      return { x: dz, z: r.widthCm - dx };
    case 180:
      return { x: r.lengthCm - dx, z: r.widthCm - dz };
    case 270:
      return { x: r.lengthCm - dz, z: dx };
    default:
      return { x: dx, z: dz };
  }
}

/** SVG transform that draws a room's own plan in house coordinates. */
export function svgTransform(r: Pick<Room, "lengthCm" | "widthCm"> & { house: HousePlacement }) {
  const o = roomToHouse(r, 0, 0);
  return `translate(${o.x} ${o.z}) rotate(${r.house.rotationDeg})`;
}

/** The floor between two storeys: it sits straight on the walls below, so there is no gap to see through. */
export const SLAB_CM = 20;
/** A storey with no rooms on it still takes up space. */
const EMPTY_STOREY_CM = 240;

/** Height of one storey: the tallest ceiling on the floor below plus the floor above it. */
export function storeyHeights(all: R[]) {
  const rooms = all.filter((r) => !isOutside(r));
  const levels = [...new Set(rooms.map((r) => r.house.level))].sort((a, b) => a - b);
  const base = new Map<number, number>();
  let y = 0;
  const tallestOn = (l: number) => Math.max(...rooms.filter((r) => r.house.level === l).map((r) => r.ceilingHeightCm), levels.includes(l) ? 0 : EMPTY_STOREY_CM);
  const min = Math.min(0, ...levels);
  const max = Math.max(0, ...levels);
  for (let l = min; l <= max; l++) {
    if (l === 0) y = 0;
    base.set(l, y);
    y += tallestOn(l) + SLAB_CM;
  }
  // levels below ground count down from 0
  if (min < 0) {
    let down = 0;
    for (let l = -1; l >= min; l--) {
      down -= tallestOn(l) + SLAB_CM;
      base.set(l, down);
    }
  }
  return base;
}

/** Bounds of a set of rooms including their walls. */
export function houseBounds(rooms: R[]) {
  if (!rooms.length) return { x0: 0, z0: 0, x1: 500, z1: 400 };
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const r of rooms) {
    const b = houseRect(r);
    const t = r.wallThicknessCm;
    x0 = Math.min(x0, b.x0 - t);
    z0 = Math.min(z0, b.z0 - t);
    x1 = Math.max(x1, b.x1 + t);
    z1 = Math.max(z1, b.z1 + t);
  }
  return { x0, z0, x1, z1 };
}

export interface HouseSnap {
  xCm: number;
  zCm: number;
  /** Snapped edges, for drawing guides. */
  guides: { x?: number; z?: number }[];
}

/**
 * Snap a room being moved against the other rooms on its storey: walls shared
 * (interior faces one wall thickness apart) or faces lined up. Only the moved
 * room's position changes.
 */
export function snapRoom(moving: R, x: number, z: number, others: R[], tolerance = 25): HouseSnap {
  const { w, d } = houseSize(moving);
  const t = moving.wallThicknessCm;
  const same = others.filter((o) => o.house.level === moving.house.level);
  let bestX: { v: number; err: number; guide: number } | null = null;
  let bestZ: { v: number; err: number; guide: number } | null = null;
  for (const o of same) {
    const b = houseRect(o);
    const share = Math.max(t, o.wallThicknessCm);
    // overlap along the other axis, so a shared wall is only offered next to the room
    const nearZ = z < b.z1 + share + tolerance && z + d > b.z0 - share - tolerance;
    const nearX = x < b.x1 + share + tolerance && x + w > b.x0 - share - tolerance;
    const xs: [number, number][] = [];
    if (nearZ) xs.push([b.x1 + share, b.x1 + share], [b.x0 - share - w, b.x0 - share]);
    xs.push([b.x0, b.x0], [b.x1 - w, b.x1]);
    for (const [v, guide] of xs) {
      const err = Math.abs(v - x);
      if (err <= tolerance && (!bestX || err < bestX.err)) bestX = { v, err, guide };
    }
    const zs: [number, number][] = [];
    if (nearX) zs.push([b.z1 + share, b.z1 + share], [b.z0 - share - d, b.z0 - share]);
    zs.push([b.z0, b.z0], [b.z1 - d, b.z1]);
    for (const [v, guide] of zs) {
      const err = Math.abs(v - z);
      if (err <= tolerance && (!bestZ || err < bestZ.err)) bestZ = { v, err, guide };
    }
  }
  const guides: HouseSnap["guides"] = [];
  if (bestX) guides.push({ x: bestX.guide });
  if (bestZ) guides.push({ z: bestZ.guide });
  return { xCm: Math.round(bestX ? bestX.v : x), zCm: Math.round(bestZ ? bestZ.v : z), guides };
}

/** Turn a room a quarter turn clockwise in place, keeping its centre where it was. */
export function turnRoom(r: R): HousePlacement {
  const { w, d } = houseSize(r);
  const cx = r.house.xCm + w / 2;
  const cz = r.house.zCm + d / 2;
  const rotationDeg = ((r.house.rotationDeg + 90) % 360) as HousePlacement["rotationDeg"];
  return { ...r.house, rotationDeg, xCm: Math.round(cx - d / 2), zCm: Math.round(cz - w / 2) };
}

/** Do two rooms' own outlines cross within this part of the house plan? A garden that goes round a bay doesn't overlap it. */
function outlinesCross(a: R & ShapeRoom, b: R & ShapeRoom, x0: number, z0: number, x1: number, z1: number) {
  const [pa, pb] = [a, b].map((r) => outline(r).map((p) => roomToHouse(r, p.x, p.z)));
  const nx = Math.ceil((x1 - x0) / 8);
  const nz = Math.ceil((z1 - z0) / 8);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const p = { x: x0 + ((i + 0.5) * (x1 - x0)) / nx, z: z0 + ((j + 0.5) * (z1 - z0)) / nz };
      if (pointInPolygon(pa, p, -0.5) && pointInPolygon(pb, p, -0.5)) return true;
    }
  return false;
}

/** Rooms on one storey that overlap each other (interiors cross). */
export function overlappingRooms<T extends R & ShapeRoom & { id: string; name: string }>(rooms: T[]) {
  const out: [T, T][] = [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      if (a.house.level !== b.house.level) continue;
      const ra = houseRect(a);
      const rb = houseRect(b);
      if (ra.x0 < rb.x1 - 1 && rb.x0 < ra.x1 - 1 && ra.z0 < rb.z1 - 1 && rb.z0 < ra.z1 - 1 && outlinesCross(a, b, Math.max(ra.x0, rb.x0), Math.max(ra.z0, rb.z0), Math.min(ra.x1, rb.x1), Math.min(ra.z1, rb.z1))) out.push([a, b]);
    }
  return out;
}

/** Would a room placed here cross into any of these rooms (interiors overlapping)? */
function crosses(room: R, house: HousePlacement, others: R[]) {
  const a = houseRect({ ...room, house });
  return others.some((o) => {
    const b = houseRect(o);
    return a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.z0 < b.z1 - 1 && b.z0 < a.z1 - 1;
  });
}

/**
 * Where a room goes when it moves to another storey: straight up or down if
 * that spot is free, otherwise the nearest free spot against one of the rooms
 * already there, sharing a wall with it.
 */
export function placeOnLevel(room: R, level: number, others: R[]): HousePlacement {
  const straight = { ...room.house, level };
  const there = others.filter((o) => o.house.level === level);
  if (!crosses(room, straight, there)) return straight;
  const { w, d } = houseSize(room);
  const { xCm: x, zCm: z } = room.house;
  const xs = [x];
  const zs = [z];
  for (const o of there) {
    const b = houseRect(o);
    const share = Math.max(room.wallThicknessCm, o.wallThicknessCm);
    xs.push(b.x1 + share, b.x0 - share - w, b.x0, b.x1 - w);
    zs.push(b.z1 + share, b.z0 - share - d, b.z0, b.z1 - d);
  }
  // the spot past the last room on any side is always free, so there is always an answer
  let best = straight;
  let bestFar = Infinity;
  for (const xCm of xs)
    for (const zCm of zs) {
      const far = Math.hypot(xCm - x, zCm - z);
      const house = { ...straight, xCm: Math.round(xCm), zCm: Math.round(zCm) };
      if (far < bestFar && !crosses(room, house, there)) [best, bestFar] = [house, far];
    }
  return best;
}

/** The floors a room can go to, bottom to top: every floor of the home, a basement, and a new one on top. */
export function floorChoices(rooms: { house: Pick<HousePlacement, "level"> }[]) {
  const levels = rooms.map((r) => r.house.level);
  const lowest = Math.min(-1, ...levels);
  const highest = Math.max(0, ...levels) + 1;
  return Array.from({ length: highest - lowest + 1 }, (_, i) => lowest + i);
}

/** The floors that have rooms on them, bottom to top. */
export const floorsInUse = (rooms: { house: Pick<HousePlacement, "level"> }[]) => [...new Set(rooms.map((r) => r.house.level))].sort((a, b) => a - b);

export const LEVEL_NAMES: Record<number, string> = { [-1]: "Basement", 0: "Ground floor", 1: "First floor", 2: "Second floor", 3: "Third floor" };
export const levelName = (l: number) => LEVEL_NAMES[l] ?? `Floor ${l}`;
