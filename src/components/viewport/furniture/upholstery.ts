import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";
import { creases, noise, pillow, smooth } from "./bedding/cloth";

/**
 * Upholstery, in centimetres: padded panels and arms, tufting, sewn-in piping,
 * scatter cushions, and a throw lying over an arm. Nothing reaches outside the
 * size it is given, so a piece still measures what it says. Shapes are kept
 * and shared between pieces, so they aren't to be disposed of.
 */

const cache = new Map<string, THREE.BufferGeometry>();
function kept(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) {
    if (cache.size > 160) cache.clear();
    cache.set(key, (g = make()));
  }
  return g;
}
const f1 = (v: number) => v.toFixed(1);

function finish(pos: number[], index: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const out = mergeVertices(g, 1e-3);
  out.computeVertexNormals();
  return out;
}

/** Cord sewn along a line. */
export function welt(points: THREE.Vector3[], r: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, "centripetal");
  const g = new THREE.TubeGeometry(curve, Math.max(12, Math.min(260, Math.round(curve.getLength() / 0.9))), r, 6, closed);
  g.deleteAttribute("uv");
  return g;
}

/* ------------------------------ Padded panels ----------------------------- */

export type Tufting = "smooth" | "buttoned" | "channelled";

export interface Padded {
  w: number;
  h: number;
  d: number;
  /** How round its edges are. */
  r: number;
  /** How much fuller its faces are in the middle than at their edges. */
  swell?: number;
  /** Stitched into its front (+Z). */
  tufting?: Tufting;
  /** Its two sides come this much further forward than its middle, out of its size. */
  bend?: number;
  seed?: number;
}

/** Buttons in staggered rows over a w × h face, centred. */
export function buttonSpots(w: number, h: number): Array<[number, number]> {
  const cols = Math.max(2, Math.round(w / 17));
  const rows = Math.max(1, Math.round(h / 15));
  return Array.from({ length: rows }, (_, r) => {
    const n = cols - (r % 2);
    return Array.from({ length: n }, (_, c): [number, number] => [((c + 0.5) / n - 0.5) * w * (n / cols), ((r + 0.5) / rows - 0.5) * h]);
  }).flat();
}
/** How far a button pulls the padding in. */
export const buttonDepth = (d: number) => Math.min(2.4, d * 0.22);

/** How deep the stitching pulls the front in at a point. */
function stitching(kind: Tufting, w: number, h: number, d: number): ((x: number, y: number) => number) | null {
  if (kind === "channelled") {
    const n = Math.max(3, Math.round(w / 11));
    const deep = Math.min(2.6, d * 0.24);
    return (x) => deep * (1 - Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * ((((x / w + 0.5) * n) % 1 + 1) % 1) - 1), 2.6))));
  }
  if (kind !== "buttoned") return null;
  const spots = buttonSpots(w, h);
  const reach = Math.hypot(w / Math.max(2, Math.round(w / 17)), h / Math.max(1, Math.round(h / 15))) * 1.05;
  // folds run from each button to the ones diagonally next to it
  const folds = spots.flatMap((a, i) => spots.slice(i + 1).filter((b) => Math.abs(b[1] - a[1]) > 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) < reach).map((b) => [a, b] as const));
  const deep = buttonDepth(d);
  return (x, y) => {
    let in_ = 0;
    for (const [a, b] of spots) in_ = Math.max(in_, deep * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / 11));
    for (const [a, b] of folds) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      const q = (x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2;
      in_ = Math.max(in_, deep * 0.42 * Math.exp(-q / 2.2));
    }
    return in_;
  };
}

/** A padded block, centred: rounded edges, faces that swell a little, and stitching drawn into its front. */
export function paddedGeometry(o: Padded): THREE.BufferGeometry {
  const { w, h, d, tufting = "smooth", bend = 0, seed = 1 } = o;
  const least = Math.min(w, h, d);
  const swell = Math.min(o.swell ?? 0.5, least * 0.1);
  const r = Math.max(0.3, Math.min(o.r, least / 2 - swell - 0.05));
  return kept(["pad", f1(w), f1(h), f1(d), f1(r), f1(swell), tufting, f1(bend), seed].join("|"), () => {
    const H = [w / 2 - swell, h / 2 - swell, d / 2 - swell];
    const sewn = stitching(tufting, w, h, d);
    // close together round the edges, and where there is stitching to show
    const lines = H.map((half, k) => {
      const flat = half - r;
      const step = bend && k === 0 ? 3 : sewn && k < 2 && !(tufting === "channelled" && k === 1) ? 1.35 : 7;
      const n = Math.max(1, Math.ceil((2 * flat) / step));
      const arc = [15, 30, 45].map((a) => flat + r * Math.tan((a * Math.PI) / 180));
      return [...arc.map((v) => -v).reverse(), ...Array.from({ length: n + 1 }, (_, i) => -flat + (i * 2 * flat) / n), ...arc];
    });
    const uneven = noise(seed + 300);
    const pos: number[] = [];
    const index: number[] = [];
    for (let f = 0; f < 3; f++) {
      const [u, v] = [(f + 1) % 3, (f + 2) % 3];
      for (const s of [-1, 1]) {
        const start = pos.length / 3;
        const [us, vs] = [lines[u], lines[v]];
        for (const b of vs)
          for (const a of us) {
            const p = [0, 0, 0];
            p[f] = s * H[f];
            p[u] = a;
            p[v] = b;
            const core = p.map((x, k) => THREE.MathUtils.clamp(x, -(H[k] - r), H[k] - r));
            const out = p.map((x, k) => x - core[k]);
            const len = Math.hypot(out[0], out[1], out[2]) || 1;
            const n = out.map((x) => x / len);
            const q = core.map((x, k) => x + n[k] * r);
            const full = (k: number) => 1 - Math.pow(Math.abs(q[k]) / H[k], 4);
            const grow = [full(1) * full(2), full(0) * full(2), full(0) * full(1)].map((x) => Math.max(0, x));
            const soft = 0.8 + 0.2 * uneven(q[u] / 23 + f * 9, q[v] / 23 + s);
            for (let k = 0; k < 3; k++) q[k] += n[k] * swell * grow[k] * soft;
            if (sewn && f === 2 && s > 0) q[2] -= sewn(q[0], q[1]) * smooth(0, 3, H[1] - Math.abs(p[1])) * (tufting === "channelled" ? 1 : smooth(0, 3, H[0] - Math.abs(p[0])));
            pos.push(q[0], q[1], q[2] + bend * (q[0] / H[0]) ** 2);
          }
        const nu = us.length;
        for (let j = 0; j < vs.length - 1; j++)
          for (let i = 0; i < nu - 1; i++) {
            const k = start + j * nu + i;
            if (s > 0) index.push(k, k + 1, k + nu + 1, k, k + nu + 1, k + nu);
            else index.push(k, k + nu + 1, k + 1, k, k + nu, k + nu + 1);
          }
      }
    }
    return finish(pos, index);
  });
}

/* ----------------------------------- Arms ---------------------------------- */

export type ArmStyle = "square" | "round" | "rolled";
interface OnLine {
  x: number;
  y: number;
  /** Straight out from the surface here. */
  nx: number;
  ny: number;
}

/** The outline of an arm `t` wide, from the bottom on its left, over the top, to the bottom on its right. x = 0 is its middle. */
export function armLine(t: number, y0: number, y1: number, style: ArmStyle): OnLine[] {
  const pts: Array<[number, number]> = [];
  const half = t / 2;
  const rad = Math.min(half, (y1 - y0) / 2);
  const arc = (cx: number, cy: number, r: number, from: number, to: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  if (style === "rolled" && rad >= 3) {
    // a scroll on a narrower body
    const b = half * 0.68;
    const cy = y1 - rad;
    const meet = Math.acos(b / rad) * 0.92;
    pts.push([-b, y0]);
    arc(0, cy, rad, Math.PI + meet, -meet, 22);
    pts.push([b, y0]);
  } else {
    const r = style === "round" && rad >= 3 ? rad : Math.min(4.2, rad * 0.75);
    pts.push([-half, y0]);
    arc(-half + r, y1 - r, r, Math.PI, Math.PI / 2, 9);
    arc(half - r, y1 - r, r, Math.PI / 2, 0, 9);
    pts.push([half, y0]);
  }
  // points close enough together to bend, each knowing which way is out
  const dense: Array<[number, number]> = [];
  pts.forEach((p, i) => {
    const q = pts[i + 1];
    if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.02) return void (q || dense.push(p));
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4));
    for (let k = 0; k < n; k++) dense.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  return dense.map(([x, y], i) => {
    const a = dense[Math.max(0, i - 1)];
    const b = dense[Math.min(dense.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x, y, nx: -(b[1] - a[1]) / len, ny: (b[0] - a[0]) / len };
  });
}

/** An arm `len` long along Z, centred on x and z, with its front panel corded round. */
export function armGeometry(t: number, y0: number, y1: number, len: number, style: ArmStyle): THREE.BufferGeometry {
  return kept(["arm", f1(t), f1(y0), f1(y1), f1(len), style].join("|"), () => {
    const line = armLine(t, y0, y1, style);
    const R = Math.min(1.7, t * 0.15, len * 0.1);
    const ends = [0, 18, 36, 54, 72, 90].map((a) => (a * Math.PI) / 180);
    const zs: Array<[number, number]> = ends.map((a) => [-len / 2 + R * (1 - Math.sin(a)), R * (1 - Math.cos(a))] as [number, number]).reverse();
    const mid = Math.max(1, Math.round((len - 2 * R) / 7));
    for (let i = 1; i < mid; i++) zs.push([-len / 2 + R + ((len - 2 * R) * i) / mid, 0]);
    zs.push(...ends.map((a) => [len / 2 - R * (1 - Math.sin(a)), R * (1 - Math.cos(a))] as [number, number]));
    const uneven = noise(Math.round(len + t) + 40);
    const pos: number[] = [];
    const index: number[] = [];
    const n = line.length;
    zs.forEach(([z, inset]) =>
      line.forEach((p, i) => {
        // cloth stretched over padding is never quite flat
        const dip = inset > 0 ? 0 : 0.16 * (1 + uneven(z / 17, i / 5)) * smooth(0, 9, len / 2 - Math.abs(z));
        const off = inset + dip;
        pos.push(p.x - p.nx * off, Math.max(y0, p.y - p.ny * off), z);
      }),
    );
    for (let j = 0; j < zs.length - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const k = j * n + i;
        index.push(k, k + n + 1, k + 1, k, k + n, k + n + 1);
      }
    const rad = Math.min(t / 2, (y1 - y0) / 2);
    for (const end of [0, 1]) {
      const c = pos.length / 3;
      const row = end ? (zs.length - 1) * n : 0;
      pos.push(0, y1 - rad, end ? len / 2 : -len / 2);
      for (let i = 0; i < n; i++) {
        const [a, b] = [row + i, row + ((i + 1) % n)];
        if (end) index.push(c, b, a);
        else index.push(c, a, b);
      }
    }
    const body = finish(pos, index);
    if (t < 6) return body;
    const cord = welt(line.map((p) => new THREE.Vector3(p.x - p.nx * (R * 0.42), p.y - p.ny * (R * 0.42), len / 2 - R * 0.42)), 0.38);
    return mergeGeometries([body, cord])!;
  });
}

/* --------------------------------- A throw --------------------------------- */

export interface Throw {
  /** What it lies over, as a line seen from the end, with the way out from it. */
  over: OnLine[];
  width: number;
  seed: number;
  /** How far the ends of its tassels reach past its two hems. */
  tassel: number;
  /** Chunky knitting rather than a woven cloth. */
  knit?: boolean;
}

/** A soft throw laid over something, a little askew: folds, hems and tassels. Its width runs along Z, centred. */
export function throwGeometry({ over, width, seed, tassel, knit }: Throw): THREE.BufferGeometry {
  const [n1, n2] = [noise(seed + 400), noise(seed + 401)];
  const run = [0];
  for (let i = 1; i < over.length; i++) run.push(run[i - 1] + Math.hypot(over[i].x - over[i - 1].x, over[i].y - over[i - 1].y));
  const L = run[run.length - 1];
  /** A place `s` cm along, `off` cm out from it. Past the ends it carries straight on. */
  const at = (s: number, off: number): [number, number] => {
    let i = 1;
    while (i < over.length - 1 && run[i] < s) i++;
    const [a, b] = [over[i - 1], over[i]];
    const t = (s - run[i - 1]) / Math.max(1e-3, run[i] - run[i - 1]);
    const m = THREE.MathUtils.clamp(t, 0, 1);
    const [nx, ny] = [a.nx + (b.nx - a.nx) * m, a.ny + (b.ny - a.ny) * m];
    return [a.x + (b.x - a.x) * t + nx * off, a.y + (b.y - a.y) * t + ny * off];
  };
  const loose = (s: number) => 0.3 + 0.9 * smooth(0.12, 0.5, Math.abs(s / L - 0.45));
  const out = (s: number, z: number) => {
    const wave = Math.sin(z / 2.1 + 1.6 * n1(z / 13, s / 60)) * 0.55 + 0.8 * n2(z / 7, s / 48);
    if (knit) {
      // columns of fat stitches, each a V, pulled over softer folds
      const v = Math.abs((((z / 2.8) % 1) + 1) % 1 - 0.5) * 2;
      const stitch = Math.abs(Math.sin(Math.PI * (s / 2.2 + v * 0.45)));
      return 0.5 + loose(s) * (0.5 + 0.35 * wave) + 0.9 * Math.sqrt(1 - (v * 0.94) ** 2) * (0.5 + 0.5 * Math.sqrt(stitch));
    }
    return 0.45 + loose(s) * (0.75 + 0.75 * wave) + 0.18 * n1(z / 3.4, s / 5);
  };
  const inset = tassel;
  const nz = Math.round(width / (knit ? 0.4 : 1.25));
  const ns = Math.max(10, Math.round((L - 2 * inset) / (knit ? 0.44 : 1.7)));
  const slant = 0.07;
  const place = (i: number, j: number, past = 0): THREE.Vector3 => {
    const f = i / nz - 0.5;
    const s = inset + (j / ns) * (L - 2 * inset) + past;
    // drawn together a little over the top, and never cut quite straight
    const z = f * width * (0.9 + 0.1 * smooth(0.05, 0.5, Math.abs(j / ns - 0.45))) + 0.9 * n2(s / 16, f * 1.5 + 7) + slant * (s - L / 2);
    const [x, y] = at(s, Math.max(0.3, out(s, f * width)));
    return new THREE.Vector3(x, y, z);
  };
  const pos: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ns; j++) for (let i = 0; i <= nz; i++) pos.push(...place(i, j).toArray());
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nz; i++) {
      const k = j * (nz + 1) + i;
      index.push(k, k + nz + 2, k + 1, k, k + nz + 1, k + nz + 2);
    }
  const parts = [finish(pos, index)];
  for (const j of [0, ns]) parts.push(welt(Array.from({ length: Math.floor(nz / 2) + 1 }, (_, i) => place(i * 2, j)), 0.3));
  if (tassel > 0) {
    const r = mulberry32(seed + 9);
    const up = new THREE.Vector3(0, 1, 0);
    for (const j of [0, ns])
      for (let i = 0; i <= nz; i += knit ? 5 : 1.5) {
        const a = place(i, j);
        const b = place(i + (r() - 0.5) * 0.6, j, (j ? 1 : -1) * tassel * (0.82 + r() * 0.18));
        const along = b.clone().sub(a);
        const len = along.length();
        const g = new THREE.CylinderGeometry(0.2, 0.42, len, 5, 1, true);
        g.deleteAttribute("uv");
        // its wide end is the loose one
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along.normalize().negate())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        parts.push(g);
      }
  }
  return mergeGeometries(parts)!;
}

/* ----------------------------- Scatter cushions ---------------------------- */

/** Brings a shape down to the size it was given, if its creases took it over. */
function within(gs: THREE.BufferGeometry[], w: number, h: number, d: number) {
  const box = new THREE.Box3();
  for (const g of gs) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  const s = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const k = [w / s.x, h / s.y, d / s.z].map((x) => Math.min(1, x));
  for (const g of gs) g.translate(-c.x, -c.y, -c.z).scale(k[0], k[1], k[2]);
}

export interface Scatter {
  body: THREE.BufferGeometry;
  /** The cord round its edge, for one that is piped. */
  cord: THREE.BufferGeometry;
}
const cushions = new Map<string, Scatter>();

/** A scatter cushion standing up, its front to +Z, centred: a square or oblong one, a round one gathered to a button, or a bolster lying along X. */
export function scatterGeometry(shape: "square" | "round" | "bolster", w: number, h: number, d: number, seed: number): Scatter {
  const key = [shape, f1(w), f1(h), f1(d), seed].join("|");
  let hit = cushions.get(key);
  if (hit) return hit;
  if (shape === "square") {
    const { geometry, seam } = pillow({ w, l: h, t: d * 0.86, edge: "plain", crease: 0.75, seed });
    hit = { body: geometry, cord: welt(seam, 0.42, true) };
    for (const g of [hit.body, hit.cord]) g.rotateX(Math.PI / 2);
  } else hit = shape === "round" ? roundCushion(w, h, d, seed) : bolster(w, h, d, seed);
  within([hit.body, hit.cord], w, h, d);
  if (cushions.size > 60) cushions.clear();
  cushions.set(key, hit);
  return hit;
}

function roundCushion(w: number, h: number, d: number, seed: number): Scatter {
  const n = noise(seed + 500);
  const around = 120;
  const rings = 18;
  const pos: number[] = [];
  const index: number[] = [];
  const T = d / 2;
  for (const s of [1, -1]) {
    const start = pos.length / 3;
    for (let j = 0; j <= rings; j++) {
      const q = 1 - Math.pow(1 - j / rings, 1.5);
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2;
        // gathered into the button in the middle, the folds dying away towards the edge
        const fold = Math.sin(a * 22 + 2.4 * n(Math.cos(a) * 3, Math.sin(a) * 3 + s)) * 0.42 * smooth(0.05, 0.22, q) * (1 - smooth(0.55, 1, q));
        const z = T * 0.94 * Math.pow(Math.max(0, 1 - Math.pow(q, 3)), 0.5) - Math.min(T * 0.5, 2.6) * Math.exp(-((q / 0.16) ** 2)) + fold;
        pos.push((Math.cos(a) * q * w) / 2, (Math.sin(a) * q * h) / 2, j === rings ? 0 : s * Math.max(0.1, z));
      }
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < around; i++) {
        const [a, b] = [start + j * around + i, start + j * around + ((i + 1) % around)];
        if (s > 0) index.push(a, a + around, b + around, a, b + around, b);
        else index.push(a, b + around, a + around, a, b, b + around);
      }
  }
  const body = finish(pos, index);
  const buttons = [1, -1].map((s) => {
    const g = new THREE.SphereGeometry(1.5, 16, 10).scale(1, 1, 0.5).translate(0, 0, s * (T * 0.94 - Math.min(T * 0.5, 2.6) + 0.5));
    g.deleteAttribute("uv");
    return g;
  });
  const edge = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(Math.cos((i / 40) * Math.PI * 2) * (w / 2 - 0.3), Math.sin((i / 40) * Math.PI * 2) * (h / 2 - 0.3), 0));
  return { body: mergeGeometries([body, ...buttons])!, cord: welt(edge, 0.45, true) };
}

function bolster(w: number, h: number, d: number, seed: number): Scatter {
  const n = noise(seed + 520);
  const crease = creases(seed + 530);
  const around = 72;
  const [ry, rz] = [h / 2, d / 2];
  const R = Math.min(ry, rz) * 0.28;
  // along the roll, then in over its ends to the button: [x, how much of the radius]
  const half: Array<[number, number]> = [[w / 2 - 1.1, 0.08], [w / 2 - 0.5, 0.2], [w / 2 - 0.15, 0.38], [w / 2, 0.58]];
  for (const a of [20, 45, 70, 90]) half.push([w / 2 - R * 0.6 * (1 - Math.cos((a * Math.PI) / 180)), 0.58 + 0.4 * Math.sin((a * Math.PI) / 180)]);
  const mid = Math.max(3, Math.round(w / 3));
  const xs: Array<[number, number]> = [...half.map(([x, r]): [number, number] => [-x, r]), ...Array.from({ length: mid - 1 }, (_, i): [number, number] => [(w - 1.2 * R) * ((i + 1) / mid - 0.5), 0.985]), ...half.slice().reverse()];
  const pos: number[] = [];
  const index: number[] = [];
  for (const [x, r] of xs)
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const end = 1 - smooth(0.5, 0.95, r);
      const k = r + end * 0.03 * Math.sin(a * 18 + 2 * n(Math.cos(a) * 2, Math.sin(a) * 2)) + (1 - end) * (0.012 * n(x / 14, a * 2) - 0.012 * crease(x, a * ry));
      pos.push(x + Math.sign(x) * end * 0.35 * Math.sin(a * 18), Math.sin(a) * ry * k, Math.cos(a) * rz * k);
    }
  for (let j = 0; j < xs.length - 1; j++)
    for (let i = 0; i < around; i++) {
      const [a, b] = [j * around + i, j * around + ((i + 1) % around)];
      index.push(a, b + around, a + around, a, b, b + around);
    }
  const buttons = [1, -1].map((s) => {
    const g = new THREE.SphereGeometry(Math.min(1.7, ry * 0.2), 16, 10).scale(0.5, 1, 1).translate(s * (w / 2 - 0.9), 0, 0);
    g.deleteAttribute("uv");
    return g;
  });
  const rings = [1, -1].map((s) => welt(Array.from({ length: 32 }, (_, i) => new THREE.Vector3(s * (w / 2 - R * 0.35), Math.sin((i / 32) * Math.PI * 2) * ry * 0.94, Math.cos((i / 32) * Math.PI * 2) * rz * 0.94)), 0.45, true));
  return { body: mergeGeometries([finish(pos, index), ...buttons])!, cord: mergeGeometries(rings)! };
}

/* --------------------------------- Pouffes --------------------------------- */

/** A round or oval stool top standing on y = 0: a drum of cloth, fuller round the middle, corded round its top and gathered to a button if it has one. */
export function poufGeometry(w: number, h: number, d: number, buttoned: boolean): THREE.BufferGeometry {
  return kept(["pouf", f1(w), f1(h), f1(d), buttoned].join("|"), () => {
    const n = noise(610);
    const around = 96;
    const R = Math.min(w, d) / 2;
    const r = Math.min(3, h * 0.25);
    // [how far out, height], from under it, up the side and in over the top
    const line: Array<[number, number]> = [[0, 0], [R - 2.4, 0], [R - 1.6, 0.4], [R - 1, 1.6]];
    for (let i = 1; i < 8; i++) line.push([R - 1 + Math.sin((i / 8) * Math.PI), 1.6 + ((h - r - 1.8) * i) / 8]);
    for (const a of [0, 25, 50, 70, 90]) line.push([R - 1 - r + r * Math.cos((a * Math.PI) / 180), h - r - 0.7 + r * Math.sin((a * Math.PI) / 180)]);
    const flat = R - 1 - r;
    for (let i = 1; i <= 12; i++) line.push([flat * (1 - i / 12), h - 0.7 + 0.7 * Math.sin((i / 12) * Math.PI * 0.5)]);
    const pos: number[] = [];
    const index: number[] = [];
    line.forEach(([out, y], j) => {
      const top = j > line.length - 13;
      const q = out / R;
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2;
        const pull = buttoned && top ? Math.sin(a * 16 + 2 * n(Math.cos(a) * 3, Math.sin(a) * 3)) * 0.3 * smooth(0.04, 0.2, q) * (1 - smooth(0.4, 0.85, q)) - Math.min(2.2, h * 0.1) * Math.exp(-((q / 0.13) ** 2)) : 0;
        // panels sewn together down the side
        const seam = top || y < 0.5 ? 0 : 0.35 * Math.pow(Math.abs(Math.cos(a * 3)), 60);
        const k = Math.max(0, out - seam) / R;
        pos.push((Math.cos(a) * k * w) / 2, y + pull, (Math.sin(a) * k * d) / 2);
      }
    });
    for (let j = 0; j < line.length - 1; j++)
      for (let i = 0; i < around; i++) {
        const [a, b] = [j * around + i, j * around + ((i + 1) % around)];
        index.push(a, a + around, b + around, a, b + around, b);
      }
    const cord = welt(Array.from({ length: 48 }, (_, i) => new THREE.Vector3((Math.cos((i / 48) * Math.PI * 2) * (w / R) * (R - 1.7)) / 2, h - 1.15, (Math.sin((i / 48) * Math.PI * 2) * (d / R) * (R - 1.7)) / 2)), 0.4, true);
    return mergeGeometries([finish(pos, index), cord])!;
  });
}

/** A seat turned out of one piece, `r` round, dished a little, its top at y = 0. */
export function turnedSeat(r: number, t: number, dish: number): THREE.BufferGeometry {
  return kept(["disc", f1(r), f1(t), f1(dish)].join("|"), () => {
    const pts = ([[0, -t], [0.84, -t], [0.9, -t * 0.94], [0.985, -t * 0.62], [1, -t * 0.42], [0.99, -t * 0.2], [0.955, -t * 0.05], [0.91, 0], [0.8, -dish * 0.35], [0.55, -dish * 0.85], [0.25, -dish], [0, -dish]] as const).map(([x, y]) => new THREE.Vector2(x * r, y));
    const g = new THREE.LatheGeometry(pts, 48);
    g.deleteAttribute("uv");
    return g;
  });
}
