"use client";

import * as THREE from "three";
import type { DecorKind } from "@/lib/types";
import { dressKit, type DressKit, type V3 } from "../dressing/shapes";
import type { SmallRecipe } from "./buildSmall";
import { BLACK, C, STEEL, pick, tube } from "./parts";

/** More things for the kitchen worktop and table. Same frame as buildSmall.ts. */

const CREAMY = "#f4f0e6";

/** A saucepan at (x, y, z) with a long handle to the right. */
function saucepan(k: DressKit, x: number, y: number, z: number, r: number, h: number, reach: number, lid = false) {
  k.turned("metal", C, [x, y, z], [[0, 0], [r * 0.96, 0], [r, 0.6], [r, h], [r * 1.04, h + 0.3], [r * 0.95, h], [r * 0.95, 0.8], [0, 0.8]], 32);
  k.beam("accent", C, [x + r * 0.97, y + h * 0.8, z], [x + r + reach, y + h * 0.95, z], 1.8, 0.8);
  if (!lid) return;
  k.turned("metal", C, [x, y + h + 0.2, z], [[r * 1.02, 0], [r * 0.9, 0.9], [0, 2]], 32);
  k.ball("accent", C, [x, y + h + 3, z], 1.2, 12);
}

export const KITCHEN_SMALL = {
  foodProcessor(k, { w, d, h }) {
    const r = Math.min(w * 0.36, d * 0.42);
    k.pad("main", C, -w / 2, w / 2, 0, h * 0.3, -d / 2, d / 2, 3);
    k.rod("accent", C, [w * 0.18, h * 0.15, d / 2 - 0.6], [w * 0.18, h * 0.15, d / 2], h * 0.055, h * 0.05, 22);
    for (let i = 0; i < 2; i++) k.pad("accent", C, -w * 0.34 + i * 5, -w * 0.34 + 3.6 + i * 5, h * 0.12, h * 0.18, d / 2 - 0.6, d / 2, 0.3);
    k.drum("accent", C, [-w * 0.06, h * 0.3, 0], r * 0.9, h * 0.03, 32);
    k.turned("glass", "#dfe9eb", [-w * 0.06, h * 0.33, 0], [[0, 0], [r * 0.92, 0], [r, h * 0.38], [r * 0.96, h * 0.38], [r * 0.88, 0.5]], 36);
    k.drum("accent", C, [-w * 0.06, h * 0.33, 0], 1.6, h * 0.24, 16);
    for (const s of [0, Math.PI]) k.box("shiny", STEEL, -w * 0.06 - r * 0.7, -w * 0.06, h * 0.37, h * 0.375, -1, 1, { rot: [0, s, 0.1] });
    k.turned("glass", "#dfe9eb", [-w * 0.06, h * 0.71, 0], [[0, h * 0.04], [r * 0.9, h * 0.03], [r * 1.02, 0]], 36);
    k.rod("glass", "#dfe9eb", [-w * 0.02, h * 0.73, -d * 0.1], [-w * 0.02, h * 0.95, -d * 0.1], 3.6, 3.8, 22);
    k.drum("accent", C, [-w * 0.02, h * 0.9, -d * 0.1], 3.2, h * 0.1, 20);
    tube(k, "accent", C, [[-w * 0.06 + r * 0.95, h * 0.68, 0], [w * 0.44, h * 0.66, 0], [w * 0.44, h * 0.42, 0], [-w * 0.06 + r * 0.9, h * 0.38, 0]], 1.1);
  },

  slowCooker(k, { w, d, h }) {
    const oval = (mat: "main" | "accent" | "cloth" | "glass" | "shiny", color: string, pts: Array<[number, number]>, at = 0) => {
      const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
      g.scale(w * 0.42, 1, d * 0.5);
      g.translate(0, at, 0);
      g.computeVertexNormals();
      k.add(mat, color, g);
    };
    oval("accent", C, [[0, 0], [0.88, 0], [0.92, h * 0.08], [0, h * 0.08]]);
    oval("main", C, [[0, h * 0.06], [0.93, h * 0.06], [1, h * 0.2], [1, h * 0.62], [0.97, h * 0.64], [0, h * 0.64]]);
    oval("cloth", BLACK, [[0.94, h * 0.63], [0.99, h * 0.68], [0.9, h * 0.68], [0.86, h * 0.6], [0, h * 0.56]]);
    oval("leather" as "cloth", "#8a4a2a", [[0, h * 0.62], [0.88, h * 0.62]]);
    oval("glass", "#dfe9eb", [[0.93, h * 0.68], [0.7, h * 0.8], [0.3, h * 0.86], [0, h * 0.87]]);
    oval("shiny", STEEL, [[0.95, h * 0.67], [0.95, h * 0.7], [0.9, h * 0.7]]);
    k.ball("accent", C, [0, h * 0.93, 0], [2.2, h * 0.07, 1.6], 16);
    for (const s of [-1, 1]) k.pad("accent", C, s * w * 0.45 - w * 0.05, s * w * 0.45 + w * 0.05, h * 0.42, h * 0.52, -d * 0.18, d * 0.18, 1);
    k.rod("accent", C, [0, h * 0.26, d * 0.47], [0, h * 0.26, d * 0.53], 2.2, 2, 22);
    k.box("cloth", CREAMY, -0.2, 0.2, h * 0.27, h * 0.33, d * 0.53, d * 0.535);
  },

  juicer(k, { w, d, h }) {
    // a lever press: base, post and arm, with half an orange under the cone
    k.pad("main", C, -w / 2, w / 2, 0, 2.6, -d / 2, d / 2, 1.2);
    k.rod("main", C, [0, 2, -d * 0.36], [0, h * 0.84, -d * 0.36], 1.9, 1.7, 20);
    k.turned("main", C, [0, h * 0.42, d * 0.06], [[0, 0], [1.4, 0], [6.4, h * 0.09], [6.8, h * 0.12], [6, h * 0.12], [0, h * 0.04]], 30);
    k.beam("main", C, [0, h * 0.47, -d * 0.36], [0, h * 0.47, -d * 0.16], 3, 2);
    k.ball("accent", C, [0, h * 0.53, d * 0.06], [4.6, h * 0.1, 4.6], 20, { half: true });
    k.beam("main", C, [0, h * 0.8, -d * 0.36], [0, h * 0.8, d * 0.1], 2.4, 2.4);
    k.rod("main", C, [0, h * 0.72, d * 0.06], [0, h * 0.82, d * 0.06], 5.4, 2, 24);
    k.rod("main", C, [0, h * 0.8, -d * 0.3], [w * 0.3, h * 0.95, d * 0.42], 0.8, 0.8, 12);
    k.ball("leather", BLACK, [w * 0.31, h * 0.955, d * 0.44], 1.7, 14);
    k.turned("glass", "#dfe9eb", [0, 2.6, d * 0.08], [[0, 0], [3, 0], [3.8, h * 0.24], [3.6, h * 0.24], [2.8, 0.5]], 24);
    k.turned("leather", "#e8a13a", [0, 2.9, d * 0.08], [[0, 0], [2.8, 0], [3.3, h * 0.14], [0, h * 0.14]], 22);
  },

  storageJars(k, { w, d, h }) {
    const fills = ["accent", "#8a4b2a", "#efe9dc"];
    const tall = [1, 0.78, 0.6];
    for (let i = 0; i < 3; i++) {
      const r = Math.min(d / 2, w / 6.4);
      const x = -w / 2 + r + (i * (w - 2 * r)) / 2;
      const jar = h * tall[i] - 2.8;
      const [m, c] = fills[i] === "accent" ? (["accent", C] as const) : (["cloth", fills[i]] as const);
      k.turned(m, c, [x, 0.5, 0], [[0, 0], [r * 0.9, 0], [r * 0.9, jar * (0.8 - i * 0.12)], [0, jar * (0.83 - i * 0.12)]], 26);
      k.turned("glass", "#dfe9eb", [x, 0, 0], [[0, 0], [r * 0.97, 0], [r, 0.8], [r, jar * 0.94], [r * 0.9, jar]], 30);
      k.drum("main", C, [x, jar, 0], r * 0.92, 2, 28);
      k.ball("main", C, [x, jar + 2, 0], [r * 0.24, 0.9, r * 0.24], 12);
    }
  },

  spiceRack(k, { w, d, h }) {
    for (const s of [-1, 1]) k.box("main", C, s < 0 ? -w / 2 : w / 2 - 1.2, s < 0 ? -w / 2 + 1.2 : w / 2, 0, h, -d / 2, d / 2);
    k.box("main", C, -w / 2, w / 2, 0, h, -d / 2, -d / 2 + 0.6);
    const spice = ["#a8482a", "#c98d2f", "#6f7a3a", "#7a4a2c", "#d9b23a", "#9a3a2a", "#4f5f35", "#c9a36a"];
    const n = Math.max(3, Math.floor((w - 3) / 5));
    for (let r = 0; r < 2; r++) {
      const y = 1 + r * h * 0.5;
      k.box("main", C, -w / 2 + 1, w / 2 - 1, y, y + 1, -d / 2, d / 2);
      k.box("main", C, -w / 2 + 1, w / 2 - 1, y + 3, y + 4.2, d / 2 - 0.9, d / 2 - 0.1);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 1.5 + ((i + 0.5) * (w - 3)) / n;
        const jar = Math.min(8.2, h * 0.3);
        k.drum("leather", pick(spice, i * 3 + r * 2), [x, y + 1.2, 0.6], 1.8, jar * 0.8, 18);
        k.drum("glass", "#dfe9eb", [x, y + 1, 0.6], 2.05, jar, 20);
        k.drum("cloth", CREAMY, [x, y + 2.6, 0.6], 2.08, jar * 0.4, 20, 2.08, { open: true });
        k.drum("accent", C, [x, y + 1 + jar, 0.6], 2.1, 1.6, 20);
      }
    }
  },

  saucepans(k, { w, d, h }) {
    // the biggest at the bottom, each standing on the lid of the one below
    const r = Math.min(d / 2, w * 0.29);
    const x = -w / 2 + r;
    const a = h * 0.36;
    saucepan(k, x, 0, 0, r, a, w - 2 * r, true);
    saucepan(k, x, a + 3, 0, r * 0.82, h * 0.27, w * 0.32);
    saucepan(k, x, a + 3 + h * 0.13, 0, r * 0.66, h * 0.25, w * 0.32, true);
  },

  fryingPan(k, { w, d, h }) {
    const r = d / 2;
    const x = -w / 2 + r;
    k.turned("main", C, [x, 0, 0], [[0, 0], [r * 0.76, 0], [r, h * 0.55], [r * 0.97, h * 0.58], [r * 0.74, 0.8], [0, 0.8]], 40);
    k.beam("shiny", STEEL, [x + r * 0.93, h * 0.46, 0], [x + r + 3, h * 0.62, 0], 2.4, 0.7);
    tube(k, "accent", C, [[x + r + 2, h * 0.6, 0], [w / 2 - 8, h * 0.84, 0], [w / 2 - 1, h * 0.88, 0]], 1.1);
  },

  mugTree(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.56, 0], [r * 0.56, 1], [r * 0.48, 1.8], [0, 1.8]], 32);
    k.rod("main", C, [0, 1, 0], [0, h - 1.4, 0], 0.95, 0.8, 14);
    k.ball("main", C, [0, h - 1.2, 0], 1.3, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const y = i % 2 ? h * 0.84 : h * 0.5;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      k.rod("main", C, [0, y - 1.6, 0], [cx * r * 0.48, y + 1.4, cz * r * 0.48], 0.5, 0.45, 8);
      // a mug hangs from its handle, its open end tipped to the floor
      const m = dressKit(1);
      const own = i % 3 === 0;
      const color = own ? C : pick([CREAMY, "#c9a08a"], i);
      const mat = own ? "accent" : "leather";
      m.turned(mat, color, [0, -4.4, 0], [[0, 0], [3.6, 0], [3.9, 0.6], [3.9, 8.6], [3.5, 8.6], [3.4, 0.9], [0, 0.9]], 24);
      m.ring(mat, color, [-4.6, 0, 0], 2.3, 0.5, { seg: 18, tubeSeg: 6 });
      k.absorb(m, new THREE.Matrix4().makeTranslation(cx * (r - 4.6), y - 4.4, cz * (r - 4.6)).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationZ(-0.5)));
    }
  },

  platesBowls(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.29);
    const n = 6;
    for (let i = 0; i < n; i++) k.turned(i % 3 === 2 ? "accent" : "main", C, [-w / 2 + r, i * h * 0.085, 0], [[0, 0], [r * 0.6, 0], [r, h * 0.12], [r * 0.99, h * 0.14], [r * 0.6, h * 0.04], [0, h * 0.04]], 40);
    const b = Math.min(d * 0.32, w * 0.19);
    for (let i = 0; i < 4; i++) k.turned(i === 3 ? "accent" : "main", C, [w / 2 - b, i * h * 0.17, 0], [[0, 0], [b * 0.45, 0], [b * 0.85, h * 0.26], [b, h * 0.48], [b * 0.96, h * 0.49], [b * 0.8, h * 0.27], [b * 0.4, h * 0.05], [0, h * 0.05]], 34);
  },

  oilBottles(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, 1.8, -d / 2, d / 2, 0.8);
    const r = Math.min(d * 0.26, w * 0.12);
    for (const [x, c, fill] of [[-w * 0.32, "accent", 0.62], [-w * 0.04, "#5a2620", 0.5]] as const) {
      const [m, col] = c === "accent" ? (["accent", C] as const) : (["leather", c] as const);
      k.turned(m, col, [x, 2.1, -d * 0.08], [[0, 0], [r * 0.88, 0], [r * 0.88, h * fill * 0.7], [0, h * fill * 0.7]], 22);
      k.turned("glass", "#dfe9eb", [x, 1.8, -d * 0.08], [[0, 0], [r, 0], [r, h * 0.52], [r * 0.4, h * 0.68], [r * 0.38, h * 0.8]], 26);
      k.rod("shiny", STEEL, [x, h * 0.86, -d * 0.08], [x, h * 0.92, -d * 0.08], r * 0.44, r * 0.3, 14);
      k.rod("shiny", STEEL, [x, h * 0.9, -d * 0.08], [x + 1.6, h, -d * 0.08], 0.5, 0.35, 10);
    }
    // a dish of salt and a head of garlic
    k.turned("cloth", CREAMY, [w * 0.3, 1.8, -d * 0.06], [[0, 0], [2.6, 0], [4.2, 3], [3.9, 3], [2.4, 0.5], [0, 0.5]], 24);
    k.ball("cloth", "#ffffff", [w * 0.3, 3.2, -d * 0.06], [3.3, 1, 3.3], 16);
    k.ball("cloth", "#efe6da", [w * 0.13, 3.6, d * 0.27], [2.1, 1.8, 2.1], 12);
    k.rod("cloth", "#e2d6c2", [w * 0.13, 5, d * 0.27], [w * 0.13 + 0.4, 7.4, d * 0.27], 0.6, 0.25, 8);
  },

  fruitStand(k, { w, h }) {
    const R = w / 2;
    const tier = (y: number, r: number, deep: number) => {
      k.ring("main", C, [0, y + deep, 0], r - 0.4, 0.4, { rot: [Math.PI / 2, 0, 0], seg: 44, tubeSeg: 6 });
      k.ring("main", C, [0, y + 0.4, 0], r * 0.62, 0.35, { rot: [Math.PI / 2, 0, 0], seg: 36, tubeSeg: 6 });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        k.rod("main", C, [0, y + 0.4, 0], [Math.cos(a) * r * 0.62, y + 0.4, Math.sin(a) * r * 0.62], 0.2, 0.2, 5);
        k.rod("main", C, [Math.cos(a) * r * 0.62, y + 0.4, Math.sin(a) * r * 0.62], [Math.cos(a) * (r - 0.4), y + deep, Math.sin(a) * (r - 0.4)], 0.2, 0.2, 5);
      }
    };
    for (let i = 0; i < 3; i++) k.ball("main", C, [Math.cos(i * 2.1) * R * 0.5, 1, Math.sin(i * 2.1) * R * 0.5], 1, 10);
    tier(1.6, R, 7);
    tier(h * 0.55, R * 0.72, 6);
    k.rod("main", C, [0, 1.6, 0], [0, h - 5, 0], 0.45);
    k.ring("main", C, [0, h - 2.6, 0], 2.2, 0.4, { seg: 22, tubeSeg: 6 });
    const fruit = (y: number, r: number, n: number, s: number, seed: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + seed;
        const own = i % 3 === 0;
        k.ball(own ? "accent" : "leather", own ? C : pick(["#9fb84a", "#b8433a", "#e2b63c"], i + seed), [Math.cos(a) * r, y + s, Math.sin(a) * r], [s, s * 0.94, s], 14);
      }
    };
    fruit(2.4, R * 0.55, 7, 3.7, 0);
    fruit(8, R * 0.28, 4, 3.6, 2);
    fruit(h * 0.55 + 1, R * 0.36, 5, 3.1, 1);
  },

  herbPots(k, { w, d, h }) {
    const r = Math.min(d / 2, w / 6.6);
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + r + (i * (w - 2 * r)) / 2;
      const pot = h * 0.42;
      k.turned("main", C, [x, 0, 0], [[0, 0], [r * 0.68, 0], [r * 0.88, pot * 0.78], [r * 0.98, pot * 0.8], [r, pot], [r * 0.88, pot], [r * 0.84, pot * 0.86], [0, pot * 0.86]], 28);
      k.drum("cloth", "#3b2f26", [x, pot * 0.86, 0], r * 0.84, 0.3, 24);
      const n = [46, 60, 40][i];
      for (let j = 0; j < n; j++) {
        const a = k.between(0, Math.PI * 2);
        const up = k.between(0.15, 1);
        const out = r * k.between(0.1, 0.98) * (1 - up * 0.3);
        const at: V3 = [x + Math.cos(a) * out, pot + up * (h - pot - 1.4), Math.sin(a) * out];
        // basil's round leaves, chives, and parsley's small ones
        if (i === 1) k.rod("accent", C, [x + Math.cos(a) * out * 0.5, pot * 0.86, Math.sin(a) * out * 0.5], [at[0], pot + (0.55 + up * 0.4) * (h - pot), at[2]], 0.22, 0.12, 5);
        else k.ball("accent", C, at, i === 0 ? [1.7, 0.35, 1.1] : [0.9, 0.4, 0.8], 7, { rot: [k.between(-0.6, 0.6), a, k.between(-0.6, 0.6)] });
      }
      if (i !== 1) for (let j = 0; j < 9; j++) {
        const a = (j / 9) * 6.28;
        k.rod("leather", "#5f7a45", [x, pot * 0.86, 0], [x + Math.cos(a) * r * 0.6, h * 0.86, Math.sin(a) * r * 0.6], 0.2, 0.15, 5);
      }
    }
  },

  kitchenScales(k, { w, d, h }) {
    // old-fashioned: a body with a dial, and a deep bowl on top
    k.pad("main", C, -w * 0.4, w * 0.4, 0, 1.6, -d * 0.34, d * 0.34, 0.8);
    k.pad("main", C, -w * 0.34, w * 0.34, 1, h * 0.62, -d * 0.24, d * 0.24, 3.4);
    k.rod("cloth", CREAMY, [0, h * 0.33, d * 0.24], [0, h * 0.33, d * 0.26], w * 0.25, w * 0.25, 36);
    k.ring("metal", C, [0, h * 0.33, d * 0.26], w * 0.255, 0.45, { seg: 36, tubeSeg: 6 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.beam("cloth", BLACK, [Math.cos(a) * w * 0.19, h * 0.33 + Math.sin(a) * w * 0.19, d * 0.262], [Math.cos(a) * w * 0.225, h * 0.33 + Math.sin(a) * w * 0.225, d * 0.262], 0.25, 0.08);
    }
    k.beam("cloth", "#b23a34", [0, h * 0.33, d * 0.266], [w * 0.09, h * 0.33 + w * 0.15, d * 0.266], 0.4, 0.1);
    k.drum("metal", C, [0, h * 0.6, 0], 2.4, h * 0.07, 20);
    k.turned("metal", C, [0, h * 0.65, 0], [[0, 0], [w * 0.22, 0], [w * 0.42, h * 0.16], [w * 0.5, h * 0.34], [w * 0.505, h * 0.35], [w * 0.47, h * 0.35], [w * 0.38, h * 0.16], [w * 0.2, h * 0.03], [0, h * 0.03]], 40);
  },

  cafetiere(k, { w, d, h }) {
    const r = Math.min(d * 0.44, w * 0.32);
    const x = -w / 2 + d / 2;
    k.turned("leather", "#2c170d", [x, 1, 0], [[0, 0], [r * 0.93, 0], [r * 0.93, h * 0.46], [0, h * 0.46]], 28);
    k.turned("glass", "#dfe9eb", [x, 0.8, 0], [[0, 0], [r * 0.97, 0], [r * 0.97, h * 0.74], [r * 1.02, h * 0.77]], 32);
    // the frame: a base ring, two bands and four uprights
    for (const y of [0.06, 0.6]) k.ring("main", C, [x, h * y, 0], r * 1.02, 0.45, { rot: [Math.PI / 2, 0, 0], seg: 34, tubeSeg: 6 });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      k.beam("main", C, [x + Math.cos(a) * r * 1.03, 0, Math.sin(a) * r * 1.03], [x + Math.cos(a) * r * 1.03, h * 0.62, Math.sin(a) * r * 1.03], 1, 0.6);
    }
    k.turned("main", C, [x, h * 0.78, 0], [[r * 1.06, 0], [r * 1.04, h * 0.03], [r * 0.6, h * 0.07], [0, h * 0.08]], 32);
    k.rod("shiny", STEEL, [x, h * 0.84, 0], [x, h * 0.95, 0], 0.3);
    k.ball("accent", C, [x, h * 0.965, 0], [1.4, h * 0.035, 1.4], 14);
    tube(k, "accent", C, [[x + r, h * 0.66, 0], [w / 2 - 0.8, h * 0.64, 0], [w / 2 - 0.8, h * 0.24, 0], [x + r, h * 0.16, 0]], 0.8);
  },

  cookbookStand(k, { w, d, h }) {
    // everything leans back together: the board, then the open book
    const o = dressKit(3);
    o.pad("main", C, -w * 0.42, w * 0.42, 0, h * 1.0, -1, 0, 0.4);
    o.box("main", C, -w * 0.42, w * 0.42, 0, 1.4, 0, 4);
    for (const s of [-1, 1]) {
      o.box("accent", C, s < 0 ? -w * 0.5 : 0, s < 0 ? 0 : w * 0.5, 1.4, h * 0.92, 0, 0.4, { rot: [0, -s * 0.07, 0] });
      o.box("cloth", CREAMY, s < 0 ? -w * 0.48 : 0.1, s < 0 ? -0.1 : w * 0.48, 1.8, h * 0.9, 0.5, 1.7, { rot: [0, -s * 0.09, 0] });
      o.rod("shiny", "#b8934f", [s * w * 0.3, 1.4, 3.6], [s * w * 0.3, 4.6, 3.4], 0.4, 0.4, 8);
    }
    // a photograph on one page, a recipe on the other
    o.box("cloth", "#c98d4f", -w * 0.43, -w * 0.06, h * 0.42, h * 0.84, 1.9, 2.05, { rot: [0, 0.09, 0] });
    o.rod("cloth", CREAMY, [-w * 0.245, h * 0.63, 2], [-w * 0.245, h * 0.63, 2.3], h * 0.16, h * 0.16, 26, { vary: 0 });
    o.rod("cloth", "#b8433a", [-w * 0.245, h * 0.63, 2.2], [-w * 0.245, h * 0.63, 2.4], h * 0.1, h * 0.1, 22);
    for (let i = 0; i < 3; i++) o.box("cloth", "#8a857a", -w * 0.42, -w * (0.1 + (i % 2) * 0.08), h * (0.32 - i * 0.07), h * (0.335 - i * 0.07), 1.9, 2.05, { rot: [0, 0.09, 0] });
    for (let i = 0; i < 9; i++) o.box("cloth", i === 0 ? "#b8433a" : "#8a857a", w * 0.07, w * (0.42 - ((i * 5) % 4) * 0.03), h * (0.8 - i * 0.075), h * ((i === 0 ? 0.83 : 0.815) - i * 0.075), 1.9, 2.05, { rot: [0, -0.09, 0] });
    const lean = 0.34;
    k.absorb(o, new THREE.Matrix4().makeTranslation(0, 0.4, d * 0.12).multiply(new THREE.Matrix4().makeRotationX(-lean)));
    k.beam("main", C, [0, h * 0.66, -d * 0.16], [0, 0.4, -d * 0.46], 5, 0.8);
  },

  saltPepper(k, { w, h }) {
    const r = Math.min(w * 0.23, 3.4);
    for (const [s, mat, tall] of [[-1, "main", 1], [1, "accent", 0.84]] as const) {
      const t = h * tall;
      k.turned(mat, C, [s * (w / 2 - r), 0, 0], [[0, 0], [r, 0], [r, t * 0.05], [r * 0.72, t * 0.14], [r * 0.62, t * 0.36], [r * 0.9, t * 0.56], [r * 0.7, t * 0.63], [0, t * 0.63]], 30);
      k.drum("shiny", STEEL, [s * (w / 2 - r), t * 0.63, 0], r * 0.72, t * 0.025, 26);
      k.turned(mat, C, [s * (w / 2 - r), t * 0.655, 0], [[r * 0.7, 0], [r * 0.94, t * 0.1], [r * 0.8, t * 0.2], [r * 0.34, t * 0.25], [0, t * 0.26]], 30);
      k.ball("shiny", STEEL, [s * (w / 2 - r), t * 0.95, 0], [r * 0.3, t * 0.05, r * 0.3], 12);
    }
  },
} satisfies Partial<Record<DecorKind, SmallRecipe>>;
