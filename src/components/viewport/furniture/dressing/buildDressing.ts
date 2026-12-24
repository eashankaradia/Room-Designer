"use client";

import * as THREE from "three";
import type { DressingKind, FurniturePlacement } from "@/lib/types";
import { CLEAR_UNDER_COATS, DRESSING_BY_KIND, dressingShelving } from "@/lib/furniture/dressing";
import { DARK, GOLD, bag, bagColor, clothesColor, dressKit, foldedStack, hangRow, hat, loft, pair, placeAt, shoeRow, slab, type DressKit, type DressMat, type V3 } from "./shapes";

/**
 * The 3D models of dressing room pieces: one recipe each, filling w x d x h
 * (cm, base on y = 0, front to +Z). `full` is false when the piece is shown
 * without its clothes and shoes. Colours only matter for the shared materials
 * (see DressMat); parts in main, accent, metal and fabric follow the piece.
 */
export interface Dim {
  w: number;
  d: number;
  h: number;
  full: boolean;
  /** Shelves with the person's own things on them (rows of dressingShelving): those are left clear. */
  taken?: ReadonlySet<number>;
}
type Recipe = (k: DressKit, s: Dim, p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">) => void;

const C = "#ffffff";

/** A run of drawer fronts with a slim bar handle on each, on a face at z (towards +Z, or -Z when `back`). */
function drawerFronts(k: DressKit, x0: number, x1: number, rows: Array<{ y0: number; y1: number }>, z: number, back = false) {
  const s = back ? -1 : 1;
  for (const r of rows) {
    const y = r.y1 - Math.min(6, (r.y1 - r.y0) * 0.3);
    const mid = (x0 + x1) / 2;
    const half = Math.min(14, (x1 - x0) * 0.22);
    k.box("main", C, x0 + 0.3, x1 - 0.3, r.y0 + 0.3, r.y1 - 0.3, z, z + s * 1.6);
    k.box("metal", C, mid - half, mid + half, y - 0.5, y + 0.5, z + s * 2.6, z + s * 3.4);
    for (const e of [-1, 1]) k.box("metal", C, mid + e * (half - 1.5) - 0.4, mid + e * (half - 1.5) + 0.4, y - 0.4, y + 0.4, z + s * 1.6, z + s * 2.7);
  }
}

/** Four slim legs, leaning out a little, from (±x, y) down to the floor. */
function legs(k: DressKit, mat: DressMat, x: number, z: number, y: number, splay: number, r0: number, r1: number, z1 = z) {
  for (const sx of [-1, 1]) for (const [sz, zz] of [[-1, z], [1, z1]] as const) k.rod(mat, C, [sx * (x + splay), 0, sz * (zz + splay)], [sx * x, y, sz * zz], r1, r0, 12);
}

/** Walk-in units: carcass, rails, drawers and shelves from dressingShelving, and what is kept in them. */
const unit: Recipe = (k, s, p) => {
  const lay = dressingShelving(p);
  const kind = p.params.dressing;
  const zF = s.d / 2;
  for (const b of [...lay.panels, ...lay.boards]) k.box("main", C, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1);
  if (lay.drawers.length) {
    const top = lay.drawers[lay.drawers.length - 1].y1;
    k.box("main", C, -s.w / 2 + lay.t, s.w / 2 - lay.t, lay.drawers[0].y0, top, -s.d / 2 + 0.8, zF - 4.4);
    drawerFronts(k, -s.w / 2 + lay.t, s.w / 2 - lay.t, lay.drawers, zF - 4.4);
  }
  const x0 = -s.w / 2 + lay.t;
  const x1 = s.w / 2 - lay.t;
  for (const r of lay.rails) {
    k.rod("metal", C, [x0, r.y, 0], [x1, r.y, 0], 1.3);
    for (const x of [x0, x1]) k.rod("metal", C, [x, r.y, 0], [x + (x < 0 ? 0.8 : -0.8), r.y, 0], 2.4);
  }
  if (!s.full) return;
  const half = Math.min(21, s.d / 2 - 3);
  const jumper = (seed: number) => (i: number) => ({ mat: "cloth" as const, color: clothesColor(seed + i * 5) });
  lay.rails.forEach((r, i) => {
    const kinds = kind === "unitLong" ? (["coat", "dress"] as const) : i === 0 ? (["shirt"] as const) : (["trousers", "shirt"] as const);
    // over the shoes on the floor of a long unit
    hangRow(k, [...kinds], x0 + 3, x1 - 3, r.y, r.floor + (kind === "unitLong" ? CLEAR_UNDER_COATS : 0), 0, half, i * 4 + 1);
  });
  if (kind === "unitLong" && !s.taken?.has(0)) shoeRow(k, x0 + 2, x1 - 2, lay.boards[0].y1, zF - 4, s.d, 20, 2);
  if (kind === "unitShoes") {
    lay.spaces.slice(0, -1).forEach((sp, i) => !s.taken?.has(sp.row) && shoeRow(k, x0 + 1, x1 - 1, sp.y, zF - 2, s.d, sp.clear, i * 3 + 1));
    return;
  }
  // folded things and bags, on shelves that have no rail under them
  const shelves = lay.rails.length ? lay.spaces.slice(-2, -1) : lay.spaces.slice(0, -1);
  shelves.forEach((sp, row) => {
    if (s.taken?.has(sp.row)) return;
    const n = Math.max(1, Math.floor((sp.x1 - sp.x0) / 34));
    const step = (sp.x1 - sp.x0) / n;
    for (let i = 0; i < n; i++) {
      const x = sp.x0 + (i + 0.5) * step;
      if ((row + i) % 3 === 2 && sp.clear > 24) {
        const h = Math.min(33, sp.clear - 1);
        bag(k, x, sp.y, 2, Math.min(30, step - 5), 13, h, { mat: "leather", color: bagColor(row * 2 + i) }, { mat: "shiny", color: GOLD });
      } else foldedStack(k, x, sp.y, 2, Math.min(31, step - 4), Math.min(32, s.d - 8), Math.min(sp.clear * 0.72, 14 + ((row * 7 + i * 5) % 11)), jumper(row * 3 + i));
    }
  });
};

/** Hats and bags hung on a stand or a peg. */
const hung = (k: DressKit, x: number, y: number, z: number, color: string, size = 30) => bag(k, x, y - size, z, size * 0.86, 9, size, { mat: "leather", color }, { mat: "shiny", color: GOLD });

/** A small round button. */
const button = (k: DressKit, at: V3, r = 0.9) => k.ball("fabric", C, at, r, 8);

const RECIPES: Record<DressingKind, Recipe> = {
  unitLong: unit,
  unitDouble: unit,
  unitShelves: unit,
  unitDrawers: unit,
  unitShoes: unit,

  island(k, { w, d, h }) {
    const plinth = 7;
    const tray = Math.min(9, h * 0.12);
    const top = h - 1;
    const zF = d / 2 - 3.4;
    k.box("main", C, -w / 2 + 4, w / 2 - 4, 0, plinth, -zF + 3, zF - 3);
    k.box("main", C, -w / 2 + 1, w / 2 - 1, plinth, top - tray, -zF, zF);
    const cols = Math.max(1, Math.round(w / 60));
    const rows = Math.max(2, Math.round((top - tray - plinth) / 24));
    const step = (w - 2) / cols;
    const heights = Array.from({ length: rows }, (_, i) => ({ y0: plinth + (i * (top - tray - plinth)) / rows, y1: plinth + ((i + 1) * (top - tray - plinth)) / rows }));
    for (let c = 0; c < cols; c++) for (const back of [false, true]) drawerFronts(k, -w / 2 + 1 + c * step, -w / 2 + 1 + (c + 1) * step, heights, back ? -zF : zF, back);
    // the shallow tray under the glass, lined, with a frame round it
    const f = 2.5;
    const y0 = top - tray;
    k.box("main", C, -w / 2, w / 2, y0, y0 + 1, -d / 2, d / 2);
    k.box("cloth", "#e9ded0", -w / 2 + f, w / 2 - f, y0 + 1, y0 + 1.6, -d / 2 + f, d / 2 - f);
    for (const sx of [-1, 1]) k.box("main", C, sx * (w / 2 - f), (sx * w) / 2, y0, top, -d / 2, d / 2);
    for (const sz of [-1, 1]) k.box("main", C, -w / 2 + f, w / 2 - f, y0, top, sz * (d / 2 - f), (sz * d) / 2);
    k.box("glass", "#dfe8ea", -w / 2 + 0.3, w / 2 - 0.3, top, h, -d / 2 + 0.3, d / 2 - 0.3);
    // compartments: rolled ties, watches, rings and necklaces
    const inX = w / 2 - f;
    const inZ = d / 2 - f;
    const cells = Math.max(3, Math.round((2 * inX) / 24));
    const cw = (2 * inX) / cells;
    const y = y0 + 1.6;
    k.box("main", C, -inX, inX, y, top - 1.2, -0.4, 0.4);
    for (let i = 1; i < cells; i++) k.box("main", C, -inX + i * cw - 0.4, -inX + i * cw + 0.4, y, top - 1.2, -inZ, inZ);
    for (let i = 0; i < cells; i++)
      for (const sz of [-1, 1]) {
        const cx = -inX + (i + 0.5) * cw;
        const cz = (sz * inZ) / 2;
        const what = (i * 2 + (sz > 0 ? 1 : 0)) % 4;
        if (what === 0) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) k.drum("cloth", clothesColor(a * 3 + b + i), [cx + ((a - 1) * cw) / 3.6, y, cz + ((b - 1) * inZ) / 3.6], 2.6, 3.4, 14);
        else if (what === 1)
          for (let a = 0; a < 3; a++) {
            const x = cx + ((a - 1) * cw) / 3.4;
            k.pad("cloth", "#cdbda9", x - 2.4, x + 2.4, y, y + 3, cz - 4, cz + 4, 1.2);
            k.box("leather", ["#3a2a20", "#7a4a2c", "#23262b"][a], x - 1.1, x + 1.1, y + 1.4, y + 3.2, cz - 4.2, cz + 4.2);
            k.drum("shiny", a === 1 ? "#d5d7d8" : GOLD, [x, y + 3.1, cz], 1.9, 0.7, 18);
            k.drum("cloth", "#f3f0e8", [x, y + 3.8, cz], 1.5, 0.06, 18);
          }
        else if (what === 2) for (let a = 0; a < 4; a++) k.ring("shiny", a % 2 ? "#d5d7d8" : GOLD, [cx + ((a % 2) - 0.5) * 5, y + 1.6, cz + (a < 2 ? -3 : 3)], 1.2, 0.22, { seg: 18, tubeSeg: 6 });
        else for (let a = 0; a < 3; a++) k.ring("shiny", GOLD, [cx, y + 0.3, cz], 2.4 + a * 1.9, 0.18, { seg: 30, tubeSeg: 5, rot: [Math.PI / 2, 0, 0] });
      }
  },

  wallRail(k, { w, d, h, full }) {
    const back = -d / 2;
    const t = 2.4;
    const y = h - 13;
    const z = 0.5;
    k.box("main", C, -w / 2, w / 2, h - t, h, back, d / 2);
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 7);
      k.box("metal", C, x - 1.2, x + 1.2, y - 5, h - t, back, back + 0.8);
      k.box("metal", C, x - 0.6, x + 0.6, h - t - 1.4, h - t, back, d / 2 - 3);
      k.rod("metal", C, [x, y, z], [x, h - t, z], 0.8);
    }
    k.rod("metal", C, [-w / 2 + 2, y, z], [w / 2 - 2, y, z], 1.3);
    if (!full) return;
    hangRow(k, ["shirt", "dress"], -w / 2 + 11, w / 2 - 11, y, 0, z, Math.min(21.5, d / 2 - 1), 3);
  },

  pegRail(k, { w, d, h, full }) {
    const back = -d / 2;
    const board = Math.min(10, h * 0.2);
    k.pad("main", C, -w / 2, w / 2, h - board, h, back, back + 2, 0.7);
    const n = Math.max(2, Math.round(w / 18));
    const y = h - board / 2;
    // room at both ends, so a bag on the last peg stays within the board
    const end = Math.min(15, w / 4);
    const xs = Array.from({ length: n }, (_, i) => -w / 2 + end + (i * (w - 2 * end)) / (n - 1));
    for (const x of xs) {
      k.rod("metal", C, [x, y, back + 2], [x, y + 1.2, d / 2 - 1.8], 0.9);
      k.ball("metal", C, [x, y + 1.3, d / 2 - 1.7], 1.7, 14);
    }
    if (!full) return;
    const z = 0;
    xs.forEach((x, i) => {
      const what = i % 5;
      if (what === 0) hung(k, x, y + 1, z, bagColor(0), Math.min(32, h * 0.6));
      else if (what === 1) hat(k, new THREE.Matrix4().compose(new THREE.Vector3(x, y - 8, back + 2.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)), 31, 29, 11, { mat: "cloth", color: "#d3bc97" }, { mat: "cloth", color: DARK });
      else if (what === 2) {
        // a scarf, over the peg
        for (const [dx, len, dz] of [[-2.2, h - board - 1, 0.6], [2, (h - board) * 0.8, -0.8]] as const) slab(k, "cloth", "#7d2f35", [[-2.6, 0], [2.6, 0], [3.4, -len], [-3.4, -len]], 1.4, placeAt(x + dx, y + 1.6, z + dz), 0.4);
        k.pad("cloth", "#7d2f35", x - 5, x + 5, y - 1, y + 3.2, z - 1.4, z + 2.4, 1.6);
      } else if (what === 3) hung(k, x, y + 1, z, bagColor(2), Math.min(26, h * 0.5));
      else {
        // belts
        for (let b = 0; b < 2; b++) {
          k.box("leather", b ? "#2b2725" : "#8b5a35", x - 1.4 + b * 2.2, x + 0.6 + b * 2.2, y - (h - board) * (0.86 + b * 0.05), y + 1, z + b * 0.8, z + 0.4 + b * 0.8);
          k.box("shiny", GOLD, x - 1.8 + b * 2.2, x + 1 + b * 2.2, y - 5, y - 1.6, z + 0.3 + b * 0.8, z + 0.7 + b * 0.8);
        }
      }
    });
  },

  shoeRack(k, { w, d, h, full, taken }, p) {
    const lay = dressingShelving(p);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) k.rod("metal", C, [sx * (w / 2 - 1), 0, sz * (d / 2 - 0.9)], [sx * (w / 2 - 1), h - 1, sz * (d / 2 - 0.9)], 0.9);
      for (const b of lay.boards) k.rod("metal", C, [sx * (w / 2 - 1), b.y0 + 0.6, -d / 2 + 1.2], [sx * (w / 2 - 1), b.y0 + 0.6, d / 2 - 0.9], 0.7);
    }
    for (const b of lay.boards) {
      const n = Math.max(3, Math.round(d / 7));
      const step = d / n;
      for (let i = 0; i < n; i++) k.box("main", C, b.x0, b.x1, b.y0, b.y1, -d / 2 + i * step + 0.5, -d / 2 + (i + 1) * step - 0.5);
    }
    // the top tier stays free, for a bag or a plant
    if (full) lay.spaces.slice(0, -1).forEach((sp, i) => !taken?.has(sp.row) && shoeRow(k, sp.x0 + 1, sp.x1 - 1, sp.y, d / 2, d, sp.clear, i * 2 + 1));
  },

  jewelleryCabinet(k, { w, d, h }) {
    // a slim cabinet on splayed legs; its door is a mirror
    const cd = Math.min(12, d * 0.36);
    const y0 = h * 0.17;
    const zF = cd / 2;
    for (const sx of [-1, 1]) {
      k.beam("metal", C, [sx * (w / 2 - 1.4), y0 + h * 0.25, 0], [sx * (w / 2 - 1.4), 0.6, d / 2 - 1], 2, 2);
      k.beam("metal", C, [sx * (w / 2 - 1.4), y0 + h * 0.25, 0], [sx * (w / 2 - 1.4), 0.6, -d / 2 + 1], 2, 2);
    }
    k.beam("metal", C, [-w / 2 + 1.4, y0 * 0.6, d * 0.3], [w / 2 - 1.4, y0 * 0.6, d * 0.3], 1.4, 1.4);
    k.beam("metal", C, [-w / 2 + 1.4, y0 * 0.6, -d * 0.3], [w / 2 - 1.4, y0 * 0.6, -d * 0.3], 1.4, 1.4);
    k.box("main", C, -w / 2 + 2.6, w / 2 - 2.6, y0, h, -zF, zF - 2);
    const f = 2.6;
    const x = w / 2 - 2.6;
    k.box("main", C, -x, x, y0, y0 + f, zF - 1.8, zF);
    k.box("main", C, -x, x, h - f, h, zF - 1.8, zF);
    for (const s of [-1, 1]) k.box("main", C, s * x, s * (x - f), y0 + f, h - f, zF - 1.8, zF);
    k.box("mirror", C, -x + f, x - f, y0 + f, h - f, zF - 1.6, zF - 0.6);
    k.ball("metal", C, [x - f / 2, y0 + (h - y0) * 0.45, zF + 0.8], 1, 12);
  },

  coatStand(k, { w, d, h, full }) {
    const r = Math.min(w, d) / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.62, 0], [r * 0.62, 1.6], [r * 0.5, 2.6], [r * 0.16, 4], [0, 4]], 36);
    k.rod("main", C, [0, 3, 0], [0, h - 5, 0], 2.1, 1.7, 16);
    k.ball("main", C, [0, h - 3, 0], 3, 16);
    const hook = (a: number, y: number, reach: number) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      k.rod("metal", C, [c * 1.5, y, s * 1.5], [c * reach * 0.7, y - 1.5, s * reach * 0.7], 0.75);
      k.rod("metal", C, [c * reach * 0.7, y - 1.5, s * reach * 0.7], [c * reach, y + 6, s * reach], 0.75);
      k.ball("metal", C, [c * reach, y + 6.6, s * reach], 1.3, 10);
    };
    for (let i = 0; i < 6; i++) hook((i / 6) * Math.PI * 2 + Math.PI / 6, h - 16, r - 1.4);
    for (let i = 0; i < 3; i++) hook((i / 3) * Math.PI * 2 + Math.PI / 2, h * 0.6, r * 0.6);
    if (!full) return;
    // a coat on one side, a bag on the other, a hat on top of a hook
    const coat = dressKit(3);
    slab(coat, "cloth", "#b08c63", [[-6, 0], [6, 0], [15, -6], [18, -58], [13, -60], [11, -20], [14, -98], [-14, -98], [-11, -20], [-13, -60], [-18, -58], [-15, -6]], 7, placeAt(0, 0, -3.5), 2.4);
    k.absorb(coat, new THREE.Matrix4().compose(new THREE.Vector3(-r * 0.42, h - 14, r * 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.85, 0)), new THREE.Vector3(0.86, 1, 1)));
    hung(k, r * 0.55, h - 14, r * 0.35, bagColor(1), 32);
    hat(k, new THREE.Matrix4().compose(new THREE.Vector3(r * 0.1, h - 13, r * 0.62), new THREE.Quaternion().setFromEuler(new THREE.Euler(1.1, 0, 0)), new THREE.Vector3(1, 1, 1)), 28, 27, 11, { mat: "cloth", color: "#5a5048" }, { mat: "cloth", color: "#2b2523" });
  },

  chaise(k, { w, d, h }) {
    const seat = Math.min(43, h * 0.7);
    const leg = 14;
    legs(k, "accent", w / 2 - 12, d / 2 - 10, leg + 1, 4, 2.2, 1.2);
    k.pad("fabric", C, -w / 2 + 4, w / 2, leg, seat - 9, -d / 2 + 2, d / 2 - 1, 4);
    k.pad("fabric", C, -w / 2 + 8, w / 2 - 0.5, seat - 11, seat, -d / 2 + 6, d / 2, 5);
    // the scrolled head end
    const head = dressKit(1);
    slab(head, "fabric", C, [[0, 0], [15, 0], [11, (h - seat) * 0.55], [6, h - seat - 3], [-3, h - seat], [-9, h - seat - 5], [-7, (h - seat) * 0.35], [-3, -seat + leg + 4], [0, -seat + leg + 2]], d - 3, placeAt(0, 0, 0), 2.6);
    k.absorb(head, placeAt(-w / 2 + 9, seat, -d / 2 + 1.5));
    k.rod("fabric", C, [-w / 2 + 6.4, h - 6.4, -d / 2 + 1], [-w / 2 + 6.4, h - 6.4, d / 2 - 1], 6.4, 6.4, 24);
    // a low back that sweeps down from the head
    slab(k, "fabric", C, [[-w / 2 + 10, seat - 12], [w * 0.26, seat - 12], [w * 0.22, seat + 1], [w * 0.05, seat + (h - seat) * 0.3], [-w * 0.18, seat + (h - seat) * 0.62], [-w / 2 + 10, h - 6]], 9, placeAt(0, 0, -d / 2), 2.8);
    k.rod("fabric", C, [-w / 2 + 25, seat + 7, -d / 2 + 14], [-w / 2 + 25, seat + 7, d / 2 - 6], 7, 7, 20);
    for (let i = 0; i < 4; i++) button(k, [-w / 2 + 28 + i * (w * 0.1), seat + (h - seat) * (0.42 - i * 0.07), -d / 2 + 9.2]);
  },

  ottoman(k, { w, d, h }) {
    const leg = Math.min(16, h * 0.36);
    legs(k, "metal", w / 2 - 7, d / 2 - 6, leg + 1, 2.5, 1.2, 0.9);
    k.pad("fabric", C, -w / 2, w / 2, leg, leg + (h - leg) * 0.55, -d / 2, d / 2, 3);
    k.pad("fabric", C, -w / 2 + 0.6, w / 2 - 0.6, leg + (h - leg) * 0.45, h - 0.4, -d / 2 + 0.6, d / 2 - 0.6, 5);
    const nx = Math.max(3, Math.round(w / 17));
    for (let r = 0; r < 3; r++) for (let i = 0; i < nx - (r % 2); i++) button(k, [((i + 0.5 + (r % 2) * 0.5) / nx - 0.5) * (w - 6), h - 0.3, ((r - 1) * d) / 3.6], 1.1);
  },

  vanityChair(k, { w, d, h }) {
    const seat = Math.min(45, h * 0.7);
    const leg = seat - 14;
    legs(k, "metal", w * 0.27, d * 0.25, leg + 1, w * 0.13, 1.3, 0.8);
    const r = Math.min(w, d) / 2;
    k.turned("fabric", C, [0, leg, 1], [[0, 0], [r * 0.7, 0], [r * 0.84, 2], [r * 0.88, 9], [r * 0.82, 12.5], [r * 0.6, 14], [0, 14.4]], 40);
    // the back: padded channels in a shell round the seat
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + ((i - (n - 1) / 2) / (n - 1)) * Math.PI * 1.06;
      const rise = Math.cos(a - Math.PI);
      const top = seat + (h - seat) * (0.36 + 0.64 * Math.max(0, rise));
      const x = Math.sin(a) * (w / 2 - 4.4);
      const z = Math.cos(a) * (d / 2 - 4.4);
      k.rod("fabric", C, [x * 0.9, leg + 3, z * 0.9], [x, top - 4.4, z], 4.7, 5, 14);
      k.ball("fabric", C, [x, top - 4.6, z], 4.95, 14);
    }
  },

  valetStand(k, { w, d, h, full }) {
    const x = w * 0.3;
    for (const s of [-1, 1]) {
      k.beam("main", C, [s * x, 1.4, -d / 2 + 1.5], [s * x, 1.4, d / 2 - 1.5], 2.8, 2.8);
      k.beam("main", C, [s * x, 2, -d * 0.16], [s * x, h - 10, -d * 0.16], 2.6, 2.6);
    }
    for (const y of [12, h * 0.58]) k.rod(y > 20 ? "metal" : "main", C, [-x, y, -d * 0.16], [x, y, -d * 0.16], 1.1);
    // shoe bar at the front, tray at the top, and the shaped hanger
    k.rod("metal", C, [-x, 7, d * 0.18], [x, 7, d * 0.18], 0.8);
    for (const s of [-1, 1]) k.rod("metal", C, [s * x, 2, d * 0.18], [s * x, 7, d * 0.18], 0.8);
    k.box("main", C, -x - 2, x + 2, h * 0.7, h * 0.7 + 1.4, -d * 0.2, d * 0.18);
    for (const z of [-d * 0.2, d * 0.18 - 0.8]) k.box("main", C, -x - 2, x + 2, h * 0.7, h * 0.7 + 3, z, z + 0.8);
    slab(k, "main", C, [[-w / 2, -8], [-w / 2 + 3, -9.4], [-6, -2.6], [6, -2.6], [w / 2 - 3, -9.4], [w / 2, -8], [6, 0], [-6, 0]], 4.6, placeAt(0, h, -d * 0.16 - 2.3), 0.8);
    if (!full) return;
    // tomorrow's outfit: a jacket, trousers over the bar, shoes and a watch
    const z = -d * 0.16;
    slab(k, "cloth", "#39434f", [[-5, 0], [5, 0], [w / 2 - 2.6, -8], [w / 2 - 1.2, -52], [w / 2 - 6, -52], [w / 2 - 8, -20], [w / 2 - 6, -66], [-w / 2 + 6, -66], [-w / 2 + 8, -20], [-w / 2 + 6, -52], [-w / 2 + 1.2, -52], [-w / 2 + 2.6, -8]], 6.4, placeAt(0, h - 1.6, z - 4.6 - 2.6), 1.6);
    slab(k, "cloth", "#6b7480", [[-x + 3, 0], [x - 3, 0], [x - 4, -h * 0.42], [-x + 4, -h * 0.42]], 3.4, placeAt(0, h * 0.58 + 1.6, z + 0.6), 0.7);
    pair(k, "flats", 0, 3, d * 0.1, 27, { mat: "leather", color: "#5b3420" }, { mat: "leather", color: "#2a1d16" }, 5.4);
    k.ring("leather", "#3a2a20", [x * 0.4, h * 0.7 + 2.2, 0], 2.6, 0.55, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.drum("shiny", GOLD, [x * 0.4, h * 0.7 + 2.2, 2.6], 1.5, 0.7, 16);
  },

  dressForm(k, { w, d, h }) {
    const hip = h * 0.5;
    const t = (f: number) => hip + (h * 0.93 - hip) * f;
    const a = (w / 2) * 0.98;
    const b = (d / 2) * 0.72;
    // hips, waist, bust, shoulders and neck
    loft(
      k,
      "fabric",
      C,
      "y",
      ([[0, 0.8, 0.86, 0], [0.06, 0.9, 0.96, 0], [0.18, 0.93, 1, -0.02], [0.34, 0.78, 0.84, 0], [0.44, 0.68, 0.74, 0.02], [0.56, 0.76, 0.86, 0.06], [0.67, 0.88, 1.04, 0.12], [0.76, 0.93, 0.94, 0.06], [0.84, 0.97, 0.76, 0], [0.89, 0.86, 0.62, -0.02], [0.92, 0.56, 0.5, -0.02], [0.945, 0.33, 0.4, 0], [1, 0.28, 0.35, 0.02]] as const).map(([f, rx, rz, z]) => ({ t: t(f), c: [0, z * b], r: [rx * a, rz * b] })),
      { seg: 32 },
    );
    k.drum("accent", C, [0, t(1), 0.02 * b], a * 0.3, h * 0.012, 24);
    k.turned("accent", C, [0, t(1) + h * 0.012, 0], [[0, 0], [1.4, 0], [2.4, h * 0.02], [1.5, h * 0.042], [0, h * 0.058]], 20);
    k.rod("accent", C, [0, h * 0.16, 0], [0, hip + 1, 0], 1.5);
    k.drum("accent", C, [0, hip - 1, 0], a * 0.5, 1.6, 24);
    for (let i = 0; i < 4; i++) {
      const g = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = Math.cos(g) * (w / 2 - 1.4);
      const z = Math.sin(g) * (d / 2 - 1.4);
      k.rod("accent", C, [0, h * 0.18, 0], [x * 0.62, h * 0.09, z * 0.62], 1.4, 1.2);
      k.rod("accent", C, [x * 0.62, h * 0.09, z * 0.62], [x * 1.38, 1.4, z * 1.38], 1.2, 1.1);
      k.ball("accent", C, [x * 1.38, 1.5, z * 1.38], 1.5, 10);
    }
  },

  laundryBasket(k, { w, d, h }) {
    const lid = 3.4;
    const body = h - lid - 0.6;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -w / 2 : 0.6;
      const x1 = s < 0 ? -0.6 : w / 2;
      k.pad("main", C, x0, x1, 0, body, -d / 2 + 0.6, d / 2 - 0.6, 2.4);
      const n = Math.max(4, Math.round(body / 7));
      for (let i = 1; i < n; i++) k.box("main", C, x0 - 0.02, x1 + 0.02, (i * body) / n - 0.4, (i * body) / n + 0.4, -d / 2 + 0.1, d / 2 - 0.1);
      k.pad("accent", C, x0, x1, body, h - 0.6, -d / 2, d / 2, 1.2);
      const cx = (x0 + x1) / 2;
      k.pad("leather", "#7a5236", cx - 5, cx + 5, h - 0.7, h, d / 2 - 9, d / 2 - 6.4, 0.3);
    }
  },

  steamer(k, { w, d, h, full }) {
    const base = Math.min(30, h * 0.2);
    const z = -d * 0.22;
    k.pad("main", C, -w / 2, w / 2, 3, base, -d / 2, d / 2, 5);
    k.pad("glass", "#b9d3dc", -w * 0.36, w * 0.36, base - 2, base + 9, -d * 0.02, d * 0.36, 3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod("cloth", DARK, [sx * (w / 2 - 5) - 1.2, 2.6, sz * (d / 2 - 6)], [sx * (w / 2 - 5) + 1.2, 2.6, sz * (d / 2 - 6)], 2.6, 2.6, 16);
    for (const s of [-1, 1]) k.rod("metal", C, [s * 4, base - 1, z], [s * 4, h - 10, z], 0.9);
    // the hanger at the top, and the steam head on its hose
    k.pad("main", C, -6, 6, h - 12, h - 7, z - 2, z + 2, 1.4);
    for (const s of [-1, 1]) k.rod("metal", C, [0, h - 5, z], [s * (w / 2 - 0.6), h - 13, z], 0.8);
    k.ring("metal", C, [0, h - 3, z], 2.3, 0.45, { seg: 20 });
    const hose = new THREE.CatmullRomCurve3([[w * 0.3, base, 0], [w * 0.44, base + 18, 4], [w * 0.4, h * 0.45, 7], [w * 0.2, h * 0.66, 5], [w * 0.16, h - 24, z + 5]].map(([x, y, q]) => new THREE.Vector3(x, y, q)));
    k.add("cloth", "#55585b", new THREE.TubeGeometry(hose, 36, 1.2, 10));
    k.pad("main", C, w * 0.16 - 5.5, w * 0.16 + 5.5, h - 25, h - 17, z + 2.4, z + 7.4, 1.8);
    if (full) slab(k, "cloth", "#dfe6ea", [[-4, 0], [4, 0], [w / 2 - 2, -7], [w / 2 - 0.5, -40], [w / 2 - 6, -41], [w / 2 - 7, -16], [w / 2 - 6, -66], [-w / 2 + 6, -66], [-w / 2 + 7, -16], [-w / 2 + 6, -41], [-w / 2 + 0.5, -40], [-w / 2 + 2, -7]], 2.2, placeAt(0, h - 6, z - 1.1), 0.6);
  },

  ironingBoard(k, { w, d, h }) {
    const t = 3;
    const r = d / 2;
    // rounded at the nose, squarer at the other end
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 2 + (i / 16) * Math.PI;
      pts.push([w / 2 - r * 1.5 + Math.cos(a) * r * 1.5, Math.sin(a) * r * (0.55 + 0.45 * Math.abs(Math.sin(a)))]);
    }
    pts.push([-w * 0.3, r], [-w / 2 + 14, r], [-w / 2 + 14, -r], [-w * 0.3, -r]);
    const flat = new THREE.Matrix4().compose(new THREE.Vector3(0, h - t, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1));
    slab(k, "main", C, pts, t, flat, 0.9);
    // legs crossing under it, and the rest for the iron at the square end
    for (const s of [-1, 1]) {
      const z = s * d * 0.28;
      k.rod("metal", C, [-w * 0.32, 1.2, z], [w * 0.24, h - t, z * 0.7], 1.1);
      k.rod("metal", C, [w * 0.32, 1.2, z], [-w * 0.24, h - t, z * 0.7], 1.1);
      k.rod("metal", C, [-w / 2 + 14, h - t / 2, z], [-w / 2 + 0.6, h - t / 2, z], 0.6);
    }
    for (const s of [-1, 1]) k.rod("metal", C, [s * w * 0.32, 1.2, -d * 0.42], [s * w * 0.32, 1.2, d * 0.42], 1.2);
    for (const f of [0.6, 5, 9.4]) k.rod("metal", C, [-w / 2 + f, h - t / 2, -d * 0.28], [-w / 2 + f, h - t / 2, d * 0.28], 0.6);
  },
};

/** Everything a piece is made of, one part per material. */
export function buildDressing(p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">, taken?: ReadonlySet<number>) {
  const kind = p.params.dressing && DRESSING_BY_KIND[p.params.dressing] ? p.params.dressing : "shoeRack";
  const k = dressKit(kind.length * 7 + Math.round(p.widthCm));
  RECIPES[kind](k, { w: p.widthCm, d: p.depthCm, h: p.heightCm, full: p.params.filled !== false, taken }, { ...p, params: { ...p.params, dressing: kind } });
  return k.merged();
}

