"use client";

import * as THREE from "three";
import type { LittleBoxKind } from "@/lib/furniture/littleBoxes";
import { dressKit, slab, type DressKit, type DressMat } from "../dressing/shapes";
import { C } from "../household/parts";
import { block, carcassKit, keepsakes, stitches, tray, wallet, watch } from "./parts";

/**
 * The models of the little boxes (see lib/furniture/littleBoxes.ts), each
 * filling w x d x h with its lid shut, front to +Z, standing on y = 0. Main
 * colour is the box, accent its clasp, knob or pattern. Boxes with a hinge are
 * hollow and lined, with something in them to see when they stand open.
 */
interface Size {
  w: number;
  d: number;
  h: number;
  open: boolean;
}
type Recipe = (k: DressKit, s: Size) => void;

/** How far a lid leans back when it is open. */
const LEAN = 1.8;

/** Hangs a lid on the back edge of a box, `y` up. The lid is drawn in its own space: the hinge at 0, the front at +Z. */
function hinge(k: DressKit, y: number, back: number, open: boolean, draw: (lid: DressKit) => void) {
  const lid = carcassKit(3);
  draw(lid);
  k.absorb(lid, new THREE.Matrix4().compose(new THREE.Vector3(0, y, back), new THREE.Quaternion().setFromEuler(new THREE.Euler(open ? -LEAN : 0, 0, 0)), new THREE.Vector3(1, 1, 1)));
}

/** A flat shape lying on top of something, its outline given across and front to back. */
const flat = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z);

const RECIPES: Record<LittleBoxKind, Recipe> = {
  trinketBox(k, { w, d, h, open }) {
    const y = h * 0.62;
    const foot = h * 0.1;
    const W = w - 0.8;
    const D = d - 0.9;
    // a moulded foot, the box, and a lid with a lip
    block(k, "main", C, w, d - 0.1, 0, foot, { r: 0.5 });
    block(k, "main", C, W, D, foot, y, { r: 0.4, wall: 0.8, floor: 0.6 });
    block(k, "cloth", "#3f4f43", W - 1.6, D - 1.6, foot + 0.6, foot + 0.8, { r: 0.1 });
    keepsakes(k, W - 2.4, D - 2.4, foot + 0.8);
    k.pad("metal", C, -1, 1, y - 1.5, y - 0.1, D / 2 - 0.1, D / 2 + 0.25, 0.15);
    hinge(k, y, -D / 2, open, (lid) => {
      const t = h - y;
      block(lid, "main", C, W, D, 0.06, t * 0.72, { r: 0.4, z: D / 2, wall: 0.8, roof: 0.5 });
      block(lid, "main", C, W - 1.4, D - 1.4, t * 0.7, t, { r: 0.6, z: D / 2, bevel: 0.25 });
      lid.pad("metal", C, -0.55, 0.55, -0.7, 0.9, D - 0.1, D + 0.42, 0.2);
    });
  },

  leatherBox(k, { w, d, h, open }) {
    const y = h * 0.66;
    const D = d - 0.6;
    block(k, "main", C, w, D, 0, y, { r: 1, wall: 0.7, floor: 0.6, bevel: 0.25 });
    block(k, "cloth", "#cdb79a", w - 1.4, D - 1.4, 0.6, 0.8, { r: 0.5 });
    keepsakes(k, w - 2.6, D - 2.6, 0.8);
    stitches(k, [[-w / 2 + 1.1, 0.8, D / 2], [w / 2 - 1.1, 0.8, D / 2]]);
    stitches(k, [[-w / 2 + 1.1, y - 0.7, D / 2], [w / 2 - 1.1, y - 0.7, D / 2]]);
    hinge(k, y, -D / 2, open, (lid) => {
      const t = h - y;
      block(lid, "main", C, w, D, 0.06, t, { r: 1, z: D / 2, wall: 0.7, roof: 0.6, bevel: 0.3 });
      const [x, a, b] = [w / 2 - 1.1, 1.1, D - 1.1];
      stitches(lid, [[-x, t, a], [x, t, a], [x, t, b], [-x, t, b], [-x, t, a]]);
      // a strap over the front with a stud
      lid.pad("main", C, -1.3, 1.3, -y * 0.42, 0.8, D - 0.02, D + 0.32, 0.12);
      lid.ball("metal", C, [0, -y * 0.24, D + 0.32], [0.5, 0.5, 0.26], 14);
    });
  },

  inlayBox(k, { w, d, h, open }) {
    const y = h * 0.64;
    const D = d - 0.3;
    /** Pieces of bone let into a face: a border, a row of diamonds and a dot in each. */
    const inlay = (kit: DressKit, wide: number, tall: number, m: THREE.Matrix4, rows: number) => {
      const edge = 0.45;
      const one = dressKit(1);
      const strip = (x0: number, x1: number, y0: number, y1: number) => one.box("accent", C, x0, x1, y0, y1, 0, 0.05);
      const [X, Y] = [wide / 2 - edge, tall / 2 - edge];
      for (const s of [-1, 1]) {
        strip(-X, X, s * Y - 0.1, s * Y + 0.1);
        strip(s * X - 0.1, s * X + 0.1, -Y, Y);
      }
      const high = (2 * Y - 0.5) / rows;
      const n = Math.max(2, Math.round((2 * X - 0.5) / Math.max(1.3, high * 0.8)));
      const step = (2 * X - 0.5) / n;
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < n; i++) {
          const x = -X + 0.25 + (i + 0.5) * step;
          const v = -Y + 0.25 + (r + 0.5) * high;
          const [a, b] = [step * 0.44, high * 0.44];
          // a diamond in four petals, so the box shows between them
          for (const [p, q] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
            const side: Array<[number, number]> = [[p * a, q * b], [p * a * 0.42 - q * a * 0.3, q * b * 0.42 + p * b * 0.3], [p * a * 0.12, q * b * 0.12], [p * a * 0.42 + q * a * 0.3, q * b * 0.42 - p * b * 0.3]];
            slab(one, "accent", C, side, 0.05, new THREE.Matrix4().makeTranslation(x, v, 0));
          }
        }
      kit.absorb(one, m);
    };
    const face = (s: number, up: number) => new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition((s * w) / 2, up, 0);
    block(k, "main", C, w, D, 0, y, { r: 0.12, wall: 0.8, floor: 0.6, bevel: 0.08 });
    block(k, "cloth", "#e6dccb", w - 1.6, D - 1.6, 0.6, 0.8, { r: 0.1 });
    keepsakes(k, w - 2.6, D - 2.6, 0.8);
    inlay(k, w, y, new THREE.Matrix4().makeTranslation(0, y / 2, D / 2), 2);
    for (const s of [-1, 1]) inlay(k, D, y, face(s, y / 2), 2);
    hinge(k, y, -D / 2, open, (lid) => {
      const t = h - y;
      block(lid, "main", C, w, D, 0.06, t - 0.05, { r: 0.12, z: D / 2, wall: 0.8, roof: 0.6, bevel: 0.08 });
      inlay(lid, w, D, flat(0, t - 0.05, D / 2), Math.max(3, Math.round(D / 3.4)));
      inlay(lid, w, t, new THREE.Matrix4().makeTranslation(0, t / 2, D), 1);
      lid.ball("metal", C, [0, 0.5, D + 0.05], [0.5, 0.5, 0.25], 14);
    });
  },

  glassBox(k, { w, d, h, open }) {
    const y = h * 0.66;
    const D = d - 0.5;
    const r = 0.22;
    const [X, Z] = [w / 2 - r, D / 2 - r];
    /** A brass frame round a pane or a box of panes. */
    const loop = (kit: DressKit, at: number, z0: number, z1: number) => {
      for (const s of [-1, 1]) kit.rod("metal", C, [s * X, at, z0], [s * X, at, z1], r, r, 8);
      for (const z of [z0, z1]) kit.rod("metal", C, [-X, at, z], [X, at, z], r, r, 8);
      for (const s of [-1, 1]) for (const z of [z0, z1]) kit.ball("metal", C, [s * X, at, z], r * 1.15, 8);
    };
    const pane = (kit: DressKit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => kit.box("glass", "#e4eeee", x0, x1, y0, y1, z0, z1);
    loop(k, r, -Z, Z);
    loop(k, y - r, -Z, Z);
    k.box("mirror", C, -X, X, r, r + 0.2, -Z, Z);
    for (const s of [-1, 1]) {
      for (const z of [-Z, Z]) k.rod("metal", C, [s * X, r, z], [s * X, y - r, z], r, r, 8);
      pane(k, s * X - 0.08, s * X + 0.08, r, y - r, -Z, Z);
      pane(k, -X, X, r, y - r, s * Z - 0.08, s * Z + 0.08);
    }
    keepsakes(k, w - 2.4, D - 2.4, r + 0.2);
    hinge(k, y, -D / 2 + r, open, (lid) => {
      // the lid rises to a smaller pane on top
      const t = h - y;
      const [x1, za, zb] = [X * 0.66, Z * 0.42, 2 * Z - Z * 0.42];
      loop(lid, r, 0, 2 * Z);
      const top: Array<[number, number, number]> = [[-x1, t - r, za], [x1, t - r, za], [x1, t - r, zb], [-x1, t - r, zb]];
      const low: Array<[number, number, number]> = [[-X, r, 0], [X, r, 0], [X, r, 2 * Z], [-X, r, 2 * Z]];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        lid.rod("metal", C, top[i], top[j], r, r, 8);
        lid.rod("metal", C, low[i], top[i], r, r, 8);
        lid.ball("metal", C, top[i], r * 1.15, 8);
        lid.panel("glass", "#e4eeee", [low[i], low[j], top[j], top[i]]);
      }
      lid.panel("glass", "#e4eeee", top);
      lid.ball("metal", C, [0, r, 2 * Z + r + 0.25], [0.5, 0.4, 0.3], 12);
    });
  },

  ringBox(k, { w, d, h, open }) {
    const y = h * 0.52;
    const half = d / 2;
    block(k, "fabric", C, w, d, 0, y, { r: 1.1, bevel: 0.5 });
    // a cushion with a slot, and the ring standing in it
    block(k, "cloth", "#f2ece1", w - 1.2, d - 1.2, y - 0.1, y + 0.12, { r: 0.8 });
    if (open) {
      k.box("cloth", "#cfc5b4", -w * 0.3, w * 0.3, y + 0.1, y + 0.16, -0.12, 0.12);
      k.ring("metal", C, [0, y + 0.55, 0], 0.88, 0.11, { seg: 26, tubeSeg: 8 });
      k.ball("shiny", "#dcecf3", [0, y + 1.62, 0], [0.34, 0.3, 0.34], 8);
    }
    hinge(k, y + 0.12, -half + 0.4, open, (lid) => {
      const t = h - y - 0.12;
      block(lid, "fabric", C, w, d, 0.02, t, { r: 1.1, z: half - 0.4, bevel: 0.5 });
      block(lid, "cloth", "#f2ece1", w - 1.2, d - 1.2, -0.04, 0.1, { r: 0.8, z: half - 0.4 });
    });
    k.box("metal", C, -w * 0.18, w * 0.18, y - 0.1, y + 0.2, -half + 0.02, -half + 0.4);
  },

  marbleBox(k, { w, d, h }) {
    const y = h * 0.66;
    const t = h * 0.14;
    block(k, "main", C, w - 0.6, d - 0.6, 0, y, { r: 0.3, wall: 1, floor: 0.8, bevel: 0.12 });
    block(k, "main", C, w, d, y + 0.06, y + t, { r: 0.35, bevel: 0.15 });
    k.rod("metal", C, [0, y + t, 0], [0, h - 1, 0], 0.36, 0.3, 14);
    k.ball("metal", C, [0, h - h * 0.09, 0], h * 0.09, 20);
    k.drum("metal", C, [0, y + t, 0], 0.8, 0.12, 20);
  },

  roundBox(k, { w, h }) {
    const r = w / 2;
    const y = h * 0.64;
    // reeded china: a drum of fine upright ribs, with a smooth lid
    const n = 36;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.88, 0], [r * 0.93, 0.3], [r * 0.93, y], [r * 0.8, y], [r * 0.8, 0.8], [0, 0.8]], 48);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92];
      k.rod("main", C, [x, 0.4, z], [x, y - 0.35, z], r * 0.075, r * 0.075, 8);
      k.ball("main", C, [x, y - 0.35, z], r * 0.075, 6);
    }
    k.turned("main", C, [0, y + 0.06, 0], [[0, 0], [r * 0.97, 0], [r, 0.15], [r, 0.6], [r * 0.95, 0.85], [r * 0.6, h * 0.1], [r * 0.2, h * 0.14], [0, h * 0.145]], 48);
    k.rod("metal", C, [0, y + h * 0.13, 0], [0, h * 0.86, 0], r * 0.09, r * 0.07, 14);
    k.ball("metal", C, [0, h * 0.91, 0], [r * 0.2, h * 0.09, r * 0.2], 18);
  },

  nestBoxes(k, { w, d, h }) {
    const look = [["main", C], ["accent", C], ["leather", "#efe6d8"]] as const satisfies ReadonlyArray<readonly [DressMat, string]>;
    let y = 0;
    [{ s: 1, t: 0.41 }, { s: 0.8, t: 0.33 }, { s: 0.6, t: 0.26 }].forEach((b, i) => {
      const one = dressKit(i + 1);
      const [bw, bd, bh] = [w * b.s, d * b.s, h * b.t];
      const [mat, color] = look[i];
      const [lidMat, lidColor] = look[(i + 1) % 3];
      block(one, mat, color, bw - 0.5, bd - 0.5, 0, bh * 0.76, { r: 0.25 });
      block(one, lidMat, lidColor, bw, bd, bh * 0.68, bh, { r: 0.3, bevel: 0.1 });
      const turn = [0, 0.06, -0.09][i];
      k.absorb(one, new THREE.Matrix4().makeRotationY(turn).setPosition(0, y, 0));
      y += bh;
    });
    // a cotton ribbon tied round the smallest
    const [x, z, y0] = [w * 0.3 + 0.12, d * 0.3 + 0.12, h * 0.74];
    k.box("cloth", "#8c5a4a", -0.45, 0.45, y0, h + 0.05, -z, z, { rot: [0, -0.09, 0] });
    k.box("cloth", "#8c5a4a", -x, x, y0, h + 0.05, -0.45, 0.45, { rot: [0, -0.09, 0] });
    for (const s of [-1, 1]) k.ring("cloth", "#8c5a4a", [s * 0.95, h + 0.35, 0], 0.75, 0.2, { seg: 16, tubeSeg: 6, rot: [0.9, 0, s * 0.25] });
  },

  bookBox(k, { w, d, h }) {
    // two old books, spines to the front, that are really one box
    const book = (y0: number, t: number, bw: number, bd: number, mat: "main" | "leather", color: string, turn: number) => {
      const one = dressKit(2);
      const cover = Math.min(0.35, t * 0.12);
      block(one, "cloth", "#eee4cf", bw - 0.8, bd - 1.2, cover, t - cover, { r: 0.05, z: -0.2 });
      for (const y of [0, t - cover]) block(one, mat, color, bw, bd - 0.6, y, y + cover, { r: 0.12, z: -0.3 });
      // the rounded spine with its raised bands and gold lines
      const spine: Array<[number, number]> = Array.from({ length: 13 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 12) * Math.PI;
        return [Math.cos(a) * 0.75, t / 2 + Math.sin(a) * (t / 2)];
      });
      const across = (z: number) => new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(bw / 2, 0, z);
      slab(one, mat, color, [[-0.5, 0], ...spine, [-0.5, t]], bw, across(bd / 2 - 0.75));
      for (const f of [-0.36, -0.2, 0.2, 0.36]) {
        const band = new THREE.TorusGeometry(1, 0.09, 6, 14, Math.PI);
        band.rotateZ(-Math.PI / 2);
        band.scale(0.75, t / 2, 1);
        band.rotateY(-Math.PI / 2);
        band.translate(f * bw, t / 2, bd / 2 - 0.75);
        band.computeVertexNormals();
        one.add("metal", C, band);
      }
      one.box("metal", C, -bw * 0.12, bw * 0.12, t * 0.44, t * 0.5, bd / 2 - 0.1, bd / 2 + 0.02);
      one.box("metal", C, -bw * 0.08, bw * 0.08, t * 0.58, t * 0.62, bd / 2 - 0.1, bd / 2 + 0.02);
      k.absorb(one, new THREE.Matrix4().makeRotationY(turn).setPosition(0, y0, 0));
    };
    book(0, h * 0.54, w, d, "main", C, 0);
    book(h * 0.54, h * 0.46, w * 0.93, d * 0.93, "leather", "#33453f", 0);
  },

  wovenBox(k, { w, d, h }) {
    const y = h * 0.68;
    /** Rounds of cane, one on another. */
    const weave = (bw: number, bd: number, y0: number, y1: number) => {
      const n = Math.max(2, Math.round((y1 - y0) / 0.95));
      const t = (y1 - y0) / n;
      for (let i = 0; i < n; i++) {
        const [X, Z, r] = [bw / 2 - t / 2, bd / 2 - t / 2, 1.6];
        const path = new THREE.CatmullRomCurve3([[X - r, Z], [X - 0.45, Z - 0.45], [X, Z - r], [X, 0], [X, r - Z], [X - 0.45, 0.45 - Z], [X - r, -Z], [0, -Z], [r - X, -Z], [0.45 - X, 0.45 - Z], [-X, r - Z], [-X, 0], [-X, Z - r], [0.45 - X, Z - 0.45], [r - X, Z], [0, Z]].map(([x, z]) => new THREE.Vector3(x, y0 + (i + 0.5) * t, z)), true, "catmullrom", 0.4);
        k.add("main", C, new THREE.TubeGeometry(path, 64, t * 0.56, 6, true));
      }
    };
    block(k, "main", C, w - 2, d - 2, 0.1, y, { r: 1.6 });
    weave(w - 0.8, d - 0.8, 0, y);
    block(k, "main", C, w - 0.9, d - 0.9, y + 0.1, h - 0.2, { r: 1.8 });
    weave(w, d, y, h - 0.25);
    for (let i = 1; i < 12; i++) k.rod("main", C, [-w / 2 + (i * w) / 12, h - 0.3, -d / 2 + 0.7], [-w / 2 + (i * w) / 12, h - 0.3, d / 2 - 0.7], 0.3, 0.3, 6);
    // a leather loop to lift the lid, fastened with a stud
    k.pad("accent", C, -1, 1, y - h * 0.2, h - 0.6, d / 2 - 0.15, d / 2 + 0.2, 0.15);
    k.ball("metal", "#c9a24a", [0, y - h * 0.12, d / 2 + 0.2], [0.42, 0.42, 0.2], 12);
  },

  linenBox(k, { w, d, h }) {
    const y = h * 0.8;
    const z = d / 2 - 0.35;
    block(k, "fabric", C, w - 0.8, d - 0.8, 0, y, { r: 0.4 });
    block(k, "fabric", C, w, d - 0.1, h * 0.74, h, { r: 0.5, bevel: 0.2 });
    // a card in a metal holder, and a ribbon pull
    const [cx, cy] = [Math.min(3.6, w * 0.16), h * 0.4];
    k.box("white", C, -cx, cx, cy - 1.5, cy + 1.5, z - 0.1, z + 0.02);
    k.box("cloth", "#4a4540", -cx * 0.6, cx * 0.6, cy + 0.2, cy + 0.36, z, z + 0.04);
    k.box("cloth", "#4a4540", -cx * 0.4, cx * 0.4, cy - 0.5, cy - 0.36, z, z + 0.04);
    for (const s of [-1, 1]) {
      k.box("metal", C, -cx - 0.3, cx + 0.3, cy + s * 1.6 - 0.16, cy + s * 1.6 + 0.16, z - 0.1, z + 0.18);
      k.box("metal", C, s * (cx + 0.14) - 0.16, s * (cx + 0.14) + 0.16, cy - 1.7, cy + 1.7, z - 0.1, z + 0.18);
    }
  },

  tissueBox(k, { w, d, h }) {
    const y = h * 0.76;
    block(k, "main", C, w, d, 0, y, { r: 0.5, bevel: 0.15 });
    const oval = (a: number, b: number): Array<[number, number]> => Array.from({ length: 28 }, (_, i) => [Math.cos((i / 28) * Math.PI * 2) * a, Math.sin((i / 28) * Math.PI * 2) * b]);
    slab(k, "accent", C, oval(w * 0.3, d * 0.15), 0.12, flat(0, y, 0));
    slab(k, "cloth", "#3a332c", oval(w * 0.27, d * 0.115), 0.14, flat(0, y, 0));
    // the next tissue: a sheet pulled up into soft folds
    const n = 40;
    const rows = 7;
    const pos: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const fold = 1 + 0.26 * t * Math.sin(a * 5 + 0.6) + 0.12 * t * Math.sin(a * 9);
        const spread = 0.5 + 0.75 * Math.pow(t, 1.4);
        const drop = 1 - 0.26 * t * (0.5 + 0.5 * Math.sin(a * 3 + 1));
        pos.push(Math.cos(a) * w * 0.25 * spread * fold, y + (h - y) * t * drop, Math.sin(a) * d * 0.13 * spread * (1 + t) * fold);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        const b = a + n + 1;
        // seen from both sides, as thin paper is
        index.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b);
      }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    sheet.setIndex(index);
    const paper = sheet.toNonIndexed();
    sheet.dispose();
    paper.computeVertexNormals();
    k.add("white", C, paper);
  },

  valetTray(k, { w, d, h }) {
    const floor = 0.6;
    tray(k, w, d, 0, Math.min(2.6, h * 0.62), { lining: "#8a6546", floor });
    const y = floor + 0.12;
    wallet(k, -w * 0.24, y, -d * 0.12, w * 0.4, 0.12);
    watch(k, w * 0.24, y, -d * 0.12, h - y);
    // keys on a ring, and some change
    const [x, z] = [-w * 0.18, d * 0.28];
    k.ring("shiny", "#c3c6c8", [x, y + 0.25, z], 1.25, 0.1, { seg: 24, tubeSeg: 6, rot: [Math.PI / 2, 0, 0] });
    [-0.5, 0.05, 0.6].forEach((turn, i) => {
      const key = dressKit(1);
      const color = i === 1 ? "#c9a24a" : "#c3c6c8";
      key.ring("shiny", color, [1.1, 0.15, 0], 0.62, 0.2, { seg: 18, tubeSeg: 6, rot: [Math.PI / 2, 0, 0] });
      key.box("shiny", color, 1.7, 4.4, 0.05, 0.25, -0.2, 0.2);
      for (const q of [2.9, 3.4, 3.9]) key.box("shiny", color, q, q + 0.28, 0.05, 0.25, 0.15, 0.48);
      k.absorb(key, new THREE.Matrix4().makeRotationY(turn).setPosition(x + 0.6, y + i * 0.14, z));
    });
    [[0.2, 0.3, 1.15], [0.3, 0.24, 1], [0.27, 0.36, 0.9]].forEach(([cx, cz, r], i) => k.drum("shiny", i === 1 ? "#b87b4b" : "#d6d3c4", [cx * w, y + i * 0.02, cz * d], r, 0.18, 22));
// a pen along the side
    const pen = [w * 0.41, y + 0.42] as const;
    k.rod("leather", "#23262b", [...pen, -d * 0.28], [...pen, d * 0.24], 0.42, 0.42, 14);
    k.rod("metal", C, [...pen, -d * 0.02], [...pen, d * 0.01], 0.45, 0.45, 14);
    k.rod("metal", C, [...pen, d * 0.24], [...pen, d * 0.31], 0.4, 0.1, 14);
    k.box("metal", C, pen[0] - 0.12, pen[0] + 0.12, pen[1] + 0.4, pen[1] + 0.55, -d * 0.27, -d * 0.1);
  },
};

export function buildLittleBox(kind: LittleBoxKind, s: Size) {
  const k = carcassKit(kind.length * 11);
  RECIPES[kind](k, s);
  return k.merged();
}
