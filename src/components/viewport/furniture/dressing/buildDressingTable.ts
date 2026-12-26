"use client";

import * as THREE from "three";
import type { DressingTableDesign, FurniturePlacement } from "@/lib/types";
import { CASE_CM, TABLE_TOP_CM, dressingTop, sideShelves, tableOutline } from "@/lib/furniture/dressingTable";
import { dressKit, loft, placeAt, slab, type DressKit, type DressMat } from "./shapes";

/**
 * The bodies of the dressing table designs, without their mirror (and without
 * their legs, where those can be changed): centimetres, front towards +Z. Each
 * is a few merged meshes. "fabric" here is the drawer fronts, which can have a
 * colour of their own; a skirt is in the main colour.
 */

const C = "#ffffff";
type Pt = [number, number];
interface Size {
  p: FurniturePlacement;
  w: number;
  d: number;
  /** Height of the tabletop. */
  h: number;
}

/** A flat shape seen from above (x, z), from y0 up to y1. */
function flat(k: DressKit, mat: DressMat, pts: Pt[], y0: number, y1: number, bevel = 0) {
  slab(k, mat, C, pts.map(([x, z]): Pt => [x, -z]), y1 - y0, new THREE.Matrix4().makeTranslation(0, y0, 0).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), bevel);
}

const knob = (k: DressKit, x: number, y: number, z: number, r = 1.2) => {
  k.rod("metal", C, [x, y, z - 0.4], [x, y, z + 1], 0.45, 0.45, 8);
  k.ball("metal", C, [x, y, z + 1.2], [r, r, r * 0.7], 14);
};
const bar = (k: DressKit, x: number, y: number, z: number, len: number) => {
  for (const s of [-1, 1]) k.rod("metal", C, [x + s * len * 0.4, y, z - 0.3], [x + s * len * 0.4, y, z + 1.6], 0.35, 0.35, 8);
  k.rod("metal", C, [x - len / 2, y, z + 1.6], [x + len / 2, y, z + 1.6], 0.5, 0.5, 10);
};
/** A drawer front, proud of its case by a finger's width. */
const front = (k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number) => slab(k, "fabric", C, [[x0 + 0.35, y0 + 0.35], [x1 - 0.35, y0 + 0.35], [x1 - 0.35, y1 - 0.35], [x0 + 0.35, y1 - 0.35]], 1.6, placeAt(0, 0, z - 0.6), 0.25);

/** The case under the top that holds the drawers. */
function drawerCase(k: DressKit, { w, d, h }: Size, drawers: Pt[]) {
  const y1 = h - TABLE_TOP_CM;
  k.box("main", C, -w / 2 + 2, w / 2 - 2, y1 - CASE_CM, y1, -d / 2 + 1, d / 2 - 1.6);
  for (const [x0, x1] of drawers) front(k, x0, x1, y1 - CASE_CM + 0.6, y1 - 0.4, d / 2 - 1.6);
}

/** The outline taken in by `by` along the way each point faces. */
function inset(pts: Pt[], by: number): Pt[] {
  return pts.map(([x, z], i) => {
    const [ax, az] = pts[(i + pts.length - 1) % pts.length];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    // the outline runs back left, front, back right: outside is on its left
    return [x + ((bz - az) / len) * by, z - ((bx - ax) / len) * by];
  });
}

const BODIES: Record<Exclude<DressingTableDesign, "classic">, (k: DressKit, s: Size) => void> = {
  hollywood(k, { w, d, h }) {
    const bank = Math.min(40, w * 0.3);
    const zf = d / 2 - 1.8;
    k.pad("main", C, -w / 2, w / 2, h - 3.2, h, -d / 2, d / 2, 0.8);
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-w / 2 + 1, -w / 2 + 1 + bank] : [w / 2 - 1 - bank, w / 2 - 1];
      // a metal plinth, set back
      k.box("metal", C, x0 + 1.5, x1 - 1.5, 0, 4, -d / 2 + 2, zf - 2);
      k.box("main", C, x0, x1, 4, h - 3.2, -d / 2 + 1, zf);
      const each = (h - 3.2 - 4.8) / 4;
      for (let i = 0; i < 4; i++) {
        front(k, x0 + 0.5, x1 - 0.5, 4.4 + i * each, 4.4 + (i + 1) * each, zf);
        knob(k, (x0 + x1) / 2, 4.4 + (i + 0.5) * each, zf + 1);
      }
    }
    const x = w / 2 - 1 - bank;
    k.box("main", C, -x, x, h - 14, h - 3.2, -d / 2 + 1, zf - 1);
    front(k, -x + 0.4, x - 0.4, h - 13.8, h - 3.6, zf - 1);
    knob(k, 0, h - 8.7, zf);
  },

  french(k, { w, d, h }) {
    const drop = 13;
    const y = h - 2.4 - drop;
    k.pad("main", C, -w / 2, w / 2, h - 2.4, h, -d / 2, d / 2, 1);
    k.box("main", C, -w / 2 + 4, w / 2 - 4, y + 3, h - 2.4, -d / 2 + 2, d / 2 - 4.4);
    // the front dips in the middle and at the legs, in one long wave
    const half = w / 2 - 4;
    const wave = (half0: number, deep: number): Pt[] => Array.from({ length: 49 }, (_, i): Pt => {
      const u = (i / 48) * 2 - 1;
      return [u * half0, y + deep * (0.5 - 0.5 * Math.cos(u * Math.PI * 2)) - (Math.abs(u) > 0.9 ? 2.5 * ((Math.abs(u) - 0.9) / 0.1) : 0)];
    });
    slab(k, "main", C, [...wave(half, 4.5), [half, h - 2.4], [-half, h - 2.4]], 1.8, placeAt(0, 0, d / 2 - 4.6), 0.3);
    for (const s of [-1, 1]) slab(k, "main", C, [...wave(d / 2 - 4, 3.5), [d / 2 - 4, h - 2.4], [-d / 2 + 4, h - 2.4]], 1.6, placeAt(s < 0 ? -w / 2 + 3.6 : w / 2 - 5.2, 0, 0, Math.PI / 2), 0.3);
    front(k, -w * 0.24, w * 0.24, y + 5.4, h - 3, d / 2 - 2.9);
    for (const s of [-1, 1]) {
      knob(k, s * w * 0.13, h - 7, d / 2 - 1.9, 1.3);
      // a thread of metal either side of the drawer
      const [a, b] = [w * 0.28, half - 5];
      for (const yy of [h - 4.6, h - 9.4]) k.rod("metal", C, [s * a, yy, d / 2 - 2.8], [s * b, yy, d / 2 - 2.8], 0.28, 0.28, 6);
      for (const x of [a, b]) k.rod("metal", C, [s * x, h - 9.4, d / 2 - 2.8], [s * x, h - 4.6, d / 2 - 2.8], 0.28, 0.28, 6);
    }
    // legs that swell out at the knee, run in to the ankle and turn out at the foot
    const top = h - 2.6;
    const shape: Array<[at: number, out: number, r: number]> = [[0, 1.2, 1.7], [0.02, 1.4, 2], [0.045, 0.9, 1.7], [0.1, -0.6, 1.25], [0.22, -1.4, 1.25], [0.4, -1.1, 1.6], [0.58, 0, 2.1], [0.72, 1.1, 2.8], [0.82, 1.5, 3.3], [0.9, 1.1, 3.4], [1, 0.4, 3.2]];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) loft(k, "main", C, "y", shape.map(([at, out, r]) => ({ t: at * top, c: [sx * (w / 2 - 5.2 + out), sz * (d / 2 - 5.2 + out)], r: [r, r] })), { seg: 18, square: 0.25 });
  },

  deco(k, { p, w, d, h }) {
    const out = tableOutline(p)!;
    const knee = Math.max(w / 2 - Math.min(42, w * 0.31), w * 0.15);
    flat(k, "main", out, h - 3, h, 0.5);
    flat(k, "metal", inset(out, 0.5), h - 4, h - 3);
    const body = inset(out, 2.4);
    for (const s of [-1, 1]) {
      const zf = d / 2 - 2.4;
      const side = body.filter(([x]) => s * x > knee);
      const corner: Pt[] = s < 0 ? [[-knee, zf], [-knee, -d / 2 + 0.6]] : [[knee, -d / 2 + 0.6], [knee, zf]];
      // the corner at the wall only moves in half as far as the rest, so it is lined up with them
      const pts = side.map(([x, z]): Pt => [s * Math.min(s * x, w / 2 - 2.4), Math.max(z, -d / 2 + 0.6)]);
      const tower = [...(s < 0 ? [...pts, ...corner] : [...corner, ...pts])];
      // the plinth is the same shape, a little smaller
      const mid = s * (knee + w / 2 - 2.4) / 2;
      flat(k, "metal", tower.map(([x, z]): Pt => [mid + (x - mid) * 0.94, z * 0.95]), 0, 4);
      flat(k, "main", tower, 4, h - 4);
      // flutes all round the curve, from the wall to the knee hole
      const line: Pt[] = s < 0 ? [...pts, [-knee, zf]] : [[knee, zf], ...pts];
      const lens = line.slice(1).map((q, i) => Math.hypot(q[0] - line[i][0], q[1] - line[i][1]));
      const total = lens.reduce((a, b) => a + b, 0);
      const n = Math.round(total / 2.7);
      let i = 0;
      let gone = 0;
      for (let j = 0; j < n; j++) {
        const at = ((j + 0.5) / n) * total;
        while (i < lens.length - 1 && gone + lens[i] < at) gone += lens[i++];
        const t = (at - gone) / lens[i];
        const x = line[i][0] + (line[i + 1][0] - line[i][0]) * t;
        const z = line[i][1] + (line[i + 1][1] - line[i][1]) * t;
        k.rod("fabric", C, [x, 4.4, z], [x, h - 4.4, z], 1.3, 1.3, 8);
      }
      k.rod("metal", C, [s * (knee + 3.4), h * 0.44, zf + 1.9], [s * (knee + 3.4), h * 0.72, zf + 1.9], 0.7, 0.7, 10);
    }
    k.box("main", C, -knee, knee, h - 14, h - 4, -d / 2 + 0.6, d / 2 - 4);
    front(k, -knee + 0.4, knee - 0.4, h - 13.6, h - 4.4, d / 2 - 4);
    knob(k, 0, h - 9, d / 2 - 3);
  },

  curved(k, { w, d, h }) {
    const t = 3.6;
    const arch = (x: number, y: number, r: number): Pt[] => [[-x, 0], ...Array.from({ length: 17 }, (_, i): Pt => [-x + r - r * Math.cos((i / 32) * Math.PI), y - r + r * Math.sin((i / 32) * Math.PI)]), ...Array.from({ length: 17 }, (_, i): Pt => [x - r + r * Math.sin((i / 32) * Math.PI), y - r + r * Math.cos((i / 32) * Math.PI)]), [x, 0]];
    const r = Math.min(20, h * 0.3);
    slab(k, "main", C, [...arch(w / 2, h, r), ...arch(w / 2 - t, h - t, r - t).reverse()], d, placeAt(0, 0, -d / 2), 0.4);
    // the drawer hangs under the top, between the curves
    const x = w / 2 - r - 1;
    k.box("main", C, -x, x, h - t - 10, h - t, -d / 2 + 3, d / 2 - 4);
    front(k, -x, x, h - t - 10, h - t, d / 2 - 4);
    bar(k, 0, h - t - 5, d / 2 - 3, Math.min(26, w * 0.24));
    // and a rail low down keeps the ends apart
    k.rod("metal", C, [-w / 2 + t, 14, -d / 2 + 6], [w / 2 - t, 14, -d / 2 + 6], 1, 1, 14);
  },

  scandi(k, { w, d, h }) {
    const y1 = h - TABLE_TOP_CM;
    const y0 = y1 - CASE_CM;
    k.pad("main", C, -w / 2, w / 2, y1, h, -d / 2, d / 2, 0.9);
    // an open cubby on the left, a drawer on the right
    k.box("main", C, -w / 2 + 0.4, w / 2 - 0.4, y0, y0 + 1.6, -d / 2 + 0.4, d / 2 - 0.8);
    k.box("main", C, -w / 2 + 0.4, w / 2 - 0.4, y0 + 1.6, y1, -d / 2 + 0.4, -d / 2 + 1.6);
    for (const x of [-w / 2 + 0.4, -0.8, w / 2 - 2]) k.box("main", C, x, x + 1.6, y0 + 1.6, y1, -d / 2 + 1.6, d / 2 - 0.8);
    k.box("fabric", C, 1.1, w / 2 - 2.3, y0 + 1.9, y1 - 0.3, d / 2 - 3, d / 2 - 1.2);
    // a round finger hole
    k.rod("cloth", "#2b2420", [w * 0.25, y0 + 8, d / 2 - 1.3], [w * 0.25, y0 + 8, d / 2 - 1.12], 1.7, 1.7, 24);
  },

  floating(k, { w, d, h }) {
    const y = h - 17;
    k.pad("main", C, -w / 2, w / 2, h - 2, h, -d / 2, d / 2, 0.8);
    k.box("main", C, -w / 2 + 0.6, w / 2 - 0.6, y, h - 3.2, -d / 2, d / 2 - 2);
    k.box("main", C, -w / 2 + 2.5, w / 2 - 2.5, h - 3.2, h - 2, -d / 2, d / 2 - 3.5);
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-w / 2 + 0.6, 0] : [0, w / 2 - 0.6];
      front(k, x0, x1, y, h - 3.2, d / 2 - 2);
      bar(k, (x0 + x1) / 2, (y + h - 3.2) / 2, d / 2 - 1, 14);
    }
  },

  liftUp(k, s) {
    const { p, w, d, h } = s;
    const open = p.params.withMirror !== false;
    const lid = Math.min(w * 0.44, 55) / 2;
    const y1 = h - TABLE_TOP_CM;
    const [z0, z1] = [-d / 2 + 3, d / 2 - 4];
    // the top is a frame round the lid
    k.pad("main", C, -w / 2, -lid - 0.2, y1, h, -d / 2, d / 2, 0.6);
    k.pad("main", C, lid + 0.2, w / 2, y1, h, -d / 2, d / 2, 0.6);
    k.box("main", C, -lid - 0.2, lid + 0.2, y1, h, -d / 2, z0);
    k.box("main", C, -lid - 0.2, lid + 0.2, y1, h, z1, d / 2);
    const y0 = y1 - CASE_CM;
    k.box("main", C, -w / 2 + 2, w / 2 - 2, y0, y0 + 1.4, -d / 2 + 1, d / 2 - 1.6);
    for (const x of [-w / 2 + 2, -lid - 1.6, lid + 0.2, w / 2 - 3.4]) k.box("main", C, x, x + 1.4, y0 + 1.4, y1, -d / 2 + 1, d / 2 - 1.6);
    for (const z of [-d / 2 + 1, d / 2 - 3]) k.box("main", C, -w / 2 + 3.4, w / 2 - 3.4, y0 + 1.4, y1, z, z + 1.4);
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-w / 2 + 2, -lid - 0.6] : [lid + 0.6, w / 2 - 2];
      front(k, x0, x1, y0 + 0.4, y1 - 0.4, d / 2 - 1.6);
      knob(k, (x0 + x1) / 2, y0 + CASE_CM / 2, d / 2 - 0.6);
    }
    if (!open) {
      k.box("main", C, -lid, lid, y1, h - 0.05, z0 + 0.25, z1 - 0.25);
      // a scoop to lift it by
      k.box("cloth", "#2b2420", -4, 4, h - 0.6, h - 0.02, z1 - 0.5, z1 + 0.1);
      return;
    }
    // dividers in the well
    const rim = y1 - 1;
    k.box("main", C, -lid + 0.2, lid - 0.2, y0 + 1.4, rim, z0 + (z1 - z0) * 0.42, z0 + (z1 - z0) * 0.42 + 0.8);
    for (const x of [-lid * 0.35, lid * 0.35]) k.box("main", C, x - 0.4, x + 0.4, y0 + 1.4, rim, -d / 2 + 2.4, z0 + (z1 - z0) * 0.42);
  },

  kidney(k, { p, h }) {
    const out = tableOutline(p)!;
    flat(k, "white", out, h - 1.6, h, 0.4);
    // the skirt: gathered under the top, its folds opening out to the floor
    const line = inset(out, 3.4);
    const steps = line.map((a, i) => Math.hypot(line[(i + 1) % line.length][0] - a[0], line[(i + 1) % line.length][1] - a[1]));
    const total = steps.reduce((a, b) => a + b, 0);
    const folds = Math.round(total / 6.5);
    const n = folds * 8;
    const pts: Array<{ x: number; z: number; nx: number; nz: number }> = [];
    let i = 0;
    let gone = 0;
    for (let j = 0; j < n; j++) {
      const at = (j / n) * total;
      while (i < steps.length - 1 && gone + steps[i] < at) gone += steps[i++];
      const a = line[i];
      const b = line[(i + 1) % line.length];
      const t = (at - gone) / (steps[i] || 1);
      pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, nx: -(b[1] - a[1]) / (steps[i] || 1), nz: (b[0] - a[0]) / (steps[i] || 1) });
    }
    const levels = [[0.4, 1.5, 1.2], [h * 0.45, 1.1, 0.6], [h - 5, 0.55, 0], [h - 1.6, 0.4, 0]] as const;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const [y, deep, flare] of levels)
      for (let j = 0; j <= n; j++) {
        const q = pts[j % n];
        const o = deep * Math.sin((j / 8) * Math.PI * 2) + flare;
        pos.push(q.x + q.nx * o, y, q.z + q.nz * o);
        uv.push((j / n) * total, y);
      }
    for (let l = 0; l < levels.length - 1; l++)
      for (let j = 0; j < n; j++) {
        const a = l * (n + 1) + j;
        const b = a + n + 1;
        idx.push(a, a + 1, b + 1, a, b + 1, b);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add("main", C, g);
    // a braid along the top of the gathers
    flat(k, "metal", inset(out, 2.2), h - 3.4, h - 1.7, 0.3);
  },

  shelves(k, s) {
    const { p, w, d, h } = s;
    k.pad("main", C, -w / 2, w / 2, h - TABLE_TOP_CM, h, -d / 2, d / 2, 0.6);
    drawerCase(k, s, [[-w / 2 + 2, 0], [0, w / 2 - 2]]);
    for (const x of [-1, 1]) bar(k, x * (w / 4 - 1), h - TABLE_TOP_CM - CASE_CM / 2, d / 2 - 0.6, 12);
    const side = sideShelves(p);
    if (!side) return;
    for (const [x0, x1] of side.sides) {
      for (const x of [x0, x1 - 1.4]) k.box("main", C, x, x + 1.4, side.y0, side.y1, side.z0, side.z1);
      k.box("main", C, x0 + 1.4, x1 - 1.4, side.y0, side.y1, side.z0, side.z0 + 0.8);
      for (const y of side.boards) k.box("main", C, x0 + 1.4, x1 - 1.4, y - 1.6, y, side.z0 + 0.8, side.z1 - 0.2);
    }
  },

  steel(k, { w, d, h }) {
    const t = 2.4;
    const y = h - 3;
    k.pad("main", C, -w / 2, w / 2, y, h, -d / 2, d / 2, 0.5);
    const [x, z] = [w / 2 - 1 - t, d / 2 - 1 - t];
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) k.box("accent", C, s < 0 ? -x - t : x, s < 0 ? -x : x + t, 0, y, f < 0 ? -z - t : z, f < 0 ? -z : z + t);
      for (const at of [12, y - t]) k.box("accent", C, s < 0 ? -x - t : x, s < 0 ? -x : x + t, at, at + t, -z, z);
    }
    for (const f of [-1, 1]) k.box("accent", C, -x, x, y - t, y, f < 0 ? -z - t : z, f < 0 ? -z : z + t);
    // braces across the back, and a rack of thin bars low down
    for (const s of [-1, 1]) k.beam("accent", C, [-s * x, 13 + t, -z - t / 2], [s * x, y - t, -z - t / 2], 1.4, 0.6);
    for (let i = 0; i < 5; i++) k.rod("accent", C, [-x, 12 + t / 2, -z + (z * 1.5 * (i + 0.5)) / 5], [x, 12 + t / 2, -z + (z * 1.5 * (i + 0.5)) / 5], 0.6, 0.6, 8);
    // one drawer, slung under the top on the right
    const x0 = Math.max(0, x - 46);
    k.box("main", C, x0, x - 0.4, y - t - 13, y - t, -z + 2, z + 0.4);
    front(k, x0, x - 0.4, y - t - 13, y - t, z + 0.4);
    bar(k, (x0 + x) / 2, y - t - 6.5, z + 1.4, 14);
  },
};

export type BuiltDesign = Exclude<DressingTableDesign, "classic">;

export function buildDressingTable(design: BuiltDesign, size: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">, withMirror?: boolean) {
  const p = { category: "dressingTable", ...size, params: { tableDesign: design, withMirror } } as FurniturePlacement;
  const k = dressKit(5);
  BODIES[design](k, { p, w: p.widthCm, d: p.depthCm, h: dressingTop(p) });
  return k.merged();
}
