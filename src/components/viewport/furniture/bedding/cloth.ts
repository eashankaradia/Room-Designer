import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * Cloth over a mattress, in centimetres. A cover is thought of laid out flat
 * (the "plan": x across the bed, z from head to foot), then folded over the
 * mattress: whatever reaches past an edge goes round it and hangs down. Every
 * layer uses the same folding, so one can lie on another without cutting in.
 * Texture coordinates are centimetres on the flat cloth, so patterns follow it.
 */

/* ---------------------------------- Noise --------------------------------- */

export type Noise = (x: number, y: number) => number;
const noises = new Map<number, Noise>();
/** Smooth noise, about -1 to 1, the same every time for a seed. */
export function noise(seed: number): Noise {
  const hit = noises.get(seed);
  if (hit) return hit;
  const r = mulberry32(seed * 6151 + 7);
  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) {
    const a = r() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  perm.copyWithin(256, 0, 256);
  const at = (ix: number, iy: number, fx: number, fy: number) => {
    const k = perm[perm[ix & 255] + (iy & 255)];
    return gx[k] * fx + gy[k] * fy;
  };
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const f: Noise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = ease(fx), v = ease(fy);
    const a = at(ix, iy, fx, fy), b = at(ix + 1, iy, fx - 1, fy);
    const c = at(ix, iy + 1, fx, fy - 1), d = at(ix + 1, iy + 1, fx - 1, fy - 1);
    return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
  };
  noises.set(seed, f);
  return f;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Creases: long soft ridges that wander, fork and come in patches. 0 where the cloth is smooth, about 1 on a ridge. */
export function creases(seed: number): Noise {
  const [a, b, c, d] = [noise(seed), noise(seed + 1), noise(seed + 2), noise(seed + 3)];
  const ridge = (n: number, w: number) => {
    const t = Math.max(0, 1 - Math.abs(n) / w);
    return t * t * (3 - 2 * t);
  };
  return (x, z) => {
    const wx = x + 11 * a(x / 46, z / 46), wz = z + 11 * b(x / 46, z / 46);
    // which way the cloth has been pulled changes slowly over the bed
    const turn = 1.5 * c(x / 95, z / 95) + 0.5;
    const [s, k] = [Math.sin(turn), Math.cos(turn)];
    const u = wx * k + wz * s, v = -wx * s + wz * k;
    const long = ridge(a(u / 88, v / 23), 0.5) * smooth(-0.15, 0.55, d(x / 44, z / 44));
    const cross = ridge(b(u / 21, v / 62), 0.46) * smooth(0, 0.6, c(x / 40 + 9, z / 40));
    const fine = ridge(d(u / 38, v / 12), 0.5) * smooth(0, 0.6, a(x / 34, z / 34 + 5));
    return long + 0.6 * cross + 0.3 * fine;
  };
}

/* --------------------------------- Folding -------------------------------- */

/** The mattress, and what is round it. */
export interface Block {
  /** Half its width, where its foot is, and the height of its top. */
  half: number;
  foot: number;
  top: number;
  /** How round its edges are. */
  round: number;
  /** The frame it sits in: how far out it reaches past the mattress at the sides and at the foot, and its height. */
  rail: number;
  railFoot: number;
  railY: number;
}

export type Hang = "tucked" | "short" | "long";

/** How a cover comes down the side: how far out and down it is after `s` cm of cloth past where the edge starts. */
function sideOf(b: Block, rail: number, hang: Hang, hemY: number) {
  const R = b.round;
  // over a frame, it leaves the mattress early and leans out to clear the rail, then hangs straight
  const fall = b.top - b.railY - 1;
  let over = 0;
  if (hang === "long") for (let i = 0; i < 12; i++) over = Math.atan2(R + rail + 0.5 - R * Math.cos(over), fall - R * (1 - Math.sin(over)));
  const arc = (Math.PI / 2 - over) * R;
  const [so, co] = [Math.sin(over), Math.cos(over)];
  const lean = over ? (fall - R * (1 - so)) / co : 0;
  const reach = arc + (over ? lean + (b.railY + 1 - hemY) : b.top - R - hemY);
  return {
    arc,
    reach,
    /** Out, down, and which way the cloth faces there. */
    at(s: number): [number, number, number, number] {
      if (s <= 0) return [0, 0, 0, 1];
      if (s < arc) return [R * Math.sin(s / R), R * (Math.cos(s / R) - 1), Math.sin(s / R), Math.cos(s / R)];
      const L = s - arc;
      const [h, y] = [R * co, -R * (1 - so)];
      if (L < lean) return [h + L * so, y - L * co, co, so];
      const t = Math.min(1, (L - lean) / 5);
      return [h + lean * so, y - lean * co - (L - lean), co + (1 - co) * t, so * (1 - t)];
    },
  };
}

export interface Drape {
  block: Block;
  hang: Hang;
  /** Where the hem ends up. */
  hemY: number;
  /** Where it starts and ends on the flat plan, for each x. No end: it goes over the foot and hangs there too. */
  from: (x: number) => number;
  to?: (x: number) => number;
  /** Laid askew, about a point on the plan: only for something that ends before the edges do. */
  spin?: { deg: number; x: number; z: number };
  /** Its own two sides on the plan, if it doesn't go down over both sides of the bed. */
  across?: [number, number];
  /** How thick it is, and what it lies on. */
  thick: number;
  under?: (x: number, z: number) => number;
  /** Creases over the top, billows in the filling, and folds down the sides (cm). */
  crease: number;
  billow: number;
  fold: number;
  /** Sewn through in diamonds this big. */
  quilted?: number;
  /** Its start is a fold right round what is under it rather than an edge. */
  foldedEdge?: boolean;
  seed: number;
  step?: number;
}

export interface Draped {
  geometry: THREE.BufferGeometry;
  /** How far out from the mattress its surface is, on the plan: what the next layer lies on. */
  surface: (x: number, z: number) => number;
  /** Along its edges: the start, the end and the two sides. */
  hems: { start: THREE.Vector3[]; end: THREE.Vector3[]; left: THREE.Vector3[]; right: THREE.Vector3[] };
}

/** Close together near an edge, where the cloth curls over, and even in between. 0 to `len`. */
function rows(len: number, step: number, edge: number): number[] {
  const near = [0, 0.04, 0.14, 0.3, 0.52, 0.76, 1].map((f) => f * edge);
  const mid = Math.max(1, Math.round((len - 2 * edge) / step));
  return [...near, ...Array.from({ length: mid - 1 }, (_, i) => edge + ((i + 1) * (len - 2 * edge)) / mid), ...near.map((v) => len - v).reverse()];
}

export function drape(o: Drape): Draped {
  const { block: b, thick } = o;
  const side = sideOf(b, b.rail, o.hang, o.hemY);
  const end = sideOf(b, b.railFoot, o.hang, o.hemY);
  const inX = b.half - b.round;
  const inZ = b.foot - b.round;
  const [x0, x1] = o.across ?? [-inX - side.reach, inX + side.reach];
  const toZ = o.to ?? (() => inZ + side.reach);
  const [n1, n2, n3] = [noise(o.seed + 10), noise(o.seed + 11), noise(o.seed + 12)];
  const crease = creases(o.seed + 20);
  const under = o.under ?? (() => 0);

  /** Its own thickness on the flat, with every crease in it. */
  const body = (x: number, z: number) => {
    let up = thick;
    up += o.billow * (0.75 * n1(x / 38, z / 38) + 0.35 * n2(x / 17, z / 17));
    if (o.crease) up += o.crease * (crease(x, z) - 0.25);
    if (o.quilted) {
      const q = o.quilted;
      const near = (v: number) => Math.abs(v / q - Math.round(v / q)) * q;
      const d = Math.min(near((x + z) * Math.SQRT1_2), near((x - z) * Math.SQRT1_2));
      up += thick * (0.55 * Math.sqrt(clamp01(d / (q * 0.32))) - 0.45);
    }
    return Math.max(thick * 0.3, up);
  };
  /** Where a point of the flat cloth folds to: the nearest place on the mattress, how far past the edge, and which way. */
  const foldAt = (px: number, pz: number) => {
    const qx = Math.max(-inX, Math.min(inX, px));
    const qz = Math.min(inZ, pz);
    const ax = Math.abs(px - qx), az = pz - qz;
    const sx = Math.sign(px) || 1;
    let s = Math.max(ax, az);
    let theta = 0;
    if (ax > 0 && az > 0) {
      if (o.spin) {
        s = Math.min(side.reach * 1.12, Math.hypot(ax, az));
        theta = Math.atan2(az, ax);
      } else theta = ax > az ? (Math.PI / 4) * (az / ax) : Math.PI / 2 - (Math.PI / 4) * (ax / az);
    } else if (az > 0) theta = Math.PI / 2;
    const corner = Math.sin(2 * theta) ** 2;
    // a steady measure round the bed, so folds run on round the corners
    const round = sx * (az > 0 && ax <= 0 ? inZ + 26 + (inX - Math.abs(px)) : qz + theta * 16.5) + (sx < 0 ? 400 : 0);
    return { qx, qz, sx, s, theta, corner, round, down: smooth(0, 1, (s - side.arc * 0.7) / Math.max(4, side.reach - side.arc * 0.7)) };
  };
  const surface = (px: number, pz: number) => {
    const { down, round, corner } = foldAt(px, pz);
    let own = body(px, pz);
    if (down > 0) {
      const f = 0.62 * Math.sin(round / 2.9 + 2.2 * n1(round / 21, 1.7)) + 0.75 * n2(round / 9.5, 5.1) + 0.35 * n3(round / 4.4, 8.8);
      // less filling and more cloth lower down, where its weight pulls it straight
      own = own * (1 - 0.42 * down) + o.fold * down * (0.55 + f + 1.3 * corner);
      if (o.hang === "tucked") own = Math.max(1.1, own * (1 - 0.75 * down));
    }
    return under(px, pz) + Math.max(0.25, own);
  };

  const edge = Math.max(1.2, thick * 1.15);
  const startEdge = o.foldedEdge ? edge * 1.25 : edge;
  const step = o.step ?? 2;
  const us = rows(x1 - x0, step, edge);
  const lens = [-inX, 0, inX].map((x) => toZ(x) - o.from(x));
  const len = Math.max(8, lens.reduce((x, y) => x + y, 0) / 3);
  const vs = rows(len, step, Math.min(startEdge, len / 3)).map((v) => v / len);
  const nu = us.length, nv = vs.length;
  const pos = new Float32Array(nu * nv * 3);
  const uv = new Float32Array(nu * nv * 2);
  const spin = o.spin ? (o.spin.deg * Math.PI) / 180 : 0;
  const [cs, sn] = [Math.cos(spin), Math.sin(spin)];
  // the outside of a thick cover is a longer way round the edge than the mattress is: patterns keep their size there
  const wider = (b.round + surface((x0 + x1) / 2, (o.from(0) + toZ(0)) / 2)) / b.round;
  const laid = (v: number, flat: number) => {
    const past = Math.abs(v) - flat;
    return past <= 0 || o.spin ? v : Math.sign(v) * (flat + Math.min(past, side.arc) * wider + Math.max(0, past - side.arc));
  };
  const curl = (e: number, r: number) => (e >= r ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e / r) ** 2)));

  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const fx = us[i] + x0;
      const z0 = o.from(fx), z1 = toZ(fx);
      const fz = z0 + vs[j] * (z1 - z0);
      // how close to its own edges
      const eStart = fz - z0, eEnd = z1 - fz, eSide = Math.min(fx - x0, x1 - fx);
      let px = fx, pz = fz;
      if (o.spin) {
        const [dx, dz] = [fx - o.spin.x, fz - o.spin.z];
        px = o.spin.x + dx * cs - dz * sn;
        pz = o.spin.z + dx * sn + dz * cs;
      }
      const f = foldAt(px, pz);
      const dirX = Math.cos(f.theta) * f.sx, dirZ = Math.sin(f.theta);
      let s = f.s;
      // hems are never quite level, and the corners of a cover hang lowest
      if (s > side.arc && o.hang !== "tucked") s += (s - side.arc) * (0.07 * n3(f.round / 26, 3.3) + 0.1 * f.corner);
      const p1 = side.at(s), p2 = end.at(s);
      const [out, dy, nx, ny] = p1.map((v, n) => v + (p2[n] - v) * dirZ * dirZ);
      let off = surface(px, pz);
      // the filling thins out to the seam at the edges; a fold goes all the way round what is under it
      const flat = under(px, pz) + (o.hang === "tucked" ? 0.9 * f.down : 0) + 0.18;
      const closed = curl(eEnd, edge) * curl(eSide, edge);
      off = flat + (off - flat) * closed;
      const c0 = curl(eStart, startEdge);
      off = o.foldedEdge ? 0.15 + (off - 0.15) * c0 : flat + (off - flat) * c0;
      const h = out + nx * off;
      const k = j * nu + i;
      pos[k * 3] = f.qx + dirX * h;
      pos[k * 3 + 1] = b.top + dy + ny * off;
      pos[k * 3 + 2] = f.qz + dirZ * h;
      uv[k * 2] = laid(fx, inX);
      uv[k * 2 + 1] = -(fz > 0 ? laid(fz, inZ) : fz);
    }
  const index: number[] = [];
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) {
      const k = j * nu + i;
      index.push(k, k + nu, k + 1, k + 1, k + nu, k + nu + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const at = (i: number, j: number) => new THREE.Vector3().fromArray(pos, (j * nu + i) * 3);
  // just in from the edge, where a cord would be sewn
  const [i0, i1, j0, j1] = [2, nu - 3, 2, nv - 3];
  const alongX = (j: number) => Array.from({ length: i1 - i0 + 1 }, (_, n) => at(i0 + n, j));
  const alongZ = (i: number) => Array.from({ length: j1 - j0 + 1 }, (_, n) => at(i, j0 + n));
  return { geometry, surface, hems: { start: alongX(j0), end: alongX(j1), left: alongZ(i0), right: alongZ(i1) } };
}

/** A cord along a line. */
export function cord(line: THREE.Vector3[], r: number, closed = false): THREE.BufferGeometry {
  // a point every few centimetres is plenty
  const few = line.filter((_, i) => i % 2 === 0 || i === line.length - 1);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(few, closed, "centripetal"), few.length * 2, r, 6, closed);
}

/** Tassels hanging from a line, each a little bundle of threads. */
export function tassels(line: THREE.Vector3[], length: number, floorY: number): THREE.BufferGeometry | null {
  const curve = new THREE.CatmullRomCurve3(line, false, "centripetal");
  const n = Math.max(2, Math.round(curve.getLength() / 2.2));
  const parts: THREE.BufferGeometry[] = [];
  const r = mulberry32(77);
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    const l = Math.min(length * (0.9 + r() * 0.2), p.y - floorY);
    if (l < 1) continue;
    const g = new THREE.CylinderGeometry(0.3, 0.62, l, 5, 1);
    g.rotateZ((r() - 0.5) * 0.16).rotateX((r() - 0.5) * 0.16);
    g.translate(p.x, p.y - l / 2 + 0.4, p.z);
    parts.push(g);
  }
  return parts.length ? mergeGeometries(parts) : null;
}

/* --------------------------------- Pillows -------------------------------- */

export interface PillowShape {
  /** Across, from its top edge (-Z) to its bottom edge (+Z), and thickness. */
  w: number;
  l: number;
  t: number;
  edge: "plain" | "oxford" | "piped" | "frill";
  /** 0 pressed, 1 soft, 2 rumpled. */
  crease: number;
  /** Lying down: flatter underneath, and dented where a head goes. */
  lying?: boolean;
  seed: number;
}

/** A stuffed pillow lying in the XZ plane, centred: two panels sewn together, fullest in the middle, gathered at the seam. */
export function pillow({ w, l, t, edge, crease, lying, seed }: PillowShape): { geometry: THREE.BufferGeometry; seam: THREE.Vector3[] } {
  const border = edge === "oxford" ? 4.5 : edge === "frill" ? 5.5 : 0;
  const U = w / 2 - border, V = l / 2 - border, T = t / 2;
  const [n1, n2] = [noise(seed + 60), noise(seed + 61)];
  const folds = creases(seed + 62);
  // finer towards the seam, where the shape turns quickest
  const spread = (n: number) => Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * 2 - 1;
    return Math.sign(x) * (1 - Math.pow(1 - Math.abs(x), 1.45));
  });
  const as = spread(Math.max(18, Math.min(44, Math.round(w / 1.6))));
  const bs = spread(Math.max(16, Math.min(34, Math.round(l / 1.6))));
  /** Where the seam and the panels are on the plan: sides drawn in by the filling, corners left as little ears. */
  const plan = (a: number, b: number): [number, number] => [
    a * U * (1 - 0.045 * (1 - b * b) - 0.03 * smooth(0.8, 1, Math.abs(b)) + 0.012 * n1(b * 2.2 + 4, Math.sign(a) * 3)),
    b * V * (1 - 0.06 * (1 - a * a) - 0.04 * smooth(0.8, 1, Math.abs(a)) + 0.014 * n1(a * 2.6 + 9, Math.sign(b) * 5)),
  ];
  const full = (a: number, b: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 2.5)), 0.56) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(b), 2.3)), 0.56);
  const make = (side: 1 | -1) => {
    const nu = as.length, nv = bs.length;
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    for (const b of bs)
      for (const a of as) {
        const [x, z] = plan(a, b);
        const f = full(a, b);
        let y = T * f * (1 + 0.1 * n1(x / 19, z / 19 + side));
        // gathers: short creases running in from the seam, fading towards the middle
        const [da, db] = [(1 - Math.abs(a)) * U, (1 - Math.abs(b)) * V];
        const along = da < db ? z : x;
        const near = Math.min(da, db);
        const gather = Math.sin(along / 1.05 + 3.2 * n2(along / 8, near / 14 + side * 4)) * n2(along / 6 + 20, side * 7);
        const wide = 0.35 + 0.65 * smooth(0, 1.2, crease);
        y += 0.75 * wide * gather * smooth(0.2, 1.8, near) * (1 - smooth(4, 12, near));
        // creases pulled out of the corners, and over the middle
        const c = Math.abs(a * b) ** 1.3;
        y += 1.1 * wide * c * Math.sin((Math.abs(a) - Math.abs(b)) * 13 + 2 * n1(a * 2, b * 2 + side)) * smooth(0, 0.35, f);
        y += crease * 0.85 * (folds(x + side * 50, z) - 0.25) * smooth(0.15, 0.75, f);
        if (lying && side > 0) y -= t * 0.17 * Math.exp(-((x / (U * 0.5)) ** 2) - (((z - V * 0.08) / (V * 0.55)) ** 2));
        // the weight of it settles on what is underneath
        if (lying && side < 0) y = Math.min(y, T * 0.5 + 0.12 * y);
        // stood up, the filling sinks towards the bottom edge
        if (!lying) y *= 1 + 0.16 * b;
        pos.push(x, side * Math.max(0.12, y), z);
        uv.push(x, -z);
      }
    for (let j = 0; j < nv - 1; j++)
      for (let i = 0; i < nu - 1; i++) {
        const k = j * nu + i;
        if (side > 0) index.push(k, k + nu, k + 1, k + 1, k + nu, k + nu + 1);
        else index.push(k, k + 1, k + nu, k + 1, k + nu + 1, k + nu);
      }
    return shape(pos, uv, index);
  };
  const parts = [make(1), make(-1)];
  // round the seam once, corner to corner
  const ring: Array<[number, number]> = [];
  const steps = border ? 40 : 14;
  for (const [a0, b0, a1, b1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]])
    for (let i = 0; i < steps; i++) ring.push([a0 + ((a1 - a0) * i) / steps, b0 + ((b1 - b0) * i) / steps]);
  if (border) {
    const across = 5;
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    const n = ring.length;
    let run = 0;
    let last: [number, number] | null = null;
    for (let i = 0; i <= n; i++) {
      const [a, b] = ring[i % n];
      const [x, z] = plan(a, b);
      if (last) run += Math.hypot(x - last[0], z - last[1]);
      last = [x, z];
      // straight out from the sides, and mitred at the corners
      const m = Math.max(Math.abs(a), Math.abs(b));
      const gx = Math.abs(a) > 0.985 ? Math.sign(a) : (a / m) * Math.abs(a) ** 10;
      const gz = Math.abs(b) > 0.985 ? Math.sign(b) : (b / m) * Math.abs(b) ** 10;
      for (let k = 0; k <= across; k++) {
        const d = (k / across) * border;
        const wave = edge === "frill" ? Math.sin((run / 3.1) * Math.PI) * 1.25 + 0.5 * n2(run / 7, 2) : 0.5 * n1(run / 13, 6) + 0.22 * crease * n2(run / 5, 1);
        const sag = lying ? -1.7 * (d / border) ** 2 : 0;
        const y = wave * (k / across) ** 0.8 + sag;
        // sewn in one plane; a hair above the other side's
        pos.push(x + gx * d, i === n ? pos[k * 3 + 1] : y, z + gz * d);
        uv.push(x + gx * d, -(z + gz * d));
      }
    }
    const q = across + 1;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < across; k++) {
        const o = i * q + k;
        index.push(o, o + 1, o + q, o + 1, o + q + 1, o + q);
      }
    parts.push(shape(pos, uv, index));
  }
  const geometry = parts.length > 1 ? mergeGeometries(parts)! : parts[0];
  return { geometry, seam: ring.map(([a, b]) => plan(a, b)).map(([x, z]) => new THREE.Vector3(x, 0, z)) };
}

function shape(pos: number[], uv: number[], index: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A pleated skirt round three sides of a base, hanging from `y1` to `y0`. */
export function skirt(w: number, z0: number, z1: number, y0: number, y1: number): THREE.BufferGeometry {
  const r = 3;
  const line: Array<[number, number, number, number]> = [];
  const run = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.8));
    for (let i = 0; i < n; i++) line.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, nx, nz]);
  };
  const h = w / 2;
  const turn = (cx: number, cz: number, from: number) => {
    for (let i = 0; i < 6; i++) {
      const a = from + (i / 6) * (Math.PI / 2);
      line.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
  };
  run(h, z0, h, z1 - r, 1, 0);
  turn(h - r, z1 - r, 0);
  run(h - r, z1, -h + r, z1, 0, 1);
  turn(-h + r, z1 - r, Math.PI / 2);
  run(-h, z1 - r, -h, z0, -1, 0);
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const n = noise(5);
  const levels = 6;
  let s = 0;
  line.forEach(([x, z, nx, nz], i) => {
    if (i) s += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    for (let k = 0; k <= levels; k++) {
      const t = k / levels;
      const pleat = (0.3 + 0.7 * t) * (0.42 * Math.sin((s / 8.5) * Math.PI * 2 + 1.6 * n(s / 23, 1)) + 0.5 * n(s / 9, t * 0.6));
      const out = 0.15 + 0.35 * t + pleat * 0.8;
      pos.push(x + nx * out, y1 + (y0 - y1) * t, z + nz * out);
      uv.push(s * 1.25, y1 + (y0 - y1) * t);
    }
  });
  const q = levels + 1;
  for (let i = 0; i < line.length - 1; i++)
    for (let k = 0; k < levels; k++) {
      const o = i * q + k;
      index.push(o, o + q, o + 1, o + 1, o + q, o + q + 1);
    }
  return shape(pos, uv, index);
}
