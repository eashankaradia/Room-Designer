"use client";

import * as THREE from "three";
import type { DecorKind } from "@/lib/types";
import { dressKit, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, pick, tube, type Recipe } from "./parts";

/** Small things for a garage shelf or a workbench. Same rules as buildSmall.ts. */
type SmallRecipe = (k: DressKit, s: Omit<Parameters<Recipe>[1], "full">) => void;

const RUBBER = "#232425";
const side = Math.PI / 2;

/** A plastic bottle with a cap and a label, standing on `at`. */
function jug(k: DressKit, at: V3, w: number, d: number, h: number, mat: "main" | "accent" | "leather", color = C) {
  k.pad(mat, color, at[0] - w / 2, at[0] + w / 2, at[1], at[1] + h * 0.82, at[2] - d / 2, at[2] + d / 2, Math.min(w, d) * 0.2);
  k.drum("cloth", BLACK, [at[0] - w * 0.2, at[1] + h * 0.8, at[2]], d * 0.2, h * 0.2, 14);
  k.box("cloth", "#f3f1ea", at[0] - w * 0.34, at[0] + w * 0.34, at[1] + h * 0.16, at[1] + h * 0.56, at[2] + d / 2, at[2] + d / 2 + 0.15);
}

export const GARAGE_SMALL = {
  toolBox(k, { w, d, h }) {
    const y = h * 0.62;
    k.pad("main", C, -w / 2, w / 2, 0, y, -d / 2, d / 2 - 1, 1.2);
    k.pad("main", C, -w / 2, w / 2, y + 0.3, h * 0.82, -d / 2, d / 2 - 1, 1.6);
    for (const q of [-1, 1]) {
      k.box("shiny", STEEL, q * w * 0.3 - 1.8, q * w * 0.3 + 1.8, y - 4, y + 2.4, d / 2 - 1, d / 2);
      k.beam("accent", C, [q * w * 0.24, h * 0.8, 0], [q * w * 0.2, h - 1.4, 0], 2, 2.4);
    }
    k.rod("accent", C, [-w * 0.21, h - 1.4, 0], [w * 0.21, h - 1.4, 0], 1.4, 1.4, 14);
  },

  cordlessDrill(k, { w, d, h }) {
    // nose to the front, standing on its battery
    const x = w / 2;
    k.pad("accent", C, -x, x, 0, h * 0.24, -d * 0.36, d * 0.2, 1);
    k.pad("accent", C, -x * 0.55, x * 0.55, h * 0.2, h * 0.68, -d * 0.24, d * 0.06, 1.4, { rot: [0.12, 0, 0] });
    k.pad("main", C, -x * 0.8, x * 0.8, h * 0.62, h, -d / 2, d * 0.14, 2.2);
    k.rod("accent", C, [0, h * 0.81, d * 0.12], [0, h * 0.81, d * 0.3], x * 0.72, x * 0.5, 18);
    k.rod("shiny", STEEL, [0, h * 0.81, d * 0.3], [0, h * 0.81, d / 2], 0.4, 0.3, 8);
    k.box("leather", "#c0392b", -x * 0.3, x * 0.3, h * 0.54, h * 0.62, d * 0.03, d * 0.1);
  },

  benchVice(k, { w, d, h }) {
    const x = w / 2;
    k.drum("main", C, [0, 0, -d * 0.12], x * 0.86, h * 0.14, 26);
    k.pad("main", C, -x * 0.62, x * 0.62, h * 0.12, h * 0.5, -d * 0.32, d * 0.1, 1.6);
    k.pad("main", C, -x * 0.86, x * 0.86, h * 0.46, h * 0.92, -d * 0.3, -d * 0.06, 1.2);
    k.pad("main", C, -x * 0.86, x * 0.86, h * 0.4, h * 0.92, d * 0.06, d * 0.26, 1.2);
    k.box("main", C, -x * 0.4, x * 0.4, h * 0.26, h * 0.46, -d * 0.5, d * 0.26);
    for (const z of [-d * 0.06, d * 0.05]) k.box("accent", C, -x * 0.88, x * 0.88, h * 0.76, h * 0.94, z, z + 0.6);
    k.box("accent", C, -x * 0.5, x * 0.5, h * 0.9, h, -d * 0.3, -d * 0.14);
    k.rod("accent", C, [0, h * 0.36, d * 0.24], [0, h * 0.36, d * 0.47], 1.5, 1.5, 14);
    k.rod("accent", C, [-x * 0.9, h * 0.36, d * 0.45], [x * 0.9, h * 0.36, d * 0.45], 0.6, 0.6, 10);
    for (const q of [-1, 1]) k.ball("accent", C, [q * x * 0.92, h * 0.36, d * 0.45], 1, 10);
  },

  benchGrinder(k, { w, d, h }) {
    k.pad("cloth", BLACK, -w * 0.2, w * 0.2, 0, h * 0.14, -d * 0.4, d * 0.4, 1);
    k.box("main", C, -w * 0.13, w * 0.13, h * 0.12, h * 0.4, -d * 0.24, d * 0.24);
    k.rod("main", C, [-w * 0.24, h * 0.58, 0], [w * 0.24, h * 0.58, 0], h * 0.28, h * 0.28, 28);
    for (const q of [-1, 1]) {
      k.rod("shiny", STEEL, [q * w * 0.24, h * 0.58, 0], [q * w * 0.5, h * 0.58, 0], 0.8, 0.8, 10);
      k.rod("accent", C, [q * w * 0.32, h * 0.58, 0], [q * w * 0.42, h * 0.58, 0], h * 0.38, h * 0.38, 32);
      k.rod("main", C, [q * w * 0.29, h * 0.6, -1.4], [q * w * 0.45, h * 0.6, -1.4], h * 0.4, h * 0.4, 32);
      k.box("shiny", STEEL, q * w * 0.37 - 3, q * w * 0.37 + 3, h * 0.48, h * 0.52, d * 0.3, d * 0.5);
      k.box("glass", "#dfe8ea", q * w * 0.37 - 3.4, q * w * 0.37 + 3.4, h * 0.74, h, d * 0.34, d * 0.36);
    }
    k.rod("leather", "#4b9a58", [0, h * 0.24, d * 0.24], [0, h * 0.24, d * 0.3], 1.4, 1.4, 12);
  },

  screwOrganiser(k, { w, d, h }) {
    k.box("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 2);
    const cols = 5;
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const big = r === 0;
      const n = big ? 2 : cols;
      const y0 = 1 + (r * (h - 2)) / rows;
      const y1 = 1 + ((r + 1) * (h - 2)) / rows;
      for (let c = 0; c < n; c++) {
        const x0 = -w / 2 + 1 + (c * (w - 2)) / n;
        const x1 = -w / 2 + 1 + ((c + 1) * (w - 2)) / n;
        k.box("cloth", pick(["#b9bcbe", "#c9a24a", "#8d9296", "#a5713f", "#d8d3c8"], c * 3 + r * 2), x0 + 0.6, x1 - 0.6, y0 + 0.4, y0 + (y1 - y0) * 0.6, d / 2 - 2, d / 2 - 1.2);
        k.box("glass", "#e6eef0", x0 + 0.3, x1 - 0.3, y0 + 0.3, y1 - 0.3, d / 2 - 1, d / 2 - 0.6);
        k.box("accent", C, (x0 + x1) / 2 - 1.4, (x0 + x1) / 2 + 1.4, y0 + (y1 - y0) * 0.6, y0 + (y1 - y0) * 0.8, d / 2 - 0.8, d / 2);
      }
    }
  },

  paintTins(k, { w, d, h }) {
    const tin = (x: number, y: number, z: number, r: number, th: number, band: "main" | "accent") => {
      k.drum("shiny", "#c9cdd0", [x, y, z], r, th, 26);
      k.drum(band, C, [x, y + th * 0.12, z], r + 0.15, th * 0.7, 26);
      k.ring("shiny", STEEL, [x, y + th, z], r - 0.5, 0.5, { rot: [side, 0, 0], seg: 26, tubeSeg: 6 });
      k.ring("shiny", STEEL, [x, y + th * 0.62, z + 0.6], r + 0.1, 0.18, { rot: [0.9, 0, 0], arc: Math.PI, seg: 20, tubeSeg: 5 });
    };
    const r = Math.min(w * 0.24, d * 0.46);
    tin(-w / 2 + r, 0, -d / 2 + r, r, h * 0.52, "main");
    tin(w / 2 - r, 0, -d / 2 + r, r, h * 0.52, "accent");
    tin(-w / 2 + r * 1.1, h * 0.54, -d / 2 + r, r * 0.74, h * 0.38, "accent");
    // a brush across the other tin, a drip of paint down it
    const y = h * 0.56;
    const [bx, bz] = [w / 2 - r, -d / 2 + r];
    k.box("cloth", "#c99a5f", bx - 1.3, bx + 1.3, y, y + 1, bz - 2, bz + 9);
    k.box("shiny", STEEL, bx - 2.6, bx + 2.6, y - 0.1, y + 1.2, bz - 5, bz - 2);
    k.box("accent", C, bx - 2.4, bx + 2.4, y, y + 1.1, bz - 9, bz - 5);
    k.pad("accent", C, bx - 1.4, bx + 0.6, h * 0.3, h * 0.52, bz + r - 0.3, bz + r + 0.4, 0.3);
    k.drum("cloth", "#8d8a83", [-w / 2 + r * 1.1, h * 0.92, -d / 2 + r], r * 0.5, h * 0.08, 18);
  },

  sprayCans(k, { w, d, h }) {
    const r = Math.min(w / 8.4, d / 4.4);
    const can = (x: number, z: number, i: number) => {
      const mats = [["main", C], ["accent", C], ["leather", "#e9e6df"], ["leather", "#4b7a4f"], ["leather", "#d9a02b"]] as const;
      const [mat, color] = mats[i % mats.length];
      k.turned("shiny", "#c9cdd0", [x, 0, z], [[0, 0], [r, 0], [r, h * 0.76], [r * 0.6, h * 0.84], [0, h * 0.84]], 20);
      k.drum(mat, color, [x, h * 0.06, z], r + 0.08, h * 0.66, 20);
      k.drum(mat, color, [x, h * 0.8, z], r * 0.82, h * 0.2 - (i % 2) * 0.6, 18);
    };
    for (let i = 0; i < 4; i++) can(-w / 2 + r + (i * (w - 2 * r)) / 3, -d / 2 + r, i);
    for (let i = 0; i < 3; i++) can(-w / 2 + r * 2.1 + (i * (w - 4.2 * r)) / 2, d / 2 - r, i + 3);
  },

  motorOil(k, { w, d, h }) {
    jug(k, [-w * 0.33, 0, 0], w * 0.32, d, h, "main");
    jug(k, [w * 0.02, 0, d * 0.05], w * 0.3, d * 0.8, h * 0.84, "accent");
    jug(k, [w * 0.35, 0, 0], w * 0.28, d * 0.7, h * 0.7, "leather", "#cfe0ea");
  },

  petrolCan(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h * 0.78, -d / 2, d / 2, 2.4);
    for (const q of [-1, 1]) for (const s of [-1, 1]) k.beam("main", C, [-w * 0.32 * s, h * 0.18, q * (d / 2)], [w * 0.32 * s, h * 0.6, q * (d / 2)], 1.6, 0.8);
    for (const x of [-w * 0.32, w * 0.1]) k.box("main", C, x - 1, x + 1, h * 0.76, h * 0.92, -2, 2);
    k.pad("main", C, -w * 0.38, w * 0.16, h * 0.88, h * 0.96, -2, 2, 1);
    k.rod("accent", C, [w * 0.3, h * 0.74, 0], [w * 0.36, h * 0.84, 0], 2.8, 2.6, 16);
    k.rod("accent", C, [w * 0.36, h * 0.84, 0], [w * 0.5, h, 0], 1.4, 1, 12);
  },

  carBattery(k, { w, d, h }) {
    const bw = w * 0.52;
    const x0 = -w / 2;
    k.pad("main", C, x0, x0 + bw, 0, h * 0.82, -d / 2, d / 2 - 1, 0.8);
    k.box("cloth", "#e0b02c", x0 + 3, x0 + bw - 3, h * 0.22, h * 0.6, d / 2 - 1, d / 2 - 0.8);
    for (const [q, color] of [[0.2, "#c0392b"], [0.8, "#2b2d2f"]] as const) {
      k.drum("shiny", "#b9bcbe", [x0 + bw * q, h * 0.82, -d * 0.24], 1.1, h * 0.09, 12);
      k.pad("leather", color, x0 + bw * q - 1.6, x0 + bw * q + 1.6, h * 0.86, h, -d * 0.4, d * 0.02, 0.8);
    }
    // the charger and its leads
    const cx = w * 0.3;
    k.pad("accent", C, cx - w * 0.17, w / 2, 0, h * 0.56, -d * 0.36, d * 0.36, 1.6);
    k.pad("cloth", "#26282a", cx - w * 0.1, cx + w * 0.12, h * 0.2, h * 0.44, d * 0.35, d * 0.38, 0.3);
    k.box("glow", "#ffffff", cx - w * 0.07, cx - w * 0.02, h * 0.28, h * 0.36, d * 0.38, d * 0.385);
    tube(k, "leather", "#c0392b", [[x0 + bw * 0.2, h * 0.94, -d * 0.1], [x0 + bw * 0.6, h * 0.86, d * 0.2], [x0 + bw + 2, h * 0.3, d * 0.3], [cx - w * 0.16, h * 0.3, d * 0.1]], 0.5, { seg: 28 });
    tube(k, "leather", RUBBER, [[x0 + bw * 0.8, h * 0.94, -d * 0.1], [x0 + bw + 1, h * 0.7, 0], [cx - w * 0.16, h * 0.3, -d * 0.1]], 0.5, { seg: 24 });
  },

  extensionReel(k, { w, d, h }) {
    const r = w * 0.46;
    const cy = r + 2;
    for (const q of [-1, 1]) {
      const z = q * (d * 0.36);
      tube(k, "accent", C, [[-w * 0.46, 0.8, z], [-w * 0.3, h * 0.55, z], [-w * 0.16, h - 1.4, z], [w * 0.16, h - 1.4, z], [w * 0.3, h * 0.55, z], [w * 0.46, 0.8, z]], 0.8, { seg: 40 });
      k.rod("main", C, [0, cy, q * d * 0.24], [0, cy, q * d * 0.3], r, r, 32);
    }
    k.rod("accent", C, [0, cy, -d * 0.4], [0, cy, d * 0.4], 1.6, 1.6, 12);
    for (let i = 0; i < 5; i++) k.ring("leather", "#e8e4da", [0, cy, -d * 0.18 + i * d * 0.09], r * 0.82, d * 0.05, { seg: 32, tubeSeg: 6 });
    k.rod("accent", C, [-w * 0.18, h - 1.4, 0], [w * 0.18, h - 1.4, 0], 1.4, 1.4, 12);
    for (const q of [-1, 1]) k.rod("accent", C, [q * w * 0.16, h - 1.4, -d * 0.36], [q * w * 0.16, h - 1.4, d * 0.36], 0.8, 0.8, 10);
    // the sockets on its face
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      k.pad("cloth", "#f3f1ea", Math.cos(a) * r * 0.5 - 2.4, Math.cos(a) * r * 0.5 + 2.4, cy + Math.sin(a) * r * 0.5 - 2.4, cy + Math.sin(a) * r * 0.5 + 2.4, d * 0.3, d * 0.36, 0.5);
    }
  },

  workRadio(k, { w, d, h }) {
    const y = h * 0.8;
    k.pad("main", C, -w * 0.44, w * 0.44, h * 0.07, y, -d * 0.4, d * 0.4, 2);
    for (const q of [-1, 1]) {
      for (const z of [-1, 1]) k.rod("accent", C, [q * w * 0.46, 1, z * d * 0.42], [q * w * 0.46, h * 0.86, z * d * 0.42], 1.2, 1.2, 12);
      k.rod("accent", C, [q * w * 0.46, h * 0.86, -d * 0.46], [q * w * 0.46, h * 0.86, d * 0.46], 1.2, 1.2, 12);
      k.rod("cloth", "#141516", [q * w * 0.27, h * 0.36, d * 0.39], [q * w * 0.27, h * 0.36, d * 0.42], w * 0.13, w * 0.13, 26);
      k.rod("leather", "#4a4d50", [q * w * 0.27, h * 0.36, d * 0.42], [q * w * 0.27, h * 0.36, d * 0.44], w * 0.045, w * 0.045, 18);
    }
    k.rod("accent", C, [-w * 0.47, h * 0.9, 0], [w * 0.47, h * 0.9, 0], 1.3, 1.3, 12);
    k.pad("glow", "#ffffff", -w * 0.16, w * 0.16, h * 0.6, h * 0.72, d * 0.39, d * 0.41, 0.3);
    for (const q of [-1, 1]) k.rod("accent", C, [q * w * 0.3, h * 0.66, d * 0.39], [q * w * 0.3, h * 0.66, d * 0.46], 1.8, 1.8, 16);
    k.rod("cloth", RUBBER, [w * 0.36, y, -d * 0.3], [w * 0.3, h, -d * 0.3], 0.5, 0.4, 8);
  },

  storageBox(k, { w, d, h }) {
    const y = h * 0.86;
    for (let i = 0; i < 2; i++) k.pad("main", C, -w * (0.44 + i * 0.02), w * (0.44 + i * 0.02), i * y * 0.5, y * (0.52 + i * 0.48), -d * (0.43 + i * 0.03), d * (0.43 + i * 0.03), 2.4);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) for (const q of [-1, 1]) k.box("main", C, x * w - 1, x * w + 1, 2, y - 2, q * d * 0.47 - 0.6, q * d * 0.47 + 0.6);
    k.pad("accent", C, -w / 2, w / 2, y, h, -d / 2, d / 2, 1.6);
    k.pad("accent", C, -w * 0.4, w * 0.4, h - 1.6, h + 0.4, -d * 0.36, d * 0.36, 0.8);
    for (const q of [-1, 1]) k.pad("cloth", BLACK, q * w * 0.49 - 1.2, q * w * 0.49 + 1.2, y - 4, y + 2, -5, 5, 0.8);
  },

  washBucket(k, { w, d, h }) {
    const r = Math.min(w, d) / 2 - 0.6;
    const top = h * 0.76;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.76, 0], [r, top], [r * 0.95, top], [r * 0.73, 1], [0, 1]], 32);
    k.ring("main", C, [0, top, 0], r - 0.1, 0.7, { rot: [side, 0, 0], seg: 34 });
    k.drum("cloth", "#dfeaf0", [0, top * 0.8, 0], r * 0.92, 0.6, 30);
    for (let i = 0; i < 12; i++) k.ball("cloth", "#f4f8fa", [Math.cos(i * 2.4) * r * 0.24 * Math.sqrt(i), top * 0.84, Math.sin(i * 2.4) * r * 0.24 * Math.sqrt(i)], 2.4 - (i % 3) * 0.4, 8);
    tube(k, "shiny", STEEL, [[-r, top - 1, 0], [-r * 0.8, h * 0.9, -r * 0.2], [0, h - 0.4, -r * 0.3], [r * 0.8, h * 0.9, -r * 0.2], [r, top - 1, 0]], 0.35, { seg: 30 });
    k.pad("accent", C, -r * 0.1, r * 0.72, top - 1, top + 5, r * 0.2, r * 0.86, 2.2, { rot: [0.3, 0.2, 0.1] });
  },

  bikeHelmet(k, { w, d, h }) {
    k.ball("main", C, [0, h * 0.2, 0], [w / 2, h * 0.8, d / 2], 28, { half: true });
    k.ball("accent", C, [0, h * 0.2, 0], [w * 0.47, h * 0.1, d * 0.47], 24);
    for (const q of [-0.3, 0, 0.3]) {
      const lift = Math.sqrt(1 - (q * 2) ** 2);
      for (const z of [-0.24, 0.02, 0.27]) k.pad("accent", C, q * w - w * 0.055, q * w + w * 0.055, h * (0.2 + 0.8 * lift * Math.sqrt(1 - (z * 2) ** 2)) - 1.8, h * (0.2 + 0.8 * lift * Math.sqrt(1 - (z * 2) ** 2)) + 0.15, z * d - d * 0.09, z * d + d * 0.09, 0.8, { rot: [z * 1.4, 0, -q * 1.4] });
    }
    for (const q of [-1, 1]) k.beam("cloth", RUBBER, [q * w * 0.36, h * 0.2, d * 0.1], [q * w * 0.1, 0.4, d * 0.16], 1.4, 0.4);
  },

  football(k, { w }) {
    const r = w / 2;
    k.ball("main", C, [0, r, 0], r, 30);
    // the dark patches: twelve, at the corners of an icosahedron
    const t = (1 + Math.sqrt(5)) / 2;
    const n = Math.hypot(1, t);
    for (const [a, b] of [[1, t], [-1, t], [1, -t], [-1, -t]])
      for (const v of [[0, a, b], [a, b, 0], [b, 0, a]]) {
        const u = v.map((q) => q / n);
        const p: V3 = [u[0] * r * 0.955, r + u[1] * r * 0.955, u[2] * r * 0.955];
        k.rod("accent", C, p, [u[0] * r * 1.004, r + u[1] * r * 1.004, u[2] * r * 1.004], r * 0.36, r * 0.33, 5);
      }
  },

  skateboard(k, { w, d, h }) {
    const y = h * 0.66;
    const deck = dressKit(1);
    const pts: Array<[number, number]> = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const c = Math.cos(a);
      return [Math.sign(c) * (w / 2 - d / 2) + (c * d) / 2, (Math.sin(a) * d) / 2];
    });
    // the ends turn up
    const cut = w * 0.33;
    slab(deck, "main", C, pts.map(([x, z]) => [Math.max(-cut, Math.min(cut, x)), z]), 1.2, placeAt(0, 0, 0));
    slab(deck, "cloth", "#2b2c2e", pts.map(([x, z]) => [Math.max(-cut, Math.min(cut, x)), z]), 0.15, placeAt(0, 0, 1.2));
    k.absorb(deck, new THREE.Matrix4().makeRotationX(-side).setPosition(0, y, 0));
    for (const q of [-1, 1]) {
      k.beam("main", C, [q * cut * 0.99, y + 0.6, 0], [q * (w / 2 - 1), h - 0.8, 0], 1.2, d * 0.86);
      k.beam("cloth", "#2b2c2e", [q * cut * 0.99, y + 1.3, 0], [q * (w / 2 - 1), h - 0.1, 0], 0.2, d * 0.84);
      const x = q * w * 0.27;
      k.box("shiny", STEEL, x - 2.6, x + 2.6, y - 1.2, y, -3, 3);
      k.box("shiny", STEEL, x - 1, x + 1, h * 0.2, y - 1, -d * 0.3, d * 0.3);
      for (const z of [-1, 1]) k.rod("accent", C, [x, h * 0.23, z * d * 0.27], [x, h * 0.23, z * d * 0.44], h * 0.23, h * 0.23, 18);
    }
  },

  trafficCone(k, { w, d, h }) {
    const r = w * 0.38;
    k.pad("main", C, -w / 2, w / 2, 0, 2.6, -d / 2, d / 2, 1);
    k.turned("main", C, [0, 2.2, 0], [[r, 0], [r * 0.2, h - 3.2], [r * 0.16, h - 2.2], [0, h - 2.2]], 30);
    const at = (t: number) => r + (r * 0.2 - r) * t + 0.15;
    for (const [a, b] of [[0.3, 0.52], [0.66, 0.8]]) k.rod("accent", C, [0, 2.2 + (h - 3.2) * a, 0], [0, 2.2 + (h - 3.2) * b, 0], at(a), at(b), 30, { open: true });
  },

  wateringCan(k, { w, d, h }) {
    const r = d / 2 - 0.2;
    const x = -w * 0.14;
    k.turned("main", C, [x, 0, 0], [[0, 0], [r, 0], [r, 0.8], [r * 0.94, 1.4], [r * 0.9, h * 0.6], [r * 0.94, h * 0.62], [r * 0.82, h * 0.62], [0, h * 0.6]], 30);
    k.turned("main", C, [x, h * 0.6, 0], [[r * 0.9, 0], [r * 0.6, h * 0.08], [0, h * 0.09]], 30);
    k.rod("main", C, [x + r * 0.8, h * 0.14, 0], [w * 0.42, h * 0.84, 0], 1.8, 1, 14);
    k.rod("main", C, [w * 0.41, h * 0.82, 0], [w * 0.47, h * 0.94, 0], 1, 3, 20);
    k.rod("accent", C, [w * 0.47, h * 0.94, 0], [w * 0.475, h * 0.95, 0], 3, 3, 20);
    k.rod("main", C, [x + r * 0.6, h * 0.62, 0], [w * 0.26, h * 0.62, 0], 0.4, 0.4, 8);
    tube(k, "accent", C, [[x + r * 0.7, h * 0.6, 0], [x + r * 0.3, h * 0.92, 0], [x - r * 0.5, h - 0.7, 0], [x - r * 1.25, h * 0.8, 0], [x - r * 1.3, h * 0.5, 0], [x - r * 0.92, h * 0.28, 0]], 0.7, { seg: 40 });
  },
} satisfies Partial<Record<DecorKind, SmallRecipe>>;
