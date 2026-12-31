"use client";

import * as React from "react";
import * as THREE from "three";
import type { CandleKind } from "@/lib/types";
import { FLOOR_LANTERNS, LANTERN_WAX, candlesInRow } from "@/lib/furniture/ornaments";
import { mulberry32 } from "@/lib/materials/patterns";
import type { DecorMats, Extras } from "./DecorModel";
import { CandleFlame } from "./CandleFlame";
import { petal } from "./ornaments";
import { usePieceOn } from "./Powered";
import { block, drum, joined, moulded, smooth, tube, turned, type P2, type P3 } from "./shaping";

/**
 * Candles and what they stand in. Each design (lib/furniture/ornaments.ts) is
 * worked out here as plain shapes that fill width x depth x height, the tip of
 * the tallest wick reaching the top.
 */

const e = (r: number, y: number): P2[] => [[r, y], [r, y]];
/** The wick stands this far above the wax. */
const WICK = 1.2;

type Made = "metal" | "accent" | "glass" | "water" | "green" | "label" | "tin" | "wax";

export interface Wax {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  seed: number;
  drips?: number;
  /** Its shape, when it isn't a plain pillar. "none" is only a wick, in wax drawn with the holder. */
  body?: "twist" | "bubble" | "none";
}
export interface CandleSet {
  parts: Array<{ made: Made; g: THREE.BufferGeometry }>;
  candles: Wax[];
}

/* ----------------------------------- Wax ---------------------------------- */

/** A pillar: burnt down a little in the middle, its rim melted uneven, a run or two of wax down its side. */
function pillar({ r, h, seed, drips = 2 }: Wax) {
  const rnd = mulberry32(seed);
  const b = Math.min(0.35, r * 0.15, h * 0.1);
  const dip = Math.min(0.7, r * 0.3, h * 0.2);
  const body = turned([[0, 0], [r - b, 0], ...smooth([[r - b * 0.3, b * 0.3], [r, b]], 4), [r, h - b * 2.4], ...smooth([[r, h - b * 2], [r - b * 0.15, h - b * 0.7], [r - b, h], [r - b * 2, h - dip * 0.5], [r * 0.45, h - dip * 0.92], [0, h - dip]], r < 2.5 ? 10 : 18)], 36);
  const p = body.attributes.position;
  const phase = rnd() * 6;
  for (let i = 0; i < p.count; i++) {
    const [px, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const near = Math.max(0, 1 - (h - y) / (dip * 2.2)) * Math.min(1, Math.hypot(px, z) / r);
    const a = Math.atan2(z, px);
    p.setY(i, y - near * dip * 0.5 * (0.5 + 0.5 * Math.sin(a * 2 + phase) * Math.cos(a * 3 - phase)));
  }
  body.computeVertexNormals();
  if (!drips) return body;
  const parts = [body];
  for (let i = 0; i < drips; i++) {
    const a = 0.7 + rnd() * 1.7 + i * 2.6;
    const len = h * (0.16 + rnd() * 0.22);
    const t = r * 0.075;
    const [cx, cz] = [Math.cos(a) * (r - t * 0.7), Math.sin(a) * (r - t * 0.7)];
    parts.push(tube([[cx, h - dip * 0.8, cz], [cx, h - len, cz]], t * 0.8, { seg: 8 }), new THREE.SphereGeometry(t * 1.05, 10, 8).scale(1, 1.6, 1).translate(cx, h - len, cz));
  }
  return joined(parts);
}

/** How deep the grooves of a twisted candle are. */
const GROOVE = 0.3;

/** Four strands wound round one another, drawn in to a point. */
function twist({ r, h }: Wax) {
  const n = 56;
  const g = turned(Array.from({ length: n + 1 }, (_, i): P2 => [r, (i / n) * h]), 40);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const a = Math.atan2(p.getZ(i), p.getX(i));
    // plain where it goes into its holder, and pointed at the wick
    const wound = Math.min(1, Math.max(0, y - 1.5));
    const tip = Math.min(1, Math.max(0, h - y) / Math.min(2.2, h * 0.2));
    const R = r * (1 - GROOVE * wound * (0.5 - 0.5 * Math.cos(4 * a + y * 1.15))) * (0.12 + 0.88 * Math.sqrt(tip));
    p.setXYZ(i, Math.cos(a) * R, y, Math.sin(a) * R);
  }
  g.computeVertexNormals();
  return g;
}

/** A cube of balls, three each way. */
function bubbles({ r, h }: Wax) {
  const parts: THREE.BufferGeometry[] = [];
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) if (i || j || k) parts.push(new THREE.SphereGeometry(0.4, 11, 7).translate(i * 0.6, j * 0.6, k * 0.6));
  return joined(parts).scale(r, h / 2, r).translate(0, h / 2, 0);
}

export const waxGeometry = (c: Wax): THREE.BufferGeometry | null => (c.body === "none" ? null : c.body === "twist" ? twist(c) : c.body === "bubble" ? bubbles(c) : pillar(c));
const wick = ({ x, y, z, h, body }: Wax) => {
  const top = y + h;
  const foot = body ? 0.3 : 0.7;
  return tube([[x, top - foot, z], [x, top + 0.6, z], [x + 0.18, top + WICK, z]], 0.1, { seg: 6, n: 8 });
};

/* --------------------------------- Holders -------------------------------- */

/** How tall each one of a row is, as a share of the tallest. */
const UNEVEN = [[1], [1, 0.74], [0.62, 1, 0.8], [0.72, 1, 0.6, 0.86], [0.62, 0.84, 1, 0.72, 0.9]];
const JARS = [[1], [1, 0.86], [0.86, 1, 0.86], [0.86, 1, 0.86, 1], [0.86, 1, 0.86, 1, 0.86]];
const LEVEL = [1, 1, 1, 1, 1];

/** Square, tapering, with crisp edges: `lo` and `hi` are half its width and depth at the foot and the top. */
function taper(lo: P2, hi: P2, y0: number, y1: number) {
  const g = new THREE.CylinderGeometry(Math.SQRT2, Math.SQRT2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, b] = p.getY(i) > 0.5 ? hi : lo;
    p.setXYZ(i, p.getX(i) * a, y0 + p.getY(i) * (y1 - y0), p.getZ(i) * b);
  }
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** A glazed lantern on four little feet, its candle inside, a ring to carry it by. */
function lantern(cx: number, w: number, d: number, h: number, seed: number): CandleSet {
  const [a, b] = [w / 2, d / 2];
  const t = Math.max(0.7, w * 0.055);
  const foot = h * 0.03;
  const floor = foot + h * 0.03;
  const eave = h * 0.68;
  const roof = h * 0.82;
  const ring = h * 0.055;
  const metal: THREE.BufferGeometry[] = [
    block(-a, a, foot, floor, -b, b, 0.2),
    block(-a, a, eave, eave + t, -b, b, 0.2),
    taper([a * 0.96, b * 0.96], [a * 0.34, b * 0.34], eave + t, roof),
    taper([a * 0.3, b * 0.3], [a * 0.3, b * 0.3], roof, roof + h * 0.03),
    taper([a * 0.42, b * 0.42], [a * 0.12, b * 0.12], roof + h * 0.03, h - ring * 2),
    new THREE.TorusGeometry(ring - t * 0.22, t * 0.22, 10, 32).translate(0, h - ring, 0),
  ];
  const glass: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (const u of [-1, 1]) {
      metal.push(block(s > 0 ? a - t : -a, s > 0 ? a : -a + t, floor - 0.1, eave + 0.1, u > 0 ? b - t : -b, u > 0 ? b : -b + t, 0.12));
      metal.push(block(s > 0 ? a - t * 1.6 : -a, s > 0 ? a : -a + t * 1.6, 0, foot + 0.1, u > 0 ? b - t * 1.6 : -b, u > 0 ? b : -b + t * 1.6, 0.12));
    }
    // a slim bar across each side, part of the way up
    metal.push(block(-a + t * 0.9, a - t * 0.9, h * 0.52, h * 0.52 + t * 0.5, s * (b - t * 0.5) - t * 0.25, s * (b - t * 0.5) + t * 0.25, 0.1));
    metal.push(block(s * (a - t * 0.5) - t * 0.25, s * (a - t * 0.5) + t * 0.25, h * 0.52, h * 0.52 + t * 0.5, -b + t * 0.9, b - t * 0.9, 0.1));
    glass.push(new THREE.PlaneGeometry(w - 2 * t, eave - floor).translate(0, (eave + floor) / 2, s * (b - t * 0.5)));
    glass.push(new THREE.PlaneGeometry(d - 2 * t, eave - floor).rotateY(Math.PI / 2).translate(s * (a - t * 0.5), (eave + floor) / 2, 0));
  }
  const at = (g: THREE.BufferGeometry[]) => joined(g).translate(cx, 0, 0);
  return { parts: [{ made: "metal", g: at(metal) }, { made: "glass", g: at(glass) }], candles: [{ x: cx, y: floor, z: 0, r: Math.min(a, b) * 0.44, h: h * LANTERN_WAX - floor, seed }] };
}

/** The candles of a design and everything round them. */
export function candleSet(kind: CandleKind, w: number, d: number, h: number, count?: number): CandleSet {
  const parts: CandleSet["parts"] = [];
  const candles: Wax[] = [];
  const add = (made: Made, ...g: THREE.BufferGeometry[]) => parts.push({ made, g: g.length > 1 ? joined(g) : g[0] });
  const n = candlesInRow(count);
  /** A row of `n`, from edge to edge: the middle and half width of each. */
  const wide = Math.min(d / 2, w / n / 2 - (n > 1 ? 0.3 : 0));
  const row = (heights: number[], each: (cx: number, H: number, i: number, r: number) => void) => heights.slice(0, n).forEach((f, i) => each(n === 1 ? 0 : (i / (n - 1) - 0.5) * (w - 2 * wide), h * f, i, wide));

  switch (kind) {
    case "dinner":
      row(UNEVEN[n - 1], (cx, H, i, r) => {
        // a turned candlestick: foot, knops, and the cup that catches the wax
        const wax = Math.min(1.15, r * 0.4);
        const stick = H * 0.42;
        const on = (pts: P2[]): P2[] => pts.map(([a, b]) => [a * r, b * stick]);
        add("metal", turned([[0, 0], ...e(r * 0.98, 0), [r, stick * 0.012], ...e(r, stick * 0.03), ...on(smooth([[0.93, 0.045], [0.5, 0.075], [0.2, 0.12], [0.16, 0.2]], 14)), ...on(smooth([[0.16, 0.22], [0.3, 0.27], [0.16, 0.32], [0.13, 0.45], [0.13, 0.6], [0.24, 0.65], [0.13, 0.7], [0.16, 0.8]], 26)), ...on(smooth([[0.2, 0.84], [0.5, 0.875], [0.56, 0.9]], 8)), ...e(r * 0.54, stick * 0.905), [wax * 1.35, stick * 0.885], ...e(wax * 1.3, stick), ...e(wax * 1.02, stick), [0, stick * 0.94]], 44, [cx, 0, 0]));
        candles.push({ x: cx, y: stick * 0.94, z: 0, r: wax, h: H - stick * 0.94 - WICK, seed: i + 3, drips: 1 });
      });
      break;
    case "twisted":
      row(UNEVEN[n - 1].map((f) => 0.4 + 0.6 * f), (cx, H, i, r) => {
        const wax = Math.min(1.25, r * 0.42);
        const cup = Math.min(h * 0.2, 5.5);
        // a heavy glass foot, a ball, and the cup
        add("glass", turned([[0, 0], ...e(r * 0.96, 0), ...smooth([[r, cup * 0.08], [r * 0.8, cup * 0.2], [r * 0.3, cup * 0.3], [r * 0.26, cup * 0.36], [r * 0.52, cup * 0.52], [r * 0.3, cup * 0.66], [wax * 1.3, cup * 0.74], [wax * 1.5, cup]], 32), ...e(wax * 1.12, cup), ...e(wax * 1.06, cup * 0.72), [0, cup * 0.7]], 44, [cx, 0, 0]));
        candles.push({ x: cx, y: cup * 0.72, z: 0, r: wax, h: H - cup * 0.72 - WICK, seed: i + 3, body: "twist" });
      });
      break;
    case "jars":
    case "tealights": {
      const tea = kind === "tealights";
      row(tea ? LEVEL : JARS[n - 1], (cx, H, i, r) => {
        const t = Math.min(0.35, r * 0.09);
        const base = Math.min(tea ? 1.6 : 0.9, h * 0.2);
        if (tea) add("tin", turned([[0, base], ...e(1.85, base), ...e(1.9, base + 1.7), ...e(1.82, base + 1.7), [1.78, base + 0.3]], 36, [cx, 0, 0]));
        else add("label", new THREE.CylinderGeometry(r + 0.03, r + 0.03, H * 0.34, 20, 1, true, -0.62, 1.24).translate(cx, H * 0.4, 0));
        add("glass", turned(tea ? [[0, 0], ...e(r * 0.72, 0), ...smooth([[r * 0.76, H * 0.05], [r * 0.98, H * 0.5], [r - t * 0.3, H]], 14), ...e(r - t, H), ...smooth([[r * 0.98 - t, H * 0.5], [r * 0.7, base], [0, base - 0.1]], 12)] : [[0, 0], ...e(r - 0.4, 0), [r, 0.4], ...e(r, H - 0.15), [r - t * 0.5, H], ...e(r - t, H - 0.15), [r - t, base + 0.3], [r - t - 0.4, base], [0, base]], 48, [cx, 0, 0]));
        candles.push({ x: cx, y: base, z: 0, r: tea ? 1.6 : r - t - 0.12, h: tea ? 1.6 : (H - base) * 0.62, seed: i + 5, drips: 0 });
      });
      break;
    }
    case "tins":
      row(LEVEL, (cx, H, i, r) => {
        const top = H - WICK * 0.4;
        // pressed tin: a rolled foot and rim, thin sides
        add("metal", turned([[0, 0.1], [r - 0.35, 0.1], ...smooth([[r - 0.2, 0], [r, 0.18], [r - 0.12, 0.4]], 8), ...e(r - 0.12, top - 0.5), ...smooth([[r - 0.02, top - 0.32], [r, top - 0.12], [r - 0.14, top], [r - 0.28, top - 0.14]], 10), ...e(r - 0.24, top - 0.4), [r - 0.24, 0.5]], 48, [cx, 0, 0]));
        candles.push({ x: cx, y: 0.2, z: 0, r: r - 0.26, h: H - WICK - 0.2, seed: i + 5, drips: 0 });
      });
      break;
    case "bubble":
      row(LEVEL, (cx, H, i, r) => candles.push({ x: cx, y: 0, z: 0, r, h: H - WICK, seed: i, body: "bubble" }));
      break;
    case "tealightBlock": {
      const top = h - WICK - 0.7;
      add("accent", block(-w / 2, w / 2, 0, top, -d / 2, d / 2, 0.5));
      const r = Math.min(2.1, d * 0.4, w / n / 2 - 0.4);
      for (let i = 0; i < n; i++) {
        const cx = ((i + 0.5) / n - 0.5) * w;
        add("tin", turned([[0, top - 0.3], ...e(r, top - 0.3), ...e(r, top + 0.72), ...e(r - 0.12, top + 0.72), [r - 0.14, top + 0.1]], 36, [cx, 0, 0]));
        candles.push({ x: cx, y: top - 0.2, z: 0, r: r - 0.25, h: 0.9, seed: i + 5, drips: 0 });
      }
      break;
    }
    case "single": {
      const lip = Math.min(1.6, h * 0.12);
      const R = Math.min(w, d) / 2;
      add("accent", turned([[0, 0], ...e(R * 0.62, 0), ...smooth([[R * 0.72, lip * 0.15], [R * 0.95, lip * 0.7], [R, lip], [R * 0.95, lip * 0.98], [R * 0.76, lip * 0.55], [R * 0.6, lip * 0.42]], 20), [0, lip * 0.42]], 56).scale(w / 2 / R, 1, d / 2 / R));
      candles.push({ x: 0, y: lip * 0.42, z: 0, r: R * 0.58, h: h - lip * 0.42 - WICK, seed: 5 });
      break;
    }
    case "threeWick": {
      const R = Math.min(w, d) / 2;
      const rim = h - WICK * 0.3;
      const top = h - WICK;
      const oval = (g: THREE.BufferGeometry) => g.scale(w / 2 / R, 1, d / 2 / R);
      const r = R * 0.9;
      add("accent", oval(turned([[0, 0.02], ...e(R * 0.5, 0), ...smooth([[R * 0.6, h * 0.03], [R * 0.9, h * 0.3], [R, h * 0.62], [R * 0.985, rim - 0.2], [R * 0.95, rim], [R * 0.91, rim - 0.2]], 30), [r, top - 1.5]], 64)));
      add("wax", oval(turned([[r + 0.05, top - 0.6], ...smooth([[r, top + 0.05], [r * 0.88, top - 0.05], [r * 0.72, top - 0.16], [0, top - 0.18]], 16)], 56)));
      for (const i of [0, 1, 2]) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
        candles.push({ x: Math.cos(a) * r * 0.42, y: top - 0.6, z: Math.sin(a) * r * 0.42, r: r * 0.36, h: 0.6, seed: i, body: "none" });
      }
      break;
    }
    case "hurricane": {
      const R = Math.min(w, d) / 2;
      const base = Math.min(2.4, h * 0.09);
      const t = Math.min(0.35, R * 0.05);
      add("accent", drum(R, 0, base, { seg: 56 }));
      // open above, a little narrower at the shoulder
      const side: P2[] = [[R * 0.86, base], [R * 0.9, h * 0.3], [R * 0.86, h * 0.72], [R * 0.9, h - 0.15]];
      add("glass", turned([...smooth(side, 24), [R * 0.9 - t * 0.5, h], ...smooth(side.map(([a, y]): P2 => [a - t, y]).reverse(), 24)], 56));
      candles.push({ x: 0, y: base, z: 0, r: R * 0.48, h: h * 0.46 - base, seed: 4 });
      for (const q of parts) q.g.scale(w / 2 / R, 1, d / 2 / R);
      break;
    }
    case "lantern":
      return lantern(0, w, d, h, 4);
    case "floorLanterns": {
      const two = FLOOR_LANTERNS.map((l, i) => lantern(l.x * w, w * l.wide, d * (i ? l.wide / FLOOR_LANTERNS[0].wide : 1), h * l.high, 4 + i));
      return { parts: two.flatMap((l) => l.parts), candles: two.flatMap((l) => l.candles) };
    }
    case "candelabra": {
      const wax = Math.min(1.1, w * 0.032);
      const pan = wax * 1.9;
      const foot = d / 2;
      const [mid, inner, outer] = [h * 0.62, h * 0.55, h * 0.48];
      const metal = [turned([[0, 0], ...e(foot * 0.98, 0), [foot, h * 0.008], ...e(foot, h * 0.014), ...smooth([[foot * 0.9, h * 0.022], [foot * 0.42, h * 0.04], [foot * 0.16, h * 0.08], [foot * 0.13, h * 0.16], [foot * 0.24, h * 0.2], [foot * 0.13, h * 0.24], [foot * 0.12, h * 0.34], [foot * 0.27, h * 0.38], [foot * 0.13, h * 0.42], [foot * 0.11, mid - h * 0.03]], 40), [0, mid - h * 0.03]], 36)];
      const cup = (cx: number, y: number) => {
        // a drip pan, and the socket on it
        metal.push(turned([[0, y - 1.5], ...smooth([[wax * 0.5, y - 1.5], [wax * 0.8, y - 0.9], [pan, y - 0.35], [pan * 0.98, y - 0.2], [wax * 1.3, y - 0.45]], 12), ...e(wax * 1.3, y + 1.1), ...e(wax * 1.03, y + 1.1), [0, y]], 26, [cx, 0, 0]));
        candles.push({ x: cx, y, z: 0, r: wax, h: h * (1 - 0.62) - WICK + (mid - y) * 0.45, seed: candles.length + 3, drips: 1 });
      };
      cup(0, mid);
      for (const s of [-1, 1]) {
        for (const [out, y, from] of [[(w / 2 - pan) * 0.52, inner, h * 0.39], [w / 2 - pan, outer, h * 0.34]]) {
          const x = s * out;
          // out and down from the stem, then up under its cup
          metal.push(tube([[0, from, 0], [x * 0.3, from - h * 0.02, 0], [x * 0.68, from - h * 0.025, 0], [x * 0.95, from + h * 0.03, 0], [x, y - 1.4, 0]], Math.max(0.32, wax * 0.4), { seg: 9, n: 26 }));
          cup(x, y);
        }
      }
      add("metal", ...metal);
      break;
    }
    case "chamberstick": {
      // a saucer at one side, its ring sticking out at the other
      const R = Math.min(d / 2, w * 0.4);
      const cx = -w / 2 + R;
      const wax = Math.min(1.2, R * 0.2);
      const lip = Math.min(1.8, h * 0.1);
      const cup = lip + Math.min(3, h * 0.17);
      const t = Math.min(0.35, R * 0.06);
      const loop = Math.min(2, (w - 2 * R) / 2 + t);
      add(
        "metal",
        turned([[0, 0], ...e(R * 0.66, 0), ...smooth([[R * 0.76, lip * 0.12], [R * 0.95, lip * 0.75], [R, lip], [R * 0.96, lip * 0.98], [R * 0.74, lip * 0.34], [R * 0.4, lip * 0.26], [wax * 1.9, lip * 0.4], [wax * 1.35, lip * 0.9], [wax * 1.3, cup * 0.8], [wax * 1.75, cup]], 46), ...e(wax * 1.05, cup), [0, cup - 1.2]], 56, [cx, 0, 0]),
        new THREE.TorusGeometry(loop - t, t, 12, 36).translate(w / 2 - loop, Math.max(loop, lip * 0.75), 0),
      );
      candles.push({ x: cx, y: cup - 1.2, z: 0, r: wax, h: h - cup + 1.2 - WICK, seed: 6, drips: 2 });
      break;
    }
    case "cluster": {
      const tray = Math.min(1.6, h * 0.07);
      const at = (y: number, inset: number) => ({ y, rx: w / 2 - inset, rz: d / 2 - inset });
      add("accent", moulded([at(0, 0.6), at(tray * 0.15, 0.15), at(tray * 0.5, 0), at(tray * 0.95, 0), at(tray, 0.12), at(tray, 0.5), at(tray * 0.6, 0.7), at(tray * 0.55, 0.9), at(tray * 0.55, 0.9)], { bottom: true, top: true, seg: 72 }));
      const r = Math.min(d * 0.145, w * 0.08);
      for (const [i, [u, v, f, k]] of [[-1, 0.1, 0.5, 1], [-0.52, -1, 0.8, 1], [-0.45, 0.75, 0.36, 1.06], [0, -0.6, 1, 1], [0.1, 1, 0.55, 0.9], [0.55, -0.9, 0.7, 1], [1, 0, 0.45, 1], [0.62, 0.9, 0.28, 1.06]].entries())
        candles.push({ x: u * (w / 2 - r - 1.2), y: tray * 0.55, z: v * (d / 2 - r - 1.2), r: r * k, h: (h - tray * 0.55 - WICK) * f, seed: i + 3 });
      break;
    }
    case "floating": {
      const R = Math.min(w, d) / 2;
      const t = Math.min(0.4, R * 0.03);
      const out: P2[] = [[0.42, 0], [0.7, 0.07], [0.93, 0.34], [1, 0.66], [0.97, 0.985]];
      const oval = (g: THREE.BufferGeometry) => g.scale(w / 2 / R, 1, d / 2 / R);
      const water = h * 0.66;
      add("glass", oval(turned([[0, 0], ...e(R * 0.42, 0), ...smooth(out.map(([a, y]): P2 => [a * R, y * h]), 30), [R * 0.97 - t * 0.5, h], ...smooth(out.map(([a, y]): P2 => [a * R - t, Math.max(0.8, y * h)]).reverse(), 30), [0, 0.8]], 64)));
      add("water", oval(turned([[0, 0.9], [R * 0.4, 0.95], ...smooth([[R * 0.7, h * 0.13], [R * 0.93 - t * 1.6, h * 0.36], [R * 0.985 - t * 1.6, water]], 16), ...e(R * 0.985 - t * 1.6, water), [0, water]], 56)));
      const petals: THREE.BufferGeometry[] = [];
      const r = Math.min(1.9, R * 0.14);
      for (let i = 0; i < 5; i++) {
        const a = i * ((Math.PI * 2) / 5) + 0.3;
        const from = R * (i % 2 ? 0.56 : 0.5);
        const [x, z] = [Math.cos(a) * from, Math.sin(a) * from];
        for (const [ring, m, up] of [[1, 8, 0.35], [0.86, 6, 0.8]])
          for (let k = 0; k < m; k++) {
            const l = r * 2.1 * ring;
            const leaf = petal(0.42, 0.3, k % 8, 4).scale(l, l, l).rotateX(-up).rotateY((k / m) * Math.PI * 2 + ring).translate(x, water + 0.1, z);
            petals.push(leaf, underside(leaf));
          }
        candles.push({ x, y: water - 0.6, z, r, h: 2.4, seed: i + 7, drips: 0 });
      }
      add("accent", ...petals);
      break;
    }
    case "wreath": {
      const rnd = mulberry32(41);
      const R = Math.min(w, d) / 2;
      const thick = R * 0.2;
      const mid = R - thick * 1.35;
      const high = Math.min(h * 0.34, thick * 1.5);
      const greens: THREE.BufferGeometry[] = [new THREE.TorusGeometry(mid, thick * 0.55, 10, 48).rotateX(Math.PI / 2).scale(1, high / thick / 1.4, 1).translate(0, high * 0.42, 0)];
      for (let i = 0; i < 300; i++) {
        const a = rnd() * Math.PI * 2;
        const round = rnd() * Math.PI;
        const l = thick * (0.7 + rnd() * 0.45);
        // laid round the ring, all one way, tips lifting
        const g = petal(0.24, 0.3, 0, 3).scale(l, l, l).rotateX(-0.25 - rnd() * 0.4).rotateY((rnd() - 0.5) * 1.5 + (Math.cos(round) > 0 ? 0.4 : -0.4));
        g.translate(mid + Math.cos(round) * thick * 0.62, high * (0.3 + 0.5 * Math.sin(round)), 0).rotateY(a);
        greens.push(g);
      }
      const g = joined(greens);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const far = Math.hypot(p.getX(i), p.getZ(i));
        const k = far > R ? R / far : 1;
        // pressed flat underneath, so that it lies on the table
        const y = p.getY(i);
        p.setXYZ(i, p.getX(i) * k, y < high * 0.12 ? 0 : y, p.getZ(i) * k);
      }
      add("green", g);
      const berries: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * Math.PI * 2;
        for (let k = 0; k < 3; k++) {
          const s = R * (0.028 + rnd() * 0.012);
          const f = mid + (rnd() - 0.4) * thick;
          berries.push(new THREE.SphereGeometry(s, 9, 6).translate(Math.cos(a + k * 0.07) * f, high * (0.86 + rnd() * 0.18), Math.sin(a + k * 0.07) * f));
        }
      }
      add("accent", ...berries);
      const wax = Math.min(1.9, R * 0.1);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const [x, z] = [Math.cos(a) * mid, Math.sin(a) * mid];
        add("metal", turned([[0, high * 0.7], ...e(wax * 1.5, high * 0.8), ...e(wax * 1.6, high), ...e(wax * 1.02, high), [0, high * 0.9]], 28, [x, 0, z]));
        candles.push({ x, y: high * 0.9, z, r: wax, h: h - high * 0.9 - WICK, seed: i + 3, drips: 1 });
      }
      for (const q of parts) q.g.scale(w / 2 / R, 1, d / 2 / R);
      for (const c of candles) [c.x, c.z] = [(c.x * w) / 2 / R, (c.z * d) / 2 / R];
      break;
    }
    default: {
      const tray = Math.min(1, h * 0.06);
      const r = Math.min(d / 2 - 0.5, (w - 2) / 6);
      const c = Math.min(d / 2, 3);
      const at = (y: number, inset: number) => ({ y, rx: w / 2 - inset, rz: d / 2 - inset, cx: c, back: c, front: c });
      add("accent", moulded([at(0, 0.3), at(tray * 0.15, 0.05), at(tray * 0.4, 0), at(tray, 0), at(tray, 0), at(tray, 0.3), at(tray, 0.3), at(tray * 0.55, 0.4), at(tray * 0.55, 0.4)], { bottom: true, top: true }));
      for (const [i, f] of [0.72, 1, 0.55].entries()) candles.push({ x: (i - 1) * (w / 2 - r - 1), y: tray * 0.55, z: 0, r, h: (h - tray * 0.55 - WICK) * f, seed: i + 3 });
    }
  }
  return { parts, candles };
}

/** The same faces seen from behind, for thin things in a one-sided material. */
function underside(g: THREE.BufferGeometry) {
  const back = g.index ? g.toNonIndexed() : g.clone();
  const p = back.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z]: P3 = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
    p.setXYZ(i + 1, x, y, z);
  }
  back.computeVertexNormals();
  return back;
}

/* ---------------------------------- Drawn --------------------------------- */

const waterMaterial = new THREE.MeshStandardMaterial({ color: "#a9cdd4", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });

/** How far out the glow in the wax is drawn. A twisted candle comes to a point, so there it stays inside. */
const glowRadius = (c: Wax) => (c.body === "twist" ? c.r * 0.3 : c.r);

export function Candles({ w, d, h, m, x, kind = "pillars", count }: { w: number; d: number; h: number; m: DecorMats; x: Extras; kind?: CandleKind; count?: number }) {
  const lit = usePieceOn();
  const made = React.useMemo(() => {
    const { parts, candles } = candleSet(kind, w, d, h, count);
    // everything of one material is a single draw
    const by = new Map<Made, THREE.BufferGeometry[]>();
    for (const q of parts) by.set(q.made, [...(by.get(q.made) ?? []), q.g]);
    return {
      parts: [...by].map(([of, g]) => ({ made: of, g: g.length > 1 ? joined(g) : g[0] })),
      candles: candles.map((c) => ({ ...c, wax: waxGeometry(c) })),
      wicks: joined(candles.map(wick)),
    };
  }, [kind, w, d, h, count]);
  React.useEffect(() => () => [...made.parts.map((q) => q.g), ...made.candles.map((c) => c.wax), made.wicks].forEach((g) => g?.dispose()), [made]);
  const mats: Record<Made, THREE.Material> = { metal: m.metal, accent: m.accent, glass: x.jar, water: waterMaterial, green: x.stem, label: x.pages, tin: m.white, wax: m.main };
  const clear = (of: Made) => of === "glass" || of === "water";
  return (
    <group>
      {made.candles.map((c, i) => (
        <group key={i}>
          {c.wax && <mesh geometry={c.wax} material={m.main} position={[c.x, c.y, c.z]} castShadow receiveShadow />}
          <CandleFlame x={c.x} y={c.y + c.h} z={c.z} r={glowRadius(c)} waxCm={c.body === "bubble" ? 0.3 : c.h} lit={lit} />
        </group>
      ))}
      <mesh geometry={made.wicks} material={x.wick} receiveShadow />
      {made.parts.map((q) => <mesh key={q.made} geometry={q.g} material={mats[q.made]} castShadow={!clear(q.made) && q.made !== "label"} receiveShadow />)}
    </group>
  );
}
