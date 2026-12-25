"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, loft, placeAt, slab, type DressKit, type DressMat, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, tube, type Recipe } from "./parts";

/** Designer pieces: swivel armchairs, statement seats and tables. */

/* ----------------------------------- Shapes --------------------------------- */

/** A cross-section of something swept along a path: from `in` to `out` across it, `y0` to `y1` up, corners rounded by `r`. */
interface Section {
  in: number;
  out: number;
  y0: number;
  y1: number;
  r: number;
  /** How far its top leans outwards. */
  lean?: number;
}

/**
 * Upholstery that follows a curve: the back of a tub chair, the seat of a
 * curved sofa. `path` gives the middle line on the floor for t from 0 to 1;
 * "out" is to its left as it goes. `round` softens the two ends over that
 * many centimetres.
 */
function sweep(k: DressKit, mat: DressMat, color: string, path: (t: number) => [number, number], section: (t: number) => Section, o: { n?: number; round?: number } = {}) {
  const CORNER = 4;
  const samples = Array.from({ length: 65 }, (_, i) => new THREE.Vector2(...path(i / 64)));
  const run = samples.reduce((a, p, i) => (i ? a + p.distanceTo(samples[i - 1]) : 0), 0);
  const soft = Math.min(0.49, (o.round ?? 0) / run);
  // more sections where the ends curve in
  const ts: number[] = [];
  const n = o.n ?? 36;
  if (soft) for (let i = 0; i < 6; i++) ts.push(soft * (1 - Math.cos((i / 6) * (Math.PI / 2))));
  for (let i = 0; i <= n; i++) ts.push(soft + ((1 - 2 * soft) * i) / n);
  if (soft) for (let i = 5; i >= 0; i--) ts.push(1 - soft * (1 - Math.cos((i / 6) * (Math.PI / 2))));
  const pos: number[] = [];
  const idx: number[] = [];
  const M = (CORNER + 1) * 4;
  for (const t of ts) {
    const s = section(t);
    const [x, z] = path(t);
    const e = 1e-3;
    const [ax, az] = path(Math.max(0, t - e));
    const [bx, bz] = path(Math.min(1, t + e));
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (bz - az) / l;
    const nz = -(bx - ax) / l;
    // rounded ends: the section shrinks about its own middle
    const near = soft ? Math.min(1, Math.min(t, 1 - t) / soft) : 1;
    const squash = 0.08 + 0.92 * Math.sqrt(1 - (1 - near) ** 2);
    const hw = ((s.out - s.in) / 2) * squash;
    const hh = ((s.y1 - s.y0) / 2) * (0.55 + 0.45 * squash);
    const cu = (s.in + s.out) / 2;
    const cv = (s.y0 + s.y1) / 2;
    const r = Math.min(s.r, hw, hh);
    for (let q = 0; q < 4; q++)
      for (let j = 0; j <= CORNER; j++) {
        const a = ((q + j / CORNER) * Math.PI) / 2;
        const sx = q === 0 || q === 3 ? 1 : -1;
        const sy = q < 2 ? 1 : -1;
        const v = cv + sy * (hh - r) + Math.sin(a) * r;
        const u = cu + sx * (hw - r) + Math.cos(a) * r + ((s.lean ?? 0) * (v - s.y0)) / Math.max(1, s.y1 - s.y0);
        pos.push(x + nx * u, v, z + nz * u);
      }
  }
  for (let i = 0; i < ts.length - 1; i++)
    for (let j = 0; j < M; j++) {
      const [a, b] = [i * M + j, i * M + ((j + 1) % M)];
      idx.push(a, b, b + M, a, b + M, a + M);
    }
  for (const [row, turn] of [[0, true], [ts.length - 1, false]] as const) {
    const mid = pos.length / 3;
    const c = [0, 0, 0];
    for (let j = 0; j < M; j++) for (let q = 0; q < 3; q++) c[q] += pos[(row * M + j) * 3 + q] / M;
    pos.push(...c);
    for (let j = 0; j < M; j++) {
      const [a, b] = [row * M + j, row * M + ((j + 1) % M)];
      if (turn) idx.push(mid, b, a);
      else idx.push(mid, a, b);
    }
  }
  k.add(mat, color, facing(pos, idx));
}

/** A closed shape with its faces turned outwards, whichever way round they were listed. */
function facing(pos: number[], idx: number[]) {
  let volume = 0;
  const v = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let i = 0; i < idx.length; i += 3) volume += v(idx[i]).dot(v(idx[i + 1]).cross(v(idx[i + 2])));
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Round the back of a chair, from its right front round to its left, `reach` radians past the middle of each side. */
const horseshoe =
  (rx: number, rz: number, reach: number) =>
  (t: number): [number, number] => {
    const a = -reach + t * (Math.PI + 2 * reach);
    return [rx * Math.cos(a), -rz * Math.sin(a)];
  };
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** 0 at the front of a horseshoe's arms, 1 across its back. */
const behind = (t: number, reach: number, from = 0.1, to = 0.8) => smooth((Math.sin(-reach + t * (Math.PI + 2 * reach)) - from) / (to - from));

/** A round cushion with a soft edge. */
const cushion = (k: DressKit, mat: DressMat, rx: number, rz: number, y0: number, y1: number, z = 0) => {
  const t = y1 - y0;
  loft(k, mat, C, "y", [[0, 0.93], [0.12, 0.98], [0.35, 1], [0.65, 1], [0.86, 0.97], [0.96, 0.9], [1, 0.76], [1.02, 0.4]].map(([f, s]) => ({ t: y0 + f * t, c: [0, z], r: [rx * s, rz * s] })), { seg: 40, square: 0.15 });
};

/** A flat star of feet under a column. */
function star(k: DressKit, mat: DressMat, n: number, r: number, top: number, turn = Math.PI / 4) {
  k.rod(mat, C, [0, 3, 0], [0, top, 0], 2.6, 2.2, 20);
  k.drum(mat, C, [0, 2.6, 0], 4.4, 3, 24, 3.4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + turn;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.beam(mat, C, [c * 2, 4.6, s * 2], [c * (r - 1.4), 1.8, s * (r - 1.4)], 3.4, 1.6);
    k.drum("cloth", BLACK, [c * (r - 1.8), 0, s * (r - 1.8)], 1.8, 1.4, 14);
  }
}

/** A gently curved sheet, `w` across and `len` up from y = 0, its sides coming forward by `bend`: plywood when thin, a cushion when thick. */
function shell(mat: DressMat, w: number, len: number, bend: number, t: number, r: number, z = 0) {
  const k = dressKit(1);
  sweep(k, mat, C, (q) => [(q - 0.5) * w, bend * (2 * q - 1) ** 2 + z], () => ({ in: -t / 2, out: t / 2, y0: 0, y1: len, r }), { n: 20, round: Math.min(w, len) * 0.13 });
  return k;
}
/** Leaning back by `tilt`, its lower edge at (0, y, z). */
const leaned = (y: number, z: number, tilt: number) => new THREE.Matrix4().makeTranslation(0, y, z).multiply(new THREE.Matrix4().makeRotationX(-tilt));

/** A closed, smooth outline through a few points. */
const blob = (pts: Array<[number, number]>) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal").getPoints(64).slice(0, -1).map((p): [number, number] => [p.x, p.y]);
/** Lays an outline drawn as if seen from above flat, its underside at y. */
const flat = (y: number, x = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));

/* ----------------------------------- Pieces --------------------------------- */

export const DESIGNER = {
  swivelTub(k, { w, d, h }) {
    const seat = Math.min(43, h * 0.62);
    const t = Math.min(w, d) * 0.17;
    const reach = 0.62;
    k.drum("metal", C, [0, 0, 0], Math.min(w, d) * 0.31, 1.4, 48);
    k.rod("metal", C, [0, 1, 0], [0, 9, 0], 4, 4, 24);
    // the body under the seat, then the back wrapped round it
    cushion(k, "fabric", w / 2 - t * 0.7, d / 2 - t * 0.7, 8, seat - 15);
    sweep(k, "fabric", C, horseshoe(w / 2 - t / 2, d / 2 - t / 2, reach), (q) => ({ in: -t / 2, out: t / 2, y0: 9, y1: seat + 13 + (h - seat - 13) * behind(q, reach, 0, 0.9), r: t * 0.48 }), { n: 44, round: t * 0.55 });
    cushion(k, "fabric", w / 2 - t - 0.5, d / 2 - t * 0.55, seat - 15, seat, t * 0.42);
    k.pad("fabric", C, -w * 0.25, w * 0.25, seat, seat + (h - seat) * 0.72, -d / 2 + t, -d / 2 + t + 11, 5, { rot: [-0.16, 0, 0] });
  },

  swivelWing(k, { w, d, h }) {
    const seat = Math.min(44, h * 0.45);
    const t = 9;
    const reach = 0.3;
    star(k, "accent", 4, Math.min(w, d) * 0.36, seat - 18);
    const arm = seat + 19;
    cushion(k, "fabric", w / 2 - t * 0.8, d / 2 - t, seat - 20, seat - 11, 2);
    sweep(k, "fabric", C, horseshoe(w / 2 - t / 2 - 1, d / 2 - t / 2 - 7, reach), (q) => ({ in: -t / 2, out: t / 2, y0: seat - 19, y1: arm + (h - arm) * behind(q, reach, 0.34, 0.86), r: t * 0.48, lean: 8 * behind(q, reach, 0.1, 0.9) }), { n: 56, round: 7 });
    cushion(k, "fabric", w / 2 - t - 2, d / 2 - t - 1, seat - 11, seat, 5);
    // a tall padded back in three rolls, and a small pillow for the head
    const zB = -d / 2 + t + 13;
    const up = (h - seat - 6) / 3;
    for (let i = 0; i < 3; i++) {
      const [y, wide] = [seat + 1 + i * up, w * (0.32 - i * 0.03)];
      k.pad("fabric", C, -wide, wide, y, y + up + 0.8, zB - 4 - i * 0.4, zB + 5 - i * 0.4, 4.4, { rot: [-0.1, 0, 0] });
    }
    k.pad("accent", C, -w * 0.18, w * 0.18, h - 27, h - 13, zB + 1, zB + 8, 3.2, { rot: [-0.14, 0, 0] });
  },

  swivelCocoon(k, { w, d, h }) {
    const seat = Math.min(43, h * 0.4);
    const low = 17;
    star(k, "metal", 4, Math.min(w, d) * 0.38, low + 5);
    const mid: V3 = [0, (h + low) / 2, 0];
    const half: V3 = [w / 2, (h - low) / 2, d / 2];
    // an egg, open at the front: `f` is how far round from the middle of its back
    const open = 1.98;
    const lift = 0.2;
    const at = (f: number, a: number, s: number) => {
      const v = new THREE.Vector3(Math.sin(f) * Math.cos(a), Math.sin(f) * Math.sin(a), -Math.cos(f)).applyAxisAngle(new THREE.Vector3(1, 0, 0), -lift);
      // narrower towards the bottom, like an egg on its point
      const slim = 1 - 0.13 * Math.max(0, -v.y);
      return [mid[0] + v.x * half[0] * s * slim, mid[1] + v.y * half[1] * s, mid[2] + v.z * half[2] * s * slim] as V3;
    };
    const N = 48;
    const R = 22;
    const pos: number[] = [];
    const lining: number[] = [];
    const skin = (list: number[], s: number, out: boolean) => {
      for (let i = 0; i < R; i++)
        for (let j = 0; j < N; j++) {
          const p = (a: number, b: number) => at((a / R) * open, (b / N) * Math.PI * 2, s);
          const [q00, q01, q10, q11] = [p(i, j), p(i, j + 1), p(i + 1, j), p(i + 1, j + 1)];
          for (const c of out ? [q00, q01, q11, q00, q11, q10] : [q00, q11, q01, q00, q10, q11]) list.push(...c);
        }
    };
    skin(pos, 1, true);
    skin(lining, 0.93, false);
    for (const [mat, list] of [["accent", pos], ["fabric", lining]] as const) k.add(mat, C, smoothed(list, mat === "accent" ? 1 : -1, mid));
    const lip = Array.from({ length: 40 }, (_, j) => at(open, (j / 40) * Math.PI * 2, 0.967));
    tube(k, "accent", C, lip, Math.min(w, d) * 0.021, { closed: true, seg: 90 });
    cushion(k, "fabric", w * 0.35, d * 0.36, seat - 13, seat, d * 0.05);
    k.pad("fabric", C, -w * 0.27, w * 0.27, seat, seat + h * 0.36, -d * 0.35, -d * 0.35 + 13, 6, { rot: [-0.2, 0, 0] });
  },

  loungeChair(k, { w, d, h }) {
    const seat = Math.min(40, h * 0.46);
    const wide = w * 0.8;
    // five feet, black with polished tops
    star(k, "accent", 5, Math.min(w, d) * 0.4, seat - 15, Math.PI / 2);
    k.rod("shiny", STEEL, [0, seat - 17, 0], [0, seat - 11, -2], 3, 7, 24);
    const put = (mat: DressMat, size: [number, number, number, number, number], m: THREE.Matrix4, z = 0) => k.absorb(shell(mat, ...size, z), m);
    // seat: lying nearly flat, front edge a little higher
    const lying = new THREE.Matrix4().makeTranslation(0, seat - 10, d / 2 - 5).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 - 0.16));
    put("accent", [wide, d * 0.62, 7, 1.5, 0.7], lying, -4);
    put("fabric", [wide - 5, d * 0.62 - 4, 5, 9, 4.2], lying.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2, 0)), 2);
    // back and headrest
    const backUp = (h - seat) * 0.5;
    const back = leaned(seat - 1, -d * 0.2, 0.36);
    put("accent", [wide, backUp, 8, 1.5, 0.7], back, -5);
    put("fabric", [wide - 5, backUp - 3, 6, 9, 4.2], back.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.5, 0)), 1);
    const head = leaned(seat - 1 + backUp * 0.97, -d * 0.2 - backUp * 0.4, 0.4);
    const headUp = (h - (seat - 1 + backUp * 0.97)) / Math.cos(0.4) - 1;
    put("accent", [wide, headUp, 8, 1.5, 0.7], head, -5);
    put("fabric", [wide - 5, headUp - 3, 6, 9, 4.2], head.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.5, 0)), 1);
    for (const s of [-1, 1]) {
      // steel strips joining the shells behind, and padded arms
      k.beam("shiny", STEEL, [s * wide * 0.2, seat - 6, -d * 0.2 - 7], [s * wide * 0.2, h - 9, -d * 0.2 - backUp * 0.4 - headUp * 0.28 - 8], 3, 0.8);
      k.pad("fabric", C, s * (w / 2 - 5.5) - 5.5, s * (w / 2 - 5.5) + 5.5, seat + 11, seat + 17, -d * 0.24, d * 0.2, 2.8, { rot: [0.1, 0, 0] });
      k.pad("accent", C, s * (w / 2 - 5.5) - 4, s * (w / 2 - 5.5) + 4, seat - 6, seat + 12, -d * 0.12, d * 0.06, 1.6);
    }
  },

  loungeStool(k, { w, d, h }) {
    star(k, "accent", 4, Math.min(w, d) * 0.42, h - 15);
    k.rod("shiny", STEEL, [0, h - 17, 0], [0, h - 11, 0], 3, 7, 24);
    const lying = new THREE.Matrix4().makeTranslation(0, h - 11, d / 2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    k.absorb(shell("accent", w, d, 7, 1.5, 0.7, 0), lying);
    k.absorb(shell("fabric", w - 5, d - 4, 5, 9, 4.2, 6), lying.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2, 0)));
  },

  steelChair(k, { w, d, h }) {
    const seat = Math.min(42, h * 0.56);
    const arm = h * 0.74;
    const x = w / 2 - 1.3;
    const r = 1.25;
    const [f, b] = [d / 2 - r, -d / 2 + r];
    const bent = (pts: V3[]) => {
      // straight runs with tight bends between them
      const out: V3[] = [];
      pts.forEach((p, i) => {
        const q = new THREE.Vector3(...p);
        for (const other of [pts[i - 1], pts[i + 1]]) {
          if (!other || i === 0 || i === pts.length - 1) continue;
          const o = new THREE.Vector3(...other);
          out.push(q.clone().add(o.sub(q).setLength(Math.min(6, o.length() / 3))).toArray());
        }
        if (i === 0 || i === pts.length - 1) out.push(p);
      });
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i < out.length - 1; i++) {
        const [a, c] = [new THREE.Vector3(...out[i]), new THREE.Vector3(...out[i + 1])];
        if (i % 2 === 0) path.add(new THREE.LineCurve3(a, c));
        else path.add(new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(...pts[(i + 1) / 2]), c));
      }
      k.add("metal", C, new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 90, r, 12, false));
    };
    for (const s of [-1, 1]) {
      bent([[s * x, r, b + 4], [s * x, r, f], [s * x, arm, f - 3], [s * x, arm, b + 6], [s * x, h * 0.42, b + 10]]);
      // the frame that holds the leather
      bent([[s * (x - 7), h - 2, b + 2], [s * (x - 7), seat - 9, -d * 0.18], [s * (x - 7), seat - 2, f - 7]]);
      k.pad("fabric", C, s * x - 2.6, s * x + 2.6, arm + 0.8, arm + 2.6, b + 14, f - 10, 0.8);
    }
    for (const [y, z] of [[r, b + 4], [h * 0.42, b + 10], [seat - 4, f - 12]] as const) k.rod("metal", C, [-x, y, z], [x, y, z], r, r, 12);
    // slung seat and back, dipping a little in the middle
    const sling = (a: V3, c: V3, up: number) => {
      const n = 10;
      const wide = x - 5.5;
      const len = Math.hypot(c[1] - a[1], c[2] - a[2]);
      const one = dressKit(1);
      sweep(one, "fabric", C, (q) => [0, (q - 0.5) * len], (q) => ({ in: -wide, out: wide, y0: -up - 2.2 * Math.sin(q * Math.PI), y1: up - 2.2 * Math.sin(q * Math.PI), r: up }), { n, round: 1.5 });
      const tilt = Math.atan2(a[1] - c[1], c[2] - a[2]);
      k.absorb(one, new THREE.Matrix4().makeTranslation(0, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2).multiply(new THREE.Matrix4().makeRotationX(tilt)));
    };
    sling([0, seat - 6, -d * 0.18], [0, seat + 1, f - 7], 1.7);
    sling([0, h - 2, b + 2], [0, seat + 4, -d * 0.2], 1.4);
  },

  curvedSofa(k, { w, d, h }) {
    const seat = Math.min(42, h * 0.62);
    const wide = 0.62;
    // the middle line of the back, an arc whose centre is in front of the sofa
    const R = (w / 2 - 8) / Math.sin(wide);
    const arc = (from: number, to: number, off: number) => (t: number): [number, number] => {
      const a = from + (to - from) * t;
      return [(R - off) * Math.sin(a), -(R - off) * Math.cos(a)];
    };
    const depth = d * 0.75;
    sweep(k, "cloth", BLACK, arc(-wide * 0.92, wide * 0.92, depth / 2), () => ({ in: -depth * 0.38, out: depth * 0.38, y0: 0, y1: 8, r: 1 }), { round: 24 });
    sweep(k, "fabric", C, arc(-wide, wide, depth / 2), () => ({ in: -depth / 2, out: depth / 2, y0: 6, y1: seat - 15, r: 6 }), { round: 30 });
    // two seat cushions, and a back that stops short of one end
    for (const [a, b] of [[-1, 0], [0, 1]]) sweep(k, "fabric", C, arc(a * wide * 0.985 + (a ? 0 : 0.003), b * wide * 0.985 - (b ? 0 : 0.003), depth / 2 - 7), () => ({ in: -depth / 2 + 7, out: depth / 2 - 6, y0: seat - 16, y1: seat, r: 6.5 }), { n: 24, round: 9 });
    sweep(k, "fabric", C, arc(-wide * 0.99, wide * 0.74, 11), (t) => ({ in: -13, out: 11, y0: 10, y1: h - (h - seat) * 0.22 * smooth((t - 0.72) / 0.28), r: 11 }), { round: 16 });
    for (const [a, turn, s] of [[-0.46, 0.5, 1], [0.24, -0.25, 0.86]] as const) {
      const z = -(R - 38) * Math.cos(a);
      k.ball("accent", C, [(R - 38) * Math.sin(a), seat + 13.5 * s, z], [21 * s, 14.5 * s, 9 * s], 24, { rot: [-0.32, turn, 0] });
    }
  },

  daybed(k, { w, d, h }) {
    const seat = Math.min(42, h * 0.72);
    const rail = seat - 17;
    for (const s of [-1, 1]) {
      k.pad("accent", C, -w / 2, w / 2, rail - 6, rail, s > 0 ? d / 2 - 3.4 : -d / 2, s > 0 ? d / 2 : -d / 2 + 3.4, 0.8);
      k.pad("accent", C, s > 0 ? w / 2 - 9 : -w / 2 + 5.6, s > 0 ? w / 2 - 5.6 : -w / 2 + 9, rail - 6, rail, -d / 2, d / 2, 0.8);
      for (const q of [-1, 1]) k.rod("accent", C, [s * (w / 2 - 7.4), 0, q * (d / 2 - 5)], [s * (w / 2 - 7.4), rail - 2, q * (d / 2 - 5)], 1.6, 2.4, 16);
    }
    for (let i = 0; i < 9; i++) k.box("accent", C, -w / 2 + 12 + (i * (w - 32)) / 8, -w / 2 + 20 + (i * (w - 32)) / 8, rail - 3, rail - 1, -d / 2 + 3, d / 2 - 3);
    // the mattress in squares, each a cushion of its own, buttoned where they meet
    const [nx, nz] = [Math.max(3, Math.round(w / 29)), Math.max(2, Math.round(d / 29))];
    const [sx, sz] = [(w - 2) / nx, (d - 2) / nz];
    k.pad("fabric", C, -w / 2 + 2, w / 2 - 2, rail, seat - 3, -d / 2 + 2, d / 2 - 2, 2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.pad("fabric", C, -w / 2 + 1 + i * sx, -w / 2 + 1 + (i + 1) * sx, rail + 0.4, seat, -d / 2 + 1 + j * sz, -d / 2 + 1 + (j + 1) * sz, 3.4);
    const r = (h - seat) / 2 + 0.6;
    const bx = -w / 2 + r + 7;
    for (const s of [-1, 1]) k.rod("fabric", C, [bx, seat + r - 1.2, 0], [bx, seat + r - 1.2, s * (d / 2 - 6)], r, r, 32);
    for (const s of [-1, 1]) {
      k.ball("fabric", C, [bx, seat + r - 1.2, s * (d / 2 - 6)], [r, r, 2], 24);
      k.box("leather", "#4a3020", bx - r - 0.2, bx + r + 0.2, seat + r - 2.4, seat + r, s * d * 0.26 - 1.2, s * d * 0.26 + 1.2);
      k.ring("leather", "#4a3020", [bx, seat + r - 1.2, s * d * 0.26], r + 0.05, 0.35, { seg: 40, tubeSeg: 5 });
    }
  },

  pebbleTables(k, { w, d, h }) {
    const table = (mat: DressMat, cx: number, cz: number, rx: number, rz: number, top: number, turn: number) => {
      const pts = ([[1, 0.05], [0.62, 0.8], [-0.12, 0.98], [-0.86, 0.66], [-0.98, -0.12], [-0.5, -0.86], [0.3, -0.92], [0.85, -0.58]] as const).map(([x, y]): [number, number] => [x * rx, y * rz]);
      const one = dressKit(3);
      slab(one, mat, C, blob(pts), 5, flat(top - 5), 1.3);
      for (const [x, z] of [[0.52, 0.34], [-0.55, 0.3], [-0.02, -0.52]]) one.rod(mat, C, [x * rx, 0, z * rz], [x * rx, top - 4, z * rz], 5.4, 5.4, 28);
      k.absorb(one, placeAt(cx, 0, cz, turn));
    };
    table("main", -w / 2 + w * 0.34, -d * 0.06, w * 0.34, d * 0.44, h, 0);
    table("accent", w / 2 - w * 0.225, d / 2 - d * 0.31, w * 0.225, d * 0.31, h * 0.74, 0);
  },

  sculptedTable(k, { w, d, h }) {
    const t = 1.9;
    const pts: Array<[number, number]> = [[0.5 * w, -0.08 * d], [0.34 * w, 0.3 * d], [-0.02 * w, 0.44 * d], [-0.4 * w, 0.42 * d], [-0.5 * w, 0.12 * d], [-0.36 * w, -0.28 * d], [-0.02 * w, -0.5 * d], [0.34 * w, -0.4 * d]];
    slab(k, "glass", "#a9c9c2", blob(pts), t, flat(h - t), 0.5);
    // two matching pieces of wood: one stands on its long side, the other is turned over and balanced across it
    const u = h - t;
    const wing = (mat: DressMat, m: THREE.Matrix4) => {
      const s = w * 0.36;
      const side = blob([[-s, 0.05 * u], [-s * 0.4, 0.02 * u], [s * 0.35, 0], [s * 0.8, 0.12 * u], [s, 0.55 * u], [s * 0.94, 0.98 * u], [s * 0.72, u], [s * 0.55, 0.62 * u], [s * 0.16, 0.36 * u], [-s * 0.5, 0.3 * u], [-s * 0.98, 0.24 * u]]);
      const lo = Math.min(...side.map((p) => p[1]));
      const hi = Math.max(...side.map((p) => p[1]));
      slab(k, mat, C, side.map(([x, y]): [number, number] => [x, ((y - lo) / (hi - lo)) * u]), 7.5, m.multiply(new THREE.Matrix4().makeTranslation(0, 0, -3.75)), 2);
    };
    wing("main", new THREE.Matrix4().makeRotationY(0.52));
    wing("accent", new THREE.Matrix4().makeRotationY(-0.86));
  },

  archConsole(k, { w, d, h }) {
    const t = 4.5;
    k.pad("accent", C, -w / 2, w / 2, h - t, h, -d / 2, d / 2, 1.4);
    // one slab with arches cut up into it from the floor
    const n = Math.max(2, Math.round(w / 48));
    const x = w / 2 - 4;
    const leg = 7;
    const span = (2 * x - leg * (n + 1)) / n;
    const spring = Math.max(6, h - t - 7 - span / 2);
    const pts: Array<[number, number]> = [[-x, 0]];
    for (let i = 0; i < n; i++) {
      const a = -x + leg + i * (span + leg);
      pts.push([a, 0]);
      for (let j = 0; j <= 20; j++) {
        const q = Math.PI - (j / 20) * Math.PI;
        pts.push([a + span / 2 + (Math.cos(q) * span) / 2, spring + (Math.sin(q) * span) / 2]);
      }
      pts.push([a + span, 0]);
    }
    pts.push([x, 0], [x, h - t], [-x, h - t]);
    slab(k, "main", C, pts, d - 6, placeAt(0, 0, -d / 2 + 3));
  },

  stackedTable(k, { w, d, h }) {
    const r = Math.min(w, d) / 2;
    const sizes = [0.72, 0.5, 0.84, 0.42, 0.66, 1];
    const step = h / sizes.length;
    sizes.forEach((s, i) => {
      const e = Math.min(1.6, step * 0.24);
      const up = i === sizes.length - 1 ? step * 0.74 : step; // room for the top on the last one
      k.turned(i % 2 ? "accent" : "main", C, [0, i * step, 0], [[0, 0], [r * s - e, 0], [r * s - e * 0.3, e * 0.3], [r * s, e], [r * s, up - e], [r * s - e * 0.3, up - e * 0.3], [r * s - e, up], [0, up]], 56);
    });
    // the top is the first colour
    k.drum("main", C, [0, h - step * 0.28, 0], r * 0.99, step * 0.28, 56);
  },

  ribbonTable(k, { w, d, h }) {
    const t = 3.6;
    const top = Array.from({ length: 72 }, (_, i): [number, number] => {
      const a = (i / 72) * Math.PI * 2;
      const bend = (v: number) => Math.sign(v) * Math.abs(v) ** 0.82;
      return [(bend(Math.cos(a)) * w) / 2, (bend(Math.sin(a)) * d) / 2];
    });
    slab(k, "main", C, top, t, flat(h - t), 1.2);
    // each base is a tall slab curled into a C, the two back to back
    for (const s of [-1, 1]) {
      const r = d * 0.27;
      const one = dressKit(2);
      sweep(one, "accent", C, (q) => { const a = -1.75 + q * 3.5; return [Math.cos(a) * r * 0.72, Math.sin(a) * r]; }, () => ({ in: -5, out: 5, y0: 0, y1: h - t, r: 1 }), { n: 40, round: 5 });
      k.absorb(one, placeAt(s * w * 0.2, 0, 0, s > 0 ? Math.PI : 0));
    }
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;

/** A curved skin of separate triangles, shaded as one smooth surface: its normals point away from (or towards) a middle point. */
function smoothed(list: number[], way: 1 | -1, mid: V3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
  const n = new Float32Array(list.length);
  const size = [0, 1, 2].map((q) => Math.max(...list.filter((_, i) => i % 3 === q).map((v) => Math.abs(v - mid[q]))));
  const v = new THREE.Vector3();
  for (let i = 0; i < list.length; i += 3) {
    v.set((list[i] - mid[0]) / size[0] ** 2, (list[i + 1] - mid[1]) / size[1] ** 2, (list[i + 2] - mid[2]) / size[2] ** 2).normalize().multiplyScalar(way);
    n.set([v.x, v.y, v.z], i);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  return g;
}
