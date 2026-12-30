"use client";

import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import type { LookValue } from "@/lib/garden/options";
import { blobCards, type Blob, type Card, type Strip } from "./foliage";
import type { BuiltPart, Kit, V3 } from "./kit";
import type { LeafLook } from "./gardenMaterials";

/** The shapes plants grow in (crowns, mounds, clumps, fountains of leaves, climbers), shared by every plant's recipe. */

export interface Dim {
  w: number;
  d: number;
  h: number;
  c: string;
  a: string;
  seed: number;
  /** What has been chosen about it, everything filled in (lib/garden/options.ts). */
  look?: Record<string, LookValue>;
}

/** One of its choices. */
export const opt = <T extends LookValue>(s: Dim, id: string) => s.look?.[id] as T;

export type Recipe = (k: Kit, s: Dim) => void;

export const SOIL = "#4a3627";
export const BARK = "#6b5442";
export const STEM = "#6a8a45";

export const tint = (hex: string, amount: number) => "#" + new THREE.Color(hex).lerp(new THREE.Color(amount >= 0 ? "#ffffff" : "#000000"), Math.abs(amount)).getHexString();

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Rounded masses spread through an egg-shaped space. */
export function crown(rand: () => number, n: number, y0: number, y1: number, rx: number, rz: number, size: number): Blob[] {
  const cy = (y0 + y1) / 2;
  const ry = (y1 - y0) / 2;
  const out: Blob[] = [{ at: [0, cy, 0], r: [rx * 0.62, ry * 0.7, rz * 0.62] }];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const a = i * 2.4 + rand() * 0.6;
    const u = 1 - 2 * t; // from the top down
    const ring = Math.sqrt(1 - u * u);
    const s = size * (0.8 + rand() * 0.4);
    out.push({ at: [Math.cos(a) * ring * rx * (1 - s), cy + u * ry * (1 - s), Math.sin(a) * ring * rz * (1 - s)], r: [rx * s, ry * s, rz * s] });
  }
  return out;
}

export function trunk(k: Kit, color: string, r: number, top: number, blobs: Blob[], bend = 4) {
  const mid: V3 = [k.between(-bend, bend), top * 0.5, k.between(-bend, bend)];
  const end: V3 = [k.between(-bend, bend), top, k.between(-bend, bend)];
  k.rod("wood", color, [0, 0, 0], [mid[0] * 0.12, r * 2.6, mid[2] * 0.12], r * 1.45, r * 0.98, 12);
  k.rod("wood", color, [0, 0, 0], mid, r, r * 0.82, 12);
  k.rod("wood", color, mid, end, r * 0.82, r * 0.6, 12);
  for (const b of blobs.slice(1)) {
    const from: V3 = [mid[0] + (end[0] - mid[0]) * 0.7, top * k.between(0.72, 1), mid[2] + (end[2] - mid[2]) * 0.7];
    k.rod("wood", color, from, b.at, r * 0.36, r * 0.1, 7);
    // bare in winter: the twigs show
    if (k.growing && !k.growing.leaf(color))
      for (let i = 0; i < 9; i++) {
        const t = k.between(0.45, 1);
        const root: V3 = [from[0] + (b.at[0] - from[0]) * t, from[1] + (b.at[1] - from[1]) * t, from[2] + (b.at[2] - from[2]) * t];
        const tip: V3 = [b.at[0] + k.between(-0.95, 0.95) * b.r[0], b.at[1] + k.between(-0.2, 0.95) * b.r[1], b.at[2] + k.between(-0.95, 0.95) * b.r[2]];
        k.rod("wood", color, root, tip, r * 0.12, r * 0.03, 5);
      }
  }
}

export function leafyTree(k: Kit, s: Dim, o: { clear: number; blobs: number; size: number; leaf: number; perBlob: number; look?: "leaf" | "small" | "maple"; r: number; hue?: number }) {
  const rand = mulberry32(s.seed);
  const y0 = s.h * o.clear;
  const edge = 1 - (o.leaf * 0.45) / Math.min(s.w, s.d);
  const blobs = crown(rand, o.blobs, y0, s.h - o.leaf * 0.3, (s.w / 2) * edge, (s.d / 2) * edge, o.size);
  trunk(k, s.a, o.r, y0 + (s.h - y0) * 0.45, blobs);
  k.leaves(o.look ?? "leaf", s.c, blobCards(blobs, o.perBlob, o.leaf, s.seed + 1), { hueVary: o.hue ?? 0.035 });
  return blobs;
}

/** A mound of leaves on the ground. */
export function bush(k: Kit, s: Dim, leaf: number, per: number, look: "leaf" | "small" = "small") {
  const rand = mulberry32(s.seed);
  const blobs = crown(rand, 8, -s.h * 0.12, s.h - leaf * 0.25, s.w / 2 - leaf * 0.3, s.d / 2 - leaf * 0.3, 0.5);
  for (const b of blobs.slice(1, 6)) k.rod("wood", BARK, [0, 0, 0], b.at, 1.4, 0.5, 6);
  const cards = blobCards(blobs, per, leaf, s.seed + 1).filter((c) => c.at.y > leaf * 0.25);
  k.leaves(look, s.c, cards);
  return blobs;
}

/** Flower heads over the outside of some masses, facing out. */
export function blooms(k: Kit, blobs: Blob[], n: number, size: number, color: string, seed: number, from = 0.2) {
  const cards = blobCards(blobs, Math.ceil((n * 3) / blobs.length), size, seed)
    .filter((c) => c.light > 0.55 && c.out.y > from - 0.4)
    .slice(0, n)
    .map((c) => ({ ...c, at: c.at.clone().addScaledVector(c.out, size * 0.25), light: 0.9 }));
  k.leaves("bloom", color, cards, { hueVary: 0.03 });
}

export const upright = (x: number, z: number, y: number, size: number, light = 0.9, lean = 0): Card => ({ at: v(x, y, z), out: v(lean, 1, lean * 0.5).normalize(), size, light });

/** Scatter points over an oval or rectangle. */
export function scatter(rand: () => number, n: number, w: number, d: number, round: boolean): [number, number][] {
  const out: [number, number][] = [];
  while (out.length < n) {
    const x = rand() * 2 - 1;
    const z = rand() * 2 - 1;
    if (round && x * x + z * z > 1) continue;
    out.push([(x * w) / 2, (z * d) / 2]);
  }
  return out;
}

/** Rows or drifts of mixed flowers and greenery, from height y. `inside` keeps them to a bed of its own shape: is this spot in it, that far from its edge? */
export function planting(k: Kit, w: number, d: number, y: number, h: number, green: string, bloom: string, seed: number, density = 1, round = false, inside?: (x: number, z: number, margin: number) => boolean) {
  const rand = mulberry32(seed);
  const kept = (pts: [number, number][], margin: number) => (inside ? pts.filter(([x, z]) => inside(x, z, margin)) : pts);
  const n = Math.max(6, Math.round(((w * d) / 220) * density));
  const size = Math.min(h, 34);
  k.leaves("blade", green, kept(scatter(rand, n, w - size * 0.6, d - size * 0.6, round), size * 0.3).map(([x, z]) => upright(x, z, y - 1, size * (0.7 + rand() * 0.4), 0.55 + rand() * 0.4)), { upright: true, hueVary: 0.05 });
  const mounds: Blob[] = kept(scatter(rand, Math.max(2, Math.round((w * d) / 1600)), w - h * 0.5, d - h * 0.5, round), h * 0.25).map(([x, z]) => {
    const r = h * (0.24 + rand() * 0.16);
    return { at: [x, y + r * 0.7, z], r: [r, r, r] };
  });
  k.leaves("small", tint(green, 0.05), blobCards(mounds, 26, h * 0.24, seed + 3));
  const hues = [bloom, tint(bloom, 0.45), "#f3efe4", "#8f76c4", "#f0c04a"];
  const heads = kept(scatter(rand, Math.round(n * 0.9), w - 10, d - 10, round), 5);
  hues.forEach((hue, i) => {
    const mine = heads.filter((_, j) => (i < 2 ? j % 5 < 3 && j % 2 === i : j % 5 === (i < 4 ? 3 : 4) && Math.floor(j / 5) % 2 === i % 2));
    k.leaves("bloom", hue, mine.map(([x, z]) => ({ at: v(x, y + h * (0.55 + rand() * 0.42), z), out: v((rand() - 0.5) * 0.7, 1, (rand() - 0.5) * 0.7).normalize(), size: 5 + rand() * 4, light: 0.95 })));
  });
}

/* ------------------------------ more plant shapes ----------------------------- */

const TAU = Math.PI * 2;

/** A leafy or needled shell round an upright axis. `radius` gives its outline, 0..1, from the ground (0) to the tip (1). */
export function shell(k: Kit, s: Dim, o: { look: LeafLook; leaf: number; n: number; y0?: number; radius: (t: number) => number; lift?: number; deep?: number; hue?: number }) {
  const rand = mulberry32(s.seed + 1);
  const y0 = o.y0 ?? 0;
  const deep = o.deep ?? 0.28;
  const cards: Card[] = [];
  for (let i = 0; cards.length < o.n && i < o.n * 12; i++) {
    const t = rand();
    const R = o.radius(t);
    if (rand() > R + 0.06) continue; // as many leaves to each bit of surface, wide or narrow
    const a = rand() * TAU;
    const depth = 1 - deep * rand();
    const x = Math.cos(a) * R * depth;
    const z = Math.sin(a) * R * depth;
    cards.push({ at: v(x * (s.w / 2 - o.leaf * 0.35), y0 + t * (s.h - y0 - o.leaf * 0.4) + o.leaf * 0.2, z * (s.d / 2 - o.leaf * 0.35)), out: v(Math.cos(a), o.lift ?? 0.35, Math.sin(a)).normalize(), size: o.leaf, light: (1 - (1 - depth) / deep) * (0.62 + 0.38 * t) });
  }
  k.leaves(o.look, s.c, cards, { hueVary: o.hue });
}

/** A curve from a point outwards at angle `a`: rising by `lift` half way, ending `end` above (or below) where it began. */
export function bow(at: V3, a: number, reach: number, lift: number, end: number, n = 6): THREE.Vector3[] {
  const [dx, dz] = [Math.cos(a), Math.sin(a)];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const r = reach * (2 * t * (1 - t) * 0.42 + t * t);
    return v(at[0] + dx * r, at[1] + 2 * t * (1 - t) * lift + t * t * end, at[2] + dz * r);
  });
}

/** Leaves springing from one point and arching over: grasses, ferns, palms, yuccas. Reaches are shares of the half width and depth. */
export function fountain(k: Kit, s: Dim, o: { look: LeafLook; at: V3; n: number; reach: [number, number]; lift: [number, number]; end: [number, number]; width: number; fold?: number; color?: string; segs?: number; foot?: number; hue?: number }) {
  const rand = mulberry32(s.seed + 11 + o.n);
  const strips: Strip[] = [];
  for (let i = 0; i < o.n; i++) {
    const q = (i + 0.5) / o.n; // from the upright middle ones to the outer, lower ones
    const mix = ([p0, p1]: [number, number]) => p0 + (p1 - p0) * q;
    const a = i * 2.39996 + rand() * 0.5;
    const r = mix(o.reach) * (0.85 + rand() * 0.15);
    const foot = (o.foot ?? 0) * Math.sqrt(q);
    const path = bow(o.at, a, 1, mix(o.lift), mix(o.end) * (0.9 + rand() * 0.1), o.segs ?? 6);
    for (const p of path) {
      p.x = o.at[0] + Math.cos(a) * foot + (p.x - o.at[0]) * r * (s.w / 2 - foot);
      p.z = o.at[2] + Math.sin(a) * foot + (p.z - o.at[2]) * r * (s.d / 2 - foot);
    }
    strips.push({ path, width: o.width * (0.85 + rand() * 0.3), fold: o.fold, light: 0.75 + rand() * 0.25 });
  }
  k.strips(o.look, o.color ?? s.c, strips, { hueVary: o.hue });
}

/** A clump of flowers on stems. `head` draws each flower at the top of its stem. Returns nothing drawn below `foliage` but leaves. */
export function clump(k: Kit, s: Dim, o: { n: number; round?: boolean; top?: [number, number]; stem?: number; stemColor?: string; spread?: number; head: (tip: V3, i: number, rand: () => number) => void }) {
  const rand = mulberry32(s.seed + 21);
  const [lo, hi] = o.top ?? [0.78, 1];
  scatter(rand, o.n, s.w * 0.84, s.d * 0.84, o.round ?? true).forEach(([x, z], i) => {
    const tip: V3 = [x, s.h * (lo + (hi - lo) * (i === 0 ? 1 : rand())), z];
    const foot: V3 = [x * (o.spread ?? 0.8), 0, z * (o.spread ?? 0.8)];
    k.rod("felt", o.stemColor ?? STEM, foot, tip, o.stem ?? 0.4, (o.stem ?? 0.4) * 0.75, 4, { open: true });
    o.head(tip, i, rand);
  });
}

/** Blades or straps of leaf coming up all over a patch. */
export function blades(k: Kit, s: Dim, o: { n: number; h: number; width: number; color?: string; round?: boolean; arch?: number }) {
  const rand = mulberry32(s.seed + 31);
  k.strips(
    "strap",
    o.color ?? s.c,
    scatter(rand, o.n, s.w * 0.8, s.d * 0.8, o.round ?? true).map(([x, z]): Strip => {
      const h = o.h * (0.75 + rand() * 0.25);
      const bend = (o.arch ?? 0.35) * (0.5 + rand());
      return { path: bow([x, 0, z], rand() * TAU, h * bend, h * 0.75, h * (1 - bend * 0.45), 4), width: o.width * (0.8 + rand() * 0.4), light: 0.7 + rand() * 0.3, fold: 0.2 };
    }),
  );
}

/** Flowers packed round the top of a stem: foxgloves, delphiniums, lilac. Tapers to the tip. */
export function spire(tip: V3, len: number, r: number, n: number, size: number, rand: () => number): Card[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i + rand()) / n;
    const a = i * 2.4;
    const q = r * (1 - 0.78 * t);
    return { at: v(tip[0] + Math.cos(a) * q, tip[1] - len * (1 - t), tip[2] + Math.sin(a) * q), out: v(Math.cos(a), 0.15, Math.sin(a)).normalize(), size: size * (1 - 0.5 * t), light: 0.85 + rand() * 0.15 };
  });
}

/** A ball of petals or florets. */
export const pompom = (at: V3, r: number | V3, n: number, size: number, seed: number): Card[] => blobCards([{ at, r: typeof r === "number" ? [r, r, r] : r }], n, size, seed).map((c) => ({ ...c, light: 0.6 + 0.4 * c.light }));

/** Hanging clusters under some masses: wisteria, laburnum, grapes. */
export function tassels(k: Kit, color: string, points: V3[], len: number, r: number, size: number, seed: number) {
  const rand = mulberry32(seed);
  const cards: Card[] = [];
  for (const p of points) {
    const L = len * (0.7 + rand() * 0.3);
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const a = i * 2.4 + rand();
      const q = r * (1 - 0.8 * t);
      cards.push({ at: v(p[0] + Math.cos(a) * q, p[1] - t * L, p[2] + Math.sin(a) * q), out: v(Math.cos(a), 0.1, Math.sin(a)).normalize(), size: size * (1.1 - 0.45 * t), light: 0.95 - 0.2 * t });
    }
  }
  k.leaves("bloom", color, cards, { hueVary: 0.04 });
}

/** Points on the outside of a plant, spread over it, from the masses it's made of: where its flowers and fruit show. */
export function outside(blobs: Blob[], n: number, seed: number, from = -1): Card[] {
  const buried = (p: THREE.Vector3) => blobs.some((b) => ((p.x - b.at[0]) / b.r[0]) ** 2 + ((p.y - b.at[1]) / b.r[1]) ** 2 + ((p.z - b.at[2]) / b.r[2]) ** 2 < 0.74);
  const all = blobCards(blobs, Math.ceil((n * 9) / blobs.length), 1, seed).filter((c) => c.out.y > from && c.at.y > 2 && !buried(c.at));
  const step = Math.max(1, all.length / n);
  return Array.from({ length: Math.min(n, all.length) }, (_, i) => all[Math.floor(i * step)]);
}

/** Flowers dotted over the outside of a plant, facing out. */
export function dotted(k: Kit, blobs: Blob[], n: number, size: number, color: string, seed: number, from = -0.2) {
  k.leaves("bloom", color, outside(blobs, n, seed, from).map((c) => ({ ...c, at: c.at.clone().addScaledVector(c.out, size * 0.25), size, light: 0.95 })), { hueVary: 0.03, loose: 0.8 });
}

/** Fruit or berries hanging on the outside of a plant. */
export function fruit(k: Kit, blobs: Blob[], n: number, r: number | V3, color: string, seed: number) {
  for (const c of outside(blobs, n, seed)) k.ball("plastic", color, [c.at.x, c.at.y, c.at.z], r, 7, { vary: 0.16 });
}

/**
 * A plant trained flat against the wall or fence behind it (z = -d/2). `fill` says how likely each
 * part is to be covered: u across (-1..1), t up (0..1). Returns its masses, for flowers.
 */
export function climber(k: Kit, s: Dim, o: { look: LeafLook; leaf: number; per: number; fill: (u: number, t: number) => number; stems?: number; wires?: boolean; hue?: number; bark?: string }): Blob[] {
  const rand = mulberry32(s.seed + 41);
  const back = -s.d / 2;
  const cell = Math.max(18, Math.min(30, s.w / 6, s.h / 6));
  const [nx, ny] = [Math.max(2, Math.round(s.w / cell)), Math.max(2, Math.round(s.h / cell))];
  const blobs: Blob[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const u = ((i + 0.5) / nx) * 2 - 1;
      const t = (j + 0.5) / ny;
      if (rand() > o.fill(u, t)) continue;
      const thick = s.d * (0.24 + rand() * 0.12);
      blobs.push({ at: [(u * (s.w - cell)) / 2 + (rand() - 0.5) * cell * 0.6, cell * 0.5 + t * (s.h - cell) + (rand() - 0.5) * cell * 0.5, back + thick], r: [cell * 0.8, cell * 0.8, thick] });
    }
  const bark = o.bark ?? BARK;
  const n = o.stems ?? 4;
  if (o.wires) for (let y = s.h * 0.25; y < s.h; y += s.h * 0.24) k.rod("metal", "#8b8f91", [-s.w / 2, y, back + 1.5], [s.w / 2, y, back + 1.5], 0.25, 0.25, 4);
  for (let i = 0; i < n; i++) {
    let p: V3 = [(rand() - 0.5) * s.w * 0.12, 0, back + 4];
    const aim = n === 1 ? 0 : ((i / (n - 1)) * 2 - 1) * 0.72;
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      const q: V3 = [aim * (s.w / 2) * Math.pow(t, 0.8) + (rand() - 0.5) * 10, s.h * 0.86 * t, back + 3 + rand() * 3];
      k.rod("wood", bark, p, q, 1.9 - t * 1.2, 1.7 - t * 1.2, 6);
      p = q;
    }
  }
  k.leaves(o.look, s.c, blobCards(blobs, o.per, o.leaf, s.seed + 1).filter((c) => c.at.z > back + 1 && c.at.y > 2), { hueVary: o.hue });
  return blobs;
}

/** A terracotta-style pot with soil in it. Returns the height of the soil. */
export function pot(k: Kit, color: string, r: number, h: number, at: V3 = [0, 0, 0]): number {
  const mat = k.potLook?.mat ?? "render";
  const style = k.potLook?.style ?? "classic";
  const soil = (q: number) => k.drum("soil", SOIL, [at[0], at[1] + h * 0.84, at[2]], q, h * 0.04, 22);
  if (style === "square") {
    const t = Math.max(1.2, r * 0.1);
    const q = r * 0.92;
    for (const e of [-1, 1]) {
      k.box(mat, color, at[0] - q, at[0] + q, at[1], at[1] + h, at[2] + e * q - (e > 0 ? t : 0), at[2] + e * q + (e > 0 ? 0 : t));
      k.box(mat, color, at[0] + e * q - (e > 0 ? t : 0), at[0] + e * q + (e > 0 ? 0 : t), at[1], at[1] + h, at[2] - q + t, at[2] + q - t);
    }
    k.box("soil", SOIL, at[0] - q + t, at[0] + q - t, at[1] + h * 0.1, at[1] + h * 0.88, at[2] - q + t, at[2] + q - t);
    return at[1] + h * 0.88;
  }
  if (style === "cylinder") k.turned(mat, color, at, [[0.1, 0], [r * 0.94, 0], [r * 0.95, h], [r * 0.86, h], [r * 0.85, h * 0.86]], 32);
  else if (style === "bowl") k.turned(mat, color, at, [[0.1, 0], [r * 0.42, 0], [r * 0.74, h * 0.2], [r * 0.95, h * 0.55], [r, h * 0.92], [r * 0.97, h], [r * 0.9, h], [r * 0.86, h * 0.86]], 32);
  else k.turned(mat, color, at, [[0.1, 0], [r * 0.7, 0], [r * 0.93, h * 0.8], [r, h * 0.8], [r, h], [r * 0.88, h], [r * 0.86, h * 0.86]], 26);
  soil(r * 0.88);
  return at[1] + h * 0.88;
}

/**
 * Plants grow roughly to size; this stretches one to fill its stored size exactly. The trunk stays in
 * the middle, or, for plants on a wall, the back stays on the wall.
 */
export function fit(parts: BuiltPart[], s: Dim, onWall: boolean): BuiltPart[] {
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  if (box.isEmpty() || box.max.y <= 0) return parts;
  const kx = s.w / 2 / Math.max(-box.min.x, box.max.x);
  const kz = onWall ? s.d / (box.max.z - box.min.z) : s.d / 2 / Math.max(-box.min.z, box.max.z);
  const m = new THREE.Matrix4().makeScale(kx, s.h / box.max.y, kz);
  if (onWall) m.setPosition(0, 0, -s.d / 2 - box.min.z * kz);
  const n = new THREE.Vector3();
  for (const { geometry } of parts) {
    geometry.attributes.position.applyMatrix4(m);
    // the lean of a surface changes with the stretch; leaves keep the soft light they were given
    const nor = geometry.attributes.normal;
    for (let i = 0; i < nor.count; i++) {
      n.fromBufferAttribute(nor, i);
      n.set(n.x / kx, (n.y * box.max.y) / s.h, n.z / kz).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return parts;
}
