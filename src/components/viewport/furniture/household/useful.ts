"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, foldedStack, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, bottle, front, openBox, pick, tube, type Recipe } from "./parts";

/** Kitchen, bathroom, laundry, office and hallway pieces, and things that hang on the wall. */

/** A towel over a bar that runs along X at (y, z): it hangs `len` down the front and a little less down the back. */
function hungTowel(k: DressKit, mat: "accent" | "cloth", color: string, x0: number, x1: number, y: number, z: number, len: number, bar = 1.3) {
  k.pad(mat, color, x0, x1, y - len, y + bar, z + bar, z + bar + 1.5, 0.7);
  k.pad(mat, color, x0, x1, y - len * 0.8, y + bar, z - bar - 1.5, z - bar, 0.7);
  k.pad(mat, color, x0, x1, y + bar - 0.4, y + bar + 1.3, z - bar - 1.4, z + bar + 1.4, 0.8);
  for (const f of [0.1, 0.14]) k.box("cloth", "#ffffff", x0 + 0.2, x1 - 0.2, y - len * (1 - f), y - len * (1 - f) + 0.7, z + bar + 1.45, z + bar + 1.6);
}

/** Washing over a rail that runs along Z: a flat garment outline each side of it. */
function hungWashing(k: DressKit, color: string, x: number, y: number, z: number, wide: number, len: number, kind: number) {
  const h = wide / 2;
  const shapes: Array<Array<[number, number]>> = [
    [[-h, 0], [h, 0], [h, -len], [-h, -len]],
    [[-h * 0.62, 0], [h * 0.62, 0], [h, -len * 0.16], [h * 0.84, -len * 0.42], [h * 0.62, -len * 0.34], [h * 0.64, -len], [-h * 0.64, -len], [-h * 0.62, -len * 0.34], [-h * 0.84, -len * 0.42], [-h, -len * 0.16]],
    [[-h * 0.6, 0], [h * 0.6, 0], [h * 0.68, -len], [h * 0.12, -len], [0, -len * 0.34], [-h * 0.12, -len], [-h * 0.68, -len]],
  ];
  const mat = color === "accent" ? "accent" : "cloth";
  const c = color === "accent" ? C : color;
  for (const s of [-1, 1]) slab(k, mat, c, shapes[kind % 3].map(([a, b]) => [a, s < 0 ? b * 0.7 : b] as [number, number]), 0.7, placeAt(x + s * 0.9 - 0.35, y + 0.6, z, Math.PI / 2), 0.2);
}

export const USEFUL = {
  kitchenTrolley(k, { w, d, h, full }) {
    const wheels = 7;
    const x = w / 2 - 6;
    const z = d / 2 - 3;
    k.pad("accent", C, -w / 2 + 3, w / 2, h - 4, h, -d / 2, d / 2, 0.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("main", C, sx * x - 2, sx * x + 2, wheels, h - 4, sz * z - 2, sz * z + 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod("cloth", BLACK, [sx * x - 1.2, 3.6, sz * z], [sx * x + 1.2, 3.6, sz * z], 3.6, 3.6, 16);
    // a drawer each side under the top, then two slatted shelves
    k.box("main", C, -x, x, h - 20, h - 4, -z, z - 1);
    for (const s of [-1, 1]) front(k, s < 0 ? -x + 2 : 0, s < 0 ? 0 : x - 2, h - 19.5, h - 4.5, z - 1);
    const shelves = [wheels + 5, wheels + 5 + (h - 32) * 0.5];
    for (const y of shelves) {
      for (const q of [-1, 1]) k.box("main", C, -x, x, y - 4, y, q * z - 1, q * z + 1);
      for (let i = 0; i < 7; i++) k.box("main", C, -x, x, y - 1.6, y, -z + (i * 2 * z) / 7 + 0.5, -z + ((i + 1) * 2 * z) / 7 - 0.5);
    }
    // a rail at one end, with a tea towel
    k.rod("metal", C, [-w / 2 + 1.2, h - 9, -z + 4], [-w / 2 + 1.2, h - 9, z - 4], 0.9);
    for (const q of [-1, 1]) k.rod("metal", C, [-x, h - 9, q * (z - 5)], [-w / 2 + 1.2, h - 9, q * (z - 5)], 0.7);
    if (!full) return;
    const clear = shelves[1] - shelves[0] - 6;
    const pan = (px: number, y: number, r: number, ph: number, color: string) => {
      k.turned("leather", color, [px, y, 0], [[0, 0], [r * 0.92, 0], [r, 1], [r, ph], [r * 0.94, ph], [r * 0.94, 1.4], [0, 1.4]], 26);
      k.turned("leather", color, [px, y + ph, 0], [[r * 1.02, 0], [r * 0.9, 1.2], [0, 2.4]], 26);
      k.ball("shiny", STEEL, [px, y + ph + 3, 0], 1.3, 10);
      for (const s of [-1, 1]) k.pad("leather", color, px + s * (r + 1.4) - 1.6, px + s * (r + 1.4) + 1.6, y + ph * 0.66, y + ph * 0.66 + 1.4, -3, 3, 0.6);
    };
    pan(-x * 0.55, shelves[1], Math.min(12, z * 0.7), Math.min(11, clear * 0.5), "#b8473f");
    pan(x * 0.02, shelves[1], Math.min(9, z * 0.6), Math.min(9, clear * 0.4), "#2f5d62");
    k.turned("leather", "#efe9dc", [x * 0.56, shelves[1], 0], [[0, 0], [6, 0], [12, 7], [13, 9], [12, 9], [5.6, 1], [0, 1]], 26);
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-x + 5, -2] : [2, x - 5];
      openBox(k, "cloth", "#c2a06c", a, b, shelves[0], shelves[0] + Math.min(16, clear * 0.7), -z + 4, z - 2, 1.4);
      for (let i = 1; i < 4; i++) k.box("cloth", "#a5834f", a - 0.2, b + 0.2, shelves[0] + i * 3.6, shelves[0] + i * 3.6 + 0.6, -z + 3.8, z - 1.8);
      for (let i = 0; i < 6; i++) k.ball(i % 2 ? "leather" : "cloth", s < 0 ? pick(["#c9a36a", "#b98f58"], i) : pick(["#d9762f", "#8fae4f", "#b23a34"], i), [a + 6 + (i % 3) * ((b - a - 12) / 2), shelves[0] + Math.min(13, clear * 0.6), (i < 3 ? -1 : 1) * z * 0.36], 4.2, 12);
    }
    k.pad("cloth", "#dfe6e6", -w / 2, -w / 2 + 2.4, h - 40, h - 7.6, -9, 9, 0.6);
    for (const q of [-6, -3, 5]) k.box("cloth", "#5d8aa8", -w / 2 - 0.05, -w / 2 + 0.4, h - 40, h - 7.6, q, q + 0.9);
  },

  wineRack(k, { w, d, h, full }) {
    const cols = Math.max(2, Math.round((w - 4) / 10));
    const rows = Math.max(2, Math.round((h - 8) / 10.5));
    const cw = (w - 4) / cols;
    const ch = (h - 6) / rows;
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.box("main", C, s * (w / 2 - 2), (s * w) / 2, 0, h, q * (d / 2 - 2.6) - 1.2, q * (d / 2 - 2.6) + 1.2);
    k.box("main", C, -w / 2, w / 2, h - 2, h, -d / 2, d / 2);
    for (let r = 0; r < rows; r++) {
      const y = 4 + r * ch;
      for (const q of [-1, 1]) {
        // each rail is scooped where a bottle lies
        const pts: Array<[number, number]> = [[-w / 2 + 2, 0], [w / 2 - 2, 0], [w / 2 - 2, 4]];
        for (let c = cols - 1; c >= 0; c--) for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI;
          pts.push([-w / 2 + 2 + (c + 0.5) * cw + Math.cos(a) * 3.8, 4 - Math.sin(a) * 2.6]);
        }
        pts.push([-w / 2 + 2, 4]);
        slab(k, "main", C, pts, 2, placeAt(0, y, q * (d / 2 - 2.6) - 1));
      }
      if (!full) continue;
      for (let c = 0; c < cols; c++) {
        if ((r * 3 + c * 5) % 7 === 3) continue;
        const color = pick(["#22301f", "#3a4a2a", "#1f2a24", "#6a5a2a"], r + c);
        const b = dressKit(1);
        bottle(b, [0, 0, 0], d - 0.4, color, "#efe6d6", pick(["#7d2f35", "#c9a24a", "#26241f", "#2f4858"], r * 2 + c));
        k.absorb(b, new THREE.Matrix4().makeTranslation(-w / 2 + 2 + (c + 0.5) * cw, y + 5, -d / 2 + 0.2).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
      }
    }
  },

  towelRail(k, { w, d, h, full }) {
    const x = w / 2 - 1.8;
    const z = d / 2 - 4.4;
    for (const s of [-1, 1]) {
      k.rod("main", C, [s * x, 0, z], [s * x, h, z], 1.7, 1.7, 16);
      for (const y of [h * 0.12, h * 0.88]) k.rod("main", C, [s * x, y, z], [s * x, y, -d / 2], 1.1);
    }
    // bars in three sets, with room between them for towels
    const n = Math.max(6, Math.round(h / 7));
    for (let i = 0; i < n; i++) {
      if (i % 6 === 5 && i < n - 1) continue;
      const y = 4 + (i * (h - 8)) / (n - 1);
      k.rod("main", C, [-x, y, z + 0.6], [x, y, z + 0.6], 1.1, 1.1, 12);
    }
    k.rod("main", C, [x, 0, z], [x, 3, z], 2.4, 2.4, 16);
    if (!full) return;
    hungTowel(k, "accent", C, -x + 5, x - 5, h - 4, z + 0.6, h * 0.42, 1.8);
    hungTowel(k, "cloth", "#8fa3a6", -x + 8, x - 12, h * 0.36, z + 0.6, h * 0.26, 1.8);
  },

  toiletRollStand(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r, 0], [r, 1], [r * 0.9, 1.6], [0, 1.6]], 30);
    k.rod("main", C, [-4, 1, -2], [-4, h - 1, -2], 0.8);
    tube(k, "main", C, [[-4, h - 3, -2], [-3.4, h - 0.8, -2], [0, h - 0.8, -2], [r * 0.95, h - 0.8, -2]], 0.8);
    k.ball("main", C, [r * 0.95, h - 0.8, -2], 1.1, 10);
    const roll = (at: V3, flat: boolean) => {
      const len = 9.6;
      const a: V3 = flat ? at : [at[0] - len / 2, at[1], at[2]];
      const b: V3 = flat ? [at[0], at[1] + len, at[2]] : [at[0] + len / 2, at[1], at[2]];
      const e = 0.05;
      k.rod("white", C, a, b, 5.4, 5.4, 26);
      k.rod("cloth", "#a89478", flat ? [a[0], a[1] - e, a[2]] : [a[0] - e, a[1], a[2]], flat ? [b[0], b[1] + e, b[2]] : [b[0] + e, b[1], b[2]], 2.1, 2.1, 16);
    };
    roll([2.6, h - 4, -2], false);
    k.box("white", C, -2.2, 7.4, h - 16, h - 4, 3.2, 3.4);
    // spares on their own post
    k.rod("main", C, [2.4, 1, 0.5], [2.4, 33, 0.5], 0.7);
    for (let i = 0; i < 3; i++) roll([2.4, 1.8 + i * 9.8, 0.5], true);
  },

  clothesAirer(k, { w, d, h, full }) {
    const mid = w * 0.24;
    // the flat middle, legs crossing under it, and a wing raised at each end
    for (const q of [-1, 1]) {
      const z = q * (d / 2 - 1.2);
      k.rod("main", C, [-mid, h * 0.84, z], [mid, h * 0.84, z], 1.1);
      for (const s of [-1, 1]) {
        k.rod("main", C, [s * mid * 0.9, 0.8, z], [-s * mid * 0.9, h * 0.84, z], 1.1);
        k.rod("main", C, [s * mid, h * 0.84, z], [s * (w / 2 - 1), h - 1, z], 1);
        k.rod("main", C, [s * mid * 0.35, h * 0.62, z], [s * w * 0.38, h * 0.92, z], 0.6);
      }
    }
    for (const s of [-1, 1]) k.rod("main", C, [s * mid * 0.9, 1, -d / 2 + 1], [s * mid * 0.9, 1, d / 2 - 1], 1);
    const rails: Array<[number, number]> = [];
    for (let i = 0; i <= 6; i++) rails.push([-mid + (i * mid) / 3, h * 0.84]);
    for (const s of [-1, 1]) for (let i = 1; i <= 4; i++) rails.push([s * (mid + (i * (w / 2 - 1 - mid)) / 4), h * 0.84 + (i * (h * 0.16 - 1)) / 4]);
    for (const [x, y] of rails) k.rod("main", C, [x, y, -d / 2 + 1], [x, y, d / 2 - 1], 0.6, 0.6, 8);
    if (!full) return;
    const wash = ["accent", "#efe9dc", "#d98f7a", "#3d4a5c", "accent", "#cfd8d2", "#b08c63", "#efe9dc"];
    rails.forEach(([x, y], i) => {
      if (i % 5 === 2) return;
      const len = [44, 52, 56][i % 3] * (h / 96);
      if (i % 4 === 3) for (const q of [-1, 0, 1]) hungWashing(k, pick(wash, i + q), x, y, q * d * 0.28, 11, 20 * (h / 96), 0);
      else hungWashing(k, pick(wash, i), x, y, 0, Math.min(d - 6, 46), len, i);
    });
  },

  stickVacuum(k, { w, d, h }) {
    const z = 1;
    // the stand: a base and a post behind
    k.pad("cloth", "#e6e4df", -w / 2 + 2, w / 2 - 2, 0, 2, -d / 2, d / 2 - 6, 0.8);
    k.beam("cloth", "#e6e4df", [0, 1, -d / 2 + 3], [0, h * 0.9, -d / 2 + 3], 4.4, 2.4);
    // the floor head, the wand, then the motor and dust cup up at the handle
    k.pad("cloth", "#3a3c3f", -w / 2, w / 2, 2, 8, 0, d / 2, 2.4);
    k.rod("accent", C, [-w / 2 + 1, 5, d / 2 - 3.4], [w / 2 - 1, 5, d / 2 - 3.4], 2.7, 2.7, 16);
    k.rod("cloth", "#3a3c3f", [0, 7, z + 2], [0, 15, z], 2.6, 2.2, 14);
    k.rod("main", C, [0, 14, z], [0, h * 0.68, z], 1.9, 1.9, 18);
    k.rod("cloth", "#8d9094", [0, h * 0.66, z], [0, h * 0.72, z], 2.6, 3.2, 18);
    k.rod("glass", "#cfd8dc", [0, h * 0.7, z + 1], [0, h * 0.86, z + 1], 5.4, 5.4, 26);
    k.rod("main", C, [0, h * 0.71, z + 1], [0, h * 0.84, z + 1], 3.2, 3.6, 20);
    k.rod("main", C, [0, h * 0.85, z + 1], [0, h * 0.93, z + 1], 5.6, 5.2, 26);
    k.rod("cloth", "#3a3c3f", [0, h * 0.93, z + 1], [0, h, z + 1], 5, 4.4, 26);
    for (let i = 0; i < 10; i++) k.box("cloth", "#8d9094", Math.cos((i / 10) * 6.283) * 5 - 0.5, Math.cos((i / 10) * 6.283) * 5 + 0.5, h * 0.945, h * 0.985, z + 1 + Math.sin((i / 10) * 6.283) * 4.8 - 0.5, z + 1 + Math.sin((i / 10) * 6.283) * 4.8 + 0.5);
    tube(k, "cloth", "#3a3c3f", [[0, h * 0.96, z - 3], [0, h * 0.95, z - 8], [0, h * 0.86, z - 9], [0, h * 0.78, z - 8]], 1.7);
    k.pad("cloth", "#3a3c3f", -3.4, 3.4, h * 0.71, h * 0.79, -d / 2 + 3, z - 4, 1.4);
    k.ball("accent", C, [0, h * 0.905, z - 7], 1.3, 10);
  },

  mopBucket(k, { w, d, h }) {
    const by = Math.min(28, h * 0.24);
    const r = w / 2;
    const s: V3 = [1, 1, d / w];
    const wall = new THREE.LatheGeometry([[0, 0], [r * 0.76, 0], [r * 0.94, by], [r, by], [r, by - 2], [r * 0.95, by - 2], [r * 0.91, by], [r * 0.73, 1.2], [0, 1.2]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
    wall.scale(...s);
    wall.computeVertexNormals();
    k.add("main", C, wall);
    const water = new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.3, 36);
    water.scale(...s);
    water.translate(0, by * 0.66, 0);
    k.add("shiny", "#a9c9d2", water);
    tube(k, "metal", C, [[-r * 0.97, by - 1, 0], [-r * 0.8, by + 7, d * 0.2], [0, by + 10, d * 0.28], [r * 0.8, by + 7, d * 0.2], [r * 0.97, by - 1, 0]], 0.5);
    // the wringer, with the mop standing in it
    k.turned("cloth", "#e9e6df", [w * 0.18, by - 7, 0], [[4, 0], [8.6, 7], [9.4, 8], [8, 8], [3.6, 1]], 24);
    const [a, b]: [V3, V3] = [[w * 0.16, by * 0.8, 0], [-w * 0.24, h - 1, -d * 0.24]];
    k.rod("accent", C, a, b, 1.2, 1.2, 14);
    k.ball("accent", C, b, 1.6, 12);
    k.rod("main", C, [w * 0.14, by * 1.0, -0.4], [w * 0.1, by * 1.4, -1.6], 3, 1.8, 14);
    for (let i = 0; i < 26; i++) {
      const t = (i / 26) * Math.PI * 2;
      const out = k.between(5, 8);
      const cx = w * 0.17;
      tube(k, "white", C, [[cx + Math.cos(t) * 1.6, by + 1.4, Math.sin(t) * 1.6], [cx + Math.cos(t) * out * 0.8, by + 0.6, Math.sin(t) * out * 0.8], [cx + Math.cos(t) * out, by - k.between(4, 7), Math.sin(t) * out]], 0.75, { seg: 6 });
    }
  },

  stepladder(k, { w, d, h }) {
    const x = w / 2 - 1.5;
    const platform = h * 0.66;
    const zP = -d * 0.08;
    const front0: V3 = [0, 0, d / 2 - 2];
    // front legs run on up to a hoop to hold
    const at = (y: number): number => front0[2] + ((zP + 6 - front0[2]) * y) / platform;
    for (const s of [-1, 1]) {
      k.beam("metal", C, [s * x, 0, at(0)], [s * (x - 3), platform, at(platform)], 2.4, 5);
      k.beam("main", C, [s * x, 0, at(0)], [s * (x - 3), platform, at(platform)], 2.6, 4.4);
      k.rod("main", C, [s * (x - 3), platform - 2, at(platform)], [s * (x - 4), h - 5, at(platform) - 10], 1.4);
      k.beam("main", C, [s * (x - 1), 0, -d / 2 + 2], [s * (x - 4), platform - 1, zP - 4], 2, 3.4);
      k.pad("cloth", BLACK, s * x - 2, s * x + 2, 0, 3, at(0) - 3.4, at(0) + 2, 0.8);
      k.pad("cloth", BLACK, s * (x - 1) - 1.8, s * (x - 1) + 1.8, 0, 3, -d / 2, -d / 2 + 4.4, 0.8);
    }
    tube(k, "main", C, [[-x + 4, h - 6, at(platform) - 9.8], [-x + 6, h - 1.6, at(platform) - 11], [0, h - 1.4, at(platform) - 11], [x - 6, h - 1.6, at(platform) - 11], [x - 4, h - 6, at(platform) - 9.8]], 1.6);
    const steps = Math.max(2, Math.round(platform / 25));
    for (let i = 1; i <= steps; i++) {
      const y = (i * platform) / steps;
      const last = i === steps;
      const z = at(y);
      k.pad("accent", C, -x + 2, x - 2, y - 2.4, y, last ? zP - 8 : z - 7, z + 5, 0.8);
      for (let g = 0; g < 4; g++) k.box("cloth", "#55575a", -x + 5, x - 5, y, y + 0.2, z + 3 - g * 2.6, z + 3.8 - g * 2.6);
    }
    for (const y of [h * 0.18, h * 0.42]) k.rod("main", C, [-x + 2, y, -d / 2 + 2 + ((zP - 4 + d / 2 - 2) * y) / platform], [x - 2, y, -d / 2 + 2 + ((zP - 4 + d / 2 - 2) * y) / platform], 1);
  },

  filingCabinet(k, { w, d, h }) {
    const zF = d / 2 - 3.6;
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, zF, 0.8);
    const n = Math.max(2, Math.round(h / 34));
    for (let i = 0; i < n; i++) {
      const y0 = 3 + (i * (h - 5)) / n;
      const y1 = 3 + ((i + 1) * (h - 5)) / n - 1;
      k.pad("main", C, -w / 2 + 1, w / 2 - 1, y0, y1, zF - 0.4, zF + 1.8, 0.8);
      k.box("metal", C, -7, 7, y1 - 11, y1 - 9.6, zF + 2.4, zF + 3.6);
      for (const s of [-1, 1]) k.box("metal", C, s * 7 - 0.6, s * 7 + 0.6, y1 - 11, y1 - 9.6, zF + 1.6, zF + 3.6);
      k.box("metal", C, -4.6, 4.6, y1 - 7, y1 - 3, zF + 1.8, zF + 2.1);
      k.box("white", C, -4, 4, y1 - 6.5, y1 - 3.5, zF + 2.1, zF + 2.2);
    }
    k.rod("shiny", STEEL, [w / 2 - 5, h - 6, zF + 1.8], [w / 2 - 5, h - 6, zF + 2.3], 1.2, 1.2, 14);
  },

  umbrellaStand(k, { w, h }) {
    const r = w / 2;
    const body = h * 0.56;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.82, 0], [r * 0.82, body], [r * 0.9, body], [r * 0.9, body + 1.2], [r * 0.76, body + 1.2], [r * 0.76, 1.4], [0, 1.4]], 36);
    for (const y of [body * 0.12, body * 0.88]) k.ring("main", C, [0, y, 0], r * 0.83, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 36, tubeSeg: 6 });
    // a furled umbrella with a crook handle, another, and a stick umbrella
    const list = [["accent", C, -0.2, 0.22, 1], ["cloth", "#2f4858", 0.32, 0.12, 0.95], ["cloth", "#c9a24a", 0.02, -0.4, 0.9]] as const;
    list.forEach(([mat, color, fx, fz, tall], i) => {
      const top = h * tall - 5;
      const foot: V3 = [fx * r * 0.6, 2, fz * r * 0.6];
      const to = (f: number): V3 => [foot[0] * (1 + f * 0.9), 2 + (top - 2) * f, foot[2] * (1 + f * 0.9)];
      k.rod(mat, color, to(0.08), to(0.5), 1, 3, 9);
      k.rod(mat, color, to(0.5), to(0.84), 3, 1.6, 9);
      k.rod("cloth", "#efe6d6", to(0.62), to(0.64), 3, 3, 12);
      k.rod("leather", "#6b4a33", to(0.83), to(1), 0.9, 0.9, 10);
      const [x, y, z] = to(1);
      const s = i === 1 ? -1 : 1;
      if (i < 2) tube(k, "leather", "#6b4a33", [[x, y - 1, z], [x + s * 0.6, y + 3, z], [x + s * 3, y + 4.2, z], [x + s * 5.4, y + 2.6, z], [x + s * 5.8, y - 0.6, z]], 0.95);
      else k.ball("leather", "#6b4a33", [x, y + 1.6, z], [1.8, 2.4, 1.8], 12);
    });
  },

  keyHooks(k, { w, d, h, full }) {
    const back = -d / 2;
    k.pad("main", C, -w / 2, w / 2, h * 0.4, h - 1.6, back, back + 1.6, 0.5);
    k.box("main", C, -w / 2, w / 2, h - 1.8, h, back, d / 2);
    const n = Math.max(3, Math.round(w / 8));
    const y = h * 0.58;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      k.rod("metal", C, [x, y, back + 1.4], [x, y, back + 2.4], 1.3, 1.3, 14);
      tube(k, "metal", C, [[x, y, back + 2.2], [x, y - 2, back + 3.4], [x, y - 2.2, back + 5], [x, y - 0.6, back + 5.8]], 0.4);
      if (!full || i % 4 === 2) continue;
      const z = back + 4.4;
      k.ring("shiny", STEEL, [x, y - 4, z], 1.6, 0.16, { seg: 18, tubeSeg: 5 });
      for (const [j, a] of [[0, -0.22], [1, 0.16]] as const) {
        const m = dressKit(1);
        m.rod("shiny", j ? "#c9a24a" : STEEL, [0, -1.4, 0], [0, -1.4, 0.25], 1.1, 1.1, 14);
        m.box("shiny", j ? "#c9a24a" : STEEL, -0.35, 0.35, -6, -2, 0, 0.25);
        m.box("shiny", j ? "#c9a24a" : STEEL, 0.3, 1, -5.8, -4.6, 0, 0.25);
        k.absorb(m, new THREE.Matrix4().makeTranslation(x, y - 5, z + j * 0.4).multiply(new THREE.Matrix4().makeRotationZ(a)));
      }
      k.pad("leather", pick(["#b8473f", "#2f5d62", "#8a5a3a"], i), x + 0.8, x + 2.6, y - h * 0.42, y - 5, z - 0.6, z - 0.2, 0.15, { rot: [0, 0, 0.14] });
    }
  },

  wallClock(k, { w, d, h }) {
    const r = Math.min(w, h) / 2;
    const cy = h / 2;
    const back = -d / 2;
    const zF = d / 2;
    k.rod("accent", C, [0, cy, back], [0, cy, zF - 1.6], r * 0.93, r * 0.93, 48);
    k.ring("main", C, [0, cy, 0], r - d * 0.36, d * 0.36, { seg: 56, tubeSeg: 12 });
    k.rod("main", C, [0, cy, back], [0, cy, back + 1], r * 0.98, r * 0.98, 48);
    const z = zF - 1.6;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const len = big ? r * 0.12 : r * 0.04;
      const wide = big ? 0.55 : 0.16;
      const m = dressKit(1);
      m.box("main", C, -wide, wide, r * 0.88 - len, r * 0.88, 0, 0.12);
      k.absorb(m, new THREE.Matrix4().makeTranslation(0, cy, z).multiply(new THREE.Matrix4().makeRotationZ(-a)));
    }
    // ten past ten
    for (const [ang, len, t] of [[-Math.PI / 3 + 0.09, 0.48, 1.3], [Math.PI / 3, 0.7, 0.9]] as const) k.beam("main", C, [-Math.sin(ang) * r * 0.1, cy - Math.cos(ang) * r * 0.1, z + 0.5], [Math.sin(ang) * r * len, cy + Math.cos(ang) * r * len, z + 0.5], t, 0.3);
    k.rod("leather", "#b8473f", [0, cy - r * 0.16, z + 0.9], [0, cy + r * 0.76, z + 0.9], 0.22, 0.22, 6);
    k.rod("main", C, [0, cy, z], [0, cy, z + 1.1], 1.2, 1.2, 16);
  },

  noticeboard(k, { w, d, h, full }) {
    const back = -d / 2;
    const f = 2.6;
    k.box("accent", C, -w / 2 + f, w / 2 - f, f, h - f, back, back + 1.6);
    for (const s of [-1, 1]) k.box("main", C, (s * w) / 2, s * (w / 2 - f), 0, h, back, back + 2.6);
    for (const y of [0, h - f]) k.box("main", C, -w / 2 + f, w / 2 - f, y, y + f, back, back + 2.6);
    const z = back + 1.6;
    k.ball("leather", "#b8473f", [w * 0.44, h * 0.1, d / 2 - 0.9], 0.9, 8);
    if (!full) return;
    const pins = ["#b8473f", "#2f4858", "#e0b45c", "#5f7a52"];
    const pin = (x: number, y: number, i: number) => k.ball("leather", pick(pins, i), [x, y, d / 2 - 0.9], 0.9, 8);
    // a calendar, photos, notes and a postcard
    const sheet = (cx: number, cy: number, sw: number, sh: number, color: string, turn: number, i: number, inside?: string) => {
      const p = dressKit(1);
      p.box("cloth", color, -sw / 2, sw / 2, -sh / 2, sh / 2, 0, 0.15);
      if (inside) p.box("cloth", inside, -sw / 2 + 0.8, sw / 2 - 0.8, -sh / 2 + 2, sh / 2 - 0.8, 0.15, 0.25);
      else for (let r = 0; r < 4; r++) p.box("cloth", "#8b877e", -sw / 2 + 1.6, sw / 2 - 1.6 - (r % 2) * 3, sh / 2 - 4 - r * 2.2, sh / 2 - 3.6 - r * 2.2, 0.15, 0.2);
      k.absorb(p, new THREE.Matrix4().makeTranslation(w * cx, h * cy, z + 0.05 * i).multiply(new THREE.Matrix4().makeRotationZ(turn)));
      pin(w * cx, h * cy + sh / 2 - 1.2, i);
    };
    const [cx, cy] = [-w * 0.26, h * 0.5];
    k.box("cloth", "#fbfaf5", cx - 11, cx + 11, cy - 17, cy + 17, z, z + 0.3);
    k.box("cloth", "#7fa3b3", cx - 11, cx + 11, cy + 3, cy + 17, z + 0.3, z + 0.45);
    k.box("cloth", "#dfe8ea", cx - 11, cx + 11, cy + 9, cy + 17, z + 0.45, z + 0.5);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) k.box("cloth", (r * 7 + c) % 11 === 4 ? "#b8473f" : "#c9c5ba", cx - 9.6 + c * 2.8, cx - 7.6 + c * 2.8, cy - 1.6 - r * 4, cy + 0.6 - r * 4, z + 0.3, z + 0.4);
    pin(cx, cy + 16, 1);
    sheet(0.02, 0.7, 13, 16, "#fbfaf5", 0.06, 1, "#8fae7f");
    sheet(0.21, 0.64, 13, 16, "#fbfaf5", -0.08, 2, "#d9a07a");
    sheet(0.05, 0.3, 14, 14, "#f3e08a", -0.05, 3);
    sheet(0.24, 0.27, 15, 13, "#fbfaf5", 0.07, 4);
    sheet(0.4, 0.62, 9, 9, "#f0b8b0", 0.1, 5);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
