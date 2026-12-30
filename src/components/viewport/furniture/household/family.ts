"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, loft, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, TOYS, bear, front, openBox, pick, posts, tube, wheel, type Recipe } from "./parts";

/** Children's things, the home gym and pets. */

/** A dumbbell lying front to back, centred on (x, y, z). */
function dumbbell(k: DressKit, x: number, y: number, z: number, r: number, len: number) {
  k.rod("metal", C, [x, y, z - len / 2], [x, y, z + len / 2], 1.4, 1.4, 12);
  for (const s of [-1, 1]) {
    k.rod("main", C, [x, y, z + s * len * 0.24], [x, y, z + s * len * 0.5], r, r, 6);
    k.rod("metal", C, [x, y, z + s * len * 0.5], [x, y, z + s * (len * 0.5 + 0.3)], r * 0.55, r * 0.55, 14);
  }
}

/** A screen with a chart on it, leaning back, its foot at (0, y0, z). */
export function screen(k: DressKit, half: number, y0: number, y1: number, z: number, lean: number) {
  const s = dressKit(1);
  const h = (y1 - y0) / Math.cos(lean);
  s.pad("main", C, -half, half, 0, h, -1.6, 1.6, 1.2);
  s.box("display", "#33566b", -half + 1.6, half - 1.6, 1.6, h - 1.6, 1.6, 1.8);
  const step = (2 * half - 8) / 7;
  for (let i = 0; i < 7; i++) s.box("display", "#b9d3dc", -half + 4 + i * step, -half + 4 + (i + 0.6) * step, h * 0.2, h * (0.34 + ((i * 5) % 4) * 0.12), 1.8, 1.95);
  k.absorb(s, new THREE.Matrix4().makeTranslation(0, y0, z).multiply(new THREE.Matrix4().makeRotationX(-lean)));
}

/** Bars standing in a row between two points along X or Z. */
function bars(k: DressKit, a: V3, b: V3, y1: number, gap: number, r = 0.8) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / gap));
  for (let i = 1; i < n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n;
    const z = a[2] + ((b[2] - a[2]) * i) / n;
    k.rod("main", C, [x, a[1], z], [x, y1, z], r, r, 8);
  }
}

/** One mattress with bedding on it: head towards -Z, its base on y. */
function madeBed(k: DressKit, x0: number, x1: number, z0: number, z1: number, y: number) {
  const mid = z0 + (z1 - z0) * 0.3;
  k.pad("white", C, x0, x1, y, y + 14, z0, z1, 3);
  k.pad("accent", C, x0 - 0.8, x1 + 0.8, y + 5, y + 18, mid, z1 + 0.4, 4);
  k.pad("white", C, x0 - 0.6, x1 + 0.6, y + 8, y + 18.6, mid - 3, mid + 11, 3);
  k.pad("white", C, x0 + 8, x1 - 8, y + 12, y + 22, z0 + 4, z0 + 38, 4.5);
}

export const FAMILY = {
  cot(k, { w, d, h }) {
    const [x, z] = [w / 2 - 2, d / 2 - 2];
    const rail = h - 8;
    for (const s of [-1, 1]) {
      // the ends, a little taller than the sides
      for (const q of [-1, 1]) k.box("main", C, s * x - 2, s * x + 2, 0, h - 1, q * z - 2, q * z + 2);
      k.pad("main", C, s * x - 2, s * x + 2, h - 5, h, -d / 2, d / 2, 1.4);
      k.box("main", C, s * x - 1.4, s * x + 1.4, 20, 25, -z, z);
      bars(k, [s * x, 25, -z], [s * x, 25, z], h - 4, 7.4);
      k.pad("main", C, -x, x, rail - 3, rail + 1, s * z - 1.6, s * z + 1.6, 1.2);
      k.box("main", C, -x, x, 20, 25, s * z - 1.4, s * z + 1.4);
      bars(k, [-x, 25, s * z], [x, 25, s * z], rail - 2, 7.4);
    }
    k.box("main", C, -x, x, 28, 30, -z + 1.5, z - 1.5);
    k.pad("white", C, -x + 2.4, x - 2.4, 30, 41, -z + 2, z - 2, 2.6);
    k.pad("accent", C, -w * 0.06, x - 2.2, 37, 43, -z + 1.8, z - 1.8, 2.6);
    bear(k, -w * 0.32, 41, -d * 0.08, 25);
  },

  changingUnit(k, { w, d, h }) {
    const top = h - 12;
    const zF = d / 2 - 3.4;
    k.box("main", C, -w / 2 + 2, w / 2 - 2, 0, 7, -d / 2 + 2, zF - 4);
    k.box("main", C, -w / 2, w / 2, 7, top, -d / 2, zF);
    const n = 3;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) front(k, s < 0 ? -w / 2 + 0.6 : 0, s < 0 ? 0 : w / 2 - 0.6, 7.5 + (i * (top - 8)) / n, 7.5 + ((i + 1) * (top - 8)) / n, zF, "knob");
    // the tray on top, with a padded mat, nappies and lotion
    k.box("main", C, -w / 2, w / 2, top, top + 1.6, -d / 2, d / 2 - 1);
    for (const s of [-1, 1]) k.box("main", C, (s * w) / 2, s * (w / 2 - 1.8), top, h - 1, -d / 2, d / 2 - 3);
    k.box("main", C, -w / 2, w / 2, top, h, -d / 2, -d / 2 + 1.8);
    const mx = w * 0.22;
    k.pad("accent", C, -w / 2 + 3, mx, top + 1.6, top + 6, -d / 2 + 3, d / 2 - 3, 2.2);
    for (const [a, b] of [[-w / 2 + 3, -w / 2 + 11], [mx - 8, mx]]) k.pad("accent", C, a, b, top + 2, top + 10, -d / 2 + 3, d / 2 - 3, 3.4);
    k.pad("white", C, mx + 3, w / 2 - 4, top + 1.6, h - 1, -d / 2 + 5, -d / 2 + 21, 1.6);
    k.pad("white", C, mx + 4, w / 2 - 5, h - 2, h + 1.6, -d / 2 + 6, -d / 2 + 20, 1.4);
    k.turned("leather", "#e6cfa8", [mx + 8, top + 1.6, d * 0.14], [[0, 0], [2.6, 0], [2.6, 8], [1, 10], [1, 12], [0, 12]], 16);
    k.turned("leather", "#a9c3cf", [mx + 15, top + 1.6, d * 0.2], [[0, 0], [2.4, 0], [2.4, 7], [0, 8]], 16);
  },

  highChair(k, { w, d, h }) {
    const seat = h * 0.55;
    for (const s of [-1, 1]) {
      k.rod("main", C, [s * (w / 2 - 1.6), 0, d / 2 - 1.6], [s * w * 0.27, seat, d * 0.08], 1.4, 1.7);
      k.rod("main", C, [s * (w / 2 - 1.6), 0, -d / 2 + 1.6], [s * w * 0.27, seat, -d * 0.16], 1.4, 1.7);
    }
    k.beam("main", C, [-w * 0.37, h * 0.24, d * 0.27], [w * 0.37, h * 0.24, d * 0.27], 2.4, 8);
    k.rod("main", C, [-w * 0.38, h * 0.2, -d * 0.32], [w * 0.38, h * 0.2, -d * 0.32], 1.2);
    const x = w * 0.34;
    // a moulded seat with a back and sides, and a strap
    k.pad("accent", C, -x, x, seat - 2, seat + 4, -d * 0.24, d * 0.2, 2.6);
    k.pad("accent", C, -x, x, seat, h, -d * 0.32, -d * 0.24 + 3, 3, { rot: [-0.09, 0, 0] });
    for (const s of [-1, 1]) k.pad("accent", C, s > 0 ? x - 3 : -x, s > 0 ? x : -x + 3, seat, seat + h * 0.17, -d * 0.24, d * 0.14, 1.4);
    k.pad("cloth", "#8fa39a", -x + 5, x - 5, seat + 3.4, seat + 6, -d * 0.2, d * 0.15, 1.2);
    k.pad("cloth", "#8fa39a", -x + 6, x - 6, seat + 8, h - 6, -d * 0.255 + 1.5, -d * 0.2 + 2, 1.2, { rot: [-0.09, 0, 0] });
    const y = seat + h * 0.17;
    k.pad("accent", C, -w * 0.43, w * 0.43, y, y + 1.6, d * 0.06, d * 0.46, 0.8);
    for (const q of [d * 0.06, d * 0.46 - 1.2]) k.box("accent", C, -w * 0.42, w * 0.42, y + 1, y + 3, q, q + 1.2);
    for (const s of [-1, 1]) k.box("accent", C, s * w * 0.43, s * (w * 0.43 - 1.2), y + 1, y + 3, d * 0.06, d * 0.46);
    k.turned("leather", "#e0b45c", [-w * 0.12, y + 1.6, d * 0.26], [[0, 0], [4.4, 0], [6, 3.4], [5.4, 3.4], [4, 0.8], [0, 0.8]], 20);
  },

  pram(k, { w, d, h }) {
    const [rB, rF] = [14, 10];
    const xw = w / 2 - 2.2;
    for (const s of [-1, 1]) {
      wheel(k, s * xw, -d / 2 + rB + 5, rB, 3.6, "metal", 8);
      wheel(k, s * (xw - 4), d / 2 - rF, rF, 3.2, "metal", 6);
      // frame: up from the front wheels to the handle at the back
      tube(k, "accent", C, [[s * (xw - 5), rF, d / 2 - rF], [s * (xw - 5), h * 0.38, d * 0.12], [s * (xw - 5), h * 0.68, -d * 0.18], [s * (xw - 5), h - 8, -d * 0.38], [s * (xw - 8), h - 2, -d / 2 + 2]], 1.3);
      k.rod("accent", C, [s * (xw - 4), rB, -d / 2 + rB + 5], [s * (xw - 5), h * 0.5, 0], 1.2);
    }
    k.rod("leather", "#6b4a33", [-xw + 7, h - 1.6, -d / 2 + 1.6], [xw - 7, h - 1.6, -d / 2 + 1.6], 1.7);
    k.rod("accent", C, [-xw, rB, -d / 2 + rB + 5], [xw, rB, -d / 2 + rB + 5], 0.9);
    k.rod("accent", C, [-xw + 4, rF, d / 2 - rF], [xw - 4, rF, d / 2 - rF], 0.9);
    // the shopping basket, the carrycot and its hood
    openBox(k, "cloth", "#3a3d3c", -w * 0.33, w * 0.33, h * 0.2, h * 0.32, -d * 0.22, d * 0.24, 0.8);
    const y = h * 0.48;
    const cx = w * 0.36;
    loft(k, "fabric", C, "y", [{ t: y, c: [0, 0.02 * d], r: [cx * 0.8, d * 0.33] }, { t: y + 4, c: [0, 0.02 * d], r: [cx * 0.94, d * 0.37] }, { t: y + h * 0.18, c: [0, 0.02 * d], r: [cx, d * 0.4] }], { seg: 28, square: 1.6 });
    k.pad("fabric", C, -cx * 0.95, cx * 0.95, y + h * 0.17, y + h * 0.21, 0, d * 0.4, 2);
    k.pad("cloth", "#f1ece2", -cx * 0.86, cx * 0.86, y + h * 0.17, y + h * 0.2, -d * 0.34, 0.5, 1.4);
    // hood: ribs of fabric fanned from the hinge
    for (let i = 0; i < 9; i++) {
      const a0 = Math.PI * (0.5 + (i / 9) * 0.5);
      const a1 = Math.PI * (0.5 + ((i + 1) / 9) * 0.5);
      const R = d * 0.38;
      const H = h * 0.27;
      const at = (a: number, s: number): V3 => [s * cx * 0.98, y + h * 0.19 + Math.sin(a) * H, Math.cos(a) * R];
      k.panel("fabric", C, [at(a0, -1), at(a0, 1), at(a1, 1), at(a1, -1)]);
      k.panel("fabric", C, [at(a1, -1), at(a1, 1), at(a0, 1), at(a0, -1)]);
      for (const s of [-1, 1]) {
        const hinge: V3 = [s * cx * 0.98, y + h * 0.19, 0];
        k.panel("fabric", C, [hinge, at(a0, s), at(a1, s)]);
        k.panel("fabric", C, [hinge, at(a1, s), at(a0, s)]);
      }
      if (i % 3 === 0) k.rod("fabric", C, at(a0, -1), at(a0, 1), 0.8, 0.8, 8);
    }
  },

  bunkBed(k, { w, d, h }) {
    const [x, z] = [w / 2 - 3, d / 2 - 3];
    const decks = [28, h * 0.66];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("main", C, sx * x - 3, sx * x + 3, 0, h, sz * z - 3, sz * z + 3);
    decks.forEach((y, i) => {
      for (const s of [-1, 1]) {
        k.box("main", C, s * x - 1.6, s * x + 1.6, y - 8, y + 5, -z, z);
        k.box("main", C, -x, x, y - 8, y + 5, s * z - 1.6, s * z + 1.6);
        // head and foot boards
        for (const f of i ? [0.55, 0.92] : [0.5, 0.95]) k.box("main", C, -x, x, y + f * 32, y + f * 32 + 6, s * z - 1.4, s * z + 1.4);
      }
      k.box("main", C, -x, x, y - 1, y + 1, -z, z);
      madeBed(k, -x + 2.4, x - 2.4, -z + 2.4, z - 2.4, y + 1);
    });
    // guard rails round the top bunk, open at the ladder
    const top = decks[1];
    for (const f of [15, 28]) {
      k.box("main", C, -x - 1.4, -x + 1.4, top + f, top + f + 5, -z, z);
      k.box("main", C, x - 1.4, x + 1.4, top + f, top + f + 5, -z, z - 46);
    }
    k.box("main", C, x - 1.6, x + 1.6, top + 4, top + 33, z - 49, z - 45);
    for (const q of [z - 40, z - 6]) k.beam("main", C, [x + 3.4, 0, q], [x + 1.8, h - 6, q], 2.6, 5);
    for (let y = 22; y < top; y += 25) k.box("main", C, x + 0.6, x + 3.6, y, y + 3, z - 40, z - 6);
  },

  toyStorage(k, { w, d, h, full }) {
    const t = 2;
    const cols = 3;
    const rows = Math.max(2, Math.round(h / 31));
    const cw = (w - t) / cols;
    const ch = (h - t - 4) / rows;
    k.box("main", C, -w / 2 + t, w / 2 - t, 0, 4, -d / 2 + 2, d / 2 - 4);
    for (let i = 0; i <= cols; i++) k.box("main", C, -w / 2 + i * cw, -w / 2 + i * cw + t, i === 0 || i === cols ? 0 : 4, h, -d / 2, d / 2 - 2);
    for (let r = 0; r <= rows; r++) k.box("main", C, -w / 2, w / 2, 4 + r * ch, 4 + r * ch + t, -d / 2, d / 2 - 2);
    k.box("main", C, -w / 2, w / 2, 0, h, -d / 2, -d / 2 + 0.8);
    const boxes = ["accent", "#f1ede4", "#8fb0b8", "#f1ede4", "accent", "#d98f7a", "#8fa37f", "#f1ede4", "accent"];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x0 = -w / 2 + c * cw + t + 1;
        const x1 = -w / 2 + (c + 1) * cw - 1;
        const y0 = 4 + r * ch + t + 0.2;
        const paint = pick(boxes, r * cols + c);
        const mat = paint === "accent" ? "accent" : "leather";
        const col = mat === "accent" ? C : paint;
        const y1 = y0 + ch * 0.62;
        openBox(k, mat, col, x0, x1, y0, y1, -d / 2 + 3, d / 2 - 1, 0.9);
        k.pad(mat, col, x0 - 0.4, x1 + 0.4, y1 - 2, y1, d / 2 - 2, d / 2, 0.6);
        k.box("cloth", BLACK, (x0 + x1) / 2 - 5, (x0 + x1) / 2 + 5, y1 - 6, y1 - 3.6, d / 2 - 1.02, d / 2 - 0.9);
        if (!full) continue;
        for (let j = 0; j < 5; j++) {
          const at: V3 = [x0 + 5 + (j % 3) * ((x1 - x0 - 10) / 2), y1 - 2 + (j % 2) * 1.6, -d / 2 + 12 + ((j * 7) % 3) * 8];
          if (j % 2) k.ball("leather", pick(TOYS, r + c + j), at, 4.2, 12);
          else k.pad("leather", pick(TOYS, r * 2 + c + j), at[0] - 3.6, at[0] + 3.6, at[1] - 3.6, at[1] + 3.6, at[2] - 3.6, at[2] + 3.6, 0.6, { rot: [0.3 * j, 0.5 * j + 0.2, 0.2] });
        }
      }
  },

  kidsTable(k, { w, d, h }) {
    const tw = w * 0.5;
    const top = h * 0.86;
    k.pad("main", C, -tw / 2, tw / 2, top - 2.6, top, -d / 2, d / 2, 1.2);
    posts(k, "accent", tw / 2 - 7, d / 2 - 7, top - 2.4, 2.1, { splay: 3 });
    for (const s of [-1, 1]) {
      const c = dressKit(1);
      const cw = Math.min(30, w * 0.26);
      const seat = h * 0.52;
      c.pad("main", C, -cw / 2, cw / 2, seat - 2.4, seat, -cw / 2, cw / 2, 1.2);
      posts(c, "accent", cw / 2 - 4, cw / 2 - 4, seat - 2, 1.6, { splay: 2 });
      for (const q of [-1, 1]) c.rod("accent", C, [q * (cw / 2 - 4), seat - 1, -cw / 2 + 2.4], [q * (cw / 2 - 5), h - 4, -cw / 2 + 0.6], 1.1);
      c.pad("main", C, -cw / 2 + 1, cw / 2 - 1, h - 12, h, -cw / 2 - 1, -cw / 2 + 1.4, 1.2);
      k.absorb(c, placeAt(s * (w / 2 - cw / 2 - 1), 0, 0, (-s * Math.PI) / 2));
    }
    // paper and pencils
    k.box("cloth", "#fbfaf5", -14, 8, top, top + 0.15, -12, 6, { rot: [0, 0.2, 0] });
    k.ball("cloth", "#e0b45c", [-6, top + 0.1, -4], [3.4, 0.14, 3.4], 14);
    for (let i = 0; i < 4; i++) k.rod("leather", pick(TOYS, i), [10 + i * 2.2, top + 0.5, -8 + i], [13 + i * 2.2, top + 0.5, 5 + i * 1.4], 0.45, 0.45, 6);
  },

  teepee(k, { w, d, h }) {
    const r = Math.min(w, d) / 2;
    const s = r * 0.7;
    const apex = h * 0.85;
    // four poles crossing above the top
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
    for (const [a, b] of corners) k.rod("cloth", "#c9a27a", [a * r * 0.96, 0, b * r * 0.96], [-a * r * 0.15, h, -b * r * 0.15], 1.3, 1.1, 10);
    const at = (a: number, b: number, y: number, out = 0): V3 => {
      const f = 1 - y / apex;
      return [a * (r * 0.96 * f + 1.4 + out), y, b * (r * 0.96 * f + 1.4 + out)];
    };
    const both = (pts: V3[]) => {
      k.panel("main", C, pts);
      k.panel("main", C, [...pts].reverse());
    };
    const lid = apex * 0.95;
    corners.forEach(([a, b], i) => {
      const [e, f] = corners[(i + 1) % 4];
      if (i !== 0) return both([at(a, b, 1), at(e, f, 1), at(e, f, lid), at(a, b, lid)]);
      // the front: a flap tied back on each side of the opening
      const up = apex * 0.68;
      const zAt = (y: number) => at(1, 1, y)[2];
      both([at(-1, 1, up), at(1, 1, up), at(1, 1, lid), at(-1, 1, lid)]);
      for (const q of [-1, 1]) {
        both([at(q, 1, 1), [q * s * 0.98, 1, zAt(1) + 1], [q * s * 0.72, up * 0.42, zAt(up * 0.42) + 1.5], at(q, 1, up * 0.42)]);
        both([at(q, 1, up * 0.42), [q * s * 0.72, up * 0.42, zAt(up * 0.42) + 1.5], [q * 1, up, zAt(up) + 0.4], at(q, 1, up)]);
        k.pad("accent", C, q * s * 0.78 - 5, q * s * 0.78 + 5, up * 0.4, up * 0.45, zAt(up * 0.42) - 0.6, zAt(up * 0.42) + 2.6, 1);
      }
    });
    // bunting across the front, and a cushion inside
    for (let i = 0; i < 6; i++) {
      const f = (i - 2.5) / 2.5;
      const y = apex * 0.72 - (1 - f * f) * 4;
      const z = at(1, 1, y)[2] + 1.4;
      slab(k, i % 2 ? "accent" : "cloth", i % 2 ? C : "#8fb0b8", [[-3, 0], [3, 0], [0, -7]], 0.4, placeAt(f * r * 0.24, y, z));
    }
    k.pad("accent", C, -r * 0.62, r * 0.62, 0, 9, -r * 0.62, r * 0.62, 4);
    k.pad("cloth", "#8fb0b8", -r * 0.4, r * 0.06, 9, 26, -r * 0.5, -r * 0.3, 5, { rot: [-0.25, 0.2, 0] });
  },

  rockingHorse(k, { w, d, h }) {
    const x = w / 2 - 2;
    for (const s of [-1, 1]) {
      tube(k, "accent", C, [[s * x, 11, -d / 2 + 1], [s * x, 4, -d * 0.27], [s * x, 1.7, 0], [s * x, 4, d * 0.27], [s * x, 11, d / 2 - 1]], 1.7, { seg: 30 });
      for (const q of [-1, 1]) k.rod("main", C, [s * (x - 0.6), 5, q * d * 0.27], [s * w * 0.17, h * 0.42, q * d * 0.17], 2, 3.4, 12);
    }
    for (const q of [-1, 1]) k.box("accent", C, -x, x, 4, 6, q * d * 0.27 - 3, q * d * 0.27 + 3);
    const y = h * 0.5;
    const ring = (t: number, cy: number, rx: number, ry: number) => ({ t: t * d, c: [0, cy] as [number, number], r: [rx * w, ry * h] as [number, number] });
    // body, then neck, then head
    loft(k, "main", C, "z", [ring(-0.27, y, 0.07, 0.05), ring(-0.24, y, 0.2, 0.11), ring(-0.12, y - 0.4, 0.25, 0.13), ring(0.04, y - 1, 0.23, 0.12), ring(0.16, y, 0.23, 0.13), ring(0.24, y + 1, 0.16, 0.1), ring(0.26, y + 1, 0.06, 0.05)], { seg: 22 });
    loft(k, "main", C, "y", [{ t: y, c: [0, d * 0.17], r: [w * 0.17, d * 0.09] }, { t: h * 0.68, c: [0, d * 0.23], r: [w * 0.14, d * 0.075] }, { t: h * 0.84, c: [0, d * 0.28], r: [w * 0.11, d * 0.062] }, { t: h * 0.93, c: [0, d * 0.29], r: [w * 0.08, d * 0.04] }], { seg: 18 });
    k.ball("main", C, [0, h * 0.83, d * 0.34], [w * 0.13, h * 0.075, d * 0.12], 16, { rot: [0.5, 0, 0] });
    k.ball("main", C, [0, h * 0.765, d * 0.415], [w * 0.1, h * 0.05, d * 0.05], 14);
    for (const s of [-1, 1]) {
      k.rod("main", C, [s * w * 0.07, h * 0.89, d * 0.28], [s * w * 0.1, h * 0.985, d * 0.27], 1.5, 0.3, 8);
      k.ball("cloth", BLACK, [s * w * 0.12, h * 0.85, d * 0.35], 0.9, 8);
    }
    // mane, tail, saddle and the bar to hold
    for (let i = 0; i < 9; i++) k.ball("accent", C, [0, h * (0.95 - i * 0.048), d * (0.262 - i * 0.017)], [2.1, 3, 2.7], 10);
    tube(k, "accent", C, [[0, y + 3, -d * 0.26], [0, y + 3, -d * 0.33], [0, y - 5, -d * 0.36], [0, y - 13, -d * 0.35]], 2.1);
    loft(k, "accent", C, "z", [ring(-0.13, y + h * 0.055, 0.265, 0.1), ring(-0.1, y + h * 0.045, 0.28, 0.105), ring(0.05, y + h * 0.035, 0.265, 0.1), ring(0.08, y + h * 0.045, 0.25, 0.105)], { seg: 22 });
    k.rod("accent", C, [-w * 0.42, h * 0.76, d * 0.24], [w * 0.42, h * 0.76, d * 0.24], 1.2);
  },

  dollsHouse(k, { w, d, h }) {
    // open at the front, with four rooms and an attic
    const t = 1.2;
    const eaves = h * 0.68;
    const x = w / 2 - 3;
    const back = -d / 2 + 1.5;
    const zF = d / 2 - 2;
    k.box("accent", C, -w / 2, w / 2, 0, 2, -d / 2, d / 2);
    for (const s of [-1, 1]) k.box("main", C, s * x, s * (x - t), 2, eaves, back, zF);
    k.box("main", C, -x, x, 2, eaves, back, back + t);
    k.box("main", C, -0.6, 0.6, 2, eaves, back, zF - 1);
    for (const y of [2 + (eaves - 2) / 2, eaves]) k.box("main", C, -x, x, y - t, y, back, zF);
    slab(k, "main", C, [[-x, eaves], [x, eaves], [0, h - 3]], t, placeAt(0, 0, back));
    for (const s of [-1, 1]) k.beam("accent", C, [s * (w / 2 - 0.6), eaves - 1.6, 0], [-s * 0.4, h - 1, 0], 1.6, d - 1);
    k.box("main", C, w * 0.2, w * 0.31, h * 0.72, h * 0.98, -d * 0.2, d * 0.02);
    // wallpaper, a bed, a table, a sofa and a lamp
    const mid = 2 + (eaves - 2) / 2;
    const papers = ["#c9d6d3", "#efe0c2", "#d8c3d6", "#c7d3b4"];
    [[-1, 2, mid], [1, 2, mid], [-1, mid, eaves], [1, mid, eaves]].forEach(([s, y0, y1], i) => k.box("cloth", papers[i], s * 0.6, s * (x - t), y0, y1 - t, back + t, back + t + 0.15));
    k.pad("cloth", "#5d8aa8", -x + 4, -6, 5, 9, -3, 5, 1);
    k.pad("cloth", "#5d8aa8", -x + 4, -6, 5, 13, -7, -3, 1);
    k.drum("leather", "#8a6a4c", [x * 0.5, 10, 0], 6, 0.8, 20);
    k.rod("leather", "#8a6a4c", [x * 0.5, 2, 0], [x * 0.5, 10, 0], 1);
    k.box("leather", "#8a6a4c", -x + 4, -8, mid, mid + 3, -8, 8);
    k.pad("cloth", "#efe6d6", -x + 4, -8, mid + 3, mid + 6, -8, 8, 1);
    k.pad("cloth", "#d98f7a", -x + 14, -8, mid + 4, mid + 6.6, -8.2, 8.2, 1);
    k.box("leather", "#efe9dc", 6, 18, mid, mid + 12, -9, -4);
    k.rod("cloth", "#e0b45c", [22, mid, 0], [22, mid + 9, 0], 0.4);
    k.rod("cloth", "#e0b45c", [22, mid + 8, 0], [22, mid + 13, 0], 3, 1.8, 14);
    bear(k, 0, eaves, 0, h * 0.14);
  },

  treadmill(k, { w, d, h }) {
    const zB = -d / 2;
    const deck = 19;
    // the belt between its side rails, and the motor cover at the back
    k.pad("main", C, -w / 2 + 7, w / 2 - 7, 5, deck - 1, zB + 8, d / 2, 2);
    k.box("cloth", "#3f4143", -w / 2 + 17, w / 2 - 17, deck - 1, deck + 0.3, zB + 38, d / 2 - 2);
    for (const s of [-1, 1]) {
      k.pad("metal", C, s > 0 ? w / 2 - 17 : -w / 2 + 7, s > 0 ? w / 2 - 7 : -w / 2 + 17, deck - 3, deck + 0.8, zB + 36, d / 2 - 1, 1);
      k.beam("main", C, [s * (w / 2 - 4), 0.5, zB + 14], [s * (w / 2 - 4), h * 0.79, zB + 24], 6, 9);
      k.box("main", C, s * (w / 2 - 7), (s * w) / 2, 0, 5, zB + 2, zB + 62);
      // handrails reaching towards the runner
      tube(k, "metal", C, [[s * (w / 2 - 4), h * 0.74, zB + 22], [s * (w / 2 - 4), h * 0.735, zB + 42], [s * (w / 2 - 4), h * 0.7, zB + 66]], 1.9);
      k.rod("cloth", BLACK, [s * (w / 2 - 4), h * 0.734, zB + 44], [s * (w / 2 - 4), h * 0.704, zB + 65], 2.3);
    }
    k.pad("main", C, -w / 2 + 9, w / 2 - 9, 5, deck + 8, zB + 8, zB + 38, 5);
    k.pad("main", C, -w / 2, w / 2, h * 0.74, h * 0.8, zB + 16, zB + 40, 2.4, { rot: [0.2, 0, 0] });
    for (const s of [-1, 1]) k.drum("cloth", "#191a1b", [s * w * 0.33, h * 0.79, zB + 28], 4.4, 1, 20);
    k.box("ember", "#c23a24", -3, 3, h * 0.785, h * 0.8, zB + 36, zB + 38.6);
    screen(k, w * 0.33, h * 0.8, h, zB + 16, 0.18);
  },

  exerciseBike(k, { w, d, h }) {
    // the handlebars at the back (-Z), so the rider faces the wall
    const zF = -d / 2;
    for (const z of [zF + 6, d / 2 - 6]) k.pad("main", C, -w / 2, w / 2, 1, 7, z - 4, z + 4, 2.6);
    k.beam("main", C, [0, 6, zF + 6], [0, 12, d / 2 - 6], 7, 7);
    // flywheel and its guard
    const r = 23;
    const wz = zF + 32;
    k.rod("accent", C, [-1.6, r + 9, wz], [1.6, r + 9, wz], r, r, 36);
    k.rod("shiny", STEEL, [-1.9, r + 9, wz], [1.9, r + 9, wz], r * 0.8, r * 0.8, 36);
    k.rod("main", C, [-2.4, r + 9, wz], [2.4, r + 9, wz], 5, 5, 20);
    for (const s of [-1, 1]) k.beam("main", C, [s * 4.6, 7, wz - 14], [s * 4.6, h * 0.55, wz + 4], 2, 6);
    k.beam("main", C, [0, h * 0.52, wz + 2], [0, h * 0.85, wz - 14], 7, 7);
    k.beam("main", C, [0, 30, wz + 8], [0, 40, d * 0.24], 7, 8);
    k.pad("main", C, 3, 8, 18, 40, wz, d * 0.18, 2.4);
    // cranks and pedals
    const cz = d * 0.1;
    k.rod("shiny", STEEL, [-11, 30, cz], [11, 30, cz], 2, 2, 14);
    for (const s of [-1, 1]) {
      k.beam("shiny", STEEL, [s * 10, 30, cz], [s * 10, 30 + s * 11, cz + s * 13], 2, 3.4);
      k.pad("cloth", BLACK, s > 0 ? 11 : -21, s > 0 ? 21 : -11, 28.5 + s * 11, 32 + s * 11, cz + s * 13 - 5, cz + s * 13 + 5, 1);
    }
    // seat post and saddle
    k.beam("main", C, [0, 10, d * 0.2], [0, h * 0.62, d * 0.3], 6, 6);
    k.rod("shiny", STEEL, [0, h * 0.6, d * 0.295], [0, h * 0.72, d * 0.32], 2, 2, 14);
    loft(k, "cloth", "#1f2021", "z", [{ t: d * 0.13, c: [0, h * 0.735], r: [2, 2] }, { t: d * 0.18, c: [0, h * 0.74], r: [3, 3] }, { t: d * 0.3, c: [0, h * 0.745], r: [7, 3.6] }, { t: d * 0.38, c: [0, h * 0.755], r: [12, 4.2] }, { t: d * 0.41, c: [0, h * 0.755], r: [9, 3] }], { seg: 20 });
    // handlebars and a screen
    const hy = h * 0.86;
    const hz = wz - 14;
    k.rod("cloth", "#1f2021", [-w * 0.42, hy, hz], [w * 0.42, hy, hz], 1.7);
    for (const s of [-1, 1]) tube(k, "cloth", "#1f2021", [[s * w * 0.42, hy, hz], [s * w * 0.42, hy + 2, hz + 9], [s * w * 0.4, hy + 7, hz + 18]], 1.7);
    screen(k, 16, hy + 3, h, hz - 3, 0.2);
  },

  dumbbellRack(k, { w, d, h }) {
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 3);
      k.pad("main", C, x - 3, x + 3, 0, 4, -d / 2, d / 2, 1.2);
      k.beam("main", C, [x, 3, -d * 0.02], [x, h - 6, -d * 0.22], 5, 7);
    }
    const tiers = 3;
    for (let t = 0; t < tiers; t++) {
      const y = 17 + (t * (h - 26)) / (tiers - 1);
      const z = d * 0.12 - t * d * 0.13;
      for (const q of [-1, 1]) k.beam("main", C, [-w / 2 + 2, y - 3 + (q < 0 ? 1.4 : -1.4), z + q * 7], [w / 2 - 2, y - 3 + (q < 0 ? 1.4 : -1.4), z + q * 7], 1.4, 4);
      const n = Math.max(3, Math.round(w / (14 + (tiers - 1 - t) * 3)));
      const r = 7.6 - t * 1.5;
      for (let i = 0; i < n; i++) dumbbell(k, -w / 2 + 6 + ((i + 0.5) * (w - 12)) / n, y + r * 0.7, z, r, 27 - t * 3);
    }
  },

  gymBall(k, { w, d, h }) {
    k.ball("main", C, [0, h / 2, 0], [w / 2, h / 2, d / 2], 40);
    for (let i = -3; i <= 3; i++) {
      const f = i * 0.13;
      const r = Math.sqrt(1 - f * f * 4) / 2;
      const g = new THREE.TorusGeometry(1, 0.012, 6, 48);
      g.rotateX(Math.PI / 2);
      g.scale(w * r, h * 0.8, d * r);
      g.translate(0, h / 2 + f * h, 0);
      g.computeVertexNormals();
      k.add("main", C, g);
    }
  },

  dogBed(k, { w, d, h }) {
    k.pad("fabric", C, -w / 2 + 15, w / 2 - 15, 0, h * 0.35, -d / 2 + 15, d / 2 - 15, 3);
    // the bolster: along the back and sides, dipping at the front
    const r = h * 0.34;
    const [x, z] = [w / 2 - r, d / 2 - r];
    const pts: V3[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const f = s > 0.72 && Math.abs(c) < 0.68 ? 0.4 : 0;
      pts.push([Math.sign(c) * Math.pow(Math.abs(c), 0.55) * x, h - r - f * h * 0.3, Math.sign(s) * Math.pow(Math.abs(s), 0.55) * z]);
    }
    tube(k, "fabric", C, pts, r, { closed: true, seg: 84 });
    k.pad("accent", C, -w / 2 + r * 1.6, w / 2 - r * 1.6, h * 0.2, h * 0.52, -d / 2 + r * 1.6, d / 2 - r * 1.4, 4);
    // a bone
    const y = h * 0.52 + 1.4;
    k.rod("leather", "#f1e8d6", [w * 0.06, y, d * 0.06], [w * 0.2, y, d * 0.13], 1.3);
    for (const [bx, bz] of [[0.06, 0.06], [0.2, 0.13]]) for (const s of [-1, 1]) k.ball("leather", "#f1e8d6", [w * bx + s * 0.8, y, d * bz - s * 1.6], 1.8, 10);
  },

  catTree(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, 5, -d / 2, d / 2, 1.6);
    const post = (x: number, z: number, y0: number, y1: number) => {
      k.rod("accent", C, [x, y0, z], [x, y1, z], 4, 4, 18);
      for (let y = y0 + 2; y < y1 - 1; y += 2.6) k.ring("accent", C, [x, y, z], 4, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 18, tubeSeg: 5 });
    };
    const x = w / 2 - 10;
    const z = d / 2 - 11;
    // a house at the bottom, a deck, and a bed at the top
    const box = h * 0.3;
    k.pad("main", C, -w / 2 + 2, w * 0.14, 5, box, -d / 2 + 2, d / 2 - 6, 2);
    k.rod("cloth", "#2a2622", [-w * 0.17, 5 + (box - 5) * 0.48, d / 2 - 6.3], [-w * 0.17, 5 + (box - 5) * 0.48, d / 2 - 5.8], 9.6, 9.6, 26);
    k.ring("cloth", "#efe6d6", [-w * 0.17, 5 + (box - 5) * 0.48, d / 2 - 5.8], 9.8, 0.9, { seg: 28 });
    post(x, z - 2, 5, h * 0.52);
    post(x, -z, 5, h * 0.52);
    post(-x, -z + 2, box, h * 0.7);
    k.pad("main", C, -w * 0.06, w / 2, h * 0.52, h * 0.52 + 4, -d / 2, d / 2 - 4, 1.6);
    post(x - 3, -z + 4, h * 0.52 + 4, h * 0.88);
    k.pad("main", C, -w / 2, -w * 0.02, h * 0.7, h * 0.7 + 4, -d / 2, d * 0.16, 1.6);
    k.turned("main", C, [x - 6, h * 0.88, -z + 6], [[0, 0], [14, 0], [16, 3], [16.4, h * 0.11], [14.6, h * 0.12], [13, 4], [0, 3.4]], 30);
    k.ball("cloth", "#efe6d6", [x - 6, h * 0.88 + 4, -z + 6], [12, 2.6, 12], 20);
    // a ramp of rungs and a toy mouse on a string
    k.rod("cloth", "#8d8478", [w * 0.06, h * 0.52, d / 2 - 7], [w * 0.06, h * 0.36, d / 2 - 7], 0.2, 0.2, 5);
    k.ball("cloth", "#8fb0b8", [w * 0.06, h * 0.345, d / 2 - 7], [2.2, 2.8, 2.2], 12);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
