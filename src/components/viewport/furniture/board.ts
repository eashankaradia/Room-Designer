import * as THREE from "three";

/** Which way the grain of a board runs, in its own axes. */
export type Grain = "x" | "y" | "z";

/** Sawn boards have their edges eased, just enough to catch the light (cm). */
const EASED = 0.14;
const cache = new Map<string, THREE.BufferGeometry>();

/**
 * A board with eased edges, `w` × `h` × `d` cm, centred, never bigger than its
 * size: 44 triangles, as cheap to draw as a box. `seed` picks one of a few
 * places in the tree it was cut from, so that two doors side by side don't
 * show the same grain. Shared between every board alike: don't dispose of it.
 */
export function boardGeometry(w: number, h: number, d: number, grain?: Grain, seed = 0): THREE.BufferGeometry {
  const run = grain ?? (h > w && h >= d ? "y" : d > w ? "z" : "x");
  const cut = Math.abs(Math.round(seed)) % 8;
  const key = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}|${run}|${cut}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = Math.min(EASED, w * 0.2, h * 0.2, d * 0.2);
  const half = [w / 2, h / 2, d / 2];
  const pos: number[] = [];
  const nor: number[] = [];
  // each corner of the box is three points, one on each of its faces
  const at = (s: number[], face: number) => {
    const i = pos.length / 3;
    for (let k = 0; k < 3; k++) {
      pos.push(s[k] * (half[k] - (k === face ? 0 : r)));
      nor.push(k === face ? s[k] : 0);
    }
    return i;
  };
  const ids = new Map<string, number>();
  const id = (s: number[], face: number) => {
    const k = s.join() + face;
    if (!ids.has(k)) ids.set(k, at(s, face));
    return ids.get(k)!;
  };
  const index: number[] = [];
  const tri = (a: number, b: number, c: number) => {
    // facing out, whichever way round it was given
    const v = [a, b, c].map((i) => new THREE.Vector3().fromArray(pos, i * 3));
    const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
    if (n.dot(v[0].add(v[1]).add(v[2])) >= 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, e: number) => (tri(a, b, c), tri(a, c, e));
  const S = [-1, 1];
  for (let f = 0; f < 3; f++) {
    const [u, v] = [0, 1, 2].filter((k) => k !== f);
    const p = (sf: number, su: number, sv: number) => {
      const s = [0, 0, 0];
      s[f] = sf;
      s[u] = su;
      s[v] = sv;
      return s;
    };
    for (const s of S) quad(id(p(s, -1, -1), f), id(p(s, 1, -1), f), id(p(s, 1, 1), f), id(p(s, -1, 1), f));
    // the eased edges running along f, between the faces u and v
    for (const su of S) for (const sv of S) quad(id(p(-1, su, sv), u), id(p(1, su, sv), u), id(p(1, su, sv), v), id(p(-1, su, sv), v));
  }
  for (const a of S) for (const b of S) for (const c of S) tri(id([a, b, c], 0), id([a, b, c], 1), id([a, b, c], 2));
  const n = pos.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  // a plain material with a picture still needs somewhere to look it up
  g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => pos[Math.floor(i / 2) * 3 + (i % 2)] / half[i % 2] / 2 + 0.5), 2));
  setGrain(g, run, cut * 31.7, cut * 17.3);
  g.setIndex(index);
  if (cache.size > 600) cache.clear();
  cache.set(key, g);
  return g;
}

/** Tells a finish which way this part's grain runs, and moves the picture on it. */
export function setGrain(g: THREE.BufferGeometry, run: Grain, shiftU = 0, shiftV = 0): THREE.BufferGeometry {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([run === "y" ? 1 : run === "z" ? 2 : 0, shiftU, shiftV], i * 3);
  g.setAttribute("grain", new THREE.BufferAttribute(a, 3));
  return g;
}

/** The way a part is longest, for grain that runs along it. */
export function longestRun(g: THREE.BufferGeometry): Grain {
  g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new THREE.Vector3());
  return s.y > s.x && s.y >= s.z ? "y" : s.z > s.x ? "z" : "x";
}
