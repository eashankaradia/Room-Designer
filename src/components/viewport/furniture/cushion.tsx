"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";
import { creases, smooth } from "./bedding/cloth";

/**
 * Stuffed things with panels sewn round an edge strip, piped along both seams:
 * seat and back cushions, and mattresses. Fuller in the middle than at the edges, with a sewn seam, and never
 * outside the box they are given, so a piece keeps its exact size.
 */
export interface CushionShape {
  w: number;
  h: number;
  d: number;
  /** How much thinner it is at the seam than in the middle, 0 to 1. */
  crown?: number;
  /** Creases in its cover from being sat on: 0 for none. */
  crease?: number;
  seed?: number;
  /** Only its cover, or only the cord along its seams, for a cord in another colour. */
  only?: "cover" | "cord";
}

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
export function cushionGeometry({ w, h, d, crown = 0.3, crease = 0, seed = 1, only }: CushionShape): THREE.BufferGeometry {
  const key = [w, h, d].map((v) => v.toFixed(1)).join("x") + [crown, crease, seed, only].join("|");
  const hit = cache.get(key);
  if (hit) return hit;
  // u and v run over the big faces, t through the cushion
  const size = [w, h, d];
  const t = h <= w && h <= d ? 1 : d <= w ? 2 : 0;
  const [u, v] = [0, 1, 2].filter((i) => i !== t);
  const [U, V, T] = [size[u] / 2, size[v] / 2, size[t] / 2];
  const seg = (len: number) => Math.max(6, Math.min(crease ? 38 : 26, Math.round(len / (crease ? 2.1 : 3.2))));
  const segs = [seg(w), seg(h), seg(d)];
  segs[t] = Math.max(5, Math.min(8, Math.round(size[t] / 2)));
  const box = new THREE.BoxGeometry(w, h, d, segs[0], segs[1], segs[2]);
  box.deleteAttribute("uv");
  box.deleteAttribute("normal");
  const g = mergeVertices(box, 1e-3);
  box.dispose();
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const dent = dents(seed);
  const folds = creases(seed + 700);
  const soft = Math.min(crease ? 3.4 : 2.6, T * 0.6, U * 0.4, V * 0.4);
  const uneven = 0.28 + 0.3 * crease;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const a = p.getComponent(u) / U;
    const b = p.getComponent(v) / V;
    const c = p.getComponent(t) / T;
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
      // creases, most of all where the cover is pulled towards its corners
      const pulled = crease ? crease * 0.42 * (folds(r[0] * 1.5 + 60 * Math.sign(r[2]), r[1] * 1.5) - 0.3) * (0.35 + 0.65 * Math.abs(A * B)) * smooth(0, 0.3, rise) : 0;
      const dip = dent(r[0], r[1]) * uneven * (0.35 + 0.65 * rise) + pulled;
      const thick = 1 - crown * (1 - Math.max(0, rise)) - uneven / T;
      // the edge strip bellies out a little between its two seams
      const belly = 1 - 0.012 * Math.min(1, (r[2] / T) ** 2) - (uneven * 0.3 * (1 + dent(r[2] + r[1], r[0]))) / Math.max(U, V);
      p.setComponent(u, r[0] * belly);
      p.setComponent(v, r[1] * belly);
      p.setComponent(t, THREE.MathUtils.clamp(r[2] * thick + dip * Math.abs(r[2] / T), -T, T));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  const parts: THREE.BufferGeometry[] = only === "cord" ? [] : [g];
  if (only !== "cover") {
    const edgeT = T * (1 - crown) - uneven * 0.5;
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
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "centripetal"), 90, only ? 0.55 : crease ? 0.42 : 0.34, 6, true);
      tube.deleteAttribute("uv");
      parts.push(tube);
    }
  }
  const out = mergeGeometries(parts)!;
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
export function Stuffed({ x0, x1, y0, y1, z0, z1, m, crown, crease, seed, cord }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; crown?: number; crease?: number; seed?: number; cord?: THREE.Material }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  const fits = w > 4 && h > 1 && d > 1;
  const piped = !!cord;
  const [geometry, seam] = React.useMemo(() => {
    if (!fits) return [null, null];
    const shape = { w, h, d, crown, crease, seed };
    return piped ? [cushionGeometry({ ...shape, only: "cover" }), cushionGeometry({ ...shape, only: "cord" })] : [cushionGeometry(shape), null];
  }, [fits, w, h, d, crown, crease, seed, piped]);
  if (!geometry) return null;
  // shared between every cushion of this shape, so it isn't thrown away with one of them
  return (
    <group position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]}>
      <mesh geometry={geometry} material={m} dispose={null} castShadow receiveShadow />
      {seam && <mesh geometry={seam} material={cord} dispose={null} receiveShadow />}
    </group>
  );
}
