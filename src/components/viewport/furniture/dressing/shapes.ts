"use client";

import * as THREE from "three";
import { Kit, type V3 } from "../../garden/kit";
import { folded, hang, type Garment } from "./garments";
import { shoe, type ShoeKind } from "./shoes";

/**
 * Shapes shared by dressing room furniture and accessories: clothes on
 * hangers, shoes, bags. Built with the garden's Kit, so a rack of twelve pairs
 * of shoes is a few draw calls rather than hundreds.
 */

/**
 * What a part is made of. main, accent, metal, fabric and white are the
 * piece's own materials, so they follow its colours and finishes; the rest
 * are shared, and take the colour each part is given: woven and knit are
 * clothes and towels, cloth anything matt.
 */
export type DressMat = "main" | "accent" | "metal" | "fabric" | "white" | "cloth" | "woven" | "knit" | "leather" | "shiny" | "glass" | "mirror" | "glow" | "ember" | "display";
export type DressKit = Kit<DressMat>;
export const dressKit = (seed: number): DressKit => new Kit<DressMat>(seed);

export const GOLD = "#c9a24a";
export const DARK = "#26221f";
const CLOTHES = ["#3d4a5c", "#d8d0c2", "#7d2f35", "#efeae0", "#39463d", "#b08c63", "#6d8096", "#d6b0a2", "#2b2a2c", "#8a9a7b", "#c7a35a", "#a9a4a0"];
const SHOES = ["#2a2422", "#8b5a35", "#efebe4", "#7a2b32", "#c4a27c", "#3b4a5a", "#b98f86", "#5b4032"];
const BAGS = ["#a8683f", "#2b2725", "#8e3038", "#c9b190", "#5f6f62"];

const at = (list: string[], i: number) => list[((i % list.length) + list.length) % list.length];
export const clothesColor = (i: number) => at(CLOTHES, i);
export const shoeColor = (i: number) => at(SHOES, i);
export const bagColor = (i: number) => at(BAGS, i);

/** One cross-section of a lofted shape: its middle, and how far it reaches either way. */
export interface Ring {
  /** Position along the axis. */
  t: number;
  /** Middle of the section: across, and up (or front to back, for an upright shape). */
  c: [number, number];
  /** Half sizes: across, and up (or front to back). */
  r: [number, number];
}

/** A smooth skin through a row of rounded sections, along "z" (a shoe) or "y" (a boot's leg, a bust). `square` makes the sections boxier. */
export function loft<M extends string>(k: Kit<M>, mat: M, color: string, axis: "z" | "y", rings: Ring[], o: { seg?: number; square?: number } = {}) {
  const seg = o.seg ?? 16;
  const e = 1 / (1 + (o.square ?? 0));
  const pos: number[] = [];
  const idx: number[] = [];
  const bend = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const push = (a: number, b: number, t: number) => (axis === "z" ? pos.push(a, b, t) : pos.push(a, t, b));
  for (const s of rings) for (let i = 0; i < seg; i++) push(s.c[0] + s.r[0] * bend(Math.cos((i / seg) * Math.PI * 2)), s.c[1] + s.r[1] * bend(Math.sin((i / seg) * Math.PI * 2)), s.t);
  // going up y, the same winding faces inwards, so it is turned over; so it is for a row running backwards
  const flip = (axis === "y") !== rings[rings.length - 1].t < rings[0].t;
  const tri = (a: number, b: number, c: number) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i;
      const b = j * seg + ((i + 1) % seg);
      tri(a, b, b + seg);
      tri(a, b + seg, a + seg);
    }
  for (const [j, end] of [[0, false], [rings.length - 1, true]] as const) {
    const mid = pos.length / 3;
    push(rings[j].c[0], rings[j].c[1], rings[j].t);
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i;
      const b = j * seg + ((i + 1) % seg);
      if (end) tri(mid, a, b);
      else tri(mid, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add(mat, color, g);
}

/** A flat outline (across, up) given thickness, standing with its face to +Z, its back at z = 0; `m` moves it into place. */
export function slab<M extends string>(k: Kit<M>, mat: M, color: string, pts: Array<[number, number]>, thick: number, m: THREE.Matrix4, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: Math.max(0.05, thick - 2 * bevel), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2 });
  if (bevel > 0) g.translate(0, 0, bevel);
  g.applyMatrix4(m);
  k.add(mat, color, g);
}

const move = (x: number, y: number, z: number, yaw = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));

/* ---------------------------------- Clothes --------------------------------- */

/** A row of clothes along a rail, with a little space here and there, none longer than reaches `floor`. */
export function hangRow(k: DressKit, kinds: Garment[], x0: number, x1: number, railY: number, floor: number, z: number, half: number, seed: number) {
  const n = Math.max(1, Math.floor((x1 - x0) / 5.4));
  const step = (x1 - x0) / n;
  const room = railY - 4 - floor - 3;
  for (let i = 0; i < n; i++) {
    if (n > 7 && (i * 5 + seed) % 9 === 0) continue;
    // the same kind of thing hangs together
    const kind = kinds[Math.min(kinds.length - 1, Math.floor((i / n) * kinds.length))];
    const usual = { shirt: 74, dress: 112, coat: 104, trousers: 82 }[kind];
    hang(k, kind, clothesColor(i * 5 + seed), x0 + (i + 0.5) * step, railY, z + k.between(-0.8, 0.8), half * k.between(0.92, 1), Math.min(room, usual * k.between(0.9, 1.08)), i * 7 + seed, step);
  }
}

/** Folded jumpers, one on another, their front edges rounded. Fills w x d x h from (x, y, z), the middle of its base. */
export function foldedStack(k: DressKit, x: number, y: number, z: number, w: number, d: number, h: number, color: (i: number) => { mat: DressMat; color: string }) {
  const n = Math.max(1, Math.round(h / 4.6));
  const t = h / n;
  for (let i = 0; i < n; i++) {
    const dx = i === 0 ? 0 : k.between(-0.5, 0.5);
    const s = i === 0 ? 0 : k.between(0.2, 1);
    folded(k, color(i), x + dx, y + i * t, z - s / 4, w - 2 * s, d - s, t + 0.1, { layers: t > 3.4 ? 3 : 2, seed: Math.floor(k.random() * 997), top: i === n - 1 || t < 3 });
  }
}

/* ----------------------------------- Shoes ---------------------------------- */

interface Paint {
  mat: DressMat;
  color: string;
}

/** A pair of shoes, side by side, standing on y with their toes to the front. */
export function pair(k: DressKit, kind: ShoeKind, x: number, y: number, z: number, len: number, body: Paint, sole: Paint, spread = len * 0.2, stripe?: Paint) {
  for (const side of [-1, 1] as const) shoe(k, kind, len, body, sole, side, move(x + side * spread, y, z), stripe);
}

/** Pairs of shoes along a shelf, as many as fit. */
export function shoeRow(k: DressKit, x0: number, x1: number, y: number, z1: number, depth: number, clear: number, seed: number) {
  const len = Math.min(27, depth - 2);
  const n = Math.max(1, Math.floor((x1 - x0) / (len * 0.86)));
  const step = (x1 - x0) / n;
  const kinds: ShoeKind[] = clear > len * 0.8 ? ["heels", "ankleBoots", "trainers", "flats"] : ["heels", "trainers", "flats"];
  for (let i = 0; i < n; i++) {
    const kind = kinds[(i + seed) % kinds.length];
    const c = kind === "trainers" ? (["#f1efea", "#3b4a5a", "#c9c2b5"][(i + seed) % 3]) : shoeColor(i * 3 + seed);
    pair(k, kind, x0 + (i + 0.5) * step, y, z1 - len / 2 - 1, len, { mat: kind === "trainers" ? "woven" : "leather", color: c }, { mat: "leather", color: kind === "trainers" ? "#f7f5f0" : "#3a2c23" });
  }
}

/* ----------------------------------- Bags ----------------------------------- */

/** A structured handbag with a flap, a clasp and a top handle, its base at (x, y, z). */
export function bag(k: DressKit, x: number, y: number, z: number, w: number, d: number, h: number, body: Paint, trim: Paint) {
  const bh = h * 0.62;
  const one = dressKit(1);
  loft(one, body.mat, body.color, "y", [{ t: 0, c: [0, 0], r: [w * 0.47, d * 0.44] }, { t: bh * 0.06, c: [0, 0], r: [w * 0.5, d * 0.47] }, { t: bh * 0.5, c: [0, 0], r: [w * 0.47, d * 0.42] }, { t: bh * 0.92, c: [0, 0], r: [w * 0.42, d * 0.26] }, { t: bh, c: [0, 0], r: [w * 0.4, d * 0.16] }], { seg: 24, square: 1.4 });
  // the flap folds over the front, following the bag's slope
  const slope = Math.atan2(d * 0.17, bh * 0.45);
  const flap = new THREE.Matrix4().compose(new THREE.Vector3(0, bh * 0.98, d * 0.24), new THREE.Quaternion().setFromEuler(new THREE.Euler(-slope, 0, 0)), new THREE.Vector3(1, 1, 1));
  slab(one, body.mat, body.color, [[-w * 0.41, 0], [w * 0.41, 0], [w * 0.43, -bh * 0.3], [w * 0.3, -bh * 0.5], [-w * 0.3, -bh * 0.5], [-w * 0.43, -bh * 0.3]], d * 0.09, flap, 0.2);
  // the painted edge of the flap, a line of stitching inside it, and feet to stand on
  const dark = `#${new THREE.Color(body.color).multiplyScalar(0.45).getHexString()}`;
  const thread = `#${new THREE.Color(body.color).lerp(new THREE.Color("#ffffff"), 0.45).getHexString()}`;
  slab(one, body.mat, dark, [[-w * 0.415, 0], [w * 0.415, 0], [w * 0.436, -bh * 0.302], [w * 0.304, -bh * 0.508], [-w * 0.304, -bh * 0.508], [-w * 0.436, -bh * 0.302]], d * 0.055, flap);
  const seam: Array<[number, number]> = [[-w * 0.4, -bh * 0.05], [-w * 0.412, -bh * 0.288], [-w * 0.29, -bh * 0.472], [w * 0.29, -bh * 0.472], [w * 0.412, -bh * 0.288], [w * 0.4, -bh * 0.05]];
  const lines = dressKit(1);
  for (let i = 0; i + 1 < seam.length; i++) {
    const [a, b] = [seam[i], seam[i + 1]];
    const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.95));
    for (let j = 0; j < n; j++) {
      const p = (t: number): V3 => [a[0] + ((b[0] - a[0]) * (j + t)) / n, a[1] + ((b[1] - a[1]) * (j + t)) / n, d * 0.09 + 0.02];
      lines.beam(body.mat, thread, p(0.15), p(0.85), 0.13, 0.08);
    }
  }
  one.absorb(lines, flap);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) one.ball(trim.mat, trim.color, [sx * w * 0.36, 0.25, sz * d * 0.28], [0.7, 0.35, 0.7], 8);
  one.pad(trim.mat, trim.color, -w * 0.06, w * 0.06, bh * 0.44, bh * 0.6, d * 0.42, d * 0.5, 0.3);
  const r = h - bh - 0.5;
  const g = new THREE.TorusGeometry(1, 0.055, 8, 24, Math.PI);
  g.scale(w * 0.23, r, Math.max(8, r));
  g.translate(0, bh - 0.3, 0);
  g.computeVertexNormals();
  one.add(body.mat, body.color, g);
  for (const s of [-1, 1]) {
    one.pad(body.mat, dark, s * w * 0.23 - 1, s * w * 0.23 + 1, bh - 2, bh + 0.5, -0.8, 0.8, 0.3);
    one.ring(trim.mat, trim.color, [s * w * 0.23, bh + 0.7, 0], 0.95, 0.2, { seg: 14, tubeSeg: 6, rot: [0, Math.PI / 2, 0] });
  }
  k.absorb(one, move(x, y, z));
}

/** A brimmed hat sitting on y. */
export function hat(k: DressKit, m: THREE.Matrix4, w: number, d: number, h: number, body: Paint, band: Paint) {
  const one = dressKit(1);
  const r = w / 2;
  // brim, dipping slightly, then the crown with a pinched top
  one.turned(body.mat, body.color, [0, 0, 0], [[r * 0.4, 0.9], [r * 0.8, 0.5], [r, 0], [r, 0.4], [r * 0.8, 1], [r * 0.47, 1.4]], 40);
  loft(one, body.mat, body.color, "y", [{ t: 0.8, c: [0, 0], r: [r * 0.49, r * 0.49] }, { t: h * 0.5, c: [0, 0], r: [r * 0.46, r * 0.46] }, { t: h * 0.86, c: [0, 0], r: [r * 0.41, r * 0.4] }, { t: h * 0.97, c: [0, 0], r: [r * 0.33, r * 0.28] }, { t: h, c: [0, 0], r: [r * 0.22, r * 0.12] }], { seg: 32 });
  loft(one, band.mat, band.color, "y", [{ t: 1.2, c: [0, 0], r: [r * 0.5, r * 0.5] }, { t: 1.2 + h * 0.2, c: [0, 0], r: [r * 0.49, r * 0.49] }], { seg: 32 });
  k.absorb(one, m.clone().multiply(new THREE.Matrix4().makeScale(1, 1, d / w)));
}

export const placeAt = move;
export { hang, type Garment };
export type { ShoeKind };
export type { V3 };
