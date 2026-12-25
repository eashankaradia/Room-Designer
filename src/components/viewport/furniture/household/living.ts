"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, loft, placeAt, slab, type DressKit, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, bottle, pick, posts, tube, wineGlass, type Recipe } from "./parts";

/** Living room pieces, instruments, games and Christmas. */

/** Logs with flames over them, across `w`, standing on y. */
function fire(k: DressKit, y: number, z: number, w: number, h: number) {
  for (const [dx, dz, lean] of [[-0.12, -2, 0.1], [0.12, 2, -0.12], [0, 0.4, 0.3]] as const) {
    const up = dx === 0 ? 5 : 2.4;
    k.rod("cloth", "#4a3527", [-w * 0.36 + dx * w, y + up, z + dz], [w * 0.36 + dx * w * 0.5, y + up + lean * 8, z - dz], 2.4, 2.1, 10);
  }
  k.box("ember", "#c23d10", -w * 0.38, w * 0.38, y, y + 1, z - 5, z + 5);
  for (let i = 0; i < 7; i++) {
    const f = (i - 3) / 3;
    const tall = h * (1 - 0.55 * Math.abs(f)) * k.between(0.75, 1);
    k.turned("ember", i % 2 ? "#ffb13d" : "#ff7a22", [f * w * 0.32, y + 3, z + (i % 3) - 1], [[0, 0], [w * 0.055, tall * 0.18], [w * 0.05, tall * 0.4], [w * 0.018, tall * 0.8], [0, tall]], 10);
  }
}

/** A star or needle-edged cone of greenery: one tier of a fir tree, drooping to its rim. */
function firTier(k: DressKit, y0: number, y1: number, r: number, points: number, turn: number, shade: number) {
  const pos: number[] = [];
  const top = new THREE.Vector3(0, y1, 0);
  const mid = (y1 - y0) * 0.42;
  const at = (i: number, out: number, y: number) => {
    const a = (i / (points * 2)) * Math.PI * 2 + turn;
    return new THREE.Vector3(Math.cos(a) * out, y, Math.sin(a) * out);
  };
  for (let i = 0; i < points * 2; i++) {
    const tip = (n: number) => (n % 2 ? at(n, r * 0.68, y0 + 4) : at(n, r * (0.92 + 0.08 * Math.sin(n * 2.3)), y0));
    const ring = (n: number) => at(n, r * (n % 2 ? 0.44 : 0.5), y0 + mid);
    const [a, b, c, e] = [tip(i), tip(i + 1), ring(i), ring(i + 1)];
    for (const t of [[c, top, e], [a, c, e], [a, e, b], [a, b, at(i, 0.5, y0 + mid * 0.6)]]) for (const v of t) pos.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // lighter at the tips, darker in towards the trunk
  const col = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const v = shade * (0.6 + 0.5 * Math.min(1, Math.hypot(pos[i], pos[i + 2]) / r));
    col.set([v, v, v], i);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  k.add("main", C, g);
}

/** Pieces of a ring between two radii, facing +Z: the beds of a dartboard. */
function bed(k: DressKit, mat: "cloth" | "leather", color: string, cx: number, cy: number, z: number, r0: number, r1: number, a0: number, a1: number) {
  const g = new THREE.RingGeometry(r0, r1, 4, 1, a0, a1 - a0);
  g.translate(cx, cy, z);
  k.add(mat, color, g);
}

export const LIVING = {
  woodStove(k, { w, d, h }) {
    const top = Math.min(62, h * 0.9);
    const zF = d / 2 - 1.5;
    posts(k, "main", w / 2 - 6, d / 2 - 7, 10, 1.8);
    k.pad("main", C, -w / 2 + 2, w / 2 - 2, 8, top - 3, -d / 2 + 2, zF - 1, 1.5);
    k.pad("main", C, -w / 2, w / 2, top - 4, top, -d / 2, d / 2, 1);
    // the door: a frame round the glass, with the fire behind it
    const x = w / 2 - 6;
    const y0 = 17;
    const y1 = top - 9;
    k.box("cloth", "#171412", -x + 3, x - 3, y0 + 3, y1 - 3, zF - 1.2, zF - 0.9);
    for (const s of [-1, 1]) k.box("main", C, s * x, s * (x - 3.4), y0, y1, zF - 1.2, zF + 0.8);
    k.box("main", C, -x, x, y0, y0 + 3.4, zF - 1.2, zF + 0.8);
    k.box("main", C, -x, x, y1 - 3.4, y1, zF - 1.2, zF + 0.8);
    const flat = dressKit(5);
    fire(flat, 0, 0, w - 16, (y1 - y0) * 0.72);
    k.absorb(flat, new THREE.Matrix4().makeTranslation(0, y0 + 3.6, zF - 0.55).multiply(new THREE.Matrix4().makeScale(1, 1, 0.06)));
    k.box("glass", "#e8c9a0", -x + 3.4, x - 3.4, y0 + 3.4, y1 - 3.4, zF, zF + 0.3);
    k.rod("metal", C, [x - 1.7, y0 + 8, zF + 1.4], [x - 1.7, y0 + 17, zF + 1.4], 0.8);
    for (const s of [-1, 0, 1]) k.box("metal", C, s * 6 - 1.6, s * 6 + 1.6, 12.4, 13.4, zF - 1, zF - 0.2);
    if (h < top + 8) return;
    k.drum("main", C, [0, top, -d * 0.08], 8.6, 3, 28);
    k.rod("main", C, [0, top, -d * 0.08], [0, h, -d * 0.08], 6.8, 6.8, 28);
    k.drum("main", C, [0, top + (h - top) * 0.55, -d * 0.08], 7.3, 2, 28);
  },

  fireSurround(k, { w, d, h }) {
    const leg = w * 0.145;
    const back = -d / 2;
    const zF = d / 2 - 12;
    const open = w / 2 - leg;
    const lintel = h * 0.74;
    k.box("accent", C, -w / 2, w / 2, 0, 4, back, d / 2);
    for (const s of [-1, 1]) {
      k.box("main", C, s * open, s * (w / 2 - 3), 4, h - 8, back, zF);
      k.box("main", C, s * (open - 0.6), s * (w / 2 - 2), 4, 14, back, zF + 1.6);
      // a raised panel on each leg
      const [a, b] = [open + 3.5, w / 2 - 6.5];
      for (const q of [a, b]) k.box("main", C, s * q - 0.6, s * q + 0.6, 19, lintel - 4, zF, zF + 1);
      for (const y of [19, lintel - 5]) k.box("main", C, s * a, s * b, y, y + 1.2, zF, zF + 1);
    }
    k.box("main", C, -open, open, lintel, h - 8, back, zF);
    for (const y of [lintel + 3, h - 13]) k.box("main", C, -open + 4, open - 4, y, y + 1.2, zF, zF + 1);
    k.box("main", C, -w / 2 + 2, w / 2 - 2, h - 8, h - 5, back, zF + 3);
    k.box("main", C, -w / 2 + 1, w / 2 - 1, h - 5, h - 3.4, back, zF + 6);
    k.box("main", C, -w / 2, w / 2, h - 3.4, h, back, zF + 9);
    // the slips, the dark opening and the basket
    const slip = Math.min(13, open * 0.24);
    k.box("accent", C, -open, open, 4, lintel, back, back + 3);
    for (const s of [-1, 1]) k.box("accent", C, s * open, s * (open - slip), 4, lintel, back, zF - 3);
    k.box("accent", C, -open + slip, open - slip, lintel - slip, lintel, back, zF - 3);
    k.box("cloth", "#14110f", -open + slip, open - slip, 4, lintel - slip, back + 3, back + 3.6);
    const bx = (open - slip) * 0.72;
    const z = back + 11;
    for (const zz of [z - 6, z + 6]) k.box("leather", BLACK, -bx, bx, 10, 11.4, zz - 0.6, zz + 0.6);
    for (let i = 0; i <= 8; i++) k.box("leather", BLACK, -bx + (i * 2 * bx) / 8 - 0.5, -bx + (i * 2 * bx) / 8 + 0.5, 4, 17, z + 5.6, z + 6.4);
    fire(k, 11, z, bx * 2, (lintel - slip) * 0.42);
  },

  drinksTrolley(k, { w, d, h, full }) {
    const x = w / 2 - 4;
    const z = d / 2 - 2;
    const low = h * 0.24;
    const up = h * 0.74;
    for (const s of [-1, 1])
      for (const q of [-1, 1]) {
        k.rod("metal", C, [s * x, 6, q * z], [s * x, h - 2, q * z], 1);
        k.rod("cloth", BLACK, [s * x - 1.2, 3, q * z], [s * x + 1.2, 3, q * z], 3, 3, 16);
        k.ball("metal", C, [s * x, h - 1.4, q * z], 1.4, 12);
      }
    for (const y of [low, up]) {
      k.box("main", C, -x, x, y, y + 0.8, -z, z);
      for (const r of [y, y + 7]) {
        for (const q of [-1, 1]) k.rod("metal", C, [-x, r, q * z], [x, r, q * z], 0.7);
        for (const s of [-1, 1]) k.rod("metal", C, [s * x, r, -z], [s * x, r, z], 0.7);
      }
    }
    tube(k, "metal", C, [[x, h - 6, -z], [w / 2 - 0.9, h - 5, -z * 0.8], [w / 2 - 0.9, h - 5, z * 0.8], [x, h - 6, z]], 0.9);
    if (!full) return;
    const y = up + 0.8;
    // no taller than the trolley's own posts leave room for
    const tall = Math.min(29, h * 0.35);
    const drinks = ["#2f4632", "#b07a3a", "#dfe7e6", "#6d2230", "#c9a24a"];
    const lowTall = Math.min(tall, up - low - 3);
    for (let i = 0; i < 5; i++) bottle(k, [-x + 8 + i * 9.5, low + 0.8, (i % 2 ? 1 : -1) * z * 0.35], lowTall * (0.82 + ((i * 7) % 4) * 0.06), pick(drinks, i), i % 2 ? "#efe6d6" : "#26241f", pick(drinks, i + 2));
    // a decanter, an ice bucket and glasses on top
    k.turned("glass", "#d9a25a", [-x + 12, y, -z * 0.3], [[0, 0], [6, 0], [6.6, 4], [5, 10], [1.8, 13], [1.8, 17], [2.6, 18]], 22);
    k.ball("glass", "#f1f4f4", [-x + 12, y + 18.5, -z * 0.3], 2, 12);
    k.turned("shiny", STEEL, [-1, y, -z * 0.2], [[0, 0], [6.4, 0], [8, 13], [7.4, 13], [6, 1], [0, 1]], 26);
    for (let i = 0; i < 4; i++) wineGlass(k, [x - 19 + (i % 2) * 10, y, i < 2 ? -z * 0.45 : z * 0.35], 14.5);
    k.ball("cloth", "#d9b23c", [-x + 24, y + 3, z * 0.5], [3.4, 2.8, 2.8], 14);
    k.ball("cloth", "#8fae4f", [-x + 16, y + 2.6, z * 0.55], [2.8, 2.5, 2.5], 14);
  },

  consoleTable(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, h - 3.4, h, -d / 2, d / 2, 0.6);
    const [x, z] = [w / 2 - 3, d / 2 - 2.4];
    posts(k, "metal", x, z, h - 3.4, 1.1, { square: true });
    for (const y of [h - 4.6, 15]) {
      for (const q of [-1, 1]) k.box("metal", C, -x, x, y - 1, y + 1, q * z - 1, q * z + 1);
      for (const s of [-1, 1]) k.box("metal", C, s * x - 1, s * x + 1, y - 1, y + 1, -z, z);
    }
    k.box("main", C, -x + 1, x - 1, 16, 18, -z - 1, z + 1);
  },

  nestTables(k, { w, d, h }) {
    const table = (x0: number, x1: number, z0: number, z1: number, y: number) => {
      const cz = (z0 + z1) / 2;
      k.pad("main", C, x0, x1, y - 2.6, y, z0, z1, 0.8);
      const x = (x1 - x0) / 2 - 2.4;
      const cx = (x0 + x1) / 2;
      const z = (z1 - z0) / 2 - 2.2;
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) k.box("metal", C, cx + s * x - 0.9, cx + s * x + 0.9, 0, y - 2.6, cz + q * z - 0.9, cz + q * z + 0.9);
        k.box("metal", C, cx + s * x - 0.9, cx + s * x + 0.9, 0, 1.8, cz - z, cz + z);
        k.box("metal", C, cx + s * x - 0.9, cx + s * x + 0.9, y - 4.4, y - 2.6, cz - z, cz + z);
      }
    };
    table(-w / 2, w / 2, -d / 2, d / 2 - 14, h);
    table(-w / 2 + 6, w / 2 - 6, -d / 2 + 8, d / 2, h - 8);
  },

  rockingChair(k, { w, d, h }) {
    const seat = Math.min(44, h * 0.7) - 6;
    const x = w / 2 - 6;
    // rockers: long bows on the floor
    for (const s of [-1, 1]) tube(k, "main", C, [[s * x, 9, -d / 2 + 1], [s * x, 3.4, -d * 0.26], [s * x, 1.6, 0], [s * x, 3.2, d * 0.24], [s * x, 8, d / 2 - 1]], 1.6, { seg: 30 });
    const zF = d * 0.24;
    const zB = -d * 0.2;
    for (const s of [-1, 1]) {
      k.rod("main", C, [s * x, 3, zF], [s * x, seat + 20, zF], 1.7, 1.5);
      k.rod("main", C, [s * x, 3, zB], [s * (x - 3), h - 6, -d * 0.4], 1.8, 1.5);
      tube(k, "main", C, [[s * (x - 1), seat + 23, -d * 0.28], [s * w * 0.48, seat + 22, -d * 0.05], [s * w * 0.48, seat + 21, zF + 4]], 1.9);
      k.rod("main", C, [s * x, 16, zB], [s * x, 16, zF], 1);
    }
    k.rod("main", C, [-x, 14, zF], [x, 14, zF], 1.1);
    k.pad("main", C, -x - 1, x + 1, seat - 3, seat, zB - 3, zF + 5, 1.4);
    k.pad("accent", C, -x + 2, x - 2, seat, seat + 6, zB, zF + 4, 2.8);
    // the back leans: slats between two rails, and a cushion
    const lean = (f: number): number => zB - 1 + f * (-d * 0.4 - zB + 1);
    for (const f of [0.18, 0.98]) k.beam("main", C, [-x + 2.5, seat + f * (h - 6 - seat), lean(f)], [x - 2.5, seat + f * (h - 6 - seat), lean(f)], f > 0.5 ? 7 : 3.4, 2.2);
    for (let i = 0; i < 6; i++) k.beam("main", C, [-x + 8 + (i * (2 * x - 16)) / 5, seat + 0.18 * (h - 6 - seat), lean(0.18)], [-x + 8 + (i * (2 * x - 16)) / 5, h - 8, lean(0.97)], 2.4, 1.2);
    k.pad("accent", C, -x + 5, x - 5, seat + 9, seat + 9 + (h - seat) * 0.52, lean(0.45) + 0.6, lean(0.45) + 6.4, 2.8, { rot: [-Math.atan2(d * 0.2, h - seat), 0, 0] });
  },

  beanbag(k, { w, d, h }) {
    const s = (t: number, rx: number, rz: number, z: number) => ({ t: t * h, c: [0, z * d] as [number, number], r: [rx * w, rz * d] as [number, number] });
    loft(k, "fabric", C, "y", [s(0, 0.38, 0.38, 0), s(0.05, 0.46, 0.46, 0), s(0.2, 0.5, 0.5, 0), s(0.38, 0.47, 0.46, -0.02), s(0.52, 0.41, 0.36, -0.1), s(0.66, 0.35, 0.26, -0.18), s(0.8, 0.28, 0.19, -0.23), s(0.92, 0.18, 0.13, -0.26), s(1, 0.06, 0.05, -0.27)], { seg: 40 });
    // seams running up it
    for (const a of [0.25, 0.75, 1.25, 1.75]) {
      const [c, q] = [Math.cos(a * Math.PI), Math.sin(a * Math.PI)];
      tube(k, "accent", C, [[c * w * 0.46, h * 0.05, q * d * 0.46], [c * w * 0.5, h * 0.2, q * d * 0.5], [c * w * 0.47, h * 0.38, q * d * 0.46 - d * 0.02], [c * w * 0.41, h * 0.52, q * d * 0.36 - d * 0.1], [c * w * 0.35, h * 0.66, q * d * 0.26 - d * 0.18], [c * w * 0.28, h * 0.8, q * d * 0.19 - d * 0.23], [c * w * 0.18, h * 0.92, q * d * 0.13 - d * 0.26]], 0.5);
    }
    k.ball("accent", C, [0, h * 0.985, -d * 0.27], [w * 0.05, h * 0.02, d * 0.05], 12);
  },

  roomDivider(k, { w, d, h }) {
    const n = Math.max(2, Math.round(w / 42));
    const step = w / n;
    const zz = d / 2 - 1.4;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const len = Math.hypot(step, 2 * zz);
      const p = dressKit(i + 1);
      const f = 3.2;
      for (const s of [-1, 1]) p.box("main", C, s * (len / 2 - 0.3), s * (len / 2 - f), 0, h, -1.3, 1.3);
      for (const [a, b] of [[8, 12], [h * 0.36, h * 0.36 + 3], [h - 4, h - 0.6]]) p.box("main", C, -len / 2 + f, len / 2 - f, a, b, -1.1, 1.1);
      p.box("accent", C, -len / 2 + f, len / 2 - f, 12, h - 4, -0.3, 0.3);
      for (let j = 1; j < 4; j++) p.box("main", C, -len / 2 + f + (j * (len - 2 * f)) / 4 - 0.4, -len / 2 + f + (j * (len - 2 * f)) / 4 + 0.4, 12, h - 4, -0.8, 0.8);
      k.absorb(p, placeAt(-w / 2 + (i + 0.5) * step, 0, 0, Math.atan2(side * 2 * zz, step)));
    }
  },

  piano(k, { w, d, h }) {
    const back = -d / 2;
    const body = back + d * 0.55;
    const key = h * 0.6;
    const zK = d / 2 - 2;
    for (const s of [-1, 1]) {
      k.box("main", C, (s * w) / 2, s * (w / 2 - 4), 0, h - 3, back, body);
      k.pad("main", C, s > 0 ? w / 2 - 5 : -w / 2, s > 0 ? w / 2 : -w / 2 + 5, key - 7, key + 6, body - 1, zK + 1, 1.6);
      k.turned("main", C, [s * (w / 2 - 5), 0, zK - 5], [[0, 0], [2.6, 0], [2, 4], [3, 10], [2, 20], [2.6, key - 20], [3.8, key - 7]], 16);
      k.box("main", C, s * (w / 2 - 8), s * (w / 2 - 2), 0, 5, body - 1, zK);
    }
    k.box("main", C, -w / 2 + 4, w / 2 - 4, 8, h - 3, back, body - 1.5);
    // panels: a frame above and below the keys
    for (const [y0, y1] of [[12, key - 11], [key + 9, h - 7]] as const) {
      for (const s of [-1, 1]) k.box("main", C, s * (w / 2 - 9), s * (w / 2 - 10.4), y0, y1, body - 1.5, body - 0.6);
      for (const y of [y0, y1 - 1.4]) k.box("main", C, -w / 2 + 9, w / 2 - 9, y, y + 1.4, body - 1.5, body - 0.6);
    }
    k.pad("main", C, -w / 2, w / 2, h - 3.4, h, back, body + 2, 1);
    k.box("main", C, -w / 2 + 4, w / 2 - 4, key - 7, key - 2, body - 2, zK);
    k.box("main", C, -w / 2 + 5, w / 2 - 5, key - 2, key + 1.4, zK - 1.6, zK);
    // the keyboard: 52 white keys, and black ones in twos and threes
    const x0 = -w / 2 + 7;
    const kw = (w - 14) / 52;
    k.box("cloth", "#8e2f36", x0, w / 2 - 7, key + 1, key + 1.3, body - 1, body - 0.2);
    for (let i = 0; i < 52; i++) {
      k.box("leather", "#f7f4ec", x0 + i * kw + 0.06, x0 + (i + 1) * kw - 0.06, key - 2, key + 0.8, body - 1, zK - 2);
      if ([0, 2, 3, 5, 6].includes(i % 7) && i < 51) k.box("leather", "#15130f", x0 + (i + 1) * kw - kw * 0.28, x0 + (i + 1) * kw + kw * 0.28, key + 0.8, key + 1.9, body - 1, body - 1 + (zK - 1 - body) * 0.62);
    }
    // the lid folded back, a music desk with a sheet on it, and pedals
    k.box("main", C, -w / 2 + 5, w / 2 - 5, key + 3, key + 12, body - 1.4, body + 0.2);
    k.box("main", C, -24, 24, key + 13, key + 14.4, body - 1, body + 4);
    k.box("cloth", "#f8f5ed", -21, -0.2, key + 14.4, key + 40 > h - 5 ? h - 5 : key + 40, body, body + 0.4, { rot: [-0.06, 0, 0] });
    k.box("cloth", "#f8f5ed", 0.2, 21, key + 14.4, key + 40 > h - 5 ? h - 5 : key + 40, body, body + 0.4, { rot: [-0.06, 0, 0] });
    for (let r = 0; r < 5; r++) for (const s of [-1, 1]) k.box("cloth", "#8b877e", s * 10.6 - 8, s * 10.6 + 8, key + 18 + r * 4, key + 18.5 + r * 4, body + 0.7, body + 0.9);
    for (const s of [-1, 0, 1]) k.pad("metal", C, s * 6 - 1.6, s * 6 + 1.6, 3, 4.6, body - 2, body + 8, 0.7);
  },

  guitar(k, { w, d, h }) {
    const g = dressKit(3);
    const bodyH = h * 0.47;
    const a = w / 2;
    const half: Array<[number, number]> = [[0, 0], [0.5, 0.01], [0.84, 0.09], [1, 0.24], [0.94, 0.38], [0.74, 0.5], [0.62, 0.58], [0.64, 0.66], [0.74, 0.76], [0.74, 0.87], [0.56, 0.96], [0.24, 1], [0, 1]];
    const smooth = new THREE.SplineCurve(half.map(([x, y]) => new THREE.Vector2(x * a, y * bodyH))).getPoints(44).map((p): [number, number] => [p.x, p.y]);
    const outline = [...smooth, ...smooth.slice(1, -1).map(([x, y]) => [-x, y] as [number, number]).reverse()];
    slab(g, "accent", C, outline, 9, placeAt(0, 0, -9.4));
    slab(g, "main", C, outline, 0.5, placeAt(0, 0, -0.4));
    const hole = bodyH * 0.62;
    g.rod("cloth", BLACK, [0, hole, 0], [0, hole, 0.25], 4.8, 4.8, 28);
    g.ring("leather", "#e9dcc0", [0, hole, 0.2], 5.4, 0.35, { seg: 32, tubeSeg: 6 });
    g.box("accent", C, -6, 6, bodyH * 0.27, bodyH * 0.27 + 2, 0, 1);
    // neck, frets, head and pegs
    const nut = h * 0.86;
    g.box("accent", C, -2.6, 2.6, bodyH * 0.72, nut, -1.6, 1.2);
    for (let i = 0; i < 13; i++) g.box("shiny", STEEL, -2.6, 2.6, nut - (nut - bodyH * 0.8) * (1 - Math.pow(0.9, i)) * 1.35, nut - (nut - bodyH * 0.8) * (1 - Math.pow(0.9, i)) * 1.35 + 0.25, 1.2, 1.35);
    slab(g, "accent", C, [[-2.8, 0], [2.8, 0], [4, 4], [3.6, h - nut - 1], [-3.6, h - nut - 1], [-4, 4]], 1.8, new THREE.Matrix4().makeTranslation(0, nut, -1.2).multiply(new THREE.Matrix4().makeRotationX(-0.12)));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.ball("shiny", STEEL, [s * 5, nut + 4 + i * 3.2, -1.4], [1.1, 0.8, 0.5], 8);
    for (let i = 0; i < 6; i++) g.rod("shiny", "#e8e4d8", [-2 + i * 0.8, bodyH * 0.27 + 1, 1.1], [-1.7 + i * 0.68, nut, 1.5], 0.08, 0.08, 4);
    const lean = 0.17;
    k.absorb(g, new THREE.Matrix4().makeTranslation(0, 8, d * 0.18).multiply(new THREE.Matrix4().makeRotationX(-lean)).multiply(new THREE.Matrix4().makeScale(1, (h - 8) / h / Math.cos(lean), 1)));
    // the stand: an A at the back, cradle arms at the front
    for (const s of [-1, 1]) {
      k.rod("leather", BLACK, [s * w * 0.36, 0.8, d / 2 - 1], [s * 5, h * 0.4, -d * 0.2], 0.9);
      k.rod("leather", BLACK, [s * w * 0.3, 7, d * 0.24], [s * w * 0.3, 7, d * 0.02], 0.9);
      k.rod("leather", BLACK, [s * w * 0.3, 7, d / 2 - 4.5], [s * w * 0.3, 11, d / 2 - 4], 0.9);
    }
    k.rod("leather", BLACK, [0, h * 0.4, -d * 0.2], [0, 0.8, -d / 2 + 1], 0.9);
    k.rod("leather", BLACK, [-6, h * 0.4, -d * 0.2], [6, h * 0.4, -d * 0.2], 1.1);
    k.rod("leather", BLACK, [-w * 0.32, 6.6, d * 0.24], [w * 0.32, 6.6, d * 0.24], 0.9);
  },

  poolTable(k, { w, d, h }) {
    const rail = 11;
    const cloth = h - 4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turned("main", C, [sx * (w / 2 - 16), 0, sz * (d / 2 - 16)], [[0, 0], [5, 0], [6, 3], [4.4, 8], [6.5, 20], [8, h * 0.5], [6.5, h - 26], [9, h - 22]], 20);
    k.pad("main", C, -w / 2 + 5, w / 2 - 5, h - 24, h - 6, -d / 2 + 5, d / 2 - 5, 2);
    k.box("accent", C, -w / 2 + rail - 3, w / 2 - rail + 3, h - 8, cloth, -d / 2 + rail - 3, d / 2 - rail + 3);
    // rails with cushions, broken by the pockets
    const px = w / 2 - rail;
    const pz = d / 2 - rail;
    for (const s of [-1, 1]) {
      k.pad("main", C, -w / 2, w / 2, h - 9, h, s > 0 ? pz : -d / 2, s > 0 ? d / 2 : -pz, 1.6);
      k.pad("main", C, s > 0 ? px : -w / 2, s > 0 ? w / 2 : -px, h - 9, h, -d / 2, d / 2, 1.6);
      k.box("accent", C, s * px, s * (px - 4), cloth, h - 0.6, -pz + 7, pz - 7);
      for (const q of [-1, 1]) k.box("accent", C, q * 6, q * (px - 7), cloth, h - 0.6, s * pz, s * (pz - 4));
      for (const f of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) k.drum("leather", "#efe6d6", [f * px, h, s * (d / 2 - rail / 2)], 0.8, 0.12, 8);
    }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.drum("cloth", "#0f0e0d", [sx * (px - 1), cloth, sz * (pz + (sx ? -1 : 1.5))], 5.6, h - cloth + 0.15, 20);
    // racked balls, the cue ball and a cue
    const r = 2.6;
    const balls = ["#d8b13a", "#2f4f8a", "#b23a34", "#5a3a72", "#d9762f", "#2f6b4f", "#7d2f35", "#1b1a19"];
    let n = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j <= i; j++) k.ball("shiny", pick(balls, n++ * 3 + i), [px * 0.45 + i * r * 1.74, cloth + r, (j - i / 2) * r * 2.04], r, 14);
    k.ball("leather", "#f6f2e8", [-px * 0.5, cloth + r, 6], r, 14);
    k.rod("leather", "#caa36c", [-px * 0.56, cloth + r + 1, 8], [-px * 0.56 - 74, h + 1.2, 38], 0.6, 1.3, 10);
  },

  dartboard(k, { w, d, h }) {
    const r = Math.min(w, h) / 2;
    const cy = h / 2;
    const back = -d / 2;
    const zF = back + 4;
    k.rod("main", C, [0, cy, back], [0, cy, zF], r, r, 48);
    const seg = (Math.PI * 2) / 20;
    for (let i = 0; i < 20; i++) {
      const a = i * seg - seg / 2 + Math.PI / 2;
      const dark = i % 2 === 0;
      const plain = dark ? "#1d1b19" : "#e8dcc0";
      const ringed = dark ? "#b03a34" : "#2f7a4f";
      bed(k, "cloth", plain, 0, cy, zF + 0.05, r * 0.07, r * 0.46, a, a + seg);
      bed(k, "cloth", ringed, 0, cy, zF + 0.05, r * 0.46, r * 0.5, a, a + seg);
      bed(k, "cloth", plain, 0, cy, zF + 0.05, r * 0.5, r * 0.75, a, a + seg);
      bed(k, "cloth", ringed, 0, cy, zF + 0.05, r * 0.75, r * 0.79, a, a + seg);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.rod("metal", C, [c * r * 0.07, cy + s * r * 0.07, zF + 0.1], [c * r * 0.8, cy + s * r * 0.8, zF + 0.1], 0.08, 0.08, 4);
      const m = a + seg / 2;
      k.box("leather", "#e6e2d6", Math.cos(m) * r * 0.89 - 0.9, Math.cos(m) * r * 0.89 + 0.9, cy + Math.sin(m) * r * 0.89 - 1.2, cy + Math.sin(m) * r * 0.89 + 1.2, zF, zF + 0.12);
    }
    k.rod("cloth", "#2f7a4f", [0, cy, zF], [0, cy, zF + 0.15], r * 0.07, r * 0.07, 18);
    k.rod("cloth", "#b03a34", [0, cy, zF], [0, cy, zF + 0.22], r * 0.03, r * 0.03, 14);
    for (const q of [0.46, 0.5, 0.75, 0.79]) k.ring("metal", C, [0, cy, zF + 0.1], r * q, 0.09, { seg: 60, tubeSeg: 4 });
    // three darts
    for (const [x, y, col] of [[1.4, 1, "#c2473d"], [-3, 6, "#5d8aa8"], [4, 12, "#e0b45c"]] as const) {
      k.rod("shiny", STEEL, [x, cy + y, zF], [x, cy + y - 0.2, d / 2 - 1.2], 0.25, 0.35, 8);
      for (const t of [0, Math.PI / 2]) k.box("leather", col, x - 0.9, x + 0.9, cy + y - 0.25, cy + y - 0.15, d / 2 - 1.4, d / 2, { rot: [0, 0, t] });
    }
  },

  christmasTree(k, { w, d, h, full }) {
    const r = Math.min(w, d) / 2;
    // a basket for a stand, then tier on tier up to the star
    k.turned("cloth", "#b59466", [0, 0, 0], [[0, 0], [r * 0.34, 0], [r * 0.38, h * 0.09], [r * 0.34, h * 0.09], [r * 0.3, 1], [0, 1]], 26);
    for (let i = 1; i < 4; i++) k.ring("cloth", "#8b6a43", [0, (i * h * 0.09) / 4, 0], r * (0.34 + 0.01 * i), 0.5, { rot: [Math.PI / 2, 0, 0], seg: 28, tubeSeg: 5 });
    k.rod("cloth", "#5b4030", [0, 1, 0], [0, h * 0.9, 0], h * 0.016, 0.8, 10);
    const n = 9;
    const [lo, hi] = [h * 0.12, h * 0.95];
    const radius = (f: number) => r * (1 - f * 0.9);
    for (let i = 0; i < n; i++) {
      const f = i / n;
      firTier(k, lo + f * (hi - lo), lo + (f + 1.75 / n) * (hi - lo) > hi ? hi : lo + (f + 1.75 / n) * (hi - lo), radius(f), 15 - Math.floor(i * 0.9), i * 0.7, 0.82 + (i % 3) * 0.1);
    }
    const star = (s: number, z: number) => {
      const pts = Array.from({ length: 10 }, (_, i): [number, number] => [Math.sin((i / 10) * Math.PI * 2) * s * (i % 2 ? 0.42 : 1), Math.cos((i / 10) * Math.PI * 2) * s * (i % 2 ? 0.42 : 1)]);
      slab(k, "shiny", "#dfb64c", pts, 1.6, placeAt(0, h - s, z - 0.8), 0.4);
    };
    star(h * 0.036, 0);
    if (!full) return;
    const colours = ["accent", "#dfb64c", "accent", "#efe9dc"] as const;
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const y = lo + f * (hi - lo);
      const rr = radius(f);
      const baubles = Math.max(3, 9 - i);
      for (let j = 0; j < baubles; j++) {
        const a = (j / baubles) * Math.PI * 2 + i * 1.9;
        const c = colours[(i + j) % 4];
        const size = 3.3 - f * 1.2;
        const at: V3 = [Math.cos(a) * rr * 0.84, y - size * 0.4, Math.sin(a) * rr * 0.84];
        if (c === "accent") k.ball("metal", C, at, size, 12);
        else k.ball("shiny", c, at, size, 12);
      }
      // little warm lights: they glow, but light nothing (see DressingModel)
      const lights = Math.max(5, 20 - i * 2);
      for (let j = 0; j < lights; j++) {
        const a = (j / lights) * Math.PI * 2 + i * 0.8;
        const out = rr * (0.66 + (j % 3) * 0.08);
        k.ball("glow", C, [Math.cos(a) * out, y + ((hi - lo) / n) * (0.42 + (j % 2) * 0.24), Math.sin(a) * out], 0.95, 6);
      }
    }
  },

  wreath(k, { w, d, h }) {
    const r = Math.min(w, h) / 2;
    const ringR = r * 0.7;
    const cy = h - r;
    const back = -d / 2;
    k.ring("cloth", "#5b4030", [0, cy, back + 3], ringR, 1.6, { seg: 30 });
    // sprigs lying round the ring, each a pointed leaf with a fold down its middle, seen from both sides
    const n = 330;
    for (let i = 0; i < n; i++) {
      const row = (i % 5) - 2;
      const a = ((Math.floor(i / 5) + row * 0.4) / (n / 5)) * Math.PI * 2;
      const rad = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      const c = rad.clone().multiplyScalar(ringR + (row * 0.075 + k.between(-0.035, 0.035)) * r).add(new THREE.Vector3(0, cy, back + 3.6 - Math.abs(row) * 0.8));
      const dir = new THREE.Vector3(-rad.y, rad.x, 0).addScaledVector(rad, row * 0.42 + k.between(-0.25, 0.25)).setLength(r * k.between(0.17, 0.24));
      dir.z = k.between(0.3, 2);
      const side = dir.clone().cross(new THREE.Vector3(0, 0, 1)).setLength(r * 0.055);
      const mid = c.clone().addScaledVector(dir, 0.45);
      const [tip, p, q] = [c.clone().add(dir), mid.clone().add(side), mid.clone().sub(side)];
      mid.z += 0.6;
      const pos = [[c, p, mid], [mid, p, tip], [c, mid, q], [mid, tip, q]].flatMap(([x, y, z]) => [x, y, z, x, z, y]).flatMap((v) => v.toArray());
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.length).fill(k.between(0.6, 1.15)), 3));
      k.add("main", C, g);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      for (let j = 0; j < 3; j++) k.ball("leather", "#a8262c", [Math.cos(a) * ringR + (j - 1) * 1.7, cy + Math.sin(a) * ringR + (j % 2) * 1.6, back + 7], 1.05, 8);
    }
    // the bow, at the bottom
    const by = cy - ringR;
    for (const s of [-1, 1]) {
      k.ring("accent", C, [s * r * 0.2, by + 1, d / 2 - 2.4], r * 0.13, 1.1, { seg: 18, rot: [0, 0.2 * s, 0] });
      slab(k, "accent", C, [[0, 0], [s * 3.4, 0], [s * r * 0.3, -r * 0.3], [s * r * 0.18, -r * 0.27]], 0.6, placeAt(0, by, d / 2 - 2.8));
    }
    k.ball("accent", C, [0, by + 0.6, d / 2 - 2], [2.3, 2.1, 2], 12);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;
