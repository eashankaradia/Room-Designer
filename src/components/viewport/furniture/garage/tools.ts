"use client";

import * as THREE from "three";
import type { ToolSet } from "@/lib/types";
import type { ToolArea } from "@/lib/furniture/garage";
import { dressKit, loft, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { tube } from "../household/parts";

/**
 * Tools and kit that hang on a tool board, and the bikes on a bike rack. Each
 * tool is drawn hanging from (0, 0), its back at z = 0, going down to -h.
 * Everything ends in a mesh per material, however many there are.
 */

const STEEL = "#b9bdc0";
const DARK = "#26282a";
const ASH = "#c79a63";
const RED = "#c0392b";
const BLUE = "#2f5a86";
const YELLOW = "#d9a02b";
const TEAL = "#2f7f86";

interface Tool {
  w: number;
  h: number;
  /** How far it sticks out. */
  d: number;
  draw: (k: DressKit) => void;
}

const at = (x: number, y: number, z = 0) => placeAt(x, y, z);
const flat = (k: DressKit, mat: "shiny" | "leather" | "cloth", color: string, pts: Array<[number, number]>, thick: number, z = 0.4, bevel = 0) => slab(k, mat, color, pts, thick, at(0, 0, z), bevel);

const spanner = (len: number, x: number, k: DressKit) => {
  k.box("shiny", STEEL, x - len * 0.035, x + len * 0.035, -len * 0.92, -len * 0.1, 0.4, 0.9);
  k.ring("shiny", STEEL, [x, -len * 0.06, 0.65], len * 0.05, len * 0.022, { seg: 14, tubeSeg: 6 });
  k.ring("shiny", STEEL, [x, -len * 0.95, 0.65], len * 0.055, len * 0.025, { seg: 12, tubeSeg: 6, arc: Math.PI * 1.5, rot: [0, 0, Math.PI * 0.75] });
};

/** A power tool's body, handle and battery, seen from the side. */
const powerTool = (k: DressKit, color: string, nose: "bit" | "blade" | "pad") => {
  k.pad("leather", color, -9, 7, -8, 0, 0.5, 7, 2.4);
  k.pad("leather", DARK, -7, -2.4, -18, -6, 1.4, 6, 1.6, { rot: [0, 0, -0.18] });
  k.pad("leather", DARK, -10, 1.6, -22, -17, 0.8, 6.8, 0.8);
  if (nose === "bit") {
    k.rod("leather", DARK, [7, -4, 3.7], [11, -4, 3.7], 2.3, 1.5, 14);
    k.rod("shiny", STEEL, [11, -4, 3.7], [17, -4, 3.7], 0.35, 0.3, 8);
  }
  if (nose === "blade") {
    k.box("shiny", STEEL, 3, 12, -10, -9.4, 0.8, 7);
    k.box("shiny", STEEL, 6, 7, -16, -8, 3.4, 3.8);
  }
  if (nose === "pad") {
    k.pad("cloth", "#8b5a3a", -10, 11, -10.6, -8.4, 0, 7.6, 0.5);
  }
};

const longHandle = (k: DressKit, len: number, head: number, x = 0) => {
  k.rod("cloth", ASH, [x, -4, 1.6], [x, -len + head, 1.6], 1.5, 1.5, 10);
  // a D-shaped grip
  k.ring("leather", DARK, [x, -3.2, 1.6], 3.4, 0.9, { seg: 16, tubeSeg: 6 });
};

const HAND: Tool[] = [
  { w: 13, h: 32, d: 4, draw: (k) => {
    k.rod("cloth", ASH, [0, -31, 1.6], [0, -3, 1.6], 1.5, 1.1, 10);
    k.pad("shiny", STEEL, -6, 3, -5, -1.4, 0.4, 3.2, 0.5);
    flat(k, "shiny", STEEL, [[2.4, -1.8], [6.4, -0.4], [6, -1.6], [2.4, -4.4]], 2.2, 0.8);
  } },
  { w: 52, h: 15, d: 3, draw: (k) => {
    flat(k, "shiny", "#c9cdd0", [[-26, -2], [12, 0], [12, -13], [-26, -7]], 0.25, 0.9);
    for (let i = 0; i < 18; i++) k.panel("shiny", "#c9cdd0", [[-25 + i * 2, -7.1 - i * 0.32, 1], [-24 + i * 2, -8.4 - i * 0.32, 1], [-23 + i * 2, -7.4 - i * 0.32, 1]]);
    k.pad("cloth", ASH, 11, 16, -14, 0.5, 0.2, 2.4, 0.9, { rot: [0, 0, 0.16] });
    k.pad("cloth", ASH, 21, 25, -13, 0, 0.2, 2.4, 0.9, { rot: [0, 0, 0.16] });
    for (const y of [-1.6, -12.4]) k.pad("cloth", ASH, 13, 24, y - 1.6, y + 1.6, 0.2, 2.4, 0.9);
  } },
  { w: 34, h: 28, d: 1, draw: (k) => [27, 24, 21, 18.5, 16, 14].forEach((len, i) => spanner(len, -14 + i * 5.6, k)) },
  { w: 30, h: 25, d: 3, draw: (k) => [RED, YELLOW, BLUE, RED, DARK].forEach((c, i) => {
    const x = -12 + i * 6;
    const len = 24 - i * 1.8;
    k.rod("leather", c, [x, -len * 0.42, 1.6], [x, 0, 1.6], 1.1, 1.5, 10);
    k.rod("shiny", STEEL, [x, -len, 1.6], [x, -len * 0.42, 1.6], 0.35, 0.35, 8);
  }) },
  { w: 24, h: 21, d: 2, draw: (k) => [-6, 6].forEach((x, i) => {
    for (const s of [-1, 1]) {
      k.beam("leather", i ? BLUE : RED, [x + s * 0.8, -8, 1], [x + s * 3.4, -20, 1], 1.8, 1.4);
      k.beam("shiny", "#8b9094", [x - s * 0.7, -8.6, 1], [x + s * 0.7, -0.6, 1], 1.7, 1.1);
    }
    k.rod("shiny", STEEL, [x, -8, 0.2], [x, -8, 2], 1.3, 1.3, 12);
  }) },
  { w: 62, h: 7, d: 2.6, draw: (k) => {
    k.box("leather", YELLOW, -30, 30, -6, 0, 0.3, 2.5);
    for (const x of [-22, 0, 22]) k.pad("glass", "#cfe39a", x - 2.6, x + 2.6, -4.4, -1.4, 0.2, 2.7, 0.8);
    for (const x of [-30.4, 29.4]) k.box("leather", DARK, x, x + 1, -6.2, 0.2, 0.2, 2.6);
  } },
  { w: 13, h: 10, d: 4, draw: (k) => {
    k.pad("leather", YELLOW, -4, 4, -8.5, -0.5, 0.2, 3.8, 1.8);
    k.drum("leather", DARK, [0, -4.5, 3.7], 0.1, 0.1, 6);
    k.box("shiny", "#e8c95a", 3.6, 6, -8.2, -7.8, 1, 3);
  } },
  { w: 22, h: 36, d: 3.4, draw: (k) => {
    // a quick clamp
    k.box("shiny", "#7f858a", -8, -6.4, -35, -1, 1, 2.2);
    k.pad("leather", BLUE, -9, 6, -5, -1, 0.4, 3, 0.8);
    k.pad("leather", BLUE, -10, 6, -24, -19, 0.4, 3, 0.8);
    k.rod("leather", DARK, [-7, -26, 1.7], [-7, -35, 1.7], 1.5, 1.7, 10);
    for (const y of [-6.4, -18.6]) k.box("leather", DARK, 3, 6, y - 0.7, y + 0.7, 0.4, 3);
  } },
  { w: 24, h: 24, d: 1.4, draw: (k) => {
    // a set square
    k.box("cloth", "#6b4a33", -11, -7, -23, 0, 0.2, 1.4);
    k.box("shiny", STEEL, -7, 11, -4.4, -0.6, 0.6, 0.85);
  } },
];

const POWER: Tool[] = [
  { w: 30, h: 23, d: 7, draw: (k) => powerTool(k, TEAL, "bit") },
  { w: 26, h: 23, d: 7, draw: (k) => powerTool(k, YELLOW, "blade") },
  { w: 25, h: 23, d: 8, draw: (k) => powerTool(k, BLUE, "pad") },
  { w: 33, h: 26, d: 9, draw: (k) => {
    // a circular saw
    k.rod("shiny", STEEL, [0, -15, 1], [0, -15, 1.4], 9.6, 9.6, 30);
    k.rod("leather", RED, [0, -14, 1.6], [0, -14, 4.6], 10.4, 9.6, 28);
    k.box("shiny", "#8d9296", -15, 15, -20, -19.3, 0.4, 9);
    k.pad("leather", DARK, -13, 7, -4.6, -1, 2, 6, 1.4);
    k.pad("leather", DARK, -12, -4, -14, -5, 4, 9, 1.6);
  } },
  { w: 26, h: 26, d: 6, draw: (k) => {
    // a coiled extension lead
    for (let i = 0; i < 4; i++) k.ring("leather", "#d9742b", [0, -13, 0.8 + i * 1.1], 9.6 + (i % 2) * 1, 0.6, { seg: 26, tubeSeg: 6 });
    k.pad("leather", DARK, -3, 3, -26, -20, 0.6, 3.6, 0.8);
  } },
  ...[HAND[0], HAND[2], HAND[3]],
];

const GARDEN: Tool[] = [
  { w: 22, h: 108, d: 4, draw: (k) => {
    longHandle(k, 108, 30);
    flat(k, "shiny", "#8f979c", [[-9, -78], [9, -78], [9, -98], [0, -107], [-9, -98]], 0.8, 1.2);
    k.rod("shiny", "#8f979c", [0, -82, 1.8], [0, -70, 1.8], 2, 1.9, 10);
  } },
  { w: 21, h: 106, d: 4, draw: (k) => {
    longHandle(k, 106, 30);
    k.box("shiny", "#8f979c", -8.6, 8.6, -80, -77, 1, 2.2);
    for (let i = 0; i < 4; i++) k.beam("shiny", "#8f979c", [-8 + i * 5.33, -78, 1.6], [-8 + i * 5.33, -105, 1.6], 1, 0.8);
    k.rod("shiny", "#8f979c", [0, -79, 1.8], [0, -70, 1.8], 1.4, 1.8, 10);
  } },
  { w: 42, h: 150, d: 8, draw: (k) => {
    // a rake, head up
    k.rod("cloth", ASH, [0, -149, 1.8], [0, -4, 1.8], 1.5, 1.4, 10);
    k.box("shiny", "#6f777c", -20, 20, -5, -3, 1, 2.6);
    for (let i = 0; i < 13; i++) k.beam("shiny", "#6f777c", [-19 + i * 3.17, -4, 2.4], [-19 + i * 3.17, -5.6, 8], 0.6, 0.6);
  } },
  { w: 34, h: 148, d: 5, draw: (k) => {
    // a stiff broom, head up
    k.rod("cloth", ASH, [0, -147, 2.6], [0, -9, 2.6], 1.5, 1.4, 10);
    k.pad("cloth", "#8b5a35", -16, 16, -9, -5.6, 0.4, 4.8, 0.8);
    for (let i = 0; i < 22; i++) k.beam("cloth", i % 2 ? "#3f6b4c" : "#4b7a56", [-15 + i * 1.43, -5.8, 2.6], [-15.3 + i * 1.46, 0, 2.6], 1.3, 4);
  } },
  { w: 26, h: 56, d: 3, draw: (k) => {
    // shears
    for (const s of [-1, 1]) {
      k.beam("shiny", STEEL, [s * -1, -30, 1.2], [s * 3.4, -2, 1.2], 3, 0.5);
      k.beam("shiny", "#6f777c", [s * 1, -30, 1.6], [s * 7, -42, 1.6], 1.6, 1);
      k.rod("leather", RED, [s * 7, -41, 1.6], [s * 10.6, -55, 1.6], 1.5, 1.7, 10);
    }
  } },
  { w: 34, h: 36, d: 9, draw: (k) => {
    for (let i = 0; i < 9; i++) k.ring("leather", "#5f9e4a", [0, -18, 1.4 + (i % 4) * 1.8], 13 + (i % 3) * 1.3, 0.95, { seg: 30, tubeSeg: 6 });
  } },
  { w: 26, h: 30, d: 4, draw: (k) => [-6, 6].forEach((x, i) => {
    // a trowel and a hand fork
    k.rod("cloth", ASH, [x, -12, 1.6], [x, 0, 1.6], 1.4, 1.2, 10);
    k.rod("shiny", STEEL, [x, -16, 1.6], [x, -11, 1.6], 0.6, 0.6, 8);
    if (i) for (const t of [-2.6, 0, 2.6]) k.beam("shiny", STEEL, [x + t, -16, 1.4], [x + t, -29, 1.4], 0.7, 0.6);
    else flat(k, "shiny", STEEL, [[x - 3.4, -16], [x + 3.4, -16], [x + 3, -24], [x, -29.5], [x - 3, -24]], 0.4, 1.4);
    if (i) k.box("shiny", STEEL, x - 3, x + 3, -16.6, -15.6, 1, 1.8);
  }) },
];

const SPORTS: Tool[] = [
  { w: 28, h: 69, d: 3, draw: (k) => {
    // a tennis racket
    const ring = new THREE.TorusGeometry(1, 0.075, 8, 36);
    ring.scale(12.4, 16, 12);
    ring.translate(0, -17, 1.4);
    ring.computeVertexNormals();
    k.add("leather", BLUE, ring);
    for (let i = -4; i <= 4; i++) {
      const y = 15 * Math.sqrt(1 - (i / 5) ** 2);
      const x = 11.6 * Math.sqrt(1 - (i / 5) ** 2);
      k.box("cloth", "#f1efe6", i * 2.4 - 0.08, i * 2.4 + 0.08, -17 - y, -17 + y, 1.3, 1.46);
      k.box("cloth", "#f1efe6", -x, x, -17 + i * 3.1 - 0.08, -17 + i * 3.1 + 0.08, 1.3, 1.46);
    }
    for (const s of [-1, 1]) k.beam("leather", BLUE, [s * 5.4, -31.4, 1.4], [0, -43, 1.4], 1.3, 1.3);
    k.rod("cloth", DARK, [0, -42, 1.4], [0, -68, 1.4], 1.3, 1.7, 10);
  } },
  { w: 12, h: 86, d: 5, draw: (k) => {
    // a cricket bat
    k.rod("cloth", DARK, [0, 0, 2.4], [0, -29, 2.4], 1.6, 1.6, 12);
    k.pad("cloth", "#e2c596", -5.3, 5.3, -85, -28, 0.4, 4.4, 1.3);
    k.box("cloth", RED, -3.6, 3.6, -60, -42, 4.3, 4.5);
  } },
  { w: 23, h: 80, d: 11, draw: (k) => {
    // a skateboard, wheels out
    const pts: Array<[number, number]> = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return [Math.cos(a) * 10.4, -40 + Math.sign(Math.sin(a)) * 28 + Math.sin(a) * 11.6];
    });
    flat(k, "leather", "#d9574a", pts, 1.3, 1);
    for (const y of [-18, -62]) {
      k.box("shiny", STEEL, -5, 5, y - 1.4, y + 1.4, 2.2, 6);
      for (const s of [-1, 1]) k.rod("leather", "#f1efe6", [s * 6, y, 7], [s * 9.2, y, 7], 2.7, 2.7, 16);
    }
  } },
  { w: 24, h: 22, d: 17, draw: (k) => {
    // a bike helmet
    k.ball("leather", "#f1efea", [0, -12, 7], [10.6, 10, 9.4], 20);
    for (const x of [-5.4, 0, 5.4]) k.pad("cloth", DARK, x - 1.1, x + 1.1, -14, -5, 14 - Math.abs(x) * 0.3, 16.2 - Math.abs(x) * 0.3, 0.6);
    for (const s of [-1, 1]) k.beam("cloth", DARK, [s * 8.5, -16, 7], [s * 1, -21.6, 7], 1.2, 0.4);
  } },
  { w: 25, h: 30, d: 23, draw: (k) => {
    // a ball in a net
    k.ball("leather", "#d9742b", [0, -18, 11.4], 11, 22);
    for (const r of [0, Math.PI / 2]) k.ring("cloth", DARK, [0, -18, 11.4], 11.05, 0.25, { seg: 30, tubeSeg: 5, rot: [0, r, 0] });
    k.beam("cloth", DARK, [0, -7, 11], [0, -1, 1], 0.6, 0.6);
  } },
  { w: 20, h: 40, d: 4, draw: (k) => {
    tube(k, "leather", "#3f8f86", [[-6, -14, 1.6], [-7, -2, 1.6], [0, 0, 1.4], [7, -2, 1.6], [6, -14, 1.6], [3, -34, 1.8], [-3, -34, 1.8], [-6, -14, 1.6]], 0.45, { seg: 40 });
    for (const x of [-6, 6]) k.rod("leather", DARK, [x, -13, 1.8], [x, -27, 1.8], 1.4, 1.2, 10);
  } },
];

const SETS: Record<ToolSet, Tool[]> = { hand: HAND, power: POWER, garden: GARDEN, sports: SPORTS, mixed: [GARDEN[0], GARDEN[1], HAND[0], HAND[2], POWER[0], HAND[3], SPORTS[0], HAND[1], POWER[4], HAND[5], GARDEN[5], HAND[4], SPORTS[3]] };

/** Hang a set of tools on a board: rows from the top, as many as fit without crowding. */
export function hangTools(k: DressKit, a: ToolArea, set: ToolSet) {
  const width = a.x1 - a.x0 - 8;
  const fits = SETS[set].filter((t) => t.w <= width && t.h <= a.y1 - a.y0 - 8 && t.d <= Math.max(a.reach + 1, 4));
  if (!fits.length) return;
  let y = a.y1 - 6;
  let next = 0;
  let count = 0;
  while (count < 44) {
    const row: Tool[] = [];
    let used = 0;
    const room = y - a.y0 - 3;
    // the next tools in the set that fit beside each other and above the floor of the board
    for (let tries = 0; tries < fits.length * 2; tries++) {
      const t = fits[next % fits.length];
      if (t.h > room || used + t.w > width) {
        if (row.length && used + t.w > width) break;
        next++;
        continue;
      }
      row.push(t);
      used += t.w + 6;
      next++;
    }
    if (!row.length) break;
    const spare = (width - (used - 6)) / (row.length + 1);
    let x = a.x0 + 4 + spare;
    for (const t of row) {
      const one = dressKit(count + 1);
      t.draw(one);
      k.absorb(one, placeAt(x + t.w / 2, y, a.z + 0.4));
      k.rod("metal", "#ffffff", [x + t.w / 2, y + 0.6, a.z], [x + t.w / 2, y + 0.6, a.z + Math.min(3.4, t.d + 0.6)], 0.35, 0.35, 6);
      x += t.w + 6 + spare;
      count++;
    }
    y -= Math.max(...row.map((t) => t.h)) + 7;
    if (y - a.y0 < 14) break;
  }
}

/**
 * A bicycle along X, front wheel at +X, standing on y = 0: 170 long, 104 high.
 * `frame` and `trim` are the piece's own materials, so its colours can change.
 */
export function bicycle(k: DressKit, m: THREE.Matrix4, frame: "main" | "accent", trim: "main" | "accent" | "cloth") {
  const b = dressKit(5);
  const r = 34;
  const C = "#ffffff";
  const [bx, fx] = [-50, 50];
  for (const x of [bx, fx]) {
    b.ring("leather", "#232425", [x, r, 0], r - 1.9, 1.9, { seg: 40, tubeSeg: 8 });
    b.ring("shiny", STEEL, [x, r, 0], r - 4.2, 0.6, { seg: 36, tubeSeg: 6 });
    b.rod("shiny", STEEL, [x, r, -3.4], [x, r, 3.4], 1.6, 1.6, 12);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.rod("shiny", STEEL, [x, r, i % 2 ? 1.6 : -1.6], [x + Math.cos(a) * (r - 4), r + Math.sin(a) * (r - 4), 0], 0.13, 0.13, 4);
    }
  }
  const crank: V3 = [-8, 29, 0];
  const seat: V3 = [-21, 76, 0];
  const head: V3 = [33, 82, 0];
  const neck: V3 = [36.5, 70, 0];
  const bar = (a: V3, c: V3, t: number) => b.rod(frame, C, a, c, t, t, 12);
  bar(crank, seat, 1.7);
  bar(seat, head, 1.7);
  bar(crank, neck, 2);
  bar(head, neck, 2.1);
  for (const s of [-1, 1]) {
    bar([crank[0], crank[1], s * 2.4], [bx, r, s * 4], 0.9);
    bar([seat[0], seat[1] - 2, s * 1.8], [bx, r, s * 4], 0.8);
    bar([38, 65, s * 3.6], [fx, r, s * 4], 1.1);
  }
  b.box(frame, C, 35.4, 40, 64, 67, -4.4, 4.4);
  // saddle and handlebars
  const [grip, gripColor] = trim === "cloth" ? (["leather", DARK] as const) : ([trim, C] as const);
  b.rod("shiny", STEEL, seat, [-24.4, 89, 0], 1.2, 1.2, 10);
  const saddle = dressKit(6);
  loft(saddle, grip, gripColor, "z", [
    { t: -13, c: [0, 0], r: [7.4, 2.2] },
    { t: -7, c: [0, 0.4], r: [7, 2.6] },
    { t: 2, c: [0, 0], r: [3.6, 2.2] },
    { t: 13, c: [0, -0.4], r: [1.6, 1.5] },
  ], { seg: 14 });
  b.absorb(saddle, placeAt(-24, 90, 0, Math.PI / 2));
  b.rod("shiny", STEEL, head, [30.4, 93, 0], 1.4, 1.4, 10);
  b.rod("shiny", STEEL, [30.4, 93, 0], [38, 97, 0], 1.3, 1.3, 10);
  tube(b, "shiny", STEEL, [[33, 100, -27], [37, 99, -14], [38, 97, 0], [37, 99, 14], [33, 100, 27]], 1.1, { seg: 24 });
  for (const s of [-1, 1]) b.rod(grip, gripColor, [34.6, 99.7, s * 18], [32.6, 100.2, s * 28.4], 1.7, 1.7, 12);
  // chainring, chain and pedals
  b.rod("shiny", "#6f757a", [crank[0], crank[1], 4], [crank[0], crank[1], 4.5], 8.6, 8.6, 26);
  b.beam("leather", DARK, [crank[0], crank[1] + 8.4, 4.4], [bx, r + 3.6, 4.4], 0.7, 0.5);
  b.beam("leather", DARK, [crank[0], crank[1] - 8.4, 4.4], [bx, r - 3.6, 4.4], 0.7, 0.5);
  for (const s of [-1, 1]) {
    b.beam("shiny", STEEL, [crank[0], crank[1], s * 6], [crank[0] + s * 15, crank[1] - s * 7, s * 6], 1.8, 1.2);
    b.pad("leather", DARK, crank[0] + s * 15 - 4.6, crank[0] + s * 15 + 4.6, crank[1] - s * 7 - 1, crank[1] - s * 7 + 1, s * 7 + (s < 0 ? -8 : 0), s * 7 + (s < 0 ? 0 : 8), 0.6);
  }
  k.absorb(b, m);
}
