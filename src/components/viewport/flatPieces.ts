import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Pt } from "@/lib/geometry/shape";

/** Flat convex pieces in plan as one level surface, facing up or down. Its texture runs in centimetres (x, -z), as a room's floor does. */
export function flatPieces(pieces: Pt[][], y: number, facingUp: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const piece of pieces) {
    const turn = piece.reduce((n, p, i) => n + p.x * piece[(i + 1) % piece.length].z - piece[(i + 1) % piece.length].x * p.z, 0);
    // counter-clockwise seen from the side it faces
    const pts = turn > 0 === facingUp ? [...piece].reverse() : piece;
    for (let i = 1; i < pts.length - 1; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(p.x, y, p.z);
        uv.push(p.x, facingUp ? -p.z : p.z);
      }
  }
  return made(pos, uv);
}

/** Upright faces along a path in plan, from `y0` to `y1`, facing left of the way it goes (out of a loop that is clockwise from above). */
export function upright(edges: [Pt, Pt][], y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  let s = 0;
  for (const [a, b] of edges) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const at = (p: Pt, y: number, u: number) => {
      pos.push(p.x, y, p.z);
      uv.push(u, y);
    };
    at(b, y0, s + len);
    at(a, y0, s);
    at(a, y1, s);
    at(b, y0, s + len);
    at(a, y1, s);
    at(b, y1, s + len);
    s += len;
  }
  return made(pos, uv);
}

/** The outside faces of a shape stood up from `y0` to `y1`. */
export function standing(loop: Pt[], y0: number, y1: number): THREE.BufferGeometry {
  const turn = loop.reduce((n, p, i) => n + p.x * loop[(i + 1) % loop.length].z - loop[(i + 1) % loop.length].x * p.z, 0);
  const pts = turn > 0 ? loop : [...loop].reverse();
  return upright(pts.map((p, i) => [p, pts[(i + 1) % pts.length]]), y0, y1);
}

export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

function made(pos: number[], uv: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
