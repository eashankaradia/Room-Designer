"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * Stuffed things: seat and back cushions, scatter cushions, pillows, mattresses
 * and duvets. Fuller in the middle than at the edges, with a sewn seam, and never
 * outside the box they are given, so a piece keeps its exact size.
 */
export type CushionKind =
  /** Panels sewn round an edge strip, with piping along both seams: sofa cushions, mattresses. */
  | "boxed"
  /** Two panels sewn to each other, thin at the edges with pointed corners: scatter cushions, pillows. */
  | "knife"
  /** Soft and loose: a duvet or a throw. */
  | "loose";

export interface CushionShape {
  w: number;
  h: number;
  d: number;
  kind: CushionKind;
  /** How much thinner it is at the seam than in the middle, 0 to 1. */
  crown?: number;
  piping?: boolean;
  seed?: number;
}

/** How far the sides of a two-panel cushion are pulled in between its corners. */
const DRAWN_IN = 0.055;

const cache = new Map<string, THREE.BufferGeometry>();

/** Gentle unevenness, the same every time for the same seed. */
function dents(seed: number) {
  const r = mulberry32(seed * 7919 + 11);
  const waves = Array.from({ length: 7 }, (_, i) => {
    const a = r() * Math.PI * 2;
    const k = (0.05 + 0.035 * i) * (0.8 + r() * 0.5);
    return { x: Math.cos(a) * k, y: Math.sin(a) * k, p: r() * Math.PI * 2, s: 1 / (1 + i * 0.55) };
  });
  return (x: number, y: number) => waves.reduce((sum, w) => sum + Math.sin(x * w.x + y * w.y + w.p) * w.s, 0) / 3;
}

/** The cushion's shape in cm, centred, with its two big faces across its thinnest side. */
export function cushionGeometry({ w, h, d, kind, crown, piping, seed = 1 }: CushionShape): THREE.BufferGeometry {
  const key = [w, h, d].map((v) => v.toFixed(1)).join("x") + kind + (crown ?? "") + (piping ?? "") + seed;
  const hit = cache.get(key);
  if (hit) return hit;
  // u and v run over the big faces, t through the cushion
  const size = [w, h, d];
  const t = h <= w && h <= d ? 1 : d <= w ? 2 : 0;
  const [u, v] = [0, 1, 2].filter((i) => i !== t);
  const [U, V, T] = [size[u] / 2, size[v] / 2, size[t] / 2];
  const seg = (len: number) => Math.max(6, Math.min(kind === "knife" ? 32 : 26, Math.round(len / (kind === "knife" ? 1.5 : 3.2))));
  const segs = [seg(w), seg(h), seg(d)];
  segs[t] = kind === "knife" ? 2 : Math.max(5, Math.min(8, Math.round(size[t] / 2)));
  const box = new THREE.BoxGeometry(w, h, d, segs[0], segs[1], segs[2]);
  box.deleteAttribute("uv");
  box.deleteAttribute("normal");
  const g = mergeVertices(box, 1e-3);
  box.dispose();
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const dent = dents(seed);
  const full = crown ?? (kind === "knife" ? 1 : kind === "loose" ? 0.35 : 0.3);
  const soft = Math.min(kind === "knife" ? 1.2 : 2.6, T * 0.6, U * 0.4, V * 0.4);
  const uneven = kind === "loose" ? 0.9 : kind === "knife" ? 0.45 : 0.28;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    let a = p.getComponent(u) / U;
    let b = p.getComponent(v) / V;
    const c = p.getComponent(t) / T;
    if (kind === "knife") {
      // fine at the seam and filling out all the way to the middle: any quicker and it reads as a box;
      // sides drawn in between the corners by the stuffing
      const fill = Math.pow(Math.max(0, 1 - a * a), 0.88) * Math.pow(Math.max(0, 1 - b * b), 0.88);
      // creases running in from the corners, where the cloth is pulled
      const pull = (Math.abs(a * b) ** 1.5) * Math.sin((Math.abs(a) - Math.abs(b)) * 17 + a * 2 + b) * Math.min(1, fill * 9) * 0.05;
      const a0 = a;
      a *= 1 - DRAWN_IN * (1 - b * b);
      b *= 1 - DRAWN_IN * (1 - a0 * a0);
      const thick = 0.45 / T + (1 - 0.45 / T) * fill;
      const wave = (dent(a * U, b * V) * uneven * fill) / T;
      p.setComponent(u, a * U);
      p.setComponent(v, b * V);
      p.setComponent(t, THREE.MathUtils.clamp(c * thick * 0.94 + wave * 0.06 * T + c * (wave * 0.4 + pull), -1, 1) * T);
    } else {
      // rounded edges first, then the fullness of the faces
      const inner = [U - soft, V - soft, T - soft];
      const q = [a * U, b * V, c * T];
      const core = q.map((x, k) => THREE.MathUtils.clamp(x, -inner[k], inner[k]));
      const out = q.map((x, k) => x - core[k]);
      const len = Math.hypot(out[0], out[1], out[2]) || 1;
      const reach = Math.max(Math.abs(out[0]), Math.abs(out[1]), Math.abs(out[2]));
      const r = core.map((x, k) => x + (out[k] / len) * Math.min(soft, reach));
      const A = r[0] / U, B = r[1] / V;
      const rise = (1 - Math.pow(Math.abs(A), 2.4)) * (1 - Math.pow(Math.abs(B), 2.4));
      const dip = dent(r[0], r[1]) * uneven * (0.35 + 0.65 * rise);
      const thick = 1 - full * (1 - Math.max(0, rise)) - uneven / T;
      // the edge strip bellies out a little between its two seams
      const belly = 1 - 0.012 * Math.min(1, (r[2] / T) ** 2) - (uneven * 0.3 * (1 + dent(r[2] + r[1], r[0]))) / Math.max(U, V);
      p.setComponent(u, r[0] * belly);
      p.setComponent(v, r[1] * belly);
      p.setComponent(t, THREE.MathUtils.clamp(r[2] * thick + dip * Math.abs(r[2] / T), -T, T));
    }
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  const parts: THREE.BufferGeometry[] = [g];
  if (piping ?? kind === "boxed") {
    const edgeT = T * (1 - full) - uneven * 0.5;
    const inset = soft * 0.3 + 0.1;
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      const cu = U * 0.988 - inset, cv = V * 0.988 - inset, r = Math.min(2.6, cu * 0.3, cv * 0.3);
      for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const)
        for (let k = 0; k <= 4; k++) {
          const an = ((from + k / 4) * Math.PI) / 2;
          const q = new THREE.Vector3();
          q.setComponent(u, sx * (cu - r) + Math.cos(an) * r);
          q.setComponent(v, sy * (cv - r) + Math.sin(an) * r);
          const wob = dent(q.getComponent(u), q.getComponent(v)) * uneven * 0.35;
          q.setComponent(t, side * (edgeT - inset * 0.35) + wob);
          pts.push(q);
        }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "centripetal"), 72, 0.34, 6, true);
      tube.deleteAttribute("uv");
      parts.push(tube);
    }
  }
  const out = parts.length > 1 ? mergeGeometries(parts)! : g;
  // a product photo laid on it lies flat over the big faces
  const at = out.getAttribute("position");
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    uv[i * 2] = p.getComponent(u) / (2 * U) + 0.5;
    uv[i * 2 + 1] = p.getComponent(v) / (2 * V) + 0.5;
  }
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (cache.size > 160) cache.clear();
  cache.set(key, out);
  return out;
}

/** A cushion by its extents, like the plain boxes the rest of a piece is made of. */
export function Stuffed({ x0, x1, y0, y1, z0, z1, m, kind = "boxed", crown, piping, seed }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; kind?: CushionKind; crown?: number; piping?: boolean; seed?: number }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  const fits = w > 4 && h > 1 && d > 1;
  const geometry = React.useMemo(() => (fits ? cushionGeometry({ w, h, d, kind, crown, piping, seed }) : null), [fits, w, h, d, kind, crown, piping, seed]);
  if (!geometry) return null;
  // shared between every cushion of this shape, so it isn't thrown away with one of them
  return <mesh geometry={geometry} position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]} material={m} dispose={null} castShadow receiveShadow />;
}

/** Cord sewn round the edge of an upright scatter cushion (kind "knife"), standing on y = 0. */
export function EdgePiping({ w, h, m }: { w: number; h: number; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const pts = corners.flatMap(([a, b], i) => {
      const [c, d] = corners[(i + 1) % 4];
      return Array.from({ length: 8 }, (_, k) => {
        const f = 0.04 + (k / 8) * 0.96;
        const x = a + (c - a) * f, y = b + (d - b) * f;
        // the sides are drawn in as the cushion's are
        return new THREE.Vector3((x * (1 - DRAWN_IN * (1 - y * y)) * w) / 2, (y * (1 - DRAWN_IN * (1 - x * x)) * h) / 2 + h / 2, 0);
      });
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "centripetal"), 96, 0.45, 6, true);
  }, [w, h]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}
