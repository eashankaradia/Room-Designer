"use client";

import * as THREE from "three";
import type { FurniturePlacement, GardenKind } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { blobCards, type Blob, type Card } from "./foliage";
import { Kit, type BuiltPart, type V3 } from "./kit";

/**
 * The 3D models of garden items. Each is a short recipe that builds the thing
 * out of simple parts in its own frame (cm, standing on y = 0, front towards
 * +z) to fill exactly w x d x h, so every size stays editable. `c` is the main
 * colour and `a` the second one. To add an item, add a recipe here for its id.
 */

export interface Dim {
  w: number;
  d: number;
  h: number;
  c: string;
  a: string;
  seed: number;
}

type Recipe = (k: Kit, s: Dim) => void;

const STEEL = "#c3c7c9";
const BLACK = "#1d1e20";
const SOIL = "#4a3627";
const BARK = "#6b5442";

export const tint = (hex: string, amount: number) => "#" + new THREE.Color(hex).lerp(new THREE.Color(amount >= 0 ? "#ffffff" : "#000000"), Math.abs(amount)).getHexString();

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---------------------------------- plants ---------------------------------- */

/** Rounded masses spread through an egg-shaped space. */
function crown(rand: () => number, n: number, y0: number, y1: number, rx: number, rz: number, size: number): Blob[] {
  const cy = (y0 + y1) / 2;
  const ry = (y1 - y0) / 2;
  const out: Blob[] = [{ at: [0, cy, 0], r: [rx * 0.62, ry * 0.7, rz * 0.62] }];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const a = i * 2.4 + rand() * 0.6;
    const u = 1 - 2 * t; // from the top down
    const ring = Math.sqrt(1 - u * u);
    const s = size * (0.8 + rand() * 0.4);
    out.push({ at: [Math.cos(a) * ring * rx * (1 - s), cy + u * ry * (1 - s), Math.sin(a) * ring * rz * (1 - s)], r: [rx * s, ry * s, rz * s] });
  }
  return out;
}

function trunk(k: Kit, color: string, r: number, top: number, blobs: Blob[], bend = 4) {
  const mid: V3 = [k.between(-bend, bend), top * 0.5, k.between(-bend, bend)];
  const end: V3 = [k.between(-bend, bend), top, k.between(-bend, bend)];
  k.rod("wood", color, [0, 0, 0], [0, r * 0.9, 0], r * 1.5, r * 1.05, 12);
  k.rod("wood", color, [0, 0, 0], mid, r, r * 0.82, 12);
  k.rod("wood", color, mid, end, r * 0.82, r * 0.6, 12);
  for (const b of blobs.slice(1)) {
    const from: V3 = [mid[0] + (end[0] - mid[0]) * 0.7, top * k.between(0.72, 1), mid[2] + (end[2] - mid[2]) * 0.7];
    k.rod("wood", color, from, b.at, r * 0.36, r * 0.1, 7);
  }
}

function leafyTree(k: Kit, s: Dim, o: { clear: number; blobs: number; size: number; leaf: number; perBlob: number; look?: "leaf" | "small" | "maple"; r: number; hue?: number }) {
  const rand = mulberry32(s.seed);
  const y0 = s.h * o.clear;
  const edge = 1 - (o.leaf * 0.45) / Math.min(s.w, s.d);
  const blobs = crown(rand, o.blobs, y0, s.h - o.leaf * 0.3, (s.w / 2) * edge, (s.d / 2) * edge, o.size);
  trunk(k, s.a, o.r, y0 + (s.h - y0) * 0.45, blobs);
  k.leaves(o.look ?? "leaf", s.c, blobCards(blobs, o.perBlob, o.leaf, s.seed + 1), { hueVary: o.hue ?? 0.035 });
  return blobs;
}

/** A mound of leaves on the ground. */
function bush(k: Kit, s: Dim, leaf: number, per: number, look: "leaf" | "small" = "small") {
  const rand = mulberry32(s.seed);
  const blobs = crown(rand, 8, -s.h * 0.12, s.h - leaf * 0.25, s.w / 2 - leaf * 0.3, s.d / 2 - leaf * 0.3, 0.5);
  for (const b of blobs.slice(1, 6)) k.rod("wood", BARK, [0, 0, 0], b.at, 1.4, 0.5, 6);
  const cards = blobCards(blobs, per, leaf, s.seed + 1).filter((c) => c.at.y > leaf * 0.25);
  k.leaves(look, s.c, cards);
  return blobs;
}

/** Flower heads over the outside of some masses, facing out. */
function blooms(k: Kit, blobs: Blob[], n: number, size: number, color: string, seed: number, from = 0.2) {
  const cards = blobCards(blobs, Math.ceil((n * 3) / blobs.length), size, seed)
    .filter((c) => c.light > 0.55 && c.out.y > from - 0.4)
    .slice(0, n)
    .map((c) => ({ ...c, at: c.at.clone().addScaledVector(c.out, size * 0.25), light: 0.9 }));
  k.leaves("bloom", color, cards, { hueVary: 0.03 });
}

const upright = (x: number, z: number, y: number, size: number, light = 0.9, lean = 0): Card => ({ at: v(x, y, z), out: v(lean, 1, lean * 0.5).normalize(), size, light });

/** Scatter points over an oval or rectangle. */
function scatter(rand: () => number, n: number, w: number, d: number, round: boolean): [number, number][] {
  const out: [number, number][] = [];
  while (out.length < n) {
    const x = rand() * 2 - 1;
    const z = rand() * 2 - 1;
    if (round && x * x + z * z > 1) continue;
    out.push([(x * w) / 2, (z * d) / 2]);
  }
  return out;
}

/** Rows or drifts of mixed flowers and greenery, from height y. */
export function planting(k: Kit, w: number, d: number, y: number, h: number, green: string, bloom: string, seed: number, density = 1, round = false) {
  const rand = mulberry32(seed);
  const n = Math.max(6, Math.round(((w * d) / 220) * density));
  const size = Math.min(h, 34);
  k.leaves("blade", green, scatter(rand, n, w - size * 0.6, d - size * 0.6, round).map(([x, z]) => upright(x, z, y - 1, size * (0.7 + rand() * 0.4), 0.55 + rand() * 0.4)), { upright: true, hueVary: 0.05 });
  const mounds: Blob[] = scatter(rand, Math.max(2, Math.round((w * d) / 1600)), w - h * 0.5, d - h * 0.5, round).map(([x, z]) => {
    const r = h * (0.24 + rand() * 0.16);
    return { at: [x, y + r * 0.7, z], r: [r, r, r] };
  });
  k.leaves("small", tint(green, 0.05), blobCards(mounds, 26, h * 0.24, seed + 3));
  const hues = [bloom, tint(bloom, 0.45), "#f3efe4", "#8f76c4", "#f0c04a"];
  const heads = scatter(rand, Math.round(n * 0.9), w - 10, d - 10, round);
  hues.forEach((hue, i) => {
    const mine = heads.filter((_, j) => (i < 2 ? j % 5 < 3 && j % 2 === i : j % 5 === (i < 4 ? 3 : 4) && Math.floor(j / 5) % 2 === i % 2));
    k.leaves("bloom", hue, mine.map(([x, z]) => ({ at: v(x, y + h * (0.55 + rand() * 0.42), z), out: v((rand() - 0.5) * 0.7, 1, (rand() - 0.5) * 0.7).normalize(), size: 5 + rand() * 4, light: 0.95 })));
  });
  void mounds;
}

/* --------------------------------- furniture -------------------------------- */

/** A slatted timber top or seat from x0..x1, z0..z1 with its surface at y. */
function slats(k: Kit, c: string, x0: number, x1: number, z0: number, z1: number, y: number, t: number, slat: number, across = false) {
  const [a, b] = across ? [z0, z1] : [x0, x1];
  const n = Math.max(1, Math.round((b - a) / (slat + 0.8)));
  const s = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const p = a + i * s;
    if (across) k.box("wood", c, x0, x1, y - t, y, p + 0.4, p + s - 0.4, { vary: 0.08 });
    else k.box("wood", c, p + 0.4, p + s - 0.4, y - t, y, z0, z1, { vary: 0.08 });
  }
}

function gardenChair(k: Kit, x: number, z: number, turn: number, w: number, d: number, h: number, frame: string, seat: string) {
  // built round the origin facing +z, then turned into place
  const sub = new Kit(Math.round(x * 7 + z * 13 + 99));
  const sh = h * 0.52;
  for (const sx of [-1, 1]) {
    sub.beam("metal", frame, [sx * (w / 2 - 1.5), 0, d / 2 - 3], [sx * (w / 2 - 1.5), sh + 19, d / 2 - 5], 2.4, 2.4);
    sub.beam("metal", frame, [sx * (w / 2 - 1.5), 0, -d / 2 + 2], [sx * (w / 2 - 1.5), h, -d / 2 + 1.4], 2.4, 2.4);
    sub.box("wood", seat, sx * (w / 2 - 1.5) - 2.6, sx * (w / 2 - 1.5) + 2.6, sh + 18, sh + 20, -d / 2 + 2, d / 2 - 2);
  }
  slats(sub, seat, -w / 2 + 3, w / 2 - 3, -d / 2 + 4, d / 2 - 4, sh, 1.8, 6, true);
  for (let i = 0; i < 5; i++) sub.box("wood", seat, -w / 2 + 3, w / 2 - 3, sh + 10 + i * ((h - sh - 12) / 5), sh + 10 + (i + 0.8) * ((h - sh - 12) / 5), -d / 2 + 2, -d / 2 + 3.6, { vary: 0.08 });
  k.absorb(sub, new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
}

const legsAt = (k: Kit, mat: "wood" | "metal", c: string, w: number, d: number, h: number, t: number, inset = 0) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(mat, c, x * (w / 2 - inset) - (x > 0 ? t : 0), x * (w / 2 - inset) + (x > 0 ? 0 : t), 0, h, z * (d / 2 - inset) - (z > 0 ? t : 0), z * (d / 2 - inset) + (z > 0 ? 0 : t));
};

/** Overlapping boards on a building's sides. */
function clad(k: Kit, c: string, w: number, d: number, y0: number, y1: number, board = 12, skip?: { x0: number; x1: number; y1: number }) {
  const n = Math.max(1, Math.round((y1 - y0) / board));
  const s = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const a = y0 + i * s;
    const b = a + s + 0.8;
    k.box("wood", c, -w / 2, w / 2, a, b, -d / 2, -d / 2 + 1.8, { rot: [0.045, 0, 0] });
    for (const x of [-1, 1]) k.box("wood", c, x * (w / 2) - (x > 0 ? 1.8 : 0), x * (w / 2) + (x > 0 ? 0 : 1.8), a, b, -d / 2, d / 2, { rot: [0, 0, x * 0.045] });
    if (skip && a < skip.y1) {
      k.box("wood", c, -w / 2, skip.x0, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
      k.box("wood", c, skip.x1, w / 2, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
    } else k.box("wood", c, -w / 2, w / 2, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
  }
}

/** A gate or shed door: upright boards on ledges. Hinge at x0, closed in the z = 0 plane. */
export function boardDoor(k: Kit, c: string, x0: number, x1: number, y0: number, y1: number, z: number) {
  const n = Math.max(1, Math.round((x1 - x0) / 11));
  const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) k.box("wood", c, x0 + i * s + 0.15, x0 + (i + 1) * s - 0.15, y0, y1, z, z + 2);
  for (const f of [0.14, 0.82]) k.box("wood", tint(c, -0.12), x0 + 2, x1 - 2, y0 + (y1 - y0) * f - 5, y0 + (y1 - y0) * f + 5, z - 2.2, z);
  k.beam("wood", tint(c, -0.12), [x0 + 5, y0 + (y1 - y0) * 0.17, z - 1.1], [x1 - 5, y0 + (y1 - y0) * 0.79, z - 1.1], 9, 2.1);
  for (const f of [0.14, 0.82]) k.box("metal", BLACK, x0, x0 + (x1 - x0) * 0.5, y0 + (y1 - y0) * f - 2, y0 + (y1 - y0) * f + 2, z + 2, z + 2.5);
  for (const side of [-3.6, 3]) k.box("metal", BLACK, x1 - 9, x1 - 6, y0 + (y1 - y0) * 0.5, y0 + (y1 - y0) * 0.5 + 12, z + side, z + side + 1.6);
}

export const RECIPES: Record<GardenKind, Recipe> = {
  tree: (k, s) => void leafyTree(k, s, { clear: 0.34, blobs: 13, size: 0.4, leaf: Math.min(46, s.w * 0.14), perBlob: 95, r: Math.max(5, s.h * 0.026) }),
  birch: (k, s) => {
    leafyTree(k, s, { clear: 0.3, blobs: 14, size: 0.36, leaf: Math.min(34, s.w * 0.13), perBlob: 70, look: "small", r: Math.max(4, s.h * 0.016) });
    for (let i = 0; i < 12; i++) k.box("rubber", "#3a3633", -4 + k.between(-3, 3), 4 + k.between(-3, 3), s.h * 0.02 * i + 12, s.h * 0.02 * i + 13.4, s.h * 0.0145, s.h * 0.0165);
  },
  appleTree: (k, s) => {
    const blobs = leafyTree(k, s, { clear: 0.36, blobs: 11, size: 0.44, leaf: Math.min(34, s.w * 0.13), perBlob: 95, r: Math.max(5, s.h * 0.028) });
    // the second colour is the bark on trees, so apples are always red
    for (const c of blobCards(blobs.slice(1), 6, 8, s.seed + 9)) if (c.light > 0.5) k.ball("plastic", "#b8372c", [c.at.x, c.at.y, c.at.z], 3.6, 10, { vary: 0.2 });
  },
  acer: (k, s) => void leafyTree(k, s, { clear: 0.22, blobs: 12, size: 0.42, leaf: Math.min(28, s.w * 0.16), perBlob: 75, look: "maple", r: Math.max(2.4, s.h * 0.018), hue: 0.05 }),
  conifer(k, s) {
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.9, 0], s.w * 0.05, 1, 10);
    const rand = mulberry32(s.seed);
    const cards: Card[] = [];
    const leaf = s.w * 0.24;
    const n = 1100;
    for (let i = 0; i < n; i++) {
      const t = 1 - Math.sqrt(rand()); // more leaves low down, where it's wide
      const y = s.h * 0.03 + t * (s.h * 0.95 - leaf * 0.4);
      const R = Math.pow(1 - t, 0.75) * (1 - Math.max(0, 0.06 - t) * 4);
      const a = rand() * Math.PI * 2;
      const depth = 0.72 + 0.28 * rand();
      cards.push({ at: v(Math.cos(a) * R * (s.w / 2 - leaf * 0.35) * depth, y + leaf * 0.2, Math.sin(a) * R * (s.d / 2 - leaf * 0.35) * depth), out: v(Math.cos(a), 0.45, Math.sin(a)).normalize(), size: leaf, light: ((depth - 0.72) / 0.28) * (0.65 + 0.35 * t) });
    }
    k.leaves("needle", s.c, cards);
  },
  shrub: (k, s) => void bush(k, s, Math.min(20, s.w * 0.2), 75, "leaf"),
  hydrangea(k, s) {
    const blobs = bush(k, { ...s, h: s.h * 0.92 }, Math.min(20, s.w * 0.2), 60, "leaf");
    // round heads made of many small flowers
    const rand = mulberry32(s.seed + 4);
    const heads: Blob[] = blobCards(blobs, 14, 10, s.seed + 2)
      .filter((c) => c.light > 0.6 && c.out.y > 0.05)
      .slice(0, 26)
      .map((c) => {
        const r = s.w * (0.06 + rand() * 0.03);
        return { at: [c.at.x * 1.02, Math.min(s.h - r, c.at.y + 3), c.at.z * 1.02], r: [r, r * 0.85, r] };
      });
    k.leaves("bloom", s.a, blobCards(heads, 16, 6, s.seed + 5).map((c) => ({ ...c, light: Math.max(0.75, c.light) })), { hueVary: 0.05 });
  },
  lavender(k, s) {
    bush(k, { ...s, h: s.h * 0.62 }, 10, 60);
    const rand = mulberry32(s.seed + 2);
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const top = s.h * (1 - 0.3 * r * r - rand() * 0.12);
      const tip: V3 = [(x * s.w) / 2.15, top, (z * s.d) / 2.15];
      k.rod("felt", s.c, [x * s.w * 0.3, s.h * 0.4, z * s.d * 0.3], tip, 0.25, 0.2, 4);
      k.rod("felt", s.a, [tip[0] * 0.95, top - s.h * 0.15, tip[2] * 0.95], tip, 1, 0.6, 6, { vary: 0.2 });
    }
  },
  topiaryBall(k, s) {
    k.ball("rubber", tint(s.c, -0.7), [0, s.h / 2, 0], [s.w * 0.42, s.h * 0.42, s.d * 0.42], 18);
    const leaf = s.w * 0.15;
    k.leaves("small", s.c, blobCards([{ at: [0, s.h / 2, 0], r: [s.w / 2 - leaf * 0.35, s.h / 2 - leaf * 0.35, s.d / 2 - leaf * 0.35] }], 900, leaf, s.seed).filter((c) => c.light > 0.3));
  },
  tallGrass(k, s) {
    const rand = mulberry32(s.seed);
    k.leaves("blade", s.c, scatter(rand, 60, s.w * 0.42, s.d * 0.42, true).map(([x, z]) => upright(x, z, 0, Math.min(s.w * 0.72, s.h * 0.8) * (0.75 + rand() * 0.3), 0.7 + rand() * 0.3, x / s.w)), { upright: true });
    for (let i = 0; i < 34; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.4 + rand() * 0.55;
      const tip: V3 = [Math.cos(a) * r * s.w * 0.44, s.h * (0.82 + rand() * 0.18), Math.sin(a) * r * s.d * 0.44];
      const mid: V3 = [tip[0] * 0.55, tip[1] * 0.66, tip[2] * 0.55];
      k.rod("felt", tint(s.a, -0.2), [tip[0] * 0.1, 0, tip[2] * 0.1], mid, 0.35, 0.3, 4);
      k.rod("felt", s.a, mid, tip, 0.5, 1, 6);
      k.rod("felt", s.a, [mid[0] + (tip[0] - mid[0]) * 0.45, mid[1] + (tip[1] - mid[1]) * 0.45, mid[2] + (tip[2] - mid[2]) * 0.45], tip, 2.2, 0.4, 7, { vary: 0.1 });
    }
  },
  flowers: (k, s) => planting(k, s.w, s.d, 0, s.h, s.c, s.a, s.seed, 1.4),
  raisedBed(k, s) {
    const wall = Math.min(45, s.h * 0.55);
    const n = Math.max(2, Math.round(wall / 15));
    for (let i = 0; i < n; i++) {
      const [y0, y1] = [(i * wall) / n, ((i + 1) * wall) / n - 0.4];
      for (const z of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, y0, y1, z > 0 ? s.d / 2 - 4 : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + 4);
      for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - 4 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 4, y0, y1, -s.d / 2 + 4, s.d / 2 - 4);
    }
    k.box("soil", SOIL, -s.w / 2 + 4, s.w / 2 - 4, 0, wall - 4, -s.d / 2 + 4, s.d / 2 - 4);
    // rows of different vegetables
    const rows = Math.max(2, Math.round((s.d - 20) / 24));
    const rand = mulberry32(s.seed);
    for (let r = 0; r < rows; r++) {
      const z = -s.d / 2 + 14 + ((s.d - 28) * (r + 0.5)) / rows;
      const green = [s.a, tint(s.a, 0.22), "#7d4a56", tint(s.a, -0.2)][r % 4];
      const gh = (s.h - wall) * [1, 0.55, 0.6, 0.8][r % 4];
      const heads: Blob[] = [];
      for (let x = -s.w / 2 + 16; x < s.w / 2 - 12; x += 24) heads.push({ at: [x + rand() * 3, wall - 4 + gh * 0.45, z], r: [10, gh * 0.5, 10] });
      k.leaves("leaf", green, blobCards(heads, 16, 13, s.seed + r));
    }
  },
  planter(k, s) {
    const top = Math.min(45, s.h * 0.48);
    for (const z of [-1, 1]) k.box("render", s.c, -s.w / 2, s.w / 2, 0, top, z > 0 ? s.d / 2 - 2.5 : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + 2.5);
    for (const x of [-1, 1]) k.box("render", s.c, x > 0 ? s.w / 2 - 2.5 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 2.5, 0, top, -s.d / 2 + 2.5, s.d / 2 - 2.5);
    k.box("soil", SOIL, -s.w / 2 + 2, s.w / 2 - 2, 2, top - 4, -s.d / 2 + 2, s.d / 2 - 2);
    planting(k, s.w - 6, s.d - 4, top - 4, s.h - top + 4, s.a, "#e48aa4", s.seed, 2.4);
  },

  outdoorSofa(k, s) {
    const sd = Math.min(78, s.d * 0.42, s.w * 0.42);
    const sh = s.h * 0.4;
    const back = s.h * 0.86;
    // an L: along the back, and down the left side
    for (const [x0, x1, z0, z1] of [[-s.w / 2, s.w / 2, -s.d / 2, -s.d / 2 + sd], [-s.w / 2, -s.w / 2 + sd, -s.d / 2 + sd, s.d / 2]]) k.pad("wicker", s.c, x0, x1, 3, sh, z0, z1, 2);
    k.pad("wicker", s.c, -s.w / 2, s.w / 2, 3, back, -s.d / 2, -s.d / 2 + 9, 2);
    k.pad("wicker", s.c, -s.w / 2, -s.w / 2 + 9, 3, back, -s.d / 2 + 9, s.d / 2, 2);
    k.pad("wicker", s.c, s.w / 2 - 9, s.w / 2, 3, back * 0.8, -s.d / 2 + 9, -s.d / 2 + sd, 2);
    const t = s.h * 0.2;
    const seat = (x0: number, x1: number, z0: number, z1: number) => k.pad("fabric", s.a, x0 + 0.5, x1 - 0.5, sh, sh + t, z0 + 0.5, z1 - 0.5, 5);
    const n = Math.max(1, Math.round((s.w - sd - 9) / 68));
    const cw = (s.w - sd - 9) / n;
    seat(-s.w / 2 + 9, -s.w / 2 + sd, -s.d / 2 + 9, -s.d / 2 + sd);
    for (let i = 0; i < n; i++) {
      const x0 = -s.w / 2 + sd + i * cw;
      seat(x0, x0 + cw, -s.d / 2 + 9, -s.d / 2 + sd);
      k.pad("fabric", s.a, x0 + 1, x0 + cw - 1, sh + t - 1, s.h, -s.d / 2 + 8, -s.d / 2 + 24, 6, { rot: [-0.14, 0, 0] });
    }
    k.pad("fabric", s.a, -s.w / 2 + 24, -s.w / 2 + sd - 1, sh + t - 1, s.h, -s.d / 2 + 8, -s.d / 2 + 24, 6, { rot: [-0.14, 0, 0] });
    const m = Math.max(1, Math.round((s.d - sd) / 72));
    const cd = (s.d - sd) / m;
    for (let i = 0; i < m; i++) {
      const z0 = -s.d / 2 + sd + i * cd;
      seat(-s.w / 2 + 9, -s.w / 2 + sd, z0, z0 + cd);
      k.pad("fabric", s.a, -s.w / 2 + 8, -s.w / 2 + 24, sh + t - 1, s.h, z0 + 1, z0 + cd - 1, 6, { rot: [0, 0, 0.14] });
    }
    k.pad("fabric", "#8a9a86", s.w / 2 - 58, s.w / 2 - 16, sh + t, sh + t + 36, -s.d / 2 + 24, -s.d / 2 + 34, 5, { rot: [-0.3, 0.2, 0] });
    // a low table in the corner of the L
    const tx = Math.min(s.w / 2 - 5, -s.w / 2 + sd + 95);
    const tz = Math.min(s.d / 2 - 5, -s.d / 2 + sd + 95);
    k.pad("wicker", s.c, -s.w / 2 + sd + 28, tx, 0, sh * 0.95, -s.d / 2 + sd + 28, tz, 2);
    k.box("glass", "#ffffff", -s.w / 2 + sd + 27, tx + 1, sh * 0.95, sh * 0.95 + 0.8, -s.d / 2 + sd + 27, tz + 1);
  },
  outdoorChair(k, s) {
    const sh = s.h * 0.4;
    legsAt(k, "wood", s.c, s.w, s.d, s.h * 0.72, 5);
    for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - 8 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 8, s.h * 0.72, s.h * 0.72 + 3, -s.d / 2, s.d / 2);
    slats(k, s.c, -s.w / 2 + 5, s.w / 2 - 5, -s.d / 2 + 4, s.d / 2 - 2, sh - 8, 2.5, 7, true);
    slats(k, s.c, -s.w / 2 + 6, s.w / 2 - 6, -s.d / 2 + 1, -s.d / 2 + 3.5, s.h - 6, s.h - sh, 7);
    k.pad("fabric", s.a, -s.w / 2 + 7, s.w / 2 - 7, sh - 8, sh + 6, -s.d / 2 + 10, s.d / 2 - 1, 5);
    k.pad("fabric", s.a, -s.w / 2 + 8, s.w / 2 - 8, sh + 4, s.h, -s.d / 2 + 4, -s.d / 2 + 18, 6, { rot: [-0.16, 0, 0] });
  },
  lounger(k, s) {
    const y = s.h * 0.42;
    for (const x of [-1, 1]) {
      k.box("wood", s.c, x > 0 ? s.w / 2 - 4 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 4, y - 9, y - 1, -s.d / 2, s.d / 2);
      for (const z of [-0.32, 0.4]) k.box("wood", s.c, x > 0 ? s.w / 2 - 4.5 : -s.w / 2 + 0.5, x > 0 ? s.w / 2 - 0.5 : -s.w / 2 + 4.5, 0, y - 9, s.d * z - 3, s.d * z + 3);
    }
    const hinge = -s.d * 0.12;
    slats(k, s.c, -s.w / 2 + 4, s.w / 2 - 4, hinge, s.d / 2 - 1, y - 2, 2, 6, true);
    k.pad("fabric", s.a, -s.w / 2 + 5, s.w / 2 - 5, y - 2, y + 6, hinge, s.d / 2 - 2, 3);
    // the back, raised
    const len = hinge + s.d / 2 - 2;
    const rise = s.h - y - 5;
    const ang = Math.asin(Math.min(0.95, rise / len));
    k.pad("fabric", s.a, -s.w / 2 + 5, s.w / 2 - 5, y + 2 + rise / 2 - 4, y + 2 + rise / 2 + 4, hinge - (len * Math.cos(ang)) / 2 - len / 2, hinge - (len * Math.cos(ang)) / 2 + len / 2, 3, { rot: [ang, 0, 0] });
    k.box("wood", s.c, -s.w / 2 + 4, s.w / 2 - 4, y - 5 + rise / 2 - 1, y - 5 + rise / 2 + 1, hinge - (len * Math.cos(ang)) / 2 - len / 2, hinge - (len * Math.cos(ang)) / 2 + len / 2, { rot: [ang, 0, 0] });
  },
  diningSet(k, s) {
    const top = (s.h * 75) / 85;
    const td = s.d * 0.43;
    const tw = s.w;
    slats(k, s.c, -tw / 2, tw / 2, -td / 2, td / 2, top, 3, 9, true);
    k.box("metal", s.a, -tw / 2 + 12, tw / 2 - 12, top - 8, top - 3, -td / 2 + 10, td / 2 - 10);
    for (const x of [-1, 1]) {
      const X = x * (tw / 2 - 18);
      k.beam("metal", s.a, [X, 0, -td / 2 + 6], [X, top - 4, td / 2 - 22], 6, 3);
      k.beam("metal", s.a, [X, 0, td / 2 - 6], [X, top - 4, -td / 2 + 22], 6, 3);
    }
    const n = Math.max(1, Math.round(tw / 66));
    for (let i = 0; i < n; i++) {
      const x = -tw / 2 + (tw * (i + 0.5)) / n;
      gardenChair(k, x, s.d / 2 - 29, Math.PI, 54, 56, s.h, s.a, s.c);
      gardenChair(k, x, -s.d / 2 + 29, 0, 54, 56, s.h, s.a, s.c);
    }
  },
  bistroSet(k, s) {
    const r = Math.min(s.d / 2, s.w * 0.19);
    const top = (s.h * 71) / 84;
    k.drum("metal", s.c, [0, top - 1.5, 0], r, 1.5, 36);
    k.ring("metal", s.c, [0, top - 1.5, 0], r - 0.5, 1, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.rod("metal", s.c, [0, 3, 0], [0, top - 1, 0], 1.8, 1.8, 12);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.rod("metal", s.c, [Math.cos(a) * r * 0.75, 0.6, Math.sin(a) * r * 0.75], [0, 20, 0], 1, 1, 8);
    }
    for (const x of [-1, 1]) {
      const cx = x * (s.w / 2 - 21);
      const sub = new Kit(s.seed + x);
      for (const sx of [-1, 1]) {
        sub.rod("metal", s.c, [sx * 18, 0, -20], [sx * 18, 44, 17], 0.9, 0.9, 8);
        sub.rod("metal", s.c, [sx * 18, 0, 20], [sx * 18, s.h, -20], 0.9, 0.9, 8);
      }
      for (let i = 0; i < 6; i++) sub.box("metal", s.c, -18, 18, 44, 45, -15 + i * 5.6, -15 + i * 5.6 + 4);
      for (let i = 0; i < 2; i++) sub.box("metal", s.c, -18, 18, s.h - 12 - i * 13, s.h - 3 - i * 13, -19.5 + i * 3.6, -18.5 + i * 3.6);
      k.absorb(sub, new THREE.Matrix4().makeRotationY((-x * Math.PI) / 2).setPosition(cx, 0, 0));
    }
  },
  gardenBench(k, s) {
    const sh = s.h * 0.48;
    for (const x of [-1, 1]) {
      const X = x * (s.w / 2 - 3.5);
      k.box("wood", s.c, X - 3, X + 3, 0, sh + 21, s.d / 2 - 7, s.d / 2 - 1);
      k.beam("wood", s.c, [X, 0, -s.d / 2 + 6], [X, s.h - 2, -s.d / 2 + 3], 6, 6);
      k.box("wood", s.c, X - 3.5, X + 3.5, sh + 21, sh + 24, -s.d / 2 + 3, s.d / 2);
    }
    k.box("wood", s.c, -s.w / 2 + 6, s.w / 2 - 6, sh - 9, sh - 2, s.d / 2 - 5, s.d / 2 - 2);
    slats(k, s.c, -s.w / 2 + 6, s.w / 2 - 6, -s.d / 2 + 7, s.d / 2 - 1, sh, 2, 7, true);
    k.box("wood", s.c, -s.w / 2 + 1, s.w / 2 - 1, s.h - 8, s.h, -s.d / 2, -s.d / 2 + 4);
    k.box("wood", s.c, -s.w / 2 + 6, s.w / 2 - 6, sh + 8, sh + 13, -s.d / 2 + 2, -s.d / 2 + 5);
    const n = Math.round((s.w - 14) / 11);
    for (let i = 0; i < n; i++) {
      const x = -s.w / 2 + 7 + ((i + 0.5) * (s.w - 14)) / n;
      k.box("wood", s.c, x - 2.6, x + 2.6, sh + 13, s.h - 8, -s.d / 2 + 1.4, -s.d / 2 + 3.4, { vary: 0.06 });
    }
  },
  parasol(k, s) {
    const n = 8;
    const edge = s.h * 0.8;
    k.drum("stone", "#a9a59b", [0, 0, 0], 26, 7, 28, 24);
    k.rod("wood", s.a, [0, 6, 0], [0, s.h - 3, 0], 2.4, 2.4, 14);
    k.ball("wood", s.a, [0, s.h - 3, 0], 3, 10);
    const at = (i: number, r: number, y: number): V3 => [Math.cos((i / n) * Math.PI * 2 + Math.PI / 8) * r * (s.w / 2), y, Math.sin((i / n) * Math.PI * 2 + Math.PI / 8) * r * (s.d / 2)];
    for (let i = 0; i < n; i++) {
      const [p, q, pm, qm] = [at(i, 1, edge), at(i + 1, 1, edge), at(i, 0.5, edge + (s.h - 5 - edge) * 0.58), at(i + 1, 0.5, edge + (s.h - 5 - edge) * 0.58)];
      const c = tint(s.c, i % 2 ? 0 : 0.06);
      k.panel("fabric", c, [[0, s.h - 5, 0], pm, qm]);
      k.panel("fabric", c, [pm, p, q, qm]);
      k.panel("fabric", c, [p, [p[0], edge - 13, p[2]], [q[0], edge - 13, q[2]], q]);
      k.rod("wood", s.a, [0, s.h - 7, 0], [p[0], edge - 1.4, p[2]], 0.9, 0.7, 6);
      k.rod("wood", s.a, [0, edge - 24, 0], [pm[0], pm[1] - 1.6, pm[2]], 0.8, 0.8, 6);
    }
  },
  swingSeat(k, s) {
    const c = s.c;
    for (const x of [-1, 1]) {
      const X = x * (s.w / 2 - 3);
      k.rod("metal", c, [X, 0, s.d / 2 - 3], [X, s.h - 6, 4], 2.4, 2.4, 12);
      k.rod("metal", c, [X, 0, -s.d / 2 + 3], [X, s.h - 6, -4], 2.4, 2.4, 12);
      k.rod("metal", c, [X, 2.4, -s.d / 2 + 3], [X, 2.4, s.d / 2 - 3], 2.2, 2.2, 10);
      for (const z of [-20, 18]) k.rod("chrome", STEEL, [x * (s.w / 2 - 16), 52, z], [x * (s.w / 2 - 14), s.h - 7, 0], 0.7, 0.7, 6);
    }
    k.rod("metal", c, [-s.w / 2 + 2, s.h - 6, 0], [s.w / 2 - 2, s.h - 6, 0], 2.6, 2.6, 12);
    k.box("metal", c, -s.w / 2 + 14, s.w / 2 - 14, 38, 41, -28, 26);
    k.pad("fabric", s.a, -s.w / 2 + 15, s.w / 2 - 15, 41, 52, -26, 27, 5);
    k.pad("fabric", s.a, -s.w / 2 + 15, s.w / 2 - 15, 50, 96, -34, -24, 5, { rot: [-0.18, 0, 0] });
    k.panel("fabric", tint(s.a, -0.05), [[-s.w / 2, s.h - 14, s.d * 0.42], [s.w / 2, s.h - 14, s.d * 0.42], [s.w / 2, s.h, 0], [-s.w / 2, s.h, 0]]);
    k.panel("fabric", tint(s.a, -0.05), [[-s.w / 2, s.h, 0], [s.w / 2, s.h, 0], [s.w / 2, s.h - 14, -s.d * 0.42], [-s.w / 2, s.h - 14, -s.d * 0.42]]);
  },

  bbq(k, s) {
    const bw = s.w * 0.52;
    const top = s.h * 0.78;
    k.box("metal", tint(s.c, 0.05), -bw / 2, bw / 2, 9, top - 14, -s.d / 2 + 5, s.d / 2 - 6);
    k.box("rubber", BLACK, -0.3, 0.3, 11, top - 16, s.d / 2 - 6, s.d / 2 - 5.6);
    for (const x of [-1, 1]) {
      k.rod("chrome", s.a, [x * 5, top * 0.35, s.d / 2 - 4], [x * 5, top * 0.6, s.d / 2 - 4], 0.8, 0.8, 8);
      k.box("metal", s.a, x > 0 ? bw / 2 : -s.w / 2, x > 0 ? s.w / 2 : -bw / 2, top - 4, top - 1, -s.d / 2 + 6, s.d / 2 - 6);
      for (const z of [-1, 1]) k.rod("rubber", BLACK, [x * (bw / 2 - 5) - 2, 4.5, z * (s.d / 2 - 11)], [x * (bw / 2 - 5) + 2, 4.5, z * (s.d / 2 - 11)], 4.5, 4.5, 16);
    }
    k.box("metal", s.a, -bw / 2, bw / 2, top - 14, top - 1, -s.d / 2 + 3, s.d / 2 - 3);
    for (let i = 0; i < 4; i++) {
      const x = -bw / 2 + ((i + 0.5) * bw) / 4;
      k.rod("metal", BLACK, [x, top - 7.5, s.d / 2 - 3], [x, top - 7.5, s.d / 2], 2.6, 2.4, 18);
    }
    // the lid: a rolled hood
    const g = new THREE.CylinderGeometry(1, 1, bw, 28, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateX(0);
    g.scale(1, s.h - top + 1, (s.d - 8) / 2);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    if (b.max.y < 1) g.rotateX(Math.PI);
    g.translate(0, top - 1, 0);
    g.computeVertexNormals();
    k.add("metal", s.c, g);
    k.rod("chrome", s.a, [-bw / 2 + 8, top + 8, s.d / 2 - 1.5], [bw / 2 - 8, top + 8, s.d / 2 - 1.5], 1.1, 1.1, 10);
    k.rod("chrome", s.a, [0, top + 17, s.d / 2 - 8], [0, top + 17, s.d / 2 - 6], 3.2, 3.2, 20);
  },
  kettleBbq(k, s) {
    const r = s.w / 2 - 2;
    const y = s.h * 0.68;
    k.turned("metal", s.c, [0, y, 0], [[0.1, -r * 0.62], [r * 0.55, -r * 0.52], [r * 0.88, -r * 0.26], [r, 0]], 36);
    k.turned("metal", s.c, [0, y + 0.6, 0], [[r + 0.6, 0], [r * 0.9, r * 0.34], [r * 0.55, r * 0.6], [0.1, r * 0.7]], 36);
    k.ring("chrome", s.a, [0, y, 0], r + 0.3, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.box("wood", "#5a4030", -7, 7, y + r * 0.7 + 4, Math.max(s.h, y + r * 0.7 + 6), -1.3, 1.3);
    for (const x of [-6, 6]) k.rod("chrome", s.a, [x, y + r * 0.64, 0], [x, y + r * 0.7 + 5, 0], 0.5, 0.5, 6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      k.rod("chrome", s.a, [Math.cos(a) * r * 0.5, y - r * 0.5, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 0.92, 3, Math.sin(a) * r * 0.92], 1.1, 1.1, 8);
    }
    k.drum("chrome", s.a, [0, y - r * 0.62 - 12, 0], r * 0.42, 1.5, 28);
  },
  pizzaOven(k, s) {
    const base = s.h * 0.5;
    for (const x of [-1, 1]) k.box("brick", "#a4553c", x > 0 ? s.w / 2 - 14 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 14, 0, base - 6, -s.d / 2, s.d / 2 - 4);
    k.box("brick", "#a4553c", -s.w / 2 + 14, s.w / 2 - 14, 0, base - 6, -s.d / 2, -s.d / 2 + 12);
    k.box("render", "#b9b4a9", -s.w / 2, s.w / 2, base - 6, base, -s.d / 2, s.d / 2);
    for (let i = 0; i < 9; i++) k.rod("wood", "#8b6a47", [-s.w / 2 + 22 + (i % 5) * 11 + (i > 4 ? 5 : 0), 6 + Math.floor(i / 5) * 9, -s.d / 2 + 16], [-s.w / 2 + 22 + (i % 5) * 11 + (i > 4 ? 5 : 0), 6 + Math.floor(i / 5) * 9, s.d / 2 - 12], 5, 5, 10);
    const dome = s.h * 0.29;
    k.ball("render", s.c, [0, base, -2], [s.w / 2 - 5, dome, s.d / 2 - 8], 30, { half: true });
    // the mouth, with embers inside
    k.box("render", tint(s.c, -0.12), -20, 20, base, base + dome * 0.62, s.d / 2 - 18, s.d / 2 - 2);
    k.box("rubber", "#120d0a", -14, 14, base + 0.2, base + dome * 0.48, s.d / 2 - 4, s.d / 2 - 1.8);
    k.box("rubber", "#3a1a0c", -12, 12, base + 0.3, base + 3, s.d / 2 - 2.2, s.d / 2 - 1.6);
    k.rod("metal", s.a, [0, base + dome * 0.6, s.d / 2 - 14], [0, s.h - 3, s.d / 2 - 14], 6, 6, 18);
    k.rod("metal", s.a, [0, s.h - 4, s.d / 2 - 14], [0, s.h, s.d / 2 - 14], 9, 2, 18);
  },

  shed(k, s) {
    const over = 6;
    const w = s.w - over * 2;
    const d = s.d - over * 2;
    const eave = s.h * 0.8;
    const dw = Math.min(80, w * 0.5);
    k.box("render", "#9d998f", -w / 2 - 2, w / 2 + 2, 0, 4, -d / 2 - 2, d / 2 + 2);
    clad(k, s.c, w, d, 4, eave, 12, { x0: -dw / 2, x1: dw / 2, y1: Math.min(eave - 8, 178) });
    boardDoor(k, tint(s.c, -0.06), -dw / 2 + 0.5, dw / 2 - 0.5, 6, Math.min(eave - 9, 176), d / 2 - 1.5);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("wood", tint(s.c, 0.12), x * (w / 2) - 3.5, x * (w / 2) + 3.5, 4, eave, z * (d / 2) - 1.6, z * (d / 2) + 1.6);
    gableRoof(k, s, w, d, eave, over, s.c, s.a);
    // a window on the right-hand side
    const X = w / 2 + 0.6;
    k.box("rubber", "#20262a", X - 1, X + 0.3, 100, 150, -d * 0.24, d * 0.2);
    k.box("glass", "#ffffff", X + 0.4, X + 0.8, 100, 150, -d * 0.24, d * 0.2);
    for (const y of [100, 150]) k.box("wood", tint(s.c, 0.15), X, X + 2, y - 2.5, y + 2.5, -d * 0.24 - 2.5, d * 0.2 + 2.5);
    for (const z of [-d * 0.24, -d * 0.02, d * 0.2]) k.box("wood", tint(s.c, 0.15), X, X + 2, 100, 150, z - 2, z + 2);
  },
  greenhouse(k, s) {
    const f = s.c;
    const eave = s.h * 0.68;
    const base = 14;
    const bar = (a: V3, b: V3, t = 2.2) => k.beam("metal", f, a, b, t, t);
    const [X, Z] = [s.w / 2 - 1.5, s.d / 2 - 1.5];
    for (const z of [-1, 1]) k.box("brick", "#a4553c", -s.w / 2, s.w / 2, 0, base, z > 0 ? s.d / 2 - 10 : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + 10);
    for (const x of [-1, 1]) k.box("brick", "#a4553c", x > 0 ? s.w / 2 - 10 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 10, 0, base, -s.d / 2 + 10, s.d / 2 - 10);
    const n = Math.max(2, Math.round(s.d / 62));
    for (let i = 0; i <= n; i++) {
      const z = -Z + (2 * Z * i) / n;
      for (const x of [-1, 1]) {
        bar([x * X, base, z], [x * X, eave, z]);
        bar([x * X, eave, z], [0, s.h - 1.5, z]);
      }
    }
    bar([0, s.h - 1.5, -Z], [0, s.h - 1.5, Z], 3);
    for (const x of [-1, 1]) {
      bar([x * X, eave, -Z], [x * X, eave, Z], 3);
      bar([x * X, base + (eave - base) * 0.45, -Z], [x * X, base + (eave - base) * 0.45, Z], 1.6);
      k.panel("glass", "#ffffff", [[x * X, base, -Z], [x * X, base, Z], [x * X, eave, Z], [x * X, eave, -Z]]);
      k.panel("glass", "#ffffff", [[x * X, eave, -Z], [x * X, eave, Z], [0, s.h - 1.5, Z], [0, s.h - 1.5, -Z]]);
      for (const z of [-1, 1]) {
        const e = x * s.w * 0.2;
        const top = eave + (s.h - eave) * (1 - Math.abs(e) / X);
        bar([e, base, z * Z], [e, top, z * Z]);
        k.panel("glass", "#ffffff", [[x * X, base, z * Z], [e, base, z * Z], [e, top, z * Z], [x * X, eave, z * Z]]);
      }
    }
    for (const z of [-1, 1]) {
      bar([-X, eave, z * Z], [X, eave, z * Z]);
      k.panel("glass", "#ffffff", [[-s.w * 0.2, base, z * Z], [s.w * 0.2, base, z * Z], [s.w * 0.2, eave, z * Z], [-s.w * 0.2, eave, z * Z]]);
    }
    k.rod("metal", BLACK, [s.w * 0.16, 95, Z + 1.5], [s.w * 0.16, 112, Z + 1.5], 0.9, 0.9, 8);
    // staging and plants inside
    for (const x of [-1, 1]) {
      const [x0, x1] = x > 0 ? [X - 48, X - 4] : [-X + 4, -X + 48];
      slats(k, "#a87d52", x0, x1, -Z + 8, Z - 24, 74, 2, 6, false);
      for (const z of [-Z + 12, Z - 28]) for (const q of [x0 + 3, x1 - 3]) k.box("wood", "#a87d52", q - 2, q + 2, 0, 72, z - 2, z + 2);
      const rand = mulberry32(s.seed + x);
      const heads: Blob[] = [];
      for (let z = -Z + 24; z < Z - 36; z += 27) {
        const cx = (x0 + x1) / 2 + (rand() - 0.5) * 10;
        k.drum("render", "#b5653f", [cx, 74, z], 7, 13, 18, 9.5);
        k.drum("soil", SOIL, [cx, 86, z], 8.5, 0.5, 18);
        heads.push({ at: [cx, 102, z], r: [12, 16 + rand() * 6, 12] });
      }
      k.leaves("leaf", s.a, blobCards(heads, 34, 12, s.seed + x * 3));
    }
  },
  summerHouse(k, s) {
    const w = s.w - 24;
    const d = s.d - 30;
    const wall = s.h - 22;
    k.box("render", "#8f8c85", -w / 2 - 3, w / 2 + 3, 0, 8, -d / 2 - 3, d / 2 + 12);
    // upright boards on three sides
    const boards = (len: number, at: (u: number) => [number, number, number, number]) => {
      const n = Math.round(len / 13);
      for (let i = 0; i < n; i++) {
        const [x0, x1, z0, z1] = at(i / n);
        k.box("wood", s.c, x0, x1, 8, wall, z0, z1);
      }
    };
    boards(w, (u) => [-w / 2 + u * w + 0.2, -w / 2 + u * w + 12.7, -d / 2, -d / 2 + 4]);
    for (const x of [-1, 1]) boards(d, (u) => [x > 0 ? w / 2 - 4 : -w / 2, x > 0 ? w / 2 : -w / 2 + 4, -d / 2 + u * d + 0.2, -d / 2 + u * d + 12.7]);
    // timber beside glazed doors
    const g0 = -w / 2 + w * 0.26;
    boards(w * 0.26, (u) => [-w / 2 + u * w * 0.26 + 0.2, -w / 2 + u * w * 0.26 + 12.8, d / 2 - 4, d / 2]);
    k.box("wood", tint(s.c, 0.1), -w / 2 + 4, w / 2 - 4, 8, 9, -d / 2 + 4, d / 2 - 2);
    k.box("render", "#ece8df", -w / 2 + 4, w / 2 - 4, 9, wall, -d / 2 + 4, -d / 2 + 5);
    const doors = 4;
    const gw = (w / 2 - 4 - g0) / doors;
    for (let i = 0; i < doors; i++) {
      const x0 = g0 + i * gw;
      for (const x of [x0, x0 + gw - 5]) k.box("metal", s.a, x, x + 5, 9, wall - 6, d / 2 - 5, d / 2 - 1);
      for (const y of [9, wall - 11]) k.box("metal", s.a, x0 + 5, x0 + gw - 5, y, y + 5, d / 2 - 5, d / 2 - 1);
      k.box("glass", "#ffffff", x0 + 5, x0 + gw - 5, 14, wall - 11, d / 2 - 3.4, d / 2 - 2.6);
      if (i === 1 || i === 2) k.box("chrome", STEEL, i === 1 ? x0 + gw - 4 : x0 + 2, i === 1 ? x0 + gw - 2 : x0 + 4, 100, 118, d / 2 - 1, d / 2 + 2);
    }
    // flat roof with a deep front edge
    k.box("metal", s.a, -s.w / 2, s.w / 2, wall - 6, s.h - 2, -s.d / 2, s.d / 2);
    k.box("felt", "#4a4c4d", -s.w / 2 + 3, s.w / 2 - 3, s.h - 2, s.h, -s.d / 2 + 3, s.d / 2 - 3);
    // a sofa inside
    k.pad("fabric", "#b9b1a3", -w * 0.1, w * 0.3, 14, 52, -d / 2 + 12, -d / 2 + 82, 6);
    k.pad("fabric", "#b9b1a3", -w * 0.1, w * 0.3, 40, 88, -d / 2 + 12, -d / 2 + 32, 6);
  },
  pergola(k, s) {
    const p = 11;
    const over = 18;
    const [X, Z] = [s.w / 2 - over, s.d / 2 - over];
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        k.box("wood", s.c, x * X - p / 2, x * X + p / 2, 0, s.h - 27, z * Z - p / 2, z * Z + p / 2);
        k.beam("wood", s.c, [x * X, s.h - 72, z * Z], [x * (X - 42), s.h - 28, z * Z], 7, 7);
      }
    for (const z of [-1, 1]) for (const o of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, s.h - 31, s.h - 14, z * Z + o * (p / 2 + 2) - 2, z * Z + o * (p / 2 + 2) + 2);
    const n = Math.max(3, Math.round((s.w - 20) / 42));
    for (let i = 0; i <= n; i++) {
      const x = -s.w / 2 + 8 + ((s.w - 16) * i) / n;
      k.box("wood", s.c, x - 2.2, x + 2.2, s.h - 14, s.h, -s.d / 2, s.d / 2);
    }
    // a climber up one post and along the top
    const rand = mulberry32(s.seed);
    const blobs: Blob[] = [];
    for (let i = 0; i < 9; i++) blobs.push({ at: [-X + (rand() - 0.5) * 10, 18 + i * ((s.h - 40) / 9), -Z + (rand() - 0.5) * 10], r: [14 + i * 1.5, 18, 14 + i * 1.5] });
    for (let i = 0; i < 9; i++) blobs.push({ at: [-X + i * s.w * 0.075, s.h - 6 + rand() * 6, -Z + rand() * 46], r: [28, 11, 24] });
    k.leaves("leaf", s.a, blobCards(blobs, 42, 17, s.seed + 1));
    blooms(k, blobs, 60, 8, "#c9b2e4", s.seed + 3);
  },
  arch(k, s) {
    const r = s.w / 2 - 3;
    const y = s.h - r;
    for (const z of [-1, 1]) {
      const Z = z * (s.d / 2 - 1.5);
      for (const x of [-1, 1]) k.rod("metal", s.c, [x * r, 0, Z], [x * r, y, Z], 1.2, 1.2, 10);
      k.ring("metal", s.c, [0, y, Z], r, 1.2, { arc: Math.PI, seg: 28 });
    }
    for (let i = 0; i < 6; i++) for (const x of [-1, 1]) k.rod("metal", s.c, [x * r, 20 + (i * (y - 20)) / 6, -s.d / 2 + 1.5], [x * r, 20 + (i * (y - 20)) / 6, s.d / 2 - 1.5], 0.7, 0.7, 6);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      k.rod("metal", s.c, [Math.cos(a) * r, y + Math.sin(a) * r, -s.d / 2 + 1.5], [Math.cos(a) * r, y + Math.sin(a) * r, s.d / 2 - 1.5], 0.7, 0.7, 6);
    }
    const rand = mulberry32(s.seed);
    const blobs: Blob[] = [];
    for (let i = 0; i < 9; i++) for (const x of [-1, 1]) if (rand() < 0.85) blobs.push({ at: [x * r + (rand() - 0.5) * 8, 12 + (i * y) / 9, (rand() - 0.5) * s.d * 0.5], r: [12, 15, s.d * 0.32] });
    for (let i = 1; i < 9; i++) blobs.push({ at: [Math.cos((i / 9) * Math.PI) * r, y + Math.sin((i / 9) * Math.PI) * (r - 7), (rand() - 0.5) * s.d * 0.3], r: [14, 11, s.d * 0.36] });
    k.leaves("leaf", "#4f7a38", blobCards(blobs, 32, 13, s.seed + 1));
    blooms(k, blobs, 80, 9, s.a, s.seed + 4);
  },

  hotTub(k, s) {
    const rim = 13;
    const n = Math.round(s.w / 12);
    for (let i = 0; i < n; i++)
      for (const side of [0, 1, 2, 3]) {
        const L = side < 2 ? s.w : s.d;
        const u0 = -L / 2 + (i * L) / n + 0.2;
        const u1 = -L / 2 + ((i + 1) * L) / n - 0.2;
        const o = side < 2 ? s.d / 2 : s.w / 2;
        if (side < 2) k.box("wood", s.c, u0, u1, 0, s.h - 6, side ? o - 5 : -o + 2, side ? o - 2 : -o + 5);
        else k.box("wood", s.c, side === 3 ? o - 5 : -o + 2, side === 3 ? o - 2 : -o + 5, 0, s.h - 6, u0, u1);
      }
    for (const z of [-1, 1]) k.pad("plastic", s.a, -s.w / 2, s.w / 2, s.h - 9, s.h, z > 0 ? s.d / 2 - rim : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + rim, 3);
    for (const x of [-1, 1]) k.pad("plastic", s.a, x > 0 ? s.w / 2 - rim : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + rim, s.h - 9, s.h, -s.d / 2, s.d / 2, 3);
    k.box("plastic", tint(s.a, -0.1), -s.w / 2 + 5, s.w / 2 - 5, 3, s.h * 0.35, -s.d / 2 + 5, s.d / 2 - 5);
    k.box("water", "#5fb2c4", -s.w / 2 + rim - 1, s.w / 2 - rim + 1, s.h * 0.36, s.h - 12, -s.d / 2 + rim - 1, s.d / 2 - rim + 1);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.pad("plastic", tint(s.a, -0.55), x * (s.w / 2 - rim - 8) - 10, x * (s.w / 2 - rim - 8) + 10, s.h - 8, s.h + 1, z * (s.d / 2 - rim * 0.7) - 4, z * (s.d / 2 - rim * 0.7) + 4, 3);
  },
  trampoline(k, s) {
    const r = Math.min(s.w, s.d) / 2 - 3;
    const y = Math.min(80, s.h * 0.31);
    k.drum("rubber", BLACK, [0, y - 1, 0], r - 22, 1, 48);
    k.ring("plastic", s.c, [0, y, 0], r - 11, 11, { rot: [Math.PI / 2, 0, 0], seg: 48, tubeSeg: 10 });
    k.ring("metal", STEEL, [0, y - 5, 0], r, 2.2, { rot: [Math.PI / 2, 0, 0], seg: 48 });
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      k.rod("rubber", s.a, [x, y - 4, z], [x, s.h, z], 2.2, 2.2, 10);
      k.rod("metal", STEEL, [x, 2, z], [x, y - 5, z], 2, 2, 8);
      if (i % 2 === 0) {
        const b = a + (Math.PI * 2) / n;
        k.rod("metal", STEEL, [x, 2, z], [Math.cos(b) * r, 2, Math.sin(b) * r], 2, 2, 8);
      }
    }
    k.ring("rubber", s.a, [0, s.h - 2, 0], r, 1.2, { rot: [Math.PI / 2, 0, 0], seg: 48 });
    k.rod("screen", "#33383b", [0, y, 0], [0, s.h - 2, 0], r - 0.5, r - 0.5, 48, { open: true });
  },
  swingSet(k, s) {
    const X = s.w / 2 - 12;
    k.rod("wood", s.c, [-X, s.h - 6, 0], [X, s.h - 6, 0], 5, 5, 14);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) k.rod("wood", s.c, [x * (X + 7), 0, z * (s.d / 2 - 5)], [x * X, s.h - 3, z * -3], 4.5, 4.5, 14);
      k.rod("wood", s.c, [x * (X + 3.4), s.h * 0.45, -s.d * 0.27], [x * (X + 3.4), s.h * 0.45, s.d * 0.27], 3.4, 3.4, 12);
    }
    for (const x of [-0.42, 0.42]) {
      const cx = x * X;
      for (const e of [-19, 19]) k.rod("fabric", "#d9cba8", [cx + e, 46, 0], [cx + e, s.h - 9, 0], 0.8, 0.8, 6);
      k.pad("plastic", s.a, cx - 22, cx + 22, 42, 46, -9, 9, 1.6);
    }
  },
  slide(k, s) {
    const top = s.h * 0.72;
    const W = s.w / 2;
    const back = -s.d / 2 + 34;
    for (const x of [-1, 1]) {
      k.rod("metal", s.a, [x * (W - 3), 0, -s.d / 2 + 4], [x * (W - 6), top, back - 6], 2, 2, 10);
      k.rod("metal", s.a, [x * (W - 6), top, back - 6], [x * (W - 6), s.h, back + 4], 1.8, 1.8, 10);
      k.rod("metal", s.a, [x * (W - 6), s.h, back + 4], [x * (W - 6), top + 8, back + 34], 1.8, 1.8, 10);
      k.rod("metal", s.a, [x * (W - 5), 0, back + 26], [x * (W - 8), top - 4, back + 4], 1.8, 1.8, 10);
    }
    for (let i = 1; i < 5; i++) k.box("plastic", s.c, -W + 6, W - 6, (top * i) / 5 - 1.2, (top * i) / 5 + 1.2, -s.d / 2 + 2 + (i * 24) / 5, -s.d / 2 + 11 + (i * 24) / 5);
    k.pad("plastic", s.c, -W + 5, W - 5, top - 3, top, back - 8, back + 14, 1.4);
    // the chute, easing out at the bottom
    const pts: [number, number][] = [[back + 12, top], [back + 50, top * 0.66], [back + 95, top * 0.3], [s.d / 2 - 28, 15], [s.d / 2, 13]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [z0, y0] = pts[i];
      const [z1, y1] = pts[i + 1];
      k.panel("plastic", s.c, [[-W + 6, y0, z0], [W - 6, y0, z0], [W - 6, y1, z1], [-W + 6, y1, z1]]);
      for (const x of [-1, 1]) k.beam("plastic", s.c, [x * (W - 5), y0 + 4, z0], [x * (W - 5), y1 + 4, z1], 2.4, 11);
    }
    k.box("plastic", s.c, -W + 6, W - 6, 0, 12, s.d / 2 - 22, s.d / 2 - 18);
  },
  sandpit(k, s) {
    const t = 14;
    for (const z of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, 0, s.h - 3, z > 0 ? s.d / 2 - 4 : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + 4);
    for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - 4 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 4, 0, s.h - 3, -s.d / 2 + 4, s.d / 2 - 4);
    for (const z of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, s.h - 3, s.h, z > 0 ? s.d / 2 - t : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + t);
    for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - t : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + t, s.h - 3, s.h, -s.d / 2 + t, s.d / 2 - t);
    k.box("render", s.a, -s.w / 2 + 4, s.w / 2 - 4, 0, s.h * 0.55, -s.d / 2 + 4, s.d / 2 - 4);
    k.ball("render", s.a, [s.w * 0.12, s.h * 0.5, -s.d * 0.1], [30, 11, 26], 18, { half: true });
    k.drum("plastic", "#d8473a", [-s.w * 0.2, s.h * 0.55, s.d * 0.16], 7, 14, 20, 9);
    k.beam("plastic", "#3b7dc0", [-s.w * 0.04, s.h * 0.55 + 1, s.d * 0.2], [s.w * 0.1, s.h * 0.55 + 4, s.d * 0.26], 3, 1.6);
  },
  birdBath(k, s) {
    const r = s.w / 2;
    k.turned("render", s.c, [0, 0, 0], [[0.1, 0], [r * 0.72, 0], [r * 0.72, 5], [r * 0.5, 9], [r * 0.28, 16], [r * 0.22, s.h * 0.45], [r * 0.3, s.h * 0.72], [r * 0.46, s.h * 0.82], [r * 0.9, s.h * 0.92], [r, s.h], [r * 0.88, s.h], [r * 0.6, s.h - 4], [0.1, s.h - 5]], 32);
    k.drum("water", s.a, [0, s.h - 3.4, 0], r * 0.74, 0.8, 32);
  },
  fountain(k, s) {
    const r = Math.min(s.w, s.d) / 2;
    k.turned("render", s.c, [0, 0, 0], [[r * 0.96, 0], [r * 0.96, 6], [r * 0.9, 10], [r * 0.92, 28], [r, 32], [r, 37], [r * 0.86, 37], [r * 0.84, 10], [0.1, 9]], 44);
    k.drum("water", s.a, [0, 28, 0], r * 0.86, 2, 44);
    k.turned("render", s.c, [0, 9, 0], [[r * 0.2, 0], [r * 0.13, 16], [r * 0.12, s.h * 0.34], [r * 0.2, s.h * 0.4], [r * 0.46, s.h * 0.46], [r * 0.5, s.h * 0.49], [r * 0.44, s.h * 0.49], [0.1, s.h * 0.44]], 32);
    k.drum("water", s.a, [0, 9 + s.h * 0.465, 0], r * 0.44, 1.5, 32);
    k.turned("render", s.c, [0, s.h * 0.5, 0], [[r * 0.09, 0], [r * 0.07, s.h * 0.22], [r * 0.22, s.h * 0.29], [r * 0.25, s.h * 0.32], [0.1, s.h * 0.3]], 28);
    k.rod("glass", "#ffffff", [0, s.h * 0.8, 0], [0, s.h, 0], 2.4, 1.2, 12);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      k.rod("glass", "#ffffff", [Math.cos(a) * r * 0.5, s.h * 0.49 + 8, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 0.56, 30, Math.sin(a) * r * 0.56], 0.7, 0.9, 5);
    }
  },

  washingLine(k, s) {
    k.rod("metal", s.c, [0, 0, 0], [0, s.h - 6, 0], 2.2, 1.9, 14);
    const R = Math.min(s.w, s.d) / 2;
    const tips: V3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tip: V3 = [Math.cos(a) * R, s.h, Math.sin(a) * R];
      tips.push(tip);
      k.rod("metal", s.c, [0, s.h - 40, 0], tip, 1.2, 1, 8);
    }
    const lines = 7;
    for (let j = 2; j <= lines; j++)
      for (let i = 0; i < 4; i++) {
        const f = j / lines;
        const [p, q] = [tips[i], tips[(i + 1) % 4]];
        const y = s.h - 40 + 40 * f;
        k.rod("plastic", "#9fb4a5", [p[0] * f, y, p[2] * f], [q[0] * f, y, q[2] * f], 0.25, 0.25, 4);
      }
    // some washing
    const cloth = [s.a, "#f3f0ea", "#8fa8bd", "#d8b7a4"];
    for (let i = 0; i < 5; i++) {
      const [p, q] = [tips[i % 2 ? 1 : 0], tips[i % 2 ? 2 : 1]];
      const [t0, t1] = [0.08 + (i >> 1) * 0.31, 0.08 + (i >> 1) * 0.31 + 0.25];
      const at = (t: number, y: number, o = 0): V3 => [p[0] + (q[0] - p[0]) * t + o, y, p[2] + (q[2] - p[2]) * t + o];
      const len = 60 + (i % 3) * 22;
      k.panel("fabric", cloth[i % 4], [at(t0, s.h), at(t1, s.h), at(t1, s.h - len * 0.6, 3), at(t0, s.h - len * 0.6, 2)]);
      k.panel("fabric", cloth[i % 4], [at(t0, s.h - len * 0.6, 2), at(t1, s.h - len * 0.6, 3), at(t1, s.h - len, 1), at(t0, s.h - len, 4)]);
    }
  },
  waterButt(k, s) {
    const stand = 32;
    const r = s.w / 2;
    k.drum("plastic", s.a, [0, 0, 0], r * 0.94, stand, 28, r * 0.86);
    const H = s.h - stand;
    k.turned("plastic", s.c, [0, stand, 0], [[r * 0.8, 0], [r * 0.92, H * 0.2], [r * 0.92, H * 0.24], [r, H * 0.5], [r * 0.93, H * 0.78], [r * 0.93, H * 0.82], [r * 0.84, H * 0.95]], 36);
    k.drum("plastic", s.a, [0, s.h - 5, 0], r * 0.88, 4, 36, r * 0.8);
    k.rod("chrome", "#b08d4a", [0, stand + 10, r * 0.86], [0, stand + 10, r - 0.5], 1.3, 1.3, 10);
  },
  wheelieBin(k, s) {
    const body = s.h - 12;
    const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 0.82, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    g.scale(s.w - 4, body - 6, s.d - 12);
    g.translate(0, 6 + (body - 6) / 2, 1);
    k.add("plastic", s.c, g.toNonIndexed());
    k.pad("plastic", s.c, -s.w / 2, s.w / 2, body - 4, body, -s.d / 2 + 6, s.d / 2 - 1, 1.5);
    k.pad("plastic", tint(s.c, -0.08), -s.w / 2, s.w / 2, body, s.h, -s.d / 2 + 4, s.d / 2, 5, { rot: [0.04, 0, 0] });
    k.rod("plastic", s.a, [-s.w / 2 + 6, body - 1, -s.d / 2 + 2], [s.w / 2 - 6, body - 1, -s.d / 2 + 2], 1.7, 1.7, 10);
    for (const x of [-1, 1]) k.rod("rubber", s.a, [x * (s.w / 2 - 6), 10, -s.d / 2 + 14], [x * (s.w / 2 - 1), 10, -s.d / 2 + 14], 10, 10, 24);
  },
  compostBin(k, s) {
    const n = Math.max(3, Math.round(s.h / 13));
    legsAt(k, "wood", tint(s.c, -0.1), s.w, s.d, s.h, 6);
    for (let i = 0; i < n; i++) {
      const y0 = 2 + (i * (s.h - 2)) / n;
      const y1 = y0 + (s.h - 2) / n - 3;
      for (const z of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, y0, y1, z > 0 ? s.d / 2 - 2 : -s.d / 2, z > 0 ? s.d / 2 : -s.d / 2 + 2);
      for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - 2 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 2, y0, y1, -s.d / 2 + 2, s.d / 2 - 2);
    }
    k.box("soil", s.a, -s.w / 2 + 3, s.w / 2 - 3, 0, s.h * 0.62, -s.d / 2 + 3, s.d / 2 - 3);
    k.ball("soil", s.a, [0, s.h * 0.6, 0], [s.w * 0.42, s.h * 0.2, s.d * 0.42], 18, { half: true });
  },
  bicycle(k, s) {
    const R = s.h * 0.32;
    const [bx, fx] = [-s.w / 2 + R, s.w / 2 - R];
    const wheel = (x: number) => {
      k.ring("rubber", s.a, [x, R, 0], R - 1.8, 1.8, { seg: 40 });
      k.ring("chrome", STEEL, [x, R, 0], R - 4, 0.8, { seg: 40 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.rod("chrome", STEEL, [x, R, i % 2 ? 1.5 : -1.5], [x + Math.cos(a) * (R - 4), R + Math.sin(a) * (R - 4), 0], 0.13, 0.13, 3);
      }
      k.rod("chrome", STEEL, [x, R, -4], [x, R, 4], 1.4, 1.4, 10);
    };
    wheel(bx);
    wheel(fx);
    const tube = (a: V3, b: V3, r = 1.5) => k.rod("metal", s.c, a, b, r, r, 10);
    const bb: V3 = [bx + (fx - bx) * 0.42, R * 0.86, 0];
    const seat: V3 = [bx + (fx - bx) * 0.3, s.h * 0.72, 0];
    const head: V3 = [fx - R * 0.42, s.h * 0.78, 0];
    const head2: V3 = [fx - R * 0.33, s.h * 0.66, 0];
    tube(bb, seat);
    tube(seat, head);
    tube(bb, head2, 1.8);
    tube(head, head2, 1.8);
    for (const z of [-3, 3]) {
      tube([bx, R, z], bb, 0.9);
      tube([bx, R, z], [seat[0], seat[1] - 3, 0], 0.8);
      tube([fx, R, z], head2, 1);
    }
    k.rod("chrome", STEEL, seat, [seat[0] - 2, s.h * 0.9, 0], 1.3, 1.3, 10);
    k.pad("rubber", s.a, seat[0] - 15, seat[0] + 11, s.h * 0.9, s.h * 0.95, -6, 6, 2.4);
    k.rod("chrome", STEEL, head, [head[0] - 3, s.h * 0.95, 0], 1.3, 1.3, 10);
    k.rod("chrome", STEEL, [head[0] - 3, s.h * 0.95, -s.d / 2 + 2], [head[0] - 3, s.h * 0.95, s.d / 2 - 2], 1.1, 1.1, 10);
    for (const z of [-1, 1]) k.rod("rubber", s.a, [head[0] - 3, s.h * 0.95, z * (s.d / 2 - 13)], [head[0] - 3, s.h * 0.95, z * (s.d / 2)], 1.8, 1.8, 10);
    k.ring("chrome", STEEL, [bb[0], bb[1], 4], 8, 0.8, { seg: 28 });
    k.rod("chrome", STEEL, [bb[0], bb[1], 5], [bb[0] + 14, bb[1] - 9, 5], 0.9, 0.9, 8);
    k.box("rubber", s.a, bb[0] + 9, bb[0] + 19, bb[1] - 10.5, bb[1] - 8, 5, 14);
    k.rod("chrome", STEEL, [bb[0], bb[1], -4], [bb[0] - 8, 0.5, -17], 0.8, 0.8, 8);
  },

  robotMower(k, s) {
    // the dock behind, the mower in front of it
    k.pad("plastic", s.c, -s.w / 2, s.w / 2, 0, 2.4, -s.d / 2, s.d * 0.3, 1);
    k.pad("plastic", s.c, -s.w * 0.24, s.w * 0.24, 0, s.h, -s.d / 2, -s.d / 2 + 13, 4);
    k.box("glow", "#59d06b", -3, 3, s.h * 0.72, s.h * 0.72 + 1, -s.d / 2 + 13, -s.d / 2 + 13.3);
    const z0 = -s.d / 2 + 16;
    k.pad("plastic", tint(s.c, 0.08), -s.w / 2 + 2, s.w / 2 - 2, 6, s.h * 0.72, z0, s.d / 2, 9);
    k.pad("plastic", s.a, -s.w * 0.27, s.w * 0.27, s.h * 0.68, s.h * 0.86, z0 + 10, s.d / 2 - 14, 4);
    k.box("rubber", BLACK, -5, 5, s.h * 0.86, s.h * 0.88, s.d * 0.06, s.d * 0.2);
    for (const x of [-1, 1]) {
      k.rod("rubber", BLACK, [x * (s.w / 2 - 6), 11, z0 + 14], [x * (s.w / 2), 11, z0 + 14], 11, 11, 24);
      k.rod("rubber", BLACK, [x * (s.w * 0.22) - 2, 4.5, s.d / 2 - 8], [x * (s.w * 0.22) + 2, 4.5, s.d / 2 - 8], 4.5, 4.5, 16);
    }
  },
  gardenSpeaker(k, s) {
    const r = s.w / 2;
    k.turned("render", s.c, [0, 0, 0], [[r * 0.8, 0], [r * 0.95, s.h * 0.1], [r * 0.95, s.h * 0.4], [r * 0.86, s.h * 0.44]], 32);
    k.turned("rubber", s.a, [0, s.h * 0.44, 0], [[r * 0.8, 0], [r * 0.8, s.h * 0.24]], 32);
    k.turned("render", s.c, [0, s.h * 0.66, 0], [[r * 0.8, 0], [r, s.h * 0.02], [r * 0.9, s.h * 0.16], [r * 0.5, s.h * 0.29], [0.1, s.h * 0.34]], 32);
  },
  securityCamera(k, s) {
    k.rod("plastic", s.c, [0, s.h * 0.5, -s.d / 2], [0, s.h * 0.5, -s.d / 2 + 1.6], s.w * 0.45, s.w * 0.45, 20);
    k.rod("plastic", s.c, [0, s.h * 0.5, -s.d / 2 + 1], [0, s.h * 0.55, -s.d * 0.1], 1.2, 1.2, 10);
    k.rod("plastic", s.c, [0, s.h * 0.62, -s.d * 0.2], [0, s.h * 0.45, s.d / 2 - 0.6], s.w * 0.38, s.w * 0.42, 24);
    k.rod("rubber", s.a, [0, s.h * 0.45, s.d / 2 - 0.7], [0, s.h * 0.44, s.d / 2], s.w * 0.37, s.w * 0.35, 24);
    k.rod("glow", "#3d6ee0", [0, s.h * 0.43, s.d / 2 - 0.02], [0, s.h * 0.43, s.d / 2 + 0.04], 0.5, 0.5, 10);
  },
  evCharger(k, s) {
    k.pad("plastic", s.c, -s.w / 2, s.w / 2, 0, s.h, -s.d / 2, s.d / 2 - 2, 4);
    k.pad("plastic", s.a, -s.w / 2 + 2.5, s.w / 2 - 2.5, s.h * 0.42, s.h - 3, s.d / 2 - 4, s.d / 2 - 1.4, 1.1);
    k.box("glow", "#46c8f0", -s.w * 0.25, s.w * 0.25, s.h * 0.86, s.h * 0.88, s.d / 2 - 1.5, s.d / 2 - 1.2);
    k.rod("rubber", BLACK, [0, s.h * 0.24, s.d / 2 - 3], [0, s.h * 0.24, s.d / 2], 3.6, 3.2, 20);
    // the cable, coiled below
    for (let i = 0; i < 3; i++) k.ring("rubber", BLACK, [0, -s.h * 0.1 - i * 1.5, s.d / 2 - 3 + i * 1.6], s.w * 0.62, 0.9, { seg: 36 });
  },
  heatPump(k, s) {
    for (const x of [-1, 1]) k.box("rubber", "#3a3c3e", x * s.w * 0.32 - 4, x * s.w * 0.32 + 4, 0, 8, -s.d / 2, s.d / 2);
    k.pad("metal", s.c, -s.w / 2, s.w / 2, 8, s.h, -s.d / 2, s.d / 2 - 2, 2);
    const r = Math.min(s.h * 0.38, s.w * 0.33);
    const [cx, cy] = [-s.w * 0.13, 8 + (s.h - 8) / 2];
    k.rod("rubber", "#17191a", [cx, cy, s.d / 2 - 3], [cx, cy, s.d / 2 - 1.6], r, r, 40);
    for (let i = 0; i < 3; i++) k.beam("plastic", "#44484b", [cx, cy, s.d / 2 - 1.4], [cx + Math.cos(i * 2.1) * r * 0.9, cy + Math.sin(i * 2.1) * r * 0.9, s.d / 2 - 1.4], r * 0.4, 0.4);
    for (let i = 1; i <= 7; i++) k.ring("metal", s.a, [cx, cy, s.d / 2 - 0.6], (r * i) / 7, 0.4, { seg: 40, tubeSeg: 5 });
    for (let i = 0; i < 6; i++) k.rod("metal", s.a, [cx, cy, s.d / 2 - 0.5], [cx + Math.cos(i * 1.047) * r, cy + Math.sin(i * 1.047) * r, s.d / 2 - 0.5], 0.5, 0.5, 5);
    for (let i = 0; i < 12; i++) k.box("metal", tint(s.c, -0.25), s.w * 0.28, s.w / 2 - 6, 16 + i * ((s.h - 26) / 12), 17.6 + i * ((s.h - 26) / 12), s.d / 2 - 2.4, s.d / 2 - 1.5);
  },
  solarPanel(k, s) {
    const y0 = 12;
    const y1 = s.h;
    const [z0, z1] = [s.d / 2, -s.d / 2 + 6];
    for (const x of [-0.4, 0.4]) {
      k.beam("metal", s.a, [x * s.w, y0 - 2, z0 - 4], [x * s.w, y1 - 6, z1], 4, 4);
      k.beam("metal", s.a, [x * s.w, 0, z1], [x * s.w, y1 - 6, z1], 4, 4);
      k.beam("metal", s.a, [x * s.w, 2, z1], [x * s.w, 2, z0 - 4], 4, 4);
      k.beam("metal", s.a, [x * s.w, 0, z0 - 4], [x * s.w, y0, z0 - 4], 4, 4);
    }
    const at = (u: number, t: number, lift = 0): V3 => [-s.w / 2 + u * s.w, y0 + (y1 - y0) * t + lift, z0 + (z1 - z0) * t + lift * 0.4];
    k.panel("metal", s.a, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    const [nx, ny] = [10, 6];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) k.panel("chrome", s.c, [at(0.02 + (i * 0.96) / nx + 0.003, 0.03 + (j * 0.94) / ny + 0.004, 0.7), at(0.02 + ((i + 1) * 0.96) / nx - 0.003, 0.03 + (j * 0.94) / ny + 0.004, 0.7), at(0.02 + ((i + 1) * 0.96) / nx - 0.003, 0.03 + ((j + 1) * 0.94) / ny - 0.004, 0.7), at(0.02 + (i * 0.96) / nx + 0.003, 0.03 + ((j + 1) * 0.94) / ny - 0.004, 0.7)], { vary: 0.12 });
  },
};

/** A pitched felt roof with bargeboards, ridge running front to back. */
function gableRoof(k: Kit, s: Dim, w: number, d: number, eave: number, over: number, c: string, felt: string) {
  const rise = s.h - eave;
  for (const z of [-1, 1]) {
    const Z = z * (d / 2 - 0.9);
    const n = Math.max(1, Math.round((rise - 4) / 12));
    for (let i = 0; i < n; i++) {
      const y0 = eave + ((rise - 3) * i) / n;
      const y1 = eave + ((rise - 3) * (i + 1)) / n;
      const half = (w / 2) * (1 - (i + 0.35) / n);
      k.box("wood", c, -half, half, y0, y1 + 0.5, Z - 0.9, Z + 0.9);
    }
  }
  const slope = Math.hypot(w / 2 + over, rise);
  const ang = Math.atan2(rise, w / 2 + over);
  for (const x of [-1, 1]) {
    const cx = (x * (w / 2 + over)) / 2;
    const cy = eave + rise / 2 - 1.5;
    k.box("felt", felt, cx - slope / 2, cx + slope / 2, cy - 1, cy + 1.2, -d / 2 - over, d / 2 + over, { rot: [0, 0, -x * ang] });
    for (const z of [-1, 1]) k.beam("wood", tint(c, 0.12), [x * (w / 2 + over - 1), eave - 3, z * (d / 2 + over - 1)], [0, s.h - 4, z * (d / 2 + over - 1)], 9, 2);
  }
}

export function buildItem(p: Pick<FurniturePlacement, "id" | "widthCm" | "depthCm" | "heightCm" | "color" | "accentColor" | "params">): BuiltPart[] {
  const kind = p.params.garden;
  if (!kind || !RECIPES[kind]) return [];
  let seed = 7;
  for (let i = 0; i < p.id.length; i++) seed = (seed * 31 + p.id.charCodeAt(i)) % 100003;
  const k = new Kit(seed);
  RECIPES[kind](k, { w: p.widthCm, d: p.depthCm, h: p.heightCm, c: p.color, a: p.accentColor, seed });
  return k.build();
}
