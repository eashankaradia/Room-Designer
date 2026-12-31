"use client";

import * as THREE from "three";
import { Kit, type V3 } from "../../garden/kit";
import { dressKit, type DressKit, type DressMat } from "../dressing/shapes";

/** Shapes shared by the little boxes and the valet tables. */

const C = "#ffffff";

/** A kit whose main parts say which way their grain runs, for things made of wood. */
export const carcassKit = (seed: number): DressKit => new Kit<DressMat>(seed, "main");

/** A rectangle with rounded corners, as an outline to be given thickness. */
function rounded<T extends THREE.Path>(path: T, w: number, d: number, r: number): T {
  const [x, y] = [w / 2, d / 2];
  const q = Math.max(0.01, Math.min(r, x - 0.01, y - 0.01));
  path.moveTo(-x + q, -y);
  path.lineTo(x - q, -y);
  path.absarc(x - q, -y + q, q, -Math.PI / 2, 0, false);
  path.lineTo(x, y - q);
  path.absarc(x - q, y - q, q, 0, Math.PI / 2, false);
  path.lineTo(-x + q, y);
  path.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI, false);
  path.lineTo(-x, -y + q);
  path.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5, false);
  return path;
}

interface BlockOpts {
  /** Radius of the upright corners. */
  r?: number;
  /** Middle of it, front to back. */
  z?: number;
  /** How much the edges are eased. */
  bevel?: number;
  /** Hollow, with walls this thick, and a floor or a roof this thick. */
  wall?: number;
  floor?: number;
  roof?: number;
}

/** An upright block w x d from y0 to y1 with rounded corners and eased edges; hollow when it has walls. */
export function block(k: DressKit, mat: DressMat, color: string, w: number, d: number, y0: number, y1: number, o: BlockOpts = {}) {
  const slice = (sw: number, sd: number, a: number, b: number, wall?: number) => {
    const h = b - a;
    if (h <= 0.01) return;
    const bevel = Math.min(o.bevel ?? 0.06, h * 0.3, (wall ?? sw) * 0.3);
    const shape = rounded(new THREE.Shape(), sw, sd, o.r ?? 0.2);
    if (wall) shape.holes.push(rounded(new THREE.Path(), sw - 2 * wall, sd - 2 * wall, Math.max(0.05, (o.r ?? 0.2) - wall)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 5 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, a + bevel, o.z ?? 0);
    k.add(mat, color, g);
  };
  slice(w, d, y0, y1, o.wall);
  if (!o.wall) return;
  const inner = [w - 2 * o.wall + 0.02, d - 2 * o.wall + 0.02] as const;
  if (o.floor) slice(...inner, y0, y0 + o.floor);
  if (o.roof) slice(...inner, y1 - o.roof, y1 - 0.02);
}

/** A line of stitching along a path. */
export function stitches(k: DressKit, path: V3[], color = "#e3d2b4") {
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [new THREE.Vector3(...path[i]), new THREE.Vector3(...path[i + 1])];
    const n = Math.max(2, Math.round(a.distanceTo(b) / 0.7));
    for (let j = 0; j < n; j++) k.beam("cloth", color, a.clone().lerp(b, (j + 0.18) / n).toArray(), a.clone().lerp(b, (j + 0.82) / n).toArray(), 0.1, 0.1);
  }
}

/** A tray in the main material with a rim, lined with leather, its base at y. Its lining is at y + floor. */
export function tray(k: DressKit, w: number, d: number, y: number, rim: number, o: { lining: string; floor: number; z?: number; wall?: number; r?: number }) {
  const wall = o.wall ?? 0.7;
  const z = o.z ?? 0;
  block(k, "main", C, w, d, y, y + rim, { r: o.r ?? 1, z, wall, floor: o.floor - 0.1, bevel: 0.15 });
  block(k, "leather", o.lining, w - 2 * wall, d - 2 * wall, y + o.floor - 0.15, y + o.floor, { r: 0.3, z, bevel: 0.02 });
  const [X, Z] = [w / 2 - wall - 0.8, d / 2 - wall - 0.8];
  const top = y + o.floor + 0.02;
  stitches(k, [[-X, top, z - Z], [X, top, z - Z], [X, top, z + Z], [-X, top, z + Z], [-X, top, z - Z]]);
}

/** What is in a box: a ring, a pair of cufflinks, a chain and a few beads, laid out in the space there is. */
export function keepsakes(k: DressKit, w: number, d: number, y: number) {
  const s = Math.min(1, Math.min(w, d) / 7);
  k.ring("metal", C, [-w * 0.3, y + 0.14, d * 0.2], 0.95 * s, 0.13, { seg: 22, tubeSeg: 6, rot: [Math.PI / 2, 0, 0] });
  k.ball("shiny", "#b23b52", [-w * 0.3, y + 0.3, d * 0.2 + 0.95 * s], 0.32 * s, 8);
  for (const q of [0, 1]) {
    k.drum("shiny", "#c3c6c8", [-w * 0.34 + q * 2 * s, y, -d * 0.25], 0.6 * s, 0.3, 14);
    k.drum("shiny", "#23262b", [-w * 0.34 + q * 2 * s, y + 0.3, -d * 0.25], 0.42 * s, 0.06, 14);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    k.ball("shiny", "#f6f1e8", [w * 0.2 + Math.cos(a) * w * 0.2, y + 0.24, Math.sin(a) * d * 0.32 + Math.sin(a * 2) * d * 0.06], 0.26, 6);
  }
}

/** A folded wallet lying flat. */
export function wallet(k: DressKit, x: number, y: number, z: number, w: number, turn: number) {
  const one = dressKit(1);
  const d = w * 0.82;
  for (const q of [0, 1]) one.pad("leather", "#3f2a1d", -w / 2, w / 2, q * 0.72, q * 0.72 + 0.66, -d / 2, d / 2, 0.28);
  one.pad("leather", "#3f2a1d", -w / 2 - 0.12, -w / 2 + 0.6, 0.02, 1.36, -d / 2, d / 2, 0.3);
  stitches(one, [[-w / 2 + 0.9, 1.38, -d / 2 + 0.4], [w / 2 - 0.4, 1.38, -d / 2 + 0.4], [w / 2 - 0.4, 1.38, d / 2 - 0.4], [-w / 2 + 0.9, 1.38, d / 2 - 0.4]], "#a98256");
  k.absorb(one, new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
}

/** A watch standing on its closed strap, its face to the front and tipped up. `h` is how high it reaches. */
export function watch(k: DressKit, x: number, y: number, z: number, h: number) {
  const one = dressKit(1);
  const r = h / 2;
  const strap = new THREE.TorusGeometry(r - 0.14, 0.14, 8, 36);
  strap.scale(1, 1, 6);
  strap.rotateY(Math.PI / 2);
  strap.computeVertexNormals();
  one.add("leather", "#6b3f26", strap);
  const face = dressKit(1);
  face.rod("shiny", "#d5d7d8", [0, 0, -0.1], [0, 0, 0.55], 1.75, 1.65, 30);
  face.rod("cloth", "#f6f3ec", [0, 0, 0.5], [0, 0, 0.6], 1.42, 1.42, 30);
  for (let i = 0; i < 12; i++) face.box("cloth", "#2a2a2a", Math.sin((i * Math.PI) / 6) * 1.2 - 0.05, Math.sin((i * Math.PI) / 6) * 1.2 + 0.05, Math.cos((i * Math.PI) / 6) * 1.2 - 0.05, Math.cos((i * Math.PI) / 6) * 1.2 + 0.05, 0.6, 0.63);
  face.beam("cloth", "#2a2a2a", [0, 0, 0.64], [-0.55, 0.42, 0.64], 0.12, 0.04);
  face.beam("cloth", "#2a2a2a", [0, 0, 0.66], [0.7, 0.72, 0.66], 0.09, 0.04);
  face.rod("shiny", "#d5d7d8", [1.7, 0, 0.22], [2, 0, 0.22], 0.2, 0.2, 10);
  // on the strap's upper front, looking up at whoever is standing there
  const tip = -0.75;
  one.absorb(face, new THREE.Matrix4().compose(new THREE.Vector3(0, -Math.sin(tip) * (r - 0.45), Math.cos(tip) * (r - 0.45)), new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, 0, 0)), new THREE.Vector3(0.8, 0.8, 0.8)));
  k.absorb(one, new THREE.Matrix4().makeRotationY(-0.25).setPosition(x, y + r, z));
}
