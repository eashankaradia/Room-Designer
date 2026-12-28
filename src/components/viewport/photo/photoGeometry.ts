import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Which way the grain of a part runs, in its own axes. */
export type Axis = 0 | 1 | 2;

/** Real furniture has no knife edges: the least rounding (cm) that catches the light along an edge. */
const EDGE_CM = 0.16;

/** The size in centimetres of one unit of a mesh's own space, along each of its axes. */
export function unitCm(matrixWorld: THREE.Matrix4): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixScale(matrixWorld).multiplyScalar(100);
}

/** The way a board is longest: grain runs along it. */
export function longestAxis(size: THREE.Vector3): Axis {
  if (size.x >= size.y && size.x >= size.z) return 0;
  return size.y >= size.z ? 1 : 2;
}

/** A box that was bent into something else keeps its type and measurements, so its corners are asked. */
function stillABox(g: THREE.BufferGeometry, width: number, height: number, depth: number) {
  const pos = g.getAttribute("position");
  const near = 1e-3 * Math.max(width, height, depth);
  for (let i = 0; i < pos.count; i++) {
    const off = Math.min(Math.abs(Math.abs(pos.getX(i)) - width / 2), Math.abs(Math.abs(pos.getY(i)) - height / 2), Math.abs(Math.abs(pos.getZ(i)) - depth / 2));
    if (off > near) return false;
  }
  return true;
}

/** The same box with its edges just rounded, or null when it is too thin to need it or isn't a plain box. */
export function softenedBox(g: THREE.BufferGeometry, cm: THREE.Vector3): THREE.BufferGeometry | null {
  if (g.type !== "BoxGeometry") return null;
  // stretched boxes would get stretched corners
  if (Math.max(cm.x, cm.y, cm.z) - Math.min(cm.x, cm.y, cm.z) > 0.01 * cm.x) return null;
  const { width, height, depth } = (g as THREE.BoxGeometry).parameters;
  const least = Math.min(width, height, depth) * cm.x;
  if (least < 0.5 || !stillABox(g, width, height, depth)) return null;
  const r = Math.min(EDGE_CM, least * 0.2) / cm.x;
  const out = new RoundedBoxGeometry(width, height, depth, 2, r);
  return out;
}

/**
 * Texture coordinates by position, in whole tiles of `tileCm`: each triangle is
 * textured from the side it faces, with the pattern's length running along
 * `grain`. `shift` moves the pattern, so two boards never show the same grain.
 */
export function withSizedUv(g: THREE.BufferGeometry, cm: THREE.Vector3, tileCm: number, grain: Axis, shift: [number, number]): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  const pos = out.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const pts = [a, b, c];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (let k = 0; k < 3; k++) pts[k].fromBufferAttribute(pos, i + k).multiply(cm);
    n.copy(b).sub(a).cross(_e.copy(c).sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const facing: Axis = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
    const others = ([0, 1, 2] as Axis[]).filter((x) => x !== facing);
    const along = facing === grain ? others[0] : grain;
    const across = others.find((x) => x !== along)!;
    for (let k = 0; k < 3; k++) {
      uv[(i + k) * 2] = pts[k].getComponent(along) / tileCm + shift[0];
      uv[(i + k) * 2 + 1] = pts[k].getComponent(across) / tileCm + shift[1] + facing * 0.37;
    }
  }
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return out;
}
const _e = new THREE.Vector3();

/** A steady pair of numbers from 0 to 1 for a place in the room. */
export function shiftAt(m: THREE.Matrix4): [number, number] {
  const e = m.elements;
  const h = (k: number) => {
    const s = Math.sin(e[12] * 127.1 * k + e[13] * 311.7 + e[14] * 74.7 * k) * 43758.5453;
    return s - Math.floor(s);
  };
  return [h(1), h(2.3)];
}
