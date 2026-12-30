"use client";

import type { Look, Stuff } from "@/lib/furniture/stuff";
import { DARK, GOLD, bag, dressKit, foldedStack, hang, hat, pair, placeAt, type DressKit } from "../dressing/shapes";

/**
 * Draws the things put away in storage (lib/furniture/stuff.ts), as many as
 * fit side by side in the width each is given. Everything in a piece ends up
 * in a mesh or two per material, so a full wardrobe costs a few draws.
 */

/** Where one kind of thing goes: x0..x1 along the shelf, z0..z1 front to back, standing on y with `clear` above. */
export interface Slot {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  clear: number;
}

type Paint = (i: number) => string;

/** Evenly spaced places for things `w` wide: at least one if it can be squeezed in, no more than `most`. */
function places(s: Slot, w: number, gap: number, most = 40): Array<{ x: number; w: number }> {
  const room = s.x1 - s.x0;
  const n = Math.max(1, Math.min(most, Math.floor((room + gap) / (w + gap))));
  const each = Math.min(w, room);
  const used = n * each + (n - 1) * gap;
  const from = s.x0 + (room - used) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: from + each / 2 + i * (each + gap), w: each }));
}

/** How many rows go front to back, and the middle of each. */
function rows(s: Slot, d: number, most = 3): number[] {
  const depth = s.z1 - s.z0;
  const n = Math.max(1, Math.min(most, Math.floor(depth / (d + 0.6))));
  const front = s.z1 - 1.2 - Math.min(d, depth - 1.5) / 2;
  return Array.from({ length: n }, (_, i) => front - i * (d + 0.6));
}

type Of<K extends Look["as"]> = Extract<Look, { as: K }>;

function drawRound(k: DressKit, s: Slot, l: Of<"round">, paint: Paint) {
  const lying = l.h > s.clear - 0.5;
  const mat = l.glass ? "glass" : "leather";
  // too tall to stand (bottles in a drawer): they lie down, necks to the back
  if (lying && l.h > l.r * 2.6) {
    const r = Math.min(l.r, s.clear / 2 - 0.2);
    const len = Math.min(l.h, s.z1 - s.z0 - 2);
    places(s, r * 2, 0.8).forEach(({ x }, i) => {
      const z = s.z1 - 1;
      k.rod(mat, paint(i), [x, s.y + r, z], [x, s.y + r, z - len * (l.neck ? 0.66 : 0.85)], r, r, 14);
      k.rod(l.neck ? mat : "leather", l.neck ? paint(i) : (l.cap ?? paint(i)), [x, s.y + r, z - len * (l.neck ? 0.66 : 0.85)], [x, s.y + r, z - len], l.neck ? r : r * 0.9, l.neck ?? r * 0.9, 14);
    });
    return;
  }
  const h = Math.min(l.h, s.clear - 0.4);
  const ear = l.ear ? 2.2 : 0;
  let i = 0;
  rows(s, l.r * 2, l.glass ? 2 : 3).forEach((z, back) => {
    for (const { x } of places(s, l.r * 2 + ear, 1)) {
      const high = Math.max(1, Math.min(l.high ?? 2, Math.floor((s.clear - 0.4) / l.h)));
      for (let j = 0; j < high; j++) {
        // things at the back are glimpsed, so only the front ones differ in number
        if (j && (i + back) % 3 === 0) continue;
        const y = s.y + j * h;
        const c = paint(i + j);
        const cx = x - ear / 2;
        if (l.flare === 0) k.ball("leather", c, [cx, y + h / 2, z], [l.r, h / 2, l.r], 14);
        else if (l.neck) {
          const body = h * (l.spray ? 0.7 : 0.64);
          k.turned(mat, c, [cx, y, z], [[0, 0], [l.r * 0.94, 0], [l.r, h * 0.04], [l.r, body * 0.88], [l.neck, body * 1.12], [l.neck, h * 0.92], [0, h * 0.92]], 16);
          if (l.spray) k.pad("cloth", "#f4f3ef", cx - 1.3, cx + 1.3, y + h * 0.86, y + h, z - 1.6, z + 3.4, 0.6);
          else if (l.cap) k.drum("leather", l.cap, [cx, y + h * 0.9, z], l.neck * 1.2, h * 0.1, 12);
          if (l.spray || l.cap) k.drum("cloth", "#f4f1ea", [cx, y + body * 0.25, z], l.r * 1.015, body * 0.42, 16);
        } else {
          const cap = l.cap ? Math.min(1.8, h * 0.16) : 0;
          k.drum(mat, c, [cx, y, z], l.r / (l.flare ?? 1), h - cap - 0.1, 16, l.r);
          if (l.cap) k.drum("leather", l.cap, [cx, y + h - cap - 0.1, z], l.r * 0.96, cap, 16);
          if (l.ear) k.ring("leather", c, [cx + l.r + 0.7, y + h * 0.5, z], h * 0.27, 0.55, { seg: 14, tubeSeg: 6 });
          if (l.ear) k.drum("cloth", "#4a3a30", [cx, y + h - 0.1, z], l.r * 0.86, 0.12, 16);
        }
        i++;
      }
    }
  });
}

function drawBox(k: DressKit, s: Slot, l: Of<"box">, paint: Paint) {
  const h = Math.min(l.h, s.clear - 0.5);
  const d = Math.min(l.d, s.z1 - s.z0 - 1.5);
  const high = Math.max(1, Math.min(l.high ?? 3, Math.floor((s.clear - 0.5) / h)));
  let i = 0;
  rows(s, d, 2).forEach((z) => {
    for (const { x, w } of places(s, l.w, 1.4)) {
      for (let j = 0; j < high; j++) {
        const y = s.y + j * h;
        const c = paint(i++);
        const dx = j ? k.between(-0.4, 0.4) : 0;
        const [a, b, zb, zf] = [x + dx - w / 2 + 0.3, x + dx + w / 2 - 0.3, z - d / 2 + 0.3, z + d / 2 - 0.3];
        const lid = l.lid ? Math.min(3.4, h * 0.26) : 0;
        k.box("cloth", c, a, b, y, y + h - lid - 0.1, zb, zf);
        if (lid) k.box("cloth", c, a - 0.3, b + 0.3, y + h - lid - 0.1, y + h - 0.1, zb - 0.3, zf + 0.3);
        if (l.label) {
          const lw = Math.min(7, w * 0.4);
          const mid = y + (h - lid) * 0.5;
          const lh = Math.min(4, (h - lid) * 0.55);
          k.box("cloth", "#fbf9f4", (a + b) / 2 - lw / 2, (a + b) / 2 + lw / 2, mid - lh / 2, mid + lh / 2, zf, zf + 0.15);
          k.box("cloth", DARK, (a + b) / 2 - lw * 0.36, (a + b) / 2 + lw * 0.2, mid - lh * 0.08, mid + lh * 0.08, zf + 0.15, zf + 0.2);
        }
        if (l.handle) k.ring("shiny", "#b9b6b0", [(a + b) / 2, y + h - 1.5, z], 3, 0.4, { seg: 16, tubeSeg: 6, arc: Math.PI });
      }
    }
  });
}

function drawSpines(k: DressKit, s: Slot, l: Of<"spines">, paint: Paint) {
  const depth = s.z1 - s.z0 - 1.5;
  // too tall to stand: laid flat in a pile, or face up in a drawer
  if (l.h[0] > s.clear) {
    const w = Math.min(l.h[0], s.x1 - s.x0);
    const d = Math.min(l.d, depth);
    places(s, w, 2).forEach(({ x }, n) => {
      let y = s.y;
      for (let i = 0; i < 8; i++) {
        const t = k.between(...l.t);
        if (y + t > s.y + s.clear - 0.4) break;
        k.box("cloth", paint(n * 3 + i), x - w / 2 + k.between(0, 1.2), x + w / 2 - k.between(0, 1.2), y, y + t - 0.1, s.z1 - 1 - d, s.z1 - 1);
        y += t;
      }
    });
    return;
  }
  const d = Math.min(l.d, depth);
  let x = s.x0;
  for (let i = 0; i < 160; i++) {
    const t = k.between(...l.t);
    if (x + t > s.x1) break;
    const h = Math.min(s.clear - 0.6, k.between(...l.h));
    const back = l.h[1] - l.h[0] > 2 ? k.between(0, 1.4) : 0.2;
    const zf = s.z1 - 1 - back;
    k.box("cloth", paint(i + Math.floor(k.random() * 3)), x + 0.05, x + t - 0.05, s.y, s.y + h, zf - d, zf);
    if (l.label) k.box("cloth", "#f7f4ec", x + t * 0.2, x + t * 0.8, s.y + h * 0.5, s.y + h * 0.78, zf, zf + 0.1);
    else if (t > 1.8) k.box("cloth", "#e7dcc3", x + t * 0.24, x + t * 0.76, s.y + h * 0.74, s.y + h * 0.77, zf, zf + 0.06);
    x += t;
  }
}

function drawFold(k: DressKit, s: Slot, l: Of<"fold">, paint: Paint) {
  const d = Math.min(l.d, s.z1 - s.z0 - 1.5);
  places(s, l.w, 2).forEach(({ x, w }, n) => {
    const layers = Math.max(1, Math.min(l.h < 1.5 ? 14 : 7, Math.floor((s.clear * 0.86) / l.h)) - (n % 3 === 1 ? 1 : 0));
    // foldedStack makes a layer of about 4.6 cm, so thinner things are drawn one by one
    if (l.h >= 4) {
      const h = Math.min(layers * l.h, s.clear - 0.5);
      let y = s.y;
      for (let i = 0; i < layers; i++) {
        foldedStack(k, x + (i ? k.between(-0.4, 0.4) : 0), y, s.z1 - 1 - d / 2, w - 0.6, d, Math.min(l.h, h), () => ({ mat: (n + i) % 2 ? "woven" : "knit", color: paint(n * 2 + i) }));
        y += l.h;
        if (y + l.h > s.y + s.clear) break;
      }
      return;
    }
    for (let i = 0; i < layers; i++) {
      const e = i ? k.between(0, 0.8) : 0;
      k.pad("cloth", paint(n * 2 + i), x - w / 2 + 0.3 + e, x + w / 2 - 0.3 - e, s.y + i * l.h, s.y + (i + 1) * l.h + 0.04, s.z1 - 1 - d + e, s.z1 - 1 - e / 2, l.h * 0.36);
    }
  });
}

function drawRoll(k: DressKit, s: Slot, l: Of<"roll">, paint: Paint) {
  const r = Math.min(l.r, s.clear / 2 - 0.2);
  const len = Math.min(l.len, s.z1 - s.z0 - 1.5);
  let i = 0;
  rows(s, len, 4).forEach((z) => {
    const row = places(s, r * 2, 0.3);
    const high = Math.max(1, Math.min(3, Math.floor((s.clear - 0.3) / (r * 1.8))));
    for (let j = 0; j < high; j++)
      row.slice(0, row.length - j).forEach(({ x }) => {
        const at = [x + j * r, s.y + r + j * r * 1.76] as const;
        const c = paint(i++);
        k.rod("cloth", c, [...at, z + len / 2], [...at, z - len / 2], r, r, 14);
        // the end of the roll, a turn or two showing
        k.ring("cloth", "#ffffff", [...at, z + len / 2], r * 0.55, 0.16, { seg: 14, tubeSeg: 4 });
      });
  });
}

function drawPlates(k: DressKit, s: Slot, l: Of<"plates">, paint: Paint) {
  const r = Math.min(l.r, (s.z1 - s.z0) / 2 - 0.8, (s.x1 - s.x0) / 2);
  const rim = l.bowl ? Math.min(6, s.clear * 0.6) : 2;
  places(s, r * 2, 1.6).forEach(({ x }, n) => {
    const count = Math.max(1, Math.min(l.high, Math.floor((s.clear - rim - 0.3) / l.t)) - (n % 3));
    for (let i = 0; i < count; i++) k.turned("leather", paint(n), [x, s.y + i * l.t, s.z1 - 1 - r], l.bowl ? [[0, 0], [r * 0.45, 0], [r * 0.8, rim * 0.45], [r, rim], [r * 0.95, rim], [r * 0.74, rim * 0.5], [0, 0.6]] : [[0, 0], [r * 0.55, 0], [r * 0.7, 0.5], [r, rim], [r * 0.97, rim], [r * 0.68, 0.8], [0, 0.4]], 30);
  });
}

function drawPans(k: DressKit, s: Slot, paint: Paint) {
  const depth = s.z1 - s.z0;
  const r = Math.min(11, depth / 2 - 1.5, (s.x1 - s.x0) / 2 - 1);
  places(s, r * 2 + 3, 2).forEach(({ x }, n) => {
    const z = s.z1 - 1.5 - r;
    let y = s.y;
    // biggest underneath
    for (let i = 0; i < 3; i++) {
      const pr = r * (1 - i * 0.14);
      const h = Math.min(s.clear * 0.42, [11, 9, 7][i]);
      if (y + h + 2.4 > s.y + s.clear) break;
      const c = paint(n + i);
      k.drum("shiny", c, [x, y, z], pr, h, 28);
      k.drum("shiny", "#c4c7c9", [x, y + h, z], pr * 1.03, 0.7, 28);
      for (const e of [-1, 1]) k.pad("leather", DARK, x + e * (pr + 1) - 1.3, x + e * (pr + 1) + 1.3, y + h * 0.66, y + h * 0.82, z - 2.4, z + 2.4, 0.5);
      y += h + 0.7;
    }
    k.ball("leather", DARK, [x, y + 0.7, z], [1.5, 0.9, 1.5], 12);
  });
}

function drawCutlery(k: DressKit, s: Slot, paint: Paint) {
  const w = Math.min(46, s.x1 - s.x0);
  const d = Math.min(36, s.z1 - s.z0 - 1);
  const x0 = (s.x0 + s.x1) / 2 - w / 2;
  const z1 = s.z1 - 0.5;
  const n = Math.max(2, Math.round(w / 9));
  const cw = w / n;
  const wall = Math.min(4.6, s.clear * 0.6);
  k.box("cloth", paint(0), x0, x0 + w, s.y, s.y + 0.8, z1 - d, z1);
  for (let i = 0; i <= n; i++) k.box("cloth", paint(0), x0 + i * cw - 0.4, x0 + i * cw + 0.4, s.y + 0.8, s.y + wall, z1 - d, z1);
  for (const z of [z1 - d, z1 - 0.8]) k.box("cloth", paint(0), x0, x0 + w, s.y + 0.8, s.y + wall, z, z + 0.8);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 5; j++) {
      const x = x0 + (i + 0.5) * cw + (j - 2) * Math.min(1.1, cw / 7);
      const y = s.y + 1.3 + (j % 2) * 0.7;
      const zf = z1 - 3 - k.between(0, 1.5);
      const len = Math.min(20, d - 6);
      k.box("shiny", "#d3d6d8", x - 0.4, x + 0.4, y, y + 0.3, zf - len, zf);
      if (i % 3 === 0) k.ball("shiny", "#d3d6d8", [x, y + 0.2, zf - len], [1.4, 0.4, 2.4], 10);
      else k.box("shiny", "#d3d6d8", x - (i % 3 === 1 ? 1 : 0.75), x + (i % 3 === 1 ? 1 : 0.75), y, y + 0.3, zf - len - 2.5, zf - len + 3);
    }
}

function drawToys(k: DressKit, s: Slot, paint: Paint) {
  places(s, 24, 3).forEach(({ x, w }, n) => {
    const z = (s.z0 + s.z1) / 2;
    const tall = s.clear;
    if (n % 2 === 0) {
      // a teddy, sitting
      const u = Math.min(1, (tall - 1) / 25, w / 20);
      const c = n % 4 ? "#8b6f55" : "#b98a5b";
      k.ball("cloth", c, [x, s.y + 7.5 * u, z], [6 * u, 7.5 * u, 5.2 * u], 16);
      k.ball("cloth", c, [x, s.y + 18 * u, z + 0.6], [5.2 * u, 4.9 * u, 4.7 * u], 16);
      k.ball("cloth", "#e2c9a6", [x, s.y + 16.8 * u, z + 4.6 * u], [2.2 * u, 1.7 * u, 1.6 * u], 12);
      for (const e of [-1, 1]) {
        k.ball("cloth", c, [x + e * 4.2 * u, s.y + 22 * u, z], 1.9 * u, 10);
        k.ball("leather", DARK, [x + e * 1.8 * u, s.y + 18.9 * u, z + 4.8 * u], 0.5 * u, 8);
        k.ball("cloth", c, [x + e * 6.6 * u, s.y + 10 * u, z + 1.6 * u], [2 * u, 4.4 * u, 2 * u], 10);
        k.ball("cloth", c, [x + e * 4 * u, s.y + 2.2 * u, z + 5.4 * u], [2.3 * u, 2.2 * u, 4.4 * u], 10);
      }
    } else {
      // building blocks, and a ball
      const b = Math.min(5, tall / 3 - 0.2);
      [[-1, 0], [0, 0], [1, 0], [-0.5, 1], [0.5, 1], [0, 2]].forEach(([bx, by], i) => k.box("leather", paint(i), x + bx * (b + 0.3) - b / 2, x + bx * (b + 0.3) + b / 2, s.y + by * b, s.y + (by + 1) * b - 0.1, z - b / 2, z + b / 2));
      const r = Math.min(5, tall / 2 - 0.2);
      if (s.z1 - s.z0 > 26) k.ball("leather", paint(n + 1), [x + 3, s.y + r, s.z1 - r - 1], r, 18);
    }
  });
}

function drawTools(k: DressKit, s: Slot, paint: Paint) {
  places(s, 38, 3, 2).forEach(({ x, w }, n) => {
    const h = Math.min(16, s.clear - 5);
    const d = Math.min(18, s.z1 - s.z0 - 2);
    const z = s.z1 - 1.5 - d / 2;
    if (h < 6) {
      // no room for a toolbox: spanners laid out
      for (let i = 0; i < 5; i++) {
        const sx = x - w * 0.36 + i * w * 0.18;
        k.box("shiny", "#b6babd", sx - 0.7, sx + 0.7, s.y, s.y + 0.7, z - d * 0.4, z + d * 0.3);
        k.ring("shiny", "#b6babd", [sx, s.y + 0.4, z + d * 0.38], 1.5, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 14, tubeSeg: 6 });
      }
      return;
    }
    const c = paint(n);
    k.pad("leather", c, x - w / 2, x + w / 2, s.y, s.y + h * 0.72, z - d / 2, z + d / 2, 1);
    k.pad("leather", c, x - w / 2 - 0.4, x + w / 2 + 0.4, s.y + h * 0.72, s.y + h, z - d / 2 - 0.4, z + d / 2 + 0.4, 1.2);
    for (const e of [-1, 1]) {
      k.box("shiny", "#c9ccce", x + e * w * 0.3 - 1.4, x + e * w * 0.3 + 1.4, s.y + h * 0.55, s.y + h * 0.84, z + d / 2, z + d / 2 + 0.9);
      k.box("shiny", "#6f7376", x + e * w * 0.2 - 0.6, x + e * w * 0.2 + 0.6, s.y + h, s.y + h + 3, z - 0.6, z + 0.6);
    }
    k.rod("leather", DARK, [x - w * 0.22, s.y + h + 3, z], [x + w * 0.22, s.y + h + 3, z], 1.1);
  });
}

function drawPencils(k: DressKit, s: Slot, paint: Paint) {
  const lying = s.clear < 16;
  places(s, lying ? 14 : 9, 2).forEach(({ x, w }, n) => {
    const z = s.z1 - 6;
    if (lying) {
      for (let i = 0; i < 7; i++) {
        const px = x - w / 2 + 1.5 + i * ((w - 3) / 6);
        k.rod("leather", paint(n + i), [px, s.y + 0.5, z - 11], [px + 0.4, s.y + 0.5, z + 4], 0.45, 0.45, 6);
        k.rod("cloth", "#e9d3ae", [px + 0.4, s.y + 0.5, z + 4], [px + 0.44, s.y + 0.5, z + 5.4], 0.45, 0.08, 6);
      }
      return;
    }
    k.drum("leather", paint(n + 2), [x, s.y, z], 3.8, 10, 20);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      const top = Math.min(s.clear - 0.5, k.between(14, 19));
      k.rod("leather", paint(i), [x + Math.cos(a) * 1.4, s.y + 7, z + Math.sin(a) * 1.4], [x + Math.cos(a) * 3.2, s.y + top, z + Math.sin(a) * 3.2], 0.42, 0.42, 6);
    }
  });
}

const LEAVES = ["#5f7f4f", "#4a6b45", "#7c9a5e", "#3f5e42"];

function drawPlants(k: DressKit, s: Slot, paint: Paint) {
  const zc = (s.z0 + s.z1) / 2;
  const depth = s.z1 - s.z0;
  const tall = Math.min(s.clear - 1, 30);
  places(s, Math.min(20, depth), 14, 2).forEach(({ x, w }) => {
    const reach = Math.min(w, depth) / 2 - 0.5;
    const pot = Math.min(5.5, reach * 0.62);
    const ph = Math.min(9, tall * 0.36);
    k.turned("leather", paint(Math.floor(k.random() * 4)), [x, s.y, zc], [[0, 0], [pot * 0.74, 0], [pot, ph], [pot * 0.88, ph], [pot * 0.86, ph - 1], [0, ph - 1]], 22);
    k.drum("cloth", "#3b2d22", [x, s.y + ph - 1.2, zc], pot * 0.86, 0.5, 18);
    const y = s.y + ph - 0.8;
    const up = tall - ph;
    const leaf = (i: number) => LEAVES[(i + Math.floor(x)) & 3];
    if (k.random() < 0.45) {
      // stiff leaves, straight up
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const out = 0.3 + (i % 3) * 0.3;
        const h = up * k.between(0.6, 0.98);
        const at = [x + Math.cos(a) * pot * 0.4, y, zc + Math.sin(a) * pot * 0.4] as [number, number, number];
        const mid = [at[0] + Math.cos(a) * out, y + h * 0.5, at[2] + Math.sin(a) * out] as [number, number, number];
        k.rod("cloth", leaf(i), at, mid, 0.7, 1.15, 6);
        k.rod("cloth", leaf(i), mid, [mid[0] + Math.cos(a) * out * 2, y + h, mid[2] + Math.sin(a) * out * 2], 1.15, 0.1, 6);
      }
      return;
    }
    // a bushy one: leaves all round, on thin stems
    const r = Math.min(reach, up * 0.62);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const t = (i + 0.5) / 26;
      const out = r * 0.86 * Math.sin(Math.acos(1 - 1.5 * t) * 0.92);
      const p = [x + Math.cos(a) * out, y + up * (0.92 - 0.72 * t), zc + Math.sin(a) * out] as [number, number, number];
      if (i % 4 === 0) k.rod("cloth", "#6b7d4d", [x, y, zc], p, 0.22, 0.16, 5);
      k.ball("cloth", leaf(i), p, [r * 0.3, r * 0.13, r * 0.24], 8);
    }
  });
}

function drawFrames(k: DressKit, s: Slot, paint: Paint) {
  const PICTURES = [["#c9d6d8", "#7f9a86"], ["#e6d3bd", "#a9785a"], ["#d9dde3", "#56687a"], ["#efe6d6", "#c08f7a"]];
  let x = (s.x0 + s.x1) / 2;
  const n = s.x1 - s.x0 > 36 ? 2 : 1;
  if (n === 2) x -= 9;
  for (let i = 0; i < n; i++) {
    const wide = k.random() < 0.35;
    const [fw, fh] = wide ? [18, 14] : [14, 19];
    const h = Math.min(fh * (i ? 0.8 : 1), s.clear - 1);
    const w = Math.min((fw * h) / fh, s.x1 - s.x0);
    const z = s.z1 - Math.min((s.z1 - s.z0) * 0.6, 9) + i * 2;
    const c = paint(Math.floor(k.random() * 4));
    const [sky, land] = PICTURES[Math.floor(k.random() * 4)];
    k.box("leather", c, x - w / 2, x + w / 2, s.y, s.y + h, z - 1.2, z);
    k.box("cloth", "#fbfaf6", x - w / 2 + 1, x + w / 2 - 1, s.y + 1, s.y + h - 1, z, z + 0.08);
    k.box("cloth", sky, x - w / 2 + 2.6, x + w / 2 - 2.6, s.y + h * 0.45, s.y + h - 2.6, z + 0.08, z + 0.14);
    k.box("cloth", land, x - w / 2 + 2.6, x + w / 2 - 2.6, s.y + 2.6, s.y + h * 0.45, z + 0.08, z + 0.14);
    x += 18;
  }
}

function drawOrnaments(k: DressKit, s: Slot, paint: Paint) {
  const z = (s.z0 + s.z1) / 2;
  const first = Math.floor(k.random() * 4);
  places(s, 16, 12, 2).forEach(({ x, w }, n) => {
    const u = Math.min(1, (s.clear - 1) / 24, w / 14, (s.z1 - s.z0) / 12);
    const c = paint(first + n);
    switch ((first + n) % 4) {
      case 0: // a ring on a block
        k.box("leather", DARK, x - 4 * u, x + 4 * u, s.y, s.y + 3 * u, z - 3 * u, z + 3 * u);
        k.ring("leather", c, [x, s.y + 11.5 * u, z], 7 * u, 1.6 * u, { seg: 32, tubeSeg: 10 });
        break;
      case 1: // two books lying down with a ball on them
        k.box("cloth", paint(first + 2), x - 8 * u, x + 8 * u, s.y, s.y + 3 * u, z - 5.5 * u, z + 5.5 * u);
        k.box("cloth", paint(first + 4), x - 7 * u, x + 7.4 * u, s.y + 3 * u, s.y + 5.4 * u, z - 5 * u, z + 5 * u);
        k.ball("shiny", GOLD, [x, s.y + 9 * u, z], 3.6 * u, 20);
        break;
      case 2: // a round pot with a narrow neck
        k.turned("leather", c, [x, s.y, z], [[0, 0], [3 * u, 0], [6 * u, 5 * u], [6.2 * u, 8 * u], [3 * u, 13 * u], [1.8 * u, 15 * u], [2.4 * u, 17 * u], [0, 17 * u]], 26);
        break;
      default: // stones, one on another
        [[6, 2.6], [4.6, 2.2], [3.2, 1.8], [2.1, 1.4]].reduce((y, [r, h], i) => {
          k.ball("cloth", i % 2 ? "#8d8a84" : "#b7b2a8", [x + (i % 2 ? 0.5 : -0.3) * u, y + h * u, z], [r * u, h * u, r * 0.85 * u], 16);
          return y + h * 1.85 * u;
        }, s.y);
    }
  });
}

function drawJewellery(k: DressKit, s: Slot, paint: Paint) {
  places(s, 22, 2).forEach(({ x, w }, n) => {
    const d = Math.min(16, s.z1 - s.z0 - 2);
    const z = s.z1 - 1 - d / 2;
    const h = Math.min(4, s.clear * 0.5);
    k.pad("leather", paint(0), x - w / 2 + 0.5, x + w / 2 - 0.5, s.y, s.y + h, z - d / 2, z + d / 2, 0.6);
    k.box("cloth", "#efe3d6", x - w / 2 + 1.6, x + w / 2 - 1.6, s.y + h - 0.1, s.y + h + 0.1, z - d / 2 + 1.1, z + d / 2 - 1.1);
    for (let i = 0; i < 4; i++) k.ring("shiny", i % 2 ? "#d5d7d8" : GOLD, [x - w * 0.3 + i * w * 0.08, s.y + h + 0.9, z - d * 0.2 + (i % 2) * 4], 0.9, 0.18, { seg: 14, tubeSeg: 5 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      k.ball("shiny", n % 2 ? GOLD : "#f6f1e8", [x + w * 0.22 + Math.cos(a) * 3.6, s.y + h + 0.6, z + Math.sin(a) * d * 0.28], 0.5, 8);
    }
  });
}

/** Draw as many of one kind of thing as its slot takes. */
export function drawStuff(k: DressKit, stuff: Stuff, s: Slot, color?: string) {
  if (s.x1 - s.x0 < 4 || s.clear < 2.5 || s.z1 - s.z0 < 5) return;
  const l = stuff.look;
  // in a colour of its own, some are a shade lighter or darker so they still read as separate things
  const paint: Paint = (i) => (color ? shade(color, [0, 0.07, -0.06, 0.03, -0.1][Math.abs(i) % 5]) : stuff.colors[Math.abs(i) % stuff.colors.length]);
  const zc = (s.z0 + s.z1) / 2;
  const depth = s.z1 - s.z0;
  switch (l.as) {
    case "round":
      return drawRound(k, s, l, paint);
    case "box":
      return drawBox(k, s, l, paint);
    case "spines":
      return drawSpines(k, s, l, paint);
    case "fold":
      return drawFold(k, s, l, paint);
    case "roll":
      return drawRoll(k, s, l, paint);
    case "plates":
      return drawPlates(k, s, l, paint);
    case "pans":
      return drawPans(k, s, paint);
    case "cutlery":
      return drawCutlery(k, s, paint);
    case "toys":
      return drawToys(k, s, paint);
    case "tools":
      return drawTools(k, s, paint);
    case "pencils":
      return drawPencils(k, s, paint);
    case "plant":
      return drawPlants(k, s, paint);
    case "frames":
      return drawFrames(k, s, paint);
    case "ornaments":
      return drawOrnaments(k, s, paint);
    case "jewellery":
      return drawJewellery(k, s, paint);
    case "hang": {
      const rail = s.y + s.clear;
      const n = Math.max(1, Math.floor((s.x1 - s.x0) / 5.6));
      const step = (s.x1 - s.x0) / n;
      const usual = { shirt: 74, dress: 112, coat: 104, trousers: 82 }[l.garment];
      for (let i = 0; i < n; i++) hang(k, l.garment, paint(i), s.x0 + (i + 0.5) * step, rail, zc + k.between(-0.8, 0.8), Math.min(21.5, depth / 2 - 1) * k.between(0.92, 1), Math.min(s.clear - 7, usual * k.between(0.9, 1.06)), i * 7 + n, step);
      return;
    }
    case "shoes": {
      const len = Math.min(27, depth - 2);
      const kind = (l.kind === "ankleBoots" || l.kind === "heels") && s.clear < len * 0.8 ? "flats" : l.kind;
      const trainer = kind === "trainers";
      places(s, len * 0.82, 1).forEach(({ x }, i) => pair(k, kind, x, s.y, s.z1 - len / 2 - 1, len, { mat: trainer ? "cloth" : "leather", color: paint(i) }, { mat: "leather", color: trainer ? "#f7f5f0" : "#3a2c23" }));
      return;
    }
    case "bags": {
      const h = Math.min(31, s.clear - 1);
      places(s, Math.min(30, h * 1.05), 2.5).forEach(({ x, w }, i) => bag(k, x, s.y, s.z1 - 9, w, Math.min(13, depth - 3), h, { mat: "leather", color: paint(i) }, { mat: "shiny", color: GOLD }));
      return;
    }
    case "hats": {
      const w = Math.min(31, depth - 1);
      const h = Math.min(12, s.clear - 0.5);
      places(s, w, 1.5).forEach(({ x, w: each }, i) => hat(k, placeAt(x, s.y, zc), each, each * 0.94, h, { mat: "cloth", color: paint(i) }, { mat: "cloth", color: DARK }));
      return;
    }
    case "basket":
      places(s, l.w, 1.4).forEach(({ x, w }, i) => {
        const h = Math.min(l.h, s.clear - 1);
        const d = Math.min(l.d, depth - 1.5);
        const z = s.z1 - 1 - d / 2;
        const c = paint(i);
        const n = Math.max(3, Math.round(h / 2.4));
        // woven: bands that take turns to stand proud
        for (let j = 0; j < n; j++) {
          const o = j % 2 ? 0.5 : 0;
          k.box("cloth", shade(c, j % 2 ? -0.05 : 0.02), x - w / 2 + 0.6 - o, x + w / 2 - 0.6 + o, s.y + (j * h) / n, s.y + ((j + 1) * h) / n, z - d / 2 + 0.6 - o, z + d / 2 - 0.6 + o);
        }
        k.box("cloth", "#3a2c23", x - 4, x + 4, s.y + h * 0.66, s.y + h * 0.78, z + d / 2 - 0.2, z + d / 2 + 0.15);
      });
      return;
    case "suitcase": {
      const h = Math.min(20, s.clear - 2);
      places(s, 52, 3).forEach(({ x, w }, i) => {
        const d = Math.min(36, depth - 2);
        const zf = s.z1 - 1.5;
        k.pad("leather", paint(i), x - w / 2, x + w / 2, s.y, s.y + h, zf - d, zf, 1.6);
        for (const e of [-1, 1]) k.box("leather", "#c4a27c", x + e * w * 0.3 - 1.5, x + e * w * 0.3 + 1.5, s.y, s.y + h + 0.1, zf - d + 1, zf + 0.3);
        k.ring("leather", "#c4a27c", [x, s.y + h * 0.5, zf + 0.2], 4, 0.7, { seg: 16, tubeSeg: 6, arc: Math.PI });
      });
      return;
    }
    case "cushions": {
      const h = Math.min(13, s.clear - 0.5);
      places(s, 44, 1.5).forEach(({ x, w }, i) => {
        const high = Math.max(1, Math.min(3, Math.floor(s.clear / h)));
        for (let j = 0; j < high; j++) k.pad("cloth", paint(i + j), x - w / 2 + 0.5, x + w / 2 - 0.5, s.y + j * h, s.y + (j + 1) * h, s.z1 - 1 - Math.min(38, depth - 1.5), s.z1 - 1, h * 0.44);
      });
      return;
    }
  }
}

/** A colour, lighter (up to 1) or darker (down to -1). */
function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = by > 0 ? 255 : 0;
  const mix = [16, 8, 0].map((b) => Math.round(((n >> b) & 255) + (to - ((n >> b) & 255)) * Math.abs(by)));
  return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export const stuffKit = dressKit;
