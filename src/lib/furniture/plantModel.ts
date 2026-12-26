import * as THREE from "three";
import type { PlantSpecies, PotStyle } from "../types";
import { mulberry32 } from "../materials/patterns";
import { PLANT_SPECIES, potSpan } from "./plants";

/**
 * Procedural plant models. A plant is a pot plus many instanced parts (leaves,
 * stems, trunks, pearls, cactus bodies), generated in centimetres in the plant's
 * natural proportions and then fitted so its bounding box is exactly the stored
 * width, depth and height. Same frame as the other models: origin at the centre
 * of the footprint on the floor, Y up, front +Z.
 */

export type PlantGeom = "leaf" | "leaf2" | "cyl" | "sphere" | "column" | "barrel";
export type PlantMat = "leaf" | "blob" | "stem" | "bark" | "flower" | "spadix" | "bloom" | "sheath" | "moss" | "rope" | "pebble";

export interface PlantPart {
  g: PlantGeom;
  m: PlantMat;
  matrix: THREE.Matrix4;
  /** Multiplies the material colour, for leaf-to-leaf variation. */
  tint?: [number, number, number];
}

export interface PlantModelData {
  parts: PlantPart[];
  pot: { style: PotStyle; widthCm: number; depthCm: number; x: number; z: number; y0: number; heightCm: number };
  topDressing: "soil" | "gravel" | "moss";
}

// ---------------------------------------------------------------- leaf shapes

export interface LeafSpec {
  /** Half-width across the leaf at t (0 = stalk end, 1 = tip), for a leaf 1 long. */
  outer: (t: number) => number;
  /** Inner edge, for heart-shaped leaves whose lobes reach back past the stalk (t < 0). */
  inner?: (t: number) => number;
  tStart?: number;
  /** Rises at the edges (a V along the midrib), per unit of half-width. */
  fold?: number;
  /** Tip droops by this much (unit length). */
  arch?: number;
  segments?: number;
  /** Cells removed: monstera splits and holes, wind tears. */
  cut?: (i: number, t: number, v: number) => boolean;
  pattern?: "plain" | "margin" | "marble" | "feather" | "banded";
  gloss?: boolean;
}

const sinp = (t: number, k: number) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, t)))), k);

const LEAVES: Record<string, LeafSpec> = {
  fiddle: {
    outer: (t) => 0.34 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.72))), 0.7) * (1 - 0.12 * Math.exp(-(((t - 0.42) / 0.09) ** 2))),
    fold: 0.12,
    arch: 0.12,
    gloss: true,
  },
  monstera: {
    tStart: -0.16,
    outer: (t) => (t >= 0 ? 0.46 * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * t)), 0.62) : 0.46 * Math.pow(Math.sin(Math.PI * 0.16), 0.62) * (1 - 0.35 * (t / -0.16) ** 2)),
    inner: (t) => (t >= 0 ? 0 : 0.17 * Math.pow(t / -0.16, 0.8)),
    fold: 0.06,
    arch: 0.18,
    segments: 36,
    cut: (i, t, v) => {
      const a = Math.abs(v);
      if (t < 0.12 || t > 0.9) return false;
      if (i % 4 === 2 && a > 0.42) return true; // splits from the edge
      if (i % 4 === 0 && a > 0.16 && a < 0.3 && t > 0.2 && t < 0.75) return true; // holes along the midrib
      return false;
    },
    gloss: true,
  },
  heart: {
    tStart: -0.12,
    outer: (t) => (t >= 0 ? 0.36 * Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * t)), 0.7) : 0.36 * Math.pow(Math.sin(Math.PI * 0.2), 0.7) * (1 - 0.3 * (t / -0.12) ** 2)),
    inner: (t) => (t >= 0 ? 0 : 0.12 * Math.pow(t / -0.12, 0.8)),
    fold: 0.1,
    arch: 0.1,
    pattern: "marble",
    gloss: true,
  },
  sword: {
    outer: (t) => 0.085 * Math.pow(Math.min(1, (1 - t) * 3.5), 0.8) * (0.75 + 0.25 * sinp(t, 1)),
    fold: 0.45,
    arch: 0.02,
    pattern: "margin",
  },
  yucca: {
    outer: (t) => 0.05 * Math.pow(Math.min(1, (1 - t) * 4), 0.9) * (0.7 + 0.3 * sinp(t * 0.8 + 0.1, 1)),
    fold: 0.5,
    arch: 0.08,
  },
  lance: {
    outer: (t) => 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.8),
    fold: 0.18,
    arch: 0.22,
    gloss: true,
  },
  spathe: {
    outer: (t) => 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.9),
    fold: 0.8,
    arch: -0.05,
  },
  oval: {
    outer: (t) => 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.75),
    fold: 0.12,
    arch: 0.05,
    gloss: true,
  },
  elliptic: {
    outer: (t) => 0.25 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.95)), 0.75),
    fold: 0.08,
    arch: 0.1,
    gloss: true,
  },
  paddle: {
    outer: (t) => 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.35),
    fold: 0.14,
    arch: 0.12,
    segments: 28,
    cut: (i, t, v) => Math.abs(v) > 0.55 && t > 0.2 && t < 0.92 && (i === 9 || i === 15 || i === 20),
  },
  feather: {
    outer: (t) => 0.28 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.7),
    fold: 0.1,
    arch: 0.1,
    pattern: "feather",
  },
  strap: {
    outer: (t) => 0.06 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.6),
    fold: 0.35,
    arch: 0.35,
  },
  pinna: {
    outer: (t) => 0.16 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.7),
    fold: 0.1,
    arch: 0.1,
    segments: 6,
  },
  olive: {
    outer: (t) => 0.11 * Math.pow(Math.sin(Math.PI * t), 0.6),
    fold: 0.1,
    arch: 0.06,
    segments: 6,
  },
};

const LEAF_OF: Record<PlantSpecies, { leaf: string; leaf2?: string }> = {
  fiddleLeafFig: { leaf: "fiddle" },
  monstera: { leaf: "monstera" },
  snakePlant: { leaf: "sword" },
  peaceLily: { leaf: "lance", leaf2: "spathe" },
  zzPlant: { leaf: "oval" },
  rubberPlant: { leaf: "elliptic" },
  birdOfParadise: { leaf: "paddle" },
  calathea: { leaf: "feather" },
  pothos: { leaf: "heart" },
  stringOfPearls: { leaf: "oval" },
  bostonFern: { leaf: "pinna" },
  kentiaPalm: { leaf: "strap" },
  yucca: { leaf: "yucca" },
  olive: { leaf: "olive" },
  bonsai: { leaf: "olive" },
  succulents: { leaf: "oval" },
  cactus: { leaf: "oval" },
};

export function leafSpecOf(species: PlantSpecies, which: "leaf" | "leaf2"): LeafSpec {
  const k = LEAF_OF[species];
  return LEAVES[(which === "leaf2" ? k.leaf2 : k.leaf) ?? k.leaf];
}

export function isGlossy(species: PlantSpecies) {
  return !!leafSpecOf(species, "leaf").gloss;
}

function hash2(a: number, b: number) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * A leaf 1 long, from its stalk at the origin out along +Z, face up (+Y), with
 * vertex colours for its pattern (absolute colours: use a white material).
 */
export function leafGeometry(spec: LeafSpec, colorHex: string): THREE.BufferGeometry {
  const N = spec.segments ?? 16;
  const M = 4;
  const t0 = spec.tStart ?? 0;
  const base = new THREE.Color(colorHex);
  const light = base.clone().offsetHSL(0.02, 0.02, 0.1);
  const dark = base.clone().offsetHSL(0, 0, -0.08);
  const yellow = new THREE.Color("#d9c96a");
  const cream = new THREE.Color("#d8d08a");
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const t = t0 + ((1 - t0) * i) / N;
    const o = spec.outer(Math.max(0, t)) * (t < 0 ? 1 : 1);
    const outer = t < 0 ? spec.outer(t) : o;
    const inner = spec.inner ? spec.inner(t) : 0;
    for (let j = -M; j <= M; j++) {
      const v = j / M;
      const a = Math.abs(v);
      const x = Math.sign(v) * (inner + a * Math.max(0, outer - inner));
      const tt = Math.max(0, t);
      const y = (spec.fold ?? 0) * Math.abs(x) - (spec.arch ?? 0) * tt * tt;
      pos.push(x, y, t);
      // colour: lighter midrib, darker towards the tip, then the species' pattern
      c.copy(base).lerp(dark, tt * 0.5);
      if (a < 0.13) c.lerp(light, 0.6);
      switch (spec.pattern) {
        case "margin":
          if (a > 0.8) c.copy(yellow);
          else if (Math.sin(t * 46 + a * 5 + Math.sin(t * 9) * 2) > 0.35) c.lerp(dark.clone().offsetHSL(0, 0, -0.06), 0.8);
          else c.lerp(light, 0.2);
          break;
        case "marble":
          if (Math.sin(v * 7 + t * 19 + 1.3) * Math.sin(t * 11 - v * 5) > 0.42 || hash2(i, j) > 0.86) c.lerp(cream, 0.85);
          break;
        case "feather":
          if (a > 0.82) c.lerp(dark, 0.9);
          else if (Math.sin(t * 34 - a * 5) > 0.25 && a > 0.15) c.lerp(light.clone().offsetHSL(0.03, 0.1, 0.08), 0.85);
          break;
        default:
          break;
      }
      col.push(c.r, c.g, c.b);
    }
  }
  const W = 2 * M + 1;
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const tm = t0 + ((1 - t0) * (i + 0.5)) / N;
    for (let j = 0; j < 2 * M; j++) {
      const vm = (j + 0.5 - M) / M;
      if (spec.cut?.(i, tm, vm)) continue;
      const a = i * W + j;
      const b = a + 1;
      const d = a + W;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}

/** A unit stem: radius 1 at the bottom, slightly thinner at the top, y from 0 to 1. */
export function stemGeometry() {
  const g = new THREE.CylinderGeometry(0.85, 1, 1, 7, 1, true);
  g.translate(0, 0.5, 0);
  g.computeBoundingBox();
  return g;
}

export function sphereGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.computeBoundingBox();
  return g;
}

/** A ribbed cactus body, radius 1, from y 0 to 1 with a domed top. */
export function cactusGeometry(kind: "column" | "barrel") {
  const ribs = kind === "column" ? 10 : 14;
  const profile: THREE.Vector2[] = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const y = i / n;
    const r = kind === "column" ? (y < 0.82 ? 1 : Math.sqrt(Math.max(0, 1 - ((y - 0.82) / 0.18) ** 2))) : Math.sqrt(Math.max(0, 1 - ((y - 0.42) / 0.58) ** 2)) * (y < 0.42 ? 0.85 + 0.15 * (y / 0.42) : 1);
    profile.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const g = new THREE.LatheGeometry(profile, ribs * 6);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const th = Math.atan2(z, x);
    const k = 1 - 0.1 * (0.5 - 0.5 * Math.cos(ribs * th));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}

/** Pot, 1 across and 1 high, hollow to its soil line. Trays are square (scale the depth). */
export function potGeometry(style: PotStyle) {
  const P = (pts: number[][]) => pts.map(([r, y]) => new THREE.Vector2(r, y));
  switch (style) {
    case "tapered":
      return new THREE.LatheGeometry(P([[0, 0], [0.36, 0], [0.38, 0.02], [0.5, 0.97], [0.5, 1], [0.46, 1], [0.44, 0.88], [0, 0.88]]), 40);
    case "terracotta":
      return new THREE.LatheGeometry(P([[0, 0], [0.36, 0], [0.37, 0.02], [0.45, 0.78], [0.5, 0.79], [0.5, 1], [0.45, 1], [0.43, 0.88], [0, 0.88]]), 40);
    case "basket": {
      const pts: number[][] = [[0, 0], [0.42, 0]];
      for (let i = 1; i <= 12; i++) pts.push([0.46 + 0.04 * Math.sin((i / 12) * Math.PI) + (i % 2 ? 0.012 : 0), i / 12]);
      pts.push([0.45, 1], [0.44, 0.9], [0, 0.9]);
      return new THREE.LatheGeometry(P(pts), 40);
    }
    case "bowl":
      return new THREE.LatheGeometry(P([[0, 0], [0.24, 0], [0.26, 0.04], [0.42, 0.45], [0.5, 0.95], [0.5, 1], [0.46, 1], [0.4, 0.75], [0, 0.75]]), 40);
    case "tray": {
      const g = new THREE.LatheGeometry(P([[0, 0.12], [0.66, 0.12], [0.68, 0], [0.7, 0.12], [0.7, 1], [0.66, 1], [0.64, 0.8], [0, 0.8]]), 4, Math.PI / 4);
      return g;
    }
    default:
      return new THREE.LatheGeometry(P([[0, 0], [0.47, 0], [0.5, 0.03], [0.5, 0.98], [0.48, 1], [0.45, 1], [0.45, 0.9], [0, 0.9]]), 40);
  }
}

/** Pot height for its width, and where the soil sits (fraction of the height). */
export function potShape(style: PotStyle, widthCm: number) {
  switch (style) {
    case "bowl":
      return { heightCm: widthCm * 0.38, soil: 0.75 };
    case "tray":
      return { heightCm: widthCm * 0.2, soil: 0.8 };
    case "terracotta":
      return { heightCm: widthCm * 0.88, soil: 0.88 };
    case "basket":
      return { heightCm: widthCm * 0.85, soil: 0.9 };
    case "tapered":
      return { heightCm: widthCm * 0.95, soil: 0.88 };
    default:
      return { heightCm: widthCm * 0.9, soil: 0.9 };
  }
}

// ---------------------------------------------------------------- builder

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

class Builder {
  parts: PlantPart[] = [];
  constructor(public rand: () => number) {}
  r(a: number, b: number) {
    return a + (b - a) * this.rand();
  }
  /** A leaf from its stalk at `at`, pointing along yaw (around Y, 0 = +Z) and pitch (up from level). */
  leaf(at: THREE.Vector3, yaw: number, pitch: number, len: number, roll = 0, g: PlantGeom = "leaf", widthScale = 1, m: PlantMat = "leaf") {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, roll, "YXZ"));
    const t = this.r(0.88, 1.06);
    this.parts.push({ g, m, matrix: new THREE.Matrix4().compose(at.clone(), q, v3(len * widthScale, len, len)), tint: [t, t * this.r(0.97, 1.04), t] });
  }
  leafAlong(at: THREE.Vector3, dir: THREE.Vector3, len: number, roll = 0, g: PlantGeom = "leaf", widthScale = 1, m: PlantMat = "leaf") {
    const d = dir.clone().normalize();
    this.leaf(at, Math.atan2(d.x, d.z), Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)), len, roll, g, widthScale, m);
  }
  seg(a: THREE.Vector3, b: THREE.Vector3, r: number, m: PlantMat = "stem") {
    const d = b.clone().sub(a);
    const len = d.length();
    if (len < 1e-3) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(len));
    this.parts.push({ g: "cyl", m, matrix: new THREE.Matrix4().compose(a.clone(), q, v3(r, len, r)) });
  }
  path(pts: THREE.Vector3[], r0: number, r1: number, m: PlantMat = "stem") {
    for (let i = 0; i < pts.length - 1; i++) this.seg(pts[i], pts[i + 1], r0 + ((r1 - r0) * i) / Math.max(1, pts.length - 2), m);
  }
  ball(at: THREE.Vector3, sx: number, sy: number, sz: number, m: PlantMat = "blob", g: PlantGeom = "sphere", yaw = 0, tint?: [number, number, number]) {
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    this.parts.push({ g, m, matrix: new THREE.Matrix4().compose(at.clone(), q, v3(sx, sy, sz)), tint });
  }
  /** Points along an arching stem: starts at pitch0 and bends to pitch1, wandering a little in yaw. */
  arc(start: THREE.Vector3, yaw: number, pitch0: number, pitch1: number, len: number, n = 8, wander = 0) {
    const pts = [start.clone()];
    const tans: THREE.Vector3[] = [];
    let y = yaw;
    for (let i = 0; i < n; i++) {
      const p = pitch0 + ((pitch1 - pitch0) * (i + 0.5)) / n;
      y += wander ? this.r(-wander, wander) : 0;
      const d = v3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
      tans.push(d);
      pts.push(pts[i].clone().addScaledVector(d, len / n));
    }
    return { pts, tans, at: (u: number) => sample(pts, u), tan: (u: number) => tans[Math.min(n - 1, Math.floor(u * n))].clone() };
  }
}

function sample(pts: THREE.Vector3[], u: number) {
  const f = THREE.MathUtils.clamp(u, 0, 1) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  return pts[i].clone().lerp(pts[i + 1], f - i);
}

const GOLDEN = 2.39996;
const deg = THREE.MathUtils.degToRad;

/** Leaves spiralling up a stem (figs, rubber plants). */
function leafyStem(b: Builder, stem: ReturnType<Builder["arc"]>, from: number, count: number, L: number, phase: number, g: PlantGeom = "leaf") {
  for (let k = 0; k < count; k++) {
    const u = from + ((1 - from) * (k + 0.5)) / count;
    const at = stem.at(u);
    const top = u > 0.9;
    const pitch = top ? deg(b.r(55, 75)) : deg(THREE.MathUtils.lerp(5, 40, u) + b.r(-8, 12));
    b.leaf(at, phase + k * GOLDEN + b.r(-0.3, 0.3), pitch, L * (top ? b.r(0.5, 0.7) : b.r(0.75, 1.1)), b.r(-0.3, 0.3), g);
  }
}

type Gen = (b: Builder, w: number, h: number, P: number, size: string) => void;

const GEN: Record<PlantSpecies, Gen> = {
  fiddleLeafFig(b, w, h, P) {
    const L = THREE.MathUtils.clamp(h * 0.19, 13, 30);
    const soil = v3(0, P - 1, 0);
    if (h > 140) {
      const trunkTop = P + (h - P) * 0.45;
      const trunk = b.arc(soil, b.r(0, 6), deg(88), deg(85), trunkTop - P + 1, 6, 0.05);
      b.path(trunk.pts, 2.2, 1.6, "bark");
      const top = trunk.pts[trunk.pts.length - 1];
      for (let s = 0; s < 4; s++) {
        const br = b.arc(top.clone().add(v3(0, -s * 6, 0)), s * 1.7 + b.r(-0.3, 0.3), deg(b.r(55, 70)), deg(b.r(70, 85)), (h - trunkTop) * b.r(0.75, 0.95), 6, 0.05);
        b.path(br.pts, 1.1, 0.6, "bark");
        leafyStem(b, br, 0.1, Math.round(b.r(7, 10)), L, s, "leaf");
      }
    } else {
      for (let s = 0; s < 3; s++) {
        const a = s * 2.1;
        const st = b.arc(soil.clone().add(v3(Math.cos(a) * 2, 0, Math.sin(a) * 2)), a, deg(b.r(78, 86)), deg(b.r(80, 88)), (h - P) * b.r(0.72, 0.92), 6, 0.04);
        b.path(st.pts, 0.9, 0.6, "stem");
        leafyStem(b, st, 0.2, Math.round((h - P) / 9) + 2, L, a);
      }
    }
  },
  monstera(b, w, h, P, size) {
    const n = Math.round(THREE.MathUtils.clamp(4 + h / 18, 5, 13));
    const L = THREE.MathUtils.clamp(h * 0.27, 15, 42);
    if (size === "tall") b.seg(v3(0, P - 2, 0), v3(0, P + (h - P) * 0.72, 0), 2.6, "moss");
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN + b.r(-0.3, 0.3);
      const climb = size === "tall" && i % 3 === 0;
      const len = (h - P) * (climb ? b.r(0.55, 0.75) : b.r(0.35, 0.7));
      const st = b.arc(v3(b.r(-2, 2), P - 1, b.r(-2, 2)), yaw, deg(climb ? 85 : b.r(68, 82)), deg(climb ? 70 : b.r(20, 45)), len, 8);
      b.path(st.pts, 0.7, 0.5, "stem");
      const tip = st.pts[st.pts.length - 1];
      b.leaf(tip, yaw + b.r(-0.3, 0.3), deg(b.r(-15, 20)), L * b.r(0.65, 1.05), b.r(-0.25, 0.25));
    }
  },
  snakePlant(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(6 + h / 12, 7, 16));
    for (let i = 0; i < n; i++) {
      const a = b.r(0, Math.PI * 2);
      const r = b.r(0, 3) * (i ? 1 : 0);
      const at = v3(Math.cos(a) * r, P - 1, Math.sin(a) * r);
      const len = (h - P + 1) * (i === 0 ? 1 : b.r(0.5, 0.98));
      b.leaf(at, a, deg(b.r(76, 88) - r * 2), len, b.r(0, Math.PI));
    }
  },
  peaceLily(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(h / 3.5, 10, 24));
    const H = h - P;
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const st = b.arc(v3(b.r(-1.5, 1.5), P - 1, b.r(-1.5, 1.5)), yaw, deg(b.r(75, 85)), deg(b.r(45, 65)), H * b.r(0.3, 0.5), 5);
      b.path(st.pts, 0.4, 0.3);
      b.leaf(st.pts[5], yaw, deg(b.r(30, 55)), H * b.r(0.32, 0.42), b.r(-0.2, 0.2));
    }
    const flowers = Math.round(THREE.MathUtils.clamp(h / 22, 2, 5));
    for (let i = 0; i < flowers; i++) {
      const yaw = i * 2.3 + 0.5;
      const st = b.arc(v3(b.r(-2, 2), P - 1, b.r(-2, 2)), yaw, deg(85), deg(78), H * b.r(0.78, 0.95), 4);
      b.path(st.pts, 0.3, 0.25);
      const tip = st.pts[4];
      b.leaf(tip, yaw + Math.PI, deg(80), H * 0.16, 0, "leaf2", 1, "flower");
      b.seg(tip.clone().add(v3(0, H * 0.02, 0)), tip.clone().add(v3(0, H * 0.09, 0)), 0.5, "spadix");
    }
  },
  zzPlant(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(h / 8, 5, 12));
    const H = h - P;
    const leafL = THREE.MathUtils.clamp(h * 0.075, 3.5, 8);
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const st = b.arc(v3(b.r(-2, 2), P - 1, b.r(-2, 2)), yaw, deg(b.r(78, 86)), deg(b.r(55, 72)), H * b.r(0.6, 0.98), 8);
      b.path(st.pts, 0.8, 0.35);
      const pairs = Math.round(THREE.MathUtils.clamp(H / 6, 5, 11));
      for (let k = 0; k < pairs; k++) {
        const u = 0.28 + (0.7 * k) / pairs;
        const at = st.at(u);
        const tan = st.tan(u);
        const side = v3(Math.cos(yaw), 0, -Math.sin(yaw));
        for (const s of [-1, 1]) b.leafAlong(at, side.clone().multiplyScalar(s).addScaledVector(tan, 0.75), leafL * b.r(0.8, 1.05), 0);
      }
      b.leafAlong(st.pts[8], st.tan(0.99), leafL * 0.8, 0);
    }
  },
  rubberPlant(b, w, h, P) {
    const L = THREE.MathUtils.clamp(h * 0.16, 10, 26);
    const stems = h > 130 ? 1 : h > 80 ? 2 : 3;
    for (let s = 0; s < stems; s++) {
      const a = s * 2.1;
      const st = b.arc(v3(Math.cos(a) * 2 * (stems > 1 ? 1 : 0), P - 1, Math.sin(a) * 2 * (stems > 1 ? 1 : 0)), a, deg(b.r(80, 88)), deg(b.r(82, 89)), (h - P) * b.r(0.82, 0.95), 6, 0.04);
      b.path(st.pts, stems === 1 ? 1.4 : 0.8, 0.6, stems === 1 ? "bark" : "stem");
      leafyStem(b, st, stems === 1 ? 0.3 : 0.15, Math.round((h - P) / (stems === 1 ? 6 : 8)) + 2, L, a);
      const tip = st.pts[st.pts.length - 1];
      b.seg(tip, tip.clone().add(v3(0, L * 0.35, 0)), 0.6, "sheath");
    }
  },
  birdOfParadise(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(h / 15, 6, 11));
    const H = h - P;
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const st = b.arc(v3(b.r(-2.5, 2.5), P - 1, b.r(-2.5, 2.5)), yaw, deg(b.r(80, 87)), deg(b.r(62, 75)), H * b.r(0.4, 0.6), 6);
      b.path(st.pts, 0.9, 0.6);
      b.leaf(st.pts[6], yaw + b.r(-0.2, 0.2), deg(b.r(50, 75)), H * b.r(0.38, 0.5), b.r(-0.4, 0.4));
    }
  },
  calathea(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(h / 4, 9, 16));
    const H = h - P;
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const st = b.arc(v3(b.r(-1.5, 1.5), P - 1, b.r(-1.5, 1.5)), yaw, deg(b.r(78, 86)), deg(b.r(55, 72)), H * b.r(0.3, 0.55), 5);
      b.path(st.pts, 0.35, 0.3);
      b.leaf(st.pts[5], yaw, deg(b.r(35, 65)), H * b.r(0.3, 0.42), b.r(-0.3, 0.3));
    }
  },
  pothos(b, w, h, P) {
    // trailing: vines go over the rim and hang down below the pot (y < 0 here)
    const potR = w * 0.18;
    const leafL = THREE.MathUtils.clamp(w * 0.2, 6, 10);
    const n = Math.round(THREE.MathUtils.clamp(h / 7, 8, 16));
    for (let i = 0; i < 4; i++) {
      const yaw = i * GOLDEN;
      const st = b.arc(v3(b.r(-2, 2), P - 1, b.r(-2, 2)), yaw, deg(b.r(40, 70)), deg(b.r(10, 30)), leafL * 1.6, 3);
      b.path(st.pts, 0.25, 0.2);
      for (let k = 1; k <= 3; k++) b.leaf(st.pts[k], yaw + b.r(-0.8, 0.8), deg(b.r(10, 40)), leafL * b.r(0.7, 1), b.r(-0.4, 0.4));
    }
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + b.r(-0.2, 0.2);
      const start = v3(Math.sin(yaw) * potR, P, Math.cos(yaw) * potR);
      const len = (h * 0.95) * (i % 3 === 0 ? b.r(0.85, 1) : b.r(0.35, 0.8));
      const st = b.arc(start, yaw, deg(10), deg(-88), len, 14, 0.06);
      b.path(st.pts, 0.25, 0.2);
      const leaves = Math.max(3, Math.round(len / 5.5));
      for (let k = 0; k < leaves; k++) {
        const at = st.at((k + 0.6) / leaves);
        b.leaf(at, yaw + (k % 2 ? 0.7 : -0.7) + b.r(-0.3, 0.3), deg(b.r(-25, 15)), leafL * b.r(0.6, 1), b.r(-0.4, 0.4));
      }
    }
  },
  stringOfPearls(b, w, h, P) {
    const potR = w * 0.3;
    const n = Math.round(THREE.MathUtils.clamp(h / 3, 14, 28));
    const pearl = 0.5;
    for (let i = 0; i < 45; i++) {
      const a = b.r(0, Math.PI * 2);
      const r = Math.sqrt(b.rand()) * potR;
      b.ball(v3(Math.cos(a) * r, P + b.r(0, 2.5), Math.sin(a) * r), pearl, pearl, pearl, "blob", "sphere", 0, [1, 1, 1]);
    }
    for (let i = 0; i < n; i++) {
      const yaw = b.r(0, Math.PI * 2);
      const start = v3(Math.sin(yaw) * potR, P + 0.5, Math.cos(yaw) * potR);
      const len = h * (i % 4 === 0 ? b.r(0.85, 0.98) : b.r(0.3, 0.85));
      const st = b.arc(start, yaw, deg(-20), deg(-89), len, 12, 0.05);
      const beads = Math.round(len / 1.15);
      for (let k = 0; k < beads; k++) b.ball(st.at(k / beads), pearl, pearl * 1.05, pearl, "blob", "sphere", 0, [b.r(0.92, 1.05), 1, 1]);
    }
  },
  bostonFern(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(w / 2.4, 18, 32));
    const H = h - P;
    const pin = THREE.MathUtils.clamp(w * 0.06, 2.5, 5.5);
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const up = i % 3 === 0;
      const len = (H + w * 0.3) * b.r(0.6, 1);
      const st = b.arc(v3(b.r(-1.5, 1.5), P - 1, b.r(-1.5, 1.5)), yaw, deg(up ? b.r(70, 82) : b.r(45, 65)), deg(up ? b.r(-5, 20) : b.r(-50, -25)), len, 10);
      b.path(st.pts, 0.25, 0.15);
      const steps = 16;
      const side = v3(Math.cos(yaw), 0, -Math.sin(yaw));
      for (let k = 1; k < steps; k++) {
        const u = k / steps;
        const at = st.at(u);
        const tan = st.tan(u);
        const l = pin * Math.pow(Math.sin(Math.PI * (0.15 + 0.85 * u)), 0.6);
        for (const s of [-1, 1]) b.leafAlong(at, side.clone().multiplyScalar(s).addScaledVector(tan, 0.35), l, 0);
      }
    }
  },
  kentiaPalm(b, w, h, P) {
    const n = Math.round(THREE.MathUtils.clamp(h / 14, 5, 11));
    const H = h - P;
    const leafL = THREE.MathUtils.clamp(h * 0.17, 8, 30);
    for (let i = 0; i < n; i++) {
      const yaw = i * GOLDEN;
      const len = H * b.r(0.7, 1.05);
      const st = b.arc(v3(b.r(-2, 2), P - 1, b.r(-2, 2)), yaw, deg(b.r(76, 86)), deg(b.r(-5, 20)), len, 10);
      b.path(st.pts, 0.6, 0.25);
      const side = v3(Math.cos(yaw), 0, -Math.sin(yaw));
      const steps = 16;
      for (let k = 0; k < steps; k++) {
        const u = 0.3 + (0.7 * k) / steps;
        const at = st.at(u);
        const tan = st.tan(u);
        const l = leafL * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, (u - 0.3) / 0.75 + 0.15)));
        for (const s of [-1, 1]) b.leafAlong(at, side.clone().multiplyScalar(s).addScaledVector(tan, 0.6).add(v3(0, -0.15, 0)), l, s * 0.3);
      }
    }
  },
  yucca(b, w, h, P, size) {
    const H = h - P;
    const canes = size === "tall" ? [1, 0.72, 0.5] : [1, 0.65];
    canes.forEach((f, ci) => {
      const a = ci * 2.2 + 0.4;
      const top = H * 0.62 * f;
      const st = b.arc(v3(Math.cos(a) * 2.5, P - 1, Math.sin(a) * 2.5), a, deg(b.r(80, 86)), deg(b.r(80, 86)), top, 4);
      b.path(st.pts, 3.2 * Math.min(1, h / 120), 2.6 * Math.min(1, h / 120), "bark");
      const crown = st.pts[4];
      const count = 26;
      const L = H * 0.33;
      for (let k = 0; k < count; k++) {
        const u = k / count;
        b.leaf(crown, k * GOLDEN, deg(THREE.MathUtils.lerp(-25, 85, u) + b.r(-8, 8)), L * b.r(0.65, 1), b.r(-0.3, 0.3));
      }
    });
  },
  olive(b, w, h, P) {
    const H = h - P;
    const trunkTop = P + H * 0.42;
    const trunk = b.arc(v3(0, P - 1, 0), b.r(0, 6), deg(84), deg(88), trunkTop - P + 1, 6, 0.15);
    b.path(trunk.pts, THREE.MathUtils.clamp(h / 70, 0.8, 2.6), THREE.MathUtils.clamp(h / 100, 0.6, 1.8), "bark");
    const c = v3(0, trunkTop + (h - trunkTop) * 0.5, 0);
    const rx = w * 0.45;
    const ry = (h - trunkTop) * 0.48;
    const top = trunk.pts[6];
    for (let i = 0; i < 6; i++) {
      const a = i * GOLDEN;
      const end = c.clone().add(v3(Math.cos(a) * rx * 0.6, b.r(-0.3, 0.6) * ry, Math.sin(a) * rx * 0.6));
      b.path([top, top.clone().lerp(end, 0.5).add(v3(0, 2, 0)), end], THREE.MathUtils.clamp(h / 160, 0.4, 1), 0.25, "bark");
    }
    const count = Math.round(THREE.MathUtils.clamp(rx * ry * 0.9, 220, 900));
    const L = THREE.MathUtils.clamp(h * 0.04, 4, 7.5);
    for (let i = 0; i < count; i++) {
      const dir = v3(b.r(-1, 1), b.r(-1, 1), b.r(-1, 1)).normalize();
      const rr = 0.55 + 0.45 * Math.sqrt(b.rand());
      const at = c.clone().add(v3(dir.x * rx * rr, dir.y * ry * rr, dir.z * rx * rr));
      const out = dir.clone().add(v3(b.r(-0.6, 0.6), b.r(-0.2, 0.8), b.r(-0.6, 0.6)));
      b.leafAlong(at, out, L * b.r(0.75, 1.1), b.r(-1, 1));
      // silvery undersides catch the light
      if (b.rand() < 0.3) b.parts[b.parts.length - 1].tint = [1.12, 1.14, 1.1];
    }
  },
  bonsai(b, w, h, P) {
    const H = h - P;
    const s = h / 30;
    const pts = [v3(0, P - 1, 0), v3(2 * s, P + H * 0.2, 0.5 * s), v3(-1.5 * s, P + H * 0.42, 0), v3(1 * s, P + H * 0.62, -0.5 * s), v3(-0.5 * s, P + H * 0.78, 0)];
    b.path(pts, 1.6 * s, 0.5 * s, "bark");
    const pads = [
      { from: 2, to: v3(-w * 0.34, P + H * 0.5, 1 * s), r: 4.5 },
      { from: 1, to: v3(w * 0.33, P + H * 0.38, -1 * s), r: 4 },
      { from: 3, to: v3(w * 0.18, P + H * 0.7, 2 * s), r: 4 },
      { from: 4, to: v3(-0.5 * s, P + H * 0.85, 0), r: 5 },
    ];
    for (const p of pads) {
      b.path([pts[p.from], pts[p.from].clone().lerp(p.to, 0.5).add(v3(0, 1 * s, 0)), p.to], 0.5 * s, 0.25 * s, "bark");
      const R = p.r * s;
      for (let k = 0; k < 9; k++) {
        const a = b.r(0, Math.PI * 2);
        const r = b.r(0, R * 0.8);
        const t = b.r(0.85, 1.1);
        b.ball(p.to.clone().add(v3(Math.cos(a) * r, b.r(0, R * 0.3), Math.sin(a) * r * 0.8)), R * b.r(0.45, 0.7), R * b.r(0.25, 0.35), R * b.r(0.45, 0.65), "blob", "sphere", a, [t, t, t]);
      }
    }
  },
  succulents(b, w, h, P) {
    const R = w;
    const rosettes = w < 18 ? [{ x: 0, z: 0, r: w * 0.42 }] : layoutRosettes(b, R * 0.36, w < 33 ? 5 : 8);
    const tints: Array<[number, number, number]> = [[1, 1, 1], [1.12, 0.92, 1.05], [0.85, 1.05, 0.9], [1.05, 1, 1.15], [0.95, 1.08, 0.95]];
    rosettes.forEach((ro, ri) => {
      const tint = tints[ri % tints.length];
      const layers = 3;
      for (let l = 0; l < layers; l++) {
        const per = 9 - l * 2;
        const lr = ro.r * (1 - l * 0.28);
        for (let k = 0; k < per; k++) {
          const a = (k / per) * Math.PI * 2 + l * 0.4;
          const pitch = deg(15 + l * 28);
          const len = lr * 0.62;
          const at = v3(ro.x + Math.cos(a) * lr * 0.25, P + l * ro.r * 0.12, ro.z + Math.sin(a) * lr * 0.25);
          const dir = v3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
          const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), dir);
          b.parts.push({ g: "sphere", m: "blob", matrix: new THREE.Matrix4().compose(at.clone().addScaledVector(dir, len * 0.6), q, v3(len * 0.42, len * 0.2, len * 0.65)), tint });
        }
      }
    });
    if (w >= 18)
      for (let i = 0; i < 18; i++) {
        const a = b.r(0, Math.PI * 2);
        const r = b.r(0.2, 0.9) * R * 0.4;
        b.ball(v3(Math.cos(a) * r, P, Math.sin(a) * r), b.r(0.6, 1.2), 0.5, b.r(0.6, 1.2), "pebble");
      }
  },
  cactus(b, w, h, P, size) {
    const H = h - P;
    if (size === "small" || h < 35) {
      b.ball(v3(0, P - 1, 0), w * 0.42, H + 1, w * 0.42, "blob", "barrel");
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1;
        b.ball(v3(Math.cos(a) * w * 0.12, P + H * 0.97, Math.sin(a) * w * 0.12), 1.2, 0.9, 1.2, "bloom");
      }
    } else if (size === "medium" || h < 100) {
      const cols = [[0, 0.06, 1, 0.13], [0.2, -0.12, 0.72, 0.11], [-0.2, -0.12, 0.52, 0.1]];
      for (const [x, z, f, r] of cols) b.ball(v3(x * w, P - 1, z * w), r * w, H * f + 1, r * w, "blob", "column");
    } else {
      // a branching cactus: arms turned to different sides, so it reads from every angle
      const r = w * 0.11;
      b.ball(v3(0, P - 1, 0), r, H + 1, r, "blob", "column");
      for (const [yaw, at, up] of [[0.4, 0.38, 0.4], [0.4 + Math.PI * 0.85, 0.5, 0.32], [0.4 + Math.PI * 1.45, 0.3, 0.22]] as const) {
        const y = P + H * at;
        const dir = v3(Math.cos(yaw), 0, Math.sin(yaw));
        const out = w * 0.3;
        const ar = r * 0.72;
        b.parts.push({ g: "cyl", m: "blob", matrix: new THREE.Matrix4().compose(v3(0, y, 0), new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().add(v3(0, 0.35, 0)).normalize()), v3(ar, out * 1.05, ar)) });
        b.ball(dir.clone().multiplyScalar(out).add(v3(0, y + ar * 0.2, 0)), ar, H * up, ar, "blob", "column");
      }
    }
  },
};

function layoutRosettes(b: Builder, R: number, n: number) {
  const out: Array<{ x: number; z: number; r: number }> = [{ x: 0, z: 0, r: R * 0.5 }];
  for (let i = 1; i < n; i++) {
    const a = i * GOLDEN;
    const d = R * (0.55 + 0.4 * b.rand());
    out.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: R * b.r(0.28, 0.42) });
  }
  return out;
}

/** Bounding boxes of the unit geometries, for fitting. Leaves come from their spec. */
export function unitBounds(species: PlantSpecies): Record<PlantGeom, THREE.Box3> {
  const leafBox = (spec: LeafSpec) => {
    let mx = 0;
    for (let i = 0; i <= 40; i++) {
      const t = (spec.tStart ?? 0) + ((1 - (spec.tStart ?? 0)) * i) / 40;
      mx = Math.max(mx, spec.outer(t));
    }
    const arch = spec.arch ?? 0;
    return new THREE.Box3(v3(-mx, Math.min(0, -arch), spec.tStart ?? 0), v3(mx, Math.max(0, (spec.fold ?? 0) * mx, -arch), 1));
  };
  return {
    leaf: leafBox(leafSpecOf(species, "leaf")),
    leaf2: leafBox(leafSpecOf(species, "leaf2")),
    cyl: new THREE.Box3(v3(-1, 0, -1), v3(1, 1, 1)),
    sphere: new THREE.Box3(v3(-1, -1, -1), v3(1, 1, 1)),
    column: new THREE.Box3(v3(-1, 0, -1), v3(1, 1, 1)),
    barrel: new THREE.Box3(v3(-1, 0, -1), v3(1, 1, 1)),
  };
}

export function seedOf(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Generate a plant that fills exactly width × depth × height (cm). `seed` makes
 * each placed plant a little different, the way real ones are.
 */
export function buildPlant(opts: { species: PlantSpecies; size?: string; widthCm: number; depthCm: number; heightCm: number; potStyle?: PotStyle; potCm?: number; hanging?: boolean; seed: number }): PlantModelData {
  const { species, widthCm: w, depthCm: d, heightCm: h } = opts;
  const style = opts.potStyle ?? "cylinder";
  const trailing = !!PLANT_SPECIES[species].trailing;
  const hanging = !!opts.hanging;
  const { widthCm: potW, depthCm: potD } = potSpan({ widthCm: w, depthCm: d, heightCm: h, params: { plantSpecies: species, potStyle: style, potCm: opts.potCm } });
  const shape = potShape(style, potW);
  const P = shape.heightCm * shape.soil;
  const size = opts.size ?? (h > 130 ? "tall" : h > 60 ? "medium" : "small");
  const b = new Builder(mulberry32(opts.seed || 1));
  // trailing plants: their trails take the height, so generate them that long
  GEN[species](b, w, trailing ? h - shape.heightCm * (hanging ? 1.6 : 1) : h, P, size);
  const ropeTop = hanging ? P + h * 0.4 : 0;
  if (hanging) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.seg(v3(Math.cos(a) * potW * 0.47, shape.heightCm * 0.95, Math.sin(a) * potW * 0.47), v3(0, ropeTop, 0), 0.25, "rope");
    }
    b.ball(v3(0, ropeTop, 0), 1, 1, 1, "rope");
  }

  // fit: foliage bounds (with the pot) map onto the stored box
  const ub = unitBounds(species);
  const box = new THREE.Box3(v3(0, 0, 0), v3(0, shape.heightCm, 0));
  const tmp = new THREE.Box3();
  for (const p of b.parts) box.union(tmp.copy(ub[p.g]).applyMatrix4(p.matrix));
  const fx = box.max.x - box.min.x;
  const fz = box.max.z - box.min.z;
  const sx = fx > 0 ? w / fx : 1;
  const sz = fz > 0 ? d / fz : 1;
  const sy = h / Math.max(1e-3, box.max.y - box.min.y);
  const fit = new THREE.Matrix4().makeTranslation(0, -box.min.y * sy, 0)
    .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
    .multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2));
  for (const p of b.parts) p.matrix.premultiply(fit);
  // the pot moves with the stems when the foliage leans to one side
  const potAt = v3(0, 0, 0).applyMatrix4(fit);
  potAt.x = THREE.MathUtils.clamp(potAt.x, -w / 2 + potW / 2, w / 2 - potW / 2);
  potAt.z = THREE.MathUtils.clamp(potAt.z, -d / 2 + potD / 2, d / 2 - potD / 2);
  return {
    parts: b.parts,
    pot: { style, widthCm: potW, depthCm: potD, x: potAt.x, z: potAt.z, y0: -box.min.y * sy, heightCm: shape.heightCm * sy },
    topDressing: species === "cactus" || species === "succulents" ? "gravel" : species === "bonsai" ? "moss" : "soil",
  };
}
