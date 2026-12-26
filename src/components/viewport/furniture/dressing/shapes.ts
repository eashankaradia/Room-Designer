"use client";

import * as THREE from "three";
import { Kit, type V3 } from "../../garden/kit";

/**
 * Shapes shared by dressing room furniture and accessories: clothes on
 * hangers, shoes, bags. Built with the garden's Kit, so a rack of twelve pairs
 * of shoes is a few draw calls rather than hundreds.
 */

/**
 * What a part is made of. main, accent, metal, fabric and white are the
 * piece's own materials, so they follow its colours and finishes; the rest
 * are shared, and take the colour each part is given.
 */
export type DressMat = "main" | "accent" | "metal" | "fabric" | "white" | "cloth" | "leather" | "shiny" | "glass" | "mirror" | "glow" | "ember" | "display";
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

export type Garment = "shirt" | "dress" | "coat" | "trousers";

/** Outline of a garment seen from its front, hanging from y = 0: half of it, mirrored. */
function garmentOutline(kind: Garment, half: number, len: number): Array<[number, number]> {
  const side: Array<[number, number]> =
    kind === "trousers"
      ? [[half * 0.5, 0], [half * 0.52, -len]]
      : kind === "dress"
        ? [[half * 0.28, 0], [half * 0.7, -4], [half * 0.62, -len * 0.18], [half * 0.52, -len * 0.38], [half * 0.86, -len]]
        : [[half * 0.24, 0], [half * 0.8, -5], [half, -Math.min(len * 0.72, kind === "coat" ? 58 : 48)], [half * 0.82, -Math.min(len * 0.74, kind === "coat" ? 60 : 50)], [half * 0.72, -16], [half * 0.74, -len]];
  return [...side, ...side.map(([x, y]) => [-x, y] as [number, number]).reverse()];
}

/** One thing on a hanger. The rail runs along X through (x, railY, z), so the garment hangs with its shoulders front to back. */
export function hang(k: DressKit, kind: Garment, color: string, x: number, railY: number, z: number, half: number, len: number, thick = 2.6) {
  const turn = Math.PI / 2;
  k.rod("shiny", "#b9b6b0", [x, railY - 3.5, z], [x, railY + 1.2, z], 0.25, 0.25, 6);
  k.rod("cloth", "#6f5238", [x, railY - 3.4, z], [x, railY - 6.6, z - half * 0.78], 0.5, 0.5, 6);
  k.rod("cloth", "#6f5238", [x, railY - 3.4, z], [x, railY - 6.6, z + half * 0.78], 0.5, 0.5, 6);
  slab(k, "cloth", color, garmentOutline(kind, half, len), thick, move(x - thick / 2, railY - 4, z, turn));
}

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
    hang(k, kind, clothesColor(i * 5 + seed), x0 + (i + 0.5) * step, railY, z + k.between(-0.8, 0.8), half * k.between(0.92, 1), Math.min(room, usual * k.between(0.9, 1.08)));
  }
}

/** Folded jumpers, one on another, their front edges rounded. Fills w x d x h from (x, y, z), the middle of its base. */
export function foldedStack(k: DressKit, x: number, y: number, z: number, w: number, d: number, h: number, color: (i: number) => { mat: DressMat; color: string }) {
  const n = Math.max(1, Math.round(h / 4.6));
  const t = h / n;
  for (let i = 0; i < n; i++) {
    const c = color(i);
    const dx = i === 0 ? 0 : k.between(-0.5, 0.5);
    const s = i === 0 ? 0 : k.between(0.2, 1);
    // each one is folded over: two layers with the fold at the front
    for (const j of [0, 1]) k.pad(c.mat, c.color, x + dx - w / 2 + s, x + dx + w / 2 - s, y + i * t + (j * t) / 2, y + i * t + ((j + 1) * t) / 2 + 0.05, z - d / 2 + s, z + d / 2 - (j ? 0.5 : 0), t * 0.24);
  }
}

/* ----------------------------------- Shoes ---------------------------------- */

export type ShoeKind = "heels" | "trainers" | "ankleBoots" | "flats";
interface Paint {
  mat: DressMat;
  color: string;
}

/**
 * One shoe, toe towards +Z, its sole on y = 0, middle of its length at z = 0.
 * `side` is -1 for the left one: the toe leans in a little.
 */
function shoe(k: DressKit, kind: ShoeKind, len: number, body: Paint, sole: Paint, side: 1 | -1, stripe: Paint = { mat: "cloth", color: "#5d7f6d" }) {
  const L = len;
  const w = L * 0.17;
  // [along 0 heel .. 1 toe, half width]
  const plan: Array<[number, number]> = [[0, 0.5], [0.05, 0.74], [0.16, 0.82], [0.36, 0.72], [0.55, 0.88], [0.72, 1], [0.86, 0.9], [0.95, 0.62], [1, 0.3]];
  const z = (t: number) => (t - 0.5) * L;
  const lean = (t: number) => -side * w * 0.22 * Math.max(0, t - 0.5);
  if (kind === "heels") {
    const H = L * 0.38;
    // height of the foot along the shoe: flat under the toes, up to the heel
    const lift = (t: number) => (t > 0.68 ? 0 : H * (0.5 + 0.5 * Math.cos((Math.PI * Math.min(1, t / 0.68)))) );
    const slim: Array<[number, number]> = [[0, 0.42], [0.04, 0.6], [0.14, 0.68], [0.36, 0.52], [0.55, 0.7], [0.7, 0.84], [0.84, 0.66], [0.94, 0.36], [1, 0.1]];
    loft(k, sole.mat, sole.color, "z", slim.map(([t, r]) => ({ t: z(t), c: [lean(t), lift(t) + 0.45], r: [w * r, 0.45] })), { square: 0.4 });
    // the toe, closed, and the cup round the heel
    loft(k, body.mat, body.color, "z", ([[0.6, 0.74, 1.5], [0.7, 0.86, 2.3], [0.8, 0.76, 2.1], [0.9, 0.52, 1.6], [0.97, 0.26, 1], [1, 0.1, 0.5]] as const).map(([t, r, up]) => ({ t: z(t), c: [lean(t), lift(t) + 0.6 + up * 0.5], r: [w * r, up * 0.62] })));
    loft(k, body.mat, body.color, "z", ([[0, 0.42, 4.6], [0.03, 0.62, 4.9], [0.1, 0.7, 4], [0.22, 0.64, 2.4], [0.4, 0.56, 1.3], [0.62, 0.76, 1.2]] as const).map(([t, r, up]) => ({ t: z(t), c: [lean(t), lift(t) + 0.6 + up * 0.5], r: [w * r, up * 0.55] })), { square: 0.3 });
    // the inside, dark, just proud of the cup
    loft(k, "leather", "#d9c3a6", "z", ([[0.06, 0.36, 4.7], [0.12, 0.5, 3.95], [0.24, 0.48, 2.42], [0.42, 0.42, 1.4], [0.6, 0.5, 1.35]] as const).map(([t, r, up]) => ({ t: z(t), c: [lean(t), lift(t) + 0.55 + up], r: [w * r, 0.18] })));
    k.rod(body.mat, body.color, [0, 0, z(0.05)], [0, H + 0.6, z(0.08)], 0.55, w * 0.52, 12);
    return;
  }
  const boot = kind === "ankleBoots";
  const trainer = kind === "trainers";
  const soleH = trainer ? L * 0.085 : boot ? L * 0.05 : L * 0.03;
  const heelH = boot ? L * 0.1 : trainer ? 0 : L * 0.03;
  const up = (t: number) => heelH * Math.max(0, 1 - t / 0.55);
  loft(k, sole.mat, sole.color, "z", plan.map(([t, r]) => ({ t: z(t), c: [lean(t), up(t) + soleH / 2 + (trainer && t > 0.85 ? (t - 0.85) * L * 0.1 : 0)], r: [w * r * 1.04, soleH / 2] })), { square: 0.7 });
  if (heelH > 0.3) k.rod(sole.mat, sole.color, [0, 0, z(0.14)], [0, heelH + 0.3, z(0.14)], w * 0.72, w * 0.74, 14);
  // the upper: how high it stands along its length
  const top: Array<[number, number]> = trainer
    ? [[0.01, 0.3], [0.05, 0.31], [0.16, 0.26], [0.34, 0.27], [0.5, 0.25], [0.66, 0.18], [0.8, 0.13], [0.92, 0.1], [0.98, 0.05]]
    : boot
      ? [[0.01, 0.3], [0.05, 0.36], [0.16, 0.38], [0.34, 0.36], [0.5, 0.24], [0.66, 0.17], [0.8, 0.14], [0.92, 0.11], [0.98, 0.05]]
      : [[0.01, 0.17], [0.05, 0.18], [0.16, 0.14], [0.34, 0.12], [0.5, 0.13], [0.66, 0.13], [0.8, 0.12], [0.92, 0.09], [0.98, 0.04]];
  loft(k, body.mat, body.color, "z", top.map(([t, hgt], i) => ({ t: z(t), c: [lean(t), up(t) + soleH + (hgt * L) / 2 - 0.3], r: [w * plan[i][1] * 0.98, (hgt * L) / 2 + 0.3] })), { square: 0.35 });
  if (boot) {
    const y0 = heelH + soleH + L * 0.26;
    const y1 = L * 0.78;
    loft(k, body.mat, body.color, "y", [{ t: y0 - L * 0.1, c: [0, z(0.24)], r: [w * 0.82, L * 0.2] }, { t: y0, c: [0, z(0.22)], r: [w * 0.78, L * 0.19] }, { t: (y0 + y1) / 2, c: [0, z(0.2)], r: [w * 0.8, L * 0.185] }, { t: y1, c: [0, z(0.2)], r: [w * 0.88, L * 0.2] }]);
    k.drum("cloth", DARK, [0, y1 - 0.02, z(0.2)], w * 0.72, 0.1, 18);
    for (const s of [-1, 1]) k.box("cloth", DARK, s * w * 0.8 - 0.25, s * w * 0.8 + 0.25, y0, y1 - L * 0.06, z(0.16), z(0.27));
    return;
  }
  // the opening
  const oy = up(0.2) + soleH + (trainer ? 0.275 : 0.135) * L;
  loft(k, "cloth", trainer ? "#8f938f" : "#d9c3a6", "z", ([[0.07, 0.3], [0.12, 0.52], [0.24, 0.56], [0.36, 0.44], [0.42, 0.2]] as const).map(([t, r]) => ({ t: z(t), c: [0, oy - (trainer ? 0.2 : 0) + 0.02], r: [w * r, 0.35] })));
  if (trainer) {
    for (let i = 0; i < 4; i++) {
      const t = 0.47 + i * 0.065;
      k.box("cloth", "#ffffff", lean(t) - w * 0.42, lean(t) + w * 0.42, soleH + (0.262 - i * 0.024) * L, soleH + (0.262 - i * 0.024) * L + 0.35, z(t) - 0.35, z(t) + 0.35, { rot: [0.35, 0, 0] });
    }
    for (const s of [-1, 1]) k.beam(stripe.mat, stripe.color, [s * w * 0.78, soleH + L * 0.05, z(0.36)], [s * w * 0.66, soleH + L * 0.17, z(0.46)], 0.7, 2);
  }
}

/** A pair of shoes, side by side, standing on y with their toes to the front. */
export function pair(k: DressKit, kind: ShoeKind, x: number, y: number, z: number, len: number, body: Paint, sole: Paint, spread = len * 0.2, stripe?: Paint) {
  for (const side of [-1, 1] as const) {
    const one = dressKit(1);
    shoe(one, kind, len, body, sole, side, stripe);
    k.absorb(one, move(x + side * spread, y, z));
  }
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
    pair(k, kind, x0 + (i + 0.5) * step, y, z1 - len / 2 - 1, len, { mat: kind === "trainers" ? "cloth" : "leather", color: c }, { mat: "leather", color: kind === "trainers" ? "#f7f5f0" : "#3a2c23" });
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
  one.pad(trim.mat, trim.color, -w * 0.06, w * 0.06, bh * 0.44, bh * 0.6, d * 0.42, d * 0.5, 0.3);
  const r = h - bh - 0.5;
  const g = new THREE.TorusGeometry(1, 0.055, 8, 24, Math.PI);
  g.scale(w * 0.23, r, Math.max(8, r));
  g.translate(0, bh - 0.3, 0);
  g.computeVertexNormals();
  one.add(body.mat, body.color, g);
  for (const s of [-1, 1]) one.pad(trim.mat, trim.color, s * w * 0.23 - 1, s * w * 0.23 + 1, bh - 1.4, bh + 0.8, -0.9, 0.9, 0.3);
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
export type { V3 };
