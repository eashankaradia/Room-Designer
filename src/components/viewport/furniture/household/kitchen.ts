"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { topPieces, type Cut } from "@/lib/furniture/kitchenware";
import { dressKit, placeAt, type DressKit, type DressMat, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, openBox, pick, posts, tube, type Recipe } from "./parts";

/** Kitchen islands, a butcher's block, things that hang on the kitchen wall, and splashbacks. */

const HANDLE = "#b8934f";

/** A worktop over `area` from y0 to y1, with holes in it. */
export function worktopTo(k: DressKit, mat: DressMat, area: Cut, y0: number, y1: number, cuts: Cut[]) {
  for (const q of topPieces(area, cuts)) k.box(mat, C, q.x0, q.x1, y0, y1, q.z0, q.z1);
}

/** A framed front facing +Z, with a cup handle on a drawer or a knob on a door. */
function shaker(k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number, kind: "drawer" | "left" | "right") {
  const g = 0.25;
  const f = Math.min(6.5, (y1 - y0) * 0.24);
  k.box("main", C, x0 + g, x1 - g, y0 + g, y1 - g, z, z + 1.1);
  for (const y of [y0 + g, y1 - g - f]) k.box("main", C, x0 + g, x1 - g, y, y + f, z + 1, z + 2);
  for (const x of [x0 + g, x1 - g - f]) k.box("main", C, x, x + f, y0 + g + f, y1 - g - f, z + 1, z + 2);
  const cx = (x0 + x1) / 2;
  if (kind === "drawer") {
    k.ball("shiny", HANDLE, [cx, (y0 + y1) / 2 - 0.6, z + 1.1], [4.6, 2.2, 2.6], 16, { half: true });
    return;
  }
  const x = kind === "left" ? x0 + 3.6 : x1 - 3.6;
  k.rod("shiny", HANDLE, [x, y1 - 9, z + 1.9], [x, y1 - 9, z + 3.2], 0.6, 0.6, 10);
  k.ball("shiny", HANDLE, [x, y1 - 9, z + 3.8], 1.4, 12);
}

/** A pan hanging by the end of its handle from (x, y, z), its base to the front. */
function hungPan(k: DressKit, x: number, y: number, z: number, r: number, deep: number, handle: number) {
  k.beam("leather", BLACK, [x, y, z], [x, y - handle, z], 1.8, 0.8);
  const o = dressKit(1);
  o.turned("metal", C, [0, 0, 0], [[0, 0], [r * 0.86, 0], [r, deep * 0.4], [r, deep], [r * 0.95, deep], [r * 0.93, 1], [0, 1]], 30);
  k.absorb(o, new THREE.Matrix4().makeTranslation(x, y - handle - r + 0.6, z + deep * 0.6).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
}

/** The part of a polygon on one side of a line: x (axis 0) or y (axis 1), up to or from `at`. */
function clip(poly: Array<[number, number]>, axis: 0 | 1, at: number, below: boolean): Array<[number, number]> {
  const inside = (p: [number, number]) => (below ? p[axis] <= at : p[axis] >= at);
  return poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const out: Array<[number, number]> = inside(p) ? [p] : [];
    if (inside(p) !== inside(q)) {
      const t = (at - p[axis]) / (q[axis] - p[axis]);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    return out;
  });
}

/** Tiles on a wall panel w x h, cut at its edges, over a bed of grout. */
function tiles(k: DressKit, w: number, h: number, d: number, shapes: Array<Array<[number, number]>>) {
  k.box("accent", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.25);
  for (const s of shapes) {
    let p = clip(s, 0, -w / 2, false);
    p = clip(p, 0, w / 2, true);
    p = clip(p, 1, 0, false);
    p = clip(p, 1, h, true);
    if (p.length > 2) k.panel("main", C, p.map(([x, y]) => [x, y, d / 2] as V3));
  }
}

export const KITCHEN = {
  islandShaker(k, { w, d, h, cuts }) {
    const top = h - 4;
    const over = Math.min(32, d * 0.32);
    const [z0, z1] = [-d / 2 + over, d / 2 - 4];
    const x = w / 2 - 3;
    k.box("cloth", BLACK, -x + 3, x - 3, 0, 10, z0 + 2, z1 - 5);
    k.box("main", C, -x, x, 9, top, z0, z1);
    worktopTo(k, "accent", { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, top, h, cuts);
    // drawers at both ends, a pair of doors under drawers between
    const n = Math.max(2, Math.round((2 * x) / 58));
    const step = (2 * x) / n;
    for (let i = 0; i < n; i++) {
      const [a, b] = [-x + i * step, -x + (i + 1) * step];
      if (i === 0 || i === n - 1) {
        const ys = [10, 37, 64, top - 0.5].map((v, j) => (j === 1 || j === 2 ? 10 + ((top - 10) * (j === 1 ? 0.38 : 0.74)) : v));
        for (let j = 0; j < 3; j++) shaker(k, a, b, ys[j], ys[j + 1], z1, "drawer");
      } else {
        shaker(k, a, b, 10 + (top - 10) * 0.74, top - 0.5, z1, "drawer");
        shaker(k, a, (a + b) / 2, 10, 10 + (top - 10) * 0.74, z1, "right");
        shaker(k, (a + b) / 2, b, 10, 10 + (top - 10) * 0.74, z1, "left");
      }
    }
    // framed panels on the ends and on the stools' side
    const panel = (len: number, at: THREE.Matrix4, count: number) => {
      const o = dressKit(1);
      for (let i = 0; i < count; i++) {
        const [a, b] = [-len / 2 + (i * len) / count, -len / 2 + ((i + 1) * len) / count];
        for (const y of [10, top - 8]) o.box("main", C, a, b, y, y + 7.5, 0, 1);
        for (const q of [a, b - 7]) o.box("main", C, q, q + 7, 10, top - 0.5, 0, 1);
      }
      k.absorb(o, at);
    };
    panel(z1 - z0, placeAt(x, 0, (z0 + z1) / 2, Math.PI / 2), 1);
    panel(z1 - z0, placeAt(-x, 0, (z0 + z1) / 2, -Math.PI / 2), 1);
    panel(2 * x, placeAt(0, 0, z0, Math.PI), n);
  },

  islandWaterfall(k, { w, d, h, cuts }) {
    const t = Math.min(5, h * 0.06);
    const over = Math.min(28, d * 0.28);
    worktopTo(k, "accent", { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, h - t, h, cuts);
    for (const s of [-1, 1]) k.box("accent", C, s < 0 ? -w / 2 : w / 2 - t, s < 0 ? -w / 2 + t : w / 2, 0, h - t, -d / 2, d / 2);
    const x = w / 2 - t;
    const [z0, z1] = [-d / 2 + over, d / 2 - 4];
    k.box("cloth", BLACK, -x, x, 0, 9, z0 + 2, z1 - 5);
    k.box("cloth", BLACK, -x, x, 9, h - t, z0, z1 - 0.2);
    k.box("main", C, -x, x, 9, h - t, z0 - 1.6, z0);
    const n = Math.max(2, Math.round((2 * x) / 75));
    const step = (2 * x) / n;
    for (let i = 0; i < n; i++) for (const [a, b] of [[9.3, 9 + (h - t - 9) * 0.46], [9.6 + (h - t - 9) * 0.46 + 2.4, h - t - 3]]) k.box("main", C, -x + i * step + 0.2, -x + (i + 1) * step - 0.2, a, b, z1 - 0.2, z1 + 1.8);
  },

  islandFarmhouse(k, { w, d, h, full, cuts }) {
    const t = 5;
    const top = h - t;
    const [x, z] = [w / 2 - 7, d / 2 - 7];
    worktopTo(k, "accent", { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, top, h, cuts);
    const apron = top - 20;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const at: V3 = [sx * x, 0, sz * z];
      k.box("main", C, at[0] - 4, at[0] + 4, apron - 4, top, at[2] - 4, at[2] + 4);
      k.box("main", C, at[0] - 4, at[0] + 4, 14, 24, at[2] - 4, at[2] + 4);
      k.turned("main", C, at, [[0, 0], [2.4, 0], [3.4, 3], [2.4, 6], [3.6, 10], [3.8, 14]], 22);
      k.turned("main", C, at, [[3.8, 24], [2.6, 27], [3.7, 31], [3.4, apron * 0.72], [2.6, apron - 11], [3.8, apron - 8], [3, apron - 6], [3.9, apron - 4]], 22);
    }
    k.box("main", C, -x, x, apron, top, -z - 2, z + 1);
    const n = Math.max(2, Math.round((2 * x) / 50));
    const step = (2 * x - 8) / n;
    for (let i = 0; i < n; i++) shaker(k, -x + 4 + i * step, -x + 4 + (i + 1) * step, apron + 0.5, top - 0.5, z + 1, "drawer");
    for (let i = 0; i < 8; i++) k.box("accent", C, -x - 2, x + 2, 18, 20, -z - 2 + (i * (2 * z + 4)) / 8 + 0.4, -z - 2 + ((i + 1) * (2 * z + 4)) / 8 - 0.4);
    if (!full) return;
    for (const [a, b] of [[-x + 7, -x * 0.32], [-x * 0.26, x * 0.26]]) {
      openBox(k, "cloth", "#c2a06c", a, b, 20, 42, -z + 6, z - 4, 1.4);
      for (let i = 1; i < 6; i++) k.box("cloth", "#a5834f", a - 0.2, b + 0.2, 20 + i * 3.6, 20.6 + i * 3.6, -z + 5.8, z - 3.8);
      k.pad("cloth", "#efe9dc", a + 1.4, b - 1.4, 36, 44, -z + 8, z - 6, 3);
    }
    const r = Math.min(15, z * 0.7);
    for (const [y, q, c] of [[20, 1, "#2f5d62"], [33.4, 0.8, "#efe9dc"]] as const) {
      k.turned("leather", c, [x * 0.62, y, 0], [[0, 0], [r * q * 0.92, 0], [r * q, 1], [r * q, 10], [r * q * 1.03, 10.6], [r * q * 0.9, 12], [0, 13.2]], 28);
      for (const s of [-1, 1]) k.pad("leather", c, x * 0.62 + s * (r * q + 1.2) - 1.6, x * 0.62 + s * (r * q + 1.2) + 1.6, y + 7, y + 8.4, -3, 3, 0.6);
    }
  },

  islandCurved(k, { w, d, h }) {
    const outline = (r: number, half: number): THREE.Shape => {
      const s = new THREE.Shape();
      s.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s.absarc(-half, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      return s;
    };
    const half = w / 2 - d / 2;
    const layer = (mat: DressMat, color: string, r: number, y0: number, y1: number) => {
      const g = new THREE.ExtrudeGeometry(outline(r, half), { depth: y1 - y0, bevelEnabled: false, curveSegments: 24 });
      g.rotateX(-Math.PI / 2);
      g.translate(0, y0, 0);
      k.add(mat, color, g);
    };
    const r = d / 2;
    layer("accent", C, r, h - 5, h);
    layer("cloth", BLACK, r - 11, 0, 8);
    layer("main", C, r - 7, 8, h - 5);
    // half-round strips all the way round
    const R = r - 7;
    const round = Math.PI * R;
    const total = 2 * (round + 2 * half);
    const n = Math.round(total / 4.4);
    for (let i = 0; i < n; i++) {
      let s = (i / n) * total;
      let at: [number, number];
      if (s < 2 * half) at = [-half + s, R];
      else if ((s -= 2 * half) < round) at = [half + Math.sin(s / R) * R, Math.cos(s / R) * R];
      else if ((s -= round) < 2 * half) at = [half - s, -R];
      else at = [-half - Math.sin((s - 2 * half) / R) * R, -Math.cos((s - 2 * half) / R) * R];
      k.rod("main", C, [at[0], 8, at[1]], [at[0], h - 5, at[1]], 2, 2, 10);
    }
  },

  butcherBlock(k, { w, d, h, full }) {
    const block = Math.min(20, h * 0.23);
    const [x, z] = [w / 2 - 5, d / 2 - 5];
    k.pad("accent", C, -w / 2, w / 2, h - block, h, -d / 2, d / 2, 1.4);
    posts(k, "main", x, z, h - block, 3.2, { square: true });
    k.box("main", C, -x, x, h - block - 9, h - block, -z, z);
    k.box("accent", C, -x - 2, x + 2, 16, 18.4, -z - 2, z + 2);
    k.rod("metal", C, [-x + 4, h - block - 5, z + 5], [x - 4, h - block - 5, z + 5], 0.8);
    for (const s of [-1, 1]) k.rod("metal", C, [s * (x - 6), h - block - 5, z], [s * (x - 6), h - block - 5, z + 5], 0.7);
    if (!full) return;
    k.pad("cloth", "#efe9dc", -x + 7, -4, h - block - 40, h - block - 4, z + 5.6, z + 6.8, 0.5);
    for (const y of [36, 33]) k.box("cloth", "#5d8aa8", -x + 6.9, -3.9, h - block - y, h - block - y + 1, z + 5.5, z + 6.9);
    k.pad("leather", "#8a5a3a", -w * 0.3, w * 0.12, h, h + 2.2, -d * 0.3, d * 0.22, 0.9);
    k.beam("shiny", STEEL, [w * 0.24, h + 0.4, d * 0.26], [w * 0.24, h + 0.4, -d * 0.12], 4, 0.4);
    k.beam("leather", BLACK, [w * 0.24, h + 0.8, d * 0.26], [w * 0.24, h + 0.8, d * 0.44], 2.4, 1.6);
    for (const [i, c] of ["#d9762f", "#8fae4f", "#b23a34"].entries()) k.ball("cloth", c, [-w * 0.18 + i * 7, h + 5.2, -d * 0.12 + (i % 2) * 7], 3.4, 14);
    k.turned("leather", "#b8473f", [0, 18.4, 0], [[0, 0], [15, 0], [16, 1], [16, 13], [16.4, 13.6], [14, 15.4], [0, 17]], 30);
    k.ball("shiny", STEEL, [0, 36.4, 0], 1.6, 12);
  },

  potRail(k, { w, d, h, full }) {
    const y = h - 14;
    const b = -d / 2;
    // a slatted shelf on brackets, and a rail under it with hooks
    for (let i = 0; i < 5; i++) k.box("main", C, -w / 2, w / 2, y, y + 1.2, b + (i * d) / 5 + 0.6, b + ((i + 1) * d) / 5 - 0.6);
    for (const s of [-1, 1]) {
      k.box("main", C, s * (w / 2 - 6) - 0.8, s * (w / 2 - 6) + 0.8, y - 12, y, b, b + 1);
      k.beam("main", C, [s * (w / 2 - 6), y - 11, b + 0.6], [s * (w / 2 - 6), y - 0.4, d / 2 - 3], 1.6, 1);
    }
    k.rod("main", C, [-w / 2 + 1, y - 4, d * 0.12], [w / 2 - 1, y - 4, d * 0.12], 0.7);
    const n = Math.max(3, Math.floor(w / 17));
    const step = (w - 14) / (n - 1);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 7 + i * step;
      tube(k, "main", C, [[x, y - 3.2, d * 0.12 - 0.6], [x, y - 3, d * 0.12 + 0.6], [x, y - 7, d * 0.12], [x, y - 8.6, d * 0.12 + 0.8], [x, y - 7.6, d * 0.12 + 1.8]], 0.28);
      if (!full) continue;
      const len = y - 8;
      if (i % 4 === 3) {
        k.beam("shiny", STEEL, [x, y - 8, d * 0.12], [x, y - 8 - len * 0.72, d * 0.12], 1.2, 0.4);
        k.pad("shiny", STEEL, x - 3.4, x + 3.4, y - 8 - len * 0.98, y - 8 - len * 0.7, d * 0.12 - 0.3, d * 0.12 + 0.3, 0.25);
      } else hungPan(k, x, y - 7.4, d * 0.12, Math.min(step * 0.47, [10, 8.4, 7][i % 4]), 5, len - 2 * Math.min(step * 0.47, [10, 8.4, 7][i % 4]) - [0, 3, 6][i % 4]);
    }
    if (!full) return;
    for (const [i, c] of ["#efe6d6", "#8fa39a", "#efe6d6", "#7f93a0"].entries()) k.turned("leather", c, [-w * 0.36 + i * 13, y + 1.2, 0], [[0, 0], [4.4, 0], [4.8, 1], [4.8, 9.4], [4, 11], [0, 12.4]], 22);
    k.turned("leather", "#efe9dc", [w * 0.3, y + 1.2, 0], [[0, 0], [4.4, 0], [10, 7], [10.4, 8.6], [9.6, 8.6], [4, 1], [0, 1]], 28);
  },

  plateRack(k, { w, d, h, full }) {
    const b = -d / 2;
    for (const s of [-1, 1]) k.box("main", C, s < 0 ? -w / 2 : w / 2 - 1.8, s < 0 ? -w / 2 + 1.8 : w / 2, 0, h, b, d / 2);
    k.pad("main", C, -w / 2, w / 2, h - 2, h, b, d / 2, 0.4);
    k.box("main", C, -w / 2 + 1, w / 2 - 1, 4, h - 2, b, b + 0.8);
    const rows = [h * 0.5, 12];
    for (const y of rows) for (const z of [b + 6, d / 2 - 3]) k.box("main", C, -w / 2 + 1.8, w / 2 - 1.8, y, y + 1.8, z - 1, z + 1);
    k.box("main", C, -w / 2 + 1.8, w / 2 - 1.8, h - 7, h - 5, d / 2 - 3, d / 2 - 1.6);
    const n = Math.max(5, Math.round((w - 6) / 5.4));
    const step = (w - 6) / n;
    const size = Math.min(26, d - 2, h * 0.44);
    for (const [r, y] of rows.entries()) {
      for (let i = 0; i <= n; i++) k.rod("main", C, [-w / 2 + 3 + i * step, y + 1, d / 2 - 3], [-w / 2 + 3 + i * step, r === 0 ? h - 6 : rows[0] + 0.5, d / 2 - 3], 0.5, 0.5, 8);
      if (full) for (let i = 0; i < n; i++) {
        if ((i + r * 2) % 7 === 5) continue;
        const x = -w / 2 + 3 + (i + 0.5) * step;
        const o = dressKit(1);
        o.turned(i % 3 === 1 ? "accent" : "cloth", i % 3 === 1 ? C : "#f6f3ec", [0, 0, 0], [[0, 0], [size * 0.3, 0], [size * 0.5, 1.8], [size * 0.49, 2.1], [size * 0.28, 0.5], [0, 0.5]], 30);
        k.absorb(o, new THREE.Matrix4().makeTranslation(x - 0.8, y + 0.6 + size / 2, 0.4).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)));
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = -w / 2 + 8 + (i * (w - 16)) / 4;
      k.box("metal", C, x - 0.4, x + 0.4, 6, 12, d / 2 - 3.4, d / 2 - 2.6);
      if (!full) {
        k.ball("metal", C, [x, 6, d / 2 - 2.4], 0.8, 8);
        continue;
      }
      k.ring("cloth", pick(["#efe6d6", "#8fa39a"], i), [x, 7.2, d / 2 - 3], 2, 0.5, { rot: [0, Math.PI / 2, 0], seg: 18, tubeSeg: 6 });
      k.rod("cloth", pick(["#efe6d6", "#8fa39a"], i), [x, 3.4, d / 2 - 12.5], [x, 3.4, d / 2 - 4.8], 3.4, 3.4, 20);
    }
  },

  splashMetro(k, { w, d, h }) {
    const [tw, th, g] = [15, 7.5, 0.3];
    const out: Array<Array<[number, number]>> = [];
    for (let r = 0; r * th < h; r++) for (let x = -w / 2 - (r % 2) * (tw / 2); x < w / 2; x += tw) out.push([[x + g / 2, r * th + g / 2], [x + tw - g / 2, r * th + g / 2], [x + tw - g / 2, (r + 1) * th - g / 2], [x + g / 2, (r + 1) * th - g / 2]]);
    tiles(k, w, h, d, out);
  },

  splashHerringbone(k, { w, d, h }) {
    const [a, g] = [5, 0.15];
    const q = Math.SQRT1_2;
    const out: Array<Array<[number, number]>> = [];
    const tile = (x: number, y: number, tw: number, th: number) => {
      const p = ([[x + g, y + g], [x + tw - g, y + g], [x + tw - g, y + th - g], [x + g, y + th - g]] as const).map(([u, v]) => [(u - v) * q, (u + v) * q] as [number, number]);
      const xs = p.map((c) => c[0]);
      const ys = p.map((c) => c[1]);
      if (Math.max(...xs) > -w / 2 && Math.min(...xs) < w / 2 && Math.max(...ys) > 0 && Math.min(...ys) < h) out.push(p);
    };
    // laid straight, a 3:1 herringbone repeats every six tile widths along a row, each row a step along; then turned 45 degrees
    const n = Math.ceil((w + h) / a) + 6;
    for (let r = -n; r <= n; r++) for (let c = -Math.ceil(n / 6) - 1; c <= Math.ceil(n / 6) + 1; c++) {
      const x = (r + c * 6) * a;
      tile(x, r * a, 3 * a, a);
      tile(x + 5 * a, r * a, a, 3 * a);
    }
    tiles(k, w, h, d, out);
  },

  splashSlab(k, { w, d, h }) {
    k.box("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.3);
    k.box("main", C, -w / 2, w / 2, h - 1.2, h, -d / 2, d / 2);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
