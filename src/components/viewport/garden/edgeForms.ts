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
 * Parts inside `holes` are left out. A height can also be worked out from the
 * place it is at, for sides that follow a slope: the picture on them then stays level.
 */
export function sweep(pts: Pt[], profile: [number, number | ((q: Pt) => number)][], o: { smooth?: boolean; holes?: Pt[][] } = {}): THREE.BufferGeometry {
  const outer = mitred(pts, 0).outer;
  const uneven = profile.some(([, y]) => typeof y === "function");
  if (uneven) return unevenSweep(outer, profile, o.holes ?? []);
  return evenSweep(outer, profile as [number, number][], pts, o);
}

/** How finely ground that isn't straight is drawn (cm). */
export const FINE_CM = 20;

function unevenSweep(outer: Pt[], profile: [number, number | ((q: Pt) => number)][], holes: Pt[][]): THREE.BufferGeometry {
  const rings = profile.map(([d]) => (d ? mitred(outer, d).inner : outer));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let along = 0;
  outer.forEach((a, i) => {
    const k = (i + 1) % outer.length;
    const b = outer[k];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const out = { x: (b.z - a.z) / len, z: -(b.x - a.x) / len };
    const steps = Math.max(1, Math.ceil(len / (holes.length ? 10 : FINE_CM)));
    const at = (ring: number, t: number) => {
      const [q, r] = [rings[ring][i], rings[ring][k]];
      const x = q.x + (r.x - q.x) * t;
      const z = q.z + (r.z - q.z) * t;
      const y = profile[ring][1];
      return [x, typeof y === "function" ? y({ x, z }) : y, z];
    };
    for (let s = 0; s < steps; s++) {
      const [t0, t1] = [s / steps, (s + 1) / steps];
      const mid = { x: a.x + (b.x - a.x) * (t0 + t1) * 0.5, z: a.z + (b.z - a.z) * (t0 + t1) * 0.5 };
      if (holes.some((h) => pointInPolygon(h, mid, 0))) continue;
      for (let j = 0; j < profile.length - 1; j++) {
        const [p00, p10, p11, p01] = [at(j, t0), at(j + 1, t0), at(j + 1, t1), at(j, t1)];
        const inBy = profile[j + 1][0] - profile[j][0];
        const upBy = (p10[1] + p11[1] - p00[1] - p01[1]) / 2;
        const l = Math.hypot(inBy, upBy);
        if (l < 0.02) continue;
        const n = [out.x * (upBy / l), inBy / l, out.z * (upBy / l)];
        // courses of brick lie level however the top runs
        const v = (p: number[], ring: number) => (Math.abs(upBy) > Math.abs(inBy) ? p[1] : profile[ring][0]);
        for (const [p, ring, t] of [[p00, j, t0], [p10, j + 1, t0], [p11, j + 1, t1], [p00, j, t0], [p11, j + 1, t1], [p01, j, t1]] as const) {
          pos.push(...p);
          nor.push(...n);
          uv.push(along + len * t, v(p, ring));
        }
      }
    }
    along += len;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * A flat shape laid over ground that isn't: cut fine enough to follow it, with
 * no gaps between the pieces, and lit by the way the ground faces.
 */
export function drape(flat: THREE.BufferGeometry, height: (q: Pt) => number, straight: boolean): THREE.BufferGeometry {
  const g = flat.index ? flat.toNonIndexed() : flat;
  const p = g.attributes.position;
  const u = g.attributes.uv;
  type V = { x: number; z: number; u: number; v: number };
  let tris: [V, V, V][] = [];
  for (let i = 0; i < p.count; i += 3) tris.push([0, 1, 2].map((k) => ({ x: p.getX(i + k), z: p.getZ(i + k), u: u.getX(i + k), v: u.getY(i + k) })) as [V, V, V]);
  if (!straight) {
    const area = tris.reduce((n, [a, b, c]) => n + Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2, 0);
    const most = Math.max(FINE_CM, Math.sqrt(area / 4000));
    const long = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z) > most;
    const half = (a: V, b: V): V => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 });
    // a side is halved or not whichever triangle asks, so neighbours always meet
    for (let go = true, n = 0; go && n < 9; n++) {
      go = false;
      tris = tris.flatMap(([a, b, c]): [V, V, V][] => {
        const [ab, bc, ca] = [long(a, b), long(b, c), long(c, a)];
        if (!ab && !bc && !ca) return [[a, b, c]];
        go = true;
        const [x, y, z] = [half(a, b), half(b, c), half(c, a)];
        if (ab && bc && ca) return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]];
        if (ab && bc) return [[x, b, y], [a, x, y], [a, y, c]];
        if (bc && ca) return [[y, c, z], [b, y, z], [b, z, a]];
        if (ca && ab) return [[z, a, x], [c, z, x], [c, x, b]];
        if (ab) return [[a, x, c], [x, b, c]];
        if (bc) return [[b, y, a], [y, c, a]];
        return [[c, z, b], [z, a, b]];
      });
    }
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (const t of tris)
    for (const q of t) {
      pos.push(q.x, height(q), q.z);
      uv.push(q.u, q.v);
      const e = 2;
      const [dx, dz] = [(height({ x: q.x + e, z: q.z }) - height({ x: q.x - e, z: q.z })) / (2 * e), (height({ x: q.x, z: q.z + e }) - height({ x: q.x, z: q.z - e })) / (2 * e)];
      const l = Math.hypot(dx, 1, dz);
      nor.push(-dx / l, 1 / l, -dz / l);
    }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

function evenSweep(outer: Pt[], profile: [number, number][], pts: Pt[], o: { smooth?: boolean; holes?: Pt[][] }): THREE.BufferGeometry {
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
