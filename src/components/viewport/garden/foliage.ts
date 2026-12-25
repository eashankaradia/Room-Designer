"use client";

import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * Leafy shapes made of many small cards of leaves. Deterministic: the same
 * seed always grows the same plant, so nothing flickers when it is rebuilt.
 */

export interface Card {
  at: THREE.Vector3;
  /** Which way this bit of the plant faces, for the light. */
  out: THREE.Vector3;
  size: number;
  /** 0 = deep inside the plant (dark), 1 = outside. */
  light: number;
  color?: THREE.Color;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Cards as one geometry. `upright` cards stand on their base (grass, flowers); others lie every way, or nearly face outwards with a small `loose`. */
export function cardsGeometry(cards: Card[], color: string, seed: number, opts: { upright?: boolean; hueVary?: number; loose?: number } = {}): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const n = cards.length;
  const pos = new Float32Array(n * 12);
  const nor = new Float32Array(n * 12);
  const col = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const idx = new Uint32Array(n * 6);
  const base = new THREE.Color(color);
  const q = new THREE.Quaternion();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  cards.forEach((k, i) => {
    if (opts.upright) {
      const a = rand() * Math.PI * 2;
      x.set(Math.cos(a), 0, Math.sin(a));
      y.copy(UP);
    } else {
      // roughly facing outwards, tipped at random
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.copy(k.out).addScaledVector(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5), opts.loose ?? 1.5).normalize());
      const a = rand() * Math.PI * 2;
      x.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(q);
      y.set(-Math.sin(a), Math.cos(a), 0).applyQuaternion(q);
    }
    const s = k.size * (0.8 + rand() * 0.4);
    c.copy(k.color ?? base).offsetHSL((rand() - 0.5) * (opts.hueVary ?? 0.03), (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.05);
    const shade = 0.56 + 0.5 * k.light;
    const mirror = rand() < 0.5 ? 1 : 0;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([cx, cy], j) => {
      const o = i * 12 + j * 3;
      const up = opts.upright ? (cy + 1) * 0.5 : cy * 0.5;
      pos[o] = k.at.x + (x.x * cx * 0.5 + y.x * up) * s;
      pos[o + 1] = k.at.y + (x.y * cx * 0.5 + y.y * up) * s;
      pos[o + 2] = k.at.z + (x.z * cx * 0.5 + y.z * up) * s;
      nor[o] = k.out.x;
      nor[o + 1] = k.out.y;
      nor[o + 2] = k.out.z;
      const foot = opts.upright && cy < 0 ? 0.55 : 1;
      col[o] = c.r * shade * foot;
      col[o + 1] = c.g * shade * foot;
      col[o + 2] = c.b * shade * foot;
      uv[i * 8 + j * 2] = mirror ? (1 - cx) / 2 : (cx + 1) / 2;
      uv[i * 8 + j * 2 + 1] = (cy + 1) / 2;
    });
    const b = i * 4;
    idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** One long leaf along a curve, from its stalk to its tip. */
export interface Strip {
  path: THREE.Vector3[];
  width: number;
  /** How far the edges drop below the middle, as a share of the width. */
  fold?: number;
  light?: number;
  color?: THREE.Color;
}

/** Long leaves (palm fronds, ferns, grass, banana) as one geometry. Their picture runs from the stalk to the tip. */
export function stripsGeometry(strips: Strip[], color: string, seed: number, hueVary = 0.03): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const base = new THREE.Color(color);
  const c = new THREE.Color();
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (const s of strips) {
    const n = s.path.length - 1;
    const first = s.path[0];
    const last = s.path[n];
    c.copy(s.color ?? base).offsetHSL((rand() - 0.5) * hueVary, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.06);
    // the leaf lies flat across the way it grows out
    side.set(first.z - last.z, 0, last.x - first.x);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const start = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const p = s.path[i];
      const t = i / n;
      along.copy(s.path[Math.min(n, i + 1)]).sub(s.path[Math.max(0, i - 1)]).normalize();
      up.crossVectors(along, side).normalize();
      if (up.y < 0) up.negate();
      const shade = (0.6 + 0.45 * Math.min(1, t * 2)) * (s.light ?? 1);
      for (const e of [-1, 0, 1]) {
        const drop = e === 0 ? 0 : (s.fold ?? 0) * s.width;
        pos.push(p.x + (side.x * e * s.width) / 2 - up.x * drop, p.y - up.y * drop, p.z + (side.z * e * s.width) / 2 - up.z * drop);
        const N = up.clone().addScaledVector(side, e * (s.fold ?? 0)).addScaledVector(UP, 0.5).normalize();
        nor.push(N.x, N.y, N.z);
        col.push(c.r * shade, c.g * shade, c.b * shade);
        uv.push((e + 1) / 2, t);
      }
      if (i < n) for (const q of [0, 1]) {
        const a = start + i * 3 + q;
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface Blob {
  at: [number, number, number];
  r: [number, number, number];
}

/** Leaves over a set of rounded masses: a tree's crown, a bush. */
export function blobCards(blobs: Blob[], perBlob: number, size: number, seed: number): Card[] {
  const rand = mulberry32(seed);
  const out: Card[] = [];
  let y0 = Infinity;
  let y1 = -Infinity;
  const mid = new THREE.Vector3();
  for (const b of blobs) {
    y0 = Math.min(y0, b.at[1] - b.r[1]);
    y1 = Math.max(y1, b.at[1] + b.r[1]);
    mid.add(new THREE.Vector3(...b.at));
  }
  mid.multiplyScalar(1 / blobs.length);
  for (const b of blobs)
    for (let i = 0; i < perBlob; i++) {
      const d = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
      if (d.lengthSq() > 1 || d.lengthSq() < 0.01) {
        i--;
        continue;
      }
      d.normalize();
      const depth = 0.55 + 0.45 * Math.sqrt(rand());
      const at = new THREE.Vector3(b.at[0] + d.x * b.r[0] * depth, b.at[1] + d.y * b.r[1] * depth, b.at[2] + d.z * b.r[2] * depth);
      const whole = at.clone().sub(mid).normalize();
      const normal = d.multiplyScalar(0.55).addScaledVector(whole, 0.6).addScaledVector(UP, 0.18).normalize();
      const h = (at.y - y0) / Math.max(1, y1 - y0);
      out.push({ at, out: normal, size, light: (0.35 + 0.65 * ((depth - 0.55) / 0.45)) * (0.55 + 0.45 * h) });
    }
  return out;
}

/** Leaves over the faces of a clipped hedge, from x0 to x1. */
export function hedgeCards(x0: number, x1: number, h: number, z0: number, z1: number, size: number, seed: number): Card[] {
  const rand = mulberry32(seed);
  const out: Card[] = [];
  const L = x1 - x0;
  const D = z1 - z0;
  const step = size * 0.42;
  const face = (areaU: number, areaV: number, at: (u: number, v: number) => [THREE.Vector3, THREE.Vector3]) => {
    const n = Math.min(5200, Math.round((areaU * areaV) / (step * step)));
    for (let i = 0; i < n; i++) {
      const [p, o] = at(rand(), rand());
      const dip = rand() * size * 0.3;
      p.addScaledVector(o, -dip);
      const low = Math.min(1, p.y / (h * 0.55));
      out.push({ at: p, out: o.clone().addScaledVector(new THREE.Vector3(rand() - 0.5, rand() * 0.6 - 0.15, rand() - 0.5), 0.7).normalize(), size, light: (1 - dip / size) * (0.62 + 0.38 * low) });
    }
  };
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const r = size * 0.22;
  face(L, h, (u, v) => [new THREE.Vector3(x0 + u * L, v * (h - r), z1 - r), Z.clone()]);
  face(L, h, (u, v) => [new THREE.Vector3(x0 + u * L, v * (h - r), z0 + r), Z.clone().negate()]);
  face(L, D, (u, v) => [new THREE.Vector3(x0 + u * L, h - r, z0 + r + v * (D - 2 * r)), UP.clone()]);
  face(D, h, (u, v) => [new THREE.Vector3(x0 + r, v * (h - r), z0 + r + u * (D - 2 * r)), X.clone().negate()]);
  face(D, h, (u, v) => [new THREE.Vector3(x1 - r, v * (h - r), z0 + r + u * (D - 2 * r)), X.clone()]);
  return out;
}
