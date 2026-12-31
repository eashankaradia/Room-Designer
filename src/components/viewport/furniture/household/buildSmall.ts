"use client";

import * as THREE from "three";
import { SYSTEMS_SMALL } from "./systems";
import type { DecorKind } from "@/lib/types";
import { dressKit, foldedStack, loft, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { moulded, smooth } from "../shaping";
import { GARAGE_SMALL } from "./garageSmall";
import { KITCHEN_SMALL } from "./smallKitchen";
import { BLACK, C, STEEL, openBox, pick, tube, wineGlass } from "./parts";

/**
 * Small things for the kitchen, the bathroom, the desk, pets, games,
 * Christmas and the garage: home items (see lib/furniture/decor.ts), each filling w x d x h,
 * front to +Z, standing on y = 0.
 */
export interface Dim {
  w: number;
  d: number;
  h: number;
}
export type SmallRecipe = (k: DressKit, s: Dim) => void;

const LEAF = "#5f7a52";

/** A mug with its handle to one side. */
function mug(k: DressKit, at: V3, r: number, h: number, mat: "main" | "leather" = "main", color = C, side = 1) {
  k.turned(mat, color, at, [[0, 0], [r * 0.9, 0], [r, h * 0.1], [r, h], [r * 0.88, h], [r * 0.86, h * 0.12], [0, h * 0.12]], 22);
  k.drum("leather", "#5a3a25", [at[0], at[1] + h * 0.8, at[2]], r * 0.88, 0.1, 20);
  k.ring(mat, color, [at[0] + side * r * 1.05, at[1] + h * 0.52, at[2]], h * 0.27, 0.45, { seg: 18, tubeSeg: 6 });
}

/** A chess piece: its outline turned, with a head by rank. */
function chessman(k: DressKit, at: V3, mat: "main" | "accent", tall: number, rank: string) {
  const r = 1.35;
  k.turned(mat, C, at, [[0, 0], [r, 0], [r, 0.5], [r * 0.75, 0.9], [r * 0.42, tall * 0.35], [r * 0.38, tall * 0.62], [r * 0.7, tall * 0.68], [r * 0.4, tall * 0.74], [r * 0.6, tall * 0.9], [0, tall * 0.92]], 14);
  const y = at[1] + tall;
  if (rank === "p" || rank === "b") k.ball(mat, C, [at[0], y - tall * 0.14, at[2]], [r * 0.58, tall * 0.14, r * 0.58], 10);
  if (rank === "r") k.drum(mat, C, [at[0], y - tall * 0.24, at[2]], r * 0.72, tall * 0.22, 12);
  if (rank === "n") k.pad(mat, C, at[0] - 0.5, at[0] + 0.5, y - tall * 0.34, y, at[2] - 0.9, at[2] + 1.1, 0.4, { rot: [0.3, 0, 0] });
  if (rank === "q") k.ball(mat, C, [at[0], y - 0.4, at[2]], 0.45, 8);
  if (rank === "k") {
    k.box(mat, C, at[0] - 0.2, at[0] + 0.2, y - 1.2, y, at[2] - 0.2, at[2] + 0.2);
    k.box(mat, C, at[0] - 0.6, at[0] + 0.6, y - 0.8, y - 0.4, at[2] - 0.2, at[2] + 0.2);
  }
}

const RECIPES = {
  ...KITCHEN_SMALL,

  standMixer(k, { w, d, h }) {
    // side on: the bowl at the front of the machine is to the left, as it stands on a worktop
    const x0 = -w / 2;
    k.pad("main", C, x0, w / 2, 0, h * 0.09, -d * 0.4, d * 0.4, 1.4);
    loft(k, "main", C, "y", [{ t: h * 0.06, c: [w * 0.3, 0], r: [w * 0.18, d * 0.34] }, { t: h * 0.2, c: [w * 0.31, 0], r: [w * 0.13, d * 0.24] }, { t: h * 0.5, c: [w * 0.31, 0], r: [w * 0.12, d * 0.21] }, { t: h * 0.7, c: [w * 0.29, 0], r: [w * 0.15, d * 0.23] }], { seg: 24, square: 0.5 });
    const head = dressKit(1);
    loft(head, "main", C, "z", [{ t: -w * 0.47, c: [0, 0], r: [d * 0.1, h * 0.06] }, { t: -w * 0.42, c: [0, 0], r: [d * 0.23, h * 0.125] }, { t: 0, c: [0, 0], r: [d * 0.29, h * 0.155] }, { t: w * 0.36, c: [0, -h * 0.005], r: [d * 0.27, h * 0.145] }, { t: w * 0.44, c: [0, -h * 0.01], r: [d * 0.17, h * 0.1] }], { seg: 26 });
    head.rod("metal", C, [0, 0, w * 0.44], [0, 0, w * 0.47], h * 0.05, h * 0.045, 20);
    k.absorb(head, placeAt(0, h * 0.84, 0, -Math.PI / 2));
    k.box("metal", C, -w * 0.4, w * 0.4, h * 0.83, h * 0.85, -d * 0.3, d * 0.3);
    const bx = -w * 0.2;
    k.rod("metal", C, [bx, h * 0.52, 0], [bx, h * 0.72, 0], h * 0.03, h * 0.045, 16);
    k.turned("shiny", STEEL, [bx, h * 0.09, 0], [[0, 0], [w * 0.13, 0], [w * 0.14, 1], [w * 0.24, h * 0.16], [w * 0.27, h * 0.44], [w * 0.285, h * 0.45], [w * 0.255, h * 0.45], [w * 0.22, h * 0.16], [0, h * 0.04]], 34);
    k.ball("metal", C, [w * 0.12, h * 0.82, d * 0.31], [1.4, 1.4, 1], 12);
  },

  airFryer(k, { w, d, h }) {
    loft(k, "main", C, "y", [{ t: 0, c: [0, -d * 0.06], r: [w * 0.44, d * 0.4] }, { t: h * 0.06, c: [0, -d * 0.06], r: [w * 0.49, d * 0.43] }, { t: h * 0.6, c: [0, -d * 0.06], r: [w * 0.5, d * 0.44] }, { t: h * 0.9, c: [0, -d * 0.07], r: [w * 0.45, d * 0.39] }, { t: h * 0.98, c: [0, -d * 0.08], r: [w * 0.34, d * 0.29] }, { t: h, c: [0, -d * 0.08], r: [w * 0.2, d * 0.17] }], { seg: 36, square: 0.9 });
    // the basket front with its handle, and the touch panel
    k.pad("main", C, -w * 0.38, w * 0.38, h * 0.08, h * 0.55, d * 0.28, d * 0.395, 1.6);
    k.pad("metal", C, -w * 0.09, w * 0.09, h * 0.36, h * 0.47, d * 0.37, d * 0.5, 1.2);
    k.pad("metal", C, -w * 0.06, w * 0.06, h * 0.14, h * 0.44, d * 0.44, d * 0.5, 1.2);
    k.box("shiny", "#1f2a30", -w * 0.24, w * 0.24, h * 0.66, h * 0.82, d * 0.33, d * 0.372, { rot: [-0.06, 0, 0] });
    for (let i = 0; i < 4; i++) k.box("glow", C, -w * 0.19 + i * w * 0.11, -w * 0.14 + i * w * 0.11, h * 0.72, h * 0.75, d * 0.37, d * 0.376);
  },

  blender(k, { w, d, h }) {
    const r = Math.min(w, d) / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.96, 0], [r, h * 0.04], [r * 0.78, h * 0.28], [r * 0.66, h * 0.33], [0, h * 0.33]], 32);
    k.rod("metal", C, [0, h * 0.13, r * 0.84], [0, h * 0.13, r * 0.99], r * 0.24, r * 0.22, 18);
    k.drum("cloth", BLACK, [0, h * 0.33, 0], r * 0.62, h * 0.05, 28);
    k.turned("glass", "#dfe9eb", [0, h * 0.38, 0], [[0, 0], [r * 0.56, 0], [r * 0.82, h * 0.52], [r * 0.78, h * 0.52], [r * 0.5, 0.6]], 30);
    k.turned("leather", "#d9717a", [0, h * 0.385, 0], [[0, 0], [r * 0.54, 0], [r * 0.68, h * 0.3], [0, h * 0.3]], 28);
    k.drum("cloth", BLACK, [0, h * 0.9, 0], r * 0.84, h * 0.06, 30);
    k.drum("cloth", BLACK, [0, h * 0.95, 0], r * 0.3, h * 0.05, 18);
    tube(k, "glass", "#dfe9eb", [[r * 0.76, h * 0.84, 0], [r * 1.0, h * 0.8, 0], [r * 0.98, h * 0.58, 0], [r * 0.64, h * 0.5, 0]], 0.8);
  },

  knifeBlock(k, { w, d, h }) {
    // a leaning block, with the handles standing out of its sloped top
    const pts: Array<[number, number]> = [[-d / 2, 0], [d * 0.34, 0], [d * 0.1, h * 0.62], [-d * 0.44, h * 0.76]];
    slab(k, "main", C, pts.map(([z, y]) => [-z, y] as [number, number]), w * 0.94, placeAt(-w * 0.47, 0, 0, Math.PI / 2), 0.5);
    const dir = new THREE.Vector3(0, h * 0.64, -d * 0.2).normalize();
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < (r === 0 ? 3 : 2); c++) {
        const n = r === 0 ? 3 : 2;
        const f = 0.2 + r * 0.3;
        const from = new THREE.Vector3((c - (n - 1) / 2) * w * 0.28, h * (0.62 + f * 0.14), d * 0.1 - f * d * 0.54);
        const len = h * (0.17 + r * 0.035);
        const to = from.clone().addScaledVector(dir, len);
        k.beam("leather", "#2b2826", from.toArray() as V3, to.toArray() as V3, 1.5, 2.4);
        k.beam("shiny", STEEL, from.toArray() as V3, from.clone().addScaledVector(dir, 1.2).toArray() as V3, 1.6, 2.5);
        for (const q of [0.4, 0.75]) k.ball("shiny", STEEL, from.clone().addScaledVector(dir, len * q).add(new THREE.Vector3(0.75, 0, 0)).toArray() as V3, 0.3, 6);
      }
  },

  utensils(k, { w, h }) {
    const r = w * 0.38;
    const pot = h * 0.46;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.9, 0], [r, 1], [r, pot], [r * 0.9, pot], [r * 0.88, 1.2], [0, 1.2]], 30);
    k.ring("main", C, [0, pot - 1, 0], r, 0.4, { rot: [Math.PI / 2, 0, 0], seg: 30, tubeSeg: 6 });
    const stick = (a: number, lean: number, len: number, end: (o: DressKit, y: number) => void, mat: "accent" | "shiny" | "leather" = "accent", color = C) => {
      const o = dressKit(1);
      o.rod(mat, color, [0, 0, 0], [0, len, 0], 0.55, 0.5, 8);
      end(o, len);
      const e = new THREE.Euler(Math.sin(a) * lean, -a * 0.6, -Math.cos(a) * lean);
      k.absorb(o, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r * 0.3, 2, Math.sin(a) * r * 0.3), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1)));
    };
    const L = h * 0.78;
    stick(0.3, 0.16, L, (o, y) => o.ball("accent", C, [0, y + 2, 0], [2.4, 3.6, 0.8], 14));
    stick(2.6, 0.17, L * 0.98, (o, y) => o.pad("accent", C, -2.4, 2.4, y - 1, y + 6.4, -0.4, 0.4, 0.35));
    stick(1.5, 0.12, L * 0.9, (o, y) => {
      for (let i = 0; i < 5; i++) o.ring("shiny", STEEL, [0, y + 3, 0], 2.4, 0.13, { rot: [0, (i / 5) * Math.PI, 0], seg: 20, tubeSeg: 5 });
    }, "shiny", STEEL);
    stick(4.2, 0.18, L * 0.92, (o, y) => {
      o.pad("leather", "#2b2826", -3, 3, y, y + 7, -0.3, 0.3, 0.3);
    }, "leather", "#2b2826");
    stick(5.4, 0.13, L, (o, y) => o.ball("accent", C, [0, y + 1, 0], [2, 3, 0.7], 14));
  },

  choppingBoards(k, { w, d, h }) {
    // three boards leaning back against the wall behind them, one round
    const lean = Math.atan2(d * 0.62, h);
    const board = (z: number, build: (o: DressKit) => void) => {
      const o = dressKit(3);
      build(o);
      k.absorb(o, new THREE.Matrix4().makeTranslation(0, 0, z).multiply(new THREE.Matrix4().makeRotationX(-lean)));
    };
    board(d * 0.12, (o) => o.pad("main", C, -w * 0.5, w * 0.3, 0, h, -1, 1, 0.9));
    board(d * 0.3, (o) => {
      const [r, cx] = [h * 0.36, w * 0.13];
      o.rod("accent", C, [cx, r, -0.9], [cx, r, 0.9], r, r, 36);
      o.pad("accent", C, cx - 2.2, cx + 2.2, r * 1.8, h * 0.94, -0.8, 0.8, 0.7);
      o.rod("cloth", BLACK, [cx, h * 0.88, 0.75], [cx, h * 0.88, 0.95], 0.8, 0.8, 12);
    });
    board(d * 0.44, (o) => o.pad("leather", "#d9d3c4", -w * 0.42, w * 0.0, 0, h * 0.5, -0.7, 0.7, 0.6));
  },

  breadBin(k, { w, d, h }) {
    const r = d * 0.46;
    // rounded front: a roll top
    const pts: Array<[number, number]> = [[-d / 2, 0], [d * 0.42, 0]];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      pts.push([d * 0.42 - r + Math.cos(a) * r, h - 1.6 - r * 0.8 + Math.sin(a) * r * 0.8]);
    }
    pts.push([-d / 2, h - 1.6]);
    slab(k, "main", C, pts.map(([z, y]) => [-z, y] as [number, number]), w, placeAt(-w / 2, 0, 0, Math.PI / 2), 0.7);
    k.pad("accent", C, -w / 2, w / 2, h - 2, h, -d / 2, d * 0.1, 0.6);
    k.pad("accent", C, -w * 0.13, w * 0.13, h * 0.42, h * 0.49, d * 0.38, d * 0.5, 0.6);
    // an ear of wheat on the front
    k.rod("accent", C, [-w * 0.33, h * 0.2, d * 0.425], [-w * 0.33, h * 0.52, d * 0.415], 0.2, 0.2, 6);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.ball("accent", C, [-w * 0.33 + s * 0.9, h * (0.34 + i * 0.055), d * 0.42], [0.5, 1, 0.35], 8, { rot: [0, 0, -s * 0.5] });
  },

  kitchenRoll(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.98, 0], [r, 0.8], [r * 0.94, 1.6], [0, 1.6]], 34);
    k.rod("metal", C, [0, 1, 0], [0, h - 1.4, 0], 0.7);
    k.ball("main", C, [0, h - 1.4, 0], 1.4, 14);
    k.turned("white", C, [0, 1.8, 0], [[2.1, 0], [r * 0.8, 0], [r * 0.8, h * 0.76], [2.1, h * 0.76]], 34);
    k.box("white", C, r * 0.2, r * 0.8, 1.8, 1.8 + h * 0.76, r * 0.62, r * 0.68, { rot: [0, 0.5, 0] });
  },

  dishRack(k, { w, d, h }) {
    const y0 = 3;
    const top = h * 0.42;
    k.pad("accent", C, -w / 2, w / 2, 0, 1.6, -d / 2, d / 2, 0.7);
    for (const y of [y0, top]) {
      for (const q of [-1, 1]) k.rod("main", C, [-w / 2 + 2, y, q * (d / 2 - 2)], [w / 2 - 2, y, q * (d / 2 - 2)], 0.45, 0.45, 8);
      for (const s of [-1, 1]) k.rod("main", C, [s * (w / 2 - 2), y, -d / 2 + 2], [s * (w / 2 - 2), y, d / 2 - 2], 0.45, 0.45, 8);
    }
    const n = 13;
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 2 + (i * (w - 4)) / n;
      tube(k, "main", C, [[x, top, -d / 2 + 2], [x, y0, -d / 2 + 3], [x, y0, d / 2 - 3], [x, top, d / 2 - 2]], 0.24, { seg: 14 });
    }
    // plates on edge, a bowl, mugs and cutlery
    const r = Math.min((h - y0) / 2, d * 0.42);
    for (let i = 0; i < 6; i++) {
      const x = -w / 2 + 5.5 + (i * (w - 4) * 2) / (n * 2.0);
      const rr = i < 4 ? r : r * 0.76;
      const plate = dressKit(1);
      plate.turned("leather", i < 4 ? "#f4f1ea" : "#9fb3b8", [0, 0, 0], [[0, 0], [rr * 0.62, 0], [rr, 1.5], [rr, 1.9], [rr * 0.6, 0.6], [0, 0.6]], 34);
      k.absorb(plate, new THREE.Matrix4().makeTranslation(x, y0 + rr, 0).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 + 0.1)));
    }
    const bowl = dressKit(1);
    bowl.turned("leather", "#c58a5a", [0, 0, 0], [[0, 0], [3, 0], [7, 5], [6.4, 5.2], [2.6, 0.8], [0, 0.8]], 26);
    k.absorb(bowl, new THREE.Matrix4().makeTranslation(w * 0.23, y0 + 7.6, -d * 0.12).multiply(new THREE.Matrix4().makeRotationX(2.2)));
    k.turned("leather", "#5d8aa8", [w * 0.18, y0 + 0.4, d * 0.24], [[3.8, 0], [4.2, 0.4], [4, 8.4], [0, 8.8]], 22);
    openBox(k, "cloth", "#3a3c3f", w / 2 - 9, w / 2 - 2.6, y0, y0 + 10, -d * 0.3, d * 0.1, 0.4);
    for (let i = 0; i < 6; i++) {
      const [x, z] = [w / 2 - 7.6 + (i % 2) * 3.2, -d * 0.24 + Math.floor(i / 2) * 4.4];
      k.rod("shiny", STEEL, [x, y0 + 1, z], [x + (i % 2 ? 0.6 : -0.6), y0 + 15, z], 0.4, 0.35, 6);
      k.ball("shiny", STEEL, [x + (i % 2 ? 0.7 : -0.7), y0 + 16.6, z], [1.1, 1.9, 0.4], 10);
    }
  },

  casserole(k, { w, d, h }) {
    const r = d / 2;
    const body = h * 0.66;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.86, 0], [r * 0.97, h * 0.08], [r * 0.99, body], [0, body]], 44);
    k.turned("main", C, [0, body - 0.1, 0], [[r, 0], [r, 0.9], [r * 0.9, h * 0.09], [r * 0.5, h * 0.18], [0, h * 0.21]], 44);
    k.ring("cloth", "#e9e2d2", [0, body, 0], r * 0.985, 0.18, { rot: [Math.PI / 2, 0, 0], seg: 44, tubeSeg: 5 });
    k.rod("metal", C, [0, h * 0.85, 0], [0, h * 0.91, 0], 1, 1.2, 14);
    k.turned("metal", C, [0, h * 0.9, 0], [[0, 0], [1.6, 0], [2.5, h * 0.05], [2.2, h * 0.1], [0, h * 0.1]], 22);
    for (const s of [-1, 1]) tube(k, "main", C, [[s * r * 0.9, body * 0.82, -r * 0.42], [s * (w / 2 - 0.9), body * 0.84, -r * 0.3], [s * (w / 2 - 0.9), body * 0.84, r * 0.3], [s * r * 0.9, body * 0.82, r * 0.42]], 1);
  },

  teaTray(k, { w, d, h }) {
    k.pad("accent", C, -w / 2, w / 2, 0, 1.2, -d / 2, d / 2, 0.5);
    for (const q of [-1, 1]) k.box("accent", C, -w / 2 + 0.2, w / 2 - 0.2, 0.6, 3.4, q * (d / 2 - 1.1), (q * d) / 2);
    for (const s of [-1, 1]) k.box("accent", C, s * (w / 2 - 1.1), (s * w) / 2, 0.6, 3.4, -d / 2, d / 2);
    const y = 1.2;
    const [x, z] = [-w * 0.17, -d * 0.06];
    const r = Math.min(8, d * 0.29);
    const th = h - y - 2;
    k.turned("main", C, [x, y, z], [[0, 0], [r * 0.62, 0], [r * 0.96, th * 0.28], [r, th * 0.5], [r * 0.78, th * 0.84], [r * 0.46, th * 0.94], [0, th * 0.94]], 34);
    k.turned("main", C, [x, y + th * 0.93, z], [[r * 0.5, 0], [r * 0.4, th * 0.08], [0, th * 0.13]], 26);
    k.ball("main", C, [x, h - 1, z], 1.1, 12);
    tube(k, "main", C, [[x - r * 0.86, y + th * 0.34, z], [x - r * 1.32, y + th * 0.5, z], [x - r * 1.62, y + th * 0.86, z]], 1.1);
    k.ring("main", C, [x + r * 1.05, y + th * 0.52, z], th * 0.27, 0.65, { seg: 22, arc: Math.PI * 2 });
    mug(k, [w * 0.24, y, -d * 0.2], 4, h * 0.5);
    mug(k, [w * 0.3, y, d * 0.22], 4, h * 0.5);
    k.turned("main", C, [w * 0.04, y, d * 0.28], [[0, 0], [2.6, 0], [3, 3], [2.4, 5], [2.8, 6.4], [2.4, 6.4], [0, 1]], 20);
    // two biscuits
    for (let i = 0; i < 3; i++) k.drum("cloth", "#c9975a", [-w * 0.33 + i * 2.2, y + i * 0.5, d * 0.32], 2.8, 0.7, 18);
  },

  wineGlasses(k, { w, d, h }) {
    const b = dressKit(1);
    b.turned("main", C, [0, 0, 0], [[0, 0], [3.7, 0], [3.7, h * 0.58], [3.2, h * 0.68], [1.4, h * 0.78], [1.3, h * 0.98], [0, h * 0.98]], 24);
    b.drum("cloth", "#efe6d6", [0, h * 0.16, 0], 3.78, h * 0.28, 24);
    b.drum("cloth", "#8d7a55", [0, h * 0.3, 0], 3.82, h * 0.02, 24);
    b.drum("accent", C, [0, h * 0.84, 0], 1.55, h * 0.16, 16);
    k.absorb(b, placeAt(-w / 2 + 3.9, 0, -d * 0.2));
    wineGlass(k, [w * 0.1, 0, d * 0.2], h * 0.66, "#6d1f2c");
    wineGlass(k, [w / 2 - 4.2, 0, -d * 0.14], h * 0.66, "#6d1f2c");
  },

  placeSetting(k, { w, d, h }) {
    // a mat, two plates and a napkin, a knife and fork, and a glass
    k.pad("accent", C, -w / 2, w / 2, 0, 0.4, -d / 2, d / 2, 0.18);
    const plate = (y: number, r: number) => k.turned("main", C, [-w * 0.03, y, d * 0.04], [[0, 0], [r * 0.64, 0], [r, 1.5], [r, 1.8], [r * 0.62, 0.6], [0, 0.6]], 44);
    plate(0.4, Math.min(13.4, d * 0.42));
    plate(1.4, Math.min(10, d * 0.31));
    k.pad("cloth", "#c9d0c4", -w * 0.03 - 3, -w * 0.03 + 3, 2.2, 3.6, d * 0.04 - 7, d * 0.04 + 7, 0.6);
    k.ring("shiny", "#c9a24a", [-w * 0.03, 2.9, d * 0.04], 2.6, 0.5, { seg: 20 });
    const fx = -w / 2 + 3.4;
    k.rod("shiny", STEEL, [fx, 0.8, d * 0.34], [fx, 0.8, -d * 0.1], 0.45, 0.35, 8);
    k.box("shiny", STEEL, fx - 1.1, fx + 1.1, 0.6, 0.9, -d * 0.18, -d * 0.1);
    for (let i = 0; i < 4; i++) k.box("shiny", STEEL, fx - 1.1 + i * 0.62, fx - 0.8 + i * 0.62, 0.6, 0.9, -d * 0.3, -d * 0.18);
    const nx = w * 0.32;
    k.rod("shiny", STEEL, [nx, 0.8, d * 0.34], [nx, 0.8, d * 0.06], 0.5, 0.45, 8);
    k.pad("shiny", STEEL, nx - 0.9, nx + 0.9, 0.6, 0.9, -d * 0.3, d * 0.06, 0.14);
    wineGlass(k, [w / 2 - 4, 0.4, -d * 0.3], h - 0.4);
  },

  cakeStand(k, { w, h }) {
    const r = w / 2;
    const y = h * 0.3;
    k.turned("white", C, [0, 0, 0], [[0, 0], [r * 0.48, 0], [r * 0.44, h * 0.03], [r * 0.12, h * 0.1], [r * 0.12, y - 3], [r * 0.4, y - 1.2], [r * 0.98, y - 0.8], [r, y + 0.4], [r * 0.94, y], [0, y]], 44);
    const cr = r * 0.62;
    const ch = h * 0.3;
    k.turned("main", C, [0, y, 0], [[0, 0], [cr, 0], [cr * 1.02, ch * 0.9], [cr * 0.94, ch], [0, ch]], 40);
    k.ring("accent", C, [0, y + ch * 0.48, 0], cr * 1.005, 0.7, { rot: [Math.PI / 2, 0, 0], seg: 44, tubeSeg: 6 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.ball("white", C, [Math.cos(a) * cr * 0.78, y + ch + 0.6, Math.sin(a) * cr * 0.78], 1.3, 10);
      k.ball("accent", C, [Math.cos(a) * cr * 0.78, y + ch + 1.9, Math.sin(a) * cr * 0.78], 0.9, 10);
    }
    const [dr, dh] = [r * 0.86, h - y - 2.4];
    k.turned("glass", "#e6eef0", [0, y, 0], [[dr, 0], [dr, dh * 0.55], [dr * 0.86, dh * 0.82], [dr * 0.5, dh * 0.97], [0, dh]], 40);
    k.ball("glass", "#c9d6d9", [0, h - 1.3, 0], 1.4, 12);
  },

  towels(k, { w, d, h }) {
    const n = Math.max(2, Math.round(h / 6));
    const colours = ["main", "accent"] as const;
    foldedStack(k, 0, 0, 0, w, d, h * (n > 3 ? 0.8 : 1), (i) => ({ mat: colours[i % 2], color: C }));
    if (n > 3) {
      // a rolled face cloth on top
      for (const [x, m] of [[-w * 0.17, "accent"], [w * 0.17, "main"]] as const) {
        k.rod(m, C, [x, h * 0.9, -d * 0.36], [x, h * 0.9, d * 0.36], h * 0.1, h * 0.1, 20);
        k.ring("cloth", "#cfc8ba", [x, h * 0.9, d * 0.36], h * 0.05, 0.16, { seg: 18, tubeSeg: 4 });
      }
    }
  },

  soapSet(k, { w, d, h }) {
    // a tray with a raised lip
    const tray = (i: number, y: number) => ({ y, rx: w / 2 - i, rz: d / 2 - i, cx: 2.2 - i, back: 2.2 - i, front: 2.2 - i });
    k.add("main", C, moulded([tray(0.5, 0), tray(0.5, 0), tray(0.1, 0.4), tray(0, 1.1), tray(0.12, 1.3), tray(0.4, 1.3), tray(0.55, 1.1), tray(0.8, 0.75), tray(0.8, 0.75)], { bottom: true, top: true, seg: 40 }));
    const y = 0.75;
    // a pump bottle: heavy foot, soft shoulders, a collar, and a spout that turns down
    const x = -w * 0.3;
    const top = y + h * 0.6;
    k.turned("main", C, [x, y, 0], [[0, 0], [3.1, 0], ...smooth([[3.35, 0.15], [3.5, 0.6], [3.5, h * 0.42], [3.35, h * 0.49], [2.7, h * 0.555], [1.6, h * 0.59]], 22), [1.3, h * 0.6], [0, h * 0.6]], 40);
    k.turned("metal", C, [x, top, 0], [[0, 0], [1.55, 0], [1.55, 0.2], [1.45, 0.3], [1.45, 1.3], [1.35, 1.45], [0.6, 1.5], [0.6, 2], [0, 2]], 28);
    for (let i = 0; i < 20; i++) k.box("metal", C, x + Math.cos((i / 20) * Math.PI * 2) * 1.47 - 0.07, x + Math.cos((i / 20) * Math.PI * 2) * 1.47 + 0.07, top + 0.35, top + 1.25, Math.sin((i / 20) * Math.PI * 2) * 1.47 - 0.07, Math.sin((i / 20) * Math.PI * 2) * 1.47 + 0.07);
    k.rod("metal", C, [x, top + 1.8, 0], [x, h * 0.86, 0], 0.32, 0.32, 14);
    k.turned("metal", C, [x, h * 0.84, 0], [[0, 0], [0.95, 0], [1.15, 0.2], [1.2, h * 0.06], [1.05, h * 0.075], [0, h * 0.08]], 26);
    tube(k, "metal", C, [[x, h * 0.885, 0.4], [x, h * 0.89, 2.4], [x, h * 0.88, 3.7], [x, h * 0.845, 4.3]], 0.42, { seg: 24 });
    // two toothbrushes leaning in a beaker
    const cup: V3 = [w * 0.06, y, -d * 0.04];
    k.turned("main", C, cup, [[0, 0], [2.7, 0], ...smooth([[2.95, 0.2], [3.05, 1], [3.25, h * 0.4], [3.2, h * 0.415], [3.02, h * 0.4]], 14), [2.75, 0.9], [0, 0.8]], 36);
    for (const [s, col] of [[-1, "#5d8aa8"], [1, "#d98f7a"]] as const) {
      const one = dressKit(1);
      const len = h * 0.86;
      // a handle that swells at the grip and narrows to the neck, then the head and its rows of bristles
      loft(one, "leather", col, "y", [[0, 0.3, 0.25], [0.6, 0.5, 0.42], [len * 0.35, 0.62, 0.5], [len * 0.52, 0.5, 0.42], [len * 0.7, 0.28, 0.26], [len * 0.82, 0.3, 0.24], [len * 0.88, 0.55, 0.24], [len * 0.97, 0.52, 0.22], [len, 0.3, 0.15]].map(([t, a, b]) => ({ t, c: [0, 0] as [number, number], r: [a, b] as [number, number] })), { seg: 14 });
      loft(one, "cloth", "#f7f5ef", "y", [[len * 0.3, 0.3], [len * 0.36, 0.45], [len * 0.48, 0.4], [len * 0.52, 0.2]].map(([t, a]) => ({ t, c: [0, 0.32] as [number, number], r: [a, 0.24] as [number, number] })), { seg: 12 });
      for (let i = 0; i < 6; i++) for (const q of [-1, 0, 1]) one.rod("cloth", i === 0 || i === 5 ? col : "#fbfaf5", [q * 0.28, len * 0.875 + i * len * 0.019, 0.15], [q * 0.29, len * 0.875 + i * len * 0.019, 1.15], 0.15, 0.17, 6);
      const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06 * s, s * 0.5, -s * 0.2));
      k.absorb(one, new THREE.Matrix4().makeTranslation(cup[0] - s * 1.1, y + 1, cup[2]).multiply(lean));
    }
    // a bar of soap on a ridged dish, its name pressed in
    const at: V3 = [w * 0.34, y, d * 0.04];
    k.turned("white", C, at, [[0, 0], [2.3, 0], ...smooth([[2.6, 0.1], [3.5, 0.7], [3.95, 1.35], [3.8, 1.42], [3.3, 0.95], [2.3, 0.45]], 18), [0, 0.4]], 36);
    for (const i of [-1, 0, 1]) k.pad("white", C, at[0] - 2.2, at[0] + 2.2, y + 0.4, y + 0.85, at[2] + i * 0.9 - 0.14, at[2] + i * 0.9 + 0.14, 0.12);
    const bar = (i: number, yy: number) => ({ y: y + yy, x: at[0], z: at[2], rx: 2.7 - i, rz: 1.75 - i, cx: 1.5 - i * 0.6, back: 1.5 - i * 0.6, front: 1.5 - i * 0.6 });
    k.add("leather", "#cfd9b8", moulded([bar(0.7, 0.8), bar(0.25, 0.92), bar(0.02, 1.3), bar(0, 1.7), bar(0.08, 2.15), bar(0.35, 2.5), bar(0.7, 2.62), bar(0.8, 2.52), bar(1, 2.48)], { bottom: true, top: true, seg: 40 }));
  },

  bathroomScales(k, { w, d, h }) {
    const plate = (i: number, y: number) => ({ y, rx: w / 2 - i, rz: d / 2 - i, cx: 3 - i, back: 3 - i, front: 3 - i });
    // a slab of toughened glass on a slimmer body
    k.add("main", C, moulded([plate(0.25, h * 0.6), plate(0.25, h * 0.6), plate(0, h * 0.7), plate(0, h * 0.9), plate(0.25, h), plate(0.25, h)], { bottom: true, top: true, seg: 48 }));
    k.add("cloth", "#3a3b3d", moulded([plate(2.2, h * 0.24), plate(2, h * 0.3), plate(1.8, h * 0.6)], { bottom: true, seg: 40 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turned("cloth", BLACK, [sx * w * 0.37, 0, sz * d * 0.37], [[0, 0], [1.7, 0], [2, h * 0.08], [2, h * 0.24], [0, h * 0.24]], 24);
    // the four pads that feel for bare feet, each with its raised lines
    for (const sx of [-1, 1])
      for (const [z0, z1] of [[-d * 0.13, d * 0.06], [d * 0.16, d * 0.35]]) {
        const [cx, cz, rx, rz] = [sx * w * 0.23, (z0 + z1) / 2, w * 0.105, (z1 - z0) / 2];
        const p = (i: number, y: number) => ({ y, x: cx, z: cz, rx: rx - i, rz: rz - i, cx: rx - i, back: rx - i, front: rx - i });
        k.add("metal", C, moulded([p(0, h - 0.02), p(0, h + 0.04), p(0.12, h + 0.08), p(0.12, h + 0.08)], { top: true, seg: 40 }));
        for (const q of [-1, 0, 1]) k.box("metal", C, cx - rx * 0.6, cx + rx * 0.6, h + 0.07, h + 0.12, cz + q * rz * 0.4 - 0.1, cz + q * rz * 0.4 + 0.1);
      }
    // the window with its reading, in seven strokes a figure
    k.pad("accent", C, -w * 0.17, w * 0.17, h - 0.05, h + 0.05, -d * 0.4, -d * 0.24, 0.04);
    const ink = "#cfe3e6";
    const [fw, fh] = [w * 0.042, d * 0.085];
    const strokes: Record<string, string> = { "0": "abcdef", "6": "acdefg", "8": "abcdefg", "4": "bcfg" };
    [..."6840"].slice(0, 3).forEach((ch, i) => {
      const x0 = -w * 0.105 + i * (fw + w * 0.022) + (i === 2 ? w * 0.012 : 0);
      const [zt, zm, zb] = [-d * 0.32 - fh / 2, -d * 0.32, -d * 0.32 + fh / 2];
      const line = (ax: number, az: number, bx: number, bz: number) => k.box("cloth", ink, Math.min(ax, bx) - 0.09, Math.max(ax, bx) + 0.09, h + 0.05, h + 0.07, Math.min(az, bz) - 0.09, Math.max(az, bz) + 0.09);
      const on = strokes[ch];
      if (on.includes("a")) line(x0, zt, x0 + fw, zt);
      if (on.includes("b")) line(x0 + fw, zt, x0 + fw, zm);
      if (on.includes("c")) line(x0 + fw, zm, x0 + fw, zb);
      if (on.includes("d")) line(x0, zb, x0 + fw, zb);
      if (on.includes("e")) line(x0, zm, x0, zb);
      if (on.includes("f")) line(x0, zt, x0, zm);
      if (on.includes("g")) line(x0, zm, x0 + fw, zm);
    });
    k.box("cloth", ink, w * 0.03, w * 0.03 + 0.2, h + 0.05, h + 0.07, -d * 0.32 + fh / 2 - 0.1, -d * 0.32 + fh / 2 + 0.1);
  },

  toiletBrush(k, { w, h }) {
    const r = w / 2;
    k.turned("cloth", BLACK, [0, 0, 0], [[0, 0], [r * 0.88, 0], [r * 0.88, 0.4], [0, 0.4]], 40);
    // a glazed pot with a rolled rim, and a lid that sits down inside it
    k.turned("main", C, [0, 0, 0], [[0, 0.3], [r * 0.93, 0.3], ...smooth([[r * 0.98, 0.5], [r, 1.2], [r * 0.985, h * 0.2], [r * 0.95, h * 0.33], [r * 0.955, h * 0.36], [r * 0.92, h * 0.372], [r * 0.86, h * 0.362]], 26), [r * 0.84, h * 0.34], [0, h * 0.34]], 48);
    k.turned("metal", C, [0, 0, 0], [[r * 0.83, h * 0.345], ...smooth([[r * 0.83, h * 0.366], [r * 0.78, h * 0.376], [r * 0.4, h * 0.386], [r * 0.2, h * 0.396]], 16), [r * 0.16, h * 0.43], [0, h * 0.43]], 44);
    // a slim stem, and a grip that swells in the hand
    k.rod("metal", C, [0, h * 0.42, 0], [0, h * 0.74, 0], 0.42, 0.42, 18);
    k.turned("metal", C, [0, 0, 0], [[0, h * 0.71], [0.5, h * 0.71], ...smooth([[0.62, h * 0.72], [0.72, h * 0.76], [0.98, h * 0.88], [1.02, h * 0.95], [0.85, h * 0.985], [0.4, h * 0.998]], 22), [0, h]], 28);
    for (const y of [0.738, 0.75]) k.ring("cloth", BLACK, [0, h * y, 0], 0.68, 0.06, { rot: [Math.PI / 2, 0, 0], seg: 24, tubeSeg: 5 });
  },

  printer(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, h * 0.32, h * 0.93, -d / 2, d * 0.32, 1.6);
    k.pad("main", C, -w * 0.48, w * 0.48, h * 0.9, h, -d * 0.48, d * 0.28, 0.9);
    k.pad("main", C, -w * 0.48, w * 0.48, 0, h * 0.35, -d / 2, d * 0.32, 1.4);
    // paper tray and the sheet coming out, controls on the front
    k.box("cloth", "#17181a", -w * 0.36, w * 0.36, h * 0.26, h * 0.42, d * 0.3, d * 0.322);
    k.pad("accent", C, -w * 0.34, w * 0.34, h * 0.14, h * 0.22, d * 0.26, d / 2, 0.6);
    k.box("cloth", "#fbfaf5", -w * 0.25, w * 0.25, h * 0.29, h * 0.31, d * 0.24, d * 0.47, { rot: [0.1, 0, 0] });
    for (let i = 0; i < 3; i++) k.box("cloth", "#9b978c", -w * 0.2, w * (0.18 - (i % 2) * 0.1), h * 0.312 - i * 0.08, h * 0.318 - i * 0.08, d * 0.37 + i * 1.6, d * 0.385 + i * 1.6, { rot: [0.1, 0, 0] });
    k.pad("accent", C, -w * 0.44, w * 0.44, h * 0.56, h * 0.84, d * 0.29, d * 0.35, 0.8);
    k.box("shiny", "#4a7b93", -w * 0.1, w * 0.1, h * 0.6, h * 0.8, d * 0.35, d * 0.355);
    for (const x of [0.2, 0.27, 0.34]) k.rod("cloth", x > 0.3 ? "#5f9e6f" : "#8d9094", [w * x, h * 0.7, d * 0.35], [w * x, h * 0.7, d * 0.36], 0.9, 0.9, 14);
  },

  keyboardMouse(k, { w, d, h }) {
    const kw = w * 0.76;
    const x0 = -w / 2;
    k.pad("main", C, x0, x0 + kw, 0, h * 0.35, -d / 2, d * 0.42, 0.6);
    // rows of keys
    const rows = 5;
    const step = (d * 0.92 - 1.6) / rows;
    for (let r = 0; r < rows; r++) {
      const z = -d / 2 + 0.8 + r * step;
      const cols = 15;
      const cw = (kw - 1.6) / cols;
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1 && c > 4 && c < 10) continue;
        const wide = r === rows - 1 && c === 4 ? 6 : 1;
        k.box("white", C, x0 + 0.8 + c * cw + 0.12, x0 + 0.8 + (c + wide) * cw - 0.12, h * 0.3, h * 0.5, z + 0.12, z + step - 0.12);
      }
    }
    const mx = w / 2 - 3.4;
    k.ball("main", C, [mx, 0, 0], [3.3, h * 0.95, d * 0.38], 26, { half: true });
    k.box("accent", C, mx - 0.12, mx + 0.12, h * 0.55, h * 0.98, -d * 0.36, -d * 0.04);
    k.rod("accent", C, [mx - 0.35, h * 0.78, -d * 0.2], [mx + 0.35, h * 0.78, -d * 0.2], 0.9, 0.9, 14);
  },

  deskTidy(k, { w, d, h }) {
    const box = h * 0.55;
    // a tall pot for pens, a tray, and a slot for post
    openBox(k, "main", C, -w / 2, -w / 2 + d * 0.62, 0, box, -d / 2, d * 0.12, 0.7);
    openBox(k, "main", C, -w / 2 + d * 0.62 - 0.7, w / 2, 0, box * 0.74, -d / 2, -d * 0.1, 0.7);
    openBox(k, "main", C, -w / 2, w / 2, 0, box * 0.32, -d * 0.12, d / 2, 0.7);
    const pens = ["accent", "#b8473f", "#e0b45c", "#26241f", "#5f7a52", "accent"];
    pens.forEach((c, i) => {
      const x = -w / 2 + 2 + (i % 3) * 2;
      const z = -d * 0.36 + Math.floor(i / 3) * 3.4;
      const lean = (i - 2.5) * 0.35;
      const top = h * (0.88 + (i % 3) * 0.055);
      const mat = c === "accent" ? "accent" : "leather";
      const col = c === "accent" ? C : c;
      k.rod(mat, col, [x, 1, z], [x + lean, top, z], 0.42, 0.42, 7);
      k.rod(i % 2 ? "cloth" : "shiny", i % 2 ? "#e9d5b5" : STEEL, [x + lean, top, z], [x + lean * 1.1, Math.min(h, top + 1.2), z], 0.42, 0.12, 7);
    });
    for (let i = 0; i < 3; i++) k.box("cloth", pick(["#fbfaf5", "#dfe6e6", "#efe0c2"], i), -w * 0.12, w / 2 - 1.4 - i, 0.8, h * (0.68 - i * 0.05), -d * 0.42 + i * 1.3, -d * 0.4 + i * 1.3);
    k.pad("cloth", "#f3e08a", w * 0.14, w * 0.14 + 6, 0.8, 2.6, d * 0.02, d * 0.02 + 5.4, 0.12);
    k.pad("accent", C, -w * 0.34, w * 0.02, 0.8, 2.4, d * 0.14, d * 0.3, 0.5);
  },

  globe(k, { w, d, h }) {
    const r = Math.min(w * 0.44, d * 0.46, h * 0.37);
    const cy = h - r - 1.6;
    k.turned("accent", C, [0, 0, 0], [[0, 0], [r * 0.72, 0], [r * 0.7, 1], [r * 0.3, 2.2], [r * 0.12, 4], [r * 0.1, cy - r - 0.6], [0, cy - r - 0.6]], 32);
    k.ball("main", C, [0, cy, 0], r, 40);
    // land: patches lying on the ball, roughly where the continents are
    const land = (lon: number, lat: number, a: number, b: number, turn: number, color: string) => {
      const g = new THREE.CircleGeometry(1, 22);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const t = Math.atan2(pos.getY(i), pos.getX(i));
        const wob = i === 0 ? 0 : 1 + 0.16 * Math.sin(t * 3 + lon) + 0.1 * Math.sin(t * 5 + lat);
        const u = pos.getX(i) * wob * a;
        const v = pos.getY(i) * wob * b;
        const p = lon + (u * Math.cos(turn) - v * Math.sin(turn)) / Math.cos(lat);
        const q = lat + u * Math.sin(turn) + v * Math.cos(turn);
        pos.setXYZ(i, Math.sin(p) * Math.cos(q) * r * 1.012, cy + Math.sin(q) * r * 1.012, Math.cos(p) * Math.cos(q) * r * 1.012);
      }
      g.computeVertexNormals();
      k.add("cloth", color, g);
    };
    const patch = (lon: number, lat: number, a: number, b: number, turn = 0, color = "#c9b57f") => {
      // small patches side by side follow the curve better than one big one
      const n = Math.max(1, Math.round(Math.max(a, b) / 0.17));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const [u, v] = [((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1];
        if (u * u + v * v > 1.05) continue;
        land(lon + (u * a * Math.cos(turn) - v * b * Math.sin(turn)) / Math.cos(lat), lat + u * a * Math.sin(turn) + v * b * Math.cos(turn), 0.17, 0.17, 0, color);
      }
    };
    patch(0.35, 0.15, 0.34, 0.24, 0);
    patch(0.45, -0.25, 0.2, 0.32, 0);
    patch(0.3, 0.85, 0.3, 0.16, 0, "#a9b483");
    patch(1.4, 0.8, 0.62, 0.3, 0, "#b9b483");
    patch(1.4, 0.3, 0.14, 0.2, 0);
    patch(2.35, -0.42, 0.28, 0.17, 0);
    patch(-1.6, 0.8, 0.48, 0.26, 0, "#a9b483");
    patch(-1.05, -0.2, 0.24, 0.4, 0.2, "#a9b483");
    patch(-0.7, 1.25, 0.16, 0.1, 0, "#efeee6");
    // the half ring that holds it, tilted
    const g = new THREE.TorusGeometry(r + 1, 0.5, 8, 40, Math.PI * 1.08);
    g.rotateZ(-Math.PI / 2 - 0.41);
    g.translate(0, cy, 0);
    k.add("metal", C, g);
    for (const s of [-1, 1]) k.ball("metal", C, [-Math.sin(0.41) * s * -(r + 1), cy + Math.cos(0.41) * s * (r + 1), 0], 0.8, 10);
  },

  sewingMachine(k, { w, d, h }) {
    const by = h * 0.24;
    k.pad("main", C, -w / 2, w / 2 - 2, 0, by, -d / 2, d / 2, 1.6);
    k.box("accent", C, -w * 0.48, w * 0.44, by * 0.36, by * 0.6, d / 2 - 0.02, d / 2 + 0.1);
    // column, arm and head
    k.pad("main", C, w * 0.17, w / 2 - 2, by - 1, h * 0.94, -d * 0.3, d * 0.24, 2);
    k.pad("main", C, -w * 0.42, w / 2 - 2, h * 0.6, h * 0.95, -d * 0.3, d * 0.24, 2.4);
    k.pad("main", C, -w * 0.42, -w * 0.18, h * 0.46, h * 0.8, -d * 0.24, d * 0.2, 1.8);
    k.pad("accent", C, -w * 0.38, w * 0.4, h * 0.66, h * 0.74, d * 0.22, d * 0.26, 0.5);
    k.rod("shiny", STEEL, [-w * 0.3, by, 0], [-w * 0.3, h * 0.48, 0], 0.25, 0.5, 8);
    k.pad("shiny", STEEL, -w * 0.3 - 1.3, -w * 0.3 + 1.3, by + 0.2, by + 0.7, -1.6, 2.4, 0.2);
    k.box("shiny", STEEL, -w * 0.4, -w * 0.18, by - 0.05, by + 0.15, -d * 0.2, d * 0.2);
    k.rod("accent", C, [w / 2 - 2.4, h * 0.74, -d * 0.03], [w / 2, h * 0.74, -d * 0.03], h * 0.12, h * 0.11, 26);
    k.rod("cloth", "#5d6f76", [w * 0.3, h * 0.42, d * 0.24], [w * 0.3, h * 0.42, d * 0.27], 2.6, 2.4, 20);
    k.box("cloth", BLACK, w * 0.3 - 0.2, w * 0.3 + 0.2, h * 0.42, h * 0.42 + 2, d * 0.27, d * 0.275);
    // cotton on its pin, and cloth under the needle
    k.rod("shiny", STEEL, [w * 0.22, h * 0.92, -d * 0.06], [w * 0.22, h, -d * 0.06], 0.3);
    k.rod("cloth", "#b8473f", [w * 0.22, h * 0.94, -d * 0.06], [w * 0.22, h * 0.995, -d * 0.06], 1.5, 1.5, 16);
    k.box("cloth", "#d9b9a9", -w * 0.47, -w * 0.06, by, by + 0.3, -d * 0.34, d * 0.48);
    for (let i = 0; i < 9; i++) k.ball("cloth", "#fbf6ec", [-w * 0.42 + (i % 3) * 5.4, by + 0.25, d * 0.12 + Math.floor(i / 3) * 2.8], [0.7, 0.14, 0.7], 8);
  },

  fishTank(k, { w, d, h }) {
    const [lid, base] = [h * 0.09, h * 0.06];
    const top = h - lid;
    k.pad("main", C, -w / 2, w / 2, 0, base, -d / 2, d / 2, 0.6);
    k.pad("main", C, -w / 2, w / 2, top, h, -d / 2, d / 2, 0.8);
    k.box("cloth", "#8fc0cf", -w / 2 + 0.8, w / 2 - 0.8, base, top, -d / 2 + 0.4, -d / 2 + 0.8);
    for (const s of [-1, 1]) {
      k.box("glass", "#a9d3dd", (s * w) / 2 - s * 0.3, s * (w / 2 - 0.9), base, top, -d / 2 + 0.3, d / 2 - 0.3);
    }
    k.box("glass", "#a9d3dd", -w / 2 + 0.3, w / 2 - 0.3, base, top, d / 2 - 0.9, d / 2 - 0.3);
    // gravel, rocks and weed
    k.box("cloth", "#cdb78f", -w / 2 + 1, w / 2 - 1, base, base + h * 0.07, -d / 2 + 1, d / 2 - 1);
    const y = base + h * 0.07;
    for (let i = 0; i < 40; i++) k.ball("cloth", pick(["#d9c7a3", "#b7a07a", "#e6dabf"], i), [k.between(-0.46, 0.46) * w, y, k.between(-0.42, 0.42) * d], k.between(0.5, 1.1), 6);
    for (const [x, z, r] of [[0.24, -0.1, 5.4], [0.34, 0.06, 3.6], [0.15, 0.08, 3]]) k.ball("cloth", "#7d807c", [x * w, y + r * 0.5, z * d], [r, r * 0.95, r * 0.8], 9);
    for (let i = 0; i < 11; i++) {
      const [x, z] = [(-0.42 + (i % 6) * 0.06 + (i > 5 ? 0.5 : 0)) * w, (-0.24 + ((i * 5) % 4) * 0.12) * d];
      const tall = h * k.between(0.3, 0.62);
      tube(k, "cloth", i % 2 ? LEAF : "#7fa35c", [[x, y, z], [x + 1.4, y + tall * 0.35, z], [x - 1, y + tall * 0.7, z + 0.6], [x + 1, y + tall, z]], 0.55);
    }
    // fish
    const fish = (x: number, fy: number, z: number, s: number, way: 1 | -1, orange: boolean) => {
      const f = dressKit(1);
      const m = orange ? "accent" : "leather";
      const c = orange ? C : "#e6e9ea";
      f.ball(m, c, [0, 0, 0], [s, s * 0.52, s * 0.26], 16);
      slab(f, m, c, [[-s * 0.8, 0], [-s * 1.6, s * 0.52], [-s * 1.4, 0], [-s * 1.6, -s * 0.52]], 0.4, placeAt(0, 0, -0.2));
      slab(f, m, c, [[-s * 0.4, s * 0.4], [0.3 * s, s * 0.45], [-s * 0.3, s * 0.85]], 0.3, placeAt(0, 0, -0.15));
      for (const q of [-1, 1]) f.ball("cloth", BLACK, [s * 0.62, s * 0.12, q * s * 0.17], s * 0.09, 8);
      k.absorb(f, placeAt(x * w, fy * h, z * d, way > 0 ? 0.2 : Math.PI + 0.25));
    };
    fish(-0.08, 0.58, 0.12, 4, 1, true);
    fish(0.22, 0.7, 0, 3.4, -1, true);
    fish(-0.28, 0.72, 0.05, 2.6, 1, false);
    fish(0.05, 0.38, 0.18, 2.8, -1, true);
    k.box("glow", C, -w * 0.4, w * 0.4, top - 0.4, top, -d * 0.2, d * 0.1);
  },

  petBowls(k, { w, d, h }) {
    k.pad("accent", C, -w / 2, w / 2, 0, 0.6, -d / 2, d / 2, 0.28);
    const r = Math.min(w * 0.22, d * 0.42);
    for (const s of [-1, 1]) {
      const at: V3 = [s * w * 0.235, 0.6, 0];
      const bh = h - 0.6;
      k.turned("metal", C, at, [[0, 0], [r, 0], [r * 0.86, bh], [r * 0.76, bh], [r * 0.6, bh * 0.4], [0, bh * 0.36]], 36);
      k.turned("main", C, [at[0], 0.62, 0], [[r * 1.005, 0.1], [r * 0.875, bh * 0.94]], 36);
      if (s < 0) k.drum("shiny", "#b9dbe4", [at[0], h * 0.72, 0], r * 0.74, 0.2, 30);
      else for (let i = 0; i < 46; i++) {
        const a = i * 2.4;
        const q = Math.sqrt(i / 46) * r * 0.66;
        k.ball("cloth", pick(["#8a5a3a", "#a5713f", "#74482b"], i), [at[0] + Math.cos(a) * q, h * 0.74 + (1 - i / 46) * 1.6, Math.sin(a) * q], [1.1, 0.8, 1], 6);
      }
    }
  },

  chessSet(k, { w, d, h }) {
    const board = h * 0.24;
    k.pad("main", C, -w / 2, w / 2, 0, board, -d / 2, d / 2, 0.5);
    const [sx, sz] = [(w * 0.88) / 8, (d * 0.88) / 8];
    const at = (c: number, r: number): V3 => [(c - 3.5) * sx, board, (r - 3.5) * sz];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const [x, , z] = at(c, r);
      if ((r + c) % 2 === 0) k.box("accent", C, x - sx / 2, x + sx / 2, board, board + 0.08, z - sz / 2, z + sz / 2);
    }
    const back = "rnbqkbnr";
    const tall = h - board;
    const size: Record<string, number> = { p: 0.52, r: 0.62, n: 0.7, b: 0.76, q: 0.9, k: 1 };
    // a game under way: a pawn each, out in the middle
    for (let c = 0; c < 8; c++) {
      for (const [mat, home, dir] of [["accent", 7, -1], ["main", 0, 1]] as const) {
        chessman(k, at(c, home), mat, tall * size[back[c]], back[c]);
        chessman(k, at(c, home + dir * (c === 4 ? 3 : 1)), mat, tall * size.p, "p");
      }
    }
  },

  presents(k, { w, d, h }) {
    const present = (x: number, y: number, z: number, bw: number, bd: number, bh: number, turn: number, paper: "main" | "accent" | string, ribbon: "main" | "accent" | string) => {
      const p = dressKit(1);
      const own = (c: string) => c === "main" || c === "accent";
      const [pm, pc] = own(paper) ? [paper as "main", C] : (["cloth", paper] as const);
      const [rm, rc] = own(ribbon) ? [ribbon as "main", C] : (["leather", ribbon] as const);
      p.box(pm, pc, -bw / 2, bw / 2, 0, bh, -bd / 2, bd / 2);
      p.box(rm, rc, -1.3, 1.3, -0.0, bh + 0.15, -bd / 2 - 0.15, bd / 2 + 0.15);
      p.box(rm, rc, -bw / 2 - 0.15, bw / 2 + 0.15, 0, bh + 0.15, -1.3, 1.3);
      for (const s of [-1, 1]) {
        p.ring(rm, rc, [s * 2.7, bh + 1.6, 0], 2, 0.6, { seg: 16, tubeSeg: 6, rot: [0.5, 0, s * 0.3] });
        p.box(rm, rc, s > 0 ? 0 : -5.4, s > 0 ? 5.4 : 0, bh + 0.2, bh + 0.5, 0.6, 2.4, { rot: [0, -s * 0.7, 0] });
      }
      p.ball(rm, rc, [0, bh + 1.2, 0], 1.1, 10);
      k.absorb(p, placeAt(x * w, y * h, z * d, turn));
    };
    present(-0.2, 0, -0.17, w * 0.54, d * 0.54, h * 0.5, 0.08, "main", "accent");
    present(0.27, 0, -0.14, w * 0.36, d * 0.46, h * 0.34, -0.12, "#2f5d4a", "#efe6d6");
    present(-0.18, 0.5, -0.17, w * 0.34, d * 0.36, h * 0.38, -0.25, "#efe6d6", "main");
    present(0.27, 0.34, -0.12, w * 0.24, d * 0.3, h * 0.26, 0.3, "accent", "main");
    present(-0.27, 0, 0.29, w * 0.36, d * 0.3, h * 0.2, -0.14, "#5d7f92", "#efe6d6");
    present(0.2, 0, 0.28, w * 0.26, d * 0.32, h * 0.28, 0.35, "main", "#efe6d6");
  },
  ...GARAGE_SMALL,
  ...SYSTEMS_SMALL,
} satisfies Partial<Record<DecorKind, SmallRecipe>>;

export type SmallKind = keyof typeof RECIPES;
export const SMALL_KINDS = Object.keys(RECIPES) as SmallKind[];

export function buildSmall(kind: SmallKind, s: Dim) {
  const k = dressKit(kind.length * 13);
  RECIPES[kind](k, s);
  return k.merged();
}
