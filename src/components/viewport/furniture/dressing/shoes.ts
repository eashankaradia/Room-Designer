"use client";

import * as THREE from "three";
import { along, skin, soft, type Cloth, type Point } from "./garments";
import type { DressKit } from "./shapes";

/**
 * Shoes, each drawn along its length: an upper that is open where the foot
 * goes in, with a lining, over a sole cut to its outline. Lengths in cm.
 */

export type ShoeKind = "heels" | "trainers" | "ankleBoots" | "flats";

type Line = ReadonlyArray<readonly [number, number]>;
interface Last {
  /** Half the width along the shoe (0 the heel, 1 the toe), as shares of the widest. */
  plan: Line;
  /** How high the upper stands, in shares of the length; round the opening, how high its edge is. */
  rim: Line;
  /** Half the width of the opening, as shares of the half width there. */
  open: Line;
  /** Thickness of the sole and height of the heel, in shares of the length. */
  sole: number;
  heel: number;
  /** How much wider the sole is than the upper. */
  welt: number;
}

const FOOT: Line = [[0, 0.02], [0.012, 0.36], [0.04, 0.6], [0.09, 0.75], [0.17, 0.82], [0.36, 0.72], [0.55, 0.87], [0.7, 1], [0.81, 0.96], [0.89, 0.8], [0.945, 0.58], [0.98, 0.4], [1, 0.14]];
const SLIM: Line = [[0, 0.02], [0.012, 0.3], [0.04, 0.48], [0.1, 0.62], [0.18, 0.66], [0.36, 0.5], [0.55, 0.7], [0.7, 0.84], [0.82, 0.7], [0.91, 0.46], [0.97, 0.25], [1, 0.08]];

const LASTS: Record<ShoeKind, Last> = {
  trainers: {
    plan: FOOT,
    rim: [[0, 0.26], [0.04, 0.29], [0.12, 0.25], [0.22, 0.215], [0.32, 0.24], [0.42, 0.29], [0.47, 0.275], [0.6, 0.205], [0.72, 0.15], [0.84, 0.115], [0.94, 0.085], [1, 0.03]],
    open: [[0.03, 0], [0.06, 0.45], [0.1, 0.62], [0.26, 0.68], [0.36, 0.56], [0.43, 0.3], [0.45, 0]],
    sole: 0.085,
    heel: 0,
    welt: 0.032,
  },
  flats: {
    plan: FOOT,
    rim: [[0, 0.17], [0.04, 0.185], [0.14, 0.15], [0.24, 0.13], [0.36, 0.14], [0.47, 0.165], [0.55, 0.165], [0.7, 0.13], [0.84, 0.105], [0.94, 0.075], [1, 0.02]],
    open: [[0.025, 0], [0.05, 0.5], [0.1, 0.7], [0.26, 0.78], [0.38, 0.66], [0.47, 0.34], [0.49, 0]],
    sole: 0.026,
    heel: 0.05,
    welt: 0.018,
  },
  ankleBoots: {
    plan: FOOT,
    rim: [[0, 0.66], [0.02, 0.68], [0.2, 0.665], [0.345, 0.68], [0.375, 0.56], [0.41, 0.4], [0.47, 0.28], [0.58, 0.205], [0.72, 0.15], [0.84, 0.12], [0.94, 0.09], [1, 0.03]],
    open: [[0.02, 0], [0.045, 0.6], [0.09, 0.78], [0.2, 0.84], [0.29, 0.78], [0.345, 0.5], [0.36, 0]],
    sole: 0.045,
    heel: 0.09,
    welt: 0.018,
  },
  heels: {
    plan: SLIM,
    rim: [[0, 0.17], [0.04, 0.18], [0.12, 0.13], [0.24, 0.07], [0.42, 0.045], [0.58, 0.05], [0.68, 0.075], [0.76, 0.085], [0.86, 0.072], [0.95, 0.045], [1, 0.015]],
    open: [[0.02, 0], [0.045, 0.55], [0.1, 0.8], [0.3, 0.9], [0.56, 0.9], [0.65, 0.66], [0.7, 0.3], [0.715, 0]],
    sole: 0.018,
    heel: 0.36,
    welt: 0.01,
  },
};

/** Where the shoe is drawn along its length: closer together where it bends. */
const ROWS: Record<ShoeKind, number[]> = {
  trainers: [0, 0.012, 0.04, 0.08, 0.15, 0.24, 0.33, 0.4, 0.45, 0.54, 0.65, 0.755, 0.77, 0.86, 0.93, 0.975, 1],
  flats: [0, 0.012, 0.04, 0.08, 0.15, 0.25, 0.36, 0.44, 0.49, 0.58, 0.69, 0.8, 0.88, 0.94, 0.978, 1],
  ankleBoots: [0, 0.012, 0.04, 0.09, 0.19, 0.29, 0.34, 0.36, 0.385, 0.42, 0.48, 0.58, 0.7, 0.81, 0.89, 0.945, 0.98, 1],
  heels: [0, 0.012, 0.04, 0.1, 0.2, 0.33, 0.46, 0.58, 0.66, 0.715, 0.8, 0.88, 0.95, 1],
};

/**
 * One shoe, toe towards +Z, its sole on y = 0, middle of its length at z = 0.
 * `side` is -1 for the left one: the toe leans in a little.
 */
export function shoe(k: DressKit, kind: ShoeKind, L: number, body: Cloth, sole: Cloth, side: 1 | -1, m: THREE.Matrix4, stripe: Cloth = { mat: "cloth", color: "#5d7f6d" }) {
  const last = LASTS[kind];
  const W = L * 0.172;
  const trainer = kind === "trainers";
  const heelH = last.heel * L;
  const soleH = last.sole * L;
  const lift = (t: number) => (kind === "heels" ? heelH * (t > 0.68 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * t) / 0.68)) : heelH * (1 - soft(0.2, 0.62, t))) + L * 0.05 * soft(0.76, 1, t) ** 1.5 * (kind === "heels" ? 0.2 : 1);
  const mid = (t: number) => -side * W * 0.24 * Math.max(0, t - 0.45);
  const z = (t: number) => (t - 0.5) * L;
  const wide = (t: number) => W * along(last.plan, t);
  /** On the upper: `a` 0 at the sole, 1 at the edge of the opening (or the middle of the top); s which side; out: proud of it. */
  const on = (t: number, a: number, s: number, out = 0, light = 1): Point => {
    const w = wide(t);
    const gap = along(last.open, t) * w;
    const h = along(last.rim, t) * L;
    const e = (a * Math.PI) / 2;
    const y = Math.sin(e) ** 0.86 * h;
    return [mid(t) + s * (gap + (w - gap) * Math.cos(e) ** 0.8 + out * Math.cos(e)), lift(t) + soleH * 0.9 + y + out * Math.sin(e), z(t), light];
  };
  const lining: [number, number, number] = kind === "heels" || kind === "flats" ? [0.86, 0.72, 0.54] : [0.5, 0.48, 0.46];

  const N = 6;
  const rows = ROWS[kind].map((t) => {
    // a seam where the toe cap starts
    const seam = trainer && t === 0.77 ? 0.72 : 1;
    const half = (s: number) => Array.from({ length: N + 1 }, (_, i) => on(t, i / N, s, 0, seam * (i === N && along(last.open, t) > 0 ? 0.82 : 1)));
    return [...half(-1), ...half(1).reverse()];
  });
  // closed at the very tip
  rows.push(rows[rows.length - 1].map(([x, , q, l]) => [x, lift(1) + soleH * 0.9, q + 0.05, l] as const));
  // nothing across the opening
  const isOpen = ROWS[kind].map((t) => along(last.open, t) > 0);
  skin(k, body, rows, false, m, false, (j, i) => i === N && (isOpen[j] || isOpen[j + 1]));

  // the lining and the insole, seen through the opening
  const opens = ROWS[kind].filter((t) => along(last.open, t) > 0);
  const [t0, t1] = [last.open[0][0], last.open[last.open.length - 1][0]];
  const inside = [t0 + 0.002, ...opens, t1 - 0.002].map((t) => {
    const w = wide(t);
    const gap = along(last.open, t) * w;
    const top = on(t, 1, 1)[1];
    const deep = Math.max(lift(t) + soleH + 0.25, top - gap * 3);
    const c = mid(t);
    return ([[-1, top, 1], [-0.97, (top + deep) / 2, 0.75], [-0.86, deep, 0.6], [0, deep - 0.05, 0.8], [0.86, deep, 0.6], [0.97, (top + deep) / 2, 0.75], [1, top, 1]] as const).map(([x, y, l]) => [c + x * gap, y, z(t), l] as const);
  });
  const lined = new THREE.Color().setRGB(...lining);
  skin(k, { mat: "leather", color: `#${lined.getHexString()}` }, inside, false, m);

  /** Something lying on the upper, from t0 to t1 and from a0 up one side to a1 down the other (a > 1 is past the middle). */
  const patch = (paint: Cloth, ts: number[], as: number[], out: number, light = 1) => {
    const p = ts.map((t, j) => as.map((a, i) => on(t, a > 1 ? 2 - a : a, a > 1 ? 1 : -1, j === 0 || j === ts.length - 1 || i === 0 || i === as.length - 1 ? -0.02 : out, light)));
    skin(k, paint, p, false, m);
  };

  // the sole, cut to the outline
  const edge = [0, 0.012, 0.04, 0.1, 0.2, 0.34, 0.48, 0.6, 0.7, 0.8, 0.88, 0.94, 0.975, 1];
  const round = [...edge.map((t) => [t, 1] as const), ...edge.slice(1, -1).reverse().map((t) => [t, -1] as const)];
  const outline = (upTo: (t: number) => number, out: number, light: number, only = 1): Point[] =>
    round.map(([t, s]) => {
      const q = Math.min(t, only);
      const end = t < 0.02 ? -out * L : t > 0.97 ? out * L : 0;
      return [mid(q) + s * (wide(q) + out * L * (t === 0 || t === 1 ? 0.2 : 1)), upTo(q), z(q) + (q === t ? end : 0), light] as const;
    });
  const e = last.welt;
  const at = (f: number) => (t: number) => lift(t) + soleH * f;
  skin(k, sole, trainer
    ? [outline(at(0), e * 0.75, 0.7), outline(at(0.18), e, 0.92), outline(at(0.4), e * 1.05, 0.97), outline(at(0.44), e * 0.8, 0.72), outline(at(0.5), e, 1), outline(at(0.95), e * 0.8, 1), outline(at(1.12), e * 0.45, 1.02), outline(at(1.15), -0.02, 0.9)]
    : [outline(at(0), e * 0.8, 0.7), outline(at(0.15), e, 1), outline(at(0.9), e, 1.15), outline(at(1.05), e * 0.7, 1.05), outline(at(1.05), -0.02, 0.8)], true, m);
  // the underside
  skin(k, sole, [outline(at(0), e * 0.75, 0.55), outline(at(0), -wide(0.7) / L, 0.55).map(([, y, zz, l], i) => [mid(round[i][0]), y, zz, l] as const)], true, m, true);

  if (kind === "heels") {
    const g = new THREE.CylinderGeometry(W * 0.5, 0.5, heelH + 0.3, 12, 4);
    const pos = g.attributes.position;
    // it curves in under the foot
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * 0.8 + 1.1 * Math.sin((0.5 - pos.getY(i) / (heelH + 0.3)) * Math.PI));
    g.computeVertexNormals();
    g.translate(0, heelH / 2, z(0.075));
    k.add(body.mat, body.color, g.applyMatrix4(m));
    return;
  }
  if (heelH > 0.3) skin(k, sole, [outline(() => 0, e * 0.6, 0.7, 0.29), outline(() => heelH * 0.12, e * 0.9, 1, 0.29), outline((t) => lift(t) + 0.2, e * 0.85, 1.1, 0.27)], true, m);

  if (kind === "ankleBoots") {
    // the elastic at each side, and the loop to pull them on by
    const dark: Cloth = { mat: "woven", color: "#2b2826" };
    for (const s of [0, 1]) patch(dark, [0.135, 0.14, 0.2, 0.255, 0.26], (s ? [1.62, 1.6, 1.45, 1.3, 1.08, 1.06] : [0.38, 0.4, 0.55, 0.7, 0.92, 0.94]), 0.1);
    k.add(body.mat, body.color, new THREE.TorusGeometry(0.9, 0.16, 5, 10).scale(0.5, 1.2, 1).rotateY(Math.PI / 2).translate(0, L * 0.72 + heelH, z(0.01)).applyMatrix4(m));
  } else if (kind === "flats") {
    // the strap across the top, and the seam round the toe
    patch(body, [0.53, 0.535, 0.62, 0.625], [0.3, 0.33, 0.6, 0.85, 1, 1.15, 1.4, 1.67, 1.7], 0.22, 0.94);
    patch(body, [0.66, 0.67, 0.8, 0.9, 0.91], [0.58, 0.6, 0.8, 1, 1.2, 1.4, 1.42], 0.12, 1.06);
  } else {
    // the tongue under the laces, a patch at the heel and one along the side
    patch({ ...body, color: body.color }, [0.43, 0.44, 0.52, 0.62, 0.68, 0.69], [0.74, 0.76, 0.88, 1, 1.12, 1.24, 1.26], 0.08, 0.84);
    patch(stripe, [0.005, 0.02, 0.06, 0.1, 0.105], [0.45, 0.47, 0.7, 0.9, 0.92], 0.1);
    patch(stripe, [0.005, 0.02, 0.06, 0.1, 0.105], [1.08, 1.1, 1.3, 1.53, 1.55], 0.1);
    for (const s of [-1, 1]) {
      const line = [0.36, 0.42, 0.48, 0.54].map((t, i) => [-0.022, 0.022].map((q) => on(t + q, 0.2 + i * 0.17, s, 0.09)));
      skin(k, stripe, line, false, m, s < 0);
    }
    const lace = (pts: Point[], r = 0.2) => k.add("cloth", "#f7f5f0", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, q]) => new THREE.Vector3(x, y, q))), 7, r, 5).scale(1, 1, 1).applyMatrix4(m));
    for (let i = 0; i < 5; i++) {
      const t = 0.455 + i * 0.05;
      const u = i % 2 ? 0.012 : -0.012;
      lace([on(t - u, 0.7, -1, 0.05), on(t - u / 2, 0.86, -1, 0.3), on(t + u / 2, 0.86, 1, 0.3), on(t + u, 0.7, 1, 0.05)]);
    }
    const [bx, by, bz] = on(0.445, 1, 1, 0.3);
    for (const s of [-1, 1]) lace([[bx, by, bz, 1], [bx + s * W * 0.4, by + 0.25, bz + 0.5, 1], [bx + s * W * 0.62, by - 0.5, bz + 1.3, 1], [bx + s * W * 0.25, by - 0.1, bz + 0.7, 1], [bx, by, bz, 1]], 0.16);
  }
}
