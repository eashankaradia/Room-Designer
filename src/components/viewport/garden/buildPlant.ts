"use client";

import * as THREE from "three";
import type { GardenPlantKind } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { blobCards, hedgeCards, type Blob, type Card, type Strip } from "./foliage";
import type { Kit, V3 } from "./kit";
import type { LeafLook } from "./gardenMaterials";
import { BARK, SOIL, STEM, blades, bow, bush, climber, clump, crown, dotted, fountain, fruit, leafyTree, outside, pompom, pot, scatter, shell, spire, tassels, tint, trunk, upright, v, type Dim, type Recipe } from "./plantForms";

/**
 * The 3D models of the trees and plants in lib/garden/plants.ts, one short recipe
 * each, out of the shapes in plantForms.ts. Same frame as the other garden items
 * (cm, standing on y = 0, front towards +z); `c` and `a` are the two colours its
 * entry names. Recipes only need to come out about the right size: buildItem
 * stretches them to fit exactly.
 */

const TAU = Math.PI * 2;
const at3 = (c: Card): V3 => [c.at.x, c.at.y, c.at.z];

/** Blossom all over a tree with hardly any leaves out: the main colour is the flowers. */
const blossomTree = (k: Kit, s: Dim, size: number) => {
  const blobs = leafyTree(k, s, { clear: 0.3, blobs: 13, size: 0.4, leaf: 22, perBlob: 26, look: "small", r: s.h * 0.026 });
  k.leaves("bloom", s.c, blobCards(blobs, 150, size, s.seed + 2).map((c) => ({ ...c, light: 0.45 + c.light * 0.55 })), { hueVary: 0.02 });
  return blobs;
};

/** A leafy tree whose second colour is its fruit or flowers. */
const bearing = (s: Dim, bark = BARK): Dim => ({ ...s, a: bark });

/** A round-headed shrub covered in flowers. */
const floweringBush = (k: Kit, s: Dim, o: { leaf: number; per: number; look?: "leaf" | "small"; n: number; size: number }) => {
  const blobs = bush(k, s, o.leaf, o.per, o.look ?? "leaf");
  dotted(k, blobs, o.n, o.size, s.a, s.seed + 5, 0);
  return blobs;
};

/** Woody stems from the ground, spreading like a vase. Returns their tips. */
const vase = (k: Kit, s: Dim, n: number, color: string, r: number, spread = 0.8): V3[] => {
  const rand = mulberry32(s.seed + 3);
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + rand() * 0.5;
    const q = Math.sqrt((i + 0.5) / n) * spread;
    const tip: V3 = [(Math.cos(a) * q * s.w) / 2, s.h * (0.97 - 0.28 * q * q - rand() * 0.08), (Math.sin(a) * q * s.d) / 2];
    const mid: V3 = [tip[0] * 0.42, tip[1] * 0.52, tip[2] * 0.42];
    k.rod("wood", color, [tip[0] * 0.12, 0, tip[2] * 0.12], mid, r, r * 0.8, 6);
    k.rod("wood", color, mid, tip, r * 0.8, r * 0.35, 6);
    return tip;
  });
};

/** Spikes of small flowers on stems over a mound of leaves: foxgloves, delphiniums and the like. */
const spikes = (k: Kit, s: Dim, o: { n: number; len: number; r: number; per: number; size: number; base: number; look?: LeafLook; leaf: number }) => {
  k.leaves(o.look ?? "leaf", s.c, blobCards(crown(mulberry32(s.seed), 6, -s.h * 0.08, s.h * o.base, s.w * 0.44, s.d * 0.44, 0.5), 34, o.leaf, s.seed + 1).filter((c) => c.at.y > 1));
  const cards: Card[] = [];
  clump(k, s, { n: o.n, spread: 0.55, stem: 0.7, top: [0.76, 1], head: (tip, _i, rand) => cards.push(...spire(tip, s.h * o.len, o.r, o.per, o.size, rand)) });
  k.leaves("bloom", s.a, cards, { hueVary: 0.05 });
};

/** Flowers facing up and out on thin stems over low leaves. */
const heads = (k: Kit, s: Dim, o: { n: number; size: number; look: "daisy" | "bloom"; base: number; leaf?: number; leafLook?: LeafLook; top?: [number, number]; double?: boolean }) => {
  k.leaves(o.leafLook ?? "small", s.c, blobCards(crown(mulberry32(s.seed), 8, -s.h * 0.1, s.h * o.base, s.w * 0.46, s.d * 0.46, 0.5), 30, o.leaf ?? 11, s.seed + 1).filter((c) => c.at.y > 1));
  const cards: Card[] = [];
  clump(k, s, { n: o.n, top: o.top ?? [0.68, 1], stem: 0.35, head: (tip, _i, rand) => cards.push({ at: v(...tip), out: v((tip[0] / s.w) * 1.6 + (rand() - 0.5) * 0.5, 0.75, (tip[2] / s.d) * 1.6 + (rand() - 0.5) * 0.5 + 0.25).normalize(), size: o.size, light: 1 }) });
  k.leaves(o.look, s.a, cards, { hueVary: 0.03, loose: 0.2 });
};

/** Cup-shaped flowers, open at the top. */
const cup = (k: Kit, color: string, [x, y, z]: V3, r: number, h: number) => k.turned("felt", color, [x, y - h * 0.5, z], [[0.2, 0], [r * 0.85, h * 0.3], [r, h * 0.62], [r * 0.72, h]], 8, { vary: 0.16 });

/** One big leaf held out on a stalk: hostas, gunnera, figs, rhubarb. */
const stalked = (k: Kit, s: Dim, o: { n: number; leaf: number; ratio: number; stalk: number; stalkColor: string; r: number; inner?: number; droop?: number }) => {
  const rand = mulberry32(s.seed + 7);
  const strips: Strip[] = [];
  for (let i = 0; i < o.n; i++) {
    const q = (i + 0.5) / o.n;
    const a = i * 2.39996 + rand() * 0.4;
    const reach = (o.inner ?? 0.12) + (0.95 - (o.inner ?? 0.12)) * q;
    const y = s.h * o.stalk * (1 - 0.62 * q * q) * (0.92 + rand() * 0.12);
    const L = o.leaf * (0.8 + rand() * 0.3);
    const end = Math.max(0, reach * (s.w / 2) - L * 0.75);
    const p: V3 = [Math.cos(a) * end, y, (Math.sin(a) * end * s.d) / s.w];
    k.rod("felt", o.stalkColor, [p[0] * 0.12, 0, p[2] * 0.12], p, o.r, o.r * 0.7, 6);
    strips.push({ path: bow(p, a, L, L * 0.34 * (1 - q * 0.5), -L * (o.droop ?? 0.22) * (0.3 + q), 6), width: L * o.ratio, fold: 0.14, light: 0.72 + 0.28 * (1 - q * 0.6) });
  }
  k.strips("broad", s.c, strips);
};

/** A trunk with a head of arching fronds: palms and tree ferns. */
const palmTrunk = (k: Kit, s: Dim, h: number, r: number, mat: "wood" | "felt") => {
  const n = Math.max(5, Math.round(h / 14));
  for (let i = 0; i < n; i++) k.rod(mat, s.a, [0, (h * i) / n, 0], [0, (h * (i + 1)) / n + 1, 0], r * (1.02 - 0.1 * (i / n)), r * (1.14 - 0.1 * (i / n)), 12, { vary: 0.14 });
};

/** Clipped leaves over a shape, with a dark middle so it looks solid. */
const clipped = (k: Kit, c: string, blob: Blob, leaf: number, n: number, seed: number) => {
  k.ball("rubber", tint(c, -0.55), blob.at, [blob.r[0] * 0.72, blob.r[1] * 0.72, blob.r[2] * 0.72], 14);
  k.leaves("small", c, blobCards([{ at: blob.at, r: [blob.r[0] - leaf * 0.3, blob.r[1] - leaf * 0.3, blob.r[2] - leaf * 0.3] }], n, leaf, seed).filter((x) => x.light > 0.3));
};

/** Mixed bedding spilling out of a container whose soil is at height y. */
const bedding = (k: Kit, rx: number, rz: number, y: number, h: number, color: string, seed: number, trail = 0) => {
  const rand = mulberry32(seed);
  const blobs: Blob[] = [{ at: [0, y + h * 0.42, 0], r: [rx * 0.85, h * 0.52, rz * 0.85] }];
  const n = Math.max(7, Math.round((rx + rz) / 6));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    blobs.push({ at: [Math.cos(a) * rx * 0.72, y + h * (0.2 + rand() * 0.2), Math.sin(a) * rz * 0.72], r: [rx * 0.34, h * 0.32, rz * 0.4] });
    if (trail) blobs.push({ at: [Math.cos(a + 0.3) * rx * 0.94, y - trail * (0.2 + rand() * 0.4), Math.sin(a + 0.3) * rz * 0.94], r: [rx * 0.16, trail * 0.4, rz * 0.18] });
  }
  k.leaves("small", "#5d8a3e", blobCards(blobs, Math.round(300 / blobs.length) + 10, Math.min(10, rx * 0.5), seed + 1));
  const flowers = outside(blobs, Math.min(90, 26 + Math.round((rx * rz) / 9)), seed + 2, -0.5);
  [color, tint(color, 0.5), "#f6f2e8"].forEach((c, i) => k.leaves("bloom", c, flowers.filter((_, j) => (i === 0 ? j % 5 < 3 : j % 5 === i + 2)).map((f) => ({ ...f, size: Math.min(7, rx * 0.34), light: 0.95 })), { loose: 0.5 }));
};

/** The usual three-cane, or many-cane, support. */
const cane = (k: Kit, a: V3, b: V3) => k.rod("wood", "#c3a36a", a, b, 0.8, 0.7, 6);

export const PLANT_RECIPES: Record<GardenPlantKind, Recipe> = {
  /* ---- trees for shade and colour ---- */
  oak: (k, s) => void leafyTree(k, s, { clear: 0.28, blobs: 17, size: 0.36, leaf: 46, perBlob: 85, r: s.h * 0.042 }),
  copperBeech: (k, s) => void leafyTree(k, s, { clear: 0.2, blobs: 16, size: 0.38, leaf: 38, perBlob: 90, r: s.h * 0.032, hue: 0.02 }),
  weepingWillow(k, s) {
    const rand = mulberry32(s.seed);
    const blobs = crown(rand, 11, s.h * 0.55, s.h, s.w * 0.36, s.d * 0.36, 0.42);
    trunk(k, s.a, s.h * 0.036, s.h * 0.68, blobs);
    k.leaves("small", s.c, blobCards(blobs, 60, 32, s.seed + 1));
    const strips: Strip[] = [];
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39996;
      const r = 0.45 + 0.55 * Math.sqrt(rand());
      const from: V3 = [Math.cos(a) * r * s.w * 0.36, s.h * (0.94 - 0.28 * r * r - rand() * 0.06), Math.sin(a) * r * s.d * 0.36];
      const drop = from[1] - s.h * (0.08 + rand() * 0.24);
      // each strand is a string of leafy lengths
      const strand = bow(from, a + (rand() - 0.5) * 0.5, s.w * 0.12, 10, -drop, 10);
      for (let j = 0; j < 10; j += 2) strips.push({ path: strand.slice(j, j + 3), width: 15, light: 0.62 + 0.4 * r });
    }
    k.strips("frond", s.c, strips);
  },
  sweetgum(k, s) {
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.88, 0], s.h * 0.024, 2, 12);
    shell(k, s, { look: "maple", leaf: 34, n: 1150, y0: s.h * 0.18, radius: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.8) * (1 - 0.35 * t), deep: 0.5, hue: 0.045 });
  },
  rowan(k, s) {
    const blobs = leafyTree(k, bearing(s, "#8b8378"), { clear: 0.3, blobs: 12, size: 0.38, leaf: 30, perBlob: 85, look: "small", r: s.h * 0.018 });
    const berries = outside(blobs, 46, s.seed + 6);
    k.leaves("bloom", s.a, berries.flatMap((b, i) => pompom([b.at.x, b.at.y - 3, b.at.z], [8, 6, 8], 9, 6, s.seed + i)));
  },
  pleachedTree(k, s) {
    // a hedge on a clear stem
    const y0 = s.h * 0.42;
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.9, 0], 4.5, 2.5, 12);
    for (const t of [0.5, 0.68, 0.86]) k.rod("wood", "#c3a36a", [-s.w * 0.46, s.h * t, 0], [s.w * 0.46, s.h * t, 0], 1, 1, 6);
    k.box("rubber", tint(s.c, -0.72), -s.w / 2 + 9, s.w / 2 - 9, y0 + 9, s.h - 9, -s.d / 2 + 9, s.d / 2 - 9);
    const cards = hedgeCards(-s.w / 2 + 3, s.w / 2 - 3, s.h - y0, -s.d / 2 + 3, s.d / 2 - 3, 20, s.seed);
    k.leaves("leaf", s.c, cards.map((c) => ({ ...c, at: c.at.setY(c.at.y + y0) })));
  },

  /* ---- blossom ---- */
  cherryBlossom: (k, s) => void blossomTree(k, s, 17),
  magnolia(k, s) {
    // goblet flowers on bare branches
    const rand = mulberry32(s.seed);
    const blobs = crown(rand, 15, s.h * 0.24, s.h * 0.96, s.w * 0.46, s.d * 0.46, 0.34);
    trunk(k, s.a, s.h * 0.022, s.h * 0.55, blobs);
    const petals: Strip[] = [];
    for (const [i, c] of outside(blobs, 150, s.seed + 2, -0.7).entries()) {
      const p = at3(c);
      if (i % 2 === 0) k.rod("wood", s.a, [p[0] * 0.66, p[1] - 26, p[2] * 0.66], p, 1.1, 0.5, 4);
      for (let j = 0; j < 6; j++) petals.push({ path: bow(p, j * 1.05 + i, j % 2 ? 7.5 : 4, 7, 13 - (j % 2) * 4, 3), width: 9.5, light: 0.85 + rand() * 0.15 });
    }
    k.strips("broad", s.c, petals, { hueVary: 0.01 });
    k.leaves("leaf", "#8bab5a", outside(blobs, 90, s.seed + 5).map((c) => ({ ...c, size: 13 })));
  },
  crabApple(k, s) {
    const blobs = leafyTree(k, bearing(s), { clear: 0.3, blobs: 12, size: 0.42, leaf: 26, perBlob: 50, look: "small", r: s.h * 0.026 });
    k.leaves("bloom", s.a, outside(blobs, 150, s.seed + 3, -0.6).flatMap((c, i) => pompom(at3(c), 8, 6, 9.5, s.seed + i)), { hueVary: 0.03 });
  },
  hawthorn(k, s) {
    const blobs = leafyTree(k, bearing(s, "#776a5c"), { clear: 0.22, blobs: 14, size: 0.4, leaf: 25, perBlob: 75, look: "small", r: s.h * 0.026 });
    k.leaves("bloom", s.a, outside(blobs, 200, s.seed + 3, -0.6).flatMap((c, i) => pompom(at3(c), [9, 5, 9], 6, 7.5, s.seed + i)), { hueVary: 0.02 });
  },
  laburnum(k, s) {
    const blobs = leafyTree(k, bearing(s, "#7a7a58"), { clear: 0.36, blobs: 12, size: 0.4, leaf: 26, perBlob: 65, look: "small", r: s.h * 0.018 });
    tassels(k, s.a, outside(blobs, 95, s.seed + 3, -0.8).map(at3), 50, 6, 8, s.seed + 4);
  },

  /* ---- fruit trees ---- */
  pearTree(k, s) {
    const blobs = leafyTree(k, bearing(s), { clear: 0.28, blobs: 13, size: 0.4, leaf: 28, perBlob: 85, r: s.h * 0.022 });
    for (const c of outside(blobs, 48, s.seed + 6)) k.turned("plastic", s.a, [c.at.x, c.at.y - 9, c.at.z], [[0.2, 0], [3.6, 2.4], [3.4, 5], [1.5, 8.6], [0.2, 10]], 9, { vary: 0.14 });
  },
  plumTree(k, s) {
    const blobs = leafyTree(k, bearing(s), { clear: 0.32, blobs: 12, size: 0.42, leaf: 28, perBlob: 85, r: s.h * 0.025 });
    fruit(k, blobs, 80, [3, 3.7, 3], s.a, s.seed + 6);
  },
  cherryTree(k, s) {
    const blobs = leafyTree(k, bearing(s, "#6b4238"), { clear: 0.32, blobs: 12, size: 0.42, leaf: 28, perBlob: 80, r: s.h * 0.025 });
    for (const c of outside(blobs, 60, s.seed + 6)) for (const q of [-1.7, 1.7]) k.ball("plastic", s.a, [c.at.x + q, c.at.y - 4 - q, c.at.z + q * 0.4], 2.3, 7, { vary: 0.16 });
  },
  figTree(k, s) {
    const rand = mulberry32(s.seed);
    const blobs = crown(rand, 13, s.h * 0.2, s.h * 0.95, s.w * 0.44, s.d * 0.44, 0.36);
    trunk(k, "#9a9184", s.h * 0.026, s.h * 0.5, blobs);
    const leaves = outside(blobs, 300, s.seed + 2);
    k.strips("broad", s.c, leaves.map((c) => ({ path: bow(at3(c), Math.atan2(c.out.z, c.out.x) + (rand() - 0.5), 25, 5, -7, 3), width: 24, fold: 0.12, light: 0.45 + 0.55 * c.light * (0.6 + 0.4 * (c.at.y / s.h)) })));
    k.leaves("leaf", tint(s.c, -0.15), blobCards(blobs, 34, 30, s.seed + 1));
    fruit(k, blobs, 26, [2.8, 3.4, 2.8], s.a, s.seed + 6);
  },
  lemonTree(k, s) {
    const y = pot(k, "#b5653d", s.w * 0.24, s.h * 0.22);
    const rand = mulberry32(s.seed);
    const blobs = crown(rand, 8, s.h * 0.46, s.h, s.w * 0.44, s.d * 0.44, 0.48);
    k.rod("wood", BARK, [0, y, 0], [1, s.h * 0.6, 0], 2, 1.6, 9);
    for (const b of blobs.slice(1)) k.rod("wood", BARK, [1, s.h * 0.52, 0], b.at, 0.9, 0.4, 5);
    k.leaves("leaf", s.c, blobCards(blobs, 60, 14, s.seed + 1));
    fruit(k, blobs, 24, s.a.toLowerCase() === "#ee8a28" ? 3.4 : [2.8, 3.7, 2.8], s.a, s.seed + 5);
  },
  espalierApple(k, s) {
    const back = -s.d / 2;
    const z = back + 9;
    k.rod("wood", BARK, [0, 0, z], [0, s.h * 0.9, z], 3.4, 1.8, 10);
    const blobs: Blob[] = [];
    for (const t of [0.3, 0.6, 0.9]) {
      k.rod("metal", "#8b8f91", [-s.w / 2, s.h * t, back + 2], [s.w / 2, s.h * t, back + 2], 0.25, 0.25, 4);
      for (const x of [-1, 1]) {
        k.rod("wood", BARK, [0, s.h * t - 5, z], [x * s.w * 0.47, s.h * t, z], 2, 0.8, 7);
        for (let i = 0; i < 6; i++) blobs.push({ at: [x * s.w * (0.05 + i * 0.081), s.h * t + 4, z + 1], r: [12, 11, 8] });
      }
    }
    k.leaves("leaf", s.c, blobCards(blobs, 22, 13, s.seed + 1).filter((c) => c.at.z > back + 2));
    for (const c of outside(blobs, 40, s.seed + 3).filter((x) => x.out.z > 0)) k.ball("plastic", s.a, [c.at.x, c.at.y - 3, c.at.z + 1], 3.6, 9, { vary: 0.18 });
  },

  /* ---- evergreen ---- */
  scotsPine(k, s) {
    // a tall bare trunk, orange higher up, under flat clouds of needles
    const rand = mulberry32(s.seed);
    const lean: V3 = [s.w * 0.04, s.h * 0.86, -s.w * 0.03];
    k.rod("wood", tint(s.a, -0.35), [0, 0, 0], [lean[0] * 0.4, s.h * 0.4, lean[2] * 0.4], s.h * 0.03, s.h * 0.024, 12);
    k.rod("wood", s.a, [lean[0] * 0.4, s.h * 0.39, lean[2] * 0.4], lean, s.h * 0.024, s.h * 0.011, 12);
    const blobs: Blob[] = [{ at: [lean[0], s.h * 0.9, lean[2]], r: [s.w * 0.24, s.h * 0.085, s.d * 0.24] }];
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + rand() * 0.4;
      const t = i / 9;
      const r = 0.26 + 0.1 * rand() + 0.04 * (1 - t);
      const y = s.h * (0.54 + 0.3 * t);
      const b: Blob = { at: [Math.cos(a) * s.w * r, y, Math.sin(a) * s.d * r], r: [s.w * 0.17, s.h * 0.055, s.d * 0.17] };
      k.rod("wood", s.a, [lean[0] * t, y - s.h * 0.05, lean[2] * t], [b.at[0], y - 6, b.at[2]], 4, 1.6, 7);
      blobs.push(b);
    }
    k.leaves("needle", s.c, blobCards(blobs, 105, 32, s.seed + 1));
  },
  blueSpruce(k, s) {
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.95, 0], s.w * 0.035, 1, 10);
    // whorls of branches: the outline steps in and out
    shell(k, s, { look: "needle", leaf: s.w * 0.15, n: 1700, radius: (t) => Math.max(0.03, (1 - t) * (0.74 + 0.26 * ((1 - ((t * 9) % 1)) ** 1.4))), deep: 0.45, lift: 0.5 });
  },
  italianCypress(k, s) {
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.5, 0], 4, 2, 10);
    k.turned("rubber", tint(s.c, -0.72), [0, s.h * 0.06, 0], [[1, 0], [s.w * 0.33, s.h * 0.12], [s.w * 0.33, s.h * 0.45], [1, s.h * 0.86]], 14);
    shell(k, s, { look: "needle", leaf: 21, n: 1300, y0: s.h * 0.03, radius: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + Math.pow(t, 0.8) * 0.86)), 0.62), deep: 0.2, lift: 0.8 });
  },
  hollyTree(k, s) {
    k.rod("wood", "#8a8378", [0, 0, 0], [0, s.h * 0.8, 0], 4, 1.5, 10);
    const outline = (t: number) => Math.pow(1 - t, 0.62) * (0.86 + 0.14 * Math.sin(t * 40)) * Math.min(1, 0.6 + t * 4);
    shell(k, s, { look: "leaf", leaf: 21, n: 1350, y0: s.h * 0.05, radius: outline, deep: 0.35 });
    const rand = mulberry32(s.seed + 4);
    for (let i = 0; i < 90; i++) {
      const t = rand() * 0.88;
      const a = rand() * TAU;
      const R = outline(t) * 0.97;
      for (let j = 0; j < 2; j++) k.ball("plastic", s.a, [(Math.cos(a) * R * s.w) / 2 + j * 2.4, s.h * (0.07 + t * 0.9) - j * 1.6, (Math.sin(a) * R * s.d) / 2], 1.7, 6);
    }
  },
  oliveTree(k, s) {
    const rand = mulberry32(s.seed);
    const blobs = crown(rand, 14, s.h * 0.4, s.h, s.w * 0.45, s.d * 0.45, 0.34);
    // an old, twisted trunk
    let p: V3 = [0, 0, 0];
    for (let i = 1; i <= 6; i++) {
      const q: V3 = [Math.sin(i * 1.7) * 6, (s.h * 0.55 * i) / 6, Math.cos(i * 2.3) * 5];
      k.rod("wood", s.a, p, q, 11 - i * 0.9, 10 - i * 0.9, 9);
      p = q;
    }
    for (const b of blobs.slice(1)) k.rod("wood", s.a, [p[0], p[1] * k.between(0.8, 1), p[2]], b.at, 3, 0.8, 6);
    k.leaves("small", s.c, blobCards(blobs, 75, 21, s.seed + 1), { hueVary: 0.02 });
  },
  eucalyptus(k, s) {
    const blobs = leafyTree(k, s, { clear: 0.34, blobs: 15, size: 0.3, leaf: 32, perBlob: 58, look: "small", r: s.h * 0.018, hue: 0.02 });
    void blobs;
  },
  bayTree(k, s) {
    const y = pot(k, s.a, s.w * 0.34, s.h * 0.24);
    k.rod("wood", BARK, [0, y - 2, 0], [0, s.h * 0.74, 0], 1.7, 1.4, 9);
    clipped(k, s.c, { at: [0, s.h - s.w / 2, 0], r: [s.w / 2, s.w / 2, s.d / 2] }, 9, 1100, s.seed);
  },

  /* ---- exotic ---- */
  fanPalm(k, s) {
    const top = s.h * 0.7;
    palmTrunk(k, s, top, s.h * 0.036, "felt");
    const rand = mulberry32(s.seed);
    const strips: Strip[] = [];
    for (let i = 0; i < 34; i++) {
      const q = (i + 0.5) / 34;
      const a = i * 2.39996;
      const reach = (0.1 + 0.42 * Math.sqrt(q)) * (s.w / 2);
      const p: V3 = [Math.cos(a) * reach, top + s.h * (0.2 - 0.3 * q), Math.sin(a) * reach];
      k.rod("felt", tint(s.c, 0.1), [0, top - 4, 0], p, 1, 0.8, 5);
      const L = s.w * 0.36 * (0.9 + rand() * 0.2);
      strips.push({ path: bow(p, a, L * (0.6 + 0.4 * q), L * 0.35, L * (0.72 - 1.35 * q), 4), width: L * 1.25, fold: 0.16, light: 1 - 0.35 * q });
    }
    k.strips("fan", s.c, strips);
  },
  datePalm(k, s) {
    const top = s.h * 0.56;
    palmTrunk(k, s, top, s.h * 0.05, "wood");
    k.ball("wood", tint(s.a, 0.12), [0, top, 0], [s.h * 0.066, s.h * 0.06, s.h * 0.066], 12);
    fountain(k, s, { look: "frond", at: [0, top + 4, 0], n: 62, reach: [0.42, 1], lift: [s.h * 0.5, s.h * 0.2], end: [s.h * 0.42, -s.h * 0.2], width: 42, fold: 0.26, segs: 8 });
  },
  treeFern(k, s) {
    const top = s.h * 0.62;
    palmTrunk(k, s, top, s.h * 0.055, "felt");
    fountain(k, s, { look: "frond", at: [0, top, 0], n: 34, reach: [0.55, 1], lift: [s.h * 0.62, s.h * 0.4], end: [s.h * 0.3, -s.h * 0.08], width: 46, fold: 0.1, segs: 8, hue: 0.04 });
    // young fronds, still curled
    for (let i = 0; i < 4; i++) k.ring("felt", "#7a5a34", [Math.cos(i * 1.6) * 8, top + 22, Math.sin(i * 1.6) * 8], 3.4, 1.3, { seg: 12, tubeSeg: 5, rot: [0, i * 1.6, 0] });
  },
  bananaPlant(k, s) {
    const rand = mulberry32(s.seed);
    const strips: Strip[] = [];
    [[0, 0, 1], [s.w * 0.13, s.d * 0.08, 0.76], [-s.w * 0.11, s.d * 0.1, 0.62]].forEach(([x, z, size], j) => {
      const top = s.h * 0.5 * size;
      k.rod("felt", s.a, [x, 0, z], [x, top, z], 8 * size, 5 * size, 12);
      const n = j ? 6 : 9;
      for (let i = 0; i < n; i++) {
        const q = (i + 0.5) / n;
        const a = i * 2.39996 + j * 1.2;
        const L = s.w * 0.44 * size * (0.9 + rand() * 0.15);
        strips.push({ path: bow([x, top - 4, z], a, L * (0.4 + 0.6 * q), s.h * 0.5 * size, s.h * size * (0.5 - 0.42 * q), 8), width: 40 * size, fold: 0.2, light: 0.78 + rand() * 0.22 });
      }
    });
    k.strips("broad", s.c, strips);
  },
  bamboo(k, s) {
    const rand = mulberry32(s.seed);
    const blobs: Blob[] = [];
    scatter(rand, 30, s.w * 0.42, s.d * 0.42, true).forEach(([x, z], i) => {
      const h = s.h * (i === 0 ? 0.97 : 0.7 + rand() * 0.26);
      const tip: V3 = [x * 1.8, h, z * 1.8];
      const mid: V3 = [x * 1.15, h * 0.55, z * 1.15];
      const r = 1.1 + rand() * 0.6;
      k.rod("plastic", s.a, [x, 0, z], mid, r, r * 0.8, 7, { vary: 0.14 });
      k.rod("plastic", s.a, mid, tip, r * 0.8, r * 0.3, 7, { vary: 0.14 });
      for (let y = 24; y < h * 0.55; y += 26) k.rod("plastic", tint(s.a, -0.3), [x * (1 + (0.15 * y) / (h * 0.55)), y, z * (1 + (0.15 * y) / (h * 0.55))], [x * (1 + (0.15 * y) / (h * 0.55)), y + 0.9, z * (1 + (0.15 * y) / (h * 0.55))], r * 1.25, r * 1.25, 7);
      for (const t of [0.42, 0.6, 0.78, 0.93]) blobs.push({ at: [x * (1 + 0.8 * t), h * t, z * (1 + 0.8 * t)], r: [19, 24, 19] });
    });
    k.leaves("leaf", s.c, blobCards(blobs, 8, 21, s.seed + 1), { hueVary: 0.04 });
  },
  monkeyPuzzle(k, s) {
    k.rod("wood", s.a, [0, 0, 0], [0, s.h * 0.95, 0], s.h * 0.028, s.h * 0.008, 12);
    const rand = mulberry32(s.seed);
    const cards: Card[] = [];
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const a = i * 2.39996;
      const y = s.h * (0.32 + 0.62 * t);
      const reach = (s.w / 2) * (1 - 0.72 * Math.pow(t, 1.6)) * (0.85 + rand() * 0.15);
      const path = bow([0, y, 0], a, reach, -s.h * 0.03, s.h * 0.05, 6);
      for (let j = 1; j <= 6; j++) {
        k.rod("felt", tint(s.c, -0.25), [path[j - 1].x, path[j - 1].y, path[j - 1].z], [path[j].x, path[j].y, path[j].z], 3.6, 3.4, 6);
        for (let m = 0; m < 4; m++) {
          const p = path[j - 1].clone().lerp(path[j], rand());
          const out = v(rand() - 0.5, rand() - 0.2, rand() - 0.5).normalize();
          cards.push({ at: p.addScaledVector(out, 3), out, size: 17, light: 0.55 + (0.45 * j) / 6 });
        }
      }
    }
    k.leaves("needle", s.c, cards);
  },
  cordyline(k, s) {
    const heads: [V3, number][] = [[[0, s.h * 0.58, 0], 1], [[s.w * 0.17, s.h * 0.42, s.d * 0.08], 0.75]];
    heads.forEach(([p, size], i) => {
      k.rod("wood", s.a, i ? [0, s.h * 0.2, 0] : [0, 0, 0], p, 4.4 * size, 3.4 * size, 10);
      fountain(k, { ...s, w: s.w * 0.92 * size, d: s.d * 0.92 * size, seed: s.seed + i }, { look: "strap", at: p, n: 75, reach: [0.2, 0.9], lift: [s.h * 0.3 * size, s.h * 0.18], end: [s.h * 0.4 * size, -s.h * 0.2 * size], width: 5, fold: 0.2, segs: 5, hue: 0.04 });
    });
  },
  yucca(k, s) {
    fountain(k, s, { look: "strap", at: [0, 4, 0], n: 85, reach: [0.2, 1], lift: [s.h * 0.24, s.h * 0.08], end: [s.h * 0.44, s.h * 0.1], width: 7, fold: 0.25, segs: 4 });
    k.rod("felt", "#8d9a6a", [0, 0, 0], [0, s.h * 0.97, 0], 1.8, 0.8, 8);
    const rand = mulberry32(s.seed + 2);
    k.leaves("bloom", s.a, spire([0, s.h, 0], s.h * 0.46, s.w * 0.15, 170, 10, rand).map((c) => ({ ...c, at: c.at.multiplyScalar(1).add(v((rand() - 0.5) * 8, 0, (rand() - 0.5) * 8)) })));
  },
  agave(k, s) {
    const rand = mulberry32(s.seed);
    const strips: Strip[] = [];
    for (let i = 0; i < 44; i++) {
      const q = (i + 0.5) / 44;
      const a = i * 2.39996;
      const L = (s.w / 2) * (0.25 + 0.75 * q);
      const path = bow([0, 2 + (1 - q) * 6, 0], a, L, s.h * 0.1, s.h * (0.95 - 0.78 * q), 5);
      strips.push({ path, width: s.w * 0.15, fold: 0.3, light: 0.75 + rand() * 0.25 });
      const [p, tip] = [path[4], path[5]];
      const d = tip.clone().sub(p).normalize();
      k.rod("wood", s.a, [tip.x - d.x * 2, tip.y - d.y * 2, tip.z - d.z * 2], [tip.x + d.x * 2.5, tip.y + d.y * 2.5, tip.z + d.z * 2.5], 0.6, 0.1, 4);
    }
    k.strips("strap", s.c, strips, { hueVary: 0.015 });
  },

  /* ---- shrubs ---- */
  roseBush(k, s) {
    const blobs = bush(k, s, 14, 60, "leaf");
    const cards = outside(blobs, 60, s.seed + 5, -0.2).flatMap((c, i) => pompom([c.at.x + c.out.x * 2, c.at.y + c.out.y * 2, c.at.z + c.out.z * 2], 4.6, 7, 8, s.seed + i));
    k.leaves("bloom", s.a, cards, { hueVary: 0.03 });
  },
  standardRose(k, s) {
    k.rod("wood", "#6f7a4a", [0, 0, 0], [0, s.h * 0.72, 0], 1.6, 1.3, 8);
    k.rod("wood", "#c3a36a", [3, 0, -1], [3, s.h * 0.72, -1], 1.1, 1.1, 8);
    const blobs = crown(mulberry32(s.seed), 7, s.h - s.w * 0.86, s.h * 0.98, s.w * 0.46, s.d * 0.46, 0.5);
    k.leaves("leaf", s.c, blobCards(blobs, 45, 12, s.seed + 1));
    k.leaves("bloom", s.a, outside(blobs, 40, s.seed + 5, -0.5).flatMap((c, i) => pompom([c.at.x, c.at.y, c.at.z], 4.4, 7, 8, s.seed + i)), { hueVary: 0.03 });
  },
  rhododendron(k, s) {
    const blobs = bush(k, s, 23, 60, "leaf");
    k.leaves("bloom", s.a, outside(blobs, 85, s.seed + 5, -0.3).flatMap((c, i) => pompom([c.at.x, c.at.y + 1, c.at.z], [9, 7, 9], 11, 9, s.seed + i)), { hueVary: 0.04 });
  },
  camellia: (k, s) => void floweringBush(k, s, { leaf: 18, per: 95, n: 95, size: 12 }),
  buddleia(k, s) {
    const tips = vase(k, s, 30, "#8b7a62", 1.7, 0.9);
    const blobs: Blob[] = tips.flatMap((t): Blob[] => [0.45, 0.65, 0.84].map((q) => ({ at: [t[0] * q, t[1] * q, t[2] * q], r: [21, 19, 21] })));
    k.leaves("leaf", s.c, blobCards(blobs, 12, 22, s.seed + 1));
    const rand = mulberry32(s.seed + 6);
    const strips = tips.flatMap((t) => {
      const a = Math.atan2(t[2], t[0]);
      const path = bow([t[0] * 0.86, t[1] * 0.9, t[2] * 0.86], a, 30, 14, s.h * 0.05, 12);
      return path.flatMap((p, i): Card[] => Array.from({ length: 3 }, () => {
        const out = v(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
        return { at: p.clone().addScaledVector(out, 4.6 * (1 - i / 15)), out, size: 8 - i * 0.3, light: 0.9 };
      }));
    });
    k.leaves("bloom", s.a, strips, { hueVary: 0.05 });
  },
  lilac(k, s) {
    const blobs = bush(k, s, 24, 75, "leaf");
    const rand = mulberry32(s.seed + 6);
    k.leaves("bloom", s.a, outside(blobs, 75, s.seed + 5, -0.1).flatMap((c) => spire([c.at.x + c.out.x * 6, c.at.y + 16, c.at.z + c.out.z * 6], 24, 7, 17, 8, rand)), { hueVary: 0.04 });
  },
  ceanothus(k, s) {
    const blobs = bush(k, s, 15, 85, "small");
    k.leaves("bloom", s.a, outside(blobs, 170, s.seed + 5, -0.4).flatMap((c, i) => pompom(at3(c), [5, 6.5, 5], 7, 6.5, s.seed + i)), { hueVary: 0.03 });
  },
  forsythia(k, s) {
    const tips = vase(k, s, 34, "#a08a58", 1.1, 0.95);
    const rand = mulberry32(s.seed + 6);
    const cards = tips.flatMap((t) => Array.from({ length: 24 }, (_, i): Card => {
      const q = 0.3 + (0.7 * i) / 23;
      const [bx, by] = q < 0.52 ? [0.12 + (0.3 * q) / 0.52, q] : [0.42 + (0.58 * (q - 0.52)) / 0.48, q];
      const out = v(rand() - 0.5, rand() - 0.3, rand() - 0.5).normalize();
      return { at: v(t[0] * bx, t[1] * by, t[2] * bx).addScaledVector(out, 4), out, size: 8.5, light: 0.8 + rand() * 0.2 };
    }));
    k.leaves("bloom", s.a, cards, { hueVary: 0.02 });
    k.leaves("small", s.c, tips.map((t) => ({ at: v(t[0] * 0.7, t[1] * 0.72, t[2] * 0.7), out: v(t[0], 40, t[2]).normalize(), size: 15, light: 0.8 })));
  },
  photinia(k, s) {
    const blobs = bush(k, s, 20, 85, "leaf");
    k.leaves("leaf", s.a, outside(blobs, 190, s.seed + 5, 0.05).map((c) => ({ ...c, at: c.at.clone().addScaledVector(c.out, 6), size: 17, light: 0.9 })), { hueVary: 0.04 });
  },
  fuchsia(k, s) {
    const blobs = bush(k, s, 12, 75, "small");
    // hanging bells: bright sepals over a purple skirt
    const skirt = s.a.toLowerCase() === "#cf2f63" ? "#5d3a9a" : tint(s.a, 0.4);
    for (const c of outside(blobs, 100, s.seed + 5, -0.7)) {
      const [x, y, z] = [c.at.x + c.out.x * 3, c.at.y - 1, c.at.z + c.out.z * 3];
      k.turned("felt", skirt, [x, y - 5.4, z], [[1.5, 0], [1.2, 1.8], [0.3, 3]], 6);
      k.turned("felt", s.a, [x, y - 3.4, z], [[2.2, 0], [0.8, 1], [0.6, 4]], 6);
    }
  },
  dogwood(k, s) {
    const tips = vase(k, s, 44, s.a, 1.1, 0.92);
    const blobs = tips.flatMap((t): Blob[] => [0.8, 0.98].map((q) => ({ at: [t[0] * q, t[1] * q, t[2] * q], r: [13, 12, 13] })));
    k.leaves("leaf", s.c, blobCards(blobs, 6, 16, s.seed + 1));
  },

  /* ---- clipped ---- */
  topiaryCone(k, s) {
    const y = pot(k, s.a, s.w * 0.36, s.h * 0.27);
    k.turned("rubber", tint(s.c, -0.7), [0, y, 0], [[s.w * 0.36, 0], [0.5, (s.h - y) * 0.88]], 18);
    shell(k, s, { look: "small", leaf: 9, n: 1300, y0: y - 2, radius: (t) => Math.max(0.02, 0.98 - t * 0.98), deep: 0.12 });
  },
  topiarySpiral(k, s) {
    const y = pot(k, s.a, s.w * 0.34, s.h * 0.22);
    k.rod("wood", BARK, [0, y, 0], [0, s.h * 0.94, 0], 1.6, 0.8, 8);
    const blobs: Blob[] = [];
    const turns = 4;
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const R = (1 - t) * s.w * 0.33 + 1.5;
      const r = (1 - t) * s.w * 0.17 + 3;
      blobs.push({ at: [Math.cos(t * turns * TAU) * R, y + 6 + t * (s.h - y - 10), Math.sin(t * turns * TAU) * R], r: [r, r * 0.8, r] });
    }
    for (const b of blobs) k.ball("rubber", tint(s.c, -0.6), b.at, [b.r[0] * 0.8, b.r[1] * 0.8, b.r[2] * 0.8], 8);
    k.leaves("small", s.c, blobs.flatMap((b, i) => blobCards([b], 24, 7.5, s.seed + i).map((c) => ({ ...c, light: Math.min(1, c.light + 0.15) }))));
  },
  cloudTree(k, s) {
    const rand = mulberry32(s.seed);
    let p: V3 = [0, 0, 0];
    const bends: V3[] = [];
    for (let i = 1; i <= 5; i++) {
      const q: V3 = [Math.sin(i * 1.9) * s.w * 0.1, (s.h * 0.82 * i) / 5, Math.cos(i * 1.4) * s.d * 0.07];
      k.rod("wood", s.a, p, q, 6.2 - i * 0.8, 5.6 - i * 0.8, 9);
      bends.push((p = q));
    }
    clipped(k, s.c, { at: [p[0], s.h * 0.9, p[2]], r: [s.w * 0.2, s.h * 0.1, s.d * 0.2] }, 10, 900, s.seed);
    for (let i = 0; i < 7; i++) {
      const from = bends[1 + (i % 3)];
      const a = i * 2.4;
      const r = s.w * (0.13 + rand() * 0.05) * (i < 3 ? 1.15 : 1);
      const at: V3 = [Math.cos(a) * s.w * 0.33, from[1] + s.h * 0.07, Math.sin(a) * s.d * 0.33];
      k.rod("wood", s.a, from, [at[0], at[1] - r * 0.3, at[2]], 2.2, 1.2, 7);
      clipped(k, s.c, { at, r: [r, r * 0.55, r] }, 10, 620, s.seed + i);
    }
  },
  lowHedge(k, s) {
    k.box("rubber", tint(s.c, -0.55), -s.w / 2 + 6, s.w / 2 - 6, 0, s.h - 6, -s.d / 2 + 6, s.d / 2 - 6);
    for (const i of [0, 1]) k.leaves("small", s.c, hedgeCards(-s.w / 2 + 1.5 + i, s.w / 2 - 1.5 - i, s.h - 1 - i, -s.d / 2 + 1.5 + i, s.d / 2 - 1.5 - i, 11, s.seed + i));
  },

  /* ---- flowers ---- */
  tulips(k, s) {
    blades(k, s, { n: 80, h: s.h * 0.62, width: 5.5, arch: 0.3 });
    clump(k, s, { n: 48, top: [0.78, 0.95], stem: 0.45, head: (tip) => cup(k, s.a, tip, 2.7, 6.4) });
  },
  daffodils(k, s) {
    blades(k, s, { n: 110, h: s.h * 0.85, width: 1.9, arch: 0.2 });
    const petals: Card[] = [];
    clump(k, s, {
      n: 44, top: [0.74, 0.97], stem: 0.35,
      head: (tip, i, rand) => {
        const a = i * 2.4;
        const out = v(Math.cos(a), 0.25, Math.sin(a) + 0.5).normalize();
        petals.push({ at: v(...tip), out, size: 8.5, light: 1 });
        const e = 2.8 + rand();
        k.rod("felt", s.a.toLowerCase() === "#f5cf2c" ? "#ee9c1c" : "#f1c232", tip, [tip[0] + out.x * e, tip[1] + out.y * e, tip[2] + out.z * e], 0.9, 1.5, 8, { open: true });
      },
    });
    k.leaves("bloom", s.a, petals, { loose: 0.05, hueVary: 0.02 });
  },
  bluebells(k, s) {
    blades(k, s, { n: 130, h: s.h * 0.7, width: 1.9, arch: 0.5 });
    const cards: Card[] = [];
    clump(k, s, { n: 46, top: [0.72, 1], stem: 0.3, head: (tip, i) => {
      for (let j = 0; j < 6; j++) cards.push({ at: v(tip[0] + Math.cos(i) * (3 - j * 0.35), tip[1] - j * 1.9, tip[2] + Math.sin(i) * (3 - j * 0.35)), out: v(Math.cos(i), -0.4, Math.sin(i)).normalize(), size: 3.6, light: 0.95 });
    } });
    k.leaves("bloom", s.a, cards, { hueVary: 0.03 });
  },
  irises(k, s) {
    blades(k, s, { n: 70, h: s.h * 0.78, width: 4, arch: 0.12 });
    const falls: Strip[] = [];
    clump(k, s, { n: 22, top: [0.7, 0.95], stem: 0.6, head: (tip, i, rand) => {
      const c = new THREE.Color(s.a);
      for (let j = 0; j < 3; j++) {
        const a = i + (j / 3) * TAU;
        falls.push({ path: bow(tip, a, 6.5, 5, -5, 5), width: 5.6, light: 0.95, color: c }); // petals that hang
        falls.push({ path: bow(tip, a + 1.05, 2.4, 6, 7 + rand(), 5), width: 5, light: 1, color: c.clone().lerp(new THREE.Color("#ffffff"), 0.25) }); // and that stand
      }
      k.ball("felt", "#efc23a", [tip[0], tip[1] + 0.6, tip[2]], 1, 5);
    } });
    k.strips("broad", s.a, falls, { hueVary: 0.02 });
  },
  alliums(k, s) {
    blades(k, s, { n: 60, h: s.h * 0.36, width: 3.4, arch: 0.6 });
    const cards: Card[] = [];
    clump(k, s, { n: 17, top: [0.62, 0.93], stem: 0.6, spread: 0.7, head: (tip, i, rand) => cards.push(...pompom(tip, 5.5 + rand() * 2, 52, 3.6, s.seed + i)) });
    k.leaves("bloom", s.a, cards, { hueVary: 0.04 });
  },
  peonies(k, s) {
    const blobs = bush(k, { ...s, h: s.h * 0.86 }, 17, 60, "leaf");
    k.leaves("bloom", s.a, outside(blobs, 24, s.seed + 5, 0).flatMap((c, i) => pompom([c.at.x, c.at.y + 5, c.at.z], [7, 6, 7], 20, 8.5, s.seed + i)), { hueVary: 0.025 });
  },
  foxgloves: (k, s) => spikes(k, s, { n: 15, len: 0.46, r: 5, per: 42, size: 6.5, base: 0.3, leaf: 21 }),
  delphiniums: (k, s) => spikes(k, s, { n: 16, len: 0.44, r: 5.2, per: 60, size: 6.5, base: 0.42, look: "maple", leaf: 20 }),
  lupins: (k, s) => spikes(k, s, { n: 19, len: 0.4, r: 4.6, per: 48, size: 5.4, base: 0.5, look: "maple", leaf: 17 }),
  hollyhocks(k, s) {
    k.leaves("leaf", s.c, blobCards(crown(mulberry32(s.seed), 6, -5, s.h * 0.24, s.w * 0.44, s.d * 0.44, 0.5), 32, 21, s.seed + 1).filter((c) => c.at.y > 1));
    const cards: Card[] = [];
    const leaves: Card[] = [];
    clump(k, s, { n: 9, spread: 0.6, stem: 1.1, top: [0.74, 1], head: (tip, i, rand) => {
      const len = tip[1] * 0.6;
      for (let j = 0; j < 17; j++) {
        const t = j / 16;
        const a = j * 2.4 + i;
        const out = v(Math.cos(a), 0.2, Math.sin(a) + 0.3).normalize();
        cards.push({ at: v(tip[0], tip[1] - len * (1 - t), tip[2]).addScaledVector(out, 4.2 * (1 - t * 0.6)), out, size: 11 * (1 - 0.6 * t), light: 0.9 + rand() * 0.1 });
        if (j % 3 === 0) leaves.push({ at: v(tip[0], tip[1] - len * (1.35 - t * 0.7), tip[2]).addScaledVector(out, -5), out, size: 15 * (1 - t * 0.4), light: 0.8 });
      }
    } });
    k.leaves("leaf", s.c, leaves);
    k.leaves("bloom", s.a, cards, { loose: 0.35, hueVary: 0.04 });
  },
  agapanthus(k, s) {
    blades(k, s, { n: 110, h: s.h * 0.56, width: 3.2, arch: 0.8 });
    const cards: Card[] = [];
    clump(k, s, { n: 19, spread: 0.5, top: [0.74, 0.94], stem: 0.7, head: (tip, i) => cards.push(...pompom(tip, [7.5, 6, 7.5], 34, 5, s.seed + i).filter((c) => c.at.y > tip[1] - 3)) });
    k.leaves("bloom", s.a, cards, { hueVary: 0.03 });
  },
  daisies: (k, s) => heads(k, s, { n: 85, size: 8, look: "daisy", base: 0.6 }),
  coneflowers: (k, s) => heads(k, s, { n: 42, size: 11.5, look: "daisy", base: 0.6, leaf: 15, leafLook: "leaf" }),
  poppies(k, s) {
    k.leaves("small", s.c, blobCards(crown(mulberry32(s.seed), 8, -5, s.h * 0.5, s.w * 0.45, s.d * 0.45, 0.5), 26, 13, s.seed + 1).filter((c) => c.at.y > 1));
    clump(k, s, { n: 40, top: [0.62, 0.96], stem: 0.3, head: (tip, _i, rand) => {
      const r = 3.6 + rand() * 1.4;
      k.turned("felt", s.a, [tip[0], tip[1] - 1, tip[2]], [[0.3, 0], [r * 0.7, 1], [r, 3.6]], 10, { vary: 0.14, rot: [(rand() - 0.5) * 0.7, 0, (rand() - 0.5) * 0.7] });
      k.ball("felt", "#25241f", [tip[0], tip[1] + 0.8, tip[2]], 1.1, 6);
    } });
  },
  dahlias(k, s) {
    const blobs = bush(k, { ...s, h: s.h * 0.82 }, 16, 62, "leaf");
    outside(blobs, 32, s.seed + 5, -0.1).forEach((c, i) => {
      const at: V3 = [c.at.x + c.out.x * 7, c.at.y + 9, c.at.z + c.out.z * 7];
      k.rod("felt", STEM, [c.at.x * 0.8, c.at.y - 10, c.at.z * 0.8], at, 0.5, 0.4, 4);
      k.leaves("bloom", s.a, pompom(at, [6, 5, 6], 18, 7, s.seed + i), { hueVary: 0.02 });
    });
  },
  sunflowers(k, s) {
    const rand = mulberry32(s.seed);
    const n = Math.max(3, Math.round(s.w / 22));
    const petals: Card[] = [];
    const leaves: Strip[] = [];
    for (let i = 0; i < n; i++) {
      const x = -s.w / 2 + 14 + ((s.w - 28) * i) / (n - 1);
      const z = (rand() - 0.5) * s.d * 0.4;
      const top = s.h * (i === 1 ? 0.93 : 0.7 + rand() * 0.2);
      k.rod("felt", STEM, [x, 0, z], [x, top, z], 1.6, 1.1, 8);
      const out = v((rand() - 0.5) * 0.6, 0.3, 1).normalize();
      const at = v(x, top + 2, z + 3);
      petals.push({ at, out, size: 27, light: 1 }, { at: at.clone().addScaledVector(out, -0.8), out, size: 25, light: 0.9 });
      const eye = at.clone().addScaledVector(out, 0.6);
      k.rod("felt", "#4a2e18", [at.x - out.x, at.y - out.y, at.z - out.z], [eye.x, eye.y, eye.z], 5, 4.6, 16);
      for (let j = 0; j < 8; j++) leaves.push({ path: bow([x, top * (0.16 + j * 0.1), z], j * 2.4 + i, 23 - j, 8, -7, 5), width: 17 - j * 0.7, fold: 0.12, light: 0.7 + j * 0.035 });
    }
    k.strips("broad", s.c, leaves);
    k.leaves("daisy", s.a, petals, { loose: 0.02, hueVary: 0.02 });
  },
  sedum(k, s) {
    const blobs = bush(k, { ...s, h: s.h * 0.8 }, 9, 60, "leaf");
    void blobs;
    const cards: Card[] = [];
    clump(k, s, { n: 22, top: [0.84, 0.97], stem: 0.6, head: (tip, i) => cards.push(...pompom([tip[0], tip[1], tip[2]], [5.5, 1.8, 5.5], 24, 3.8, s.seed + i)) });
    k.leaves("bloom", s.a, cards, { hueVary: 0.03 });
  },
  wildflowers(k, s) {
    const rand = mulberry32(s.seed);
    const n = Math.min(420, Math.round((s.w * s.d) / 85));
    k.leaves("blade", s.c, scatter(rand, n, s.w * 0.9, s.d * 0.9, false).map(([x, z]) => upright(x, z, 0, s.h * (0.55 + rand() * 0.35), 0.6 + rand() * 0.4)), { upright: true, hueVary: 0.05 });
    const mix: [LeafLook, string, number][] = [["bloom", s.a, 6], ["daisy", "#f8f6ee", 6.5], ["bloom", "#4d68c8", 4.6], ["daisy", "#f3c93a", 5], ["bloom", "#c78bd0", 4.6]];
    mix.forEach(([look, color, size], i) => k.leaves(look, color, scatter(rand, Math.round(n * (i ? 0.2 : 0.38)), s.w * 0.92, s.d * 0.92, false).map(([x, z]) => ({ at: v(x, s.h * (0.55 + rand() * 0.42), z), out: v(rand() - 0.5, 0.9, rand() - 0.2).normalize(), size: size * (0.85 + rand() * 0.4), light: 1 })), { loose: 0.5 }));
  },

  /* ---- grasses, ferns, leaves ---- */
  pampasGrass(k, s) {
    fountain(k, s, { look: "strap", at: [0, 0, 0], n: 190, reach: [0.25, 1], lift: [s.h * 0.55, s.h * 0.55], end: [s.h * 0.5, s.h * 0.04], width: 3.4, segs: 6, foot: 12 });
    const plumes: Strip[] = [];
    clump(k, { ...s, w: s.w * 0.62, d: s.d * 0.62 }, { n: 17, spread: 0.4, stem: 0.9, stemColor: "#b9ac7c", top: [0.7, 0.86], head: (tip, i, rand) => {
      const a = Math.atan2(tip[2], tip[0]);
      for (let j = 0; j < 3; j++) plumes.push({ path: bow([tip[0], tip[1] - s.h * 0.12, tip[2]], a + j * 2.1, 9, 6, s.h * (0.25 + rand() * 0.02), 6), width: 15, light: 0.95, fold: 0.1 });
    } });
    k.strips("frond", s.a, plumes, { hueVary: 0.01 });
  },
  featherGrass(k, s) {
    fountain(k, s, { look: "strap", at: [0, 0, 0], n: 170, reach: [0.12, 0.95], lift: [s.h * 0.3, s.h * 0.5], end: [s.h * 0.85, s.h * 0.3], width: 1, segs: 5, foot: 5 });
    fountain(k, { ...s, seed: s.seed + 5 }, { look: "frond", at: [0, 2, 0], n: 60, reach: [0.2, 1], lift: [s.h * 0.4, s.h * 0.6], end: [s.h * 0.95, s.h * 0.45], width: 3.4, color: s.a, segs: 6, foot: 5 });
  },
  blueFescue(k, s) {
    fountain(k, s, { look: "strap", at: [0, 0, 0], n: 260, reach: [0.1, 1], lift: [s.h * 0.2, s.h * 0.35], end: [s.h * 0.8, s.h * 0.12], width: 0.9, segs: 4, foot: 3 });
    clump(k, s, { n: 9, spread: 0.2, stem: 0.14, stemColor: s.a, top: [0.85, 1], head: (tip) => void k.rod("felt", s.a, [tip[0] * 0.95, tip[1] - 5, tip[2] * 0.95], tip, 0.45, 0.15, 5) });
  },
  fern(k, s) {
    fountain(k, s, { look: "frond", at: [0, 0, 0], n: 44, reach: [0.3, 1], lift: [s.h * 0.55, s.h * 0.75], end: [s.h * 0.85, s.h * 0.02], width: s.w * 0.17, fold: 0.08, segs: 7, foot: 3, hue: 0.03 });
    k.ball("felt", s.a, [0, 0, 0], [7, 6, 7], 10, { half: true });
  },
  hosta(k, s) {
    stalked(k, s, { n: 48, leaf: s.w * 0.27, ratio: 0.72, stalk: 0.62, stalkColor: tint(s.c, 0.15), r: 0.5, droop: 0.3 });
    const cards: Card[] = [];
    clump(k, { ...s, w: s.w * 0.6, d: s.d * 0.6 }, { n: 6, spread: 0.3, stem: 0.4, top: [0.85, 1], head: (tip, _i, rand) => cards.push(...spire(tip, s.h * 0.28, 2.6, 13, 3.8, rand)) });
    k.leaves("bloom", s.a, cards);
  },
  heuchera(k, s) {
    k.leaves("maple", s.c, blobCards(crown(mulberry32(s.seed), 8, -s.h * 0.12, s.h * 0.56, s.w * 0.46, s.d * 0.46, 0.5), 50, 12, s.seed + 1).filter((c) => c.at.y > 1), { hueVary: 0.03 });
    const cards: Card[] = [];
    clump(k, { ...s, w: s.w * 0.8, d: s.d * 0.8 }, { n: 13, spread: 0.4, stem: 0.18, stemColor: "#8d4a4a", top: [0.8, 1], head: (tip, _i, rand) => cards.push(...spire(tip, s.h * 0.24, 1.7, 9, 2.1, rand)) });
    k.leaves("bloom", s.a, cards);
  },
  gunnera: (k, s) => stalked(k, s, { n: 15, leaf: s.w * 0.36, ratio: 1.12, stalk: 0.84, stalkColor: s.a, r: 2.6, inner: 0.2, droop: 0.16 }),

  /* ---- climbers ---- */
  climbingRose(k, s) {
    const blobs = climber(k, s, { look: "leaf", leaf: 14, per: 27, fill: (u, t) => (t < 0.16 ? (Math.abs(u) < 0.4 ? 0.9 : 0.1) : 0.92), wires: true });
    k.leaves("bloom", s.a, outside(blobs, 120, s.seed + 5).filter((c) => c.out.z > -0.1).flatMap((c, i) => pompom([c.at.x, c.at.y, c.at.z + 2], 4, 6, 7.5, s.seed + i)), { hueVary: 0.03 });
  },
  wisteria(k, s) {
    // a twisted trunk, leaves along the top, flowers hanging below them
    const blobs = climber(k, s, { look: "small", leaf: 24, per: 24, fill: (u, t) => (t > 0.66 ? 1 : t > 0.5 ? 0.35 : 0), stems: 3, bark: "#8a7a68", wires: true });
    for (let i = 0; i < 2; i++) for (let j = 0; j < 12; j++) {
      const p = (n: number): V3 => [Math.cos(n * 0.9 + i * Math.PI) * 3.4, (s.h * 0.72 * n) / 12, -s.d / 2 + 7 + Math.sin(n * 0.9 + i * Math.PI) * 3];
      k.rod("wood", "#8a7a68", p(j), p(j + 1), 3.4 - j * 0.12, 3.3 - j * 0.12, 7);
    }
    const rand = mulberry32(s.seed + 7);
    tassels(k, s.a, Array.from({ length: 58 }, (_, i): V3 => [(((i + rand()) / 58) * 2 - 1) * s.w * 0.46, s.h * (0.6 + rand() * 0.26), -s.d / 2 + s.d * (0.4 + rand() * 0.4)]), 44, 7, 9, s.seed + 8);
    void blobs;
  },
  clematis(k, s) {
    const blobs = climber(k, s, { look: "small", leaf: 14, per: 28, fill: (u, t) => (Math.abs(u) < 0.35 + t ? 0.95 : 0), stems: 3 });
    k.leaves("daisy", s.a, outside(blobs, 60, s.seed + 5).filter((c) => c.out.z > -0.1).map((c) => ({ ...c, at: c.at.clone().add(v(0, 0, 3)), out: v(c.out.x * 0.5, 0.2, 1).normalize(), size: 12, light: 1 })), { loose: 0.35, hueVary: 0.03 });
  },
  jasmine(k, s) {
    const blobs = climber(k, s, { look: "small", leaf: 13, per: 38, fill: (u, t) => 0.98 - 0.4 * Math.abs(u) * (1 - t), wires: true });
    k.leaves("bloom", s.a, outside(blobs, 300, s.seed + 5).filter((c) => c.out.z > -0.2).map((c) => ({ ...c, at: c.at.clone().add(v(0, 0, 2)), size: 4.4, light: 1 })), { loose: 0.6, hueVary: 0.01 });
  },
  honeysuckle(k, s) {
    const blobs = climber(k, s, { look: "leaf", leaf: 14, per: 30, fill: (_u, t) => (t < 0.12 ? 0.5 : 0.93), wires: true });
    const strips = outside(blobs, 60, s.seed + 5).filter((c) => c.out.z > -0.1).flatMap((c, i) => Array.from({ length: 6 }, (_, j): Strip => ({ path: bow([c.at.x, c.at.y, c.at.z + 1], j * 1.05 + i, 7, 4, -1, 4), width: 3.2, light: 1 })));
    k.strips("strap", s.a, strips, { hueVary: 0.05 });
  },
  bougainvillea(k, s) {
    const blobs = climber(k, s, { look: "small", leaf: 16, per: 14, fill: (u, t) => (Math.abs(u) < 0.3 + t * 1.1 ? 0.95 : 0), stems: 4 });
    k.leaves("bloom", s.a, blobCards(blobs, 26, 10, s.seed + 5).filter((c) => c.at.y > s.h * 0.24 && c.out.z > -0.2).map((c) => ({ ...c, light: 0.5 + 0.5 * c.light })), { hueVary: 0.03 });
  },
  ivy(k, s) {
    const blobs = climber(k, s, { look: "leaf", leaf: 14, per: 48, fill: (u, t) => 1.2 - 0.5 * Math.abs(u) * t - 0.15 * t, stems: 5 });
    k.leaves("leaf", tint(s.c, 0.2).toLowerCase() === s.a ? s.a : "#" + new THREE.Color(s.c).lerp(new THREE.Color(s.a), 0.4).getHexString(), outside(blobs, 130, s.seed + 5).filter((c) => c.out.z > 0).map((c) => ({ ...c, size: 9, light: 0.95 })));
  },
  virginiaCreeper: (k, s) => void climber(k, s, { look: "maple", leaf: 21, per: 26, fill: (u, t) => 1.12 - 0.35 * Math.abs(u) * t, stems: 5, bark: s.a, hue: 0.04 }),

  /* ---- to eat ---- */
  tomatoes(k, s) {
    const n = Math.max(1, Math.round(s.w / 42));
    const blobs: Blob[] = [];
    const rand = mulberry32(s.seed);
    for (let i = 0; i < n; i++) {
      const x = -s.w / 2 + (s.w * (i + 0.5)) / n;
      cane(k, [x, 0, 0], [x, s.h, 0]);
      k.rod("felt", STEM, [x + 2, 0, 1], [x + 1, s.h * 0.9, 1], 0.9, 0.5, 6);
      for (let j = 0; j < 7; j++) blobs.push({ at: [x + (rand() - 0.5) * 12, s.h * (0.16 + j * 0.115), (rand() - 0.5) * s.d * 0.3], r: [15, 12, s.d * 0.34] });
    }
    k.leaves("leaf", s.c, blobCards(blobs, 15, 15, s.seed + 1));
    outside(blobs, 26, s.seed + 5, -0.8).forEach((c, i) => {
      for (let j = 0; j < 4; j++) k.ball("plastic", i % 6 === 0 && j > 1 ? "#8fae4a" : s.a, [c.at.x + (j % 2) * 4 - 2, c.at.y - j * 3.4, c.at.z + 1], 2.7, 8, { vary: 0.1 });
    });
  },
  runnerBeans(k, s) {
    const n = 8;
    const blobs: Blob[] = [];
    const top = s.h * 0.88;
    const rand = mulberry32(s.seed);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const foot: V3 = [Math.cos(a) * s.w * 0.42, 0, Math.sin(a) * s.d * 0.42];
      cane(k, foot, [-foot[0] * 0.14, s.h, -foot[2] * 0.14]);
      for (let j = 0; j < 9; j++) {
        const t = 0.04 + j * 0.1;
        blobs.push({ at: [foot[0] * (1 - t * 0.98), top * t + 8, foot[2] * (1 - t * 0.98)], r: [12, 13, 12] });
      }
    }
    k.ring("rubber", "#8a7a52", [0, top, 0], 3, 0.7, { rot: [Math.PI / 2, 0, 0], seg: 12 });
    k.leaves("leaf", s.c, blobCards(blobs, 13, 16, s.seed + 1));
    dotted(k, blobs, 150, 6, s.a, s.seed + 4, -0.5);
    for (const c of outside(blobs, 34, s.seed + 9, -0.8)) k.beam("felt", "#6f9a45", [c.at.x, c.at.y, c.at.z], [c.at.x + rand() * 2, c.at.y - 15, c.at.z + rand() * 2], 1.6, 0.6);
  },
  strawberries(k, s) {
    const rand = mulberry32(s.seed);
    const [nx, nz] = [Math.max(1, Math.round(s.w / 32)), Math.max(1, Math.round(s.d / 30))];
    k.box("felt", "#cdb377", -s.w / 2, s.w / 2, 0, 1.6, -s.d / 2, s.d / 2); // straw
    const blobs: Blob[] = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) blobs.push({ at: [-s.w / 2 + (s.w * (i + 0.5)) / nx, s.h * 0.42, -s.d / 2 + (s.d * (j + 0.5)) / nz], r: [14, s.h * 0.5, 13] });
    k.leaves("leaf", s.c, blobCards(blobs, 60, 12, s.seed + 1).filter((c) => c.at.y > 2));
    for (const b of blobs) for (let i = 0; i < 6; i++) {
      const a = rand() * TAU;
      k.turned("plastic", s.a, [b.at[0] + Math.cos(a) * 14, 1.8, b.at[2] + Math.sin(a) * 13], [[0.1, 0], [1.5, 2.2], [1.3, 3.4], [0.1, 3.8]], 7, { vary: 0.1 });
    }
    k.leaves("daisy", "#fbf8f0", blobs.flatMap((b) => [0, 1].map((i): Card => ({ at: v(b.at[0] + (rand() - 0.5) * 20, s.h * 0.9, b.at[2] + (rand() - 0.5) * 18), out: v(0, 1, i * 0.4).normalize(), size: 4, light: 1 }))), { loose: 0.4 });
  },
  raspberries(k, s) {
    for (const x of [-1, 1]) k.box("wood", "#8a6a4a", x * (s.w / 2 - 4) - 3.5, x * (s.w / 2 - 4) + 3.5, 0, s.h, -3.5, 3.5);
    for (const t of [0.4, 0.68, 0.94]) k.rod("metal", "#8b8f91", [-s.w / 2 + 4, s.h * t, 0], [s.w / 2 - 4, s.h * t, 0], 0.25, 0.25, 4);
    const rand = mulberry32(s.seed);
    const blobs: Blob[] = [];
    for (let i = 0; i < 13; i++) {
      const x = -s.w / 2 + 14 + ((s.w - 28) * i) / 12;
      const h = s.h * (0.84 + rand() * 0.13);
      k.rod("wood", "#9a7048", [x, 0, 0], [x + (rand() - 0.5) * 8, h, 2], 0.7, 0.5, 5);
      for (let j = 0; j < 5; j++) blobs.push({ at: [x + (rand() - 0.5) * 8, h * (0.3 + j * 0.16), (rand() - 0.5) * 8], r: [11, 13, s.d * 0.36] });
    }
    k.leaves("leaf", s.c, blobCards(blobs, 14, 14, s.seed + 1));
    fruit(k, blobs, 90, [1.6, 2, 1.6], s.a, s.seed + 5);
  },
  blueberry(k, s) {
    const blobs = bush(k, s, 11, 78, "small");
    outside(blobs, 34, s.seed + 5).forEach((c) => {
      for (let j = 0; j < 4; j++) k.ball("plastic", j === 3 ? tint(s.a, 0.35) : s.a, [c.at.x + Math.cos(j * 1.6) * 1.7, c.at.y - 1 - j * 0.7, c.at.z + Math.sin(j * 1.6) * 1.7], 1.3, 6, { vary: 0.12 });
    });
  },
  pumpkins(k, s) {
    const rand = mulberry32(s.seed);
    const stalks: Strip[] = scatter(rand, 95, s.w * 0.82, s.d * 0.82, false).map(([x, z]) => {
      const y = s.h * (0.35 + rand() * 0.5);
      k.rod("felt", tint(s.c, 0.15), [x, 0, z], [x, y, z], 0.7, 0.6, 4);
      return { path: bow([x, y, z], rand() * TAU, 24, 4, -5, 4), width: 25, fold: 0.1, light: 0.75 + rand() * 0.25 };
    });
    k.strips("broad", s.c, stalks);
    scatter(rand, 7, s.w * 0.72, s.d * 0.78, false).forEach(([x, z0], i) => {
      const r = s.h * (0.3 + rand() * 0.14);
      const z = i < 3 ? s.d * 0.36 : z0;
      for (let j = 0; j < 9; j++) {
        const a = (j / 9) * TAU;
        k.ball("plastic", s.a, [x + Math.cos(a) * r * 0.5, r * 0.78, z + Math.sin(a) * r * 0.5], [r * 0.52, r * 0.78, r * 0.52], 10, { vary: 0.05 });
      }
      k.rod("felt", "#7a7a44", [x, r * 1.3, z], [x + 2, r * 1.3 + 7, z + 1], 1.7, 1.2, 6);
    });
  },
  sweetcorn(k, s) {
    const rand = mulberry32(s.seed);
    const [nx, nz] = [Math.max(2, Math.round(s.w / 35)), Math.max(2, Math.round(s.d / 35))];
    const leaves: Strip[] = [];
    const tufts: Strip[] = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -s.w / 2 + (s.w * (i + 0.5)) / nx + (rand() - 0.5) * 6;
      const z = -s.d / 2 + (s.d * (j + 0.5)) / nz + (rand() - 0.5) * 6;
      const h = s.h * (0.78 + rand() * 0.08);
      k.rod("felt", STEM, [x, 0, z], [x, h, z], 1.5, 0.7, 7);
      for (let q = 0; q < 9; q++) leaves.push({ path: bow([x, h * (0.12 + q * 0.09), z], (q % 2) * Math.PI + rand() * 0.8 + i, 48 - q * 2, 30, -6 + q * 2, 6), width: 6.5, fold: 0.15, light: 0.65 + q * 0.04 });
      for (let q = 0; q < 6; q++) tufts.push({ path: bow([x, h - 2, z], q * 1.05, 9, 10, s.h * 0.13, 4), width: 3, light: 1 });
      const a = rand() * TAU;
      k.rod("felt", "#8fae55", [x + Math.cos(a) * 2, h * 0.46, z + Math.sin(a) * 2], [x + Math.cos(a) * 6, h * 0.46 + 17, z + Math.sin(a) * 6], 2.5, 1.3, 8);
      k.rod("felt", "#a8643a", [x + Math.cos(a) * 6, h * 0.46 + 16, z + Math.sin(a) * 6], [x + Math.cos(a) * 8, h * 0.46 + 20, z + Math.sin(a) * 8], 1, 0.3, 5);
    }
    k.strips("strap", s.c, leaves);
    k.strips("frond", s.a, tufts);
  },
  grapevine(k, s) {
    const blobs = climber(k, s, { look: "maple", leaf: 21, per: 24, fill: (u, t) => (t > 0.34 ? 0.92 : Math.abs(u) < 0.12 ? 0.6 : 0), stems: 3, wires: true, bark: "#7a6048" });
    outside(blobs.filter((b) => b.at[1] < s.h * 0.85), 20, s.seed + 5).filter((c) => c.out.z > -0.2).forEach((c, i) => {
      for (let j = 0; j < 14; j++) {
        const t = j / 13;
        const a = j * 2.4 + i;
        k.ball("plastic", s.a, [c.at.x + Math.cos(a) * 3.6 * (1 - t), c.at.y - 4 - t * 12, c.at.z + 1 + Math.sin(a) * 3 * (1 - t)], 1.6, 6, { vary: 0.14 });
      }
    });
  },
  rosemary(k, s) {
    const rand = mulberry32(s.seed);
    const cards: Card[] = [];
    const flowers: Card[] = [];
    for (let i = 0; i < 75; i++) {
      const a = i * 2.39996;
      const q = Math.sqrt((i + 0.5) / 75);
      const tip: V3 = [(Math.cos(a) * q * s.w) / 2.2, s.h * (1 - 0.42 * q * q - rand() * 0.08), (Math.sin(a) * q * s.d) / 2.2];
      k.rod("wood", "#7d6d58", [tip[0] * 0.2, 0, tip[2] * 0.2], tip, 0.7, 0.3, 4);
      for (let j = 0; j < 11; j++) {
        const t = 0.25 + (0.75 * j) / 10;
        const out = v(Math.cos(j * 2.4) * 0.8 + tip[0] / s.w, 0.5, Math.sin(j * 2.4) * 0.8 + tip[2] / s.d).normalize();
        const p = v(tip[0] * (0.2 + 0.8 * t), tip[1] * t, tip[2] * (0.2 + 0.8 * t));
        cards.push({ at: p, out, size: 9.5, light: 0.4 + 0.6 * t });
        if (j > 5 && rand() < 0.4) flowers.push({ at: p.clone().addScaledVector(out, 2.2), out, size: 2.8, light: 1 });
      }
    }
    k.leaves("needle", s.c, cards);
    k.leaves("bloom", s.a, flowers);
  },
  herbPlanter(k, s) {
    const rand = mulberry32(s.seed);
    const greens = [s.a, tint(s.a, 0.25), "#8a9c84", "#6a4a68", tint(s.a, -0.2), "#7f9f5a"];
    const step = s.d / 3;
    for (let i = 0; i < 3; i++) {
      const top = s.h * (0.3 + 0.25 * i);
      const [z0, z1] = [s.d / 2 - step * (i + 1), s.d / 2 - step * i];
      k.box("wood", s.c, -s.w / 2, s.w / 2, top - 18, top, z1 - 2, z1);
      k.box("wood", s.c, -s.w / 2, s.w / 2, top - 18, top, z0, z0 + 2);
      for (const x of [-1, 1]) k.box("wood", s.c, x > 0 ? s.w / 2 - 2 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 2, top - 18, top, z0 + 2, z1 - 2);
      k.box("soil", SOIL, -s.w / 2 + 2, s.w / 2 - 2, top - 16, top - 2.5, z0 + 2, z1 - 2);
      for (const x of [-1, 1]) k.box("wood", tint(s.c, -0.1), x * (s.w / 2 - 6) - 2.2, x * (s.w / 2 - 6) + 2.2, 0, top - 18, z0 + 3, z0 + 7);
      const n = Math.max(2, Math.round(s.w / 25));
      for (let j = 0; j < n; j++) {
        const x = -s.w / 2 + (s.w * (j + 0.5)) / n;
        const h = s.h * (0.13 + rand() * 0.07);
        const look = (["small", "leaf", "needle"] as const)[(i + j) % 3];
        k.leaves(look, greens[(i * 2 + j) % greens.length], blobCards([{ at: [x, top + h * 0.4, (z0 + z1) / 2], r: [s.w / n / 2.1, h * 0.66, step * 0.5] }], 60, 8.5, s.seed + i * 10 + j).filter((c) => c.at.y > top - 2));
      }
    }
  },

  /* ---- containers ---- */
  flowerPot(k, s) {
    const h = s.h * 0.5;
    const y = pot(k, s.c, s.w * 0.36, h);
    bedding(k, s.w * 0.44, s.d * 0.44, y, s.h - y, s.a, s.seed, 5);
  },
  barrelPlanter(k, s) {
    const h = s.h * 0.46;
    const r = s.w * 0.45;
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const half = (Math.PI * r) / n;
      k.box("wood", s.c, Math.cos(a) * r - 1.4, Math.cos(a) * r + 1.4, 0, h, Math.sin(a) * r - half, Math.sin(a) * r + half, { rot: [0, -a, 0], vary: 0.14 });
    }
    k.drum("wood", tint(s.c, -0.2), [0, 0, 0], r * 0.95, h * 0.86, 20);
    for (const t of [0.22, 0.8]) k.ring("metal", "#3b3d3f", [0, h * t, 0], r + 1.6, 0.9, { rot: [Math.PI / 2, 0, 0], seg: 36, tubeSeg: 5 });
    k.drum("soil", SOIL, [0, h * 0.86, 0], r * 0.94, 2.5, 24);
    bedding(k, r * 1.02, r * 1.02, h * 0.92, s.h - h * 0.92, s.a, s.seed, 7);
  },
  potGroup(k, s) {
    const lift = (p: V3, r: number, h: number, c = s.c) => pot(k, c, r, h, p);
    // a clipped ball, a grass and a pot of flowers
    const y1 = lift([-s.w * 0.24, 0, -s.d * 0.16], s.w * 0.2, s.h * 0.42);
    clipped(k, "#456b31", { at: [-s.w * 0.24, y1 + s.w * 0.19, -s.d * 0.16], r: [s.w * 0.22, s.w * 0.22, s.w * 0.22] }, 8, 800, s.seed);
    const p2: V3 = [s.w * 0.22, 0, -s.d * 0.14];
    const y2 = lift(p2, s.w * 0.17, s.h * 0.34, tint(s.c, -0.12));
    fountain(k, { ...s, w: s.w * 0.56, d: s.w * 0.56 }, { look: "strap", at: [p2[0], y2, p2[2]], n: 110, reach: [0.1, 1], lift: [s.h * 0.2, s.h * 0.4], end: [s.h * 0.64, s.h * 0.1], width: 1.5, color: "#93a35b", segs: 5, foot: 4 });
    const p3: V3 = [s.w * 0.02, 0, s.d * 0.26];
    const y3 = lift(p3, s.w * 0.13, s.h * 0.22, tint(s.c, 0.12));
    const blobs: Blob[] = [{ at: [p3[0], y3 + 6, p3[2]], r: [s.w * 0.16, 11, s.w * 0.16] }];
    k.leaves("small", "#5d8a3e", blobCards(blobs, 90, 8, s.seed + 1));
    k.leaves("bloom", s.a, outside(blobs, 34, s.seed + 2, 0).map((c) => ({ ...c, size: 6.5, light: 1 })), { loose: 0.5 });
  },
  hangingBasket(k, s) {
    const back = -s.d / 2;
    const hook: V3 = [0, s.h - 4, 0];
    k.box("metal", s.c, -1.5, 1.5, s.h - 26, s.h, back, back + 1);
    k.beam("metal", s.c, [0, s.h - 2, back], [0, s.h - 2, 3], 1.4, 1.4);
    k.beam("metal", s.c, [0, s.h - 24, back], [0, s.h - 3, back + 17], 1, 1);
    const y = s.h * 0.42;
    const r = s.w * 0.34;
    for (let i = 0; i < 3; i++) k.rod("metal", s.c, [Math.cos(i * 2.1 + 0.5) * r, y, Math.sin(i * 2.1 + 0.5) * r], hook, 0.25, 0.25, 4);
    const g = new THREE.SphereGeometry(r, 20, 8, 0, TAU, Math.PI / 2, Math.PI / 2);
    g.scale(1, 0.72, 1).translate(0, y, 0);
    k.add("felt", "#7a5a3c", g);
    k.drum("soil", SOIL, [0, y - 2, 0], r * 0.97, 1, 20);
    bedding(k, s.w * 0.44, s.d * 0.44, y - 2, s.h * 0.24, s.a, s.seed, y * 0.75);
  },
  windowBox(k, s) {
    const h = s.h * 0.45;
    const y0 = s.h * 0.1;
    k.box("render", s.c, -s.w / 2, s.w / 2, y0, y0 + h, s.d / 2 - 4, s.d / 2 - 2);
    k.box("render", s.c, -s.w / 2, s.w / 2, y0, y0 + h, -s.d / 2, -s.d / 2 + 2);
    for (const x of [-1, 1]) k.box("render", s.c, x > 0 ? s.w / 2 - 2 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 2, y0, y0 + h, -s.d / 2 + 2, s.d / 2 - 4);
    k.box("render", s.c, -s.w / 2 + 2, s.w / 2 - 2, y0, y0 + 2, -s.d / 2 + 2, s.d / 2 - 4);
    k.box("soil", SOIL, -s.w / 2 + 2, s.w / 2 - 2, y0 + 2, y0 + h - 3, -s.d / 2 + 2, s.d / 2 - 4);
    for (const x of [-0.32, 0.32]) k.box("metal", "#2b2c2d", x * s.w - 1, x * s.w + 1, 0, y0, -s.d / 2, s.d / 2 - 4);
    const rand = mulberry32(s.seed + 4);
    // mounds along the box, and ivy down its front
    const n = Math.max(3, Math.round(s.w / 13));
    const x = (i: number) => -s.w / 2 + (s.w * (i + 0.5)) / n;
    const room = s.h - y0 - h;
    const mounds: Blob[] = Array.from({ length: n }, (_, i) => ({ at: [x(i), y0 + h + room * 0.25, 0], r: [s.w / n / 1.5, room * (0.55 + rand() * 0.2), s.d * 0.44] }));
    const trails: Blob[] = Array.from({ length: n }, (_, i) => ({ at: [x(i), y0 + h * (0.6 + rand() * 0.35), s.d / 2 - 2], r: [5, h * 0.36, 2.5] }));
    k.leaves("small", "#5d8a3e", blobCards(mounds, 42, 9, s.seed + 1).filter((c) => c.at.y > y0 + h - 3));
    k.leaves("small", "#5f8f45", blobCards(trails, 12, 7, s.seed + 5));
    dotted(k, mounds, 60, 6.5, s.a, s.seed + 6);
    dotted(k, trails, 20, 5, tint(s.a, 0.45), s.seed + 7);
  },
};
