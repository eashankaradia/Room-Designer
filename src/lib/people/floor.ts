import type { FurniturePlacement, Room } from "../types";
import { CATEGORY_META } from "../furniture/catalog";
import { isOverhead } from "../garden/items";
import { tvPose } from "../furniture/tvArm";
import { footprintParts, type Polygon } from "../geometry/furniture";
import { featureDepth, wallFrame, wallToPlan } from "../geometry/room";
import { distToSegment, outline, pointInPolygon, pointInRoom, type Pt } from "../geometry/shape";

/**
 * The floor of a room that someone can walk on: inside the room's real outline
 * (not just its overall length and width), clear of the walls, of what is built
 * against them and of the furniture. Everything a walking person does goes
 * through here, so they can't leave the room or walk through a sofa.
 */

export type FloorRoom = Pick<Room, "lengthCm" | "widthCm" | "features" | "furniture"> & Partial<Pick<Room, "shape" | "wallNames" | "kind" | "boundary" | "boundaries" | "wells">>;

/** Room a person needs round their middle: from a wall, and from furniture. */
const FROM_WALL = 24;
const FROM_PIECE = 20;
/** Legs pass closer to a coffee table or a footstool, or nobody could get to a sofa behind one. */
const FROM_LOW_PIECE = 7;
const LOW = 52;
/** Things whose underside is higher than this don't stop anyone. */
const HEAD_ROOM = 150;

/** Pieces nobody walks through. */
export function inTheWay(f: FurniturePlacement): boolean {
  if (f.category === "gardenArea") return f.params.area === "pond" || f.params.area === "flowerBed";
  if (CATEGORY_META[f.category].underlay || f.category === "person" || f.category === "curtains") return false;
  if (f.elevationCm >= HEAD_ROOM || isOverhead(f)) return false;
  // flat on the wall: a picture, a mirror, a TV unless it is pulled out
  if (f.elevationCm > 20 && f.depthCm < 12 && !tvPose(f)) return false;
  return true;
}

/** What is built out from the walls, and door leaves standing open into the room. */
export function builtIn(room: FloorRoom): Polygon[] {
  const out: Polygon[] = [];
  for (const f of room.features) {
    const frame = wallFrame(room, f.wall);
    const at = (u: number, n: number) => wallToPlan(frame, u, n);
    const deep = f.type === "window" ? 0 : featureDepth(f);
    if (deep > 2 && f.elevationCm < HEAD_ROOM) out.push([at(f.offsetCm, 0), at(f.offsetCm + f.widthCm, 0), at(f.offsetCm + f.widthCm, deep), at(f.offsetCm, deep)]);
    if (f.type === "door" && !f.garage && f.swing === "inward" && f.openAngleDeg > 15) {
      const a = (Math.min(110, f.openAngleDeg) * Math.PI) / 180;
      const w = f.leaves === 2 ? f.widthCm / 2 : f.widthCm;
      const hinges = f.leaves === 2 ? (["left", "right"] as const) : ([f.hinge] as const);
      for (const h of hinges) {
        const u0 = h === "left" ? f.offsetCm : f.offsetCm + f.widthCm;
        const dir = h === "left" ? 1 : -1;
        const tip = { u: u0 + dir * w * Math.cos(a), n: w * Math.sin(a) };
        // a thin wedge along the leaf
        out.push([at(u0, 0), at(tip.u, tip.n), at(tip.u + dir * 4 * Math.sin(a), Math.max(0, tip.n - 4 * Math.cos(a))), at(u0 + dir * 4, 0)]);
      }
    }
  }
  return out;
}

export const gapTo = (poly: Polygon, p: Pt) => {
  if (pointInPolygon(poly, p)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
};

export class Floor {
  readonly cell: number;
  readonly nx: number;
  readonly nz: number;
  /** 0 where nobody can stand, otherwise the number of the area it is part of (areas cut off from each other differ). */
  readonly area: Int32Array;
  private readonly cx: number;
  private readonly cz: number;

  /** `keep`: how far from walls, furniture and low furniture to stay (cm). */
  constructor(room: FloorRoom, keep: { wall: number; piece: number; low: number } = { wall: FROM_WALL, piece: FROM_PIECE, low: FROM_LOW_PIECE }) {
    const size = room.lengthCm * room.widthCm;
    this.cell = size > 1_200_000 ? 20 : size > 450_000 ? 10 : 5;
    this.nx = Math.max(1, Math.round(room.lengthCm / this.cell));
    this.nz = Math.max(1, Math.round(room.widthCm / this.cell));
    this.cx = room.lengthCm / this.nx;
    this.cz = room.widthCm / this.nz;
    this.area = new Int32Array(this.nx * this.nz);
    const walls = outline(room);
    const blocks = [
      ...room.furniture.filter(inTheWay).flatMap((f) => footprintParts(f).map((shape) => ({ shape, r: f.elevationCm + f.heightCm <= LOW ? keep.low : keep.piece }))),
      ...builtIn(room).map((shape) => ({ shape, r: keep.piece })),
      // nobody steps into the opening the stairs come up through
      ...(room.wells?.up ?? []).flatMap((w) => w.parts.map((shape) => ({ shape, r: keep.piece }))),
    ];
    for (let i = 0; i < this.nx; i++)
      for (let k = 0; k < this.nz; k++) {
        const p = this.centre(i * this.nz + k);
        if (!pointInRoom(room, p)) continue;
        if (walls.some((a, j) => distToSegment(p, a, walls[(j + 1) % walls.length]) < keep.wall)) continue;
        this.area[i * this.nz + k] = -1;
      }
    for (const { shape: b, r } of blocks) {
      const xs = b.map((v) => v.x);
      const zs = b.map((v) => v.z);
      const i0 = Math.max(0, Math.floor((Math.min(...xs) - r) / this.cx));
      const i1 = Math.min(this.nx - 1, Math.floor((Math.max(...xs) + r) / this.cx));
      const k0 = Math.max(0, Math.floor((Math.min(...zs) - r) / this.cz));
      const k1 = Math.min(this.nz - 1, Math.floor((Math.max(...zs) + r) / this.cz));
      for (let i = i0; i <= i1; i++)
        for (let k = k0; k <= k1; k++) {
          const n = i * this.nz + k;
          if (this.area[n] && gapTo(b, this.centre(n)) < r) this.area[n] = 0;
        }
    }
    // number the separate areas
    let next = 0;
    for (let n = 0; n < this.area.length; n++) {
      if (this.area[n] !== -1) continue;
      next += 1;
      const queue = [n];
      this.area[n] = next;
      while (queue.length) for (const m of this.around(queue.pop()!)) if (this.area[m] === -1) queue.push(((this.area[m] = next), m));
    }
  }

  centre(n: number): Pt {
    return { x: (Math.floor(n / this.nz) + 0.5) * this.cx, z: ((n % this.nz) + 0.5) * this.cz };
  }

  private index(p: Pt): number {
    const i = Math.floor(p.x / this.cx);
    const k = Math.floor(p.z / this.cz);
    return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? -1 : i * this.nz + k;
  }

  /** The neighbours of a cell that can be stepped to, without cutting corners. */
  private around(n: number): number[] {
    const i = Math.floor(n / this.nz);
    const k = n % this.nz;
    const ok = (a: number, b: number) => a >= 0 && b >= 0 && a < this.nx && b < this.nz && this.area[a * this.nz + b] !== 0;
    const out: number[] = [];
    for (let di = -1; di <= 1; di++)
      for (let dk = -1; dk <= 1; dk++) {
        if ((!di && !dk) || !ok(i + di, k + dk)) continue;
        if (di && dk && (!ok(i + di, k) || !ok(i, k + dk))) continue;
        out.push((i + di) * this.nz + k + dk);
      }
    return out;
  }

  /** Can someone stand here? */
  free(p: Pt): boolean {
    const n = this.index(p);
    return n >= 0 && this.area[n] > 0;
  }

  /** The part of the floor this is in; 0 when nobody can stand here. */
  areaAt(p: Pt): number {
    const n = this.index(p);
    return n < 0 ? 0 : this.area[n];
  }

  /** The nearest place to stand, within `max` cm; in one area only if given. */
  nearest(p: Pt, max = Infinity, area = 0): Pt | null {
    if (this.free(p) && (!area || this.areaAt(p) === area)) return { x: p.x, z: p.z };
    let best: Pt | null = null;
    let far = max;
    for (let n = 0; n < this.area.length; n++) {
      if (!this.area[n] || (area && this.area[n] !== area)) continue;
      const c = this.centre(n);
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d <= far) {
        far = d;
        best = c;
      }
    }
    return best;
  }

  /** The area someone standing here is in, even with a foot just over its edge. */
  areaBy(p: Pt): number {
    const at = this.nearest(p, 30);
    return at ? this.areaAt(at) : 0;
  }

  /** Somewhere at random in an area. */
  anywhere(area: number, random: () => number): Pt | null {
    const cells: number[] = [];
    for (let n = 0; n < this.area.length; n++) if (this.area[n] === area) cells.push(n);
    return cells.length ? this.centre(cells[Math.floor(random() * cells.length)]) : null;
  }

  /** Is the straight line between two places all floor (and clear of `avoid`)? */
  clear(a: Pt, b: Pt, avoid: Round[] = []): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(d / 4));
    for (let s = 0; s <= steps; s++) {
      const p = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps };
      if (!this.free(p) || avoid.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r)) return false;
    }
    return true;
  }

  /** The way from one place to another, as the corners to walk between, or null when there is none. */
  path(from: Pt, to: Pt, avoid: Round[] = []): Pt[] | null {
    // a line may shave the corner of a cell: start from the floor beside it
    if (!this.free(from)) from = this.nearest(from, 30) ?? from;
    const start = this.index(from);
    const end = this.index(to);
    if (start < 0 || end < 0 || !this.area[start] || this.area[start] !== this.area[end]) return null;
    // someone standing where we are, or where we're going, can't be walked round
    const others = avoid.filter((o) => Math.hypot(o.x - from.x, o.z - from.z) >= o.r && Math.hypot(o.x - to.x, o.z - to.z) >= o.r);
    if (this.clear(from, to, others)) return [to];
    const cost = new Float32Array(this.area.length).fill(Infinity);
    const prev = new Int32Array(this.area.length).fill(-1);
    const goal = this.centre(end);
    const ahead = (n: number) => {
      const c = this.centre(n);
      return Math.hypot(c.x - goal.x, c.z - goal.z);
    };
    const heap = new Heap();
    cost[start] = 0;
    heap.push(start, ahead(start));
    while (heap.size) {
      const n = heap.pop();
      if (n === end) break;
      const c = this.centre(n);
      for (const m of this.around(n)) {
        const q = this.centre(m);
        if (others.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r)) continue;
        const next = cost[n] + Math.hypot(q.x - c.x, q.z - c.z);
        if (next < cost[m] - 1e-4) {
          cost[m] = next;
          prev[m] = n;
          heap.push(m, next + ahead(m));
        }
      }
    }
    if (start !== end && prev[end] < 0) return null;
    const cells: Pt[] = [to];
    for (let n = prev[end]; n >= 0 && n !== start; n = prev[n]) cells.unshift(this.centre(n));
    // pull the way straight wherever the floor allows
    const out: Pt[] = [];
    let here = from;
    let i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.clear(here, cells[j], others)) j -= 1;
      out.push(cells[j]);
      here = cells[j];
      i = j + 1;
    }
    return out;
  }
}

/** Someone to keep clear of. */
export interface Round extends Pt {
  r: number;
}

/** Smallest first. */
class Heap {
  private readonly items: Array<[number, number]> = [];
  get size() {
    return this.items.length;
  }
  push(n: number, key: number) {
    const a = this.items;
    a.push([n, key]);
    let i = a.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (a[up][1] <= a[i][1]) break;
      [a[up], a[i]] = [a[i], a[up]];
      i = up;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0][0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= a.length) break;
        const c = l + 1 < a.length && a[l + 1][1] < a[l][1] ? l + 1 : l;
        if (a[c][1] >= a[i][1]) break;
        [a[c], a[i]] = [a[i], a[c]];
        i = c;
      }
    }
    return top;
  }
}
