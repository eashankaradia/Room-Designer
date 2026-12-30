import * as React from "react";
import * as THREE from "three";
import { DOOR_PANELS, FLAT_PANELS } from "@/lib/joineryChoices";
import { DOOR_GLASS } from "@/lib/realisticLight";
import type { DoorDesign, DoorGlazing, DoorHandleKind, WindowOpening } from "@/lib/types";

/* Shaped timber, metal and cloth parts, gathered into one mesh per material. All in cm. */

type P2 = readonly [number, number];
type P3 = readonly [number, number, number];

/** Neighbouring faces of a section that turn less than this shade as one curve. */
const SMOOTH = Math.cos((50 * Math.PI) / 180);

/** Faces broader than this are flat. */
const FLAT_CM = 1;

/** A closed or open section: for each of its edges, the outward direction at either end. */
function sectionNormals(pts: readonly P2[], closed: boolean): Array<[P2, P2]> {
  const n = pts.length;
  const edges = closed ? n : n - 1;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1];
  const s = closed && area < 0 ? -1 : 1;
  const flat = Array.from({ length: edges }, (_, i): P2 => {
    const [a, b] = [pts[i], pts[(i + 1) % n]];
    const [u, v] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(u, v) || 1;
    return [(s * v) / l, (-s * u) / l];
  });
  const long = Array.from({ length: edges }, (_, i) => Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
  const meet = (i: number, j: number): P2 => {
    const [a, b] = [flat[i], flat[j]];
    if (!b || a[0] * b[0] + a[1] * b[1] < SMOOTH) return a;
    // a broad flat face stays flat, and the small one beside it curves into it
    if (long[i] > FLAT_CM && long[i] > 2 * long[j]) return a;
    if (long[j] > FLAT_CM && long[j] > 2 * long[i]) return b;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  return flat.map((_, i) => [meet(i, closed ? (i + edges - 1) % edges : i - 1), meet(i, closed ? (i + 1) % edges : i + 1)]);
}

/** Collects shapes into one geometry. */
export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];

  private tri(p: readonly P3[], n: readonly P3[]) {
    const [a, b, c] = p;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(face[0], face[1], face[2]) < 1e-7) return;
    let out = 0;
    for (let k = 0; k < 3; k++) out += face[k] * (n[0][k] + n[1][k] + n[2][k]);
    // corners go round whichever way faces outwards
    for (const i of out < 0 ? [0, 2, 1] : [0, 1, 2]) {
      this.pos.push(...p[i]);
      this.nor.push(...n[i]);
    }
  }

  /** Four corners in order round the face, and the direction each one shades as. */
  private quad(p: readonly P3[], n: readonly P3[]) {
    this.tri([p[0], p[1], p[2]], [n[0], n[1], n[2]]);
    this.tri([p[0], p[2], p[3]], [n[0], n[2], n[3]]);
  }

  /** A box with its edges eased, so they catch the light. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ease = 0.15): this {
    const lo = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)];
    const hi = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
    const least = Math.min(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    if (least < 1e-4) return this;
    const e = Math.min(ease, least * 0.3);
    /** The point by a corner that belongs to the face looking along `axis`. */
    const at = (c: readonly number[], axis: number) => [0, 1, 2].map((k) => (c[k] ? hi[k] - (k === axis ? 0 : e) : lo[k] + (k === axis ? 0 : e))) as unknown as P3;
    const dir = (c: readonly number[], axis: number) => [0, 1, 2].map((k) => (k === axis ? (c[k] ? 1 : -1) : 0)) as unknown as P3;
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      const corner = (i: number, j: number, k: number) => {
        const r = [0, 0, 0];
        r[a] = i;
        r[b] = j;
        r[c] = k;
        return r;
      };
      for (const i of [0, 1]) {
        const face = [corner(i, 0, 0), corner(i, 1, 0), corner(i, 1, 1), corner(i, 0, 1)];
        this.quad(face.map((q) => at(q, a)), face.map((q) => dir(q, a)));
        // the edge along a, between the faces looking along b and c
        for (const j of [0, 1]) {
          const [p, q] = [corner(0, i, j), corner(1, i, j)];
          this.quad([at(p, b), at(q, b), at(q, c), at(p, c)], [dir(p, b), dir(q, b), dir(q, c), dir(p, c)]);
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const c = [i & 1, (i >> 1) & 1, (i >> 2) & 1];
      this.tri([at(c, 0), at(c, 1), at(c, 2)], [dir(c, 0), dir(c, 1), dir(c, 2)]);
    }
    return this;
  }

  /**
   * A moulding mitred round a rectangle. Each point of its closed section is
   * how far in from the rectangle's edge it is, and its z. `foot`: the bottom
   * is left out, and the sides run straight down to it (round a doorway).
   */
  round(x0: number, x1: number, y0: number, y1: number, section: readonly P2[], { foot = false, flip = false, z = 0, across = this as Kit } = {}): this {
    const n = sectionNormals(section, true);
    const zs = flip ? -1 : 1;
    const corner = ([d, h]: P2, i: number): P3 => [i === 0 || i === 3 ? x0 + d : x1 - d, i < 2 ? (foot ? y0 : y0 + d) : y1 - d, z + zs * h];
    const inward: P2[] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
    for (let side = foot ? 1 : 0; side < 4; side++) {
      const next = (side + 1) % 4;
      const turn = ([d, h]: P2): P3 => [inward[side][0] * d, inward[side][1] * d, zs * h];
      section.forEach((p, k) => {
        const q = section[(k + 1) % section.length];
        const [np, nq] = [turn(n[k][0]), turn(n[k][1])];
        // the level parts can go in a kit of their own, for wood whose grain runs along them
        (side % 2 ? this : across).quad([corner(p, side), corner(p, next), corner(q, next), corner(q, side)], [np, np, nq, nq]);
      });
    }
    return this;
  }

  /** A closed section drawn out along an axis from a to b, with ends. Its points are (z, y) along x, (x, z) along y and (x, y) along z. */
  bar(axis: "x" | "y" | "z", section: readonly P2[], a: number, b: number): this {
    const at = (p: P2, t: number): P3 => (axis === "x" ? [t, p[1], p[0]] : axis === "y" ? [p[0], t, p[1]] : [p[0], p[1], t]);
    const n = sectionNormals(section, true);
    section.forEach((p, k) => {
      const q = section[(k + 1) % section.length];
      const [np, nq] = [at(n[k][0], 0), at(n[k][1], 0)];
      this.quad([at(p, a), at(p, b), at(q, b), at(q, a)], [np, np, nq, nq]);
    });
    const faces = THREE.ShapeUtils.triangulateShape(section.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const [t, s] of [[a, Math.sign(a - b)], [b, Math.sign(b - a)]]) {
      const end = at([0, 0], s);
      for (const f of faces) this.tri(f.map((i) => at(section[i], t)), [end, end, end]);
    }
    return this;
  }

  /** A sheet of cloth or a thin slat: an open section drawn out along an axis, facing the room (or up). Needs a material seen from both sides. */
  sheet(axis: "x" | "y", section: readonly P2[], a: number, b: number): this {
    const at = (p: P2, t: number): P3 => (axis === "x" ? [t, p[1], p[0]] : [p[0], t, p[1]]);
    let n = sectionNormals(section, false);
    // shadows are looked up a little way out along these, so they have to be on the side that's seen
    const facing = n.reduce((sum, [p]) => sum + (axis === "x" ? p[0] + p[1] / 2 : p[1]), 0);
    if (facing < 0) n = n.map(([p, q]) => [[-p[0], -p[1]], [-q[0], -q[1]]]);
    for (let k = 0; k + 1 < section.length; k++) {
      const [np, nq] = [at(n[k][0], 0), at(n[k][1], 0)];
      this.quad([at(section[k], a), at(section[k], b), at(section[k + 1], b), at(section[k + 1], a)], [np, np, nq, nq]);
    }
    return this;
  }

  /** Any other shape, moved and turned into place. Uses it up. */
  add(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const count = g.index?.count ?? p.count;
    for (let i = 0; i < count; i++) {
      const j = g.index ? g.index.getX(i) : i;
      this.pos.push(p.getX(j) + x, p.getY(j) + y, p.getZ(j) + z);
      this.nor.push(n.getX(j), n.getY(j), n.getZ(j));
    }
    g.dispose();
    return this;
  }

  /** A round rod from one point to another. */
  rod(a: P3, b: P3, r: number, sides = 12, r1 = r): this {
    const from = new THREE.Vector3(...a);
    const way = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(r1, r, way.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
    return this.add(g, from.x + way.x / 2, from.y + way.y / 2, from.z + way.z / 2);
  }

  /** A bent rod through these points, with rounded ends. */
  bent(points: readonly P3[], r: number, sides = 10): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
    this.add(new THREE.TubeGeometry(curve, points.length * 5, r, sides));
    for (const p of [points[0], points[points.length - 1]]) this.add(new THREE.SphereGeometry(r, sides, 6), ...p);
    return this;
  }

  /** A loop of beaded cord hanging down from y, its strands either side of x. */
  chain(x: number, y: number, z: number, long: number): this {
    for (const dx of [-0.7, 0.7]) for (let h = 0; h < long; h += 0.75) this.add(new THREE.OctahedronGeometry(0.24, 0), x + dx, y - h, z);
    return this.add(new THREE.TorusGeometry(0.7, 0.2, 4, 8, Math.PI), x, y - long, z, 0, 0, Math.PI);
  }

  get empty() {
    return !this.pos.length;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const uv = new Float32Array((this.pos.length / 3) * 2);
    for (let i = 0; i < uv.length / 2; i++) {
      uv[i * 2] = (this.pos[i * 3] + this.pos[i * 3 + 2]) / 100;
      uv[i * 2 + 1] = this.pos[i * 3 + 1] / 100;
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return g;
  }
}

/**
 * For things made of wood: `fill` gets a kit for upright parts and one for level ones.
 * Paint looks the same either way, so there all of it goes in the first.
 */
export function withGrain<K extends string>(wood: boolean, k: Record<K | "up" | "across", Kit>, fill: (k: Record<K | "up" | "across", Kit>) => void) {
  fill(wood ? k : { ...k, across: k.up });
  return k;
}

/** Kits by the material they are made in. */
export function kits<K extends string>(...names: K[]): Record<K, Kit> {
  return Object.fromEntries(names.map((n) => [n, new Kit()])) as Record<K, Kit>;
}

export function buildKits<K extends string>(k: Record<K, Kit>): Record<K, THREE.BufferGeometry | null> {
  return Object.fromEntries(Object.entries<Kit>(k).map(([n, kit]) => [n, kit.empty ? null : kit.build()])) as Record<K, THREE.BufferGeometry | null>;
}

/** The parts that `make` builds, made again only when one of `sizes` changes. */
export function useParts<K extends string>(make: () => Record<K, Kit>, sizes: ReadonlyArray<string | number | boolean | undefined>): Record<K, THREE.BufferGeometry | null> {
  const key = sizes.join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parts = React.useMemo(() => buildKits(make()), [key]);
  React.useEffect(() => () => Object.values<THREE.BufferGeometry | null>(parts).forEach((g) => g?.dispose()), [parts]);
  return parts;
}

/** A section with a half-round nose, for sills: from z0 out to z1, between y0 and y1. */
export function nosed(z0: number, z1: number, y0: number, y1: number): P2[] {
  const r = Math.min((y1 - y0) / 2, (z1 - z0) / 2);
  const y = (y0 + y1) / 2;
  const nose = Array.from({ length: 7 }, (_, i): P2 => {
    const a = -Math.PI / 2 + (i / 6) * Math.PI;
    return [z1 - r + Math.cos(a) * r, y + Math.sin(a) * ((y1 - y0) / 2)];
  });
  return [[z0, y0], ...nose, [z0, y1]];
}

/* ------------------------------- Windows ------------------------------- */

/** The section of a sash or fixed frame: flat front and back, with a moulded slope down to the glass. */
function sashSection(wide: number, depth: number): P2[] {
  const h = depth / 2;
  const s = Math.min(1.4, wide * 0.3);
  const lip = Math.min(1.5, h * 0.55);
  return [
    [0, -h + 0.2], [0, h - 0.2], [0.2, h], [wide - s - 0.25, h], [wide - s, h - 0.2],
    [wide - s * 0.55, h - lip * 0.45], [wide - s * 0.15, h - lip * 0.8], [wide, h - lip],
    [wide, -h + lip], [wide - s, -h], [0.2, -h],
  ];
}

export interface PaneGrid {
  columns: number;
  rows: number;
  /** How much wider the bars are than usual. */
  heft?: number;
  leaded?: boolean;
}

/** Strips of lead in a lattice of diamonds, a little proud of the glass on both faces. */
export function leads(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number) {
  const [w, h] = [x1 - x0, y1 - y0];
  if (w < 4 || h < 4) return;
  // whole diamonds, about 13 by 19 cm
  const [dx, dy] = [w / Math.max(1, Math.round(w / 13)), h / Math.max(1, Math.round(h / 19))];
  const slope = dy / dx;
  const half = (0.45 * Math.hypot(dx, dy)) / dx;
  for (const up of [1, -1]) {
    // lines y = up * slope * (x - x0) + c, one through every corner along the side
    const [from, to] = up > 0 ? [y0 - slope * w, y1] : [y0, y1 + slope * w];
    for (let c = from + dy; c < to - dy / 2; c += dy) {
      const y = (x: number) => up * slope * (x - x0) + c;
      const xs = [y0, y1].map((v) => x0 + (v - c) / (up * slope)).sort((a, b) => a - b);
      const [a, b] = [Math.max(x0, xs[0]), Math.min(x1, xs[1])];
      if (b - a > 0.5) k.bar("z", [[a, y(a) - half], [b, y(b) - half], [b, y(b) + half], [a, y(a) + half]], z - 0.35, z + 0.35);
    }
  }
}

/** How wide the timber round one sash is. */
const SASH_CM = 4.2;
const BAR_CM = 2.4;

/** One framed piece of glass with its bars. Returns where the glass is. */
export function sash(k: Record<"up" | "across" | "seal" | "lead", Kit>, x0: number, x1: number, y0: number, y1: number, z: number, depth: number, { columns, rows, heft = 1, leaded }: PaneGrid, wide = SASH_CM * heft) {
  const w = Math.min(wide, (x1 - x0) * 0.2, (y1 - y0) * 0.2);
  k.up.round(x0, x1, y0, y1, sashSection(w, depth), { z, across: k.across });
  // the black seal the glass sits in
  const lip = Math.min(0.9, depth / 5);
  k.seal.round(x0, x1, y0, y1, [[w - 0.1, -lip], [w - 0.1, lip], [w + 0.4, lip], [w + 0.4, -lip]], { z });
  const g = { x0: x0 + w, x1: x1 - w, y0: y0 + w, y1: y1 - w };
  const h = depth / 2 - 0.7;
  const bar = (at: number, axis: "x" | "y", a: number, b: number, front: number) => {
    const half = (BAR_CM * heft) / 2;
    const s: P2[] = [[-half, -0.7], [-half, 0.7], [-half * 0.4, front], [half * 0.4, front], [half, 0.7], [half, -0.7], [half * 0.4, -front], [-half * 0.4, -front]];
    (axis === "y" ? k.up : k.across).bar(axis, s.map(([u, v]): P2 => (axis === "y" ? [at + u, z + v] : [z + v, at + u])), a, b);
  };
  if (leaded) leads(k.lead, g.x0, g.x1, g.y0, g.y1, z);
  for (let i = 1; i < columns; i++) bar(g.x0 + ((g.x1 - g.x0) * i) / columns, "y", g.y0 - 0.5, g.y1 + 0.5, h);
  for (let i = 1; i < rows; i++) bar(g.y0 + ((g.y1 - g.y0) * i) / rows, "x", g.x0 - 0.5, g.x1 + 0.5, h - 0.08);
  return g;
}

/** Panes narrower than this share a sash with their neighbours, divided by slim bars. */
const LEAST_SASH_CM = 36;

/** How many columns of panes each opening part of a window has. */
export function panesPerSash(widthCm: number, columns: number): number {
  for (let k = 1; k < columns; k++) if (columns % k === 0 && (widthCm / columns) * k >= LEAST_SASH_CM) return k;
  return columns;
}

export interface WindowShape {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  depth: number;
  columns: number;
  rows: number;
  opens: WindowOpening;
  /** Made of wood, with a grain. */
  wood?: boolean;
  /** How much wider than usual the frame is (see heftOf). */
  heft?: number;
  leaded?: boolean;
}

const looksOf = (o: WindowShape) => ({ heft: o.heft ?? 1, leaded: o.leaded });

/** A whole window. On hinges: sashes that stand a little proud of a fixed frame, with a handle each. Sliding: two sashes one behind the other. Fixed: only the frame. */
export function windowParts(o: WindowShape, only: WindowPart = "all") {
  const shape = { ...o, columns: Math.max(1, Math.round(o.columns)), rows: Math.max(1, Math.round(o.rows)) };
  return withGrain(!!o.wood, kits("up", "across", "seal", "lead", "metal"), (k) => (o.opens === "fixed" ? fixedWindow : o.opens === "sash" ? sashWindow : casement)(k, shape, only));
}

/** All of a window, only what stays put when it opens, or one of the sashes that move (by its place in `movingSashes`). */
export type WindowPart = "all" | "still" | number;

export interface PaneRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
}
export interface MovingSash extends PaneRect {
  /** The side it is hinged on, swinging outwards about its outer edge at `z`; null for one that slides up by `lift`. */
  hinge: "left" | "right" | null;
  lift: number;
  glass: PaneRect;
}

/** Where the sashes of a casement window are, left to right. The ones at the ends open; any between them are fixed. */
function casementSashes({ x0, x1, y0, y1, z, depth, columns, ...o }: WindowShape) {
  const small = smallness({ x0, x1, y0, y1, z, depth, columns, ...o });
  const heft = o.heft ?? 1;
  const fw = 3.6 * small * heft;
  const per = panesPerSash(x1 - x0, columns);
  const n = columns / per;
  const mullion = 3 * small * heft;
  const cell = (x1 - x0 - 2 * fw - mullion * (n - 1)) / n;
  // the sash laps over the frame it closes against
  const lap = Math.min(0.9, mullion / 2 - 0.15);
  return Array.from({ length: n }, (_, i) => {
    const a = x0 + fw + i * (cell + mullion);
    return { i, a, cell, lap, per, hinge: (n === 1 || i < n / 2 ? "left" : "right") as "left" | "right", moves: i === 0 || i === n - 1, x0: a - lap, x1: a + cell + lap, y0: y0 + fw - lap, y1: y1 - fw + lap };
  });
}

/** One sheet of glass behind the whole of a shut window. */
export function insetGlass({ x0, x1, y0, y1, z, heft = 1 }: WindowShape): PaneRect {
  const d = 4 * heft;
  return { x0: x0 + d, x1: x1 - d, y0: y0 + d, y1: y1 - d, z };
}

/** The sashes that move when a window opens, and the glass that doesn't. */
export function movingSashes(shape: WindowShape): { moving: MovingSash[]; still: PaneRect[] } {
  const o = { ...shape, columns: Math.max(1, Math.round(shape.columns)), rows: Math.max(1, Math.round(shape.rows)) };
  const { y0, y1, z, depth } = o;
  const glazed = (r: Omit<PaneRect, "z">, wide: number, at: number): PaneRect => ({ x0: r.x0 + wide * 0.8, x1: r.x1 - wide * 0.8, y0: r.y0 + wide * 0.8, y1: r.y1 - wide * 0.8, z: at });
  if (o.opens === "fixed") return { moving: [], still: [insetGlass(o)] };
  if (o.opens === "sash") {
    const { a, b, mid, wide, fw, thin } = sashSizes(o);
    const lower = { x0: a, x1: b, y0: y0 + fw - 0.6, y1: mid + wide / 2 };
    const upper = { x0: a, x1: b, y0: mid - wide / 2, y1: y1 - fw + 0.6 };
    const at = z + thin / 2 - 0.1;
    return { moving: [{ ...lower, z: at, hinge: null, lift: Math.max(0, upper.y1 - lower.y1 - 3), glass: glazed(lower, wide, at) }], still: [glazed(upper, wide, z - thin / 2 - 0.3)] };
  }
  const all = casementSashes(o);
  const wide = (s: (typeof all)[number]) => Math.min(SASH_CM * (o.heft ?? 1), (s.x1 - s.x0) * 0.2, (s.y1 - s.y0) * 0.2);
  return {
    moving: all.filter((s) => s.moves).map((s) => ({ x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, z: z + 0.5 - (depth - 0.6) / 2, hinge: s.hinge, lift: 0, glass: glazed(s, wide(s), z + 0.5) })),
    still: all.filter((s) => !s.moves).map((s) => glazed(s, wide(s), z + 0.5)),
  };
}

type WindowKits = Record<"up" | "across" | "seal" | "lead" | "metal", Kit>;
const smallness = (o: WindowShape) => Math.min(1, (o.x1 - o.x0) / 50, (o.y1 - o.y0) / 50);

function fixedWindow(k: WindowKits, o: WindowShape, only: WindowPart) {
  if (typeof only === "number") return;
  const fw = 5 * smallness(o) * (o.heft ?? 1);
  const cell = (o.x1 - o.x0 - fw) / o.columns;
  for (let i = 0; i < o.columns; i++) sash(k, o.x0 + i * cell, o.x0 + (i + 1) * cell + fw, o.y0, o.y1, o.z - i * 0.02, o.depth, { columns: 1, rows: o.rows, ...looksOf(o) }, fw);
}

function casement(k: WindowKits, o: WindowShape, only: WindowPart) {
  const { x0, x1, y0, y1, z, depth, rows } = o;
  const small = smallness(o);
  const heft = o.heft ?? 1;
  const fw = 3.6 * small * heft;
  const h = depth / 2;
  if (typeof only !== "number") k.up.round(x0, x1, y0, y1, [[0, -h], [0, h - 0.8], [fw - 0.2, h - 0.8], [fw, h - 1], [fw, -h]], { z, across: k.across });
  const mullion = 3 * small * heft;
  let nth = 0;
  for (const s of casementSashes(o)) {
    if (s.i && typeof only !== "number") k.up.box(s.a - mullion, s.a, y0 + fw - 0.2, y1 - fw + 0.2, z - h, z + h - 0.8);
    const mine = s.moves ? nth++ : null;
    if (only !== "all" && only !== (mine ?? "still")) continue;
    sash(k, s.x0, s.x1, s.y0, s.y1, z + 0.5, depth - 0.6, { columns: s.per, rows, ...looksOf(o) });
    const w = Math.min(SASH_CM * heft, s.cell * 0.2);
    windowHandle(k.metal, s.hinge === "left" ? s.x1 - w / 2 + 0.2 : s.x0 + w / 2 - 0.2, y0 + (y1 - y0) * 0.44, z + h + 0.2, small);
  }
}

function sashSizes(o: WindowShape) {
  const small = smallness(o);
  const heft = o.heft ?? 1;
  const fw = 4.5 * small * heft;
  return { small, fw, mid: (o.y0 + o.y1) / 2, a: o.x0 + fw - 0.6, b: o.x1 - fw + 0.6, thin: o.depth * 0.42, wide: 4.6 * small * heft };
}

/** Two halves that slide up and down past each other, the lower one on the room's side. */
function sashWindow(k: WindowKits, o: WindowShape, only: WindowPart) {
  const { x0, x1, y0, y1, z, depth, columns, rows } = o;
  const { small, fw, mid, a, b, thin, wide } = sashSizes(o);
  const h = depth / 2;
  const still = typeof only !== "number";
  if (still) k.up.round(x0, x1, y0, y1, [[0, -h], [0, h], [fw - 0.6, h], [fw, h - 0.5], [fw, h - 1], [fw - 0.8, h - 1], [fw - 0.8, -h]], { z, across: k.across });
  const grid = { columns, rows: Math.max(1, Math.round(rows / 2)), ...looksOf(o) };
  if (still) sash(k, a, b, mid - wide / 2, y1 - fw + 0.6, z - thin / 2 - 0.3, thin, grid, wide);
  if (only === "still") return;
  sash(k, a, b, y0 + fw - 0.6, mid + wide / 2, z + thin / 2 - 0.1, thin, grid, wide);
  const front = z + thin - 0.1;
  // the catch where they meet, and two lifts to raise the lower one by
  const cx = (x0 + x1) / 2;
  const top = mid + wide / 2;
  k.metal.rod([cx, top, z + thin / 2], [cx, top + 0.7, z + thin / 2], 1.5 * small, 16);
  k.metal.bent([[cx, top + 0.9, z + thin / 2], [cx + 1.5 * small, top + 1.1, z + 0.4], [cx + 3.4 * small, top + 1.1, z - 0.6]], 0.45 * small, 8);
  for (const x of [x0 + (x1 - x0) * 0.27, x0 + (x1 - x0) * 0.73]) {
    const y = y0 + fw + wide / 2 - 0.6;
    k.metal.box(x - 1.6 * small, x + 1.6 * small, y - 0.5, y + 1.6 * small, front - 0.1, front + 0.35, 0.15);
    k.metal.box(x - 1.6 * small, x + 1.6 * small, y - 0.8, y - 0.2, front, front + 1.8, 0.25);
  }
}

function windowHandle(k: Kit, x: number, y: number, z: number, s: number) {
  k.box(x - 1.2 * s, x + 1.2 * s, y - 3.2 * s, y + 3.2 * s, z - 0.2, z + 0.7, 0.35);
  k.rod([x, y, z + 0.4], [x, y, z + 2.6], 0.75 * s);
  // the grip hangs down when the window is shut
  k.box(x - 0.9 * s, x + 0.9 * s, y - 10.5 * s, y + 1.1 * s, z + 2, z + 3.2, 0.45);
}

/* -------------------------------- Doors -------------------------------- */

/** The section of an architrave `wide` across, from its outer edge in. */
export function architraveSection(wide: number): P2[] {
  const s = wide / 7;
  return [
    [0, 0], [0, 1.6], [0.2 * s, 1.85], [1.5 * s, 1.85], [1.8 * s, 1.65], [2 * s, 1.35], [2.5 * s, 1.2], [4.9 * s, 1.05],
    [5.2 * s, 1.25], [5.7 * s, 1.35], [6.3 * s, 1.15], [6.8 * s, 0.75], [7 * s, 0.4], [7 * s, 0],
  ];
}

export interface LeafHole {
  y0: number;
  y1: number;
  glass: boolean;
  /** Panels side by side. */
  across?: number;
  /** Plain flat panels, without a moulding or a raised middle. */
  flat?: boolean;
}

/** How deep the panels lie below the face of a door. */
const SUNK_CM = 1.1;
/** Width of the upright between two panels side by side. */
const MUNTIN_CM = 9;

/** A door leaf centred on the origin: stiles and rails round moulded panels, or round glass. The holes run from the bottom up, all `wide` across. */
export function doorLeaf(k: Record<"up" | "across", Kit>, width: number, height: number, depth: number, wide: number, holes: readonly LeafHole[]) {
  const [hx, hy, hz] = [width / 2, height / 2, depth / 2];
  const px = wide / 2;
  for (const s of [-1, 1]) k.up.box(s * px, s * hx, -hy, hy, -hz, hz, 0.12);
  let from = -hy;
  for (const h of [...holes, null]) {
    k.across.box(-px, px, from, h ? h.y0 : hy, -hz + 0.015, hz - 0.015, 0.06);
    if (h) from = h.y1;
  }
  for (const h of holes) {
    const n = h.across ?? 1;
    const muntin = Math.min(MUNTIN_CM, wide * 0.18);
    const cell = (wide - muntin * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const a = -px + i * (cell + muntin);
      if (i) k.up.box(a - muntin, a, h.y0, h.y1, -hz + 0.02, hz - 0.02, 0.06);
      (h.glass ? beads : panel)(k, a, a + cell, hz, h);
    }
  }
}

/** Beads that hold a pane in a door, on both faces. */
function beads(k: Record<"up" | "across", Kit>, x0: number, x1: number, hz: number, h: LeafHole) {
  for (const flip of [false, true]) k.up.round(x0, x1, h.y0, h.y1, [[0, 0.95], [0.5, 1.4], [1, 1.25], [1.4, 0.6], [1.6, -hz + SUNK_CM + 0.2], [0, -hz + SUNK_CM + 0.2]], { flip, z: (flip ? -1 : 1) * (hz - SUNK_CM), across: k.across });
}

/** A panel, sunk below both faces of the door. */
function panel(k: Record<"up" | "across", Kit>, x0: number, x1: number, hz: number, h: LeafHole) {
  k.up.box(x0, x1, h.y0, h.y1, -hz + SUNK_CM, hz - SUNK_CM, 0);
  if (h.flat) {
    // a small slope down to it all round, which catches the light
    for (const flip of [false, true]) k.up.round(x0, x1, h.y0, h.y1, [[-0.05, 0], [-0.05, SUNK_CM + 0.02], [0.1, SUNK_CM + 0.02], [0.75, 0.05], [0.75, 0]], { flip, z: (flip ? -1 : 1) * (hz - SUNK_CM), across: k.across });
    return;
  }
  const [wide, tall] = [x1 - x0, h.y1 - h.y0];
  const m = Math.min(1, wide / 20, tall / 20);
  const mould: P2[] = [[0, SUNK_CM], [0.35 * m, SUNK_CM + 0.25], [0.8 * m, SUNK_CM + 0.2], [1.2 * m, SUNK_CM * 0.65], [1.7 * m, SUNK_CM * 0.4], [2 * m, 0], [0, 0]];
  for (const flip of [false, true]) {
    const s = flip ? -1 : 1;
    const z = s * (hz - SUNK_CM);
    k.up.round(x0, x1, h.y0, h.y1, mould, { flip, z, across: k.across });
    if (wide < 14 || tall < 14) continue;
    // the raised middle, with a wide bevel round it
    const inset = Math.min(4.5, wide * 0.12, tall * 0.12);
    const bevel = inset * 0.8;
    k.up.round(x0 + inset, x1 - inset, h.y0 + inset, h.y1 - inset, [[0, 0], [0, 0.12], [bevel, 0.65], [bevel + 0.3, 0.8], [bevel + 0.3, 0]], { flip, z });
    const e = inset + bevel + 0.28;
    k.up.box(x0 + e, x1 - e, h.y0 + e, h.y1 - e, z, z + s * 0.8, 0);
  }
}

/** A door of upright boards with a groove at every joint. */
export function boardedLeaf(k: Kit, width: number, height: number, depth: number) {
  const n = Math.max(3, Math.round(width / 12));
  const w = width / n;
  for (let i = 0; i < n; i++) k.box(-width / 2 + i * w, -width / 2 + (i + 1) * w, -height / 2, height / 2, -depth / 2, depth / 2, 0.8);
}

export interface LeafShape {
  width: number;
  height: number;
  depth: number;
  /** The way its free edge points along x. */
  dir: 1 | -1;
  glazing: DoorGlazing;
  design: DoorDesign;
  handle: DoorHandleKind;
  wood: boolean;
  leaded: boolean;
}

/** Where the pane is in a door leaf centred on the origin, or null. */
export function leafGlass({ width, height, glazing }: LeafShape): Omit<PaneRect, "z"> | null {
  if (glazing === "none") return null;
  const g = DOOR_GLASS[glazing];
  return { x0: (-width * g.w) / 2, x1: (width * g.w) / 2, y0: height * (g.y0 - 0.5), y1: height * (g.y1 - 0.5) };
}

/** A door leaf centred on the origin: panels, boards, or framed round a pane of glass, with a handle on both sides. */
export function leafParts(o: LeafShape) {
  const { width, height, depth, dir, design, handle } = o;
  const g = leafGlass(o);
  const wide = g ? g.x1 - g.x0 : width * 0.68;
  const at = (share: number) => height * (share - 0.5);
  return withGrain(o.wood, kits("up", "across", "metal", "lead"), (k) => {
    const bands = DOOR_PANELS[design];
    const flat = FLAT_PANELS.has(design);
    const holes: LeafHole[] = g ? [{ y0: g.y0, y1: g.y1, glass: true }] : bands.map((b) => ({ y0: at(b.from), y1: at(b.to), glass: false, across: b.across, flat }));
    // panels below the glass when there's room for them
    if (g && bands.length && g.y0 >= at(0.45)) holes.unshift({ y0: at(0.09), y1: g.y0 - height * 0.08, glass: false, across: bands[0].across, flat });
    if (!g && design === "boarded") boardedLeaf(k.up, width, height, depth);
    else if (!holes.length) k.up.box(-width / 2, width / 2, -height / 2, height / 2, -depth / 2, depth / 2, 0.12);
    else doorLeaf(k, width, height, depth, wide, holes);
    if (g && o.leaded) leads(k.lead, g.x0, g.x1, g.y0, g.y1, 0);
    const x = dir * (width / 2 - 6);
    const y = 99 - height / 2;
    for (const side of [-1, 1] as const) {
      const face = side * (depth / 2);
      if (handle === "knob") knob(k.metal, x, y, face, side);
      else if (handle === "pull") pull(k.metal, x, y, face, side);
      else lever(k.metal, x, y, face, side, dir === 1 ? -1 : 1);
    }
    // the plate round the latch, in the edge of the door
    k.metal.box((dir * width) / 2, dir * (width / 2 + 0.06), y - 6, y + 6, -1.1, 1.1, 0);
  });
}

/** How wide the outer frame of glazed doors is, and the frame of each leaf. */
export const DOOR_FRAME = 6;
export const LEAF_SASH = { frenchDoors: 7.5, slidingDoors: 6.5 };

/** A lever on a round rose. It stands on the face at z, and points along x by `way`. */
export function lever(k: Kit, x: number, y: number, z: number, side: 1 | -1, way: 1 | -1) {
  k.rod([x, y, z], [x, y, z + side * 0.8], 2.6, 24, 2.4);
  k.rod([x, y, z + side * 0.7], [x, y, z + side * 3.6], 0.95);
  k.bent([[x, y, z + side * 3.4], [x + way * 1.2, y, z + side * 4.4], [x + way * 4, y + 0.1, z + side * 4.7], [x + way * 9, y - 0.1, z + side * 4.7], [x + way * 12.5, y - 0.3, z + side * 4.4]], 0.85);
}

/** A round knob on a rose. */
export function knob(k: Kit, x: number, y: number, z: number, side: 1 | -1) {
  k.rod([x, y, z], [x, y, z + side * 0.8], 2.9, 24, 2.6);
  k.rod([x, y, z + side * 0.7], [x, y, z + side * 3], 1.1, 16);
  const ball = new THREE.SphereGeometry(2.7, 24, 16);
  ball.scale(1, 1, 0.78);
  k.add(ball, x, y, z + side * 4.6);
}

/** A straight bar to pull a door by. */
export function pull(k: Kit, x: number, y: number, z: number, side: 1 | -1) {
  for (const d of [-13, 13]) k.rod([x, y + d, z], [x, y + d, z + side * 4], 0.75);
  k.rod([x, y - 17, z + side * 4], [x, y + 17, z + side * 4], 1.05, 16);
}

/** A lever on a long plate with a keyhole, for outside doors. */
export function plateLever(k: Kit, x: number, y: number, z: number, side: 1 | -1, way: 1 | -1) {
  k.box(x - 1.5, x + 1.5, y - 16, y + 6, z, z + side * 0.9, 0.3);
  k.rod([x, y, z + side * 0.7], [x, y, z + side * 3.4], 0.95);
  k.bent([[x, y, z + side * 3.2], [x + way * 1.2, y, z + side * 4.1], [x + way * 4, y, z + side * 4.3], [x + way * 12, y, z + side * 4.3]], 0.85);
  k.rod([x, y - 10, z + side * 0.8], [x, y - 10, z + side * 1.3], 0.85, 14);
}

/** The knuckle of a butt hinge, on the line a door turns about. */
export function hinge(k: Kit, x: number, y: number, z: number) {
  for (const [a, b] of [[-4.5, -1.6], [-1.45, 1.45], [1.6, 4.5]]) k.rod([x, y + a, z], [x, y + b, z], 0.7, 10);
  k.rod([x, y - 4.9, z], [x, y + 4.9, z], 0.5, 8);
}

/** Heights of the hinges on a door leaf this tall. */
export const hingeHeights = (tall: number) => (tall > 190 ? [24, tall * 0.52, tall - 18] : [tall * 0.13, tall * 0.88]);
