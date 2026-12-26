"use client";

import * as THREE from "three";
import type { FurniturePlacement, KitchenDesign, TapStyle } from "@/lib/types";
import { TAP_DECK } from "@/lib/furniture/kitchenware";
import { dressKit, loft, placeAt, slab, type DressKit, type DressMat, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, bottle, pick, tube } from "../household/parts";

/**
 * Kitchen appliances in particular designs (lib/furniture/kitchenware.ts): one recipe each, filling
 * w x d x h (cm), front to +Z, base on y = 0. A sink's base is the worktop's surface: set into one,
 * its bowl goes down below y = 0; standing on anything else it is a shallow dish.
 */
interface Dim {
  w: number;
  d: number;
  h: number;
  tap: TapStyle;
  /** The sink is set into a worktop. */
  set: boolean;
  /** The main colour, for bowls: they are shaded, which the piece's own material can't be. */
  color: string;
}
type Recipe = (k: DressKit, s: Dim) => void;

const IRON = "#232426";
const GLASS = "#15181b";

/* ----------------------------------- Parts ---------------------------------- */

/** A knob on a front that faces +Z. */
function knob(k: DressKit, x: number, y: number, z: number, r = 1.8, mat: DressMat = "metal") {
  k.rod("shiny", STEEL, [x, y, z], [x, y, z + 0.5], r * 1.25, r * 1.25, 20);
  k.rod(mat, C, [x, y, z + 0.4], [x, y, z + 2.4], r, r * 0.86, 20);
  k.box("cloth", "#f4f2ec", x - 0.15, x + 0.15, y + r * 0.2, y + r * 0.8, z + 2.38, z + 2.46);
}

/** A bar handle along X on two posts. */
function barHandle(k: DressKit, x0: number, x1: number, y: number, z: number, r = 0.9, out = 4, mat: DressMat = "metal") {
  k.rod(mat, C, [x0, y, z + out], [x1, y, z + out], r, r, 14);
  for (const x of [x0 + 2.5, x1 - 2.5]) k.rod(mat, C, [x, y, z], [x, y, z + out], r * 0.75, r * 0.75, 10);
}

/** The same, upright. */
function upHandle(k: DressKit, x: number, y0: number, y1: number, z: number, r = 0.9, out = 4) {
  k.rod("metal", C, [x, y0, z + out], [x, y1, z + out], r, r, 14);
  for (const y of [y0 + 3, y1 - 3]) k.rod("metal", C, [x, y, z], [x, y, z + out], r * 0.75, r * 0.75, 10);
}

/** A gas burner on y, its cap r across. */
function burner(k: DressKit, x: number, y: number, z: number, r: number) {
  k.drum("shiny", "#9b9ea1", [x, y, z], r * 1.15, 0.8, 24, r);
  k.drum("leather", IRON, [x, y + 0.8, z], r, 1, 24, r * 0.94);
  if (r > 4) k.ring("leather", IRON, [x, y + 1.1, z], r * 1.25, 0.45, { rot: [Math.PI / 2, 0, 0], seg: 26, tubeSeg: 6 });
}

/** Cast iron pan supports over one or two burners: a frame on feet, with fingers in towards each burner. */
function grate(k: DressKit, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, zs: number[]) {
  const t = 0.55;
  const bar = (a: V3, b: V3) => k.beam("leather", IRON, a, b, t * 2, t * 2);
  const y = y1 - t;
  for (const z of [z0, z1]) bar([x0, y, z], [x1, y, z]);
  for (const x of [x0, x1]) bar([x, y, z0], [x, y, z1]);
  for (const x of [x0, x1]) for (const z of [z0, z1]) k.box("leather", IRON, x - t, x + t, y0, y1, z - t, z + t);
  const cx = (x0 + x1) / 2;
  zs.forEach((z, i) => {
    const near = i === 0 ? z0 : (zs[i - 1] + z) / 2;
    const far = i === zs.length - 1 ? z1 : (z + zs[i + 1]) / 2;
    if (i > 0) bar([x0, y, near], [x1, y, near]);
    const gap = 2.2;
    bar([x0, y, z], [cx - gap, y, z]);
    bar([cx + gap, y, z], [x1, y, z]);
    bar([cx, y, near], [cx, y, z - gap]);
    bar([cx, y, z + gap], [cx, y, far]);
  });
}

/** An oven door: enamel or steel round a window, its handle across the top. */
function ovenDoor(k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number, o: { mat?: DressMat; window?: boolean; handle?: DressMat; arch?: boolean } = {}) {
  const w = x1 - x0;
  const h = y1 - y0;
  k.pad(o.mat ?? "main", C, x0 + 0.3, x1 - 0.3, y0 + 0.3, y1 - 0.3, z, z + 2.4, 0.9);
  if (o.window !== false) {
    const [a, b, lo, hi] = [x0 + w * 0.17, x1 - w * 0.17, y0 + h * 0.2, y1 - h * 0.3];
    k.box("shiny", STEEL, a - 0.8, b + 0.8, lo - 0.8, hi + 0.8, z + 2.3, z + 2.5);
    k.box("shiny", GLASS, a, b, lo, hi, z + 2.4, z + 2.62);
  }
  barHandle(k, x0 + w * 0.12, x1 - w * 0.12, y1 - Math.min(7, h * 0.16), z + 2.3, 0.9, 3.4, o.handle ?? "metal");
}

/** A flat ring drawn on a glass hob. */
function zone(k: DressKit, x: number, y: number, z: number, r: number) {
  const g = new THREE.RingGeometry(r - 0.3, r, 44);
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  k.add("accent", C, g);
}

/* ----------------------------------- Taps ----------------------------------- */

/** A tap standing at (x, 0, z), its spout reaching `reach` forwards; its top at h. */
function tapAt(k: DressKit, style: TapStyle, x: number, z: number, h: number, reach: number) {
  const bend = (y0: number, r: number, drop: number): V3[] => {
    const pts: V3[] = [[x, 1, z], [x, y0 * 0.5, z], [x, y0, z]];
    for (let i = 1; i <= 8; i++) {
      const a = Math.PI - (i / 8) * Math.PI;
      pts.push([x, y0 + Math.sin(a) * r, z + reach / 2 + (Math.cos(a) * reach) / 2]);
    }
    pts.push([x, y0 - drop, z + reach]);
    return pts;
  };
  if (style === "square") {
    k.pad("metal", C, x - 2.4, x + 2.4, 0, 1, z - 2.4, z + 2.4, 0.3);
    k.box("metal", C, x - 1.3, x + 1.3, 0.8, h, z - 1.3, z + 1.3);
    k.box("metal", C, x - 1.3, x + 1.3, h - 2.2, h, z, z + reach + 1.3);
    k.box("metal", C, x - 1.1, x + 1.1, h - 4, h - 2, z + reach - 1.1, z + reach + 1.1);
    k.box("metal", C, x + 1.2, x + 7.4, h * 0.3, h * 0.3 + 0.9, z - 0.8, z + 0.8);
    return;
  }
  if (style === "bridge") {
    const half = 9;
    for (const s of [-1, 1]) {
      k.turned("metal", C, [x + s * half, 0, z], [[0, 0], [2.6, 0], [2.6, 0.7], [1.3, 1.6], [1.1, h * 0.26], [1.7, h * 0.3], [1.7, h * 0.34], [0, h * 0.36]], 20);
      // a cross-head handle with a white button
      k.rod("metal", C, [x + s * half - 3.4, h * 0.41, z], [x + s * half + 3.4, h * 0.41, z], 0.65, 0.65, 10);
      k.rod("metal", C, [x + s * half, h * 0.41, z - 3.4], [x + s * half, h * 0.41, z + 3.4], 0.65, 0.65, 10);
      for (const [a, b] of [[-3.4, 0], [3.4, 0], [0, -3.4], [0, 3.4]]) k.ball("metal", C, [x + s * half + a, h * 0.41, z + b], 0.95, 8);
      k.drum("metal", C, [x + s * half, h * 0.34, z], 1.2, h * 0.09, 16);
      k.drum("cloth", "#fbfaf6", [x + s * half, h * 0.43, z], 0.9, 0.35, 14);
    }
    k.rod("metal", C, [x - half, h * 0.2, z], [x + half, h * 0.2, z], 1.05, 1.05, 16);
    k.turned("metal", C, [x, h * 0.16, z], [[0, 0], [1.7, 0.4], [1.7, h * 0.09], [1.1, h * 0.12], [0, h * 0.12]], 18);
    const r = Math.min(h * 0.26, reach * 0.62);
    tube(k, "metal", C, bend(h - r - 0.9, r, h * 0.05), 1, { seg: 44 });
    return;
  }
  k.turned("metal", C, [x, 0, z], [[0, 0], [2.8, 0], [2.8, 0.8], [1.9, 1.4], [1.9, h * 0.24], [1.3, h * 0.27], [0, h * 0.27]], 24);
  k.rod("metal", C, [x + 1.6, h * 0.17, z], [x + 7.4, h * 0.25, z], 0.6, 0.45, 10);
  const r = Math.min(h * 0.28, reach * 0.62);
  if (style === "pullOut") {
    // a spring round the hose, and an arm that holds the spray
    const path = bend(h - r - 1.6, r, 1);
    tube(k, "metal", C, path, 0.8, { seg: 44 });
    const curve = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q)));
    const n = 34;
    for (let i = 0; i <= n; i++) {
      const t = 0.26 + (i / n) * 0.7;
      const a = curve.getPointAt(t);
      const dir = curve.getTangentAt(t);
      const g = new THREE.TorusGeometry(1.35, 0.26, 5, 14);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
      g.translate(a.x, a.y, a.z);
      k.add("metal", C, g);
    }
    const end = path[path.length - 1];
    k.rod("metal", C, [x, end[1], end[2]], [x, end[1] - h * 0.2, end[2]], 1.3, 1.8, 18);
    k.rod("cloth", BLACK, [x, end[1] - h * 0.2, end[2]], [x, end[1] - h * 0.215, end[2]], 1.6, 1.6, 18);
    k.rod("metal", C, [x, end[1] - h * 0.06, z], [x, end[1] - h * 0.06, end[2]], 0.6, 0.6, 10);
    return;
  }
  tube(k, "metal", C, bend(h - r - 1, r, h * 0.08), 1.05, { seg: 44 });
  const end = h - r - 1 - h * 0.08;
  k.rod("shiny", "#8d9094", [x, end, z + reach], [x, end - 0.8, z + reach], 1.15, 1.15, 14);
}

/* ----------------------------------- Bowls ---------------------------------- */

const DEPTH = 3.9;

/** Points round a rectangle with rounded corners, `n` to a corner. */
function roundRect(x0: number, x1: number, z0: number, z1: number, r: number, n = 6): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [cx, cz, a0] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]] as const)
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + i / n) * Math.PI) / 2;
      out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  return out;
}

interface Hole {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  r: number;
}

/** A bowl from its rim down to `floor`: walls that slope in a little and grow darker, a base, and the waste. */
function bowl(k: DressKit, color: string, h: Hole, rim: number, floor: number) {
  const top = roundRect(h.x0, h.x1, h.z0, h.z1, h.r);
  const inset = 1.4;
  const low = roundRect(h.x0 + inset, h.x1 - inset, h.z0 + inset, h.z1 - inset, Math.max(1, h.r - 0.4));
  const pos: number[] = [];
  const col: number[] = [];
  const tint = new THREE.Color(color);
  const put = (p: [number, number], y: number, shade: number) => {
    pos.push(p[0], y, p[1]);
    col.push(tint.r * shade, tint.g * shade, tint.b * shade);
  };
  const [LIP, WALL, BASE] = [0.94, 0.5, 0.62];
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length;
    for (const q of [top[i], top[j]]) put(q, rim, LIP);
    put(low[j], floor, WALL);
    put(top[i], rim, LIP);
    for (const q of [low[j], low[i]]) put(q, floor, WALL);
  }
  const mid: [number, number] = [(h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2];
  for (let i = 0; i < low.length; i++) {
    put(mid, floor, BASE);
    for (const q of [low[i], low[(i + 1) % low.length]]) put(q, floor, WALL);
  }
  // seen from inside: every triangle is wound to face the middle of the bowl
  const g = new THREE.BufferGeometry();
  const c = new THREE.Vector3(mid[0], Math.max(rim, floor) + 30, mid[1]);
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let t = 0; t < pos.length; t += 9) {
    v.forEach((q, i) => q.fromArray(pos, t + i * 3));
    const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
    if (n.dot(c.clone().sub(v[0])) < 0) for (let i = 0; i < 3; i++) [pos[t + 3 + i], pos[t + 6 + i], col[t + 3 + i], col[t + 6 + i]] = [pos[t + 6 + i], pos[t + 3 + i], col[t + 6 + i], col[t + 3 + i]];
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  k.add("leather", C, g);
  k.drum("shiny", "#aeb2b5", [mid[0], floor, mid[1]], 4, 0.15, 24);
  k.drum("cloth", "#3a3c3f", [mid[0], floor + 0.1, mid[1]], 2.4, 0.12, 20);
}

/** A flat plate from y0 to y1 with holes in it. */
function plate(k: DressKit, mat: DressMat, out: Array<[number, number]>, holes: Array<Array<[number, number]>>, y0: number, y1: number) {
  const s = new THREE.Shape(out.map(([x, z]) => new THREE.Vector2(x, -z)));
  s.holes = holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  k.add(mat, C, g);
}
const ringOf = (h: Hole) => roundRect(h.x0, h.x1, h.z0, h.z1, h.r);

/** A sink that drops into the worktop: a rim round its bowls, and a ribbed drainer if there is room left for one. */
function insetSink(k: DressKit, s: Dim, bowls: Hole[], corner: number, drain?: [number, number]) {
  const up = s.set ? 0.5 : 4.2;
  const floor = s.set ? up - DEPTH - 0.4 : 0.3;
  plate(k, "main", roundRect(-s.w / 2, s.w / 2, -s.d / 2, s.d / 2, corner), bowls.map(ringOf), s.set ? -0.2 : 0, up);
  for (const b of bowls) bowl(k, s.color, b, up, floor);
  if (drain) for (let i = 0; i < 9; i++) {
    const x = drain[0] + ((i + 0.5) * (drain[1] - drain[0])) / 9;
    k.pad("main", C, x - 0.55, x + 0.55, up - 0.2, up + 0.35, -s.d / 2 + TAP_DECK - 2, s.d / 2 - 5, 0.25);
  }
  return up;
}

/** Belfast: thick ceramic walls that stand proud at the front, where the cupboard door would be. */
function belfast(k: DressKit, s: Dim, n: number) {
  const { w, d, h } = s;
  const lift = s.set ? 0 : 22;
  const rim = 0.8 + lift;
  const z0 = -d / 2 + TAP_DECK;
  const z1 = d / 2;
  const wall = 2.6;
  const each = (w - wall * (n + 1)) / n;
  const holes = Array.from({ length: n }, (_, i): Hole => ({ x0: -w / 2 + wall + i * (each + wall), x1: -w / 2 + wall + i * (each + wall) + each, z0: z0 + wall, z1: z1 - wall, r: 3 }));
  plate(k, "main", roundRect(-w / 2, w / 2, z0, z1, 1.4, 4), holes.map(ringOf), rim - 5, rim);
  for (const b of holes) bowl(k, s.color, b, rim, rim - (s.set ? 4.7 : 18));
  // the front, and the rest of the body when it can be seen
  k.pad("main", C, -w / 2, w / 2, rim - 22.8, rim - 0.4, s.set ? z1 - 5 : z0, z1, 1.4);
  const t = dressKit(1);
  tapAt(t, s.tap, 0, -d / 2 + 5, h - 0.2, Math.min(20, d * 0.32));
  k.absorb(t, placeAt(0, lift, 0));
}

/* ---------------------------------- Recipes --------------------------------- */

/** Bottles lying on wine cooler shelves, their necks to the front. */
function wineShelves(k: DressKit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const rows = Math.max(3, Math.round((y1 - y0) / 13));
  const step = (y1 - y0) / rows;
  const n = Math.max(3, Math.floor((x1 - x0) / 9));
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * step;
    k.box("cloth", "#b58d62", x0, x1, y + 0.4, y + 2, z1 - 2.6, z1 - 1);
    for (let c = 0; c < n; c++) {
      const b = dressKit(1);
      bottle(b, [0, 0, 0], Math.min(31, z1 - z0 - 3), pick(["#22301f", "#3a4a2a", "#4b1f26", "#6a5a2a"], r * 3 + c), "#efe6d6", pick(["#7d2f35", "#c9a24a", "#26241f", "#2f4858"], r + c * 2));
      k.absorb(b, new THREE.Matrix4().makeTranslation(x0 + ((c + 0.5) * (x1 - x0)) / n, y + 6, z1 - 3 - Math.min(31, z1 - z0 - 3)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    }
  }
}

function wine(k: DressKit, { w, d, h }: Dim) {
  const z = d / 2 - 5;
  const foot = 8;
  // a hollow case, a lit back, and a glass door in a frame
  k.box("main", C, -w / 2, w / 2, 0, h, -d / 2, -d / 2 + 3);
  for (const s of [-1, 1]) k.box("main", C, s < 0 ? -w / 2 : w / 2 - 3, s < 0 ? -w / 2 + 3 : w / 2, 0, h, -d / 2, z);
  k.box("main", C, -w / 2, w / 2, h - 4, h, -d / 2, z);
  k.box("main", C, -w / 2, w / 2, 0, foot, -d / 2, z);
  k.box("glow", C, -w / 2 + 4, w / 2 - 4, h - 4.6, h - 4, z - 5, z - 3);
  wineShelves(k, -w / 2 + 3.5, w / 2 - 3.5, foot, h - 7, -d / 2 + 4, z - 2);
  const f = 4;
  for (const s of [-1, 1]) k.box("metal", C, s < 0 ? -w / 2 : w / 2 - f, s < 0 ? -w / 2 + f : w / 2, foot, h, z + 0.4, d / 2 - 2.6);
  for (const y of [foot, h - f]) k.box("metal", C, -w / 2, w / 2, y, y + f, z + 0.4, d / 2 - 2.6);
  k.box("glass", "#4a5558", -w / 2 + f, w / 2 - f, foot + f, h - f, z + 1, z + 1.6);
  k.rod("metal", C, [w / 2 - 2.4, h * 0.36, d / 2 - 0.8], [w / 2 - 2.4, h * 0.74, d / 2 - 0.8], 0.8);
  for (const y of [h * 0.38, h * 0.72]) k.rod("metal", C, [w / 2 - 2.4, y, d / 2 - 3], [w / 2 - 2.4, y, d / 2 - 0.8], 0.6);
  for (let i = 0; i < 7; i++) k.box("cloth", BLACK, -w * 0.4, w * 0.4, 1.4 + i * 0.85, 1.8 + i * 0.85, z, z + 0.3);
}

/** A flat hob of black glass with its zones drawn on. */
function glassHob(k: DressKit, { w, d, h }: Dim, zones: Array<[number, number, number]>) {
  k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2, 0.35);
  for (const [x, z, r] of zones) {
    zone(k, x, h + 0.03, z, r);
    for (const a of [0, Math.PI / 2]) k.box("accent", C, x - (a ? 0.12 : 1.2), x + (a ? 0.12 : 1.2), h, h + 0.03, z - (a ? 1.2 : 0.12), z + (a ? 1.2 : 0.12));
  }
}

function gas(k: DressKit, { w, d, h }: Dim, cols: Array<{ x: number; half: number; zs: number[]; r: number[] }>) {
  k.pad("main", C, -w / 2, w / 2, 0, 1.4, -d / 2, d / 2, 0.6);
  for (const c of cols) {
    c.zs.forEach((z, i) => burner(k, c.x, 1.3, z, c.r[i]));
    grate(k, c.x - c.half, c.x + c.half, -d / 2 + 3, d / 2 - 10, 1.2, h, c.zs);
  }
}
const topKnobs = (k: DressKit, xs: number[], z: number) => {
  for (const x of xs) {
    k.drum("accent", C, [x, 1.3, z], 1.9, 2.2, 20, 1.6);
    k.box("cloth", "#f4f2ec", x - 0.15, x + 0.15, 3.5, 3.56, z - 1.4, z - 0.4);
  }
};

/** A steel or glass-topped cooker's hob, on a plate at y. */
function cookerGas(k: DressKit, w: number, d: number, y: number, top: number, cols: number) {
  const step = (w - 6) / cols;
  for (let c = 0; c < cols; c++) {
    const x = -w / 2 + 3 + (c + 0.5) * step;
    const wok = cols % 2 === 1 && c === (cols - 1) / 2 && w < 100;
    const zs = wok ? [0] : [-d * 0.21, d * 0.2];
    zs.forEach((z, i) => burner(k, x, y, z, wok ? 6.4 : [4.4, 3.2][(i + c) % 2]));
    grate(k, x - step / 2 + 0.8, x + step / 2 - 0.8, -d / 2 + 4, d / 2 - 4, y, top, zs);
  }
}

const RECIPES: Record<KitchenDesign, Recipe> = {
  rangeClassic(k, { w, d, h }) {
    const z = d / 2 - 8;
    const plinth = 9;
    const deck = h - 5;
    k.box("cloth", BLACK, -w / 2 + 3, w / 2 - 3, 0, plinth, -d / 2, z - 5);
    for (const s of [-1, 1]) k.rod("metal", C, [s * (w / 2 - 6), 0, z - 3], [s * (w / 2 - 6), plinth, z - 3], 2, 2.6, 16);
    k.box("main", C, -w / 2, w / 2, plinth, deck - 1, -d / 2, z);
    k.box("cloth", IRON, -w / 2, w / 2, deck - 1, deck, -d / 2, z + 2);
    cookerGas(k, w, d - 6, deck, h, 3);
    // the control panel, with a rail in front of it
    const py = deck - 13;
    k.pad("main", C, -w / 2, w / 2, py, deck - 1, z - 1, z + 2, 0.8);
    for (let i = 0; i < 9; i++) knob(k, -w * 0.42 + (i * w * 0.84) / 8, py + 5.6, z + 2, 1.7);
    k.rod("metal", C, [-w / 2 + 1, deck - 1.4, d / 2 - 1.2], [w / 2 - 1, deck - 1.4, d / 2 - 1.2], 1.1, 1.1, 16);
    for (const x of [-w / 2 + 3, 0, w / 2 - 3]) k.rod("metal", C, [x, deck - 1.4, z + 1], [x, deck - 1.4, d / 2 - 1.2], 0.8);
    // grill over a drawer on the left, the main oven in the middle, a tall slow oven on the right
    const [a, b] = [-w * 0.17, w * 0.23];
    ovenDoor(k, -w / 2 + 1, a, plinth + 30, py - 1, z);
    ovenDoor(k, -w / 2 + 1, a, plinth + 1, plinth + 30, z, { window: false });
    ovenDoor(k, a, b, plinth + 1, py - 1, z);
    ovenDoor(k, b, w / 2 - 1, plinth + 1, py - 1, z, { window: false });
  },

  rangeSteel(k, { w, d, h }) {
    const z = d / 2 - 6.5;
    const plinth = 12;
    const deck = h - 5;
    k.box("cloth", BLACK, -w / 2 + 4, w / 2 - 4, 0, plinth, -d / 2, z - 6);
    for (const s of [-1, 1]) k.rod("shiny", STEEL, [s * (w / 2 - 5), 0, z - 4], [s * (w / 2 - 5), plinth, z - 4], 2, 2, 16);
    k.box("main", C, -w / 2, w / 2, plinth, deck, -d / 2, z);
    k.pad("main", C, -w / 2, w / 2, deck - 2, deck, -d / 2, z + 2, 0.7);
    cookerGas(k, w, d - 5, deck, h, 3);
    const py = deck - 13;
    k.pad("main", C, -w / 2, w / 2, py, deck - 1.6, z - 1, z + 1.4, 0.6);
    for (let i = 0; i < 7; i++) if (i !== 3) knob(k, -w * 0.41 + (i * w * 0.82) / 6, py + 5.6, z + 1.4, 2.1, "accent");
    k.box("shiny", GLASS, -7, 7, py + 3.2, py + 8.2, z + 1.35, z + 1.6);
    k.box("glow", C, -3, 3, py + 5, py + 6.4, z + 1.55, z + 1.7);
    ovenDoor(k, -w / 2, w / 2, plinth + 13, py - 0.6, z, { handle: "metal" });
    k.pad("main", C, -w / 2 + 0.3, w / 2 - 0.3, plinth, plinth + 12.6, z, z + 2.2, 0.7);
  },

  heatStore(k, { w, d, h }) {
    const z = d / 2 - 6;
    const deck = h - 9;
    k.box("cloth", BLACK, -w / 2 + 2, w / 2 - 2, 0, 9, -d / 2, z - 4);
    k.pad("main", C, -w / 2, w / 2, 8, deck, -d / 2, z, 1.6);
    k.pad("main", C, -w / 2, w / 2, deck - 3, deck + 1, -d / 2, z + 2.4, 1.4);
    // the hotplates under their domed lids
    for (const s of [-1, 1]) {
      const x = s * w * 0.225;
      const r = Math.min(w * 0.205, d * 0.36);
      k.drum("leather", IRON, [x, deck + 0.9, -d * 0.08], r * 1.02, 1.2, 40);
      k.ball("metal", C, [x, deck + 2, -d * 0.08], [r, h - deck - 2.4, r], 36, { half: true });
      k.ring("metal", C, [x, deck + 2.2, -d * 0.08], r, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 40, tubeSeg: 6 });
      tube(k, "shiny", STEEL, [[x - 5, deck + 4, -d * 0.08 + r * 0.92], [x - 5, deck + 5, -d * 0.08 + r + 3], [x + 5, deck + 5, -d * 0.08 + r + 3], [x + 5, deck + 4, -d * 0.08 + r * 0.92]], 0.7);
    }
    // four doors, round-cornered, each with a coiled handle, and a badge in the middle
    const doors: Array<[number, number, number, number]> = [];
    const [cols, y0, ym, y1] = [[-w / 2 + 4, -2, 2, w / 2 - 4], 13, 13 + (deck - 20) * 0.5, deck - 7];
    doors.push([cols[0], cols[1], ym + 1.5, y1], [cols[2], cols[3], ym + 1.5, y1], [cols[0], cols[1], y0, ym - 1.5], [cols[2], cols[3], y0, ym - 1.5]);
    for (const [a, b, lo, hi] of doors) {
      k.pad("main", C, a, b, lo, hi, z - 1, z + 3, 2.6);
      k.pad("main", C, a + 3, b - 3, lo + 3, hi - 3, z + 1, z + 3.7, 1.8);
      const hx = a < 0 && b < 0 ? b - 6 : a + 6;
      k.rod("metal", C, [hx, (lo + hi) / 2 - 5, z + 5.4], [hx, (lo + hi) / 2 + 5, z + 5.4], 0.9);
      for (let i = 0; i < 7; i++) k.ring("shiny", STEEL, [hx, (lo + hi) / 2 - 3.6 + i * 1.2, z + 5.4], 1.1, 0.3, { rot: [Math.PI / 2, 0, 0], seg: 14, tubeSeg: 5 });
      for (const q of [-5, 5]) k.rod("metal", C, [hx, (lo + hi) / 2 + q, z + 3], [hx, (lo + hi) / 2 + q, z + 5.6], 0.7);
    }
    k.pad("accent", C, -5, 5, deck - 6.2, deck - 4, z - 0.4, z + 0.8, 0.5);
    k.rod("metal", C, [-w / 2 + 1, deck - 1, d / 2 - 1.1], [w / 2 - 1, deck - 1, d / 2 - 1.1], 1.1, 1.1, 16);
    for (const x of [-w / 2 + 3, w / 2 - 3]) k.rod("metal", C, [x, deck - 1, z + 1], [x, deck - 1, d / 2 - 1.1], 0.8);
  },

  cookerSlim(k, { w, d, h }) {
    const z = d / 2 - 6;
    k.box("cloth", BLACK, -w / 2 + 2, w / 2 - 2, 0, 7, -d / 2, z - 4);
    k.box("main", C, -w / 2, w / 2, 6, h - 1.2, -d / 2, z);
    k.pad("shiny", GLASS, -w / 2, w / 2, h - 1.4, h - 0.04, -d / 2, z + 2, 0.5);
    for (const [x, q, r] of [[-w * 0.23, -d * 0.2, 7.4], [w * 0.23, -d * 0.2, 9.4], [-w * 0.23, d * 0.15, 9.4], [w * 0.23, d * 0.15, 7.4]] as const) {
      const g = new THREE.RingGeometry(r - 0.35, r, 40);
      g.rotateX(-Math.PI / 2);
      g.translate(x, h, q);
      k.add("cloth", "#9a9ea1", g);
    }
    const py = h - 12.6;
    k.pad("main", C, -w / 2, w / 2, py, h - 1.4, z - 1, z + 1.6, 0.6);
    for (const i of [0, 1, 2, 4, 5, 6]) knob(k, -w * 0.4 + (i * w * 0.8) / 6, py + 5.4, z + 1.6, 1.7, "accent");
    k.box("shiny", GLASS, -4, 4, py + 3.4, py + 7.6, z + 1.55, z + 1.8);
    ovenDoor(k, -w / 2, w / 2, py - 25, py - 0.5, z, { handle: "accent" });
    ovenDoor(k, -w / 2, w / 2, 7, py - 25.4, z, { handle: "accent" });
  },

  gasHob(k, s) {
    const { w, d } = s;
    const x = w * 0.245;
    gas(k, s, [{ x: -x, half: w * 0.215, zs: [-d * 0.25, d * 0.1], r: [3.2, 4.4] }, { x, half: w * 0.215, zs: [-d * 0.25, d * 0.1], r: [4.4, 2.6] }]);
    topKnobs(k, [-10.5, -3.5, 3.5, 10.5], d / 2 - 5);
  },

  gasWide(k, s) {
    const { w, d } = s;
    const x = w * 0.325;
    gas(k, s, [{ x: -x, half: w * 0.142, zs: [-d * 0.25, d * 0.1], r: [3.2, 4.2] }, { x: 0, half: w * 0.155, zs: [-d * 0.07], r: [6.6] }, { x, half: w * 0.142, zs: [-d * 0.25, d * 0.1], r: [4.2, 2.6] }]);
    topKnobs(k, [-14, -7, 0, 7, 14], d / 2 - 5);
  },

  ventedHob(k, s) {
    const { w, d, h } = s;
    glassHob(k, s, [[-w * 0.32, -d * 0.22, 9], [-w * 0.32, d * 0.18, 9], [w * 0.32, -d * 0.22, 9], [w * 0.32, d * 0.18, 9]]);
    k.box("cloth", "#0b0c0d", -5.4, 5.4, h - 0.1, h + 0.04, -d * 0.36, d * 0.24);
    for (let i = 0; i < 6; i++) k.box("accent", C, -4.6 + i * 1.7, -3.9 + i * 1.7, h, h + 0.2, -d * 0.35, d * 0.23);
    for (let i = 0; i < 6; i++) k.box("accent", C, -11 + i * 4.2, -9.4 + i * 4.2, h, h + 0.03, d * 0.4, d * 0.42);
  },

  dominoHob(k, s) {
    const { d, w, h } = s;
    glassHob(k, s, [[0, -d * 0.24, Math.min(8, w * 0.29)], [0, d * 0.13, Math.min(10.5, w * 0.37)]]);
    for (let i = 0; i < 4; i++) k.box("accent", C, -7 + i * 4.2, -5.4 + i * 4.2, h, h + 0.03, d * 0.42, d * 0.44);
  },

  mantelHood(k, { w, d, h }) {
    const shelf = 13;
    const b = -d / 2;
    // the skirt, open underneath, with a wooden shelf along its top; then plaster narrowing to the ceiling
    k.box("main", C, -w / 2 + 3, w / 2 - 3, 3, shelf, b, d / 2 - 3);
    k.box("main", C, -w / 2 + 1.5, w / 2 - 1.5, 0, 3, b, d / 2 - 1.5);
    k.box("shiny", "#8d9094", -w / 2 + 12, w / 2 - 12, -0.1, 0.2, b + 8, d / 2 - 10);
    for (const s of [-1, 1]) k.box("glow", C, s * w * 0.22 - 5, s * w * 0.22 + 5, -0.2, 0.1, d / 2 - 9, d / 2 - 7);
    k.box("main", C, -w / 2 + 1.5, w / 2 - 1.5, shelf - 2, shelf, b, d / 2 - 1.5);
    k.pad("accent", C, -w / 2, w / 2, shelf, shelf + 3, b, d / 2, 0.6);
    const top = w * 0.35;
    const zt = b + d * 0.62;
    const g = new THREE.BufferGeometry();
    const [x0, y0, z0] = [w / 2 - 6, shelf + 3, d / 2 - 6];
    const pts: V3[] = [[-x0, y0, b], [x0, y0, b], [x0, y0, z0], [-x0, y0, z0], [-top, h, b], [top, h, b], [top, h, zt], [-top, h, zt]];
    const quads = [[3, 2, 6, 7], [2, 1, 5, 6], [0, 3, 7, 4], [1, 0, 4, 5], [7, 6, 5, 4]];
    g.setAttribute("position", new THREE.Float32BufferAttribute(quads.flatMap(([a, q, c, e]) => [a, q, c, a, c, e].flatMap((i) => pts[i])), 3));
    g.computeVertexNormals();
    k.add("main", C, g);
  },

  angledHood(k, { w, d, h }) {
    const b = -d / 2;
    const tall = Math.min(46, h * 0.6);
    // a tilted sheet of glass in front of a steel box
    slab(k, "main", C, [[-w / 2, 0], [w / 2, 0], [w / 2, tall + 4], [-w / 2, tall + 4]], 1.2, new THREE.Matrix4().makeTranslation(0, 0, d / 2 - 1.2).multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(d - 17, tall))), 0.3);
    slab(k, "accent", C, [[0, 0], [d - 4, 1.4], [13, tall], [0, tall]].map(([z, y]) => [-z, y] as [number, number]), w * 0.86, placeAt(-w * 0.43, 0, b, Math.PI / 2));
    k.box("accent", C, -14, 14, tall * 0.9, h, b, b + 15);
    const lean = Math.atan2(d - 17, tall);
    const on = (t: number, out: number): [number, number] => [t * Math.cos(lean) + out * Math.sin(lean), d / 2 - 1.2 - t * Math.sin(lean) + out * Math.cos(lean)];
    for (let i = 0; i < 5; i++) {
      const [y, z] = on(tall * 0.42, 1.25);
      k.ball("glow", C, [-7 + i * 3.5, y, z], [0.6, 0.6, 0.2], 8);
    }
    const [y, z] = on(6, 1.25);
    k.box("shiny", STEEL, -w * 0.42, w * 0.42, y - 0.3, y + 0.3, z - 0.1, z + 0.15);
  },

  curvedHood(k, { w, d, h }) {
    const b = -d / 2;
    k.pad("main", C, -w * 0.32, w * 0.32, 0, 6, b, d / 2 - 8, 0.8);
    k.box("accent", C, -w * 0.29, w * 0.29, -0.2, 0.2, b + 4, d / 2 - 12);
    for (const s of [-1, 1]) k.drum("glow", C, [s * w * 0.24, -0.2, d / 2 - 10], 1.6, 0.3, 18);
    // the glass bows up in the middle
    const n = 20;
    const y = (t: number) => 4 + 5 * Math.cos((t - 0.5) * Math.PI);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      k.panel("glass", "#cfdadd", [[(t0 - 0.5) * w, y(t0), b], [(t1 - 0.5) * w, y(t1), b], [(t1 - 0.5) * w, y(t1), d / 2], [(t0 - 0.5) * w, y(t0), d / 2]]);
      k.beam("shiny", "#a9b8bb", [(t0 - 0.5) * w, y(t0), d / 2 - 0.3], [(t1 - 0.5) * w, y(t1), d / 2 - 0.3], 0.6, 0.6);
    }
    for (let i = 0; i < 4; i++) k.rod("accent", C, [-6 + i * 4, 3, d / 2 - 8], [-6 + i * 4, 3, d / 2 - 7.4], 0.9, 0.9, 14);
    k.box("main", C, -14, 14, 6, h, b, b + 25);
    k.box("cloth", "#8d9094", -14.05, 14.05, 6 + (h - 6) * 0.55, 6.3 + (h - 6) * 0.55, b, b + 25.05);
  },

  slimHood(k, { w, d, h }) {
    slab(k, "main", C, [[-d / 2, 0], [d / 2, 0], [d / 2, 4], [d / 2 - 14, h], [-d / 2, h]].map(([z, y]) => [-z, y] as [number, number]), w, placeAt(-w / 2, 0, 0, Math.PI / 2), 0.2);
    for (let i = 0; i < 2; i++) k.box("accent", C, -w * 0.45 + i * w * 0.46, -w * 0.01 + i * w * 0.46, -0.15, 0.2, -d / 2 + 6, d / 2 - 8);
    k.box("glow", C, -w * 0.16, w * 0.16, -0.2, 0.1, d / 2 - 6, d / 2 - 4);
    for (let i = 0; i < 3; i++) k.pad("accent", C, w * 0.28 + i * 3.4, w * 0.28 + 2.2 + i * 3.4, 0.9, 2.1, d / 2 - 0.4, d / 2 + 0.3, 0.2);
  },

  islandHood(k, { w, d, h }) {
    const c = 7;
    k.pad("main", C, -w / 2, w / 2, 0, c, -d / 2, d / 2, 0.8);
    for (const s of [-1, 1]) k.box("accent", C, s < 0 ? -w * 0.4 : 1, s < 0 ? -1 : w * 0.4, -0.2, 0.2, -d * 0.36, d * 0.36);
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.drum("glow", C, [s * w * 0.45, -0.2, q * d * 0.38], 2, 0.3, 18);
    k.box("main", C, -15, 15, c, h, -15, 15);
    k.box("cloth", "#8d9094", -15.06, 15.06, c + (h - c) * 0.5, c + 0.35 + (h - c) * 0.5, -15.06, 15.06);
    for (let i = 0; i < 4; i++) k.box("accent", C, w * 0.24 + i * 4, w * 0.24 + 2.4 + i * 4, 2.6, 4.4, d / 2 - 0.1, d / 2 + 0.1);
  },

  tubeHood(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[r - 2, 2.4], [r - 1.4, 0], [r, 0], [r, h], [0, h]], 48);
    k.drum("accent", C, [0, 2, 0], r - 1.6, 0.5, 40);
    k.ring("glow", C, [0, 1.9, 0], r - 4, 0.6, { rot: [Math.PI / 2, 0, 0], seg: 40, tubeSeg: 6 });
    k.ring("cloth", "#8d9094", [0, h * 0.4, 0], r, 0.18, { rot: [Math.PI / 2, 0, 0], seg: 48, tubeSeg: 5 });
  },

  belfastSink: (k, s) => belfast(k, s, 1),
  belfastDouble: (k, s) => belfast(k, s, 2),

  drainerSink(k, s) {
    const { w, d } = s;
    const x1 = -w / 2 + 4 + Math.min(42, w * 0.46);
    const up = insetSink(k, s, [{ x0: -w / 2 + 4, x1, z0: -d / 2 + TAP_DECK - 2, z1: d / 2 - 4, r: 5 }], 3, [x1 + 5, w / 2 - 5]);
    lifted(k, s, (x1 - w / 2 + 4) / 2, up);
  },

  graniteSink(k, s) {
    const { w, d } = s;
    const a = -w / 2 + 4;
    const b = a + w * 0.36;
    const holes = [{ x0: a, x1: b, z0: -d / 2 + TAP_DECK - 2, z1: d / 2 - 4, r: 3 }, { x0: b + 3, x1: b + 3 + w * 0.16, z0: -d / 2 + TAP_DECK - 2, z1: d * 0.16, r: 3 }];
    const up = insetSink(k, s, holes, 1.6, [b + w * 0.16 + 8, w / 2 - 5]);
    lifted(k, s, b + 1.5, up);
  },

  undermountSink(k, s) {
    const { w, d } = s;
    const hole = { x0: -w / 2 + 1.5, x1: w / 2 - 1.5, z0: -d / 2 + TAP_DECK, z1: d / 2 - 1.5, r: 0.8 };
    if (s.set) bowl(k, s.color, hole, -0.3, -DEPTH);
    else {
      plate(k, "main", roundRect(-w / 2, w / 2, -d / 2, d / 2, 1), [ringOf(hole)], 0, 4.2);
      bowl(k, s.color, hole, 4.2, 0.3);
    }
    lifted(k, s, 0, s.set ? 0 : 4.2);
  },

  roundSink(k, s) {
    const { w, d } = s;
    const r = w / 2 - 3;
    const cz = d / 2 - r - 3;
    const up = insetSink(k, s, [{ x0: -r, x1: r, z0: cz - r, z1: cz + r, r: r - 0.05 }], w * 0.4);
    lifted(k, s, 0, up);
  },

  americanFridge(k, { w, d, h }) {
    const z = d / 2 - 11;
    fridgeCase(k, w, d, h, z);
    const split = -w * 0.08;
    k.pad("main", C, -w / 2, split - 0.3, 5, h, z, z + 7, 1.2);
    k.pad("main", C, split + 0.3, w / 2, 5, h, z, z + 7, 1.2);
    upHandle(k, split - 4, h * 0.3, h * 0.86, z + 7, 1.1);
    upHandle(k, split + 4, h * 0.3, h * 0.86, z + 7, 1.1);
    // ice and water, in a recess in the freezer door
    const cx = (-w / 2 + split) / 2 - 2;
    k.pad("leather", "#1d1f22", cx - 9, cx + 9, h * 0.5, h * 0.7, z + 6.6, z + 7.4, 0.5);
    k.box("leather", "#0d0e10", cx - 7, cx + 7, h * 0.51, h * 0.625, z + 7.3, z + 7.5);
    k.pad("shiny", STEEL, cx - 2.6, cx + 2.6, h * 0.59, h * 0.625, z + 7.2, z + 8.8, 0.5);
    k.box("shiny", "#8d9094", cx - 7, cx + 7, h * 0.505, h * 0.512, z + 7.3, z + 8.6);
    for (let i = 0; i < 3; i++) k.box("glow", C, cx - 5 + i * 4, cx - 3 + i * 4, h * 0.66, h * 0.67, z + 7.35, z + 7.5);
  },

  frenchFridge(k, { w, d, h }) {
    const z = d / 2 - 11;
    fridgeCase(k, w, d, h, z);
    const y = h * 0.41;
    for (const s of [-1, 1]) {
      k.pad("main", C, s < 0 ? -w / 2 : 0.3, s < 0 ? -0.3 : w / 2, y + 0.4, h, z, z + 7, 1.2);
      upHandle(k, s * 4, y + 12, h - 18, z + 7, 1.1);
    }
    for (const [a, b] of [[5, y * 0.53], [y * 0.53, y]]) {
      k.pad("main", C, -w / 2, w / 2, a + 0.3, b - 0.3, z, z + 7, 1.2);
      barHandle(k, -w * 0.4, w * 0.4, b - 7, z + 7, 1.1);
    }
  },

  retroFridge(k, { w, d, h }) {
    retro(k, w, d, h, h * 0.36);
  },
  retroSmall(k, { w, d, h }) {
    retro(k, w, d, h, 0);
  },

  wineCooler: wine,
  wineTower: wine,

  retroMicrowave(k, { w, d, h }) {
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.drum("cloth", BLACK, [s * w * 0.38, 0, q * d * 0.34], 1.6, 1.4, 14);
    k.pad("main", C, -w / 2, w / 2, 1.2, h, -d / 2, d / 2 - 4, 4);
    k.pad("main", C, -w / 2 + 1.5, w * 0.24, 3, h - 2, d / 2 - 7, d / 2 - 2.4, 2.2);
    k.pad("shiny", GLASS, -w * 0.42, w * 0.14, h * 0.24, h * 0.8, d / 2 - 3, d / 2 - 2, 1.6);
    k.rod("metal", C, [w * 0.2, h * 0.24, d / 2 - 0.8], [w * 0.2, h * 0.8, d / 2 - 0.8], 0.8);
    for (const y of [h * 0.28, h * 0.76]) k.rod("metal", C, [w * 0.2, y, d / 2 - 3], [w * 0.2, y, d / 2 - 0.8], 0.6);
    k.box("shiny", GLASS, w * 0.29, w * 0.44, h * 0.74, h * 0.84, d / 2 - 4.2, d / 2 - 3.8);
    for (const y of [0.54, 0.28]) k.rod("metal", C, [w * 0.365, h * y, d / 2 - 4.2], [w * 0.365, h * y, d / 2 - 1.8], 2.3, 2, 22);
  },

  whistlingKettle(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.44);
    const x = -w / 2 + r;
    k.turned("main", C, [x, 0, 0], [[0, 0], [r * 0.9, 0], [r, h * 0.05], [r * 0.98, h * 0.2], [r * 0.8, h * 0.42], [r * 0.45, h * 0.55], [r * 0.4, h * 0.57], [0, h * 0.57]], 36);
    k.turned("main", C, [x, h * 0.56, 0], [[r * 0.42, 0], [r * 0.36, h * 0.04], [0, h * 0.07]], 28);
    k.ball("accent", C, [x, h * 0.66, 0], 1.3, 14);
    k.rod("main", C, [x + r * 0.7, h * 0.27, 0], [w / 2 - 1.6, h * 0.46, 0], 2.6, 1.5, 16);
    k.rod("shiny", STEEL, [w / 2 - 1.8, h * 0.45, 0], [w / 2 - 0.4, h * 0.49, 0], 1.8, 1.6, 16);
    tube(k, "shiny", STEEL, [[x - r * 0.66, h * 0.44, 0], [x - r * 0.72, h * 0.72, 0], [x - r * 0.4, h * 0.95, 0], [x + r * 0.4, h * 0.95, 0], [x + r * 0.72, h * 0.72, 0], [x + r * 0.62, h * 0.46, 0]], 0.5, { seg: 40 });
    tube(k, "accent", C, [[x - r * 0.46, h * 0.93, 0], [x - r * 0.2, h * 0.97, 0], [x + r * 0.2, h * 0.97, 0], [x + r * 0.46, h * 0.93, 0]], 1.1);
  },

  gooseneckKettle(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.29);
    k.drum("main", C, [0, 0, 0], r, 1.6, 36);
    k.turned("main", C, [0, 1.8, 0], [[0, 0], [r * 0.94, 0], [r * 0.96, h * 0.05], [r * 0.68, h * 0.66], [r * 0.66, h * 0.7], [0, h * 0.74]], 36);
    k.ball("accent", C, [0, h * 0.88, 0], [1.4, 1.6, 1.4], 14);
    tube(k, "main", C, [[r * 0.8, h * 0.18, 0], [r * 1.25, h * 0.24, 0], [r * 1.3, h * 0.5, 0], [r * 1.36, h * 0.78, 0], [w / 2 - 1, h * 0.86, 0], [w / 2 - 0.5, h * 0.8, 0]], 0.75, { seg: 40 });
    tube(k, "main", C, [[-r * 0.66, h * 0.7, 0], [-r * 1.1, h * 0.76, 0], [-w / 2 + 1.4, h * 0.7, 0]], 0.7);
    tube(k, "accent", C, [[-w / 2 + 1.6, h * 0.74, 0], [-w / 2 + 1.2, h * 0.55, 0], [-w / 2 + 1.8, h * 0.3, 0]], 1.2);
  },

  glassKettle(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.37);
    const x = w / 2 - r - 2;
    k.drum("accent", C, [x, 0, 0], r, 1.8, 36);
    k.drum("main", C, [x, 2, 0], r * 0.96, h * 0.12, 36);
    k.turned("glass", "#d6e4e8", [x, h * 0.19, 0], [[r * 0.94, 0], [r * 0.93, h * 0.3], [r * 0.76, h * 0.62], [r * 0.74, h * 0.62], [r * 0.9, h * 0.3], [r * 0.91, 0]], 36);
    k.turned("glass", "#a9ced8", [x, h * 0.2, 0], [[0, 0], [r * 0.89, 0], [r * 0.88, h * 0.26], [0, h * 0.26]], 32);
    k.drum("main", C, [x, h * 0.78, 0], r * 0.8, h * 0.08, 36);
    k.drum("accent", C, [x, h * 0.86, 0], r * 0.74, h * 0.08, 32, r * 0.6);
    k.drum("accent", C, [x, h * 0.93, 0], 1.6, h * 0.07, 16);
    slab(k, "main", C, [[-2.4, h * 0.86], [2.4, h * 0.86], [0, h * 0.74]], 3.4, placeAt(x + r * 0.66, 0, 0, Math.PI / 2));
    tube(k, "accent", C, [[x - r * 0.7, h * 0.86, 0], [x - r * 1.25, h * 0.86, 0], [-w / 2 + 1.4, h * 0.62, 0], [-w / 2 + 2.4, h * 0.22, 0], [x - r * 0.9, h * 0.13, 0]], 1.4, { seg: 40 });
  },

  domeKettle(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.43);
    const x = -w / 2 + r;
    k.drum("accent", C, [x, 0, 0], r, 1.6, 40);
    k.turned("main", C, [x, 1.8, 0], [[0, 0], [r * 0.98, 0], [r, h * 0.04], [r * 0.9, h * 0.24], [r * 0.6, h * 0.5], [r * 0.4, h * 0.56], [0, h * 0.56]], 40);
    k.ring("metal", C, [x, 2.4, 0], r * 0.98, 0.5, { rot: [Math.PI / 2, 0, 0], seg: 40, tubeSeg: 6 });
    k.turned("metal", C, [x, h * 0.62, 0], [[r * 0.42, 0], [r * 0.36, h * 0.03], [0, h * 0.05]], 28);
    k.ball("leather", BLACK, [x, h * 0.7, 0], 1.4, 14);
    k.rod("main", C, [x + r * 0.7, h * 0.26, 0], [w / 2 - 1, h * 0.52, 0], 2.8, 1.5, 16);
    for (const s of [-1, 1]) k.rod("metal", C, [x + s * r * 0.55, h * 0.52, 0], [x + s * r * 0.6, h * 0.9, 0], 0.8);
    tube(k, "leather", BLACK, [[x - r * 0.62, h * 0.88, 0], [x - r * 0.4, h * 0.955, 0], [x + r * 0.4, h * 0.955, 0], [x + r * 0.62, h * 0.88, 0]], 1.2);
  },

  fourSliceToaster(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 1.4, h, -d / 2, d / 2 - 1.4, 2.4);
    k.pad("accent", C, -w / 2 + 1, w / 2 - 1, 0, 2.4, -d / 2 + 1, d / 2 - 2.4, 0.8);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("cloth", "#141414", x * w * 0.23 - 5.6, x * w * 0.23 + 5.6, h - 0.1, h + 0.05, z * d * 0.2 - 1.6 - 0.7, z * d * 0.2 + 1.6 - 0.7);
    for (const s of [-1, 1]) {
      k.box("cloth", "#141414", s * w * 0.23 - 0.5, s * w * 0.23 + 0.5, h * 0.36, h * 0.86, d / 2 - 1.5, d / 2 - 1.3);
      k.pad("accent", C, s * w * 0.23 - 2.4, s * w * 0.23 + 2.4, h * 0.74, h * 0.84, d / 2 - 1.6, d / 2, 0.4);
      k.rod("accent", C, [s * w * 0.23, h * 0.22, d / 2 - 1.5], [s * w * 0.23, h * 0.22, d / 2], 1.7, 1.5, 18);
    }
  },

  retroToaster(k, { w, d, h }) {
    k.pad("metal", C, -w / 2 + 2.6, w / 2 - 2.6, 0, 2.6, -d / 2 + 0.6, d / 2 - 0.6, 1);
    k.pad("main", C, -w / 2 + 1.6, w / 2 - 1.6, 1.6, h, -d / 2, d / 2, 5.4);
    k.box("metal", C, -w * 0.34, w * 0.34, h - 0.6, h + 0.05, -d * 0.3, d * 0.3);
    for (const z of [-1, 1]) k.box("cloth", "#141414", -w * 0.3, w * 0.3, h, h + 0.12, z * d * 0.14 - 1.4, z * d * 0.14 + 1.4);
    k.box("metal", C, -w * 0.4, w * 0.4, h * 0.3, h * 0.36, d / 2 - 0.4, d / 2 + 0.1);
    k.box("cloth", "#141414", w / 2 - 1.7, w / 2 - 1.5, h * 0.3, h * 0.8, -0.5, 0.5);
    k.ball("metal", C, [w / 2 - 0.8, h * 0.72, 0], 1.6, 14);
    k.rod("metal", C, [w / 2 - 1.7, h * 0.22, 0], [w / 2, h * 0.22, 0], 1.6, 1.4, 16);
  },

  espressoMachine(k, { w, d, h }) {
    const top = h * 0.86;
    k.pad("main", C, -w / 2, w / 2, 1.6, top, -d / 2, d * 0.1, 1.2);
    k.pad("main", C, -w / 2, w / 2, top - h * 0.2, top, -d * 0.1, d * 0.34, 1);
    k.pad("main", C, -w / 2, w / 2, 1.6, h * 0.16, -d * 0.1, d * 0.42, 0.8);
    for (const s of [-1, 1]) k.drum("cloth", BLACK, [s * w * 0.4, 0, d * 0.34], 1.8, 1.8, 14);
    for (const s of [-1, 1]) k.drum("cloth", BLACK, [s * w * 0.4, 0, -d * 0.4], 1.8, 1.8, 14);
    for (let i = 0; i < 11; i++) k.box("cloth", "#3a3c3f", -w * 0.4 + i * w * 0.075, -w * 0.4 + i * w * 0.075 + 1.2, h * 0.16, h * 0.166, d * 0.12, d * 0.4);
    // the dial, the buttons, and the group head with its handle
    k.rod("cloth", "#fbfaf6", [0, top - h * 0.1, d * 0.34], [0, top - h * 0.1, d * 0.355], 2.6, 2.6, 24);
    k.ring("shiny", STEEL, [0, top - h * 0.1, d * 0.355], 2.7, 0.3, { seg: 24, tubeSeg: 6 });
    k.beam("cloth", "#b23a34", [0, top - h * 0.1, d * 0.36], [1.4, top - h * 0.06, d * 0.36], 0.3, 0.1);
    for (const s of [-1, 1]) for (const q of [0.24, 0.36]) k.rod("accent", C, [s * w * q, top - h * 0.1, d * 0.34], [s * w * q, top - h * 0.1, d * 0.36], 1.3, 1.3, 16);
    k.rod("shiny", STEEL, [0, top - h * 0.2, d * 0.18], [0, top - h * 0.29, d * 0.18], 3.7, 3.4, 26);
    k.rod("accent", C, [0, top - h * 0.27, d * 0.26], [0, top - h * 0.31, d * 0.5], 1.2, 1.5, 14);
    for (const s of [-1, 1]) k.rod("shiny", STEEL, [s * 1.4, top - h * 0.29, d * 0.18], [s * 1.4, top - h * 0.35, d * 0.18], 0.5, 0.5, 8);
    k.turned("cloth", "#fbfaf6", [0, h * 0.166, d * 0.2], [[0, 0], [1.9, 0], [3, 4.6], [2.7, 4.6], [1.7, 0.5], [0, 0.5]], 22);
    tube(k, "shiny", STEEL, [[w * 0.38, top - h * 0.2, d * 0.24], [w * 0.4, top - h * 0.32, d * 0.28], [w * 0.37, top - h * 0.52, d * 0.34]], 0.5);
    // cups warming on top, behind a rail
    for (const [x, z] of [[-w * 0.3, -d * 0.28], [-w * 0.06, -d * 0.28], [w * 0.2, -d * 0.28], [-w * 0.18, -d * 0.08], [w * 0.08, -d * 0.08]]) k.turned("cloth", "#fbfaf6", [x, top, z], [[0, 0], [2.9, 0], [1.9, h * 0.1], [0, h * 0.1]], 20);
    for (const s of [-1, 1]) k.rod("shiny", STEEL, [s * (w / 2 - 1), h - 0.5, -d / 2 + 1], [s * (w / 2 - 1), h - 0.5, d * 0.06], 0.4, 0.4, 8);
    k.rod("shiny", STEEL, [-w / 2 + 1, h - 0.5, d * 0.06], [w / 2 - 1, h - 0.5, d * 0.06], 0.4, 0.4, 8);
    for (const s of [-1, 1]) for (const z of [-d / 2 + 1, d * 0.06]) k.rod("shiny", STEEL, [s * (w / 2 - 1), top - 1, z], [s * (w / 2 - 1), h - 0.4, z], 0.4, 0.4, 8);
  },

  podMachine(k, { w, d, h }) {
    k.pad("glass", "#cfe0e6", -w * 0.38, w * 0.38, 1, h * 0.86, -d / 2, -d * 0.24, 1.6);
    k.pad("accent", C, -w * 0.4, w * 0.4, h * 0.84, h * 0.9, -d / 2, -d * 0.23, 0.6);
    k.pad("main", C, -w * 0.42, w * 0.42, 0, h * 0.94, -d * 0.24, d * 0.06, 2.4);
    loft(k, "main", C, "z", [{ t: -d * 0.24, c: [0, h * 0.8], r: [w * 0.4, h * 0.15] }, { t: d * 0.08, c: [0, h * 0.8], r: [w * 0.42, h * 0.17] }, { t: d * 0.24, c: [0, h * 0.77], r: [w * 0.36, h * 0.14] }, { t: d * 0.29, c: [0, h * 0.76], r: [w * 0.22, h * 0.09] }], { seg: 30, square: 0.6 });
    tube(k, "shiny", STEEL, [[-w * 0.44, h * 0.84, -d * 0.04], [-w * 0.42, h * 0.97, d * 0.12], [0, h * 0.98, d * 0.2], [w * 0.42, h * 0.97, d * 0.12], [w * 0.44, h * 0.84, -d * 0.04]], 0.7);
    k.rod("accent", C, [0, h * 0.64, d * 0.18], [0, h * 0.55, d * 0.18], 1.6, 1.1, 16);
    k.pad("accent", C, -w / 2, w / 2, 0, h * 0.13, 0, d / 2, 1.2);
    for (let i = 0; i < 6; i++) k.box("shiny", "#8d9094", -w * 0.36 + i * w * 0.13, -w * 0.31 + i * w * 0.13, h * 0.13, h * 0.138, d * 0.08, d * 0.44);
    k.turned("cloth", "#fbfaf6", [0, h * 0.138, d * 0.24], [[0, 0], [2, 0], [3.1, 5], [2.8, 5], [1.8, 0.5], [0, 0.5]], 22);
  },

  filterMachine(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h * 0.1, -d / 2, d / 2, 1.4);
    k.pad("main", C, -w / 2, w / 2, h * 0.04, h, -d / 2, -d * 0.18, 1.6);
    k.pad("main", C, -w / 2, w / 2, h * 0.68, h, -d / 2, d * 0.4, 2);
    k.box("accent", C, -w / 2 - 0.05, w / 2 + 0.05, h * 0.66, h * 0.69, -d * 0.4, d * 0.38);
    k.box("glow", C, -1.4, 1.4, h * 0.04, h * 0.06, d / 2 - 0.1, d / 2 + 0.1);
    const r = Math.min(w * 0.38, d * 0.29);
    const z = d * 0.12;
    k.drum("shiny", "#3a3c3f", [0, h * 0.1, z], r, 0.4, 32);
    k.turned("glass", "#dfe9eb", [0, h * 0.115, z], [[0, 0], [r * 0.86, 0], [r, h * 0.12], [r * 0.96, h * 0.28], [r * 0.66, h * 0.44], [r * 0.7, h * 0.48]], 34);
    k.turned("leather", "#2c170d", [0, h * 0.12, z], [[0, 0], [r * 0.82, 0], [r * 0.95, h * 0.12], [r * 0.95, h * 0.22], [0, h * 0.22]], 30);
    k.drum("cloth", BLACK, [0, h * 0.58, z], r * 0.72, h * 0.05, 28);
    tube(k, "cloth", BLACK, [[0, h * 0.58, z + r * 0.7], [0, h * 0.57, d / 2 - 0.6], [0, h * 0.34, d / 2 - 0.8], [0, h * 0.28, z + r * 0.96]], 0.9);
  },

  mokaPot(k, { w, d, h }) {
    const r = Math.min(d / 2, w * 0.33);
    const x = w * 0.09;
    const ring = (y: number, a: number) => ({ t: y * h, c: [x, 0] as [number, number], r: [r * a, r * a] as [number, number] });
    // eight flat sides, in at the waist
    loft(k, "main", C, "y", [ring(0, 1), ring(0.06, 1), ring(0.4, 0.8)], { seg: 8 });
    k.drum("shiny", "#aeb2b5", [x, h * 0.4, 0], r * 0.86, h * 0.06, 28);
    loft(k, "main", C, "y", [ring(0.46, 0.7), ring(0.86, 0.98)], { seg: 8 });
    loft(k, "main", C, "y", [ring(0.86, 1), ring(0.93, 0.3), ring(0.94, 0.1)], { seg: 8 });
    k.ball("accent", C, [x, h * 0.965, 0], [1.1, h * 0.035, 1.1], 12);
    slab(k, "main", C, [[-1.6, h * 0.86], [1.6, h * 0.86], [0, h * 0.68]], 2.4, placeAt(x + r * 0.7, 0, 0, Math.PI / 2));
    tube(k, "accent", C, [[x - r * 0.8, h * 0.84, 0], [-w / 2 + 1.4, h * 0.86, 0], [-w / 2 + 1, h * 0.7, 0], [-w / 2 + 2.6, h * 0.48, 0]], 0.95);
  },
};

/** The tap on an inset sink, standing on its rim at the back. */
function lifted(k: DressKit, s: Dim, x: number, up: number) {
  const t = dressKit(1);
  tapAt(t, s.tap, x, 0, s.h - up, Math.min(20, s.d * 0.38));
  k.absorb(t, placeAt(0, up, -s.d / 2 + 5));
}

function fridgeCase(k: DressKit, w: number, d: number, h: number, z: number) {
  k.box("leather", "#4a4d50", -w / 2, w / 2, 1.5, h - 1, -d / 2, z);
  k.box("cloth", BLACK, -w / 2 + 2, w / 2 - 2, 0, 5, -d / 2 + 4, z + 3);
}

/** Bulging enamel doors with chrome pull handles; a freezer drawer-door below `split`, if any. */
function retro(k: DressKit, w: number, d: number, h: number, split: number) {
  const z = d / 2 - 12;
  k.pad("main", C, -w / 2, w / 2, 3, h, -d / 2, z, 7);
  for (const s of [-1, 1]) k.rod("metal", C, [s * w * 0.38, 0, z - 6], [s * w * 0.38, 4, z - 6], 1.8, 2.2, 16);
  for (const [a, b] of split ? [[4, split - 0.4], [split + 0.4, h]] : [[4, h]]) {
    k.pad("main", C, -w / 2, w / 2, a, b, z - 3, z + 8, 5.5);
    const y = split && a < 5 ? b - 12 : a + (b - a) * (split ? 0.14 : 0.62);
    // a handle that stands out at the hinge-free side
    k.pad("metal", C, w / 2 - 12, w / 2 - 2.4, y - 2.2, y + 2.2, z + 7, z + 9, 0.9);
    k.pad("metal", C, w * 0.04, w / 2 - 5, y - 1.3, y + 1.3, z + 9.6, d / 2, 1.1);
    k.pad("metal", C, w / 2 - 9, w / 2 - 5.4, y - 1.2, y + 1.2, z + 8, d / 2 - 0.4, 0.8);
  }
  k.pad("metal", C, -w * 0.4, -w * 0.12, h * 0.86, h * 0.875, z + 7.4, z + 8.4, 0.3);
}

export const KITCHEN_RECIPES = Object.keys(RECIPES) as KitchenDesign[];

/** Everything an appliance is made of, one part per material. */
export function buildKitchen(design: KitchenDesign, p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params" | "color">, set = false) {
  const k = dressKit(design.length * 11 + 5);
  RECIPES[design](k, { w: p.widthCm, d: p.depthCm, h: p.heightCm, tap: p.params.tap ?? "swan", set, color: p.color });
  return k.merged();
}
