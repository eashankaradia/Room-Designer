"use client";

import * as THREE from "three";
import type { DressingDecor } from "@/lib/furniture/dressing";
import { DARK, bag, dressKit, foldedStack, hat, loft, pair, placeAt, slab, type DressKit } from "./shapes";

/**
 * The small things in a dressing room: shoes, bags, jewellery and make-up.
 * Main colour is the thing itself, accent its detail (a clasp, a ribbon, a
 * trainer's stripe). Each fills w x d x h, front to +Z, standing on y = 0.
 */
interface Dim {
  w: number;
  d: number;
  h: number;
}
type Recipe = (k: DressKit, s: Dim) => void;

const C = "#ffffff";
const CREAM = "#f1ebe0";
const main = { mat: "main", color: C } as const;
const accent = { mat: "accent", color: C } as const;

/** A bottle: its body, neck and cap. */
function bottle(k: DressKit, x: number, z: number, y: number, r: number, h: number, look: { square?: boolean; body: "main" | "glass" | "shiny"; color?: string }) {
  const bh = h * 0.66;
  const color = look.color ?? C;
  if (look.square) k.pad(look.body, color, x - r, x + r, y, y + bh, z - r * 0.62, z + r * 0.62, 0.7);
  else k.turned(look.body, color, [x, y, z], [[0, 0], [r * 0.8, 0], [r, bh * 0.2], [r, bh * 0.62], [r * 0.5, bh * 0.94], [r * 0.34, bh]], 22);
  k.drum("metal", C, [x, y + bh, z], r * 0.34, h * 0.06, 14);
  if (look.square) k.box("metal", C, x - r * 0.42, x + r * 0.42, y + bh + h * 0.06, y + h, z - r * 0.4, z + r * 0.4);
  else k.ball("metal", C, [x, y + h - h * 0.13, z], [r * 0.48, h * 0.13, r * 0.48], 14);
}

const RECIPES: Record<DressingDecor, Recipe> = {
  heels: (k, { w, d }) => pair(k, "heels", 0, 0, 0, d, main, { mat: "leather", color: "#2a2220" }, w * 0.27),
  trainers: (k, { w, d }) => pair(k, "trainers", 0, 0, 0, d, main, { mat: "white", color: C }, w * 0.27, accent),
  ankleBoots: (k, { w, d }) => pair(k, "ankleBoots", 0, 0, 0, d, main, accent, w * 0.27),
  handbag: (k, { w, d, h }) => bag(k, 0, 0, 0, w, d, h, main, { mat: "metal", color: C }),
  hat: (k, { w, d, h }) => hat(k, placeAt(0, 0, 0), w, d, h, main, accent),

  hatBoxes(k, { w, h }) {
    const r = w / 2;
    [{ y: 0, h: h * 0.52, r: r - 0.5 }, { y: h * 0.52, h: h * 0.44, r: r * 0.8 }].forEach((b, i) => {
      const lid = b.h * 0.24;
      k.drum(i ? "accent" : "main", C, [0, b.y, 0], b.r - 0.5, b.h - lid * 0.5, 44);
      k.drum(i ? "main" : "accent", C, [0, b.y + b.h - lid, 0], b.r + 0.5, lid, 44);
    });
    // a ribbon tied on top
    const y = h * 0.96;
    for (const s of [-1, 1]) {
      k.ring("cloth", CREAM, [s * r * 0.17, y + 0.5, 0], r * 0.15, 0.6, { rot: [Math.PI / 2 - 0.5, 0, 0], seg: 20 });
      k.box("cloth", CREAM, s * r * 0.4 - r * 0.42, s * r * 0.4 + r * 0.42, y, y + 0.25, -1.1, 1.1);
    }
    k.ball("cloth", CREAM, [0, y + 0.8, 0], [1.4, h * 0.04 - 0.8, 1.2], 12);
  },

  shoeBoxes(k, { w, d, h }) {
    const n = Math.max(1, Math.round(h / 13));
    const t = h / n;
    for (let i = 0; i < n; i++) {
      const box = i % 2 ? "accent" : "main";
      const turn = i === 0 ? 0 : k.between(-0.035, 0.035);
      const one = dressKit(i + 2);
      const s = i === 0 ? 0 : 0.7;
      one.box(box, C, -w / 2 + 0.5 + s, w / 2 - 0.5 - s, 0, t * 0.8, -d / 2 + 0.5 + s, d / 2 - 0.5 - s);
      one.box(box, C, -w / 2 + s, w / 2 - s, t * 0.68, t, -d / 2 + s, d / 2 - s);
      // a label on the front
      one.box("white", C, -4.5, 4.5, t * 0.18, t * 0.52, d / 2 - 0.6 - s, d / 2 - 0.35 - s);
      one.box("cloth", DARK, -3.4, 1.5, t * 0.36, t * 0.41, d / 2 - 0.4 - s, d / 2 - 0.3 - s);
      k.absorb(one, placeAt(0, i * t, 0, turn));
    }
  },

  suitcases(k, { w, d, h }) {
    const cases = [{ s: 1, t: 0.4 }, { s: 0.9, t: 0.33 }, { s: 0.76, t: 0.27 }];
    let y = 0;
    cases.forEach((c, i) => {
      const cw = w * c.s;
      const cd = d * c.s;
      const t = h * c.t;
      const body = i === 1 ? ({ mat: "leather", color: "#e0d3bb" } as const) : i === 2 ? ({ mat: "leather", color: "#4d5f58" } as const) : main;
      const z = (d - cd) * 0.18;
      const zF = z + cd / 2 - 1.8;
      k.pad(body.mat, body.color, -cw / 2, cw / 2, y, y + t, z - cd / 2, zF, 1.8);
      k.box("cloth", DARK, -cw / 2 - 0.02, cw / 2 + 0.02, y + t * 0.6, y + t * 0.63, z - cd / 2 + 1, zF + 0.05);
      for (const s of [-1, 1]) {
        // straps, locks and corner guards
        k.box("leather", "#5b3a24", s * cw * 0.3 - 1.6, s * cw * 0.3 + 1.6, y - 0.01, y + t + 0.12, z - cd / 2 + 1, zF + 0.3);
        k.box("metal", C, s * cw * 0.3 - 2, s * cw * 0.3 + 2, y + t * 0.5, y + t * 0.72, zF, zF + 0.8);
        for (const q of [0, 1]) k.pad("leather", "#5b3a24", s * (cw / 2 - 2) - 2.2, s * (cw / 2 - 2) + 2.2, y + q * (t - 4), y + 4 + q * (t - 4), zF - 3, zF + 0.3, 1);
      }
      const g = new THREE.TorusGeometry(1, 0.16, 8, 20, Math.PI);
      g.scale(cw * 0.085, 1.4, 4);
      g.rotateX(Math.PI / 2 + 0.6);
      g.translate(0, y + t * 0.62, zF + 0.3);
      g.computeVertexNormals();
      k.add("leather", "#5b3a24", g);
      y += t;
    });
  },

  foldedClothes(k, { w, d, h }) {
    const others = ["#e9e2d5", "#7d2f35", "#39463d"];
    foldedStack(k, 0, 0, 0, w, d, h, (i) => (i % 2 === 0 ? { mat: "fabric", color: C } : i % 4 === 1 ? { mat: "accent", color: C } : { mat: "cloth", color: others[i % 3] }));
  },

  jewelleryBox(k, { w, d, h }) {
    const bh = h * 0.46;
    const back = -d / 2 + 2.6;
    k.pad("main", C, -w / 2, w / 2, 0, bh, -d / 2 + 2, d / 2 - 0.8, 0.8);
    k.box("cloth", "#efe3d6", -w / 2 + 1.2, w / 2 - 1.2, bh - 0.1, bh + 0.12, back + 0.8, d / 2 - 2);
    k.box("main", C, -w / 2 + 0.3, w / 2 - 0.3, bh * 0.44, bh * 0.47, d / 2 - 0.85, d / 2 - 0.7);
    k.ball("metal", C, [0, bh * 0.24, d / 2 - 0.5], 0.7, 12);
    // the lid, open, with a mirror in it
    const lid = dressKit(1);
    lid.pad("main", C, -w / 2, w / 2, 0, h - bh + 0.4, -1, 0.6, 0.6);
    lid.box("mirror", C, -w / 2 + 2, w / 2 - 2, 1.6, h - bh - 1.4, 0.6, 0.75);
    k.absorb(lid, new THREE.Matrix4().compose(new THREE.Vector3(0, bh - 0.4, back), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0)), new THREE.Vector3(1, 1, 1)));
    // ring rolls on one side, a string of pearls and a bracelet on the other
    for (let i = 0; i < 4; i++) k.rod("cloth", "#e5d3c2", [-w / 2 + 2, bh + 0.5, back + 2.6 + i * 2.6], [-1, bh + 0.5, back + 2.6 + i * 2.6], 1.05, 1.05, 12);
    for (let i = 0; i < 3; i++) {
      k.ring("metal", C, [-w / 2 + 4 + i * 2.8, bh + 1.5, back + 3.9 + (i % 2) * 2.6], 0.8, 0.14, { seg: 16, tubeSeg: 6 });
      k.ball("shiny", ["#d8ecf2", "#b23b52", "#5b8f7c"][i], [-w / 2 + 4 + i * 2.8, bh + 2.5, back + 3.9 + (i % 2) * 2.6], 0.42, 8);
    }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      k.ball("shiny", "#f6f1e8", [w * 0.25 + Math.cos(a) * w * 0.15, bh + 0.65, back + d * 0.38 + Math.sin(a) * d * 0.24], 0.55, 8);
    }
    k.ring("metal", C, [w * 0.25, bh + 0.5, back + d * 0.38], w * 0.075, 0.3, { rot: [Math.PI / 2, 0, 0], seg: 24 });
  },

  necklaceStand(k, { w, d, h }) {
    // a velvet bust with two necklaces
    const a = w / 2;
    const b = d / 2;
    const ring = (t: number, rx: number, rz: number, z = 0) => ({ t: t * h, c: [0, z * b] as [number, number], r: [rx * a, rz * b] as [number, number] });
    loft(k, "fabric", C, "y", [ring(0, 0.72, 0.94), ring(0.05, 0.74, 0.98), ring(0.25, 0.86, 0.96), ring(0.45, 0.98, 0.84), ring(0.56, 0.98, 0.66, -0.05), ring(0.64, 0.74, 0.54, -0.1), ring(0.7, 0.42, 0.46, -0.12), ring(0.78, 0.33, 0.42, -0.12), ring(0.95, 0.31, 0.4, -0.12), ring(1, 0.26, 0.34, -0.12)], { seg: 28 });
    const chain = (drop: number, bead: number, mat: "metal" | "shiny", color: string, n: number) => {
      for (let i = 0; i <= n; i++) {
        const f = (i / n) * 2 - 1;
        const y = h * (0.7 - drop * (1 - f * f));
        // out to the front of the bust at that height
        const t = y / h;
        const rx = t > 0.64 ? 0.42 + (0.7 - t) * 5 : 0.94;
        const x = f * a * 0.42;
        const depth = (t > 0.64 ? 0.5 : t > 0.5 ? 0.7 : 0.87) * b;
        const z = depth * Math.sqrt(Math.max(0, 1 - Math.pow(x / (rx * a), 2))) - (t > 0.5 ? 0.08 * b : 0);
        k.ball(mat, color, [x, y, z + bead * 0.6], bead, 8);
      }
    };
    chain(0.13, 0.5, "shiny", "#f6f1e8", 18);
    chain(0.33, 0.26, "metal", C, 34);
    k.ball("metal", C, [0, h * 0.35, b * 0.96], [1.1, 1.5, 0.4], 14);
  },

  watchBox(k, { w, d, h }) {
    const lid = h * 0.36;
    const t = 1.1;
    const y = h - lid;
    k.pad("main", C, -w / 2, w / 2, 0, y, -d / 2, d / 2 - 0.6, 0.7);
    k.box("cloth", "#d8c9b4", -w / 2 + t, w / 2 - t, y, y + 0.1, -d / 2 + t, d / 2 - t - 0.6);
    // a glass lid in a frame
    for (const s of [-1, 1]) {
      k.box("main", C, (s * w) / 2, s * (w / 2 - t), y + 0.1, h, -d / 2, d / 2 - 0.6);
      k.box("main", C, -w / 2, w / 2, y + 0.1, h, s > 0 ? d / 2 - 0.6 - t : -d / 2, s > 0 ? d / 2 - 0.6 : -d / 2 + t);
    }
    k.box("glass", "#dfe8ea", -w / 2 + t, w / 2 - t, h - 0.4, h - 0.1, -d / 2 + t, d / 2 - t - 0.6);
    k.pad("metal", C, -1.6, 1.6, y - 1.2, y + 1, d / 2 - 0.7, d / 2, 0.3);
    const cols = Math.max(2, Math.round(w / 9));
    const straps = ["#6b3f26", "#23262b", "#8a8f94", "#7a2b32", "#4d5f58", "#b98a5b"];
    for (let c = 0; c < cols; c++)
      for (const r of [-1, 1]) {
        const x = -w / 2 + t + ((c + 0.5) * (w - 2 * t)) / cols;
        const z = (r * d) / 4.4 - 0.3;
        const strap = straps[(c * 2 + (r > 0 ? 1 : 0)) % straps.length];
        k.pad("cloth", "#efe6d8", x - 2.6, x + 2.6, y - 0.4, y + lid * 0.42, z - 3.2, z + 3.2, 0.9);
        k.pad("leather", strap, x - 1.05, x + 1.05, y, y + lid * 0.52, z - 3.4, z + 3.4, 0.4);
        k.drum(c % 2 ? "shiny" : "metal", "#d5d7d8", [x, y + lid * 0.48, z], 1.75, lid * 0.16, 22);
        k.drum("cloth", c % 2 ? "#22303f" : "#f6f3ec", [x, y + lid * 0.64, z], 1.4, 0.05, 22);
      }
  },

  perfume(k, { w, d, h }) {
    const tray = 1.6;
    k.pad("metal", C, -w / 2, w / 2, 0, 0.7, -d / 2, d / 2, 0.3);
    k.box("mirror", C, -w / 2 + 1, w / 2 - 1, 0.7, 0.8, -d / 2 + 1, d / 2 - 1);
    for (const s of [-1, 1]) {
      k.box("metal", C, s * (w / 2 - 0.5), (s * w) / 2, 0.5, tray, -d / 2, d / 2);
      k.box("metal", C, -w / 2, w / 2, 0.5, tray, s * (d / 2 - 0.5), (s * d) / 2);
    }
    const y = 0.8;
    bottle(k, -w * 0.29, -d * 0.16, y, w * 0.115, h - y, { square: true, body: "main" });
    bottle(k, w * 0.02, -d * 0.2, y, w * 0.1, (h - y) * 0.82, { body: "glass", color: "#d9b27a" });
    bottle(k, w * 0.3, -d * 0.12, y, w * 0.12, (h - y) * 0.68, { square: true, body: "glass", color: "#a8c4c8" });
    bottle(k, -w * 0.1, d * 0.2, y, w * 0.085, (h - y) * 0.5, { body: "main" });
    k.turned("shiny", "#f4efe6", [w * 0.17, y, d * 0.22], [[0, 0], [2, 0], [2.3, 1], [2.3, 1.8], [0, 1.8]], 24);
    k.drum("metal", C, [w * 0.17, y + 1.8, d * 0.22], 2.4, 0.9, 24);
  },

  makeupBrushes(k, { w, h }) {
    const r = w / 2;
    const pot = h * 0.46;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.8, 0], [r * 0.85, 0.5], [r * 0.88, pot], [r * 0.8, pot], [r * 0.78, 1], [0, 1]], 28);
    k.ring("metal", C, [0, pot - 0.4, 0], r * 0.88, 0.22, { rot: [Math.PI / 2, 0, 0], seg: 30 });
    k.drum("cloth", "#e9dccb", [0, 0.8, 0], r * 0.66, pot * 0.72, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const lean = i % 2 ? 0.94 : 0.55;
      const len = h * (i === 0 ? 1 : k.between(0.82, 0.97));
      const from = new THREE.Vector3(Math.cos(a) * r * 0.3, pot * 0.5, Math.sin(a) * r * 0.3);
      const tip = new THREE.Vector3(Math.cos(a) * r * lean * 0.84, len, Math.sin(a) * r * lean * 0.84);
      const on = (f: number) => from.clone().lerp(tip, f).toArray() as [number, number, number];
      const fat = i % 3 === 0 ? 1.15 : 0.7;
      k.rod(i % 2 ? "accent" : "leather", "#2b2523", from.toArray() as [number, number, number], on(0.62), 0.28, 0.36, 8);
      k.rod("metal", C, on(0.6), on(0.74), 0.38, fat * 0.62, 10);
      k.rod("cloth", i % 3 === 1 ? "#e8d5bf" : "#4a3328", on(0.73), on(0.9), fat * 0.62, fat, 12);
      k.rod("cloth", i % 3 === 1 ? "#f0ddd2" : "#6b4a3a", on(0.9), on(1), fat, fat * 0.45, 12);
    }
  },

  makeupOrganiser(k, { w, d, h }) {
    const box = h * 0.58;
    const n = 3;
    const t = 0.5;
    const clear = "#e8f0f2";
    // clear drawers with palettes in them
    for (const s of [-1, 1]) k.box("glass", clear, (s * w) / 2, s * (w / 2 - t), 0, box, -d / 2, d / 2 - 0.6);
    for (let i = 0; i <= n; i++) k.box("glass", clear, -w / 2, w / 2, (i * (box - t)) / n, (i * (box - t)) / n + t, -d / 2, d / 2 - 0.6);
    const pans = ["#d9a08c", "#b5655a", "#8c4a45", "#e8c7a9", "#c98a4b", "#6e4038", "#d8b4bd", "#9a5c6a"];
    for (let i = 0; i < n; i++) {
      const y = (i * (box - t)) / n + t;
      k.ball("metal", C, [0, y + (box / n) * 0.4, d / 2 - 0.4], 0.5, 10);
      k.box("glass", clear, -w / 2 + t, w / 2 - t, y, y + box / n - t * 1.4, d / 2 - 0.9, d / 2 - 0.6);
      for (let c = 0; c < 2; c++) {
        const x0 = -w / 2 + 1.4 + c * (w / 2 - 0.8);
        k.box("leather", DARK, x0, x0 + w / 2 - 2.2, y, y + 1, -d / 2 + 2, d / 2 - 2.4);
        for (let q = 0; q < 4; q++) k.box("cloth", pans[(q + i * 2 + c * 3) % pans.length], x0 + 0.6 + (q * (w / 2 - 3.2)) / 4, x0 + 0.2 + ((q + 1) * (w / 2 - 3.2)) / 4, y + 1, y + 1.15, -d / 2 + 2.8, d / 2 - 3.2);
      }
    }
    // lipsticks and bottles standing in the open top
    k.box("glass", clear, -w / 2, w / 2, box, box + h * 0.12, -d / 2, -d / 2 + t);
    k.box("glass", clear, -w / 2, w / 2, box, box + h * 0.1, d / 2 - 1.1, d / 2 - 0.6);
    const reds = ["#b0323e", "#d1665f", "#8a2a3b", "#c98079", "#a3483f"];
    const count = Math.max(3, Math.round(w / 4.2));
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + 2.2 + (i * (w - 4.4)) / (count - 1);
      const top = h * (0.27 + (i % 3) * 0.015);
      k.drum(i % 2 ? "metal" : "leather", DARK, [x, box, d * 0.24], 1, top * 0.52, 14);
      k.drum("metal", C, [x, box + top * 0.52, d * 0.24], 0.8, top * 0.16, 14);
      k.rod("leather", reds[i % reds.length], [x, box + top * 0.68, d * 0.24], [x, box + top, d * 0.24], 0.68, 0.4, 12);
    }
    const spare = h - box;
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.34 + i * w * 0.225;
      if (i % 2) bottle(k, x, -d * 0.18, box, 1.9, spare * (i === 1 ? 1 : 0.86), { square: true, body: "main" });
      else {
        k.drum("cloth", ["#e4c3a5", "", "#d9ae8c"][i], [x, box, -d * 0.18], 1.8, spare * 0.6, 18);
        k.drum("metal", C, [x, box + spare * 0.6, -d * 0.18], 1.5, spare * 0.24, 18);
      }
    }
  },

  vanityMirror(k, { w, d, h }) {
    const t = Math.min(4, d * 0.3);
    const foot = 2;
    const z0 = -t / 2;
    k.pad("main", C, -w * 0.3, w * 0.3, 0, foot, -d / 2, d / 2, 0.8);
    k.box("main", C, -w * 0.08, w * 0.08, foot - 0.3, h * 0.12, z0 + 0.4, z0 + t - 0.8);
    const y0 = h * 0.09;
    const band = Math.min(6.5, w * 0.13);
    k.pad("main", C, -w / 2, w / 2, y0, h, z0, z0 + t - 0.9, 1.4);
    k.box("mirror", C, -w / 2 + band, w / 2 - band, y0 + band, h - band, z0 + t - 0.95, z0 + t - 0.6);
    // bulbs up both sides and along the top: they glow a little, without lighting the room
    const bulb = (x: number, y: number) => {
      k.ring("metal", C, [x, y, z0 + t - 0.8], 1.35, 0.3, { seg: 18, tubeSeg: 6 });
      k.ball("glow", C, [x, y, z0 + t + 0.4], 1.6, 14);
    };
    const rows = Math.max(3, Math.round((h - y0) / 11));
    for (let i = 0; i < rows; i++) for (const s of [-1, 1]) bulb(s * (w / 2 - band / 2), y0 + band / 2 + (i * (h - y0 - band)) / (rows - 1));
    const cols = Math.max(1, Math.round((w - 2 * band) / 12));
    for (let i = 1; i <= cols; i++) bulb(-w / 2 + band / 2 + (i * (w - band)) / (cols + 1), h - band / 2);
  },

  hairDryer(k, { w, d, h }) {
    // a weighted foot, a stem, and the dryer lying in its cradle with its nozzle to the front
    const r = w / 2;
    k.turned("accent", C, [0, 0, 0], [[0, 0], [r * 0.72, 0], [r * 0.72, 1], [r * 0.6, 1.6], [0, 1.6]], 32);
    k.rod("accent", C, [0, 1, 0], [0, h * 0.56, 0], 0.9);
    const y = h * 0.76;
    const R = h * 0.17;
    k.ring("accent", C, [0, y - 0.3, -d * 0.04], R + 0.5, 0.6, { seg: 28, arc: Math.PI, rot: [0, 0, Math.PI] });
    const z = (f: number) => f * d;
    loft(k, "main", C, "z", ([[-0.44, 0.72], [-0.4, 0.9], [-0.28, 1], [-0.05, 0.98], [0.14, 0.78], [0.26, 0.64]] as const).map(([t, q]) => ({ t: z(t), c: [0, y], r: [R * q, R * q] })), { seg: 26 });
    k.rod("accent", C, [0, y, z(0.25)], [0, y, z(0.36)], R * 0.6, R * 0.62, 24);
    k.pad("accent", C, -R * 1.25, R * 1.25, y - 0.9, y + 0.9, z(0.34), z(0.5), 0.6);
    k.rod("metal", C, [0, y, z(-0.5)], [0, y, z(-0.42)], R * 0.6, R * 0.7, 24);
    // the handle hangs down behind the stem
    slab(k, "main", C, [[-1.7, 0], [1.7, 0], [1.5, -h * 0.42], [-1.5, -h * 0.42]], 3.6, placeAt(0, y - R * 0.6, z(-0.3)), 0.9);
    const flex = new THREE.CatmullRomCurve3([[0, y - R * 0.6 - h * 0.41, z(-0.22)], [r * 0.3, h * 0.08, z(-0.3)], [r * 0.7, 0.6, z(-0.12)], [r * 0.95, 0.6, z(0.1)]].map(([a, b, c]) => new THREE.Vector3(a, b, c)));
    k.add("cloth", DARK, new THREE.TubeGeometry(flex, 20, 0.4, 8));
  },
};

export function buildAccessory(kind: DressingDecor, s: Dim) {
  const k = dressKit(kind.length * 11);
  RECIPES[kind](k, s);
  return k.merged();
}
