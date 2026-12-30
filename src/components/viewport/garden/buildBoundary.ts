"use client";

import * as THREE from "three";
import type { BoundaryFinish, BoundaryStyle } from "@/lib/types";
import { boundaryDef, heightSteps } from "@/lib/garden/boundaries";
import { hedgeCards } from "./foliage";
import type { MatName } from "./gardenMaterials";
import { Kit, type BuiltPart } from "./kit";

/**
 * Builds a length of fence, wall or hedge in centimetres: x from 0 to its
 * length, y up, its garden face at z = 0 and its thickness behind that. Used
 * for the sides of a garden and for pieces of wall and fence placed on their own.
 */

export interface BoundaryShape {
  style: BoundaryStyle;
  lengthCm: number;
  heightCm: number;
  color: string;
  thicknessCm?: number;
  finish?: BoundaryFinish;
  /** Height at the far end, reached in level steps. */
  endHeightCm?: number;
  /** Gaps left for gates and doors, [from, to] along the length. */
  gaps?: [number, number][];
  /** Extra length beyond the start, to fill the outside corner with the next side. */
  cornerCm?: number;
  seed?: number;
}

/** Lengths between the gaps. */
export function runsBetween(from: number, to: number, gaps: [number, number][] = []): [number, number][] {
  const out: [number, number][] = [];
  let x = from;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > x + 1) out.push([x, Math.min(a, to)]);
    x = Math.max(x, b);
  }
  if (to > x + 1) out.push([x, to]);
  return out;
}

const darker = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
const lighter = (hex: string, k: number) => "#" + new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), k).getHexString();
const CONCRETE = "#b4b0a7";

/** Posts about 183 cm apart (a standard UK panel), always one at each end. */
function bays(a: number, b: number, bay = 183): number[] {
  const n = Math.max(1, Math.round((b - a) / bay));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

export function buildBoundary(s: BoundaryShape): BuiltPart[] {
  if (s.style === "open" || s.style === "house" || s.lengthCm < 2 || s.heightCm < 5) return [];
  const T = s.thicknessCm ?? boundaryDef(s.style).thicknessCm;
  const seed = s.seed ?? 7;
  const runs = runsBetween(-(s.cornerCm ?? 0), s.lengthCm, s.gaps);
  // each step of height is a length of its own
  const steps = heightSteps(s.lengthCm, s.heightCm, s.endHeightCm);
  const parts = steps.flatMap(([from, to, h], i) =>
    runs
      .map(([a, b]): [number, number, number, number] => [Math.max(a, i ? from : -Infinity), Math.min(b, i < steps.length - 1 ? to : Infinity), h, i])
      .filter(([a, b]) => b > a + 1),
  );
  if (s.style === "hedge") return buildHedge(parts, T, s.color, seed);
  const k = new Kit(seed);
  const o: Look = { mat: MADE_OF[s.finish ?? "timber"] ?? "wood", top: s.finish };
  for (const [a, b, h, i] of parts) {
    if (steps.length === 1) BUILD[s.style](k, a, b, h, T, s.color, o);
    else {
      // posts and walls that meet at a step share a place: one of the two is a hair smaller, so their faces don't flicker
      const one = new Kit(seed + i * 31);
      BUILD[s.style](one, a, b, h, T, s.color, o);
      const q = i % 2 ? 0.985 : 1;
      k.absorb(one, new THREE.Matrix4().makeTranslation((i % 2) * 0.12, 0, (-T / 2) * (1 - q)).multiply(new THREE.Matrix4().makeScale(1, 1, q)));
    }
  }
  return k.build();
}

interface Look {
  /** What its boards and posts are made of. */
  mat: MatName;
  /** How a wall is finished along the top. */
  top?: BoundaryFinish;
}
const MADE_OF: Partial<Record<BoundaryFinish, MatName>> = { timber: "wood", painted: "paint", composite: "plastic", metal: "metal" };

type Builder = (k: Kit, a: number, b: number, h: number, t: number, c: string, o: Look) => void;

const BUILD: Record<Exclude<BoundaryStyle, "open" | "house" | "hedge">, Builder> = {
  // upright feathered boards overlapping, on rails, with a gravel board and capping
  closeboard(k, a, b, h, t, c, o) {
    for (const x of bays(a, b, 240)) k.box(o.mat, darker(c, 0.9), x - 4.5, x + 4.5, 0, h - 2, -t, -t + 7.5);
    for (const y of [0.18, 0.52, 0.86]) k.box(o.mat, darker(c, 0.9), a, b, h * y - 4, h * y + 4, -t + 3, -t + 7.5);
    k.box(o.mat, darker(c, 0.86), a, b, 0, 15, -2.4, -0.2);
    const n = Math.max(1, Math.round((b - a) / 10.4));
    const w = (b - a) / n;
    for (let i = 0; i < n; i++) k.box(o.mat, c, a + i * w - 0.6, a + (i + 1) * w + 0.6, 15, h - 4, -2.6, -0.6 - (i % 2) * 0.9);
    k.box(o.mat, darker(c, 0.95), a - 0.5, b + 0.5, h - 4, h, -4.6, 0.4);
  },
  // framed panels of overlapping boards lying flat, between posts
  lapPanel(k, a, b, h, t, c, o) {
    const xs = bays(a, b);
    for (const x of xs) {
      k.box(o.mat, darker(c, 0.85), x - 4.5, x + 4.5, 0, h + 3, -t + 0.5, -0.5);
      k.box(o.mat, darker(c, 0.8), x - 5.6, x + 5.6, h + 3, h + 5, -t - 0.6, 0.6);
    }
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i] + 4.5;
      const x1 = xs[i + 1] - 4.5;
      k.box("render", CONCRETE, x0, x1, 0, 15, -t / 2 - 2.5, -t / 2 + 2.5);
      for (const x of [x0, x1 - 4, (x0 + x1) / 2 - 2]) k.box(o.mat, darker(c, 0.92), x, x + 4, 15, h, -t / 2 + 0.6, -t / 2 + 2.8);
      for (const y of [15, h - 4]) k.box(o.mat, darker(c, 0.92), x0, x1, y, y + 4, -t / 2 + 0.6, -t / 2 + 2.8);
      const n = Math.max(1, Math.round((h - 15) / 9));
      const bh = (h - 15) / n;
      for (let j = 0; j < n; j++) k.box(o.mat, c, x0, x1, 15 + j * bh, 15 + (j + 1) * bh + 1, -t / 2 - 1.2, -t / 2 + 0.4 - (j % 2) * 0.5);
      k.box(o.mat, darker(c, 0.95), x0, x1, h, h + 2.2, -t / 2 - 3, -t / 2 + 3.4);
    }
  },
  // level slats with gaps between them
  slatted(k, a, b, h, t, c, o) {
    for (const x of bays(a, b, 180)) k.box(o.mat, darker(c, 0.82), x - 3.8, x + 3.8, 0, h, -t, -2.2);
    const n = Math.max(1, Math.round((h - 6) / 5.8));
    const step = (h - 6) / n;
    for (let j = 0; j < n; j++) k.box(o.mat, c, a, b, 6 + j * step, 6 + j * step + step - 1.2, -2.2, -0.2);
  },
  // slim uprights with gaps between them, on rails
  slattedUp(k, a, b, h, t, c, o) {
    for (const x of bays(a, b, 180)) k.box(o.mat, darker(c, 0.82), x - 3.8, x + 3.8, 0, h - 1, -t, -4.4);
    for (const y of [0.12, 0.5, 0.88]) k.box(o.mat, darker(c, 0.82), a, b, h * y - 2.4, h * y + 2.4, -4.4, -2.2);
    const n = Math.max(1, Math.round((b - a) / 5.8));
    const step = (b - a) / n;
    for (let i = 0; i < n; i++) k.box(o.mat, c, a + i * step + 0.6, a + (i + 1) * step - 0.6, 5, h, -2.2, -0.2);
  },
  trellis(k, a, b, h, t, c, o) {
    const xs = bays(a, b);
    for (const x of xs) {
      k.box(o.mat, darker(c, 0.85), x - 3.6, x + 3.6, 0, h + 2, -t, -0.2);
      k.ball(o.mat, darker(c, 0.85), [x, h + 5, -t / 2], 4, 12);
    }
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i] + 3.6;
      const x1 = xs[i + 1] - 3.6;
      const nx = Math.max(1, Math.round((x1 - x0) / 15));
      const ny = Math.max(1, Math.round((h - 10) / 15));
      for (let j = 0; j <= nx; j++) k.box(o.mat, c, x0 + ((x1 - x0) * j) / nx - 1, x0 + ((x1 - x0) * j) / nx + 1, 8, h - 2, -t / 2 - 1.2, -t / 2);
      for (let j = 0; j <= ny; j++) k.box(o.mat, c, x0, x1, 8 + ((h - 12) * j) / ny, 10 + ((h - 12) * j) / ny, -t / 2, -t / 2 + 1.2);
    }
  },
  picket(k, a, b, h, t, c, o) {
    for (const x of bays(a, b)) {
      k.box(o.mat, c, x - 4, x + 4, 0, h + 4, -t, -t + 7, { vary: 0.04 });
      k.box(o.mat, c, x - 5, x + 5, h + 4, h + 5.6, -t - 1, -t + 8, { vary: 0.04 });
    }
    for (const y of [h * 0.25, h * 0.72]) k.box(o.mat, c, a, b, y - 3.5, y + 3.5, -5, -2.2, { vary: 0.04 });
    const n = Math.max(1, Math.round((b - a) / 12));
    const s = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const x = a + (i + 0.5) * s;
      k.box(o.mat, c, x - 3.6, x + 3.6, 5, h - 5, -2.2, -0.2, { vary: 0.05 });
      // pointed top
      const g = new THREE.CylinderGeometry(0.01, 5.1, 5, 4, 1);
      g.rotateY(Math.PI / 4);
      g.scale(1, 1, 0.28);
      g.translate(x, h - 2.5, -1.2);
      k.add(o.mat, c, g, 0.05);
    }
  },
  postRail(k, a, b, h, t, c, o) {
    for (const x of bays(a, b, 180)) k.box(o.mat, darker(c, 0.9), x - 6, x + 6, 0, h, -t, -t + 9);
    for (const y of [h * 0.3, h * 0.6, h * 0.9]) k.box(o.mat, c, a, b, y - 5, y + 5, -t + 9 - 0.01, -0.2);
  },
  railings(k, a, b, h, t, c) {
    const z = -t / 2;
    for (const x of bays(a, b, 200)) {
      k.box("metal", c, x - 2.5, x + 2.5, 0, h + 3, z - 2.5, z + 2.5);
      k.ball("metal", c, [x, h + 6, z], 3.6, 14);
    }
    for (const y of [10, h - 14]) k.box("metal", c, a, b, y, y + 1.2, z - 2, z + 2);
    const n = Math.max(1, Math.round((b - a) / 11));
    for (let i = 0; i < n; i++) {
      const x = a + ((i + 0.5) * (b - a)) / n;
      k.rod("metal", c, [x, 4, z], [x, h - 5, z], 0.8, 0.8, 8);
      k.rod("metal", c, [x, h - 5, z], [x, h + 1, z], 1.6, 0.05, 8);
    }
  },
  brick(k, a, b, h, t, c, o) {
    const body = h - topOf(o.top, 7);
    k.box("brick", c, a, b, 0, body, -t, 0);
    // a pier every few metres on a tall wall, and a coping along the top
    if (h > 120) for (const x of bays(a, b, 300)) k.box("brick", c, Math.max(a, x - 22), Math.min(b, x + 22), 0, body, -t - 11, -t + 0.1);
    coping(k, a, b, body, h, t, o.top, c);
  },
  rendered(k, a, b, h, t, c, o) {
    k.box("render", darker(c, 0.75), a, b, 0, 15, -t - 0.4, 0.4);
    k.box("render", c, a, b, 15, h - topOf(o.top, 5), -t, 0);
    coping(k, a, b, h - topOf(o.top, 5), h, t, o.top);
  },
  stone(k, a, b, h, t, c) {
    k.box("stone", c, a, b, 0, h - 12, -t, 0);
    // rough cap stones on edge
    let x = a;
    while (x < b - 1) {
      const w = Math.min(b - x, k.between(16, 34));
      k.pad("stone", lighter(c, 0.06), x + 0.4, x + w - 0.4, h - 13, h - k.between(0, 3.5), -t - 2, 2, 4);
      x += w;
    }
  },
};

/** How much of a wall's height its top takes. */
const topOf = (top: BoundaryFinish | undefined, coping: number) => (top === "flatTop" ? 0 : top === "brickTop" ? 11 : coping);

function coping(k: Kit, a: number, b: number, y0: number, y1: number, t: number, top?: BoundaryFinish, brick = "#a4553c") {
  if (top === "flatTop") return;
  if (top === "brickTop") {
    // bricks standing on edge, with mortar between
    const n = Math.max(1, Math.round((b - a) / 7.5));
    const s = (b - a) / n;
    k.box("render", "#b9b0a2", a, b, y0, y1 - 0.6, -t + 0.6, -0.6);
    for (let i = 0; i < n; i++) k.box("render", brick, a + i * s + 0.5, a + (i + 1) * s - 0.5, y0, y1, -t - 0.4, 0.4, { vary: 0.14 });
    return;
  }
  const n = Math.max(1, Math.round((b - a) / 60));
  const s = (b - a) / n;
  for (let i = 0; i < n; i++) k.box("render", "#c9c4b8", a + i * s + 0.2, a + (i + 1) * s - 0.2, y0, y1, -t - 4, 4, { vary: 0.05 });
}

function buildHedge(runs: [number, number, number, number][], t: number, color: string, seed: number): BuiltPart[] {
  const cards = runs.flatMap(([a, b, h], i) => hedgeCards(a, b, h, -t, 0, 20, seed + i * 13));
  const k = new Kit(seed);
  // the dark inside, so no light shows through
  for (const [a, b, h] of runs) k.box("rubber", darker(color, 0.28), a + 6, b - 6, 0, h - 7, -t + 7, -7);
  return k.leaves("small", color, cards).build();
}
