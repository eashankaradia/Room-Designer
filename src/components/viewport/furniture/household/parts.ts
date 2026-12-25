"use client";

import * as THREE from "three";
import type { Cut } from "@/lib/furniture/kitchenware";
import type { DressKit, DressMat, V3 } from "../dressing/shapes";

/** Parts that several household pieces share. Same materials and units as the dressing room pieces (see dressing/shapes.ts). */

export interface Size {
  w: number;
  d: number;
  h: number;
  /** False when the piece is shown without the things on or in it. */
  full: boolean;
  /** Holes in the worktop for sinks set into it. */
  cuts: Cut[];
}
export type Recipe = (k: DressKit, s: Size) => void;

/** The colour given to parts in the piece's own materials, which bring their own. */
export const C = "#ffffff";
export const BLACK = "#26241f";
export const STEEL = "#c3c6c8";
export const TOYS = ["#d9694f", "#e0b45c", "#5d8aa8", "#7fa37a", "#b98ab0", "#efe6d6"];

export const pick = (list: readonly string[], i: number) => list[((i % list.length) + list.length) % list.length];

/** Four upright legs at (±x, ±z), from the floor up to y. Round, or square when `square`. */
export function posts(k: DressKit, mat: DressMat, x: number, z: number, y: number, r: number, o: { splay?: number; square?: boolean; color?: string; from?: number } = {}) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const a: V3 = [sx * (x + (o.splay ?? 0)), o.from ?? 0, sz * (z + (o.splay ?? 0))];
      const b: V3 = [sx * x, y, sz * z];
      if (o.square) k.beam(mat, o.color ?? C, a, b, r * 2, r * 2);
      else k.rod(mat, o.color ?? C, a, b, o.splay ? r * 0.7 : r, r, 12);
    }
}

/** A bar, hose or handle bent smoothly through points. */
export function tube(k: DressKit, mat: DressMat, color: string, pts: V3[], r: number, o: { closed?: boolean; seg?: number } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed);
  k.add(mat, color, new THREE.TubeGeometry(curve, o.seg ?? pts.length * 6, r, 8, !!o.closed));
}

/** A box with no lid: four sides and a base, `t` thick. */
export function openBox(k: DressKit, mat: DressMat, color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t = 1) {
  k.box(mat, color, x0, x1, y0, y0 + t, z0, z1);
  k.box(mat, color, x0, x0 + t, y0, y1, z0, z1);
  k.box(mat, color, x1 - t, x1, y0, y1, z0, z1);
  k.box(mat, color, x0 + t, x1 - t, y0, y1, z0, z0 + t);
  k.box(mat, color, x0 + t, x1 - t, y0, y1, z1 - t, z1);
}

/** A wheel standing on the floor with its axle along X, centred on (x, z). */
export function wheel(k: DressKit, x: number, z: number, r: number, t: number, hub: DressMat = "metal", spokes = 0) {
  const turn: V3 = [0, Math.PI / 2, 0];
  if (!spokes) {
    k.rod("cloth", BLACK, [x - t / 2, r, z], [x + t / 2, r, z], r, r, 20);
    k.rod(hub, C, [x - t / 2 - 0.1, r, z], [x + t / 2 + 0.1, r, z], r * 0.45, r * 0.45, 14);
    return;
  }
  k.ring("cloth", BLACK, [x, r, z], r - t / 2, t / 2, { rot: turn, seg: 32 });
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    k.rod(hub, C, [x, r, z], [x, r + Math.sin(a) * (r - t), z + Math.cos(a) * (r - t)], 0.35, 0.35, 6);
  }
  k.rod(hub, C, [x - t * 0.6, r, z], [x + t * 0.6, r, z], r * 0.14, r * 0.14, 12);
}

/** A wine bottle standing on (x, y, z). */
export function bottle(k: DressKit, at: V3, h: number, color: string, label = "#efe6d6", cap = "#7d2f35") {
  const r = h * 0.125;
  k.turned("shiny", color, at, [[0, 0], [r, 0], [r, h * 0.58], [r * 0.85, h * 0.66], [r * 0.38, h * 0.76], [r * 0.36, h * 0.97], [0, h * 0.97]], 18);
  k.drum("cloth", label, [at[0], at[1] + h * 0.18, at[2]], r + 0.08, h * 0.26, 18);
  k.drum("cloth", cap, [at[0], at[1] + h * 0.84, at[2]], r * 0.42, h * 0.16, 12);
}

/** A stemmed glass standing on (x, y, z), with some wine in it when `wine` is a colour. */
export function wineGlass(k: DressKit, at: V3, h: number, wine?: string) {
  const r = h * 0.19;
  k.turned("glass", "#e6eef0", at, [[0, 0], [r * 0.9, 0], [r * 0.9, 0.3], [0.35, 0.7], [0.35, h * 0.45], [r * 0.7, h * 0.52], [r, h * 0.7], [r * 0.8, h]], 20);
  if (wine) k.turned("shiny", wine, at, [[0, h * 0.47], [r * 0.62, h * 0.53], [r * 0.88, h * 0.66], [0, h * 0.66]], 18);
}

/** A front with a slim bar handle, its face towards +Z at z. */
export function front(k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number, handle: "bar" | "knob" | "none" = "bar") {
  k.box("main", C, x0 + 0.3, x1 - 0.3, y0 + 0.3, y1 - 0.3, z, z + 1.6);
  const x = (x0 + x1) / 2;
  const y = y1 - Math.min(6, (y1 - y0) * 0.35);
  if (handle === "knob") k.ball("accent", C, [x, y, z + 2.4], 1.4, 12);
  if (handle === "bar") {
    const half = Math.min(8, (x1 - x0) * 0.2);
    k.box("metal", C, x - half, x + half, y - 0.5, y + 0.5, z + 2.4, z + 3.2);
    for (const s of [-1, 1]) k.box("metal", C, x + s * (half - 1) - 0.4, x + s * (half - 1) + 0.4, y - 0.4, y + 0.4, z + 1.6, z + 2.5);
  }
}

/** A soft toy bear sitting on (x, y, z), h tall. */
export function bear(k: DressKit, x: number, y: number, z: number, h: number, color = "#b0855a") {
  const r = h * 0.27;
  k.ball("cloth", color, [x, y + r, z], [r, r * 1.05, r * 0.9], 14);
  k.ball("cloth", color, [x, y + h * 0.7, z + r * 0.1], [r * 0.82, r * 0.78, r * 0.76], 14);
  k.ball("cloth", "#e6d3b1", [x, y + h * 0.64, z + r * 0.72], [r * 0.36, r * 0.28, r * 0.3], 10);
  k.ball("cloth", BLACK, [x, y + h * 0.67, z + r * 1.02], r * 0.1, 8);
  for (const s of [-1, 1]) {
    k.ball("cloth", color, [x + s * r * 0.62, y + h * 0.93, z], [r * 0.28, r * 0.28, r * 0.16], 10);
    k.ball("cloth", BLACK, [x + s * r * 0.3, y + h * 0.75, z + r * 0.76], r * 0.09, 8);
    k.ball("cloth", color, [x + s * r * 0.98, y + h * 0.4, z + r * 0.3], [r * 0.28, r * 0.52, r * 0.3], 10);
    k.ball("cloth", color, [x + s * r * 0.66, y + r * 0.34, z + r * 0.95], [r * 0.34, r * 0.34, r * 0.55], 10);
  }
}
