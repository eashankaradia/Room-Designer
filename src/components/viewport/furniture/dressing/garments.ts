"use client";

import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import type { DressKit, DressMat } from "./shapes";

/**
 * Clothes as cloth: garments hung on hangers, things hung over a bar, and
 * folded things. Each is a thin shape with folds that deepen towards the hem,
 * a hem that is turned in, and colours that darken a little inside the folds,
 * so it reads as cloth even where the room's light is flat. Lengths in cm.
 */

export type Garment = "shirt" | "dress" | "coat" | "trousers";
export interface Cloth {
  mat: DressMat;
  color: string;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const soft = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Straight lines through [at, value] points. */
export function along(points: ReadonlyArray<readonly [number, number]>, v: number) {
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (v <= points[i][0]) return mix(points[i - 1][1], points[i][1], (v - points[i - 1][0]) / (points[i][0] - points[i - 1][0]));
  return points[points.length - 1][1];
}

/** A row of points round something, each with how light it is (1: the cloth's own colour). */
export type Point = readonly [x: number, y: number, z: number, light: number];

/** A smooth skin over rows of points; `closed` joins the end of each row to its start. The outside faces the way (row to row) x (along the row), or the other way with `flip`; `gap` leaves places out. */
export function skin(k: DressKit, { mat, color }: Cloth, rows: Point[][], closed: boolean, m?: THREE.Matrix4, flip = false, gap?: (row: number, i: number) => boolean) {
  const n = rows[0].length;
  const c = new THREE.Color(color);
  const pos: number[] = [];
  const col: number[] = [];
  for (const r of rows)
    for (const [x, y, z, l] of r) {
      pos.push(x, y, z);
      col.push(c.r * l, c.g * l, c.b * l);
    }
  const idx: number[] = [];
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (gap?.(j, i)) continue;
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      if (flip) idx.push(a, b, b + n, a, b + n, a + n);
      else idx.push(a, b + n, b, a, a + n, b + n);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (m) g.applyMatrix4(m);
  k.add(mat, color, g);
}

/* --------------------------------- Hanging -------------------------------- */

export interface Cut {
  /** Half widths down the body, as shares of the half shoulder: [share of the length, width]. */
  body: ReadonlyArray<readonly [number, number]>;
  /** How far the shoulders slope down, and half the width of the neck. */
  slope: number;
  neck: number;
  /** Half the thickness of the body, and how deep its folds get at the hem. */
  thick: number;
  folds: number;
  /** Sleeves: how long, as a share of the usual long one. 0 for none. */
  sleeve: number;
  sleeveWide: number;
  style: "shirt" | "jumper" | "tee" | "dress" | "coat" | "jacket";
  mat: DressMat;
}

export const CUTS: Record<Cut["style"], Cut> = {
  shirt: { style: "shirt", body: [[0, 0.86], [0.12, 0.88], [0.3, 0.76], [1, 0.74]], slope: 4.6, neck: 5.4, thick: 1.15, folds: 0.95, sleeve: 1, sleeveWide: 3.5, mat: "woven" },
  jumper: { style: "jumper", body: [[0, 0.84], [0.14, 0.86], [0.32, 0.76], [0.9, 0.76], [1, 0.68]], slope: 5, neck: 6.4, thick: 1.6, folds: 0.6, sleeve: 1, sleeveWide: 3.9, mat: "knit" },
  tee: { style: "tee", body: [[0, 0.86], [0.12, 0.88], [0.3, 0.8], [1, 0.8]], slope: 4.8, neck: 6.6, thick: 0.95, folds: 0.95, sleeve: 0.34, sleeveWide: 4, mat: "woven" },
  dress: { style: "dress", body: [[0, 0.72], [0.1, 0.7], [0.2, 0.62], [0.36, 0.5], [0.44, 0.52], [1, 0.92]], slope: 4, neck: 7, thick: 0.9, folds: 1.1, sleeve: 0, sleeveWide: 0, mat: "woven" },
  coat: { style: "coat", body: [[0, 0.86], [0.1, 0.88], [0.24, 0.78], [0.45, 0.74], [1, 0.84]], slope: 4.4, neck: 5.4, thick: 1.8, folds: 0.65, sleeve: 1.04, sleeveWide: 4.2, mat: "woven" },
  jacket: { style: "jacket", body: [[0, 0.86], [0.14, 0.88], [0.34, 0.76], [1, 0.78]], slope: 4.2, neck: 5.2, thick: 1.7, folds: 0.45, sleeve: 1, sleeveWide: 3.9, mat: "woven" },
};

/** The folds of one garment: how far its middle swings to and fro at x (share of the half width) and v (share of the length). */
function foldsOf(seed: number, waves: number) {
  const r = mulberry32(seed * 7919 + 13);
  const a = r() * 6.3;
  const b = r() * 6.3;
  const c = r() * 6.3;
  const lean = (r() - 0.5) * 1.4;
  return (x: number, v: number) => 0.62 * Math.sin(x * waves + a + lean * v) + 0.38 * Math.sin(x * waves * 1.83 + b - lean * v) + 0.22 * Math.sin(x * 2 + c) * v;
}

/** How far the shoulders of a garment have dropped at x from its middle. */
const shoulder = (x: number, slope: number, neck: number, S: number) => (Math.abs(x) <= neck * 0.7 ? 0 : -slope * soft(neck * 0.7, S, Math.abs(x)) ** 0.8);

const WOOD: Cloth = { mat: "cloth", color: "#8a6a49" };
const STEEL = "#bdbab4";

/** A shaped wooden hanger over a rail that runs along x at y = 0, its arms along z, reaching `half` either way; `drop` says how far below the rail its top is, `t` of the way out. */
function hanger(k: DressKit, x: number, y: number, z: number, half: number, drop: (t: number) => number, bar: boolean) {
  k.ring("shiny", STEEL, [x, y, z], 1.75, 0.16, { rot: [0, Math.PI / 2, 0], arc: Math.PI * 1.25, seg: 12, tubeSeg: 5 });
  k.rod("shiny", STEEL, [x, y - 1.6, z + 0.6], [x, y - 4.4, z], 0.16, 0.16, 5);
  for (const s of [-1, 1]) {
    const rows: Point[][] = [0, 0.35, 0.7, 0.94, 1].map((t) => {
      const w = (bar ? mix(0.55, 0.85, t) : 0.36) * (t === 1 ? 0.5 : 1);
      const h = mix(1.5, 1, t) * (t === 1 ? 0.6 : 1);
      const cy = y - drop(t) - h;
      return [0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i * Math.PI) / 3;
        return [x + Math.cos(a) * w, cy + Math.sin(a) * h, z + s * half * t, 1] as const;
      });
    });
    skin(k, WOOD, rows, true, undefined, s > 0);
  }
  if (bar) k.rod("shiny", STEEL, [x, y - drop(0.8) - 1.6, z - half * 0.8], [x, y - drop(0.8) - 1.6, z + half * 0.8], 0.3, 0.3, 6);
}

/** Which cut a garment gets: the same kind of thing comes in a few. */
function cutFor(kind: Exclude<Garment, "trousers">, seed: number, len: number): Cut {
  if (kind === "dress") return CUTS.dress;
  if (kind === "coat") return len < 72 ? CUTS.jacket : CUTS.coat;
  return [CUTS.shirt, CUTS.jumper, CUTS.shirt, CUTS.tee, CUTS.jacket, CUTS.shirt][seed % 6];
}

/**
 * One thing on a hanger. The rail runs along X through (x, railY, z), so the
 * garment hangs with its shoulders front to back. `half` is as far as it
 * reaches either way, `len` how far it hangs below the hanger, `wide` the
 * room it has along the rail.
 */
export function hang(k: DressKit, kind: Garment, color: string, x: number, railY: number, z: number, half: number, len: number, seed = Math.floor(k.random() * 997), wide = 5.4) {
  if (kind === "trousers") return hungTrousers(k, color, x, railY, z, half, len, seed, wide);
  const cut = cutFor(kind, seed, len);
  const r = mulberry32(seed + 5);
  const S = cut.body[0][1] * half;
  hanger(k, x, railY, z, S * 0.9, (t) => 5.5 - shoulder(t * S * 0.9, cut.slope, cut.neck, S), false);
  // made facing +Z, then turned to face along the rail; one in a while the other way round
  const side = r() < 0.8 ? 1 : -1;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, railY - 4.4, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (side * Math.PI) / 2 + (r() - 0.5) * 0.1, 0)), new THREE.Vector3(1, 1, 1));
  garment(k, cut, color, half, len, m, seed, clamp(wide / 5.4, 0.6, 1.25));
}

/** A garment hanging from its shoulders, neck at the origin, facing +Z, moved into place by `m`. */
export function garment(k: DressKit, cut: Cut | Cut["style"], color: string, half: number, len: number, m: THREE.Matrix4, seed: number, room = 1) {
  const c = typeof cut === "string" ? CUTS[cut] : cut;
  const cloth: Cloth = { mat: c.mat, color };
  const fold = foldsOf(seed, c.style === "dress" ? 9 : 8);
  const S = c.body[0][1] * half;
  const deep = c.folds * room;
  /** Where the cloth is: x a share of the half width, v a share of the length, `f` 1 for the front and -1 for the back. */
  const at = (u: number, v: number, f: number, out = 0): Point => {
    const w = along(c.body, v) * half;
    const px = u * w;
    const y = mix(shoulder(u * S, c.slope, c.neck, S), -len + 0.5 * Math.sin(u * 5 + seed), v);
    const swing = fold(u, v);
    const amp = deep * soft(0.02, 0.85, v) * (1 - 0.35 * Math.abs(u) ** 3);
    // rounded towards the side seams, and closed along the shoulders
    const round = Math.sqrt(Math.max(0, 1 - u ** 4));
    const th = c.thick * room * mix(0.8, 1, soft(0, 0.1, v)) * (0.4 + 0.6 * round) * (1 + 0.18 * f * swing);
    const inFold = 0.5 - 0.5 * f * swing;
    const light = 1 - 0.34 * clamp(inFold, 0, 1) * soft(0, 0.5, v) - 0.1 * (1 - round);
    return [px, y, swing * amp + f * (th * round + out), light];
  };
  const half2 = 13;
  const round = (v: number, shrink = 0, up = 0, dark = 1): Point[] => {
    const ring: Point[] = [];
    for (const f of [1, -1])
      for (let i = 0; i < half2; i++) {
        const u = f * Math.sin((-0.5 + i / half2) * Math.PI) ;
        const [px, y, pz, l] = at(u, v, f);
        const mid = at(u, v, 0)[2];
        ring.push([px * (1 - shrink * 0.05), y + up, mid + (pz - mid) * (1 - shrink), l * dark]);
      }
    return ring;
  };
  const ribbed = c.style === "jumper";
  const levels = c.style === "dress" || c.style === "coat" ? [0, 0.03, 0.09, 0.18, 0.28, 0.38, 0.48, 0.6, 0.72, 0.84, 0.94, 1] : ribbed ? [0, 0.04, 0.12, 0.24, 0.38, 0.52, 0.66, 0.8, 0.9, 0.905, 1] : [0, 0.04, 0.12, 0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 1];
  // the hem is turned in, dark inside
  skin(k, cloth, [...levels.map((v) => round(v, 0, 0, ribbed && v === 0.905 ? 0.72 : 1)), round(1, 0.35, 0.1, 0.8), round(1, 0.6, 3, 0.35)], true, m);

  /** A strip lying on the front, `out` proud of it. */
  const strip = (u: (v: number) => number, wide: number, v0: number, v1: number, n: number, light = 1, out = 0.14, paint = cloth) => {
    const rows: Point[][] = [];
    for (let j = 0; j <= n; j++) {
      const v = mix(v0, v1, j / n);
      const w = along(c.body, v) * half;
      const e = wide / 2 / w;
      rows.push([at(u(v) - e, v, 1, -0.1), at(u(v) - e * 0.8, v, 1, out), at(u(v) + e * 0.8, v, 1, out), at(u(v) + e, v, 1, -0.1)].map(([a, b, d, l]) => [a, b, d, l * light] as const));
    }
    skin(k, paint, rows, false, m);
  };
  const button = (u: number, v: number, radius: number, shade: string) => {
    const [a, b, d] = at(u, v, 1, 0.2);
    const g = new THREE.CylinderGeometry(radius, radius, 0.22, 8);
    g.rotateX(Math.PI / 2);
    g.translate(a, b, d);
    k.add("leather", shade, g.applyMatrix4(m));
  };
  /** A band round the neck, standing up and, for a collar, falling back over itself. */
  const collar = (shape: ReadonlyArray<readonly [out: number, up: number, light: number]>, dip: number, open: number, tip = 0) => {
    const n = 16;
    const rows: Point[][] = shape.map(([out, up, light]) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = mix(Math.PI / 2 + open, Math.PI * 2.5 - open, i / n);
        const front = Math.max(0, Math.sin(a));
        const near = Math.exp(-(((i < n / 2 ? i : n - i) / 1.6) ** 2));
        return [Math.cos(a) * (c.neck * 0.92 + out) , up - dip * front ** 1.6 - (out > 0.5 ? tip * near : 0), Math.sin(a) * (c.thick * 1.25 + out * 0.6) - 0.1, light] as const;
      }).reverse(),
    );
    skin(k, cloth, rows, false, m);
  };

  if (c.style === "shirt") {
    collar([[-0.5, -1.2, 0.5], [-0.25, 2.4, 0.75], [0.1, 3, 1.04], [0.55, 2.5, 1.06], [1.1, 0.1, 1], [0.9, 0, 0.8]], 1.8, 0.16, 1.9);
    strip(() => 0, 2.6, 0.03, 0.985, 9, 1.06);
    for (let i = 0; i < 6; i++) button(0, 0.07 + i * 0.145, 0.5, "#efe9dc");
    if (seed % 2) pocket(0.46, 0.27, 0.145, 0.15);
  } else if (c.style === "jumper" || c.style === "tee") {
    const h = c.style === "tee" ? 1.5 : 2.4;
    collar([[-0.7, -2.2, 0.42], [-0.35, h * 0.5, 0.8], [0.05, h * 0.62, 1], [0.4, h * 0.2, 0.98], [0.75, -h * 0.75, 0.86]], 4.2, 0);
  } else if (c.style === "dress") {
    collar([[-0.6, -2.4, 0.4], [-0.2, 0.5, 0.95], [0.3, 0.3, 1], [0.7, -1.2, 0.88]], 6.5, 0);
    // drawn in at the waist
    strip(() => 0, along(c.body, 0.38) * half * 1.9, 0.365, 0.4, 2, 0.9, 0.3);
  } else {
    // lapels, turned back from the opening, over a stand of collar at the back
    collar([[-0.6, -1.4, 0.5], [-0.3, 2.2, 0.8], [0.2, 2.9, 1.05], [1, 1.9, 1.03], [1.7, -1.4, 0.95]], 3.4, 0.5);
    const meet = c.style === "coat" ? 0.3 : 0.46;
    for (const s of [-1, 1]) {
      const rows: Point[][] = [0.015, 0.06, 0.1, 0.104, meet * 0.7, meet].map((v, i) => {
        const w = along(c.body, v) * half;
        const inner = mix(c.neck * 0.95, 0.4, soft(0, meet, v));
        const outer = inner + [1.6, 5, 6.6, 5.2, 3, 0.4][i];
        const list = [at((s * inner) / w, v, 1, 0.1), at((s * (inner + 0.4)) / w, v, 1, 0.7), at((s * outer) / w, v, 1, 0.5), at((s * outer) / w, v, 1, -0.1)].map(([a, b, d, l], q) => [a, b, d, l * (q === 3 ? 0.65 : 1.05)] as const);
        return s > 0 ? list : list.reverse();
      });
      skin(k, cloth, rows, false, m);
    }
    strip(() => 0.03, 0.7, meet, 0.99, 7, 0.62, 0.1);
    const n = c.style === "coat" ? 4 : 2;
    for (let i = 0; i < n; i++) button(0.09, meet + 0.03 + i * (c.style === "coat" ? 0.13 : 0.17), c.style === "coat" ? 1.05 : 0.8, "#2b2520");
    for (const s of [-1, 1]) flap(s * 0.55, c.style === "coat" ? 0.56 : 0.68);
  }

  function pocket(u: number, v: number, wide: number, tall: number) {
    const rows = [0, 0.12, 0.8, 1].map((t) => [-1, -0.95, 0, 0.95, 1].map((q) => { const p = at(u + q * wide, v + tall * t + (t === 1 ? 0.012 * (1 - Math.abs(q)) : 0), 1, Math.abs(q) === 1 || t === 1 ? -0.05 : 0.16); return [p[0], p[1], p[2], p[3] * (t === 0.12 ? 1.05 : t === 0 ? 0.8 : 0.97)] as const; }));
    skin(k, cloth, rows, false, m);
  }
  function flap(u: number, v: number) {
    const tall = 5 / len;
    const e = 6.4 / (along(c.body, v) * half) / 2;
    const rows = [0, 0.1, 0.9, 1].map((t) => [-1, -0.94, 0.94, 1].map((q) => { const p = at(u + q * e, v + tall * t, 1, Math.abs(q) === 1 || t === 1 ? -0.05 : 0.34); return [p[0], p[1], p[2], p[3] * (t === 1 ? 0.6 : 1.02)] as const; }));
    skin(k, cloth, rows, false, m);
  }

  if (!c.sleeve) return;
  const long = Math.min(57 * c.sleeve, c.sleeve > 0.5 ? len * (c.style === "coat" ? 0.62 : 0.88) : 99);
  const r = mulberry32(seed + 77);
  for (const s of [-1, 1]) {
    const ph = r() * 6;
    const ahead = 0.3 + r() * 0.7;
    const cuff = c.style === "shirt" || ribbed;
    const ts = c.sleeve < 0.5 ? [0, 0.08, 0.25, 0.6, 1] : cuff ? [0, 0.025, 0.08, 0.18, 0.32, 0.46, 0.6, 0.76, 0.88, 0.895, 1] : [0, 0.025, 0.08, 0.18, 0.32, 0.46, 0.6, 0.76, 0.9, 1];
    const n = 12;
    const cuffAt = (t: number) => cuff && c.sleeve > 0.5 && t > 0.89;
    const ringAt = (t: number, shrink = 1, up = 0, dark = 1): Point[] => {
      const w = c.sleeveWide * mix(1, c.sleeve < 0.5 ? 0.95 : 0.74, t) * (cuffAt(t) ? 0.82 : 1) * shrink * (t === 0 ? 0.35 : 1);
      const d = Math.min(c.sleeveWide * 0.5, 1.7 * room) * mix(1, 0.85, t) * (cuffAt(t) ? 0.9 : 1) * shrink * (t === 0 ? 0.3 : 1);
      // from inside the shoulder, over its point and straight down
      const outer = half - 0.2;
      const cx = s * mix(S - c.sleeveWide * 0.75, outer - c.sleeveWide * (1 + 0.06 * Math.sin(t * 9 + ph)), soft(0, 0.2, t));
      const cy = -c.slope - 0.35 - (long - c.slope) * t;
      const cz = ahead * soft(0.1, 0.5, t) * room + 0.35 * Math.sin(t * 7 + ph) * t;
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        // creases across the inside of the elbow, and folds down its length
        const crease = Math.sin(t * 34 + Math.cos(a) * 2 + ph) * 0.09 * Math.exp(-(((t - 0.45) / 0.3) ** 2)) + 0.1 * Math.sin(a * 3 + ph + t * 4) * soft(0.1, 0.5, t);
        const slant = t === 0 ? 0 : (1 - t) ** 8 * 1.6 * -Math.cos(a) * s;
        return [cx + Math.cos(a) * w * (1 + crease * 0.6), cy + up + slant, cz + Math.sin(a) * d * (1 + crease * 2), clamp(1 + crease * 2.4, 0.6, 1.08) * dark * (cuffAt(t) ? (ribbed ? 0.92 : 1.03) : 1)] as const;
      }).reverse();
    };
    skin(k, cloth, [...ts.map((t) => ringAt(t, 1, 0, t === 0.895 ? 0.72 : 1)), ringAt(1, 0.7, 0.1, 0.7), ringAt(1, 0.6, 3, 0.3)], true, m);
  }
}

function hungTrousers(k: DressKit, color: string, x: number, railY: number, z: number, half: number, len: number, seed: number, wide: number) {
  const slope = 4.6;
  const drop = (t: number) => 3.6 + slope * t ** 1.35;
  hanger(k, x, railY, z, half * 0.72, drop, true);
  const jeans = seed % 3 === 0;
  const bar = railY - drop(0.8) - 1.6;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, bar, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
  const l = len - (railY - 4 - bar);
  draped(k, { mat: "woven", color: jeans ? "#3c4c63" : color }, -half * 0.52, half * 0.52, l, l * (0.86 + (seed % 5) * 0.03), { bar: 0.35, thick: clamp(wide * 0.2, 0.7, 1.15), folds: 0.28, seed, m, crease: !jeans });
}

export interface Drape {
  /** Radius of the bar it lies over. */
  bar: number;
  thick: number;
  folds?: number;
  seed?: number;
  m?: THREE.Matrix4;
  /** A pressed crease down the middle. */
  crease?: boolean;
  /** A woven band across, near each end, as towels have. */
  band?: number;
}

/** Cloth hung over a bar that runs along X at the origin: `front` cm down the +Z side and `back` cm down the other. */
export function draped(k: DressKit, cloth: Cloth, x0: number, x1: number, front: number, back: number, o: Drape) {
  const { bar, thick, folds = 0.5, seed = 1, m, crease, band } = o;
  const w = x1 - x0;
  const f1 = foldsOf(seed, w / 7);
  const f2 = foldsOf(seed + 31, w / 7);
  const nx = Math.max(6, Math.min(16, Math.round(w / 3)));
  // down the back from its hem, over the bar, and down the front: first the outside, then the inside
  const downs = [1, 0.985, 0.8, 0.6, 0.4, 0.2, 0.07];
  const path: Array<{ v: number; s: 1 | -1; a?: number }> = [...downs.map((v) => ({ v, s: -1 as const })), ...[-70, -35, 0, 35, 70].map((a) => ({ v: 0, s: 1 as const, a })), ...downs.slice().reverse().map((v) => ({ v, s: 1 as const }))];
  const bands = band ? [band, band + 0.008, band + 0.05, band + 0.058] : [];
  if (band) for (const s of [-1, 1] as const) for (const b of bands) path.push({ v: 1 - b, s });
  path.sort((p, q) => (p.a !== undefined ? 0 : p.s * (0.01 + p.v)) - (q.a !== undefined ? 0 : q.s * (0.01 + q.v)) || (p.a ?? 0) - (q.a ?? 0));
  const at = (u: number, p: (typeof path)[number], out: number): Point => {
    const long = p.s > 0 ? front : back;
    const sag = 0.35 * Math.cos(u * 4 + seed) - 0.15;
    if (p.a !== undefined) {
      const a = (p.a / 180) * Math.PI;
      const r = bar + out;
      return [u * (w / 2), Math.cos(a) * r, Math.sin(a) * r, 1];
    }
    const f = (p.s > 0 ? f1 : f2)(u, p.v);
    const lift = folds * soft(0.02, 0.9, p.v) * (0.6 + 0.6 * f) + (crease ? 0.35 * Math.max(0, 1 - Math.abs(u) * 5) : 0);
    // the ends hang in a little
    const x = u * (w / 2) * (1 - 0.03 * soft(0, 1, p.v)) ;
    const inBand = band && 1 - p.v > band + 0.004 && 1 - p.v < band + 0.054;
    return [x, -long * p.v + (p.v === 1 ? sag : sag * p.v), p.s * (bar + out - (inBand ? 0.12 * Math.sign(out) : 0) + lift * (folds ? 1 : 0)), clamp(0.9 + 0.14 * f * (p.v + 0.2), 0.68, 1.06) * (inBand ? 0.86 : 1)];
  };
  const us = Array.from({ length: nx + 1 }, (_, i) => -1 + (2 * i) / nx);
  // round the edge: across the outside, and back across the inside
  const rows = path.map((p) => {
    const outer = us.map((u) => at(u, p, thick));
    const inner = us.map((u) => at(u, p, 0.02)).reverse();
    return [...outer.map(([a, b, c, l], i) => [a, b, c - (i === 0 || i === nx ? p.s * thick * 0.35 * (p.a === undefined ? 1 : 0) : 0), l] as const), ...inner.map(([a, b, c, l]) => [a, b, c, l * 0.72] as const)];
  });
  const close = (row: Point[], s: number): Point[] => {
    const mid = row.map((_, i) => row[row.length - 1 - i]);
    return row.map(([a, b, c, l], i) => [a, b - 0.25 * s * 0, (c + mid[i][2]) / 2, l * 0.85] as const);
  };
  const mv = new THREE.Matrix4().makeTranslation((x0 + x1) / 2, 0, 0);
  skin(k, cloth, [close(rows[0], 1), ...rows, close(rows[rows.length - 1], 1)], true, m ? m.clone().multiply(mv) : mv);
}

/* ---------------------------------- Folded --------------------------------- */

/** One folded thing, w x d x h with the middle of its base at (x, y, z): its layers show round the edge, rounded over at the front. */
export function folded(k: DressKit, cloth: Cloth, x: number, y: number, z: number, w: number, d: number, h: number, o: { layers?: number; seed?: number; top?: boolean; collar?: boolean } = {}) {
  const { layers = 2, seed = 1, top = true } = o;
  const r = mulberry32(seed * 131 + 7);
  const n = 28;
  const wob = Array.from({ length: layers }, () => [r() * 6, r() * 6, r()]);
  const soften = Math.min(w, d) * 0.13;
  /** The outline, a rectangle with soft corners, seen from above; `out` cm outside it. */
  const edge = (i: number, out: number): [number, number, number] => {
    const a = (i / n) * Math.PI * 2;
    const e = 0.32;
    const cx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e;
    const cz = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e;
    return [cx * (w / 2 - soften * 0.12 + out), cz * (d / 2 - soften * 0.12 + out), cz];
  };
  const rows: Point[][] = [];
  const t = h / layers;
  const plump = Math.min(0.7, t * 0.3);
  const ring = (out: (i: number, cz: number) => number, yy: (i: number) => number, light: number) => Array.from({ length: n }, (_, i) => {
    const cz = edge(i, 0)[2];
    const [px, pz] = edge(i, out(i, cz));
    return [x + px, yy(i), z + pz, light] as const;
  }).reverse();
  for (let j = 0; j < layers; j++) {
    const [p1, p2, inset] = wob[j];
    const loose = (i: number) => 0.22 * Math.sin((i / n) * 12.6 + p1) + 0.14 * Math.sin((i / n) * 31 + p2) - inset * 0.55;
    const y0 = y + j * t;
    // at the front it is one fold: the crease between its layers hardly shows
    const crease = (cz: number) => -plump * (cz > 0.9 ? 1.1 : 1.7);
    rows.push(ring((i, cz) => loose(i) + (j ? crease(cz) : -plump), () => y0 + (j ? 0.04 : 0), j ? 0.5 : 0.55));
    rows.push(ring((i) => loose(i) - plump * 0.12, () => y0 + t * 0.32, 0.93));
    rows.push(ring((i) => loose(i) - plump * 0.2, () => y0 + t * 0.7, 1));
    if (j === layers - 1) rows.push(ring((i) => loose(i) - plump * 1.5, () => y0 + t * 0.98, 1.02));
  }
  if (top) {
    const [p1, p2] = wob[0];
    for (const [s, lift] of [[0.62, 0.35], [0, 0.5]] as const) rows.push(Array.from({ length: n }, (_, i) => {
      const [px, pz] = edge(i, 0);
      return [x + px * s, y + h * 0.99 + lift * 0.4 + 0.16 * Math.sin(px * s * 0.5 + p1) + 0.14 * Math.sin(pz * s * 0.6 + p2), z + pz * s, 1] as const;
    }).reverse());
  }
  skin(k, cloth, rows, true, undefined, true);
}

/** A rolled towel or jumper lying along z, its spiral showing at the front. */
export function rolled(k: DressKit, cloth: Cloth, x: number, y: number, z0: number, z1: number, radius: number) {
  const n = 18;
  const ring = (r: number, z: number, light: number): Point[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    // the loose end lies along the side
    const lip = i === 3 ? 1.05 : 1;
    return [x + Math.cos(a) * r * lip, y + radius + Math.sin(a) * r * 0.96, z, light * (i === 2 ? 0.75 : 1)] as const;
  });
  const end = (s: 1 | -1, z: number): Point[][] => [[1, 0, 0.95], [0.93, 0.4, 1], [0.8, 0.45, 0.98], [0.74, -0.2, 0.55], [0.68, 0.4, 1], [0.52, 0.45, 0.98], [0.46, -0.2, 0.55], [0.4, 0.4, 1], [0.22, 0.4, 0.95], [0.16, -0.3, 0.5], [0.01, -0.3, 0.5]].map(([q, out, l]) => ring(radius * q, z + s * out, l));
  skin(k, cloth, [...end(-1, z0).reverse(), ring(radius, mix(z0, z1, 0.5), 1), ...end(1, z1)], true, undefined, true);
}
