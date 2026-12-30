"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Shapes for things that are thrown, turned, cast or moulded: lamps, basins,
 * baths, taps. In centimetres. Several shapes of one material are merged into
 * one mesh, so a tap of eight parts is still a single draw.
 */

export type P2 = [number, number];
export type P3 = [number, number, number];

/** A smooth curve through the points of an outline. */
export function smooth(pts: P2[], n = 28): P2[] {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
  return c.getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
}

/** Turned about the upright axis from its outline [radius, height]; a point given twice is a sharp edge. The picture coordinates run up its height. */
export function turned(pts: P2[], seg = 40, at: P3 = [0, 0, 0]): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const ys = pts.map((p) => p[1]);
  const lo = Math.min(...ys);
  const span = Math.max(0.001, Math.max(...ys) - lo);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - lo) / span);
  return g.translate(...at);
}

/** A disc or drum with its edges eased, standing on `y`. */
export function drum(r: number, y: number, h: number, o: { top?: number; seg?: number; x?: number; z?: number } = {}): THREE.BufferGeometry {
  const top = o.top ?? r;
  const b = Math.min(0.35, h * 0.3, r * 0.3, top * 0.3);
  const e = (x: number, yy: number): P2[] => [[x, yy], [x, yy]];
  return turned([[0, 0], ...e(r - b, 0), ...e(r, b), ...e(top, h - b), ...e(top - b, h), [0, h]], o.seg ?? 40, [o.x ?? 0, y, o.z ?? 0]);
}

/** A round bar or tube through points, bent smoothly or, with two, straight. */
export function tube(pts: P3[], r: number, o: { seg?: number; n?: number } = {}): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p));
  const c = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, false, "centripetal");
  const n = v.length === 2 ? 1 : (o.n ?? 28);
  const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(c, n, r, o.seg ?? 12)];
  // closed at both ends
  for (const [end, dir] of [[0, -1], [1, 1]] as const) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.getTangentAt(end).multiplyScalar(dir).normalize());
    parts.push(new THREE.SphereGeometry(r, o.seg ?? 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).applyQuaternion(q).translate(...c.getPointAt(end).toArray()));
  }
  return joined(parts);
}

/** One level of a moulded shape: a rectangle seen from above whose corners are rounded by as much as asked, up to a full oval. */
export interface Level {
  y: number;
  x?: number;
  z?: number;
  /** Half sizes. */
  rx: number;
  rz: number;
  /** How far the corners are rounded: across, towards the back and towards the front. Left out, an oval. */
  cx?: number;
  back?: number;
  front?: number;
}

/** A skin through levels from one end to the other. A level given twice is a sharp edge. `out` false for the inside of a bowl. */
export function moulded(levels: Level[], o: { seg?: number; bottom?: boolean; top?: boolean } = {}): THREE.BufferGeometry {
  const per = Math.max(3, Math.round((o.seg ?? 56) / 4));
  const pos: number[] = [];
  const idx: number[] = [];
  const row = 4 * (per + 1);
  for (const given of levels) {
    // drawn in past nothing, a level would turn inside out and fold over the one before
    const l = { ...given, rx: Math.max(0.01, given.rx), rz: Math.max(0.01, given.rz) };
    const cx = Math.min(l.rx, l.cx ?? l.rx);
    const [x, z] = [l.x ?? 0, l.z ?? 0];
    for (let k = 0; k < 4; k++) {
      // front right, front left, back left, back right
      const right = k === 0 || k === 3;
      const front = k < 2;
      const cz = Math.min(front ? l.rz * 2 - Math.min(l.rz, l.back ?? l.rz) : l.rz, (front ? l.front : l.back) ?? l.rz);
      for (let i = 0; i <= per; i++) {
        const a = ((k + i / per) * Math.PI) / 2;
        pos.push(x + (right ? 1 : -1) * (l.rx - cx) + cx * Math.cos(a), l.y, z + (front ? 1 : -1) * (l.rz - cz) + cz * Math.sin(a));
      }
    }
  }
  for (let j = 0; j < levels.length - 1; j++)
    for (let i = 0; i < row; i++) {
      const a = j * row + i;
      const b = j * row + ((i + 1) % row);
      idx.push(a, a + row, b, b, a + row, b + row);
    }
  for (const [on, j, up] of [[o.bottom, 0, false], [o.top, levels.length - 1, true]] as const) {
    if (!on) continue;
    const l = levels[j];
    const start = pos.length / 3;
    for (let i = 0; i < row; i++) pos.push(...pos.slice((j * row + i) * 3, (j * row + i) * 3 + 3));
    pos.push(l.x ?? 0, l.y, l.z ?? 0);
    for (let i = 0; i < row; i++) {
      const [a, b] = [start + i, start + ((i + 1) % row)];
      if (up) idx.push(start + row, b, a);
      else idx.push(start + row, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A block with every edge rounded, from its extents. */
export function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 0.4): THREE.BufferGeometry {
  const [rx, rz] = [(x1 - x0) / 2, (z1 - z0) / 2];
  const h = y1 - y0;
  const e = Math.max(0.01, Math.min(r, rx * 0.95, rz * 0.95, h / 2 - 0.005));
  const steps = [0, 1, 2, 3].map((i) => (i / 3) * (Math.PI / 2));
  const at = (inset: number, y: number): Level => ({ y, x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: rx - inset, rz: rz - inset, cx: Math.max(0.005, e - inset), back: Math.max(0.005, e - inset), front: Math.max(0.005, e - inset) });
  return moulded([...steps.map((a) => at(e * (1 - Math.sin(a)), y0 + e * (1 - Math.cos(a)))), ...steps.map((a) => at(e * (1 - Math.cos(a)), y1 - e * (1 - Math.sin(a))))], { seg: 16, bottom: true, top: true });
}

/** Several shapes as one. */
export function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    if (f !== g) g.dispose();
    for (const k of Object.keys(f.attributes)) if (!["position", "normal", "uv"].includes(k)) f.deleteAttribute(k);
    return f;
  });
  const out = mergeGeometries(flat)!;
  flat.forEach((g) => g.dispose());
  return out;
}

/** Shapes of one material, built again only when `id` changes. */
export function Shape({ id, make, m, shadow = true }: { id: string; make: () => THREE.BufferGeometry | THREE.BufferGeometry[]; m: THREE.Material; shadow?: boolean }) {
  const geometry = React.useMemo(() => {
    const g = make();
    return Array.isArray(g) ? joined(g) : g;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` says everything the shape depends on
  }, [id]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow={shadow} receiveShadow />;
}
