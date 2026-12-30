"use client";

import { mulberry32 } from "@/lib/materials/patterns";
import { blobCards, type Blob, type Card } from "./foliage";
import type { MatName } from "./gardenMaterials";
import type { Kit, V3 } from "./kit";
import { blooms, opt, tint, v, type Dim, type Recipe } from "./plantForms";
import { BLACK, STEEL, boardDoor, clad } from "./woodwork";

/** Buildings and covered places in the garden, whose roofs, walls, doors and windows can be chosen. Same frame as the other garden items. */

type P4 = [V3, V3, V3, V3];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A flat four-sided piece with a thickness, from the corners of its top (anticlockwise seen from above). */
function slab(k: Kit, mat: MatName, color: string, [a, b, c, d]: P4, t: number, vary?: number) {
  const n = v(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(v(d[0] - a[0], d[1] - a[1], d[2] - a[2]));
  // a slope that comes to a point has two corners in one place
  if (n.lengthSq() < 1e-6) return;
  n.normalize().multiplyScalar(-t);
  const under = (p: V3): V3 => [p[0] + n.x, p[1] + n.y, p[2] + n.z];
  const same = (p: V3, q: V3) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 0.05;
  const face = (pts: V3[]) => {
    const own = pts.filter((p, i) => !same(p, pts[(i + 1) % pts.length]));
    if (own.length > 2) k.panel(mat, color, own, { vary: vary ?? 0 });
  };
  const [A, B, C, D] = [a, b, c, d].map(under);
  face([a, b, c, d]);
  face([D, C, B, A]);
  for (const [p, q, Q, P] of [[a, b, B, A], [b, c, C, B], [c, d, D, C], [d, a, A, D]] as P4[]) face([P, Q, q, p]);
}

/** One slope of a roof, from its eave (left to right seen from outside) up to its ridge, in the chosen covering. */
export function roofSlope(k: Kit, cover: string, color: string, eaveL: V3, eaveR: V3, ridgeR: V3, ridgeL: V3, seed: number) {
  const n = v(eaveR[0] - eaveL[0], eaveR[1] - eaveL[1], eaveR[2] - eaveL[2]).cross(v(ridgeL[0] - eaveL[0], ridgeL[1] - eaveL[1], ridgeL[2] - eaveL[2])).normalize();
  const at = (u: number, t: number, lift = 0): V3 => {
    const p = lerp(lerp(eaveL, eaveR, u), lerp(ridgeL, ridgeR, u), t);
    return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift];
  };
  const long = v(...eaveL).distanceTo(v(...eaveR));
  const up = v(...lerp(eaveL, eaveR, 0.5)).distanceTo(v(...lerp(ridgeL, ridgeR, 0.5)));
  slab(k, cover === "felt" ? "felt" : "wood", cover === "felt" ? color : "#8a6c50", [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], 2.2);
  if (cover === "shingle" || cover === "cedar") {
    const rows = Math.max(3, Math.round(up / 13));
    const wide = cover === "cedar" ? 14 : 24;
    const cols = Math.max(2, Math.round(long / wide));
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * 0.5;
      for (let c = -1; c < cols; c++) {
        const [u0, u1] = [Math.max(0, (c + shift + 0.02) / cols), Math.min(1, (c + 1 + shift - 0.02) / cols)];
        if (u1 - u0 < 0.004) continue;
        const [t0, t1] = [r / rows, (r + 1) / rows];
        slab(k, cover === "cedar" ? "wood" : "felt", color, [at(u0, t0, 1.8), at(u1, t0, 1.8), at(u1, t1, 0.5), at(u0, t1, 0.5)], 0.9, 0.14);
      }
    }
  } else if (cover === "metal") {
    slab(k, "metal", color, [at(0, 0, 0.8), at(1, 0, 0.8), at(1, 1, 0.8), at(0, 1, 0.8)], 0.8);
    const ribs = Math.max(2, Math.round(long / 40));
    for (let i = 0; i <= ribs; i++) k.beam("metal", color, at(i / ribs, 0, 1.6), at(i / ribs, 1, 1.6), 1.6, 2.4);
  } else if (cover === "green") {
    slab(k, "soil", "#4a3627", [at(0, 0, 3.5), at(1, 0, 3.5), at(1, 1, 3.5), at(0, 1, 3.5)], 3.5);
    const rand = mulberry32(seed + 5);
    const cards = (count: number): Card[] => Array.from({ length: count }, () => {
      const p = at(0.02 + rand() * 0.96, 0.02 + rand() * 0.96, 5);
      return { at: v(...p), out: n.clone().add(v((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5)).normalize(), size: 13 + rand() * 6, light: 0.7 + rand() * 0.3 };
    });
    const many = Math.min(900, Math.round((long * up) / 60));
    k.leaves("small", "#6f8a4a", cards(many));
    k.leaves("small", "#9a7a4e", cards(Math.round(many / 4)));
  }
}

/** Upright boards, or one plain surface, filling a stretch of wall. `at` places a stretch u0..u1 along it. */
function stretch(k: Kit, walls: string, color: string, len: number, y0: number, y1: number, at: (u0: number, u1: number) => [number, number, number, number]) {
  if (len < 0.5 || y1 - y0 < 0.5) return;
  if (walls === "render" || walls === "brick") {
    const [x0, x1, z0, z1] = at(0, len);
    k.box(walls, color, x0, x1, y0, y1, z0, z1);
    return;
  }
  const mat: MatName = walls === "composite" ? "plastic" : walls === "metal" ? "metal" : "wood";
  const n = Math.max(1, Math.round(len / (walls === "composite" ? 16 : 13)));
  for (let i = 0; i < n; i++) {
    const [x0, x1, z0, z1] = at((i * len) / n + 0.2, ((i + 1) * len) / n - 0.2);
    k.box(mat, color, x0, x1, y0, y1, z0, z1);
  }
}

/** A wall along x or z with openings left in it. */
function wallWith(k: Kit, walls: string, color: string, from: number, to: number, y0: number, y1: number, holes: Array<[number, number, number, number]>, place: (a: number, b: number) => [number, number, number, number]) {
  let at = from;
  for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
    stretch(k, walls, color, a - at, y0, y1, (u0, u1) => place(at + u0, at + u1));
    stretch(k, walls, color, b - a, y0, lo, (u0, u1) => place(a + u0, a + u1));
    stretch(k, walls, color, b - a, hi, y1, (u0, u1) => place(a + u0, a + u1));
    at = b;
  }
  const last = at;
  stretch(k, walls, color, to - last, y0, y1, (u0, u1) => place(last + u0, last + u1));
}

/** Boards closing the pointed or sloping top of a wall, following `top` (height at each point along). */
function infill(k: Kit, mat: MatName, color: string, from: number, to: number, y0: number, top: (a: number) => number, place: (a: number) => V3, out: V3) {
  const n = Math.max(2, Math.round((to - from) / 12));
  for (let i = 0; i < n; i++) {
    const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
    const [ta, tb] = [top(a), top(b)];
    if (Math.max(ta, tb) - y0 < 0.3) continue;
    const at = (p: number, y: number, o: number): V3 => { const q = place(p); return [q[0] + out[0] * o, y, q[2] + out[2] * o]; };
    const pts = (o: number): V3[] => [at(a, y0, o), at(b, y0, o), ...(tb - y0 > 0.2 ? [at(b, tb, o)] : []), ...(ta - y0 > 0.2 ? [at(a, ta, o)] : [])];
    const vary = 0.08;
    // seen from outside and from in
    const front = pts(0.9);
    const nrm = v(...front[1]).sub(v(...front[0])).cross(v(...front[2]).sub(v(...front[0])));
    const outward = nrm.dot(v(...out)) > 0;
    k.panel(mat, color, outward ? front : front.slice().reverse(), { vary });
    const back = pts(-0.9);
    k.panel(mat, color, outward ? back.slice().reverse() : back, { vary });
  }
}

/** A window set in a side wall at x = X, facing `side`. */
function sideWindow(k: Kit, trim: string, X: number, side: 1 | -1, y0: number, y1: number, z0: number, z1: number) {
  const out = (a: number, b: number): [number, number] => (side > 0 ? [X + a, X + b] : [-X - b, -X - a]);
  k.box("rubber", "#20262a", ...out(-1, 0.3), y0, y1, z0, z1);
  k.box("glass", "#ffffff", ...out(0.4, 0.8), y0, y1, z0, z1);
  for (const y of [y0, y1]) k.box("wood", trim, ...out(0, 2), y - 2.5, y + 2.5, z0 - 2.5, z1 + 2.5);
  for (const z of [z0, (z0 + z1) / 2, z1]) k.box("wood", trim, ...out(0, 2), y0, y1, z - 2, z + 2);
}

const windowSides = (s: Dim): Array<1 | -1> => (({ right: [1], left: [-1], both: [1, -1], none: [] }) as Record<string, Array<1 | -1>>)[opt<string>(s, "window") ?? "right"];

/** Glazed doors in a metal frame from x0 to x1 in the plane z. */
function glassDoors(k: Kit, frame: string, x0: number, x1: number, y0: number, top: number, z: number, doors: number, mat: MatName = "metal") {
  const gw = (x1 - x0) / doors;
  const mid = Math.floor(doors / 2);
  for (let i = 0; i < doors; i++) {
    const a = x0 + i * gw;
    for (const x of [a, a + gw - 5]) k.box(mat, frame, x, x + 5, y0, top, z - 5, z - 1);
    for (const y of [y0, top - 5]) k.box(mat, frame, a + 5, a + gw - 5, y, y + 5, z - 5, z - 1);
    k.box("glass", "#ffffff", a + 5, a + gw - 5, y0 + 5, top - 5, z - 3.4, z - 2.6);
    const left = doors > 2 ? i === mid - 1 : i === 0;
    const right = doors > 2 ? i === mid : i === 1;
    if (left || right) k.box("chrome", STEEL, left ? a + gw - 4 : a + 2, left ? a + gw - 2 : a + 4, 100, 118, z - 1, z + 2);
  }
}

export const STRUCTURES = {
  shed(k, s) {
    const over = 6;
    const w = s.w - over * 2;
    const d = s.d - over * 2;
    const roof = opt<string>(s, "roof") ?? "apex";
    const cover = opt<string>(s, "covering") ?? "felt";
    const walls = opt<string>(s, "walls") ?? "lap";
    const eave = roof === "pent" ? s.h * 0.86 : s.h * 0.8;
    const wide = opt<boolean>(s, "doors") ? Math.min(150, w * 0.78) : Math.min(80, w * 0.5);
    const place = opt<string>(s, "door") ?? "middle";
    const shift = place === "middle" ? 0 : (place === "left" ? -1 : 1) * Math.max(0, w / 2 - wide / 2 - 10);
    const [x0, x1] = [shift - wide / 2, shift + wide / 2];
    k.box("render", "#9d998f", -w / 2 - 2, w / 2 + 2, 0, 4, -d / 2 - 2, d / 2 + 2);
    const mat: MatName = walls === "composite" ? "plastic" : walls === "metal" ? "metal" : "wood";
    const head = Math.min(eave - 8, 178);
    if (walls === "lap") clad(k, s.c, w, d, 4, eave, 12, { x0, x1, y1: head });
    else {
      wallWith(k, walls, s.c, -w / 2, w / 2, 4, eave, [[x0, x1, 4, head]], (a, b) => [a, b, d / 2 - 1.8, d / 2]);
      wallWith(k, walls, s.c, -w / 2, w / 2, 4, eave, [], (a, b) => [a, b, -d / 2, -d / 2 + 1.8]);
      for (const x of [-1, 1]) wallWith(k, walls, s.c, -d / 2, d / 2, 4, eave, [], (a, b) => [x > 0 ? w / 2 - 1.8 : -w / 2, x > 0 ? w / 2 : -w / 2 + 1.8, a, b]);
    }
    const top = Math.min(eave - 9, 176);
    if (opt<boolean>(s, "doors")) {
      boardDoor(k, tint(s.c, -0.06), x0 + 0.5, shift - 0.3, 6, top, d / 2 - 1.5);
      boardDoor(k, tint(s.c, -0.06), shift + 0.3, x1 - 0.5, 6, top, d / 2 - 1.5, true);
    } else boardDoor(k, tint(s.c, -0.06), x0 + 0.5, x1 - 0.5, 6, top, d / 2 - 1.5);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(mat, tint(s.c, 0.12), x * (w / 2) - 3.5, x * (w / 2) + 3.5, 4, eave, z * (d / 2) - 1.6, z * (d / 2) + 1.6);
    if (roof === "pent") pent(k, s, w, d, eave, cover, mat, s.a);
    else ridged(k, s, w, d, eave, cover, mat, s.a, over, roof === "reverse");
    for (const side of windowSides(s)) sideWindow(k, tint(s.c, 0.15), w / 2 + 0.6, side, 100, 150, -d * 0.24, d * 0.2);
  },

  summerHouse(k, s) {
    const w = s.w - 24;
    const d = s.d - 30;
    const roof = opt<string>(s, "roof") ?? "flat";
    const walls = opt<string>(s, "walls") ?? "timber";
    const cover = opt<string>(s, "covering") ?? "felt";
    const glazing = opt<string>(s, "glazing") ?? "right";
    const wall = roof === "flat" ? s.h - 22 : roof === "pent" ? s.h * 0.88 : s.h * 0.76;
    k.box("render", "#8f8c85", -w / 2 - 3, w / 2 + 3, 0, 8, -d / 2 - 3, d / 2 + 12);
    wallWith(k, walls, s.c, -w / 2, w / 2, 8, wall, [], (a, b) => [a, b, -d / 2, -d / 2 + 4]);
    const [z0, z1] = [-d * 0.2, d * 0.24];
    const side = opt<boolean>(s, "side");
    for (const x of [-1, 1]) {
      const holes: Array<[number, number, number, number]> = side && x > 0 ? [[z0, z1, 95, Math.min(wall - 15, 190)]] : [];
      wallWith(k, walls, s.c, -d / 2, d / 2, 8, wall, holes, (a, b) => [x > 0 ? w / 2 - 4 : -w / 2, x > 0 ? w / 2 : -w / 2 + 4, a, b]);
      for (const [a, b, lo, hi] of holes) {
        k.box("glass", "#ffffff", w / 2 - 2.4, w / 2 - 1.6, lo, hi, a, b);
        for (const z of [a, b - 4]) k.box("metal", s.a, w / 2 - 4.5, w / 2 + 0.5, lo, hi, z, z + 4);
        for (const y of [lo, hi - 4]) k.box("metal", s.a, w / 2 - 4.5, w / 2 + 0.5, y, y + 4, a, b);
      }
    }
    // solid wall beside the glazed doors
    const solid = w * 0.26;
    const [g0, g1] = glazing === "right" ? [-w / 2 + solid, w / 2 - 4] : glazing === "left" ? [-w / 2 + 4, w / 2 - solid] : glazing === "middle" ? [-w / 2 + solid * 0.6, w / 2 - solid * 0.6] : [-w / 2 + 4, w / 2 - 4];
    const front = (a: number, b: number): [number, number, number, number] => [a, b, d / 2 - 4, d / 2];
    if (g0 > -w / 2 + 5) wallWith(k, walls, s.c, -w / 2, g0, 8, wall, [], front);
    if (g1 < w / 2 - 5) wallWith(k, walls, s.c, g1, w / 2, 8, wall, [], front);
    k.box("wood", tint(walls === "timber" ? s.c : "#9a7a58", 0.1), -w / 2 + 4, w / 2 - 4, 8, 9, -d / 2 + 4, d / 2 - 2);
    k.box("render", "#ece8df", -w / 2 + 4, w / 2 - 4, 9, wall, -d / 2 + 4, -d / 2 + 5);
    const head = roof === "flat" ? wall - 6 : Math.min(wall - 4, 215);
    glassDoors(k, s.a, g0, g1, 9, head, d / 2, 4);
    if (roof !== "flat") k.box("metal", s.a, g0, g1, head, wall, d / 2 - 5, d / 2 - 1);
    const mat: MatName = walls === "timber" ? "wood" : walls === "composite" ? "plastic" : "render";
    if (roof === "pent") pent(k, s, w, d, wall, cover, mat, s.a, true);
    else if (roof === "apex") ridged(k, s, w, d, wall, cover, mat, s.a, 12, false);
    else {
      // a flat roof with a deep front edge
      k.box("metal", s.a, -s.w / 2, s.w / 2, wall - 6, s.h - 2, -s.d / 2, s.d / 2);
      const inner: P4 = [[-s.w / 2 + 3, s.h, s.d / 2 - 3], [s.w / 2 - 3, s.h, s.d / 2 - 3], [s.w / 2 - 3, s.h, -s.d / 2 + 3], [-s.w / 2 + 3, s.h, -s.d / 2 + 3]];
      if (cover === "felt") k.box("felt", "#4a4c4d", -s.w / 2 + 3, s.w / 2 - 3, s.h - 2, s.h, -s.d / 2 + 3, s.d / 2 - 3);
      else {
        // coverings that stand proud sit down inside the edge
        const sink = cover === "green" ? 6 : 3;
        const [a, b, c, e] = inner.map(([x, y, z]): V3 => [x, y - sink + 2.5, z]);
        roofSlope(k, cover, cover === "cedar" ? "#a9825c" : "#5b5d5e", a, b, c, e, s.seed);
      }
    }
    // a sofa inside
    k.pad("fabric", "#b9b1a3", -w * 0.1, w * 0.3, 14, 52, -d / 2 + 12, -d / 2 + 82, 6);
    k.pad("fabric", "#b9b1a3", -w * 0.1, w * 0.3, 40, 88, -d / 2 + 12, -d / 2 + 32, 6);
  },

  classicSummerHouse(k, s) {
    const porch = (opt<boolean>(s, "veranda") ?? true) ? s.d * 0.3 : 0;
    const over = 8;
    const w = s.w - over * 2;
    const full = s.d - over * 2;
    const eave = s.h * 0.72;
    const trim = "#f1eee6";
    const dBody = full - porch;
    const back = -full / 2;
    const zf = back + dBody;
    const mid = back + dBody / 2;
    k.box("wood", "#a98a68", -w / 2, w / 2, 0, 10, back, full / 2);
    const doorW = Math.min(130, w * 0.44);
    const top = Math.min(eave - 8, 196);
    const pane: [number, number] = [doorW / 2 + 12, w / 2 - 12];
    const holes: Array<[number, number, number, number]> = [[-doorW / 2, doorW / 2, 10, top]];
    const windowed = pane[1] - pane[0] > 22;
    if (windowed) holes.push([pane[0], pane[1], 90, top], [-pane[1], -pane[0], 90, top]);
    wallWith(k, "timber", s.c, -w / 2, w / 2, 10, eave, holes, (a, b) => [a, b, zf - 3, zf]);
    wallWith(k, "timber", s.c, -w / 2, w / 2, 10, eave, [], (a, b) => [a, b, back, back + 3]);
    for (const x of [-1, 1]) wallWith(k, "timber", s.c, back, zf, 10, eave, [], (a, b) => [x > 0 ? w / 2 - 3 : -w / 2, x > 0 ? w / 2 : -w / 2 + 3, a, b]);
    glassDoors(k, trim, -doorW / 2, doorW / 2, 10, top, zf + 1.5, 2, "wood");
    for (const f of [0.38, 0.69]) k.box("wood", trim, -doorW / 2 + 5, doorW / 2 - 5, 10 + (top - 10) * f - 1.2, 10 + (top - 10) * f + 1.2, zf - 2.6, zf - 0.4);
    if (windowed)
      for (const m of [-1, 1]) {
        const [a, b] = m > 0 ? pane : [-pane[1], -pane[0]];
        k.box("glass", "#ffffff", a, b, 90, top, zf - 2, zf - 1.4);
        for (const x of [a, (a + b) / 2, b]) k.box("wood", trim, x - 1.8, x + 1.8, 88, top + 2, zf - 3, zf + 1);
        for (const y of [90, (90 + top) / 2, top]) k.box("wood", trim, a, b, y - 1.8, y + 1.8, zf - 3, zf + 1);
      }
    for (const side of windowSides(s)) sideWindow(k, trim, w / 2 + 0.3, side, 90, Math.min(top, 170), mid - dBody * 0.22, mid + dBody * 0.22);
    if (porch) {
      const z = full / 2 - 5;
      for (const x of [-w / 2 + 5, -doorW / 2, doorW / 2, w / 2 - 5]) k.box("wood", trim, x - 4, x + 4, 10, eave, z - 4, z + 4);
      const rail = (a: V3, b: V3) => {
        for (const y of [22, 88]) k.beam("wood", trim, [a[0], y, a[2]], [b[0], y, b[2]], 5, 4);
        const n = Math.max(2, Math.round(v(...a).distanceTo(v(...b)) / 12));
        for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); k.box("wood", trim, p[0] - 1.4, p[0] + 1.4, 22, 88, p[2] - 1.4, p[2] + 1.4); }
      };
      for (const x of [-1, 1]) {
        rail([x * (doorW / 2 + 4), 0, z], [x * (w / 2 - 9), 0, z]);
        rail([x * (w / 2 - 5), 0, zf], [x * (w / 2 - 5), 0, z - 4]);
      }
      k.box("wood", trim, -w / 2, w / 2, eave - 8, eave, z - 3, z + 3);
    }
    ridged(k, s, w, full, eave, opt<string>(s, "covering") ?? "felt", "wood", s.a, over, false);
  },

  pergola(k, s) {
    const p = opt<number>(s, "post") ?? 11;
    const roof = opt<string>(s, "roof") ?? "rafters";
    const over = 18;
    const [X, Z] = [s.w / 2 - over, s.d / 2 - over];
    const plain = (opt<string>(s, "frame") ?? "timber") !== "timber";
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        k.box("wood", s.c, x * X - p / 2, x * X + p / 2, 0, s.h - 27, z * Z - p / 2, z * Z + p / 2);
        if (!plain) k.beam("wood", s.c, [x * X, s.h - 72, z * Z], [x * (X - 42), s.h - 28, z * Z], 7, 7);
      }
    for (const z of [-1, 1]) for (const o of [-1, 1]) k.box("wood", s.c, -s.w / 2, s.w / 2, s.h - 31, s.h - 14, z * Z + o * (p / 2 + 2) - 2, z * Z + o * (p / 2 + 2) + 2);
    const across = roof !== "glass" && roof !== "canopy" && opt<string>(s, "run") === "side";
    const span = across ? s.d : s.w;
    const bar = (at: number, half: number, y0: number, y1: number) => (across ? k.box("wood", s.c, -s.w / 2, s.w / 2, y0, y1, at - half, at + half) : k.box("wood", s.c, at - half, at + half, y0, y1, -s.d / 2, s.d / 2));
    // rafters or slats that run side to side need something under them front to back
    if (across || roof === "louvres") for (const x of [-X, X]) k.box("wood", s.c, x - 2.2, x + 2.2, s.h - 29, s.h - 14, -s.d / 2, s.d / 2);
    if (roof === "rafters" || roof === "slats") {
      const gap = roof === "rafters" ? (opt<number>(s, "gap") ?? 42) : (opt<number>(s, "close") ?? 8) + 4.4;
      const n = Math.max(3, Math.round((span - 20) / gap));
      for (let i = 0; i <= n; i++) bar(-span / 2 + 8 + ((span - 16) * i) / n, 2.2, roof === "slats" ? s.h - 8 : s.h - 14, s.h);
      if (roof === "slats" && !across) for (const x of [-X, 0, X]) k.box("wood", s.c, x - 2.2, x + 2.2, s.h - 14, s.h - 8, -s.d / 2, s.d / 2);
    } else if (roof === "louvres") {
      const tilt = ((opt<number>(s, "tilt") ?? 35) * Math.PI) / 180;
      const n = Math.max(3, Math.round((span - 12) / 17));
      for (const e of [-1, 1]) {
        k.box("wood", s.c, -s.w / 2, s.w / 2, s.h - 14, s.h, e > 0 ? s.d / 2 - 4 : -s.d / 2, e > 0 ? s.d / 2 : -s.d / 2 + 4);
        k.box("wood", s.c, e > 0 ? s.w / 2 - 4 : -s.w / 2, e > 0 ? s.w / 2 : -s.w / 2 + 4, s.h - 14, s.h, -s.d / 2 + 4, s.d / 2 - 4);
      }
      // each blade no wider than fits under the top edge once it is tilted
      const blade = Math.min(((span - 12) / n) * 1.02, 13 / Math.max(0.15, Math.sin(tilt)));
      for (let i = 0; i < n; i++) {
        const at = -span / 2 + 6 + ((span - 12) * (i + 0.5)) / n;
        const [dy, dx] = [(Math.sin(tilt) * blade) / 2, (Math.cos(tilt) * blade) / 2];
        const y = s.h - 7;
        const e = (across ? s.w : s.d) / 2 - 4;
        const q = (u: number, h: number, l: number): V3 => (across ? [l, y + h, -(at + u)] : [at + u, y + h, l]);
        slab(k, "wood", s.c, [q(-dx, -dy, e), q(dx, dy, e), q(dx, dy, -e), q(-dx, -dy, -e)], 1.4, 0.04);
      }
    } else {
      const n = Math.max(2, Math.round(s.w / 90));
      for (let i = 0; i <= n; i++) bar(-s.w / 2 + 3 + ((s.w - 6) * i) / n, 2.6, s.h - 14, s.h - 2);
      if (roof === "glass") k.box("glass", "#ffffff", -s.w / 2, s.w / 2, s.h - 2, s.h - 0.8, -s.d / 2, s.d / 2);
      else {
        // fabric, dipping between each pair of rafters
        const steps = 6;
        for (let i = 0; i < n; i++) {
          const [a, b] = [-s.w / 2 + 3 + ((s.w - 6) * i) / n, -s.w / 2 + 3 + ((s.w - 6) * (i + 1)) / n];
          const y = (t: number) => s.h - 1 - 4 * t * (1 - t) * 10;
          for (let j = 0; j < steps; j++) {
            const [t0, t1] = [j / steps, (j + 1) / steps];
            const [x0, x1] = [a + (b - a) * t0, a + (b - a) * t1];
            k.panel("fabric", "#ece5d6", [[x0, y(t0), s.d / 2 - 2], [x1, y(t1), s.d / 2 - 2], [x1, y(t1), -s.d / 2 + 2], [x0, y(t0), -s.d / 2 + 2]], { vary: 0 });
          }
        }
      }
    }
    if (!(opt<boolean>(s, "climber") ?? true)) return;
    // a climber up one post and along the top
    const rand = mulberry32(s.seed);
    const blobs: Blob[] = [];
    for (let i = 0; i < 9; i++) blobs.push({ at: [-X + (rand() - 0.5) * 10, 18 + i * ((s.h - 40) / 9), -Z + (rand() - 0.5) * 10], r: [14 + i * 1.5, 18, 14 + i * 1.5] });
    for (let i = 0; i < 9; i++) blobs.push({ at: [-X + i * s.w * 0.075, s.h - 6 + rand() * 6, -Z + rand() * 46], r: [28, 11, 24] });
    k.leaves("leaf", s.a, blobCards(blobs, 42, 17, s.seed + 1));
    blooms(k, blobs, 60, 8, "#c9b2e4", s.seed + 3);
  },

  gazebo(k, s) {
    const p = opt<number>(s, "post") ?? 12;
    const over = 14;
    const [X, Z] = [s.w / 2 - over - p / 2, s.d / 2 - over - p / 2];
    const eave = s.h * 0.72;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        k.box("wood", s.c, x * X - p / 2, x * X + p / 2, 0, eave, z * Z - p / 2, z * Z + p / 2);
        k.beam("wood", s.c, [x * X, eave - 46, z * Z], [x * (X - 40), eave - 6, z * Z], 7, 6);
        k.beam("wood", s.c, [x * X, eave - 46, z * Z], [x * X, eave - 6, z * (Z - 40)], 7, 6);
      }
    for (const z of [-Z, Z]) k.box("wood", s.c, -X, X, eave - 12, eave, z - 4, z + 4);
    for (const x of [-X, X]) k.box("wood", s.c, x - 4, x + 4, eave - 12, eave, -Z, Z);
    const cover = opt<string>(s, "covering") ?? "shingle";
    const lift = cover === "green" ? 11 : 3;
    const top: V3 = [0, s.h - 10, 0];
    const e = eave - 4;
    const [W, D] = [s.w / 2, s.d / 2];
    const around: V3[] = [[-W, e, D], [W, e, D], [W, e, -D], [-W, e, -D]];
    around.forEach((a, i) => {
      const b = around[(i + 1) % 4];
      roofSlope(k, cover, cover === "cedar" ? tint(s.c, 0.15) : s.a, a, b, [0, top[1] - lift + 3, 0], [0, top[1] - lift + 3, 0], s.seed + i);
      k.beam("wood", s.c, [a[0] * 0.985, e - 1, a[2] * 0.985], [b[0] * 0.985, e - 1, b[2] * 0.985], 9, 2);
    });
    k.ball("metal", s.a, [0, s.h - 6, 0], 6, 14);
    if (opt<boolean>(s, "rails"))
      for (const [a, b] of [[[-X, 0, -Z], [X, 0, -Z]], [[-X, 0, -Z], [-X, 0, Z]], [[X, 0, -Z], [X, 0, Z]]] as Array<[V3, V3]>) {
        for (const y of [14, 92]) k.beam("wood", s.c, [a[0], y, a[2]], [b[0], y, b[2]], 7, 5);
        const n = Math.round(v(...a).distanceTo(v(...b)) / 13);
        for (let i = 1; i < n; i++) { const q = lerp(a, b, i / n); k.box("wood", s.c, q[0] - 1.6, q[0] + 1.6, 14, 92, q[2] - 1.6, q[2] + 1.6); }
      }
  },

  outdoorKitchen(k, s) {
    const top = (s.h * 92) / 118;
    const body = opt<string>(s, "body") ?? "render";
    const mat = (body === "timber" ? "wood" : body) as MatName;
    const [L, R, B, F] = [-s.w / 2 + 2, s.w / 2 - 2, -s.d / 2 + 1, s.d / 2 - 3];
    const under = top - 5;
    if (body === "timber") for (let i = 0, n = Math.round(under / 11); i < n; i++) k.box("wood", s.c, L, R, 6 + ((under - 6) * i) / n, 6 + ((under - 6) * (i + 0.95)) / n, B, F);
    else k.box(mat, s.c, L, R, 6, under, B, F);
    k.box("rubber", BLACK, L + 3, R - 3, 0, 6, B + 3, F - 4);
    k.box("stone", s.a, -s.w / 2, s.w / 2, under, top, -s.d / 2, s.d / 2);
    // the barbecue, built in on the left
    const gw = Math.min(84, s.w * 0.36);
    const g0 = -s.w / 2 + s.w * 0.07;
    k.box("chrome", STEEL, g0, g0 + gw, top - 20, top + 3, F - 40, F + 2);
    k.box("chrome", STEEL, g0, g0 + gw, top + 0.2, top + 3, B + 8, F - 40);
    const hood = s.h - top - 3;
    k.rod("chrome", STEEL, [g0 + 1, top + 3, -s.d * 0.06], [g0 + gw - 1, top + 3, -s.d * 0.06], hood, hood, 30);
    k.rod("chrome", STEEL, [g0 + 10, top + hood * 0.55, -s.d * 0.06 + hood * 0.95], [g0 + gw - 10, top + hood * 0.55, -s.d * 0.06 + hood * 0.95], 1.3, 1.3, 10);
    for (let i = 0; i < 4; i++) k.rod("rubber", BLACK, [g0 + (gw * (i + 0.5)) / 4, top - 9, F + 1.5], [g0 + (gw * (i + 0.5)) / 4, top - 9, F + 4], 2.6, 2.2, 14);
    const face = (x0: number, x1: number, y0: number, y1: number, handle: "top" | "side", m: MatName = "metal", c = STEEL) => {
      k.box(m, c, x0, x1, y0, y1, F, F + 1.6);
      if (handle === "top") k.rod("chrome", STEEL, [x0 + 6, y1 - 6, F + 3.4], [x1 - 6, y1 - 6, F + 3.4], 0.8, 0.8, 8);
      else k.rod("chrome", STEEL, [x1 - 5, y0 + (y1 - y0) * 0.3, F + 3.4], [x1 - 5, y0 + (y1 - y0) * 0.7, F + 3.4], 0.8, 0.8, 8);
    };
    face(g0 + 1, g0 + gw / 2 - 1, 12, top - 24, "side");
    face(g0 + gw / 2 + 1, g0 + gw - 1, 12, top - 24, "side");
    let x = g0 + gw + 14;
    const fridge = (opt<boolean>(s, "fridge") ?? true) && R - x > 60;
    if (fridge) {
      face(x, x + 52, 10, top - 10, "side", "metal", BLACK);
      k.box("glass", "#ffffff", x + 5, x + 43, 16, top - 16, F + 1.7, F + 2.1);
      x += 60;
    }
    const n = Math.floor((R - x - 4) / 45);
    for (let i = 0; i < n; i++) {
      const w = (R - x - 4) / n;
      face(x + i * w + 1, x + (i + 1) * w - 1, top - 27, top - 10, "top");
      face(x + i * w + 1, x + (i + 1) * w - 1, 12, top - 29, "side");
    }
    if (opt<boolean>(s, "sink") ?? true) {
      const c = s.w / 2 - Math.min(38, s.w * 0.14);
      const [hw, z0, z1] = [Math.min(20, s.w * 0.08), -s.d * 0.16, s.d * 0.26];
      k.box("chrome", tint(STEEL, -0.35), c - hw, c + hw, top - 0.5, top + 0.25, z0, z1);
      k.box("chrome", STEEL, c - hw - 1.5, c + hw + 1.5, top, top + 0.5, z0 - 1.5, z0);
      k.box("chrome", STEEL, c - hw - 1.5, c + hw + 1.5, top, top + 0.5, z1, z1 + 1.5);
      for (const e of [c - hw - 1.5, c + hw]) k.box("chrome", STEEL, e, e + 1.5, top, top + 0.5, z0, z1);
      const tap = Math.min(24, s.h - top - 1);
      k.rod("chrome", STEEL, [c, top, z0 - 6], [c, top + tap, z0 - 6], 1.2, 1.2, 12);
      k.rod("chrome", STEEL, [c, top + tap - 0.6, z0 - 6], [c, top + tap - 0.6, z0 + 9], 1, 1, 12);
      k.rod("chrome", STEEL, [c, top + tap - 5, z0 + 9], [c, top + tap, z0 + 9], 1, 1, 12);
    }
  },

  waterWall(k, s) {
    const pool = Math.min(34, s.h * 0.24);
    const t = Math.min(18, s.d * 0.32);
    const [B, F] = [-s.d / 2, s.d / 2];
    const frame = (opt<string>(s, "frame") ?? "stone") as MatName;
    k.box(frame, s.c, -s.w / 2, s.w / 2, 0, s.h, B, B + t);
    if (frame === "stone")
      // courses of split stone
      for (let i = 0, n = Math.round((s.h - pool) / 11); i < n; i++) for (let j = 0, m = Math.max(2, Math.round(s.w / 42)); j < m; j++) {
        const o = (i % 2) * 0.5;
        const [a, b] = [Math.max(0, (j + o) / m), Math.min(1, (j + 1 + o) / m)];
        if (b > a) k.box("stone", s.c, -s.w / 2 + a * s.w + 0.3, -s.w / 2 + b * s.w - 0.3, pool + ((s.h - pool) * i) / n, pool + ((s.h - pool) * (i + 0.95)) / n, B + t, B + t + 1 + k.random() * 1.6);
      }
    // the blade the water comes over, the sheet of water, and the pool it lands in
    const w = s.w * 0.56;
    const lip = s.h * 0.84;
    k.box("chrome", s.a, -w / 2 - 2, w / 2 + 2, lip, lip + 3, B + t, B + t + 12);
    for (let i = 0; i < 5; i++) {
      const z = (q: number) => B + t + 12 + q * q * 5;
      const y = (q: number) => lip + 1 - (lip + 1 - pool + 5) * q;
      const [a, b] = [i / 5, (i + 1) / 5];
      k.panel("glass", "#ffffff", [[-w / 2, y(b), z(b)], [w / 2, y(b), z(b)], [w / 2, y(a), z(a)], [-w / 2, y(a), z(a)]]);
      for (let j = 0; j < 14; j++) { const x = -w / 2 + (w * (j + 0.2 + 0.6 * k.random())) / 14; k.beam("water", "#d8edf2", [x, y(a), z(a)], [x, y(b), z(b)], 0.5 + k.random() * 1.2, 0.3); }
    }
    for (const x of [-1, 1]) k.box(frame, s.c, x > 0 ? s.w / 2 - 9 : -s.w / 2, x > 0 ? s.w / 2 : -s.w / 2 + 9, 0, pool, B + t, F);
    k.box(frame, s.c, -s.w / 2 + 9, s.w / 2 - 9, 0, pool, F - 9, F);
    k.box("water", "#5d8f97", -s.w / 2 + 9, s.w / 2 - 9, 2, pool - 5, B + t, F - 9);
  },

  storageBox(k, s) {
    const lid = s.h * 0.86;
    const n = Math.max(3, Math.round(lid / 13));
    for (let i = 0; i < n; i++) k.box("wood", s.c, -s.w / 2 + 2, s.w / 2 - 2, 3 + ((lid - 3) * i) / n, 3 + ((lid - 3) * (i + 0.94)) / n, -s.d / 2 + 2, s.d / 2 - 2);
    k.box("rubber", BLACK, -s.w / 2 + 3, s.w / 2 - 3, 0, lid, -s.d / 2 + 3, s.d / 2 - 3);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("wood", tint(s.c, -0.12), x * (s.w / 2 - 4) - 3, x * (s.w / 2 - 4) + 3, 0, lid, z * (s.d / 2 - 4) - 3, z * (s.d / 2 - 4) + 3);
    k.pad("plastic", s.a, -s.w / 2, s.w / 2, lid, s.h, -s.d / 2, s.d / 2, 2.5);
    k.box("chrome", STEEL, -9, 9, lid - 6, lid - 3, s.d / 2 - 2, s.d / 2 - 0.4);
  },

  logStore(k, s) {
    const [L, R, B, F] = [-s.w / 2 + 5, s.w / 2 - 5, -s.d / 2 + 4, s.d / 2 - 6];
    const back = s.h - 18;
    const at = (z: number) => back - 4 + ((z - B) / (F - B)) * 12;
    for (const x of [L, R - 6]) for (const z of [B, F - 6]) k.box("wood", s.c, x, x + 6, 0, at(z), z, z + 6);
    k.box("wood", s.c, L, R, 9, 13, B, F);
    const rows = Math.round((back - 18) / 14);
    for (let i = 0; i < rows; i++) {
      const y = 16 + ((back - 18) * i) / rows;
      k.box("wood", s.c, L, R, y, y + 10, B, B + 2);
      for (const x of [L, R - 2]) k.box("wood", s.c, x, x + 2, y, y + 10, B + 2, F - 2);
    }
    const [h, w, d] = [s.h - 2.2, s.w / 2, s.d / 2];
    roofSlope(k, "cedar", tint(s.c, -0.08), [w, h - 14, -d], [-w, h - 14, -d], [-w, h, d], [w, h, d], s.seed);
    k.box("metal", s.a, -w, w, h - 6, h - 1, d - 1.2, d);
    if (!(opt<boolean>(s, "full") ?? true)) return;
    const r = 6.2;
    const cols = Math.floor((R - L - 10) / (r * 2));
    const high = Math.floor((back - 34) / (r * 1.78));
    for (let j = 0; j < high; j++)
      for (let i = 0; i < cols - (j % 2); i++) {
        const x = L + 5 + r + i * r * 2 + (j % 2) * r + (k.random() - 0.5) * 1.4;
        const y = 13 + r + j * r * 1.78;
        const q = r * (0.8 + k.random() * 0.18);
        const z = F - 4 - k.random() * 5;
        k.rod("wood", "#7a5f47", [x, y, B + 4], [x, y, z], q, q, 9);
        k.rod("wood", "#cda77c", [x, y, z], [x, y, z + 0.4], q * 0.86, q * 0.86, 9);
      }
  },
} satisfies Record<string, Recipe>;

/** A roof sloping one way: down to the back. */
function pent(k: Kit, s: Dim, w: number, d: number, eave: number, cover: string, mat: MatName, color: string, glazed = false) {
  const lift = cover === "green" ? 9 : 3.4;
  const [hi, lo] = [s.h - lift, eave + 2];
  const [W, D] = [s.w / 2, s.d / 2];
  const at = (z: number) => lo + ((hi - lo) * (z + D)) / (2 * D) - 2;
  roofSlope(k, cover, color, [W, lo, -D], [-W, lo, -D], [-W, hi, D], [W, hi, D], s.seed);
  for (const x of [-1, 1]) infill(k, mat, s.c, -d / 2, d / 2, eave - 0.5, at, (z) => [x * (w / 2 - 1), 0, z], [x, 0, 0]);
  if (glazed) k.box("metal", s.a, -w / 2, w / 2, eave - 0.5, at(d / 2), d / 2 - 5, d / 2 - 1);
  else infill(k, mat, s.c, -w / 2, w / 2, eave - 0.5, () => at(d / 2), (x) => [x, 0, d / 2 - 1], [0, 0, 1]);
  k.box(mat === "render" ? "wood" : mat, tint(s.c, 0.12), -W, W, hi - 10, hi - 1.5, D - 2, D);
}

/** A pitched roof in any covering, with its ridge front to back, or side to side. */
function ridged(k: Kit, s: Dim, w: number, d: number, eave: number, cover: string, mat: MatName, color: string, over: number, sideways: boolean) {
  const lift = cover === "green" ? 8 : 2.6;
  const ridge = s.h - lift;
  const [W, D] = [w / 2 + over, d / 2 + over];
  const half = sideways ? D : W;
  const wall = sideways ? d / 2 : w / 2;
  // the slope passes over the top of the wall, and carries on down past it
  const fall = ((ridge - eave) * (half - wall)) / wall;
  const low = Math.max(eave - fall, eave - 14);
  const under = (a: number) => Math.min(ridge, low + ((ridge - low) * (half - Math.abs(a))) / half) - 2.4;
  if (sideways) {
    roofSlope(k, cover, color, [-W, low, D], [W, low, D], [W, ridge, 0], [-W, ridge, 0], s.seed);
    roofSlope(k, cover, color, [W, low, -D], [-W, low, -D], [-W, ridge, 0], [W, ridge, 0], s.seed + 1);
    for (const x of [-1, 1]) infill(k, mat, s.c, -d / 2, d / 2, eave - 0.5, under, (z) => [x * (w / 2 - 1), 0, z], [x, 0, 0]);
  } else {
    roofSlope(k, cover, color, [W, low, D], [W, low, -D], [0, ridge, -D], [0, ridge, D], s.seed);
    roofSlope(k, cover, color, [-W, low, -D], [-W, low, D], [0, ridge, D], [0, ridge, -D], s.seed + 1);
    for (const z of [-1, 1]) infill(k, mat, s.c, -w / 2, w / 2, eave - 0.5, under, (x) => [x, 0, z * (d / 2 - 1)], [0, 0, z]);
  }
  const board = tint(s.c, 0.12);
  const timber: MatName = mat === "render" ? "wood" : mat;
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    if (sideways) k.beam(timber, board, [e * (W - 1), low - 2, f * (D - 1)], [e * (W - 1), ridge - 3, 0], 2, 8);
    else k.beam(timber, board, [f * (W - 1), low - 2, e * (D - 1)], [0, ridge - 3, e * (D - 1)], 8, 2);
  }
  // the capping along the ridge
  if (cover !== "green") {
    const c = tint(color, -0.08);
    const m: MatName = cover === "cedar" ? "wood" : cover === "metal" ? "metal" : "felt";
    if (sideways) k.box(m, c, -W, W, ridge - 1, ridge + 2.4, -5, 5);
    else k.box(m, c, -5, 5, ridge - 1, ridge + 2.4, -D, D);
  }
}
