"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { bicycle } from "../garage/tools";
import { dressKit, loft, placeAt, slab, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, openBox, pick, tube, wheel, type Recipe } from "./parts";

/** What people keep in a garage: bikes, garden machines, workshop machines, car things, sports kit. */

const RUBBER = "#232425";
const OAK = "#b98a5a";
const side = Math.PI / 2;

/** Move something drawn standing up so it leans back against a wall at z = -d / 2, its foot at the front. */
const leaning = (len: number, d: number, thick: number) => {
  const tilt = Math.asin(Math.min(0.5, (d - thick) / len));
  return new THREE.Matrix4().compose(new THREE.Vector3(0, 0, d / 2 - thick), new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, 0, 0)), new THREE.Vector3(1, 1, 1));
};

export const GARAGE_THINGS = {
  bicycle(k, { w, d, h }) {
    const s = Math.min(w / 168, h / 104);
    bicycle(k, new THREE.Matrix4().makeScale(s, s, d / 56), "main", "accent");
    // a stand under the back wheel
    for (const q of [-1, 1]) k.beam("shiny", STEEL, [-50 * s, 34 * s, q * 5], [-54 * s, 0.6, q * 14], 1.2, 1.2);
    k.box("shiny", STEEL, -55 * s, -53 * s, 0, 1.2, -14, 14);
  },

  kidsBike(k, { w, d, h }) {
    const s = Math.min(w / 168, h / 104);
    bicycle(k, new THREE.Matrix4().makeScale(s, s, d / 56), "main", "accent");
    // stabilisers
    for (const q of [-1, 1]) {
      k.beam("shiny", STEEL, [-50 * s, 34 * s, q * 4], [-50 * s, 8, q * 15], 1.4, 0.8);
      k.rod("cloth", RUBBER, [-50 * s, 6, q * 14], [-50 * s, 6, q * 17], 6, 6, 18);
    }
  },

  scooter(k, { w, d, h }) {
    const x = w / 2;
    k.pad("main", C, -x + 12, x - 18, 7, 10, -6, 6, 1.2);
    k.box("cloth", RUBBER, -x + 16, x - 22, 10, 10.3, -5, 5);
    for (const [cx, r] of [[-x + 8, 8], [x - 10, 8]]) {
      k.rod("cloth", RUBBER, [cx, r, -1.6], [cx, r, 1.6], r, r, 24);
      k.rod("shiny", STEEL, [cx, r, -1.9], [cx, r, 1.9], r * 0.62, r * 0.62, 20);
    }
    k.beam("main", C, [x - 19, 8.6, 0], [x - 14, 20, 0], 3, 5);
    k.rod("shiny", STEEL, [x - 10, 9, 2.8], [x - 14, 22, 2.8], 1, 1, 10);
    k.rod("shiny", STEEL, [x - 10, 9, -2.8], [x - 14, 22, -2.8], 1, 1, 10);
    k.rod("shiny", STEEL, [x - 14, 20, 0], [x - 20, h - 2, 0], 1.7, 1.5, 14);
    k.rod("shiny", STEEL, [x - 20, h - 2, -d / 2 + 2], [x - 20, h - 2, d / 2 - 2], 1.2, 1.2, 12);
    for (const q of [-1, 1]) k.rod("accent", C, [x - 20, h - 2, q * (d / 2 - 12)], [x - 20, h - 2, q * (d / 2)], 1.8, 1.8, 12);
    k.beam("shiny", STEEL, [-x + 12, 9, 0], [-x + 3, 17, 0], 5, 0.6);
  },

  lawnmower(k, { w, d, h }) {
    const front = d / 2;
    const x = w / 2;
    for (const [z, r] of [[front - 11, 9], [front - 58, 10.5]]) for (const q of [-1, 1]) wheel(k, q * (x - 3), z, r, 5, "accent");
    loft(k, "main", C, "z", [
      { t: front - 68, c: [0, 14], r: [x - 8, 5] },
      { t: front - 60, c: [0, 15], r: [x - 6.5, 8] },
      { t: front - 20, c: [0, 14.5], r: [x - 6.5, 8] },
      { t: front - 4, c: [0, 12], r: [x - 10, 6] },
      { t: front, c: [0, 11], r: [x - 14, 3] },
    ], { square: 1.4, seg: 24 });
    k.drum("cloth", BLACK, [0, 21, front - 36], 13, 10, 28, 11);
    k.drum("leather", "#3b3d3f", [0, 31, front - 36], 8, 3, 24);
    k.pad("leather", "#3b3d3f", -16, -8, 22, 31, front - 44, front - 28, 2);
    k.rod("leather", RUBBER, [10, 26, front - 30], [17, 26, front - 30], 2.6, 2.6, 12);
    // the grass box, then the handle
    k.pad("accent", C, -x + 9, x - 9, 13, 42, front - 104, front - 66, 5);
    k.pad("cloth", "#34373a", -x + 10, x - 10, 41, 44, front - 103, front - 67, 1.4);
    const back = -d / 2;
    for (const q of [-1, 1]) k.rod("cloth", BLACK, [q * (x - 7), 20, front - 60], [q * (x - 9), h - 3, back + 5], 1.3, 1.3, 12);
    tube(k, "cloth", BLACK, [[-x + 9, h - 4, back + 6], [-x + 11, h - 1.4, back + 1.6], [0, h - 1.4, back + 1.4], [x - 11, h - 1.4, back + 1.6], [x - 9, h - 4, back + 6]], 1.4, { seg: 30 });
    k.rod("leather", "#3b3d3f", [-x + 13, h - 1.4, back + 1.4], [x - 13, h - 1.4, back + 1.4], 1.9, 1.9, 14);
    k.pad("leather", "#c0392b", -6, 6, h - 14, h - 8, back + 6, back + 11, 1);
    k.rod("cloth", BLACK, [-x + 9, h - 11, back + 9], [x - 9, h - 11, back + 9], 1, 1, 10);
  },

  wheelbarrow(k, { w, d, h }) {
    const f = d / 2;
    const x = w / 2;
    // the wheel at the front
    k.ring("cloth", RUBBER, [0, 18, f - 18], 14.6, 3.4, { rot: [0, side, 0], seg: 32, tubeSeg: 10 });
    k.rod("accent", C, [-3, 18, f - 18], [3, 18, f - 18], 11, 11, 22);
    k.rod("accent", C, [-8, 18, f - 18], [8, 18, f - 18], 1.2, 1.2, 10);
    for (const q of [-1, 1]) {
      tube(k, "accent", C, [[q * 8, 18, f - 18], [q * 16, 25, f - 50], [q * (x - 12), 34, f - 90], [q * (x - 7), 52, -f + 16], [q * (x - 7), 54, -f + 1]], 1.7, { seg: 30 });
      k.rod("leather", RUBBER, [q * (x - 7), 53.6, -f + 14], [q * (x - 7), 54, -f], 2.2, 2.2, 12);
      tube(k, "accent", C, [[q * (x - 12), 34, f - 88], [q * (x - 9), 1.6, f - 94], [q * (x - 11), 1.6, f - 104], [q * (x - 13), 36, f - 100]], 1.6, { seg: 24 });
    }
    // the tray: a tub with sloping sides, open at the top
    const ring = (y: number, hx: number, z0: number, z1: number): V3[] => [[-hx, y, z0], [hx, y, z0], [hx, y, z1], [-hx, y, z1]];
    const low = ring(28, x * 0.52, f - 88, f - 44);
    const high = ring(h - 4, x - 1, f - 104, f - 12);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      k.panel("main", C, [low[i], low[j], high[j], high[i]]);
      const inner = (p: V3, up: number): V3 => [p[0] * 0.97, p[1] + up, (p[2] - (f - 62)) * 0.97 + f - 62];
      k.panel("main", C, [inner(high[i], 0), inner(high[j], 0), inner(low[j], 1), inner(low[i], 1)]);
      k.rod("main", C, high[i], high[j], 1.4, 1.4, 10);
      k.ball("main", C, high[i], 1.4, 10);
    }
    k.panel("main", C, low);
    k.panel("main", C, [...low].reverse().map(([a, b, c]) => [a, b + 1, c] as V3));
  },

  extensionLadder(k, { w, d, h }) {
    const len = Math.hypot(h, d - 6) - 2;
    const l = dressKit(2);
    const rail = (hx: number, y0: number, y1: number, z: number) => {
      for (const q of [-1, 1]) l.box("main", C, q * hx - 1.2, q * hx + 1.2, y0, y1, z, z + 6);
      for (let y = y0 + 22; y < y1 - 6; y += 28) l.rod("main", C, [-hx, y, z + 3], [hx, y, z + 3], 1.5, 1.5, 12);
    };
    rail(w / 2 - 1.2, 0, len * 0.94, 0);
    rail(w / 2 - 4.2, 20, len, -6.4);
    for (const q of [-1, 1]) {
      l.pad("accent", C, q * (w / 2 - 1.2) - 2, q * (w / 2 - 1.2) + 2, -2, 6, -1, 7, 1);
      l.pad("accent", C, q * (w / 2 - 4.2) - 1.8, q * (w / 2 - 4.2) + 1.8, len - 4, len + 1, -7, 0, 1);
    }
    k.absorb(l, leaning(len, d, 8));
  },

  trestles(k, { w, d, h, full }) {
    k.box("main", C, -w / 2, w / 2, h - 3.6, h, -d / 2, d / 2);
    for (const q of [-1, 1]) {
      const x = q * (w / 2 - 32);
      k.box("accent", C, x - 4.5, x + 4.5, h - 12, h - 3.6, -d / 2 + 5, d / 2 - 5);
      for (const a of [-1, 1]) for (const z of [-d / 2 + 9, d / 2 - 9]) k.beam("accent", C, [x + a * 18, 0, z], [x + a * 3, h - 8, z], 7, 3);
      for (const a of [-1, 1]) k.box("accent", C, x + a * 13 - 1.4, x + a * 13 + 1.4, h * 0.26, h * 0.26 + 7, -d / 2 + 6, d / 2 - 6);
    }
    if (!full) return;
    // a plank being cut
    k.box("cloth", "#d8b483", -w * 0.3, w * 0.36, h, h + 0.05, -8, 8);
  },

  tableSaw(k, { w, d, h }) {
    const top = h - 16;
    for (const q of [-1, 1]) for (const z of [-1, 1]) k.beam("cloth", BLACK, [q * (w * 0.4), 0, z * (d * 0.4)], [q * (w * 0.3), top - 22, z * (d * 0.3)], 4, 4);
    for (const z of [-1, 1]) k.box("cloth", BLACK, -w * 0.36, w * 0.36, 22, 25, z * d * 0.37 - 1.5, z * d * 0.37 + 1.5);
    k.pad("main", C, -w * 0.33, w * 0.33, top - 26, top - 3, -d * 0.34, d * 0.34, 2);
    k.box("shiny", "#aeb3b6", -w / 2, w / 2, top - 3, top, -d / 2, d / 2);
    for (const x of [-w * 0.24, w * 0.24]) k.box("cloth", "#4a4e51", x - 1, x + 1, top, top + 0.1, -d / 2, d / 2);
    k.box("cloth", "#4a4e51", -3, 3, top, top + 0.12, -d * 0.3, d * 0.3);
    // the blade and its guard
    k.rod("shiny", "#dfe3e5", [-0.15, top - 1, 0], [0.15, top - 1, 0], 12.5, 12.5, 40);
    k.pad("accent", C, -1.8, 1.8, top + 7, top + 16, -15, 13, 1.6);
    k.beam("shiny", STEEL, [0, top, -17], [0, top + 9, -13], 3, 0.6);
    // the fence, along the cut
    k.box("shiny", "#dfe3e5", w * 0.28, w * 0.34, top, top + 6, -d / 2, d / 2);
    k.pad("accent", C, w * 0.27, w * 0.35, top - 4, top + 2, d / 2 - 4, d / 2, 1);
    k.rod("accent", C, [-w * 0.14, top - 15, d * 0.34], [-w * 0.14, top - 15, d * 0.34 + 3], 7, 7, 24);
    k.rod("cloth", BLACK, [-w * 0.18, top - 11, d * 0.34 + 3], [-w * 0.18, top - 11, d * 0.34 + 7], 1.2, 1.2, 10);
    k.pad("cloth", BLACK, w * 0.1, w * 0.24, top - 19, top - 10, d * 0.34, d * 0.34 + 2, 0.8);
    k.rod("leather", "#4b9a58", [w * 0.14, top - 14.5, d * 0.34 + 1.6], [w * 0.14, top - 14.5, d * 0.34 + 3], 1.8, 1.8, 14);
    k.rod("leather", "#c0392b", [w * 0.2, top - 14.5, d * 0.34 + 1.6], [w * 0.2, top - 14.5, d * 0.34 + 3.6], 1.8, 1.8, 14);
  },

  pillarDrill(k, { w, d, h }) {
    const back = -d / 2;
    k.pad("main", C, -w / 2 + 2, w / 2 - 2, 0, 5, back + 2, d / 2 - 2, 1.4);
    const cz = back + 16;
    k.rod("shiny", STEEL, [0, 5, cz], [0, h - 28, cz], 4, 4, 22);
    k.drum("main", C, [0, 5, cz], 7, 8, 22, 5.6);
    // the table
    const ty = h * 0.56;
    k.drum("main", C, [0, ty - 9, cz], 6.4, 9, 20);
    k.box("main", C, -5, 5, ty - 7, ty - 2, cz, d / 2 - 14);
    k.box("shiny", "#9aa0a4", -w / 2 + 3, w / 2 - 3, ty - 2, ty, cz + 6, d / 2 - 1);
    // the head, its belt cover, chuck and bit
    k.pad("main", C, -10, 10, h - 46, h - 14, back + 6, d / 2 - 6, 4);
    k.pad("main", C, -12.5, 12.5, h - 14, h, back, d / 2 - 4, 4);
    const qz = d / 2 - 18;
    k.rod("shiny", STEEL, [0, h - 58, qz], [0, h - 46, qz], 2.6, 3.4, 16);
    k.rod("cloth", BLACK, [0, h - 64, qz], [0, h - 58, qz], 2, 2.8, 16);
    k.rod("shiny", STEEL, [0, h - 74, qz], [0, h - 64, qz], 0.5, 0.5, 8);
    // the three-armed feed handle
    k.rod("shiny", STEEL, [10, h - 34, qz], [14, h - 34, qz], 3.4, 3.4, 16);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const end: V3 = [15, h - 34 + Math.cos(a) * 15, qz + Math.sin(a) * 15];
      k.rod("shiny", STEEL, [13, h - 34, qz], end, 0.6, 0.6, 8);
      k.ball("accent", C, end, 2.2, 12);
    }
    k.pad("cloth", BLACK, -5, 5, h - 30, h - 20, d / 2 - 6.4, d / 2 - 5, 0.8);
    k.rod("leather", "#4b9a58", [-2, h - 25, d / 2 - 5.4], [-2, h - 25, d / 2 - 4.2], 1.3, 1.3, 12);
    k.rod("leather", "#c0392b", [2, h - 25, d / 2 - 5.4], [2, h - 25, d / 2 - 3.8], 1.3, 1.3, 12);
  },

  airCompressor(k, { w, d, h }) {
    const r = d / 2 - 1;
    const y = r + 7;
    const tank = dressKit(1);
    loft(tank, "main", C, "z", [0, 0.05, 0.14, 0.86, 0.95, 1].map((t, i) => {
      const q = [0.35, 0.78, 1, 1, 0.78, 0.35][i] * r;
      return { t: (t - 0.5) * (w - 6), c: [0, 0] as [number, number], r: [q, q] as [number, number] };
    }), { seg: 26 });
    // made along Z at the origin: lay it along X
    k.absorb(tank, placeAt(0, y, 0, side));
    for (const q of [-1, 1]) {
      const [x, z] = [-w / 2 + 14, q * (d / 2 - 2)];
      k.rod("cloth", RUBBER, [x, 8, z - 2], [x, 8, z + 2], 8, 8, 22);
      k.rod("metal", C, [x, 8, z - 2.1], [x, 8, z + 2.1], 3.4, 3.4, 14);
    }
    k.box("cloth", BLACK, w / 2 - 18, w / 2 - 12, 0, 9, -8, 8);
    const t = y + r;
    k.box("cloth", BLACK, -w * 0.3, w * 0.3, t - 1, t + 1, -8, 8);
    k.rod("accent", C, [-w * 0.26, t + 9, 0], [w * 0.02, t + 9, 0], 8, 8, 24);
    k.pad("accent", C, w * 0.04, w * 0.26, t + 1, t + 20, -7, 7, 2);
    for (let i = 0; i < 5; i++) k.box("shiny", "#8d9296", w * 0.03, w * 0.27, t + 8 + i * 2.2, t + 8.8 + i * 2.2, -7.6, 7.6);
    for (const x of [-6, 6]) k.rod("shiny", "#e8e6df", [x, t + 3, 9], [x, t + 3, 11], 2.8, 2.8, 18);
    tube(k, "cloth", BLACK, [[-w / 2 + 6, t - 4, -6], [-w / 2 + 2, h - 3, -6], [-w / 2 + 2, h - 1.4, 0], [-w / 2 + 2, h - 3, 6], [-w / 2 + 6, t - 4, 6]], 1.4, { seg: 30 });
  },

  generator(k, { w, d, h }) {
    const x = w / 2 - 1.6;
    const z = d / 2 - 1.6;
    for (const q of [-1, 1]) tube(k, "accent", C, [[-x, 4, q * z], [-x, h - 5, q * z], [-x + 4, h - 1.6, q * z], [x - 4, h - 1.6, q * z], [x, h - 5, q * z], [x, 4, q * z]], 1.6, { seg: 60 });
    for (const a of [-x, x]) for (const y of [4, h - 6]) k.rod("accent", C, [a, y, -z], [a, y, z], 1.5, 1.5, 12);
    for (const a of [-1, 1]) for (const q of [-1, 1]) k.drum("cloth", RUBBER, [a * (x - 1), 0, q * z], 2.6, 4, 14);
    k.pad("main", C, -x + 4, x - 4, h - 17, h - 2.4, -z + 3, z - 3, 4);
    k.drum("cloth", BLACK, [0, h - 3, 0], 3.6, 2.4, 20);
    k.pad("leather", "#3a3d40", -x + 5, x * 0.1, 5, h - 17, -z + 4, z - 5, 3);
    k.rod("leather", "#55595c", [x * 0.14, h * 0.36, 0], [x - 4, h * 0.36, 0], z * 0.62, z * 0.62, 24);
    // the sockets
    k.pad("cloth", "#dcdad4", -x + 7, x * 0.02, 9, h - 20, z - 6, z - 4, 1);
    for (const a of [-x + 12, -x + 20]) k.rod("leather", "#2f5a86", [a, h * 0.4, z - 4.4], [a, h * 0.4, z - 2.6], 3, 3, 18);
    k.rod("leather", "#c0392b", [-4, h * 0.42, z - 4.4], [-4, h * 0.42, z - 3], 1.6, 1.6, 12);
  },

  shopVac(k, { w, d, h }) {
    const r = Math.min(w, d) / 2 - 3;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      k.ball("cloth", RUBBER, [Math.cos(a) * r, 2.6, Math.sin(a) * r], 2.6, 12);
      k.box("cloth", BLACK, Math.cos(a) * r - 3, Math.cos(a) * r + 3, 5, 8, Math.sin(a) * r - 3, Math.sin(a) * r + 3);
    }
    k.turned("accent", C, [0, 6, 0], [[0, 0], [r * 0.92, 0], [r * 0.96, 2], [r, h * 0.46], [0, h * 0.46]], 32);
    k.turned("cloth", BLACK, [0, 6 + h * 0.46, 0], [[r * 1.03, 0], [r * 1.03, 3], [0, 3]], 32);
    k.turned("main", C, [0, 9 + h * 0.46, 0], [[r, 0], [r * 0.98, h * 0.1], [r * 0.7, h * 0.24], [0, h * 0.26]], 32);
    tube(k, "cloth", BLACK, [[-8, h * 0.8, 0], [-7, h - 1.6, 0], [7, h - 1.6, 0], [8, h * 0.8, 0]], 1.5, { seg: 24 });
    for (const q of [-1, 1]) k.box("shiny", STEEL, q * r * 1.05 - 1, q * r * 1.05 + 1, h * 0.46, h * 0.62, -2, 2);
    // the hose, wound round the drum
    tube(k, "leather", "#3b3d3f", [[0, h * 0.4, r], [r * 0.9, h * 0.34, r * 0.75], [r + 2, h * 0.3, 0], [r * 0.7, h * 0.26, -r * 0.9], [-r * 0.7, h * 0.24, -r * 0.9], [-r - 2, h * 0.3, 0], [-r * 0.8, h * 0.5, r * 0.8]], 1.9, { seg: 60 });
  },

  pressureWasher(k, { w, d, h }) {
    const back = -d / 2;
    for (const q of [-1, 1]) wheel(k, q * (w / 2 - 3), back + 13, 11, 6, "accent");
    loft(k, "main", C, "y", [
      { t: 5, c: [0, 1], r: [w / 2 - 8, d / 2 - 7] },
      { t: 12, c: [0, 1], r: [w / 2 - 6, d / 2 - 5] },
      { t: h * 0.46, c: [0, 0], r: [w / 2 - 7, d / 2 - 6] },
      { t: h * 0.62, c: [0, -3], r: [w / 2 - 10, d / 2 - 11] },
    ], { square: 1.2, seg: 28 });
    k.pad("cloth", BLACK, -w / 2 + 9, w / 2 - 9, 0, 6, -4, d / 2 - 4, 1.6);
    k.pad("cloth", BLACK, -8, 8, h * 0.2, h * 0.4, d / 2 - 7, d / 2 - 5, 1.4);
    k.rod("leather", "#c0392b", [0, h * 0.34, d / 2 - 5.4], [0, h * 0.34, d / 2 - 3], 3, 3, 20);
    for (const q of [-1, 1]) k.rod("cloth", BLACK, [q * 9, h * 0.5, back + 8], [q * 9, h - 4, back + 5], 1.4, 1.4, 12);
    tube(k, "cloth", BLACK, [[-9, h - 5, back + 5], [-8, h - 1.6, back + 4.6], [8, h - 1.6, back + 4.6], [9, h - 5, back + 5]], 1.6, { seg: 24 });
    // the hose hung on the handle, the lance beside it
    for (let i = 0; i < 4; i++) k.ring("accent", C, [0, h * 0.67, back + 11 + i * 1.7], 10 + (i % 2), 0.85, { seg: 30, tubeSeg: 6 });
    k.rod("accent", C, [w / 2 - 5, h * 0.2, 4], [w / 2 - 5, h * 0.6, 2], 1.3, 1.6, 12);
    k.rod("shiny", STEEL, [w / 2 - 5, h * 0.6, 2], [w / 2 - 5, h * 0.94, 0], 0.7, 0.7, 10);
  },

  sackTruck(k, { w, d, h }) {
    const back = -d / 2;
    const x = w / 2 - 9;
    for (const q of [-1, 1]) {
      wheel(k, q * (w / 2 - 4), back + 13, 13, 7, "main");
      tube(k, "main", C, [[q * x, 3, back + 26], [q * x, h * 0.5, back + 22], [q * x, h - 12, back + 16], [q * (x - 1), h - 2, back + 4]], 1.6, { seg: 30 });
      k.rod("accent", C, [q * (x - 0.6), h - 6, back + 9], [q * (x - 1), h - 1.6, back + 2], 2.2, 2.2, 12);
      k.beam("main", C, [q * x, 40, back + 22], [q * x, 14, back + 12], 2, 2);
    }
    k.rod("main", C, [-w / 2 + 6, 13, back + 13], [w / 2 - 6, 13, back + 13], 1.2, 1.2, 10);
    for (const t of [0.18, 0.4, 0.62, 0.82]) k.rod("main", C, [-x, h * t, back + 24 - t * 7], [x, h * t, back + 24 - t * 7], 1.3, 1.3, 10);
    k.beam("main", C, [0, h * 0.18, back + 23], [0, h * 0.82, back + 18.4], 3, 1);
    k.box("shiny", STEEL, -x - 1, x + 1, 0.6, 1.4, back + 25, d / 2);
    k.box("shiny", STEEL, -x - 1, x + 1, 0.6, 12, back + 25, back + 25.8);
  },

  tyreStack(k, { w, h }) {
    const t = h / 4;
    const r = w / 2;
    for (let i = 0; i < 4; i++) {
      const y = i * t;
      const turn = i * 0.4;
      k.turned("main", C, [0, y + 0.4, 0], [[r * 0.6, 0.5], [r * 0.68, 0], [r * 0.93, 0.8], [r, t * 0.2], [r, t * 0.76], [r * 0.93, t - 1.6], [r * 0.68, t - 0.9], [r * 0.6, t - 1.4]], 40);
      // tread grooves
      for (const q of [0.34, 0.5, 0.64]) k.ring("cloth", "#0f1011", [0, y + t * q, 0], r - 0.2, 0.34, { rot: [side, 0, 0], seg: 40, tubeSeg: 4 });
      k.turned("accent", C, [0, y + 1, 0], [[r * 0.6, 0], [r * 0.56, t * 0.4], [r * 0.58, t - 3], [r * 0.6, t - 2.4]], 32);
      for (let s = 0; s < 5; s++) {
        const a = turn + (s / 5) * Math.PI * 2;
        k.beam("accent", C, [Math.cos(a) * r * 0.1, y + t * 0.62, Math.sin(a) * r * 0.1], [Math.cos(a) * r * 0.58, y + t * 0.72, Math.sin(a) * r * 0.58], r * 0.16, 2.4);
      }
      k.drum("accent", C, [0, y + t * 0.5, 0], r * 0.17, t * 0.2, 18);
    }
  },

  trolleyJack(k, { w, d, h }) {
    const f = d / 2;
    for (const q of [-1, 1]) {
      slab(k, "main", C, [[0, 4], [66, 4], [66, 9], [50, 14], [6, 17], [0, 14]], 1.6, placeAt(q * (w / 2 - 7) - 0.8, 0, f - 1, side));
      k.rod("accent", C, [q * (w / 2 - 6), 5, f - 8], [q * (w / 2), 5, f - 8], 5, 5, 20);
      k.rod("accent", C, [q * (w / 2 - 6), 4, f - 62], [q * (w / 2 - 1), 4, f - 62], 4, 4, 18);
    }
    k.box("main", C, -w / 2 + 6, w / 2 - 6, 5, 8, f - 56, f - 40);
    k.beam("main", C, [0, 10, f - 46], [0, 17, f - 12], 8, 4);
    k.drum("cloth", RUBBER, [0, 18, f - 12], 6, 3, 24);
    k.drum("accent", C, [0, 15, f - 12], 6.6, 3, 24);
    k.rod("shiny", STEEL, [0, 12, f - 58], [0, 13, f - 44], 5, 5, 18);
    k.rod("accent", C, [0, 13, f - 58], [0, h - 6, -f + 5], 1.7, 1.5, 14);
    k.rod("cloth", RUBBER, [0, h - 18, -f + 12.6], [0, h, -f + 1.5], 2.1, 2.1, 14);
  },

  carRamps(k, { w, d, h }) {
    const wide = w * 0.36;
    for (const q of [-1, 1]) {
      const cx = q * (w / 2 - wide / 2);
      const f = d / 2;
      // a wedge with a level top and a stop at the end
      const outline: Array<[number, number]> = [[0, 0], [d, 0], [d, 1.6], [d * 0.36, h * 0.74], [d * 0.1, h * 0.74], [d * 0.07, h], [0, h]];
      const place = (x: number) => placeAt(x, 0, -f, -side);
      slab(k, "main", C, outline, wide - 5, place(cx + wide / 2 - 2.5));
      for (const e of [-1, 1]) slab(k, "accent", C, outline.map(([a, b]) => [a, b ? b + 0.8 : 0] as [number, number]), 2.4, place(cx + (e * (wide - 2.4)) / 2 + 1.2));
      for (let i = 0; i < 8; i++) {
        const t = 0.42 + i * 0.07;
        const y = 1.6 + ((1 - t) / 0.64) * (h * 0.74 - 1.6);
        k.box("cloth", "#55595c", cx - wide / 2 + 3, cx + wide / 2 - 3, y - 0.6, y + 0.8, -f + t * d - 0.7, -f + t * d + 0.7);
      }
    }
  },

  chestFreezer(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 3, h - 9, -d / 2 + 0.5, d / 2 - 1.5, 2);
    k.pad("main", C, -w / 2, w / 2, h - 8, h, -d / 2, d / 2, 2.2);
    k.box("cloth", "#77797b", -w / 2 + 1, w / 2 - 1, h - 9, h - 8, -d / 2 + 2, d / 2 - 3);
    k.box("cloth", BLACK, -w / 2 + 5, w / 2 - 5, 0, 4, -d / 2 + 5, d / 2 - 6);
    k.pad("accent", C, -10, 10, h - 8, h - 4.4, d / 2 - 1, d / 2 + 1.6, 1);
    // vents and a little dial, low down
    for (let i = 0; i < 7; i++) k.box("cloth", "#9a9c9d", w / 2 - 26, w / 2 - 8, 9 + i * 2, 9.8 + i * 2, d / 2 - 1.7, d / 2 - 1.3);
    k.rod("cloth", "#3b3d3f", [w / 2 - 32, 15, d / 2 - 1.6], [w / 2 - 32, 15, d / 2], 2.2, 2.2, 18);
    k.rod("leather", "#4b9a58", [w / 2 - 37, 15, d / 2 - 1.6], [w / 2 - 37, 15, d / 2 - 0.8], 0.8, 0.8, 10);
  },

  recyclingBoxes(k, { w, d, h, full }) {
    const n = 3;
    const step = (h - 1) / n;
    for (let i = 0; i < n; i++) {
      const y = i * step;
      const mat = i % 2 ? "accent" : "main";
      const low = step * 0.62;
      openBox(k, mat, C, -w / 2 + 1.5, w / 2 - 1.5, y, y + low, -d / 2 + 1.5, d / 2 - 1.5, 1.2);
      // the back and sides stand taller, leaving a way in at the front
      k.box(mat, C, -w / 2 + 1.5, w / 2 - 1.5, y + low, y + step, -d / 2 + 1.5, -d / 2 + 2.7);
      for (const q of [-1, 1]) slab(k, mat, C, [[0, low], [d - 3, low], [d * 0.5, step], [0, step]], 1.2, placeAt(q * (w / 2 - 2.1) + 0.6, y, -d / 2 + 1.5, -side));
      k.pad(mat, C, -w / 2, w / 2, y + low - 2.4, y + low, d / 2 - 1.8, d / 2, 0.7);
      k.pad("cloth", "#f4f2ec", -7, 7, y + low * 0.36, y + low * 0.66, d / 2 - 1.5, d / 2 - 1.2, 0.1);
      if (!full) continue;
      for (let j = 0; j < 6; j++) {
        const x = -w / 2 + 7 + j * ((w - 14) / 5);
        const z = -2 + ((j * 5) % 11) - 3;
        if (i === 0) k.turned(j % 2 ? "leather" : "shiny", pick(["#3f6b4c", "#6b4a2b", "#cfd8d2"], j), [x, y + 1.4, z], [[0, 0], [3.2, 0], [3.2, 13], [1.2, 18], [1.2, step - 5], [0, step - 5]], 14);
        else if (i === 1) k.pad("cloth", pick(["#e6e1d6", "#c9b38f", "#d8d3c8"], j), x - 4, x + 4, y + 1.4, y + low + (j % 3) * 1.6, z - 8, z + 9, 0.4, { rot: [0, 0, (j % 3) * 0.05 - 0.05] });
        else k.drum("shiny", pick(["#b8bcbe", "#c0392b", "#2f5a86"], j), [x, y + low - 5 + (j % 2) * 2, z + 5], 3.3, 11, 16);
      }
    }
    k.pad("main", C, -w / 2 + 0.8, w / 2 - 0.8, h - 1.4, h, -d / 2 + 0.8, -d / 2 + d * 0.5, 0.6);
  },

  campingGear(k, { w, d, h }) {
    // a cool box, the tent in its bag, two sleeping bags and a rolled mat
    const cw = w * 0.46;
    const cx = -w / 2 + cw / 2;
    k.pad("accent", C, cx - cw / 2, cx + cw / 2, 0, h * 0.5, -d / 2 + 6, d / 2 - 6, 3);
    k.pad("cloth", "#efece4", cx - cw / 2, cx + cw / 2, h * 0.5, h * 0.64, -d / 2 + 6, d / 2 - 6, 2.4);
    tube(k, "cloth", "#efece4", [[cx - cw / 2 + 1, h * 0.5, d / 2 - 6], [cx - cw / 2 + 4, h * 0.38, d / 2 - 1], [cx + cw / 2 - 4, h * 0.38, d / 2 - 1], [cx + cw / 2 - 1, h * 0.5, d / 2 - 6]], 1.2, { seg: 24 });
    const bagR = h * 0.18;
    k.rod("main", C, [cx - cw / 2 + 1, h * 0.64 + bagR, 0], [cx + cw / 2 + 4, h * 0.64 + bagR, 0], bagR, bagR, 24);
    for (const x of [cx - cw * 0.28, cx + cw * 0.28]) k.rod("cloth", BLACK, [x - 1.4, h * 0.64 + bagR, 0], [x + 1.4, h * 0.64 + bagR, 0], bagR + 0.25, bagR + 0.25, 24);
    const sx = w / 2 - w * 0.23;
    const roll = (y: number, z: number, r: number, color: string) => {
      k.rod("cloth", color, [sx - w * 0.2, y + r, z], [sx + w * 0.2, y + r, z], r, r, 22);
      for (const q of [-1, 1]) k.rod("cloth", BLACK, [sx + q * w * 0.12 - 0.8, y + r, z], [sx + q * w * 0.12 + 0.8, y + r, z], r + 0.25, r + 0.25, 22);
      for (const q of [-1, 1]) k.rod("cloth", "#dfd9cc", [sx + q * w * 0.2, y + r, z], [sx + q * (w * 0.2 + 0.4), y + r, z], r * 0.55, r * 0.55, 18);
    };
    roll(0, d * 0.22, d * 0.22, "#2f5a86");
    roll(0, -d * 0.24, d * 0.22, "#8c2b26");
    roll(d * 0.36, 0, d * 0.19, "#5f7f8c");
  },

  golfBag(k, { w, d, h }) {
    const lean = new THREE.Matrix4().makeRotationX(-0.12).setPosition(0, 0, d * 0.16);
    const b = dressKit(3);
    const r = w * 0.36;
    const top = h * 0.7;
    b.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.96, 0], [r, 3], [r * 0.94, top * 0.5], [r, top]], 28);
    b.ring("accent", C, [0, top, 0], r, 1.5, { rot: [side, 0, 0], seg: 30 });
    b.ring("accent", C, [0, 3, 0], r, 1, { rot: [side, 0, 0], seg: 30 });
    b.drum("cloth", BLACK, [0, top - 2.4, 0], r - 1, 0.6, 24);
    b.pad("main", C, -r * 0.75, r * 0.75, 8, top * 0.42, r * 0.6, r * 1.36, 3);
    b.pad("accent", C, -r * 0.6, r * 0.6, top * 0.5, top * 0.7, r * 0.7, r * 1.16, 2.4);
    tube(b, "accent", C, [[-r * 0.4, top - 6, r * 0.9], [-r * 0.95, top * 0.6, r * 1], [-r * 0.6, top * 0.24, r * 1]], 1.7, { seg: 24 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const q = r * (i % 2 ? 0.6 : 0.34);
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q];
      const y = h * (0.86 + (i % 4) * 0.035);
      b.rod("shiny", STEEL, [x, top - 4, z], [x * 1.12, y, z * 1.12], 0.55, 0.55, 8);
      if (i < 3) b.ball("leather", pick(["#26282a", "#8c2b26", "#24384f"], i), [x * 1.2, y + 2, z * 1.2 + 1.5], [4.2, 3.6, 5.4], 14);
      else b.pad("shiny", "#cfd3d5", x * 1.12 - 1, x * 1.12 + 1, y - 1, y + 5, z * 1.12 - 1, z * 1.12 + 6, 0.8, { rot: [0.35, a, 0] });
    }
    k.absorb(b, lean);
    for (const q of [-1, 1]) k.rod("shiny", STEEL, [q * 3, h * 0.55, d * 0.1], [q * w * 0.42, 0.6, d / 2 - 1], 0.7, 0.7, 8);
  },

  surfboard(k, { w, d, h }) {
    const len = Math.hypot(h, d - 8) - 1;
    const b = dressKit(4);
    const plan: Array<[number, number]> = [[0, 0.3], [0.04, 0.46], [0.14, 0.72], [0.3, 0.93], [0.5, 1], [0.68, 0.9], [0.84, 0.62], [0.94, 0.34], [0.985, 0.13], [1, 0.02]];
    loft(b, "main", C, "y", plan.map(([t, r]) => ({ t: t * len, c: [0, Math.max(0, t - 0.7) * 8] as [number, number], r: [(r * w) / 2, 0.9 + r * 2.2] as [number, number] })), { seg: 26, square: 0.3 });
    // stripes down the deck, following its curve
    for (const x of [-4.5, 0, 4.5]) for (let i = 1; i < plan.length - 3; i++) {
      const [a, c] = [plan[i], plan[i + 1]];
      const z = (q: [number, number]) => Math.max(0, q[0] - 0.7) * 8 + 0.9 + q[1] * 2.2;
      b.beam("accent", C, [x, a[0] * len, z(a)], [x, c[0] * len, z(c)], x ? 1.4 : 3, 0.5);
    }
    k.absorb(b, leaning(len, d, 4));
  },

  skis(k, { w, d, h }) {
    const b = dressKit(4);
    const len = Math.hypot(h, d - 10);
    [-0.3, -0.12].forEach((q) => {
      const x = q * w;
      const pts: V3[] = [[x, 0, 0], [x, len * 0.5, 0.6], [x, len * 0.9, 0], [x, len * 0.965, 2], [x, len, 6]];
      for (let j = 0; j < pts.length - 1; j++) b.beam("main", C, pts[j], pts[j + 1], j === 3 ? 5.4 : 7, 1.3);
      b.box("cloth", "#f1efea", x - 1.4, x + 1.4, len * 0.62, len * 0.84, 0.4, 1.3);
      b.pad("leather", BLACK, x - 3, x + 3, len * 0.36, len * 0.44, 0.4, 6, 1.4);
      b.pad("leather", BLACK, x - 3, x + 3, len * 0.52, len * 0.58, 0.4, 5, 1.4);
    });
    [0.18, 0.4].forEach((q) => {
      const x = q * w;
      const top = len * 0.7;
      b.rod("accent", C, [x, 0, 1], [x, top, 1], 0.6, 0.9, 10);
      b.rod("leather", BLACK, [x, top - 11, 1], [x, top, 1], 1.6, 1.7, 12);
      b.ring("leather", BLACK, [x, 7, 1], 4, 0.6, { rot: [side, 0, 0], seg: 20, tubeSeg: 6 });
      tube(b, "cloth", BLACK, [[x, top, 1], [x + 3, top - 5, 2.4], [x + 2, top - 13, 2.4], [x, top - 9, 2]], 0.4, { seg: 20 });
    });
    k.absorb(b, leaning(len, d, 7));
  },

  roofBox(k, { w, d, h }) {
    const b = dressKit(4);
    const shell = (y0: number, y1: number, top: number) =>
      loft(b, "main", C, "z", [
        { t: -w / 2, c: [0, (y0 + y1) / 2], r: [d * 0.36, (y1 - y0) * 0.2] },
        { t: -w * 0.46, c: [0, (y0 + y1) / 2], r: [d * 0.46, (y1 - y0) * 0.46] },
        { t: w * 0.1, c: [0, (y0 + y1) / 2], r: [d / 2, (y1 - y0) / 2] },
        { t: w * 0.4, c: [0, (y0 + y1) / 2 - top], r: [d * 0.42, (y1 - y0) * 0.36] },
        { t: w / 2, c: [0, y0 + (y1 - y0) * 0.24], r: [d * 0.26, (y1 - y0) * 0.14] },
      ], { square: 1.3, seg: 32 });
    shell(4, h, h * 0.1);
    k.absorb(b, placeAt(0, 0, 0, side));
    // the seam, and the feet it rests on
    for (const q of [-1, 1]) {
      k.box("accent", C, -w * 0.44, w * 0.24, h * 0.42, h * 0.42 + 1.2, q * (d / 2 - 0.6) - 0.6, q * (d / 2 - 0.6) + 0.6);
      k.box("cloth", BLACK, q * w * 0.24 - 4, q * w * 0.24 + 4, 0, 6, -d * 0.36, d * 0.36);
    }
    k.rod("accent", C, [-w * 0.1, h * 0.3, d / 2 - 1.4], [-w * 0.1, h * 0.3, d / 2 + 0.4], 1.6, 1.6, 14);
  },

  punchBag(k, { w, d, h }) {
    const back = -d / 2;
    for (const q of [-1, 1]) {
      k.beam("accent", C, [q * 6, 3, back + 6], [q * (w / 2 - 4), 3, d / 2 - 2], 6, 6);
      k.drum("cloth", RUBBER, [q * (w / 2 - 5), 0, d / 2 - 5], 5, 2, 18);
    }
    k.box("accent", C, -w / 2 + 8, w / 2 - 8, 0, 6, back, back + 8);
    k.box("accent", C, -4, 4, 6, h - 4, back + 1, back + 9);
    k.beam("accent", C, [0, h - 4, back + 2], [0, h - 4, d * 0.24], 7, 7);
    k.beam("accent", C, [0, h * 0.74, back + 6], [0, h - 6, back + 36], 5, 5);
    const z = d * 0.2;
    const top = h * 0.82;
    const r = 17;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      k.rod("shiny", STEEL, [0, h - 9, z], [Math.cos(a) * r * 0.8, top, z + Math.sin(a) * r * 0.8], 0.4, 0.4, 6);
    }
    k.rod("shiny", STEEL, [0, h - 9, z], [0, h - 6, z], 1, 1, 8);
    k.turned("main", C, [0, h * 0.27, z], [[0, 0], [r * 0.9, 0], [r, 2.4], [r, top - h * 0.27 - 2.4], [r * 0.9, top - h * 0.27], [0, top - h * 0.27]], 30);
    for (const y of [0.4, 0.68]) k.drum("cloth", "#f1efea", [0, h * y, z], r + 0.15, 1.6, 30);
  },

  tableTennis(k, { w, d, h, full }) {
    const top = h - 15;
    for (const q of [-1, 1]) {
      const [x0, x1] = q < 0 ? [-w / 2, -0.6] : [0.6, w / 2];
      k.box("main", C, x0, x1, top - 2.4, top, -d / 2, d / 2);
      k.box("cloth", "#f4f3ee", x0, x1, top, top + 0.1, -0.2, 0.2);
      for (const z of [-1, 1]) k.box("cloth", "#f4f3ee", x0, x1, top, top + 0.1, z * (d / 2 - 1) - 1, z * (d / 2 - 1) + 1);
      k.box("cloth", "#f4f3ee", q * (w / 2 - 1) - 1, q * (w / 2 - 1) + 1, top, top + 0.1, -d / 2, d / 2);
      k.box("accent", C, x0 + 3, x1 - 3, top - 7, top - 2.4, -d / 2 + 6, -d / 2 + 9);
      k.box("accent", C, x0 + 3, x1 - 3, top - 7, top - 2.4, d / 2 - 9, d / 2 - 6);
      for (const z of [-1, 1]) {
        k.box("accent", C, q * (w / 2 - 28) - 2, q * (w / 2 - 28) + 2, 0, top - 2.4, z * (d / 2 - 18) - 2, z * (d / 2 - 18) + 2);
        k.box("accent", C, q * 26 - 2, q * 26 + 2, 10, top - 2.4, z * (d / 2 - 18) - 2, z * (d / 2 - 18) + 2);
        k.rod("cloth", RUBBER, [q * 26 - 1.6, 5, z * (d / 2 - 18)], [q * 26 + 1.6, 5, z * (d / 2 - 18)], 5, 5, 18);
      }
      k.box("accent", C, q * 26 - 1.4, q * 26 + 1.4, 12, 15, -d / 2 + 18, d / 2 - 18);
    }
    // the net: strings close enough to read as mesh
    const nz = d / 2;
    for (const z of [-1, 1]) k.rod("accent", C, [0, top - 4, z * nz], [0, h, z * nz], 0.9, 0.9, 10);
    k.box("cloth", "#f4f3ee", -0.3, 0.3, h - 1.6, h - 0.2, -nz, nz);
    for (let i = 0; i <= 40; i++) k.box("cloth", "#3a3d40", -0.1, 0.1, top + 0.4, h - 1.6, -nz + (i * 2 * nz) / 40 - 0.1, -nz + (i * 2 * nz) / 40 + 0.1);
    for (let y = top + 2; y < h - 2; y += 2.4) k.box("cloth", "#3a3d40", -0.1, 0.1, y, y + 0.2, -nz, nz);
    if (!full) return;
    for (const [x, z, color, turn] of [[-w * 0.32, 24, "#a32c26", 0.6], [w * 0.3, -30, "#a32c26", 2.4]] as const) {
      const bat = dressKit(1);
      bat.drum("cloth", OAK, [0, 0.1, 0], 7.8, 0.7, 26);
      bat.drum("cloth", color, [0, 0.8, 0], 7.7, 0.35, 26);
      bat.pad("cloth", OAK, -1.5, 1.5, 0.1, 2, 7, 17, 0.8);
      k.absorb(bat, placeAt(x, top, z, turn));
    }
    k.ball("cloth", "#fbfaf5", [-w * 0.24, top + 2, 8], 2, 14);
  },

  hoseReel(k, { w, d, h }) {
    const back = -d / 2;
    const cy = h / 2;
    k.pad("main", C, -9, 9, cy - 13, cy + 13, back, back + 2.4, 1);
    k.box("main", C, -4, 4, cy - 3, cy + 3, back + 2, back + 9);
    const r = Math.min(w, h) / 2;
    const [z0, z1] = [back + 7, d / 2 - 5];
    for (const z of [z0, z1]) {
      k.ring("main", C, [0, cy, z], r - 1, 1, { seg: 40, tubeSeg: 8 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.beam("main", C, [0, cy, z], [Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), z], 2.6, 1);
      }
    }
    k.rod("main", C, [0, cy, z0], [0, cy, z1], r * 0.4, r * 0.4, 24);
    const n = Math.max(3, Math.floor((z1 - z0 - 2) / 2));
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) k.ring("accent", C, [0, cy, z0 + 2 + (i * (z1 - z0 - 4)) / (n - 1)], r * (0.62 + layer * 0.13), 1.05, { seg: 34, tubeSeg: 6 });
    k.rod("main", C, [r * 0.55, cy + r * 0.3, z1], [r * 0.55, cy + r * 0.3, d / 2], 1.3, 1.3, 12);
    tube(k, "accent", C, [[r * 0.74, cy, z1 - 3], [r * 0.8, cy - r * 0.5, z1 - 2], [r * 0.5, 4, z1 - 1]], 1.05, { seg: 20 });
    k.rod("leather", "#d9742b", [r * 0.5, 5, z1 - 1], [r * 0.42, 0, z1 - 0.6], 1.6, 1.1, 12);
  },

  fireExtinguisher(k, { w, d, h }) {
    const back = -d / 2;
    const r = Math.min(w, d) * 0.44;
    const z = back + 2 + r;
    k.box("accent", C, -4, 4, h * 0.24, h * 0.8, back, back + 1.4);
    k.turned("main", C, [0, 0, z], [[0, 0], [r * 0.9, 0], [r, 1.4], [r, h * 0.7], [r * 0.72, h * 0.8], [r * 0.3, h * 0.84], [0, h * 0.84]], 28);
    k.drum("cloth", "#f3f1ea", [0, h * 0.26, z], r + 0.12, h * 0.24, 28);
    k.drum("cloth", BLACK, [0, h * 0.42, z], r + 0.16, h * 0.06, 28);
    k.drum("shiny", STEEL, [0, h * 0.84, z], r * 0.28, h * 0.05, 14);
    k.beam("accent", C, [-1, h * 0.9, z], [w * 0.42, h * 0.97, z], 1.4, 2.6);
    k.beam("accent", C, [-1, h * 0.87, z], [w * 0.36, h * 0.85, z], 1.2, 2.6);
    k.rod("shiny", "#e8e6df", [0, h * 0.89, z + 1], [0, h * 0.89, z + 3], 1.5, 1.5, 14);
    tube(k, "accent", C, [[-1, h * 0.88, z], [-r * 0.9, h * 0.84, z + 1], [-r - 0.6, h * 0.6, z + 2], [-r - 0.4, h * 0.34, z + 2]], 0.8, { seg: 24 });
    k.rod("accent", C, [-r - 0.4, h * 0.36, z + 2], [-r - 0.2, h * 0.2, z + 2], 0.9, 1.7, 12);
  },

  boiler(k, { w, d, h }) {
    const y0 = h * 0.26;
    k.pad("main", C, -w / 2, w / 2, y0, h, -d / 2, d / 2, 1.8);
    k.box("cloth", "#c9c8c3", -w / 2 + 0.6, w / 2 - 0.6, y0 + 11, y0 + 11.3, d / 2 - 0.3, d / 2 + 0.06);
    k.pad("cloth", "#2b2d2f", -7, 7, y0 + 3, y0 + 8.4, d / 2 - 0.4, d / 2 + 0.4, 0.3);
    k.box("glow", "#ffffff", -5, -1, y0 + 4.6, y0 + 7, d / 2 + 0.3, d / 2 + 0.5);
    for (const x of [-12, 12]) k.rod("cloth", "#d8d6d0", [x, y0 + 5.6, d / 2 - 0.4], [x, y0 + 5.6, d / 2 + 1.4], 2.2, 2.2, 18);
    // copper pipes down to the floor side, a tap on each
    for (const [x, r] of [[-14, 1.1], [-7, 1.1], [0, 0.8], [7, 1.1], [14, 1.1]]) {
      k.rod("accent", C, [x, 0, -2], [x, y0, -2], r, r, 12);
      k.rod("shiny", "#c9a24a", [x, y0 - 8, -2], [x, y0 - 5, -2], r + 0.6, r + 0.6, 10);
      if (x) k.box("leather", x < 0 ? "#c0392b" : "#2f5a86", x - 0.6, x + 3.4, y0 - 7, y0 - 6, -0.4, 0.4);
    }
  },

  fuseBox(k, { w, d, h }) {
    const z = d / 2;
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, z - 2, 1.2);
    k.box("cloth", "#d9d7d1", -w / 2 + 2.6, w / 2 - 2.6, h * 0.3, h * 0.72, z - 2.2, z - 1.6);
    const n = Math.max(4, Math.floor((w - 10) / 2.4));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 5 + (i * (w - 10)) / n;
      k.box("cloth", "#fbfaf6", x + 0.1, x + 2.1, h * 0.36, h * 0.66, z - 1.7, z - 0.8);
      k.box("accent", C, x + 0.6, x + 1.6, h * 0.48, h * 0.58, z - 0.9, z);
    }
    // the clear lid, a warning label
    k.box("glass", "#cfd6d8", -w / 2 + 2, w / 2 - 2, h * 0.26, h * 0.76, z - 0.2, z);
    k.panel("cloth", "#e0b02c", [[-w / 2 + 4, h * 0.8, z - 1.9], [-w / 2 + 8, h * 0.8, z - 1.9], [-w / 2 + 6, h * 0.93, z - 1.9]]);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
