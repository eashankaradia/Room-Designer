"use client";

import * as React from "react";
import * as THREE from "three";
import type { LampShadeStyle } from "@/lib/types";
import { MetalHood } from "./lampParts";
import { Shape, joined, smooth, tube, turned, type P2, type P3 } from "./shaping";

/**
 * The lamp shades with a shape of their own (the drum, cone, globe and dome are
 * in lampParts). Each fills a box r round and h high from y0; its light comes
 * from inside, so its top is where the flex or stand reaches it.
 */
export type SpecialShade = Exclude<LampShadeStyle, "drum" | "cone" | "globe" | "dome" | "none">;

const TAU = Math.PI * 2;

/**
 * A skin over `f(t, a)`: t from its bottom (0) to its top (1), a round it. It
 * glows by height, as the turned shapes do (shadeGlowMap), and less where `dim`
 * is near 1: down in a fold, or along a wire.
 */
function skin(f: (t: number, a: number) => P3, nt: number, na: number, o: { flat?: boolean; dim?: (t: number, a: number) => number } = {}): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nt; j++)
    for (let i = 0; i <= na; i++) {
      // the seam ends exactly where it began
      pos.push(...f(j / nt, i === na ? 0 : (i / na) * TAU));
      uv.push(i / na, (j / nt) * (1 - (o.dim?.(j / nt, (i / na) * TAU) ?? 0)));
    }
  const row = na + 1;
  for (let j = 0; j < nt; j++)
    for (let i = 0; i < na; i++) {
      const a = j * row + i;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (o.flat) g = g.toNonIndexed();
  g.computeVertexNormals();
  if (!o.flat) {
    // no crease down the seam
    const n = g.attributes.normal;
    for (let j = 0; j <= nt; j++) {
      const [a, b] = [j * row, j * row + na];
      const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}

const round = (r: number, y: number, a: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r];

/** A radius at each height, read off a smooth outline of [radius, height] from bottom to top, each 0 to 1. */
function outline(pts: P2[]): (t: number) => number {
  const c = smooth(pts, 60);
  return (t) => {
    let i = 1;
    while (i < c.length - 1 && c[i][1] < t) i++;
    const [a, b] = [c[i - 1], c[i]];
    return a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, (t - a[1]) / (b[1] - a[1] || 1)));
  };
}

/** A strip of cane, wood or metal along `at`, `wide` across and `thick` through, its flat side facing out from the middle. */
function strip(at: (t: number) => P3, n: number, wide: number, thick: number): THREE.BufferGeometry {
  const v = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...at(i / n)));
  const pos: number[] = [];
  const uv: number[] = [];
  const corners = v.map((p, i) => {
    const along = v[Math.min(n, i + 1)].clone().sub(v[Math.max(0, i - 1)]).normalize();
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    const side = new THREE.Vector3().crossVectors(along, out).normalize().multiplyScalar(wide / 2);
    const face = new THREE.Vector3().crossVectors(side, along).normalize().multiplyScalar(thick / 2);
    return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, f]) => p.clone().addScaledVector(side, s).addScaledVector(face, f));
  });
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
    // the outside is only just lit by the bulb behind it
    for (let i = 0; i < 6; i++) uv.push(0, 0.95);
  };
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) quad(corners[i][k], corners[i][(k + 1) % 4], corners[i + 1][(k + 1) % 4], corners[i + 1][k]);
  quad(corners[0][3], corners[0][2], corners[0][1], corners[0][0]);
  quad(corners[n][0], corners[n][1], corners[n][2], corners[n][3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A ring lying flat, r round. */
const ring = (r: number, y: number, thick: number, seg = 48) => new THREE.TorusGeometry(r, thick, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0);

/** The ring round the holder and the three wires that carry a fabric or paper shade, its top `top` round at height y. */
function spider(top: number, y: number, drop: number): THREE.BufferGeometry[] {
  const inner = Math.min(2.1, top * 0.4);
  return [
    ring(inner, y - drop, 0.16, 24),
    ...[0, 1, 2].map((i) => {
      const a = 0.5 + (i * TAU) / 3;
      return tube([round(inner, y - drop, a), round(top * 0.75, y - drop, a), round(top - 0.4, y - 0.4, a)], 0.13, { seg: 6, n: 8 });
    }),
  ];
}

/** The metal cap that closes a glass shade, or one of slats or leaves, round the flex. */
const cap = (r: number, y: number, h = 2.2) => turned([[r * 0.98, y - h * 0.5], [r, y - h * 0.5], [r, y - h * 0.5], [r, y - h * 0.1], [r * 0.9, y + h * 0.05], [r * 0.4, y + h * 0.2], [r * 0.3, y + h * 0.45], [0, y + h * 0.45]], 32);

const BELL = outline([[1, 0], [0.8, 0.16], [0.64, 0.42], [0.54, 0.72], [0.5, 1]]);
const TULIP = outline([[1, 0], [0.8, 0.1], [0.74, 0.28], [0.82, 0.52], [0.72, 0.78], [0.42, 0.94], [0.24, 1]]);
const RIBBED = outline([[1, 0], [0.98, 0.3], [0.9, 0.62], [0.66, 0.86], [0.26, 1]]);
const CLOCHE = outline([[1, 0], [0.92, 0.08], [0.88, 0.3], [0.85, 0.6], [0.66, 0.86], [0.24, 1]]);
const BASKET = outline([[0.86, 0], [0.98, 0.18], [1, 0.38], [0.86, 0.68], [0.55, 0.9], [0.2, 1]]);
const ONION = outline([[0.5, 0], [0.86, 0.18], [1, 0.42], [0.84, 0.72], [0.46, 0.92], [0.16, 1]]);
const CAGE = outline([[0.62, 0], [0.94, 0.2], [1, 0.42], [0.8, 0.72], [0.4, 0.93], [0.2, 1]]);

interface Parts {
  /** What glows with the bulb. */
  lit?: THREE.BufferGeometry[];
  /** Metal, lit only by what falls on it. */
  solid?: THREE.BufferGeometry[];
  metal?: THREE.BufferGeometry[];
}

/** Drawn from y = 0 up to h. */
function build(style: Exclude<SpecialShade, "metalDome">, r: number, h: number): Parts {
  const at = (f: (t: number) => number) => (t: number, a: number) => round(f(t) * r, t * h, a);
  const hem = Math.min(0.32, h * 0.02);
  const drop = Math.min(3, h * 0.15);
  switch (style) {
    case "coolie": {
      const top = r * 0.24;
      return { lit: [skin((t, a) => round(r - hem + (top - r + hem) * t, t * h, a), 8, 64), ring(r - hem, hem, hem, 64), ring(top, h - hem, hem)], metal: spider(top, h, drop) };
    }
    case "pleated": {
      const n = Math.max(24, Math.min(72, Math.round((TAU * r) / 1.7)));
      const top = r * 0.64;
      const deep = Math.min(0.55, r * 0.035);
      const cone = (t: number) => r - deep + (top - r) * t;
      const band = Math.min(1, h * 0.05);
      const fold = (t: number, a: number) => {
        // knife pleats: a long slope, then a sharp step back
        const u = ((a / TAU) * n) % 1;
        return round(cone(t) + deep * (u < 0.75 ? u / 0.75 : (1 - u) / 0.25) * 2 - deep, t * h, a);
      };
      const bind = (y: number, t: number) => turned([[cone(t) + deep, y], [cone(t) + deep + 0.18, y], [cone(t) + deep + 0.18, y + band], [cone(t) + deep, y + band]], 64);
      return { lit: [skin(fold, 6, n * 4, { flat: true, dim: (_, a) => (((a / TAU) * n) % 1 < 0.2 ? 0.75 : 0) }), bind(0, 0), bind(h - band, 1)], metal: spider(top, h, drop) };
    }
    case "bell": {
      const panels = 8;
      // cloth pulled tight between eight wires
      const f = (t: number, a: number) => {
        const u = Math.abs((((a / TAU) * panels) % 1) - 0.5) * 2;
        return round(BELL(t) * r * (0.955 + 0.045 * u * u), t * h, a);
      };
      const seams = Array.from({ length: panels }, (_, i) => tube(Array.from({ length: 9 }, (_, j): P3 => round(BELL(j / 8) * r, (j / 8) * h, (i * TAU) / panels)), 0.16, { seg: 5, n: 16 }));
      const edge = (t: number, y: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => new THREE.Vector3(...f(t, (i / 48) * TAU)).setY(y)), true), 96, 0.32, 6, true);
      return { lit: [skin(f, 18, 96), ...seams, edge(0, 0.3), edge(1, h - 0.3)], metal: spider(r * 0.5, h, drop) };
    }
    case "scalloped": {
      const n = Math.max(8, Math.round((TAU * r) / 9));
      const top = r * 0.72;
      const dip = Math.min(3.6, h * 0.16);
      // the bottom edge hangs in half circles
      const low = (a: number) => dip * (1 - Math.sqrt(Math.max(0, 1 - (2 * (((a / TAU) * n) % 1) - 1) ** 2)));
      const f = (t: number, a: number) => {
        const y = low(a) + (h - low(a)) * t;
        return round(r - 0.3 + (top - r + 0.3) * (y / h), y, a);
      };
      const piping = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: n * 10 }, (_, i) => new THREE.Vector3(...f(0, (i / (n * 10)) * TAU))), true), n * 14, 0.28, 5, true);
      return { lit: [skin(f, 8, n * 12), piping, ring(top, h - 0.3, 0.3)], metal: spider(top, h, drop) };
    }
    case "square": {
      // a rounded square, tapering a little
      const f = (t: number, a: number): P3 => {
        const p = 9;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const k = (r * (1 - 0.24 * t)) / (Math.abs(c) ** p + Math.abs(s) ** p) ** (1 / p);
        return [c * k, t * h, s * k];
      };
      const edge = (t: number, y: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(...f(t, (i / 96) * TAU)).setY(y)), true), 128, 0.28, 5, true);
      return { lit: [skin(f, 6, 128), edge(0, 0.28), edge(1, h - 0.28)], metal: spider(r * 0.76, h, drop) };
    }
    case "tiered": {
      const tier = (r0: number, y0: number, y1: number) => [skin((t, a) => round(r0 * (1 - 0.05 * t), y0 + (y1 - y0) * t, a), 4, 64), ring(r0, y0 + 0.25, 0.28, 64), ring(r0 * 0.95, y1 - 0.25, 0.28, 64)];
      const top = r * 0.68;
      // the ring that holds the lower tier to the upper one
      const link = [0, 1, 2, 3].map((i) => tube([round(top * 0.96, h * 0.56, (i * TAU) / 4), round(r * 0.91, h * 0.5, (i * TAU) / 4)], 0.14, { seg: 5 }));
      return { lit: [...tier(r - 0.3, 0, h * 0.52), ...tier(top, h * 0.46, h)], metal: [...spider(top * 0.95, h, drop), ...link] };
    }
    case "fringed": {
      const long = Math.min(9, h * 0.32);
      const top = r * 0.6;
      const cloth = (t: number) => r - 0.5 + (top - r + 0.5) * t ** 0.85;
      const n = Math.min(190, Math.round((TAU * r) / 0.75));
      const strands = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU;
        const sway = Math.sin(i * 7.1) * 0.012;
        const end = long * (0.02 + 0.05 * (0.5 + 0.5 * Math.sin(i * 12.9)));
        return strip((t) => round(r - 0.45 + 0.15 * Math.sin(i * 3.7) * t, long + 0.3 - (long + 0.3 - end) * t, a + sway * t), 2, 0.4, 0.22);
      });
      const braid = turned([[r - 0.5, long], [r - 0.1, long], [r - 0.05, long + 0.6], [r - 0.15, long + 1.2], [r - 0.6, long + 1.3]], 64);
      return { lit: [skin((t, a) => round(cloth(t), long + (h - long) * t, a), 10, 64), braid, ring(top, h - 0.3, 0.32), ...strands], metal: spider(top, h, drop) };
    }
    case "paper": {
      const n = Math.max(9, Math.min(26, Math.round(h / 2)));
      // paper sinks in a little between the hoops, and is open top and bottom
      const f = (t: number) => {
        const lat = -1.27 + 2.54 * t;
        return Math.cos(lat) * (1 - 0.014 * Math.abs(Math.sin(n * Math.PI * t)));
      };
      const y = (t: number) => h / 2 + (Math.sin(-1.27 + 2.54 * t) / Math.sin(1.27)) * (h / 2 - 0.2);
      const hoops = [0, 1].map((t) => ring(f(t) * r, y(t), 0.14));
      return { lit: [skin((t, a) => round(f(t) * r, y(t), a), n * 4, 56, { dim: (t) => (Math.abs(Math.sin(n * Math.PI * t)) < 0.2 ? 0.7 : 0) }), ...hoops], metal: spider(f(1) * r, h - 0.2, 1.4) };
    }
    case "origami": {
      const [nt, na] = [6, 12];
      const curve = outline([[0.62, 0], [0.92, 0.2], [1, 0.45], [0.84, 0.75], [0.36, 1]]);
      // folded into diamonds: every other row turned by half a fold, its hollows between the ridges
      const node = (j: number, i: number) => round(curve(j / nt) * r * (j % 2 ? 1 : 0.85), (j / nt) * h, ((i + (j % 2) / 2) / na) * TAU);
      const pos: number[] = [];
      const uv: number[] = [];
      const tri = (...v: Array<[number, number]>) => v.forEach(([j, i]) => (pos.push(...node(j, i)), uv.push(i / na, (j / nt) * (j % 2 ? 1 : 0.55))));
      for (let j = 0; j < nt; j++)
        for (let i = 0; i < na; i++) {
          if (j % 2) tri([j, i], [j + 1, i + 1], [j, i + 1], [j, i], [j + 1, i], [j + 1, i + 1]);
          else tri([j, i], [j + 1, i], [j, i + 1], [j, i + 1], [j + 1, i], [j + 1, i + 1]);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return { lit: [g], metal: spider(curve(1) * r * 0.85, h, Math.min(2, drop)) };
    }
    case "rattan": {
      const n = Math.max(14, Math.min(22, Math.round(r * 0.9)));
      // canes crossing both ways, each going over one and under the next
      const canes = [1, -1].flatMap((way) =>
        Array.from({ length: n }, (_, i) =>
          strip((t) => {
            const turn = 0.32 * t;
            const over = way * Math.cos(TAU * n * turn) * 0.22;
            return round(BASKET(t) * r - 0.5 + over, t * (h - 0.4) + 0.2, (i / n + way * turn) * TAU);
          }, 26, Math.min(1, r * 0.05), 0.22),
        ),
      );
      return { lit: [...canes, ring(BASKET(0) * r - 0.4, 0.45, 0.45), ring(BASKET(0.5) * r - 0.45, h * 0.5, 0.36), ring(BASKET(1) * r, h - 0.4, 0.4, 32)], metal: [cap(BASKET(1) * r * 0.95, h - 0.3, 1.6)] };
    }
    case "slatted": {
      const n = Math.max(16, Math.min(34, Math.round((TAU * r) / 5)));
      const slats = Array.from({ length: n }, (_, i) => strip((t) => round(ONION(t) * r - 0.2, t * (h - 0.6), (i / n) * TAU), 18, Math.min(1.9, r * 0.09), 0.3));
      const hoop = (t: number) => turned([[ONION(t) * r - 0.9, t * h - 0.6], [ONION(t) * r - 0.4, t * h - 0.6], [ONION(t) * r - 0.4, t * h + 0.6], [ONION(t) * r - 0.9, t * h + 0.6], [ONION(t) * r - 0.9, t * h - 0.6]], 56);
      return { lit: [...slats, hoop(0.04), hoop(0.42)], metal: [cap(Math.max(1.8, ONION(1) * r * 1.15), h - 0.2, 2.4)] };
    }
    case "petals": {
      const rows = 6;
      const n = 11;
      const leaves = Array.from({ length: rows }, (_, j) =>
        Array.from({ length: n }, (_, i) => {
          const a = ((i + (j % 2) / 2) / n) * TAU;
          const u = j / (rows - 1);
          // from the inner hoop each leaf falls outwards and down, over the row below it
          const inner = r * (0.2 + 0.42 * Math.sin((1 - u) * Math.PI * 0.62 + 0.35));
          const top = h * (0.34 + 0.62 * u);
          const out = r * (0.62 + 0.38 * Math.sin((1 - u) * Math.PI * 0.8 + 0.42));
          const low = top - h * (0.34 - 0.06 * u);
          const wide = ((TAU * out) / n) * 0.52;
          const pos: number[] = [];
          const uv: number[] = [];
          const idx: number[] = [];
          const [p, q] = [6, 4];
          for (let s = 0; s <= p; s++)
            for (let k = 0; k <= q; k++) {
              const t = s / p;
              const side = (k / q) * 2 - 1;
              // widest a little past the middle, with a blunt point
              const half = wide * (0.45 + 0.55 * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5)) * Math.sqrt(Math.max(0.03, 1 - Math.max(0, (t - 0.62) / 0.38) ** 2));
              const rad = inner + (out - inner) * Math.sin(t * Math.PI * 0.5) - 0.045 * r * side * side;
              const y = top + (low - top) * t ** 1.5;
              const v = new THREE.Vector3(rad, y, side * half).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
              pos.push(v.x, Math.max(0, v.y), v.z);
              uv.push(k / q, t);
              if (s < p && k < q) {
                const o = s * (q + 1) + k;
                idx.push(o, o + 1, o + q + 1, o + 1, o + q + 2, o + q + 1);
              }
            }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx);
          g.computeVertexNormals();
          return g;
        }),
      ).flat();
      return { lit: leaves, metal: [cap(r * 0.3, h - 0.8, 2)] };
    }
    case "cage": {
      const wires = Array.from({ length: 10 }, (_, i) => tube(Array.from({ length: 13 }, (_, j): P3 => round(CAGE(j / 12) * r - 0.2, (j / 12) * (h - 1) + 0.2, (i * TAU) / 10)), 0.17, { seg: 6, n: 24 }));
      return { solid: [...wires, ...[0, 0.42, 0.72].map((t) => ring(CAGE(t) * r - 0.2, t * (h - 1) + 0.2, 0.2))], metal: [cap(Math.max(2, CAGE(1) * r * 1.1), h - 0.6, 2.4)] };
    }
    case "ribbed": {
      const n = Math.max(18, Math.min(44, Math.round((TAU * r) / 2.2)));
      const f = (t: number, a: number) => round(RIBBED(t) * r - 0.8 * Math.min(1, r / 12) * (1 - Math.abs(Math.cos((a * n) / 2))), t * h, a);
      return { lit: [skin(f, 22, n * 6, { dim: (_, a) => 0.9 * (1 - Math.abs(Math.cos((a * n) / 2))) ** 2 }), ring(r - 0.2, 0.2, 0.2, 64)], metal: [cap(RIBBED(1) * r * 1.12, h + 0.5, 1.6)] };
    }
    case "tulip": {
      // six petals, frilled where it opens
      const f = (t: number, a: number) => round(TULIP(t) * r * (1 - (0.05 + 0.05 * (1 - t) ** 3) * (0.5 - 0.5 * Math.cos(a * 6)) * Math.min(1, (1 - t) * 4)), t * h + (1 - t) ** 4 * h * 0.07 * (0.5 - 0.5 * Math.cos(a * 6)), a);
      return { lit: [skin(f, 26, 96)], metal: [cap(TULIP(1) * r * 1.12, h + 0.5, 1.6)] };
    }
    case "glassBell":
      return { lit: [skin(at(CLOCHE), 28, 64), ring(r - 0.25, 0.25, 0.25, 64)], metal: [cap(CLOCHE(1) * r * 1.1, h + 0.5, 1.6)] };
  }
}

/** `lit` glows with the bulb; `solid` is what metal is drawn in. */
export function SpecialLampShade({ style, r, h, y0, lit, solid, metal }: { style: SpecialShade; r: number; h: number; y0: number; lit: THREE.Material; solid: THREE.Material; metal: THREE.Material }) {
  const id = `${style}${r},${h}`;
  const parts = React.useMemo(() => {
    if (style === "metalDome") return null;
    const { lit, solid, metal } = build(style, r, h);
    return { lit: lit && joined(lit), solid: solid && joined(solid), metal: metal && joined(metal) };
  }, [style, r, h]);
  if (!parts)
    return (
      <group position={[0, y0, 0]}>
        <MetalHood r={r} h={h} dome m={solid} inside={lit} />
      </group>
    );
  // Shape owns what it is given, and throws it away when it changes
  return (
    <group position={[0, y0, 0]}>
      {parts.lit && <Shape id={`lit${id}`} make={() => parts.lit!} m={lit} shadow={false} />}
      {parts.solid && <Shape id={`solid${id}`} make={() => parts.solid!} m={solid} shadow={false} />}
      {parts.metal && <Shape id={`metal${id}`} make={() => parts.metal!} m={metal} shadow={false} />}
    </group>
  );
}

/** The most points any of them is drawn with, for the test that keeps lamps light. */
export const shadePoints = (style: Exclude<SpecialShade, "metalDome">, r: number, h: number) => Object.values(build(style, r, h)).flat().reduce((n, g: THREE.BufferGeometry) => n + (g.index?.count ?? g.attributes.position.count), 0);
