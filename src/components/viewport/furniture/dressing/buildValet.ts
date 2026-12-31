"use client";

import type { ValetKind } from "@/lib/furniture/dressing";
import { topShareOf } from "@/lib/furniture/dressing";
import { block, tray } from "../littleBoxes/parts";
import { CUTS, garment } from "./garments";
import { pair, placeAt, slab, type DressKit } from "./shapes";

/**
 * Valet tables: small tables with a leather-lined tray for a top, where a
 * watch, keys and little boxes go at the end of the day. The lining is exactly
 * where things stand (topShareOf), inside the rim.
 */
interface Dim {
  w: number;
  d: number;
  h: number;
  full: boolean;
}

const C = "#ffffff";
const HIDE = "#7a5236";

/** A drawer front with a round knob. */
function drawer(k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number) {
  k.pad("main", C, x0 + 0.25, x1 - 0.25, y0 + 0.25, y1 - 0.25, z, z + 1.5, 0.25);
  const y = (y0 + y1) / 2;
  k.rod("metal", C, [(x0 + x1) / 2, y, z + 1.4], [(x0 + x1) / 2, y, z + 2.4], 0.5, 0.6, 12);
  k.ball("metal", C, [(x0 + x1) / 2, y, z + 2.7], [1.15, 1.15, 0.6], 16);
}

const shoes = (k: DressKit, y: number, z: number, len: number) => pair(k, "flats", 0, y, z, len, { mat: "leather", color: "#5b3420" }, { mat: "leather", color: "#2a1d16" }, len * 0.22);

export const VALET: Record<ValetKind, (k: DressKit, s: Dim) => void> = {
  valetTable(k, { w, d, h, full }) {
    const floor = h * topShareOf("valetTable");
    const under = floor - 1.4;
    tray(k, w, d - 1, under, h - under, { lining: HIDE, floor: 1.4, z: -0.5, wall: 1.1, r: 2 });
    // the drawer under it, between slim tapered legs
    const box = Math.min(11, h * 0.16);
    const [X, Z] = [w / 2 - 3.6, d / 2 - 3.6];
    block(k, "main", C, w - 5, d - 6, under - box, under, { r: 0.3 });
    drawer(k, -X + 1.8, X - 1.8, under - box, under, d / 2 - 3.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod("main", C, [sx * (X + 1.4), 0, sz * (Z + 1.2) - 0.5], [sx * X, under, sz * Z - 0.5], 1.05, 1.9, 16);
    // a slatted shelf for shoes
    const shelf = h * 0.2;
    for (const s of [-1, 1]) k.box("main", C, -X, X, shelf - 2.4, shelf - 0.9, s * Z - 1.3, s * Z + 0.3);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const z = -Z + 1 + ((i + 0.5) * (2 * Z - 3)) / n;
      k.box("main", C, -X - 0.6, X + 0.6, shelf - 1.2, shelf, z - 1.9, z + 1.9);
    }
    if (full) shoes(k, shelf, 0, Math.min(27, d - 6));
  },

  valetTableHanger(k, { w, d, h, full }) {
    const floor = h * topShareOf("valetTableHanger");
    const back = -d / 2 + 5;
    const z0 = -d / 2 + 11;
    const depth = d / 2 - 1 - z0;
    const mid = z0 + depth / 2;
    const under = floor - 1.4;
    tray(k, w, depth, under, 3.4, { lining: HIDE, floor: 1.4, z: mid, wall: 1.1, r: 1.6 });
    const box = Math.min(12, h * 0.1);
    block(k, "main", C, w - 5, depth - 3, under - box, under, { r: 0.3, z: mid });
    drawer(k, -w / 2 + 4, w / 2 - 4, under - box, under, d / 2 - 2.6);
    const X = w / 2 - 4;
    for (const s of [-1, 1]) {
      // front legs, and back posts that go on up to the hanger
      k.rod("main", C, [s * (X + 1), 0, d / 2 - 3.4], [s * X, under, d / 2 - 4.4], 1.1, 1.8, 16);
      k.beam("main", C, [s * w * 0.3, 0, back], [s * w * 0.3, h - 8, back], 2.4, 2.4);
      k.box("main", C, s * w * 0.3 - 1.1, s * w * 0.3 + 1.1, under - 3, under - 0.6, back, z0 + 3);
      k.beam("main", C, [s * w * 0.3, h * 0.13 + 1, back], [s * (X + 0.8), h * 0.13 + 1, d / 2 - 3.6], 1.8, 2);
    }
    // the shoe rails, the trouser bar and the shaped hanger
    for (const z of [d * 0.02, d * 0.26]) {
      // each as long as the side bars are apart there
      const x = w * 0.3 + ((X + 0.8 - w * 0.3) * (z - back)) / (d / 2 - 3.6 - back) + 0.9;
      k.rod("metal", C, [-x, h * 0.13 + 2.6, z], [x, h * 0.13 + 2.6, z], 0.8, 0.8, 12);
    }
    k.rod("metal", C, [-w * 0.3, h * 0.8, back], [w * 0.3, h * 0.8, back], 0.9, 0.9, 12);
    const arm = full ? w / 2 - 5.5 : w / 2 - 1;
    const drop = full ? 6.4 : 8;
    slab(k, "main", C, [[-arm, -drop], [-arm + 3, -drop - 1.4], [-6, -2.6], [6, -2.6], [arm - 3, -drop - 1.4], [arm, -drop], [6, 0], [-6, 0]], full ? 3 : 4.6, placeAt(0, full ? h - 1.4 : h, back - (full ? 1.5 : 2.3)), 0.8);
    if (!full) return;
    garment(k, { ...CUTS.jacket, slope: 6 }, "#39434f", w / 2 - 1, 66, placeAt(0, h + 0.4, back), 3, 2.2);
    shoes(k, h * 0.13 + 3.2, d * 0.13, 27);
  },

  valetTableRound(k, { w, d, h }) {
    const floor = h * topShareOf("valetTableRound");
    const r = Math.min(w, d) / 2;
    /** A turned wooden dish lined with leather, its lining at `y`. */
    const dish = (y: number, R: number, rim: number) => {
      k.turned("main", C, [0, y - 1.5, 0], [[0, 0], [R * 0.9, 0], [R, 0.9], [R, 1.5 + rim - 0.2], [R - 0.2, 1.5 + rim], [R - 0.9, 1.5 + rim], [R - 1.1, 1.5 + rim - 0.2], [R - 1.1, 1.4], [0, 1.4]], 56);
      k.drum("leather", HIDE, [0, y - 0.12, 0], R - 1.12, 0.12, 48);
    };
    dish(floor, r, h - floor);
    dish(h * 0.42, r * 0.72, 1.4);
    k.rod("metal", C, [0, 1.6, 0], [0, floor - 1.4, 0], 1.25, 1.25, 20);
    for (const y of [2, h * 0.42 - 2.4, floor - 2.4]) k.turned("metal", C, [0, y, 0], [[0, 0], [2.6, 0], [2.6, 0.4], [1.5, 1], [0, 1]], 24);
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.7, 0], [r * 0.72, 0.5], [r * 0.7, 1.3], [r * 0.2, 2.2], [0, 2.2]], 48);
  },

  valetChest(k, { w, d, h, full }) {
    const floor = h * topShareOf("valetChest");
    const under = floor - 1.4;
    tray(k, w, d - 1, under, h - under, { lining: HIDE, floor: 1.4, z: -0.5, wall: 1.1, r: 1.2 });
    const zF = d / 2 - 3.2;
    const t = 1.8;
    const [X, z0] = [w / 2 - 1.2, -d / 2 + 0.4];
    const [leg, bottom] = [h * 0.06, h * 0.26];
    // sides down to a shoe shelf, with four drawers above it
    for (const s of [-1, 1]) {
      k.box("main", C, s * X, s * (X - t), leg, under, z0, zF + 1.3);
      for (const z of [z0 + 2.4, zF - 1.4]) k.rod("metal", C, [s * (X - 2), 0, z], [s * (X - 2), leg, z], 0.8, 1.1, 14);
    }
    k.box("main", C, -X + t, X - t, leg, under, z0, z0 + 0.8);
    k.box("main", C, -X + t, X - t, leg, leg + t, z0, zF + 1);
    k.box("main", C, -X + t, X - t, bottom, under, z0 + 0.8, zF);
    const n = 4;
    for (let i = 0; i < n; i++) drawer(k, -X + t, X - t, bottom + (i * (under - bottom)) / n, bottom + ((i + 1) * (under - bottom)) / n, zF);
    if (full) shoes(k, leg + t, 0.5, Math.min(27, d - 8));
  },
};
