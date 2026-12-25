"use client";

import * as THREE from "three";
import type { ClockFace, ClockStyle, FurniturePlacement } from "@/lib/types";
import { clockDef, clockFace } from "@/lib/furniture/clocks";
import { dressKit, placeAt, slab, type DressKit, type DressMat } from "../dressing/shapes";
import { C, type Size } from "./parts";

/** Wall clocks, one recipe for each design. They all show ten past ten. The back is at -d/2, the front at d/2. */

type Pt = [number, number];

/** Marks and hands in "cloth" are near-black, whatever the clock's colours; in its own materials they take those. */
const tint = (mat: DressMat) => (mat === "cloth" ? "#26241f" : C);

/* ---------------------------------- Figures --------------------------------- */

const rev = (pts: Pt[]) => pts.map(([x, y]): Pt => [1 - x, 1.5 - y]);
const SIX: Pt[] = [[0.76, 1.5], [0.4, 1.16], [0.12, 0.62], [0.16, 0.2], [0.5, 0], [0.86, 0.2], [0.86, 0.66], [0.5, 0.86], [0.17, 0.62]];
const oval = (cy: number, rx: number, ry: number): Pt[] => Array.from({ length: 9 }, (_, i) => [0.5 + rx * Math.sin((i / 8) * Math.PI * 2), cy + ry * Math.cos((i / 8) * Math.PI * 2)]);

/** The strokes of each figure in a box 1 wide and 1.5 high: `c` are curves, `l` straight lines. */
const FIGURES: Record<string, { w: number; c?: Pt[][]; l?: Pt[][] }> = {
  "0": { w: 1, c: [oval(0.75, 0.42, 0.75)] },
  "1": { w: 0.6, l: [[[0.05, 1.2], [0.4, 1.5], [0.4, 0]]] },
  "2": { w: 1, c: [[[0.08, 1.12], [0.24, 1.42], [0.56, 1.5], [0.86, 1.26], [0.78, 0.84], [0.4, 0.4], [0.06, 0]]], l: [[[0.06, 0], [0.94, 0]]] },
  "3": { w: 1, c: [[[0.1, 1.34], [0.44, 1.5], [0.8, 1.28], [0.72, 0.92], [0.4, 0.82]], [[0.4, 0.82], [0.8, 0.68], [0.88, 0.3], [0.5, 0], [0.08, 0.18]]] },
  "4": { w: 1, l: [[[0.72, 0], [0.72, 1.5], [0.04, 0.42], [0.98, 0.42]]] },
  "5": { w: 1, l: [[[0.84, 1.5], [0.24, 1.5], [0.16, 0.82]]], c: [[[0.16, 0.82], [0.5, 0.95], [0.86, 0.72], [0.84, 0.22], [0.46, 0], [0.08, 0.18]]] },
  "6": { w: 1, c: [SIX] },
  "7": { w: 0.95, l: [[[0.05, 1.5], [0.92, 1.5], [0.34, 0]]] },
  "8": { w: 1, c: [oval(1.14, 0.33, 0.36), oval(0.39, 0.41, 0.39)] },
  "9": { w: 1, c: [rev(SIX)] },
  I: { w: 0.4, l: [[[0.2, 0], [0.2, 1.5]]] },
  V: { w: 1, l: [[[0.05, 1.5], [0.5, 0], [0.95, 1.5]]] },
  X: { w: 1, l: [[[0.05, 0], [0.95, 1.5]], [[0.05, 1.5], [0.95, 0]]] },
};
const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/** Writes `text` h high with its middle on (0, 0) of a kit that is then moved into place. */
function figures(mat: DressMat, text: string, h: number, thick: number, z = 0): DressKit {
  const k = dressKit(1);
  const s = h / 1.5;
  const gap = 0.24;
  const total = [...text].reduce((a, ch) => a + FIGURES[ch].w, 0) + gap * (text.length - 1);
  let x = -total / 2;
  const put = ([px, py]: Pt): THREE.Vector3 => new THREE.Vector3((x + px) * s, (py - 0.75) * s, z + 0.1);
  for (const ch of text) {
    const f = FIGURES[ch];
    for (const line of f.l ?? []) for (let i = 1; i < line.length; i++) k.beam(mat, tint(mat), put(line[i - 1]).toArray(), put(line[i]).toArray(), thick, 0.3);
    for (const curve of f.c ?? []) {
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve.map(put)), curve.length * 3, thick / 2, 5, false);
      g.scale(1, 1, 0.5);
      k.add(mat, tint(mat), g);
    }
    x += f.w + gap;
  }
  return k;
}

/* ------------------------------ Faces and hands ----------------------------- */

interface Dial {
  /** Middle of the face, its front, and its radius. */
  cx?: number;
  cy: number;
  z: number;
  r: number;
  mat: DressMat;
  face: ClockFace;
  /** Heavier or lighter than usual. */
  weight?: number;
  minutes?: boolean;
}

/** Puts something at each hour (or minute): built pointing at twelve, then turned round the middle. */
function round(k: DressKit, n: number, cx: number, cy: number, z: number, build: (one: DressKit, i: number) => void) {
  for (let i = 0; i < n; i++) {
    const one = dressKit(i + 1);
    build(one, i);
    k.absorb(one, new THREE.Matrix4().makeTranslation(cx, cy, z).multiply(new THREE.Matrix4().makeRotationZ((-i / n) * Math.PI * 2)));
  }
}

function hours(k: DressKit, { cx = 0, cy, z, r, mat, face, weight = 1, minutes = true }: Dial) {
  const out = r * 0.9;
  if (face === "plain") return;
  if (minutes && face !== "dots") round(k, 60, cx, cy, z, (one, i) => (i % 5 || face !== "marks") && one.box(mat, tint(mat), -0.13 * weight, 0.13 * weight, out - r * 0.045, out, 0, 0.12));
  if (face === "marks") return round(k, 12, cx, cy, z, (one, i) => one.box(mat, tint(mat), -r * 0.022 * weight, r * 0.022 * weight, out - r * (i % 3 ? 0.13 : 0.19), out, 0, 0.14));
  if (face === "dots") return round(k, 12, cx, cy, z, (one, i) => one.rod(mat, tint(mat), [0, out - r * 0.06, 0], [0, out - r * 0.06, 0.3], r * (i % 3 ? 0.03 : 0.05) * weight, undefined, 16));
  const h = r * (face === "roman" ? 0.21 : 0.2);
  const at = out - r * 0.09 - h / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const text = face === "roman" ? ROMAN[i] : String(i || 12);
    const m = new THREE.Matrix4().makeTranslation(cx + Math.sin(a) * at, cy + Math.cos(a) * at, z);
    // Roman numerals stand round the edge, figures stay upright
    if (face === "roman") m.multiply(new THREE.Matrix4().makeRotationZ(-a));
    k.absorb(figures(mat, text, h, h * 0.13 * weight), m);
  }
}

const TEN = -Math.PI / 3 + 0.09;
const PAST = Math.PI / 3;

/** Hour and minute hands at ten past ten, tapering, and a second hand when it has a colour. */
function hands(k: DressKit, { cx = 0, cy, z, r }: Pick<Dial, "cx" | "cy" | "z" | "r">, mat: DressMat, o: { wide?: number; second?: string; lollipop?: boolean } = {}) {
  const wide = r * 0.055 * (o.wide ?? 1);
  for (const [a, len, t, lift] of [[TEN, 0.5, 1.25, 0.35], [PAST, 0.76, 0.85, 0.75]] as const)
    slab(k, mat, tint(mat), [[-wide * t * 0.5, -r * 0.14], [wide * t * 0.5, -r * 0.14], [wide * t * 0.36, r * len], [-wide * t * 0.36, r * len]], 0.3, new THREE.Matrix4().makeTranslation(cx, cy, z + lift).multiply(new THREE.Matrix4().makeRotationZ(-a)));
  if (o.second) {
    const a = Math.PI * 1.17;
    const at = (d: number, dz = 1.2): [number, number, number] => [cx + Math.sin(a) * d * r, cy + Math.cos(a) * d * r, z + dz];
    k.rod("leather", o.second, at(-0.2), at(o.lollipop ? 0.62 : 0.78), r * 0.012, undefined, 6);
    if (o.lollipop) k.rod("leather", o.second, at(0.6, 1.1), at(0.6, 1.35), r * 0.075, undefined, 20);
    k.rod("leather", o.second, [cx, cy, z], [cx, cy, z + 1.4], r * 0.035, undefined, 16);
  } else k.rod(mat, tint(mat), [cx, cy, z], [cx, cy, z + 1.2], r * 0.045, undefined, 18);
}

/** A disc facing the room. */
const disc = (k: DressKit, mat: DressMat, cy: number, z0: number, z1: number, r: number, seg = 56) => k.rod(mat, C, [0, cy, z0], [0, cy, z1], r, r, seg);

/** A rim turned from its outline [radius, distance out from the wall]. */
const rim = (k: DressKit, mat: DressMat, cy: number, back: number, outline: Pt[]) => k.turned(mat, C, [0, cy, back], outline, 64, { rot: [Math.PI / 2, 0, 0] });

type ClockRecipe = (k: DressKit, s: { w: number; d: number; h: number; r: number; cy: number; back: number; front: number; face: ClockFace }) => void;

/* ---------------------------------- Designs --------------------------------- */

const CLOCK_RECIPES: Record<ClockStyle, ClockRecipe> = {
  classic(k, { d, r, cy, back, front, face }) {
    disc(k, "accent", cy, back, front - 1.6, r * 0.93, 48);
    k.ring("main", C, [0, cy, 0], r - d * 0.36, d * 0.36, { seg: 56, tubeSeg: 12 });
    disc(k, "main", cy, back, back + 1, r * 0.98, 48);
    const dial = { cy, z: front - 1.6, r: r * 0.96 };
    hours(k, { ...dial, mat: "main", face });
    hands(k, dial, "main", { second: "#b8473f" });
  },

  station(k, { d, r, cy, back, front, face }) {
    disc(k, "accent", cy, back, front - 2.6, r * 0.92);
    rim(k, "main", cy, back, [[r * 0.94, 0], [r, d * 0.12], [r, d * 0.8], [r * 0.97, d * 0.96], [r * 0.93, d], [r * 0.9, d * 0.94], [r * 0.9, d * 0.5]]);
    const dial = { cy, z: front - 2.6, r: r * 0.93 };
    hours(k, { ...dial, mat: "main", face, weight: 1.9 });
    hands(k, dial, "main", { wide: 1.7, second: "#c4342b", lollipop: true });
  },

  porthole(k, { d, r, cy, back, front, face }) {
    disc(k, "accent", cy, back, front - d * 0.55, r * 0.8);
    rim(k, "main", cy, back, [[r * 0.98, 0], [r, d * 0.08], [r * 0.99, d * 0.2], [r * 0.93, d * 0.26], [r * 0.94, d * 0.7], [r * 0.91, d * 0.92], [r * 0.86, d], [r * 0.81, d * 0.92], [r * 0.79, d * 0.42]]);
    round(k, 6, 0, cy, back, (one) => one.ball("main", C, [0, r * 0.955, d * 0.24], [r * 0.03, r * 0.03, d * 0.05], 10));
    const dial = { cy, z: front - d * 0.55, r: r * 0.84 };
    hours(k, { ...dial, mat: "cloth", face });
    ink(k, dial);
  },

  skeleton(k, { r, cy, back, front, face }) {
    const z = 0;
    for (const [q, t] of [[0.965, 0.035], [0.62, 0.022]] as const) {
      const g = new THREE.TorusGeometry(r * q, r * t, 8, 72);
      g.scale(1, 1, Math.min(1, (front - back) / 3 / (r * t)));
      g.translate(0, cy, z);
      k.add("main", C, g);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      k.rod("main", C, [Math.cos(a) * r * 0.12, cy + Math.sin(a) * r * 0.12, z], [Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, z], r * 0.011, undefined, 8);
    }
    disc(k, "main", cy, back, front - 1.4, r * 0.13, 32);
    // numerals reach from ring to ring
    if (face === "marks") round(k, 12, 0, cy, z, (one, i) => one.box("main", C, -r * (i % 3 ? 0.018 : 0.03), r * (i % 3 ? 0.018 : 0.03), r * 0.62, r * 0.95, -0.5, 0.5));
    else
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const m = new THREE.Matrix4().makeTranslation(Math.sin(a) * r * 0.79, cy + Math.cos(a) * r * 0.79, z).multiply(new THREE.Matrix4().makeRotationZ(-a));
        k.absorb(figures("main", face === "roman" ? ROMAN[i] : String(i || 12), r * (face === "roman" ? 0.31 : 0.25), r * 0.036), m);
      }
    hands(k, { cy, z: front - 1.4, r: r * 0.8 }, "accent", { wide: 1.1 });
  },

  sunburst(k, { d, r, cy, back, front, face }) {
    const inner = r * 0.36;
    round(k, 48, 0, cy, back + d * 0.35, (one, i) => {
      const len = i % 4 === 0 ? 1 : i % 2 ? 0.7 : 0.85;
      const half = i % 2 ? r * 0.011 : r * 0.02;
      slab(one, "main", C, [[-half, inner * 0.8], [half, inner * 0.8], [half * 0.35, r * len], [-half * 0.35, r * len]], i % 2 ? 0.5 : 1, placeAt(0, 0, i % 2 ? -0.5 : 0));
    });
    disc(k, "accent", cy, back, front - 1.5, inner * 0.95, 48);
    rim(k, "main", cy, back, [[inner * 1.02, 0], [inner * 1.06, d * 0.4], [inner * 1.02, d * 0.85], [inner * 0.94, d * 0.9], [inner * 0.92, d * 0.6]]);
    const dial = { cy, z: front - 1.5, r: inner * 0.95 };
    hours(k, { ...dial, mat: "cloth", face, minutes: false, weight: 1.2 });
    ink(k, dial, 1.2);
  },

  ballSpoke(k, { d, r, cy, back, front }) {
    const ball = Math.min(d * 0.45, r * 0.115);
    round(k, 12, 0, cy, back + ball, (one) => {
      one.rod("metal", C, [0, r * 0.1, 0], [0, r - ball * 1.6, 0], 0.35, undefined, 8);
      one.ball("main", C, [0, r - ball, 0], ball, 20);
    });
    k.turned("metal", C, [0, cy, back], [[0, 0], [r * 0.2, 0], [r * 0.2, d * 0.3], [r * 0.16, d * 0.55], [0, d * 0.62]], 36, { rot: [Math.PI / 2, 0, 0] });
    hands(k, { cy, z: front - 1.6, r: r * 0.92 }, "accent", { wide: 1.3 });
    k.rod("accent", C, [0, cy, back + d * 0.5], [0, cy, front - 1.5], r * 0.04, undefined, 14);
  },

  disc(k, { d, r, cy, back, front, face }) {
    rim(k, "main", cy, back, [[r * 0.9, 0], [r, d * 0.3], [r, d * 0.55], [r * 0.97, d * 0.68], [0, d * 0.7]]);
    disc(k, "main", cy, back, back + 0.3, r * 0.9);
    const dial = { cy, z: front - d * 0.3, r: r * 0.95 };
    hours(k, { ...dial, mat: "accent", face, minutes: false });
    hands(k, dial, "accent", { wide: 0.9 });
  },

  hoop(k, { d, r, cy, back, front, face }) {
    const t = Math.min(d * 0.25, r * 0.024);
    k.ring("main", C, [0, cy, back + d * 0.4], r - t, t, { seg: 80, tubeSeg: 10 });
    // the face hangs in the bottom of the hoop
    const fr = r * 0.52;
    const y = cy - r + 2 * t + fr;
    disc(k, "accent", y, back, front - 1.6, fr);
    const dial = { cy: y, z: front - 1.6, r: fr };
    hours(k, { ...dial, mat: "main", face, minutes: false });
    hands(k, dial, "main", { wide: 1.1 });
  },

  square(k, { w, h, cy, back, front, face }) {
    const half = Math.min(w, h) / 2;
    k.pad("main", C, -w / 2, w / 2, 0, h, back, front - 0.8, Math.min(w, h) * 0.06);
    k.pad("accent", C, -w / 2 + half * 0.1, w / 2 - half * 0.1, half * 0.1, h - half * 0.1, back + 1, front - 0.4, 0.4);
    const dial = { cy, z: front - 0.45, r: half * 0.9 };
    hours(k, { ...dial, mat: "main", face, weight: 1.1 });
    const fine = dressKit(2);
    hands(fine, { ...dial, z: 0 }, "main", { second: "#b8473f" });
    k.absorb(fine, new THREE.Matrix4().makeTranslation(0, 0, dial.z).multiply(new THREE.Matrix4().makeScale(1, 1, 0.35)));
  },

  pendulum(k, { w, d, h, back, front, face }) {
    const f = w * 0.07;
    const z = front - 1.4;
    const top = h - f * 0.9;
    k.box("main", C, -w / 2 + f * 0.4, w / 2 - f * 0.4, f * 0.6, top, back, back + 1.2);
    for (const s of [-1, 1]) k.box("main", C, s * (w / 2 - f * 0.4), s * (w / 2 - f * 1.3), f * 0.6, top, back, z);
    k.box("main", C, -w / 2, w / 2, 0, f, back, front);
    k.box("main", C, -w / 2, w / 2, h - f, h, back, front);
    k.box("main", C, -w / 2 + f * 0.3, w / 2 - f * 0.3, h - f * 1.6, h - f, back, front - 0.5);
    // the dial fills the top, over a window with the pendulum behind it
    const r = w / 2 - f * 1.5;
    const cy = h - f * 2.1 - r;
    const low = cy - r - f * 0.7;
    k.box("main", C, -w / 2 + f, w / 2 - f, low, h - f * 1.5, back + d * 0.35, z - 1.2);
    k.box("main", C, -w / 2 + f, w / 2 - f, low - f * 0.6, low, back, z);
    disc(k, "accent", cy, z - 1.3, z - 0.7, r);
    k.ring("shiny", "#c9a24a", [0, cy, z - 0.7], r, 0.5, { seg: 56, tubeSeg: 8 });
    const dial = { cy, z: z - 0.7, r: r * 0.98 };
    hours(k, { ...dial, mat: "cloth", face });
    ink(k, dial);
    const bob = w * 0.15;
    const by = f * 1.6 + bob * 1.6;
    k.rod("shiny", "#c9a24a", [w * 0.03, low, z - d * 0.4], [w * 0.09, by, z - d * 0.4], 0.3, undefined, 8);
    k.rod("shiny", "#c9a24a", [w * 0.09, by, z - d * 0.4 - 0.5], [w * 0.09, by, z - d * 0.4 + 0.5], bob, undefined, 32);
    k.box("glass", "#dfe7e6", -w / 2 + f * 1.3, w / 2 - f * 1.3, f, low - f * 0.6, z - 0.7, z - 0.4);
  },

  stickOn(k, { w, d, h, r, cy, back, front, face }) {
    const z = back;
    const thick = Math.min(1, d * 0.5);
    if (face === "marks")
      round(k, 12, 0, cy, z, (one, i) => one.box("main", C, -r * (i % 3 ? 0.022 : 0.034), r * (i % 3 ? 0.022 : 0.034), r * (i % 3 ? 0.86 : 0.76), r, 0, thick));
    else if (face === "dots") round(k, 12, 0, cy, z, (one, i) => one.rod("main", C, [0, r * (i % 3 ? 0.965 : 0.95), 0], [0, r * (i % 3 ? 0.965 : 0.95), thick], r * (i % 3 ? 0.035 : 0.05), undefined, 24));
    else
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const size = r * 0.21;
        k.absorb(figures("main", face === "roman" ? ROMAN[i] : String(i || 12), size, size * 0.13), new THREE.Matrix4().makeTranslation(Math.sin(a) * (w / 2 - size * 0.55), cy + Math.cos(a) * (h / 2 - size * 0.5), z + 0.2));
      }
    disc(k, "accent", cy, back, front - 1, r * 0.055, 28);
    const flat = dressKit(2);
    hands(flat, { cy, z: 0, r: r * 0.72 }, "accent", { wide: 0.9 });
    k.absorb(flat, new THREE.Matrix4().makeTranslation(0, 0, front - 1).multiply(new THREE.Matrix4().makeScale(1, 1, 0.8)));
  },

  digital(k, { w, h, back, front }) {
    k.pad("accent", C, -w / 2, w / 2, 0, h, back, front - 0.6, 1.2);
    k.box("main", C, -w / 2 + 0.8, w / 2 - 0.8, 0.8, h - 0.8, back + 1, front - 0.3);
    // seven strokes to a figure: top, top left, top right, middle, bottom left, bottom right, bottom
    const LIT: Record<string, number[]> = { "1": [2, 5], "0": [0, 1, 2, 4, 5, 6] };
    const fh = h * 0.6;
    const fw = Math.min(fh * 0.52, w * 0.15);
    const t = fh * 0.09;
    const y0 = (h - fh) / 2;
    const z = front - 0.3;
    const bar = (x0: number, x1: number, a: number, b: number) => k.box("glow", C, x0, x1, a, b, z, z + 0.25);
    for (const [ch, at] of [["1", -1.85], ["0", -0.72], ["1", 0.72], ["0", 1.85]] as const) {
      const x = at * fw * 1.32;
      const [l, r] = [x - fw / 2, x + fw / 2];
      const mid = y0 + fh / 2;
      for (const s of LIT[ch]) {
        if (s === 0 || s === 3 || s === 6) bar(l + t * 0.6, r - t * 0.6, y0 + (s === 0 ? fh - t : s === 3 ? fh / 2 - t / 2 : 0), y0 + (s === 0 ? fh : s === 3 ? fh / 2 + t / 2 : t));
        else bar(s === 1 || s === 4 ? l : r - t, s === 1 || s === 4 ? l + t : r, s < 3 ? mid + t * 0.25 : y0 + t * 0.4, s < 3 ? y0 + fh - t * 0.4 : mid - t * 0.25);
      }
    }
    for (const f of [0.32, 0.68]) bar(-t / 2, t / 2, y0 + fh * f - t / 2, y0 + fh * f + t / 2);
  },
};

/** Near-black hands, on clocks whose colours are used for the case and the face. */
function ink(k: DressKit, dial: Pick<Dial, "cy" | "z" | "r">, wide = 1) {
  hands(k, dial, "cloth", { wide });
}

/** A clock, filling w x d x h. */
export function buildClock(k: DressKit, { w, d, h }: Size, p: Pick<FurniturePlacement, "params">) {
  const recipe = CLOCK_RECIPES[clockDef(p).style];
  recipe(k, { w, d, h, r: Math.min(w, h) / 2, cy: h / 2, back: -d / 2, front: d / 2, face: clockFace(p) });
}
