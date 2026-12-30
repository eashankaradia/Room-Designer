import * as THREE from "three";
import { cutShape } from "@/lib/geometry/areaShape";
import { edgeStrips, mitred } from "@/lib/geometry/edging";
import { pointInPolygon, type Pt } from "@/lib/geometry/shape";

/** 3D forms that run along the edge of a shape: border rows, sides, nosings and edging. cm, UVs in cm. */

/** A border row lying flat, its joints square to the edge. `holes` are left out of it. */
export function borderGeometry(r: { outer: Pt[]; inner: Pt[] }, holes: Pt[][] = []): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const s of edgeStrips(r)) {
    // a very sharp corner can leave a strip with no width
    for (const piece of cutShape(s.pts, holes)) {
      for (let i = 1; i < piece.length - 1; i++) {
        const [a, b, c] = [piece[0], piece[i], piece[i + 1]];
        const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
        for (const p of up ? [a, b, c] : [a, c, b]) {
          pos.push(p.x, 0, p.z);
          const [dx, dz] = [p.x - s.a.x, p.z - s.a.z];
          uv.push(s.at + dx * s.dir.x + dz * s.dir.z, -(-dx * s.dir.z + dz * s.dir.x));
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/**
 * A section carried round the edge of a shape: `profile` is [how far in, how
 * high], from the outside up and over. Rounded ones are shaded smoothly.
 * Parts inside `holes` are left out.
 */
export function sweep(pts: Pt[], profile: [number, number][], o: { smooth?: boolean; holes?: Pt[][] } = {}): THREE.BufferGeometry {
  const outer = mitred(pts, 0).outer;
  const rings = profile.map(([d]) => (d ? mitred(pts, d).inner : outer));
  const n = outer.length;
  const holes = o.holes ?? [];
  const segs = profile.slice(1).map(([d, y], j) => {
    const [d0, y0] = profile[j];
    const l = Math.hypot(d - d0, y - y0) || 1;
    return { out: (y - y0) / l, up: (d - d0) / l, l };
  });
  const vs = [0];
  segs.forEach((s) => vs.push(vs[vs.length - 1] + s.l));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    const [a, b] = [outer[i], outer[k]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const out = { x: (b.z - a.z) / len, z: -(b.x - a.x) / len };
    const steps = holes.length ? Math.max(1, Math.ceil(len / 10)) : 1;
    for (let s = 0; s < steps; s++) {
      const [t0, t1] = [s / steps, (s + 1) / steps];
      const mid = { x: a.x + (b.x - a.x) * (t0 + t1) * 0.5, z: a.z + (b.z - a.z) * (t0 + t1) * 0.5 };
      if (holes.some((h) => pointInPolygon(h, mid, 0))) continue;
      segs.forEach((seg, j) => {
        const p = (ring: number, t: number) => {
          const [q, r] = [rings[ring][i], rings[ring][k]];
          return [q.x + (r.x - q.x) * t, profile[ring][1], q.z + (r.z - q.z) * t];
        };
        const normal = (ring: number) => {
          const near = o.smooth ? segs[ring === j ? Math.max(0, j - 1) : Math.min(segs.length - 1, j + 1)] : seg;
          const v = new THREE.Vector3(out.x * (seg.out + near.out), seg.up + near.up, out.z * (seg.out + near.out)).normalize();
          return [v.x, v.y, v.z];
        };
        for (const [ring, t] of [[j, t0], [j + 1, t0], [j + 1, t1], [j, t0], [j + 1, t1], [j, t1]] as const) {
          pos.push(...p(ring, t));
          nor.push(...normal(ring));
          uv.push(at + len * t, vs[ring]);
        }
      });
    }
    at += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
