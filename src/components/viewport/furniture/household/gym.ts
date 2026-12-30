"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, loft, type DressKit, type DressMat, type V3 } from "../dressing/shapes";
import { screen } from "./family";
import { BLACK, C, STEEL, tube, wheel, type Recipe } from "./parts";

/** The home gym: cardio machines, racks and benches, weights, and what hangs on the wall. The back (-Z) goes against a wall. */

const RUBBER = "#26282a";
const PLATE = "#2f3234";
/** Rubber weights are coloured by how heavy they are, the same the world over. */
const RED = "#a8332f";
const BLUE = "#2c5a8f";
const YELLOW = "#d3a62c";
const GREEN = "#3f7a4e";

/** Draw something flat, then tip it about X with its foot at `at`. Positive leans its top towards the back. */
function tipped(k: DressKit, at: V3, lean: number, draw: (s: DressKit) => void) {
  const s = dressKit(5);
  draw(s);
  k.absorb(s, new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeRotationX(-lean)));
}

/** A weight plate on a bar along X, its inner face at x and growing outwards along `s`. Returns where the next one goes. */
function plate(k: DressKit, x: number, y: number, z: number, s: number, r: number, t: number, color: string) {
  const [mat, c]: [DressMat, string] = ["cloth", color];
  k.rod(mat, c, [x, y, z], [x + s * t, y, z], r * 0.93, r * 0.93, 32);
  k.ring(mat, c, [x + (s * t) / 2, y, z], r - t / 2, t / 2, { rot: [0, Math.PI / 2, 0], seg: 32 });
  k.rod("shiny", STEEL, [x, y, z], [x + s * (t + 0.15), y, z], r * 0.2, r * 0.2, 20);
  return x + s * (t + 0.3);
}

type Load = Array<[r: number, t: number, color: string]>;
/** An Olympic bar along X, w long, loaded the same at both ends. */
function bar(k: DressKit, w: number, y: number, z: number, load: Load) {
  const sleeve = Math.min(42, w * 0.19);
  k.rod("shiny", STEEL, [-w / 2 + sleeve, y, z], [w / 2 - sleeve, y, z], 1.4, 1.4, 14);
  for (const s of [-1, 1]) {
    const x0 = s * (w / 2 - sleeve);
    k.rod("shiny", STEEL, [x0, y, z], [(s * w) / 2, y, z], 2.5, 2.5, 16);
    k.rod("shiny", STEEL, [x0 - s * 1.5, y, z], [x0 + s * 1.5, y, z], 3.8, 3.8, 18);
    // the rough part where the hands go
    k.rod("cloth", "#8f9294", [s * 20, y, z], [s * Math.min(58, w * 0.27), y, z], 1.46, 1.46, 14);
    let x = x0 + s * 1.7;
    for (const [r, t, c] of load) x = plate(k, x, y, z, s, r, t, c);
    if (load.length) k.rod("cloth", BLACK, [x, y, z], [x + s * 2.4, y, z], 3.7, 3.7, 18);
  }
}

/** A kettlebell standing on (x, y, z), h tall, its handle across. */
function kettlebell(k: DressKit, x: number, y: number, z: number, h: number) {
  const r = h * 0.34;
  k.turned("cloth", PLATE, [x, y, z], [[0, 0], [r * 0.62, 0], [r * 0.86, r * 0.36], [r, r * 0.9], [r * 0.92, r * 1.36], [r * 0.6, r * 1.76], [0, r * 1.92]], 24);
  tube(k, "accent", C, [[x - r * 0.62, y + r * 1.5, z], [x - r * 0.74, y + h * 0.78, z], [x - r * 0.5, y + h * 0.95, z], [x + r * 0.5, y + h * 0.95, z], [x + r * 0.74, y + h * 0.78, z], [x + r * 0.62, y + r * 1.5, z]], h * 0.055, { seg: 24 });
}

/** A steel post with its row of holes, front and back. */
function post(k: DressKit, x: number, z: number, y0: number, y1: number, t = 7) {
  k.box("main", C, x - t / 2, x + t / 2, y0, y1, z - t / 2, z + t / 2);
  const n = Math.floor((y1 - y0 - 30) / 10);
  for (let i = 0; i <= n; i++) k.rod("cloth", "#0f1011", [x, y0 + 18 + i * 10, z - t / 2 - 0.05], [x, y0 + 18 + i * 10, z + t / 2 + 0.05], 1.2, 1.2, 10);
}

/** A stack of weights with its guide rods, and the pin that picks how many are lifted. */
function stack(k: DressKit, x: number, z: number, y0: number, y1: number, top: number, w: number, d: number) {
  const n = Math.max(6, Math.round((y1 - y0) / 4.4));
  const t = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    k.box("cloth", PLATE, x - w / 2, x + w / 2, y0 + i * t, y0 + (i + 1) * t - 0.5, z - d / 2, z + d / 2);
    k.box("cloth", "#e8e6e0", x - 1.6, x + 1.6, y0 + (i + 0.32) * t, y0 + (i + 0.62) * t, z + d / 2, z + d / 2 + 0.1);
  }
  for (const s of [-1, 1]) k.rod("shiny", STEEL, [x + s * w * 0.32, y0 - 4, z], [x + s * w * 0.32, top, z], 1.1, 1.1, 12);
  k.rod("cloth", BLACK, [x, y1, z], [x, top, z], 0.35, 0.35, 6);
  const pin = y0 + (Math.floor(n * 0.6) + 0.5) * t;
  k.rod("shiny", STEEL, [x + 3.4, pin, z + d / 2], [x + 3.4, pin, z + d / 2 + 4], 0.5, 0.5, 8);
  k.ball("cloth", RED, [x + 3.4, pin, z + d / 2 + 4.4], 1.3, 10);
}

/** A stirrup handle hanging from (x, y, z). */
function stirrup(k: DressKit, x: number, y: number, z: number) {
  for (const s of [-1, 1]) k.rod("cloth", BLACK, [x, y, z], [x + s * 6, y - 13, z], 0.6, 0.6, 8);
  k.rod("cloth", RUBBER, [x - 6.5, y - 13, z], [x + 6.5, y - 13, z], 1.7, 1.7, 14);
}

/** A grooved pulley turning about X. */
function pulley(k: DressKit, x: number, y: number, z: number, r = 5) {
  k.rod("cloth", BLACK, [x - 1.2, y, z], [x + 1.2, y, z], r * 0.86, r * 0.86, 20);
  for (const s of [-1, 1]) k.rod("cloth", BLACK, [x + s * 0.8, y, z], [x + s * 1.5, y, z], r, r, 20);
  k.rod("shiny", STEEL, [x - 1.8, y, z], [x + 1.8, y, z], 1.2, 1.2, 10);
}

/** A heavy bag hanging from (0, top, z), its foot at y0. */
function bag(k: DressKit, z: number, y0: number, y1: number, top: number, r: number) {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.rod("shiny", STEEL, [0, top, z], [Math.cos(a) * r * 0.82, y1 - 0.5, z + Math.sin(a) * r * 0.82], 0.45, 0.45, 6);
  }
  k.turned("main", C, [0, y0, z], [[0, 0], [r * 0.9, 0], [r, 2.4], [r, y1 - y0 - 2.4], [r * 0.9, y1 - y0], [0, y1 - y0]], 32);
  for (const t of [0.16, 0.84]) k.drum("cloth", "#efece6", [0, y0 + (y1 - y0) * t, z], r + 0.15, 1.8, 32);
}

export const GYM = {
  rowingMachine(k, { w, d, h }) {
    const zB = -d / 2;
    const rail = 34;
    // the fan in its cage, against the wall
    const [cy, cz, r] = [33, zB + 32, 27];
    k.rod("main", C, [-8, cy, cz], [8, cy, cz], r, r, 40);
    for (const s of [-1, 1]) {
      k.rod("cloth", "#17191a", [s * 8, cy, cz], [s * 8.5, cy, cz], r * 0.84, r * 0.84, 36);
      for (const q of [0.24, 0.42, 0.6, 0.78]) k.ring("metal", C, [s * 8.8, cy, cz], r * q, 0.45, { rot: [0, Math.PI / 2, 0], seg: 36, tubeSeg: 5 });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        k.rod("metal", C, [s * 8.8, cy, cz], [s * 8.8, cy + Math.sin(a) * r * 0.82, cz + Math.cos(a) * r * 0.82], 0.4, 0.4, 5);
      }
      k.rod("main", C, [s * 8.4, cy, cz], [s * 9.6, cy, cz], 4.4, 4.4, 20);
      // front feet
      k.beam("main", C, [s * 6, 20, cz + 14], [s * (w / 2 - 4), 3, cz + 22], 4, 5);
      k.pad("cloth", RUBBER, s * (w / 2 - 4) - 4, s * (w / 2 - 4) + 4, 0, 4, cz + 16, cz + 28, 1.5);
    }
    for (const s of [-1, 1]) wheel(k, s * 11, zB + 6, 5, 3);
    k.beam("main", C, [-11, 5, zB + 6], [11, 5, zB + 6], 3, 3);
    k.beam("main", C, [0, 6, zB + 6], [0, 20, cz - 8], 6, 6);
    // the rail the seat runs on
    k.beam("main", C, [0, 24, cz + 18], [0, rail - 1, cz + 60], 9, 11);
    k.beam("metal", C, [0, rail, cz + 44], [0, rail, d / 2 - 3], 6, 9);
    k.box("shiny", STEEL, -3.4, 3.4, rail + 4.4, rail + 4.9, cz + 50, d / 2 - 6);
    k.pad("main", C, -4.4, 4.4, rail - 6, rail + 7, d / 2 - 6, d / 2, 1.5);
    for (const s of [-1, 1]) k.beam("main", C, [s * 2, rail - 3, d / 2 - 14], [s * (w / 2 - 8), 2, d / 2 - 10], 4, 5);
    k.pad("cloth", RUBBER, -w / 2, w / 2, 0, 4, d / 2 - 14, d / 2 - 6, 1.6);
    // footplates with their straps
    for (const s of [-1, 1])
      tipped(k, [s * 15, 22, cz + 62], 0.75, (q) => {
        q.pad("cloth", RUBBER, -6.5, 6.5, 0, 30, -1.4, 1.4, 1.2);
        q.pad("cloth", RUBBER, -6.5, 6.5, 0, 6, 0, 6, 1.4);
        tube(q, "accent", C, [[-7, 17, 0], [-5.6, 18, 7], [5.6, 18, 7], [7, 17, 0]], 1.1);
      });
    k.beam("main", C, [-20, 32, cz + 56], [20, 32, cz + 56], 3, 3);
    // the seat, and the handle on its chain
    const sz = d * 0.18;
    loft(k, "accent", C, "z", [{ t: sz - 13, c: [0, rail + 12], r: [11, 1.8] }, { t: sz - 9, c: [0, rail + 12.6], r: [15, 3] }, { t: sz + 4, c: [0, rail + 12.4], r: [16.5, 3] }, { t: sz + 11, c: [0, rail + 13], r: [13, 2.6] }], { seg: 24, square: 0.5 });
    k.pad("main", C, -7, 7, rail + 1, rail + 10, sz - 11, sz + 9, 1.6);
    const hz = cz + r + 9;
    k.rod("shiny", STEEL, [0, cy + 14, cz + r - 5], [0, cy + 14, hz], 0.6, 0.6, 6);
    k.rod("cloth", RUBBER, [-23, cy + 14, hz + 1], [23, cy + 14, hz + 1], 1.8, 1.8, 14);
    // the monitor on its arm
    tube(k, "main", C, [[0, cy + r - 3, cz], [0, h * 0.72, cz + 4], [0, h - 13, cz + 14]], 2.2);
    screen(k, 10, h - 17, h, cz + 16, 0.25);
  },

  crossTrainer(k, { w, d, h }) {
    const zB = -d / 2;
    for (const z of [zB + 5, d / 2 - 5]) {
      k.pad("main", C, -w / 2, w / 2, 1, 7, z - 4, z + 4, 2.4);
      for (const s of [-1, 1]) k.pad("cloth", RUBBER, s * (w / 2 - 5) - 5, s * (w / 2 - 5) + 5, 0, 7.6, z - 5, z + 5, 2);
    }
    k.beam("main", C, [0, 7, zB + 5], [0, 7, d / 2 - 5], 9, 7);
    // the drive in its cover
    const [cy, cz, r] = [38, zB + 42, 30];
    k.rod("main", C, [-7, cy, cz], [7, cy, cz], r, r, 40);
    for (const s of [-1, 1]) {
      k.rod("accent", C, [s * 7, cy, cz], [s * 7.8, cy, cz], r * 0.72, r * 0.72, 36);
      k.rod("main", C, [s * 7.6, cy, cz], [s * 8.6, cy, cz], r * 0.56, r * 0.56, 32);
      k.rod("shiny", STEEL, [s * 8, cy, cz], [s * 12, cy, cz], 2.4, 2.4, 14);
      k.beam("shiny", STEEL, [s * 11, cy, cz], [s * 11, cy + s * 17, cz + 5], 2.4, 4.4);
      // the long pedal bars, one up and one down
      const y = cy + s * 17;
      k.rod("metal", C, [s * 14, y, cz + 5], [s * 14, 17, d / 2 - 16], 2.2, 2.2, 14);
      const mid = cz + 60;
      const my = y + ((17 - y) * 55) / (d / 2 - 21 - cz);
      k.pad("cloth", RUBBER, s * 16 - 8, s * 16 + 8, my + 2, my + 5, mid - 18, mid + 18, 1.4);
      k.pad("cloth", RUBBER, s * 16 - 8, s * 16 + 8, my + 4, my + 10, mid - 19, mid - 16, 1.2);
      k.rod("cloth", BLACK, [s * 14 - 2, 13, d / 2 - 15], [s * 14 + 2, 13, d / 2 - 15], 4, 4, 18);
      // the moving arms
      const top: V3 = [s * (w / 2 - 4), h - 3, zB + 46 - s * 16];
      const pivot: V3 = [s * 17, h * 0.5, zB + 24];
      k.rod("shiny", STEEL, [0, h * 0.5, zB + 24], pivot, 2, 2, 14);
      k.rod("metal", C, [s * 17, y + 2, cz + 10], pivot, 2, 2, 14);
      const bend: V3 = [s * (w / 2 - 6), h * 0.72, zB + 34 - s * 9];
      tube(k, "metal", C, [pivot, [s * 21, h * 0.58, zB + 26 - s * 3], bend, top], 1.9);
      tube(k, "cloth", RUBBER, [bend, [s * (w / 2 - 4.5), h * 0.86, zB + 40 - s * 13], top], 2.4);
    }
    k.box("cloth", "#3a3d40", -10, 10, 11, 12, d / 2 - 32, d / 2 - 6);
    // the mast, the fixed handles and the screen
    k.beam("main", C, [0, 40, cz - 14], [0, h * 0.8, zB + 20], 9, 9);
    tube(k, "cloth", RUBBER, [[-14, h * 0.74, zB + 42], [-15, h * 0.71, zB + 26], [0, h * 0.7, zB + 22], [15, h * 0.71, zB + 26], [14, h * 0.74, zB + 42]], 1.7);
    k.pad("main", C, -17, 17, h * 0.76, h * 0.8, zB + 14, zB + 32, 2);
    screen(k, 18, h * 0.79, h * 0.97, zB + 18, 0.25);
  },

  airBike(k, { w, d, h }) {
    const zB = -d / 2;
    for (const z of [zB + 6, d / 2 - 6]) k.pad("main", C, -w / 2, w / 2, 1, 7, z - 4, z + 4, 2.4);
    k.beam("main", C, [0, 6, zB + 6], [0, 6, d / 2 - 6], 9, 7);
    // the fan and its cage
    const [cy, cz] = [h * 0.36, zB + 37];
    const r = Math.min(34, h * 0.27);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.beam("cloth", "#3b3f42", [0, cy + s * 5, cz + c * 5], [0, cy + s * r * 0.86, cz + c * r * 0.86], 11, 0.6);
    }
    k.rod("shiny", STEEL, [-11, cy, cz], [11, cy, cz], 3, 3, 16);
    k.ring("accent", C, [0, cy, cz], r + 0.4, 1.5, { rot: [0, Math.PI / 2, 0], seg: 48 });
    for (const s of [-1, 1]) {
      for (const q of [0.28, 0.46, 0.64, 0.82, 1]) k.ring("main", C, [s * (9 - q * q * 3), cy, cz], r * q, 0.45, { rot: [0, Math.PI / 2, 0], seg: 40, tubeSeg: 5 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.rod("main", C, [s * 9, cy + Math.sin(a) * 6, cz + Math.cos(a) * 6], [s * 6, cy + Math.sin(a) * r, cz + Math.cos(a) * r], 0.45, 0.45, 5);
      }
      k.rod("main", C, [s * 8.4, cy, cz], [s * 10, cy, cz], 7, 7, 24);
      k.beam("main", C, [s * 7, 8, cz + 4], [s * 12, cy, cz], 3, 6);
      // the pushing arms
      const foot: V3 = [s * 13, 27, cz + r + 3];
      const top: V3 = [s * (w / 2 - 5), h * 0.93, cz + 14 + s * 9];
      tube(k, "main", C, [foot, [s * 15, h * 0.5, cz + r - 2], [s * (w / 2 - 6), h * 0.78, cz + 20 + s * 5], top], 1.9);
      k.rod("cloth", RUBBER, [s * (w / 2 - 17), h * 0.935, cz + 14 + s * 9], [s * (w / 2 - 1), h * 0.935, cz + 14 + s * 9], 2, 2, 14);
      // cranks and pedals
      const pz = cz + r + 14;
      k.beam("shiny", STEEL, [s * 9, 30, pz], [s * 9, 30 + s * 12, pz + s * 11], 2, 3.6);
      k.pad("cloth", BLACK, s > 0 ? 10 : -20, s > 0 ? 20 : -10, 28.6 + s * 12, 31.6 + s * 12, pz + s * 11 - 5, pz + s * 11 + 5, 1);
    }
    k.rod("shiny", STEEL, [-10, 30, cz + r + 14], [10, 30, cz + r + 14], 2, 2, 14);
    k.pad("main", C, -4, 4, 20, 40, cz + 18, cz + r + 22, 2.6);
    // the mast and its screen, the seat post and the wide seat
    k.beam("main", C, [0, cy + r - 2, cz], [0, h * 0.85, cz + 2], 6, 6);
    screen(k, 13, h * 0.83, h, cz + 2, 0.3);
    k.beam("main", C, [0, 8, d * 0.24], [0, h * 0.55, d * 0.3], 7, 7);
    k.rod("shiny", STEEL, [0, h * 0.52, d * 0.295], [0, h * 0.67, d * 0.32], 2.2, 2.2, 14);
    loft(k, "cloth", RUBBER, "z", [{ t: d * 0.15, c: [0, h * 0.69], r: [3, 2.6] }, { t: d * 0.21, c: [0, h * 0.695], r: [5, 3.6] }, { t: d * 0.31, c: [0, h * 0.7], r: [12, 4.4] }, { t: d * 0.39, c: [0, h * 0.71], r: [15, 4.6] }, { t: d * 0.43, c: [0, h * 0.71], r: [11, 3.2] }], { seg: 24 });
  },

  walkingPad(k, { w, d, h }) {
    const zB = -d / 2;
    k.pad("main", C, -w / 2, w / 2, h * 0.16, h * 0.86, zB + 10, d / 2, 2);
    k.pad("main", C, -w / 2, w / 2, h * 0.16, h, zB, zB + 24, 2.6);
    k.box("cloth", "#3b3d3f", -w / 2 + 6, w / 2 - 6, h * 0.86, h * 0.89, zB + 24, d / 2 - 3);
    for (const s of [-1, 1]) {
      k.box("accent", C, s > 0 ? w / 2 - 6 : -w / 2 + 1, s > 0 ? w / 2 - 1 : -w / 2 + 6, h * 0.86, h * 0.92, zB + 24, d / 2 - 2);
      for (const z of [zB + 20, d / 2 - 16]) k.pad("cloth", RUBBER, s * (w / 2 - 6) - 4, s * (w / 2 - 6) + 4, 0, h * 0.24, z - 4, z + 4, 0.8);
      wheel(k, s * (w / 2 - 9), zB + 7, 3.2, 2.4);
    }
    // the speed, shown through the cover
    k.box("cloth", "#101213", -15, 15, h, h + 0.1, zB + 8, zB + 17);
    for (const [x, on] of [[-9, 1], [-3, 1], [3, 0.6], [9, 0.6]] as const) k.box("display", "#d9e9ec", x - 1.8, x + 1.8, h + 0.1, h + 0.2, zB + 12.5 - 2.6 * on, zB + 12.5 + 2.6 * on);
  },

  miniTrampoline(k, { w, d, h }) {
    const r = w / 2 - 2;
    const top = 23;
    const ring = dressKit(3);
    ring.ring("metal", C, [0, top - 2, 0], r, 1.6, { rot: [Math.PI / 2, 0, 0], seg: 56 });
    ring.turned("cloth", "#2c2f31", [0, top - 2.4, 0], [[0, 0], [r * 0.8, 0], [r * 0.8, 0.5], [0, 0.5]], 48);
    // the padded skirt over the springs
    ring.turned("accent", C, [0, top - 2, 0], [[r * 1.04, -2.4], [r * 1.03, 1.4], [r * 0.95, 2.9], [r * 0.82, 2.2], [r * 0.76, 0.8]], 56);
    ring.ring("cloth", "#e9e6df", [0, top - 1.8, 0], r * 0.34, 0.3, { rot: [Math.PI / 2, 0, 0], seg: 40, tubeSeg: 4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const [x, z] = [Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97];
      ring.rod("metal", C, [x, 1, z], [x, top - 2, z], 1.5, 1.5, 12);
      ring.drum("cloth", RUBBER, [x, 0, z], 2.4, 3.4, 14);
    }
    k.absorb(ring, new THREE.Matrix4().makeScale(1, 1, d / w));
    // the handle to hold, at the back
    const z = -d / 2 + 6;
    for (const s of [-1, 1]) tube(k, "metal", C, [[s * w * 0.27, 3, z + 3], [s * w * 0.26, h * 0.5, z], [s * w * 0.24, h - 6, z], [s * w * 0.18, h - 2, z]], 1.5);
    k.rod("cloth", RUBBER, [-w * 0.2, h - 2, z], [w * 0.2, h - 2, z], 2, 2, 16);
  },

  powerRack(k, { w, d, h, full }) {
    const x = w * 0.265;
    const zF = d / 2 - 32;
    const zM = -d / 2 + 43;
    const zB = -d / 2 + 18;
    for (const s of [-1, 1]) {
      for (const z of [zF, zM]) post(k, s * x, z, 0, h - 2);
      k.box("main", C, s * x - 3.5, s * x + 3.5, 0, 7, -d / 2, d / 2);
      k.box("main", C, s * x - 3.5, s * x + 3.5, h - 9, h - 2, zM, zF);
      k.box("main", C, s * x - 3.5, s * x + 3.5, 0, h * 0.55, zB - 3.5, zB + 3.5);
      k.box("main", C, s * x - 3.5, s * x + 3.5, h * 0.55 - 7, h * 0.55, zB, zM);
      // bolted plates at the corners
      for (const z of [zF, zM]) for (const y of [3.5, h - 5.5]) k.rod("shiny", STEEL, [s * (x + 3.4), y, z], [s * (x + 4.2), y, z], 1.5, 1.5, 6);
      // the safety bars, and the hooks the bar rests in
      k.box("accent", C, s * x - 3, s * x + 3, h * 0.33, h * 0.33 + 6, zM + 3.5, zF - 3.5);
      k.box("cloth", BLACK, s * x - 3, s * x + 3, h * 0.33 + 6, h * 0.33 + 7, zM + 3.5, zF - 3.5);
      const y = h * 0.6;
      k.box("accent", C, s * x - 4.2, s * x + 4.2, y - 12, y - 1, zF + 3.5, zF + 5);
      k.box("accent", C, s * x - 3, s * x + 3, y - 4.5, y - 1.5, zF + 5, zF + 13);
      k.box("cloth", BLACK, s * x - 3, s * x + 3, y - 1.5, y - 1, zF + 5, zF + 11.5);
      k.box("accent", C, s * x - 3, s * x + 3, y - 1.5, y + 3, zF + 11.5, zF + 13);
      // pegs at the back for the spare weights
      for (const [i, py] of [28, h * 0.42].entries()) {
        k.rod("shiny", STEEL, [s * (x + 3), py, zB + 6], [s * (x + 29), py, zB + 6], 2.5, 2.5, 16);
        if (!full) continue;
        let px = s * (x + 4);
        for (const [r, t, c] of (i ? [[16, 4, YELLOW], [14, 3.4, GREEN], [11, 3, PLATE]] : [[22.5, 6, BLUE], [22.5, 5, PLATE]]) as Load) px = plate(k, px, py, zB + 6, s, r, t, c);
      }
    }
    k.box("main", C, -x, x, 0, 7, zB - 3.5, zB + 3.5);
    k.box("main", C, -x, x, h - 9, h - 2, zM - 3.5, zM + 3.5);
    // two pull-up bars, one thicker
    k.rod("metal", C, [-x, h - 6, zF], [x, h - 6, zF], 2.5, 2.5, 16);
    k.rod("metal", C, [-x, h - 6, zF - 26], [x, h - 6, zF - 26], 1.7, 1.7, 14);
    k.box("accent", C, -20, 20, h - 9, h, zF + 2.4, zF + 3);
    bar(k, w, h * 0.6 + 1.5, zF + 8.2, full ? [[22.5, 6, RED], [22.5, 5, BLUE]] : []);
  },

  weightBench(k, { w, d, h }) {
    const seat = Math.min(46, h * 0.42);
    const zB = -d / 2;
    k.box("main", C, -w / 2, w / 2, 1, 7, zB + 1, zB + 8);
    k.box("main", C, -w * 0.36, w * 0.36, 1, 7, d / 2 - 8, d / 2 - 1);
    for (const s of [-1, 1]) {
      k.pad("cloth", RUBBER, s * (w / 2 - 3) - 3, s * (w / 2 - 3) + 3, 0, 8, zB, zB + 9, 1.4);
      k.pad("cloth", RUBBER, s * (w * 0.36 - 3) - 3, s * (w * 0.36 - 3) + 3, 0, 8, d / 2 - 9, d / 2, 1.4);
      wheel(k, s * (w / 2 - 10), zB + 4, 4, 3);
    }
    k.beam("main", C, [0, 5, zB + 4], [0, 9, d / 2 - 5], 8, 6);
    k.beam("main", C, [0, 6, d / 2 - 20], [0, seat - 8, d * 0.12], 7, 7);
    k.box("main", C, -5, 5, seat - 11, seat - 6, d * 0.04, d / 2 - 14);
    // the seat, tipped up a little at the front, and the raised back on its ladder
    tipped(k, [0, seat - 6, d * 0.06], 0.08, (s) => s.pad("accent", C, -w * 0.27, w * 0.27, 0, 7, 1, d * 0.34, 2.6));
    const lean = 0.62;
    const long = (h - seat) / Math.cos(lean) - 1;
    tipped(k, [0, seat - 2, d * 0.045], lean, (s) => {
      loft(s, "accent", C, "y", [{ t: 0, c: [0, 0], r: [w * 0.2, 3] }, { t: 2, c: [0, 0], r: [w * 0.24, 3.6] }, { t: long * 0.5, c: [0, 0], r: [w * 0.24, 3.6] }, { t: long * 0.8, c: [0, 0], r: [w * 0.27, 3.6] }, { t: long - 2, c: [0, 0], r: [w * 0.27, 3.6] }, { t: long, c: [0, 0], r: [w * 0.23, 3] }], { seg: 32, square: 2.4 });
      s.box("main", C, -4, 4, 2, long * 0.82, -8, -3.4);
    });
    const at = long * 0.6;
    k.beam("main", C, [0, 9, zB + 20], [0, seat - 6 + Math.cos(lean) * at, d * 0.045 - Math.sin(lean) * at - 5], 4, 5);
    for (let i = 0; i < 5; i++) k.box("shiny", STEEL, -5.4, 5.4, 8, 11.5, zB + 15 + i * 6, zB + 16.4 + i * 6);
  },

  benchPress(k, { w, d, h, full }) {
    const zB = -d / 2;
    const x = w * 0.27;
    const seat = 44;
    const up = zB + 24;
    const y = h - (full ? 23 : 4);
    for (const s of [-1, 1]) {
      k.box("main", C, s * x - 3.5, s * x + 3.5, 0, 6, zB, zB + 58);
      k.beam("main", C, [s * x, 5, up], [s * x, y + 2, up - 4], 7, 6);
      k.pad("accent", C, s * x - 2.6, s * x + 2.6, y - 4, y - 1.4, up - 4, up + 8, 0.8);
      k.pad("accent", C, s * x - 2.6, s * x + 2.6, y - 3, y + 5, up + 5.4, up + 8, 0.8);
      // the lower pair of catchers
      k.box("accent", C, s * x - 2.6, s * x + 2.6, seat + 20, seat + 22.4, up, up + 34);
      k.box("cloth", BLACK, s * x - 2.6, s * x + 2.6, seat + 22.4, seat + 23.2, up + 3, up + 34);
      k.pad("cloth", RUBBER, s * x - 4.4, s * x + 4.4, 0, 6.8, zB + 52, zB + 60, 1.4);
    }
    k.box("main", C, -x, x, 6, 12, up - 3, up + 3);
    k.box("main", C, -x, x, h * 0.5, h * 0.5 + 6, up - 5, up);
    // the bench itself
    k.box("main", C, -3.5, 3.5, seat - 13, seat - 7, up, d / 2 - 10);
    k.box("main", C, -3.5, 3.5, 0, seat - 7, d / 2 - 24, d / 2 - 17);
    k.box("main", C, -26, 26, 0, 6, d / 2 - 24, d / 2 - 17);
    k.box("main", C, -3.5, 3.5, 8, seat - 7, up - 3, up + 3);
    k.pad("accent", C, -15, 15, seat - 7, seat + 1, zB + 12, d / 2, 2.8);
    bar(k, w, y, up + 2, full ? [[22.5, 5.4, RED], [16, 4, YELLOW]] : []);
  },

  cableMachine(k, { w, d, h }) {
    const zB = -d / 2;
    const x = w / 2 - 14;
    for (const s of [-1, 1]) {
      k.box("main", C, s * x - 14, s * x + 14, 0, 6, zB, zB + 30);
      k.box("main", C, s * x - 3.5, s * x + 3.5, 0, 6, zB + 20, d / 2);
      k.pad("cloth", RUBBER, s * x - 5, s * x + 5, 0, 7, d / 2 - 8, d / 2, 1.4);
      for (const q of [-1, 1]) k.box("main", C, s * x + q * 12 - 2, s * x + q * 12 + 2, 6, h - 8, zB + 1, zB + 27);
      stack(k, s * x, zB + 14, 12, h * 0.46, h - 8, 17, 12);
      k.box("main", C, s * x - 14, s * x + 14, h - 10, h - 3, zB, zB + 30);
      // the column the pulley slides up and down
      const cz = d / 2 - 18;
      post(k, s * x, cz, 6, h - 9, 6);
      k.box("main", C, s * x - 3, s * x + 3, h - 10, h - 4, zB + 28, cz + 3);
      const y = s < 0 ? h * 0.72 : h * 0.4;
      k.pad("accent", C, s * x - 5, s * x + 5, y - 9, y + 9, cz - 4.6, cz + 5.4, 1.4);
      k.beam("accent", C, [s * x, y, cz + 4], [s * (x - 7), y, cz + 12], 5, 5);
      pulley(k, s * (x - 8), y - 3, cz + 13, 4.4);
      k.ball("cloth", BLACK, [s * (x - 8), y - 9, cz + 13.6], 2, 12);
      stirrup(k, s * (x - 8), y - 10, cz + 13.6);
      pulley(k, s * x, h - 14, cz + 6, 4);
      pulley(k, s * x, 13, cz + 6, 4);
      k.rod("cloth", BLACK, [s * x, h - 14, cz + 10], [s * x, 13, cz + 10], 0.35, 0.35, 6);
    }
    // the beam across, with a pull-up bar of several grips
    k.box("main", C, -x, x, h - 10, h - 3, zB + 10, zB + 17);
    k.box("accent", C, -22, 22, h - 10, h, zB + 17, zB + 17.6);
    tube(k, "metal", C, [[-w * 0.3, h - 14, zB + 34], [-w * 0.2, h - 8, zB + 36], [0, h - 8, zB + 36], [w * 0.2, h - 8, zB + 36], [w * 0.3, h - 14, zB + 34]], 1.7);
    for (const s of [-1, 1]) {
      k.beam("main", C, [s * w * 0.16, h - 7, zB + 16], [s * w * 0.16, h - 8, zB + 36], 4, 4);
      k.rod("cloth", RUBBER, [s * w * 0.1, h - 8, zB + 34], [s * w * 0.1, h - 8, zB + 50], 1.8, 1.8, 12);
    }
  },

  multiGym(k, { w, d, h }) {
    const zB = -d / 2;
    k.box("main", C, -4, 4, 0, 7, zB, d / 2 - 14);
    k.box("main", C, -w / 2, w / 2, 0, 7, zB + 34, zB + 41);
    k.box("main", C, -w * 0.3, w * 0.3, 0, 7, d / 2 - 21, d / 2 - 14);
    k.box("main", C, -18, 18, 0, 7, zB, zB + 7);
    for (const s of [-1, 1]) k.pad("cloth", RUBBER, s * (w / 2 - 4) - 4, s * (w / 2 - 4) + 4, 0, 8, zB + 33, zB + 42, 1.4);
    // the weights at the back, in their frame
    stack(k, 0, zB + 16, 12, h * 0.42, h - 9, 20, 13);
    for (const s of [-1, 1]) k.box("main", C, s * 14 - 1.6, s * 14 + 1.6, 7, h - 7, zB + 8, zB + 24);
    // the mast, and the arm out over the seat
    const mz = zB + 38;
    k.box("main", C, -4, 4, 7, h - 7, mz - 4, mz + 4);
    k.box("main", C, -4, 4, h - 9, h - 2, zB + 6, d * 0.12 + 6);
    pulley(k, 0, h - 11, d * 0.12, 5);
    pulley(k, 0, h - 11, zB + 16, 5);
    k.rod("cloth", BLACK, [0, h - 15, d * 0.12 + 5], [0, h - 28, d * 0.12 + 5], 0.4, 0.4, 6);
    // the pull-down bar, its ends turned down
    const py = h - 29;
    const pz = d * 0.12 + 5;
    tube(k, "shiny", STEEL, [[-w * 0.46, py - 9, pz], [-w * 0.34, py - 1, pz], [0, py, pz], [w * 0.34, py - 1, pz], [w * 0.46, py - 9, pz]], 1.5);
    for (const s of [-1, 1]) k.rod("cloth", RUBBER, [s * w * 0.47, py - 10, pz], [s * w * 0.36, py - 2.4, pz], 2, 2, 12);
    // the back pad, the seat, the press arms and the leg rollers
    k.pad("accent", C, -14, 14, 56, 118, mz + 4.5, mz + 12, 2.8);
    k.beam("main", C, [0, 32, mz], [0, 40, mz + 44], 7, 7);
    k.box("main", C, -3.5, 3.5, 7, 40, mz + 40, mz + 47);
    k.pad("accent", C, -17, 17, 41, 49, mz + 8, mz + 50, 2.8);
    k.rod("main", C, [-w * 0.33, h * 0.72, mz + 6], [w * 0.33, h * 0.72, mz + 6], 2.6, 2.6, 14);
    for (const s of [-1, 1]) {
      k.beam("main", C, [s * w * 0.33, h * 0.72, mz + 6], [s * w * 0.33, h * 0.46, mz + 26], 5, 5);
      k.rod("cloth", RUBBER, [s * w * 0.33, h * 0.47, mz + 26], [s * w * 0.17, h * 0.47, mz + 30], 1.9, 1.9, 12);
      k.rod("cloth", RUBBER, [s * w * 0.33, h * 0.46, mz + 26], [s * w * 0.33, h * 0.57, mz + 32], 1.9, 1.9, 12);
      k.beam("main", C, [s * w * 0.33, h * 0.47, mz + 26], [s * w * 0.33, h * 0.47, mz + 30], 4, 4);
    }
    k.beam("main", C, [0, 40, mz + 50], [0, 14, d / 2 - 10], 5, 5);
    for (const [y, z] of [[42, mz + 54], [17, d / 2 - 7]]) for (const s of [-1, 1]) {
      k.rod("shiny", STEEL, [0, y, z], [s * 22, y, z], 1.2, 1.2, 10);
      k.rod("accent", C, [s * 5, y, z], [s * 21, y, z], 5, 5, 20);
    }
  },

  pullUpTower(k, { w, d, h }) {
    const zB = -d / 2;
    const x = w * 0.29;
    const up = zB + 26;
    for (const s of [-1, 1]) {
      k.beam("main", C, [s * (x + 2), 3, zB + 3], [s * (w / 2 - 4), 3, d / 2 - 3], 6, 6);
      for (const [fx, z] of [[x + 2, zB + 4], [w / 2 - 4, d / 2 - 4]]) k.pad("cloth", RUBBER, s * fx - 4, s * fx + 4, 0, 7, z - 4, z + 4, 1.4);
      k.beam("main", C, [s * (x + 4), 5, up], [s * x, h - 6, up], 6, 6);
      k.beam("main", C, [s * (x + 9), 5, up + 30], [s * (x + 2), h * 0.42, up + 2], 4, 4);
      // the dip arms, with somewhere to rest the elbows
      const y = h * 0.56;
      k.beam("main", C, [s * x, y - 5, up], [s * x, y - 5, up + 46], 5, 5);
      k.pad("accent", C, s * x - 5.4, s * x + 5.4, y - 2, y + 3, up + 6, up + 38, 2);
      k.rod("cloth", RUBBER, [s * x, y - 4, up + 43], [s * x, y + 10, up + 47], 1.9, 1.9, 14);
      // press-up handles down low
      k.beam("main", C, [s * (x + 3), 20, up], [s * (x + 3), 20, up + 15], 4, 4);
      k.rod("cloth", RUBBER, [s * (x + 3), 20, up + 14], [s * (x + 3), 20, up + 30], 1.8, 1.8, 14);
      k.beam("main", C, [s * x, h - 6, up], [s * x, h - 3, up + 26], 5, 5);
    }
    k.box("main", C, -x, x, 1, 6, zB + 1, zB + 7);
    k.box("main", C, -x - 2, x + 2, h * 0.4, h * 0.4 + 5, up - 2.5, up + 2.5);
    k.box("main", C, -x, x, h * 0.62, h * 0.62 + 5, up - 2.5, up + 2.5);
    k.pad("accent", C, -14, 14, h * 0.42, h * 0.67, up + 2.8, up + 9.5, 2.6);
    tube(k, "metal", C, [[-w * 0.47, h - 12, up + 27], [-w * 0.35, h - 3, up + 26], [0, h - 2, up + 26], [w * 0.35, h - 3, up + 26], [w * 0.47, h - 12, up + 27]], 1.7);
    for (const s of [-1, 1]) k.rod("cloth", RUBBER, [s * w * 0.48, h - 12.8, up + 27], [s * w * 0.37, h - 4.4, up + 26], 2.1, 2.1, 14);
  },

  barbell(k, { w, d, h }) {
    const r = Math.min(d, h) / 2;
    k.rod("shiny", STEEL, [-w / 2, h / 2, 0], [w / 2, h / 2, 0], 1.4, 1.4, 14);
    const s = dressKit(1);
    // drawn round, then made to fit
    const inner = w / 2 - Math.min(42, w * 0.19);
    for (const q of [-1, 1]) {
      s.rod("shiny", STEEL, [q * inner, r, 0], [(q * w) / 2, r, 0], 2.5, 2.5, 16);
      s.rod("shiny", STEEL, [q * (inner - 1.5), r, 0], [q * (inner + 1.5), r, 0], 3.8, 3.8, 18);
      s.rod("cloth", "#8f9294", [q * 20, r, 0], [q * w * 0.26, r, 0], 1.46, 1.46, 14);
      let x = inner + 1.8;
      for (const [mat, k1, t] of [["main", 1, 7], ["accent", 1, 5.4], ["main", 0.7, 4]] as const) {
        const R = r * k1;
        s.rod(mat, C, [q * x, r, 0], [q * (x + t), r, 0], R * 0.94, R * 0.94, 40);
        s.ring(mat, C, [q * (x + t / 2), r, 0], R - t / 2, t / 2, { rot: [0, Math.PI / 2, 0], seg: 40 });
        s.ring("cloth", "#e9e7e1", [q * (x + t), r, 0], R * 0.66, 0.35, { rot: [0, Math.PI / 2, 0], seg: 36, tubeSeg: 4 });
        s.rod("shiny", STEEL, [q * x, r, 0], [q * (x + t + 0.2), r, 0], R * 0.2, R * 0.2, 20);
        x += t + 0.3;
      }
      s.rod("cloth", BLACK, [q * x, r, 0], [q * (x + 2.6), r, 0], 3.8, 3.8, 18);
    }
    k.absorb(s, new THREE.Matrix4().makeScale(1, h / (2 * r), d / (2 * r)));
  },

  plateTree(k, { w, d, h, full }) {
    for (const s of [-1, 1]) {
      k.box("main", C, s * (w / 2 - 6) - 3, s * (w / 2 - 6) + 3, 1, 7, -d / 2, d / 2);
      for (const z of [-1, 1]) k.pad("cloth", RUBBER, s * (w / 2 - 6) - 4, s * (w / 2 - 6) + 4, 0, 7.6, z * (d / 2 - 4) - 4, z * (d / 2 - 4) + 4, 1.4);
    }
    k.box("main", C, -w / 2 + 6, w / 2 - 6, 1, 7, -3, 3);
    for (const s of [-1, 1]) k.beam("main", C, [s * 12, 6, 0], [s * 4, h - 3, 0], 6, 7);
    k.pad("main", C, -8, 8, h - 6, h, -4.6, 4.6, 1.6);
    // three pegs a side, the biggest weights at the bottom
    const sets: Load[] = [[[22.5, 6, RED], [22.5, 5.4, BLUE]], [[17, 4.4, YELLOW], [17, 4, YELLOW]], [[12, 3.4, GREEN], [10, 3, PLATE], [10, 3, PLATE]]];
    for (const [i, set] of sets.entries()) {
      const y = [h * 0.28, h * 0.62, h * 0.87][i];
      for (const s of [-1, 1]) {
        const x0 = 15.5 - (8 * y) / h;
        k.rod("shiny", STEEL, [s * x0, y, 0], [s * (w / 2 - 3), y, 0], 2.5, 2.5, 16);
        k.rod("cloth", BLACK, [s * (w / 2 - 3), y, 0], [s * (w / 2 - 1.6), y, 0], 2.7, 2.7, 16);
        if (!full) continue;
        const fit = Math.min(1, d / 47, h / 107);
        let x = s * (x0 + 1);
        for (const [r, t, c] of set) x = plate(k, x, y, 0, s, r * fit, t, c);
      }
    }
  },

  kettlebells(k, { w, d, h }) {
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 3);
      k.pad("main", C, x - 3, x + 3, 0, 5, -d / 2, d / 2, 1.4);
      k.beam("main", C, [x, 4, -d * 0.1], [x, h * 0.72, -d * 0.24], 5, 7);
    }
    const n = Math.max(3, Math.round(w / 23));
    for (const [y, z, sizes] of [[14, d * 0.12, [29, 27]], [h * 0.66, -d * 0.2, [23, 19]]] as const) {
      k.pad("main", C, -w / 2 + 3, w / 2 - 3, y, y + 2.4, z - 13, z + 13, 1);
      k.box("main", C, -w / 2 + 3, w / 2 - 3, y - 2, y + 4.6, z + 12, z + 13.4);
      k.box("cloth", RUBBER, -w / 2 + 5, w / 2 - 5, y + 2.4, y + 2.8, z - 12, z + 12);
      const room = y < 20 ? h * 0.66 - 20 : h - y - 2.8;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        kettlebell(k, -w / 2 + 6 + ((i + 0.5) * (w - 12)) / n, y + 2.8, z, Math.min(room, sizes[0] + (sizes[1] - sizes[0]) * t));
      }
    }
  },

  adjustableDumbbells(k, { w, d, h }) {
    const top = h - 24;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 8);
      k.pad("main", C, x - 3, x + 3, 0, 4, -d / 2, d / 2, 1.4);
      k.beam("main", C, [x, 3, d * 0.1], [x, top, -d * 0.04], 6, 5);
    }
    k.box("main", C, -w / 2 + 8, w / 2 - 8, 14, 18, -d * 0.02, d * 0.06);
    k.pad("main", C, -w / 2, w / 2, top, top + 3, -d / 2 + 2, d / 2 - 2, 1.2);
    for (const s of [-1, 1]) {
      const x = s * w * 0.25;
      // the cradle, then the dumbbell lying front to back in it
      k.pad("cloth", RUBBER, x - 10.5, x + 10.5, top + 3, top + 7, -d / 2 + 4, d / 2 - 4, 1.6);
      const y = top + 14;
      k.rod("shiny", STEEL, [x, y, -d * 0.36], [x, y, d * 0.36], 1.4, 1.4, 12);
      k.rod("cloth", BLACK, [x, y, -6], [x, y, 6], 2, 2, 14);
      for (const q of [-1, 1]) {
        for (let i = 0; i < 6; i++) k.rod("cloth", i % 2 ? "#3b3f42" : PLATE, [x, y, q * (7.4 + i * 1.9)], [x, y, q * (8.9 + i * 1.9)], 9.4, 9.4, 28);
        k.rod("accent", C, [x, y, q * 18.8], [x, y, q * 21], 6.4, 6.4, 28);
        k.rod("cloth", "#e9e7e1", [x, y, q * 21], [x, y, q * 21.2], 4.4, 4.4, 24);
        k.rod("accent", C, [x, y, q * 21], [x, y, q * 21.8], 2.6, 2.6, 16);
      }
    }
  },

  medicineBalls(k, { w, d, h }) {
    const zB = -d / 2;
    k.pad("main", C, -w / 2, w / 2, 0, 3, zB, d / 2, 1.2);
    for (const s of [-1, 1]) k.box("main", C, s * w * 0.2 - 1.8, s * w * 0.2 + 1.8, 2, h, zB + 2, zB + 6);
    k.box("main", C, -w * 0.2, w * 0.2, h - 5, h - 1, zB + 2.4, zB + 5.6);
    const n = Math.max(3, Math.round(h / 31));
    const step = (h - 6) / n;
    const colors = [PLATE, RED, BLUE, GREEN, YELLOW];
    for (let i = 0; i < n; i++) {
      const y = 5 + i * step;
      const r = Math.min(step * 0.46, w * 0.36, d * 0.36) * (1 - i * 0.045);
      const z = zB + 8 + r;
      for (const s of [-1, 1]) tube(k, "main", C, [[s * w * 0.2, y + 5, zB + 4], [s * r * 0.62, y + 1.6, z - r * 0.3], [s * r * 0.62, y + 1.6, z + r * 0.6], [s * r * 0.58, y + 4, z + r * 0.86]], 0.9);
      const by = y + 1 + r;
      k.ball(i % 2 ? "accent" : "cloth", i % 2 ? C : colors[(i / 2) % colors.length], [0, by, z], r, 26);
      for (const rot of [[0, 0, 0], [Math.PI / 2, 0, 0]] as V3[]) k.ring("cloth", "#17191a", [0, by, z], r, 0.35, { rot, seg: 36, tubeSeg: 4 });
    }
  },

  reformer(k, { w, d, h }) {
    const zB = -d / 2;
    const top = Math.min(34, h * 0.56);
    for (const s of [-1, 1]) {
      k.box("main", C, s > 0 ? w / 2 - 5 : -w / 2, s > 0 ? w / 2 : -w / 2 + 5, top - 13, top, zB, d / 2);
      k.box("shiny", STEEL, s * (w / 2 - 6.4) - 1.2, s * (w / 2 - 6.4) + 1.2, top - 8, top - 5, zB + 5, d / 2 - 5);
      for (const z of [zB + 14, 0, d / 2 - 14]) k.box("main", C, s > 0 ? w / 2 - 6 : -w / 2 + 0.6, s > 0 ? w / 2 - 0.6 : -w / 2 + 6, 0, top - 13, z - 5, z + 5);
    }
    k.box("main", C, -w / 2 + 5, w / 2 - 5, top - 13, top, zB, zB + 5);
    k.box("main", C, -w / 2 + 5, w / 2 - 5, top - 13, top, d / 2 - 5, d / 2);
    k.pad("accent", C, -w / 2 + 2, w / 2 - 2, top, top + 4, d / 2 - 30, d / 2 - 1, 1.6);
    // the sliding bed, with its headrest and shoulder stops
    const [z0, z1] = [-d * 0.24, d * 0.2];
    k.box("main", C, -w / 2 + 6, w / 2 - 6, top - 3, top, z0, z1);
    k.pad("accent", C, -w / 2 + 5.6, w / 2 - 5.6, top, top + 5, z0 + 20, z1, 2);
    k.pad("accent", C, -13, 13, top, top + 5.6, z0, z0 + 19.4, 2);
    for (const s of [-1, 1]) {
      k.box("main", C, s * 19 - 5, s * 19 + 5, top, top + 3, z0 + 6, z0 + 18);
      k.pad("accent", C, s * 19 - 5.4, s * 19 + 5.4, top + 3, top + 17, z0 + 12, z0 + 19, 2.6);
      // the ropes, over their pulleys to the loops
      k.rod("metal", C, [s * (w / 2 - 6), top, zB + 9], [s * (w / 2 - 6), h - 5, zB + 9], 1.3, 1.3, 12);
      pulley(k, s * (w / 2 - 6), h - 4, zB + 9, 4);
      tube(k, "cloth", "#e8e4da", [[s * (w / 2 - 6), h - 1, zB + 12], [s * 24, top + 14, z0 - 12], [s * 19, top + 18, z0 + 13]], 0.6);
      k.ring("cloth", "#3a3d40", [s * 19, top + 15, z0 + 21], 5.4, 1, { rot: [0.35, 0, 0], seg: 24 });
      tube(k, "metal", C, [[s * (w / 2 - 4), top - 5, d * 0.27], [s * (w / 2 - 5), h * 0.8, d * 0.33], [s * (w / 2 - 9), h - 3, d * 0.35]], 1.4);
    }
    // the foot bar, and the springs under the bed
    k.rod("accent", C, [-w / 2 + 8, h - 3, d * 0.35], [w / 2 - 8, h - 3, d * 0.35], 3, 3, 18);
    for (let i = 0; i < 5; i++) k.rod("shiny", [RED, YELLOW, BLUE, RED, GREEN][i], [-16 + i * 8, top - 7, z1 - 6], [-16 + i * 8, top - 7, d / 2 - 28], 1.4, 1.4, 10);
  },

  plyoBox(k, { w, d, h }) {
    const t = 1.8;
    // sides with a slot to lift it by: four strips round each hole
    for (const s of [-1, 1]) {
      const [x0, x1] = s > 0 ? [w / 2 - t, w / 2] : [-w / 2, -w / 2 + t];
      const hy = h * 0.68;
      k.box("main", C, x0, x1, 0, hy, -d / 2, d / 2);
      k.box("main", C, x0, x1, hy + 4, h - t, -d / 2, d / 2);
      k.box("main", C, x0, x1, hy, hy + 4, -d / 2, -7);
      k.box("main", C, x0, x1, hy, hy + 4, 7, d / 2);
      k.box("cloth", "#1d1a17", s > 0 ? x0 - 0.4 : x1, s > 0 ? x0 : x1 + 0.4, hy - 1, hy + 5, -8, 8);
    }
    for (const s of [-1, 1]) {
      const [z0, z1] = s > 0 ? [d / 2 - t, d / 2] : [-d / 2, -d / 2 + t];
      k.box("main", C, -w / 2 + t, w / 2 - t, 0, h - t, z0, z1);
      // the joints at the corners, where one side's end grain shows
      const n = Math.max(3, Math.round(h / 15));
      for (let i = 0; i < n; i += 1) for (const q of [-1, 1]) if (i % 2) k.box("accent", C, q > 0 ? w / 2 - t : -w / 2 - 0.05, q > 0 ? w / 2 + 0.05 : -w / 2 + t, (i * (h - t)) / n, ((i + 1) * (h - t)) / n, s > 0 ? d / 2 - t : -d / 2 - 0.05, s > 0 ? d / 2 + 0.05 : -d / 2 + t);
    }
    k.box("main", C, -w / 2, w / 2, h - t, h, -d / 2, d / 2);
    for (const x of [-1, 1]) for (const z of [-1, 0, 1]) k.rod("shiny", STEEL, [x * (w / 2 - 1), h, z * (d / 2 - 6)], [x * (w / 2 - 1), h + 0.05, z * (d / 2 - 6)], 0.4, 0.4, 8);
  },

  aerobicStep(k, { w, d, h }) {
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 14);
      k.pad("accent", C, x - 14, x + 14, 0, h * 0.38, -d / 2 + 0.5, d / 2 - 0.5, 1.6);
      k.pad("accent", C, x - 12.5, x + 12.5, h * 0.36, h * 0.66, -d / 2 + 1.6, d / 2 - 1.6, 1.4);
    }
    k.pad("main", C, -w / 2, w / 2, h * 0.62, h * 0.94, -d / 2, d / 2, 2.4);
    k.pad("cloth", "#3a3d40", -w / 2 + 3, w / 2 - 3, h * 0.88, h * 0.98, -d / 2 + 3, d / 2 - 3, 0.6);
    // the ribs that stop feet slipping
    const n = Math.round((d - 10) / 3);
    for (let i = 0; i < n; i++) k.box("cloth", "#4a4e51", -w / 2 + 5, w / 2 - 5, h * 0.97, h, -d / 2 + 5 + (i * (d - 10)) / n, -d / 2 + 6.2 + (i * (d - 10)) / n);
  },

  foamRollers(k, { w, d, h }) {
    // two on the floor and one on top, like logs; blocks and a ball beside them
    const r = h / 3.75;
    const long = w * 0.66;
    const x0 = -w / 2;
    const roll = (y: number, z: number, mat: DressMat, color: string) => {
      k.rod(mat, color, [x0, y, z], [x0 + long, y, z], r * 0.95, r * 0.95, 32);
      k.rod("cloth", "#17191a", [x0 - 0.05, y, z], [x0 + long + 0.05, y, z], r * 0.6, r * 0.6, 24);
      const n = Math.round(long / 6);
      for (let i = 0; i < n; i++) k.rod(mat, color, [x0 + ((i + 0.16) * long) / n, y, z], [x0 + ((i + 0.84) * long) / n, y, z], r, r, 32);
    };
    const z = -d / 2 + r;
    roll(r, z, "main", C);
    roll(r, z + 2 * r, "accent", C);
    roll(r * 2.73, z + r, "cloth", PLATE);
    const bx = x0 + long + 4;
    k.pad("accent", C, bx, w / 2, 0, h * 0.24, -d / 2 + 2, -d / 2 + 25, 0.8);
    k.pad("main", C, bx + 0.6, w / 2 - 0.4, h * 0.24, h * 0.48, -d / 2 + 3, -d / 2 + 26, 0.8);
    k.ball("cloth", RED, [bx + 7, 5, d / 2 - 6], 5, 20);
  },

  wallBars(k, { w, d, h }) {
    const zB = -d / 2;
    for (const s of [-1, 1]) {
      k.box("main", C, s > 0 ? w / 2 - 4 : -w / 2, s > 0 ? w / 2 : -w / 2 + 4, 0, h, zB, d / 2 - 7);
      k.box("main", C, s > 0 ? w / 2 - 4 : -w / 2, s > 0 ? w / 2 : -w / 2 + 4, h - 16, h, zB, d / 2);
      for (const y of [h * 0.16, h * 0.84]) k.box("shiny", STEEL, s * (w / 2 - 6) - 2, s * (w / 2 - 6) + 2, y - 2, y + 2, zB, zB + 4);
    }
    const n = Math.max(5, Math.round((h - 24) / 15));
    for (let i = 0; i < n; i++) {
      const y = 12 + (i * (h - 34)) / (n - 1);
      k.rod("accent", C, [-w / 2 + 3, y, d / 2 - 11], [w / 2 - 3, y, d / 2 - 11], 1.8, 1.8, 16);
    }
    // the top bar stands forward, to hang from
    k.rod("accent", C, [-w / 2 + 3, h - 6, d / 2 - 3], [w / 2 - 3, h - 6, d / 2 - 3], 2, 2, 16);
  },

  pullUpBar(k, { w, d, h }) {
    const zB = -d / 2;
    const x = w * 0.3;
    for (const s of [-1, 1]) {
      k.box("main", C, s * x - 4, s * x + 4, 0, h, zB, zB + 1);
      for (const y of [4, h - 4]) k.rod("shiny", STEEL, [s * x, y, zB + 1], [s * x, y, zB + 1.8], 1.3, 1.3, 6);
      k.box("main", C, s * x - 2, s * x + 2, h - 7, h - 3, zB + 1, d / 2 - 5);
      k.beam("main", C, [s * x, 4, zB + 2], [s * x, h - 7, d * 0.2], 3.4, 3.4);
      k.rod("cloth", RUBBER, [s * w * 0.13, h - 3.4, d * 0.02], [s * w * 0.13, h - 3.4, d / 2 - 2], 1.9, 1.9, 14);
    }
    k.rod("main", C, [-x, h - 4, d * 0.05], [x, h - 4, d * 0.05], 1.5, 1.5, 14);
    tube(k, "metal", C, [[-w / 2 + 2, h - 11, d / 2 - 2], [-w * 0.38, h - 4, d / 2 - 3], [0, h - 3.4, d / 2 - 3], [w * 0.38, h - 4, d / 2 - 3], [w / 2 - 2, h - 11, d / 2 - 2]], 1.6);
    for (const s of [-1, 1]) k.rod("accent", C, [s * (w / 2 - 1.6), h - 11.6, d / 2 - 2], [s * w * 0.39, h - 4.6, d / 2 - 3], 2, 2, 14);
  },

  resistanceBands(k, { w, d, h, full }) {
    const zB = -d / 2;
    k.box("main", C, -w / 2, w / 2, h - 9, h, zB, zB + 2);
    const n = Math.max(4, Math.round(w / 11));
    const colors = [YELLOW, RED, "", BLUE, PLATE, GREEN];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const y = h - 5;
      tube(k, "shiny", STEEL, [[x, y, zB + 2], [x, y - 1, d / 2 - 3], [x, y + 2.6, d / 2 - 1]], 0.7);
      if (!full) continue;
      const color = colors[i % colors.length];
      const [mat, c]: [DressMat, string] = color ? ["cloth", color] : ["accent", C];
      const z = (zB + d / 2) / 2 + 1;
      if (i === n - 1) {
        // a skipping rope, looped over the last hook
        for (const s of [-1, 1]) {
          tube(k, "cloth", BLACK, [[x, y + 0.5, z], [x + s * 2.6, y - 20, z + 0.6], [x + s * 3, y - 46, z], [x + s * 1.4, y - 62, z]], 0.4);
          k.rod("accent", C, [x + s * 1.4, y - 76, z], [x + s * 1.4, y - 61, z], 1.5, 1.3, 14);
        }
        continue;
      }
      // a loop of band, wider the stronger it is, hanging down either side of the hook
      const half = 0.7 + (i % 5) * 0.42;
      const drop = (h - 9) * (0.98 - (i % 3) * 0.05);
      const pts: V3[] = [[x, y + 0.8, z], [x + 2.4, y - 6, z], [x + 2.2, y - drop * 0.6, z], [x + 1.3, y - drop + 0.6, z], [x - 1.3, y - drop + 0.6, z], [x - 2.2, y - drop * 0.6, z], [x - 2.4, y - 6, z]];
      const s = dressKit(1);
      tube(s, mat, c, pts.map(([a, b]) => [a, b, 0] as V3), 0.42, { closed: true, seg: 48 });
      k.absorb(s, new THREE.Matrix4().makeTranslation(0, 0, z).multiply(new THREE.Matrix4().makeScale(1, 1, half / 0.42)));
    }
  },

  wallPunchBag(k, { w, d, h }) {
    const zB = -d / 2;
    const r = Math.min(18, w * 0.3);
    const z = d / 2 - r - 0.5;
    // the bracket: a plate on the wall, an arm out and a brace each side
    k.box("accent", C, -w / 2, w / 2, h - 12, h - 5, zB, zB + 3);
    k.box("accent", C, -w / 2, w / 2, h - 42, h - 35, zB, zB + 3);
    k.box("accent", C, -3.5, 3.5, h - 46, h, zB, zB + 4);
    k.box("accent", C, -3, 3, h - 10, h - 4, zB + 3, z + 5);
    for (const s of [-1, 1]) {
      k.beam("accent", C, [s * (w / 2 - 5), h - 8.5, zB + 3], [0, h - 7, z - 6], 4, 4);
      for (const y of [h - 8.5, h - 38.5]) k.rod("shiny", STEEL, [s * (w / 2 - 4), y, zB + 3], [s * (w / 2 - 4), y, zB + 4], 1.4, 1.4, 6);
    }
    k.beam("accent", C, [0, h - 40, zB + 3], [0, h - 10, z - 8], 4, 4);
    k.rod("shiny", STEEL, [0, h - 15, z], [0, h - 10, z], 1, 1, 10);
    bag(k, z, 0, h - 34, h - 15, r);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
