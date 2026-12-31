"use client";

import * as THREE from "three";
import type { HouseholdKind } from "@/lib/types";
import { dressKit, loft, type DressKit, type V3 } from "../dressing/shapes";
import { BLACK, C, STEEL, tube, type Recipe, type Size } from "./parts";

/**
 * What a home runs on: switches and sockets, heating and hot water, air, the
 * smart home and alarms, loft hatches, and what is fixed to the outside.
 * Wall pieces have their back at -d/2; ceiling pieces their top at h.
 * What each one is and how big: lib/furniture/homeSystems.ts.
 */

const SLOT = "#1c1d1e";
const SCREEN = "#16242c";

/** A wall plate filling w x h, `t` thick, with its two screws. Returns the height of its face. */
function plate(k: DressKit, { w, d, h }: Size, t = 0.9, screws = true) {
  const z = -d / 2 + t;
  k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, z, 0.35);
  if (screws)
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 1.1);
      k.rod("shiny", STEEL, [x, h / 2, z - 0.1], [x, h / 2, z + 0.06], 0.34, 0.34, 12);
      k.box("cloth", SLOT, x - 0.26, x + 0.26, h / 2 - 0.05, h / 2 + 0.05, z + 0.05, z + 0.09);
    }
  return z;
}

/** A rocker with a shadow line round it, tipped as a pressed switch is. */
function rocker(k: DressKit, x: number, y: number, z: number, w: number, h: number, out = 0.55) {
  k.box("cloth", "#8f8d88", x - w / 2 - 0.12, x + w / 2 + 0.12, y - h / 2 - 0.12, y + h / 2 + 0.12, z - 0.2, z + 0.03);
  k.pad("accent", C, x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - 0.25, z + out * 0.75, 0.18, { rot: [0.07, 0, 0] });
}

/** The three pin holes of a British socket, its middle at (x, y). */
function pins(k: DressKit, x: number, y: number, z: number) {
  const hole = (x0: number, x1: number, y0: number, y1: number) => k.box("cloth", SLOT, x0, x1, y0, y1, z - 0.1, z + 0.04);
  hole(x - 0.22, x + 0.22, y + 0.75, y + 1.6);
  for (const s of [-1, 1]) hole(x + s * 1.1 - 0.36, x + s * 1.1 + 0.36, y - 0.95, y - 0.5);
}

const switches = (n: number): Recipe => (k, s) => {
  const z = plate(k, s, s.d * 0.64);
  const rw = Math.min(2.4, (s.w - 3.4) / n - 0.35);
  const step = Math.max(rw + 0.35, s.w > 12 ? 5 : 0);
  for (let i = 0; i < n; i++) rocker(k, (i - (n - 1) / 2) * step, s.h / 2, z, rw, Math.min(4.4, s.h * 0.52));
};

const sockets = (n: number, usb = false): Recipe => (k, s) => {
  const z = plate(k, s, s.d * 0.68);
  const { w, h } = s;
  for (let i = 0; i < n; i++) {
    const side = n === 1 ? 0 : i ? 1 : -1;
    const x = side * w * 0.265;
    pins(k, x, h * 0.4, z);
    // the switches sit side by side over the holes, towards the middle of a double
    const sx = n === 1 ? w * 0.2 : side * w * 0.1;
    rocker(k, sx, h * 0.78, z, 1.1, 1.9, 0.45);
    k.box("cloth", "#c0332b", sx - 0.3, sx + 0.3, h * 0.78 + 0.45, h * 0.78 + 0.65, z + 0.25, z + 0.42);
  }
  if (usb)
    for (const s2 of [-1, 1]) {
      k.box("cloth", SLOT, s2 * 1 - 0.65, s2 * 1 + 0.65, h * 0.32, h * 0.38, z - 0.1, z + 0.05);
      k.box("shiny", STEEL, s2 * 1 - 0.45, s2 * 1 + 0.45, h * 0.342, h * 0.356, z, z + 0.07);
    }
};

/** Slim bars across an opening: a grille. */
function grille(k: DressKit, x0: number, x1: number, y0: number, y1: number, z: number, n: number, mat: "accent" | "main" = "accent") {
  k.box("cloth", "#3a3c3e", x0, x1, y0, y1, z - 0.3, z + 0.03);
  const step = (y1 - y0) / n;
  for (let i = 0; i < n; i++) k.box(mat, C, x0, x1, y0 + (i + 0.25) * step, y0 + (i + 0.75) * step, z - 0.1, z + 0.5, { rot: [0.35, 0, 0] });
}

/** Copper pipes down a wall to y = 0. */
function pipes(k: DressKit, xs: number[], y: number, z: number, r = 1.1) {
  for (const x of xs) {
    k.rod("accent", C, [x, 0, z], [x, y, z], r, r, 14);
    k.rod("shiny", "#c9a24a", [x, y - 3, z], [x, y, z], r + 0.6, r + 0.6, 6);
  }
}

/** A hatch frame on the ceiling round an opening, its underside at y0. */
function hatchFrame(k: DressKit, w: number, d: number, y0: number, y1: number, t = 5) {
  for (const s of [-1, 1]) {
    k.box("main", C, s > 0 ? w / 2 - t : -w / 2, s > 0 ? w / 2 : -w / 2 + t, y0, y1, -d / 2, d / 2);
    k.box("main", C, -w / 2 + t, w / 2 - t, y0, y1, s > 0 ? d / 2 - t : -d / 2, s > 0 ? d / 2 : -d / 2 + t);
  }
}

/** A dial facing the room: a disc with a rim. */
function face(k: DressKit, mat: "main" | "accent" | "cloth", color: string, x: number, y: number, z0: number, z1: number, r: number, seg = 40) {
  k.rod(mat, color, [x, y, z0], [x, y, z1], r, r * 0.985, seg);
}

export const SYSTEMS = {
  lightSwitch: switches(1),
  lightSwitchDouble: switches(2),
  lightSwitchTriple: switches(3),

  dimmerSwitch(k, s) {
    const z = plate(k, s);
    const y = s.h / 2;
    face(k, "accent", C, 0, y, z - 0.1, z + 0.3, 2.15);
    face(k, "accent", C, 0, y, z + 0.3, s.d / 2, 1.75);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      k.rod("accent", C, [Math.cos(a) * 1.76, y + Math.sin(a) * 1.76, z + 0.4], [Math.cos(a) * 1.74, y + Math.sin(a) * 1.74, s.d / 2 - 0.2], 0.1, 0.1, 5);
    }
    k.box("cloth", "#efece6", -0.08, 0.08, y + 0.7, y + 1.5, s.d / 2 - 0.05, s.d / 2 + 0.02);
  },

  toggleSwitch(k, s) {
    const z = plate(k, s, 0.6);
    for (const x of [-s.w * 0.2, s.w * 0.2]) {
      k.rod("accent", C, [x, s.h / 2, z - 0.1], [x, s.h / 2, z + 0.55], 0.95, 0.8, 24);
      const tip: V3 = [x, s.h / 2 - 1.15, s.d / 2 - 0.36];
      k.rod("accent", C, [x, s.h / 2, z + 0.4], tip, 0.32, 0.46, 14);
      k.ball("accent", C, tip, 0.46, 12);
    }
    // a fine line round the edge, as a cast plate has
    for (const e of [-1, 1]) {
      k.box("accent", C, -s.w / 2 + 0.5, s.w / 2 - 0.5, s.h / 2 + e * (s.h / 2 - 0.6) - 0.06, s.h / 2 + e * (s.h / 2 - 0.6) + 0.06, z - 0.05, z + 0.08);
      k.box("accent", C, e * (s.w / 2 - 0.6) - 0.06, e * (s.w / 2 - 0.6) + 0.06, 0.6, s.h - 0.6, z - 0.05, z + 0.08);
    }
  },

  smartSwitch(k, s) {
    k.pad("main", C, -s.w / 2, s.w / 2, 0, s.h, -s.d / 2, s.d / 2 - 0.05, 0.3);
    for (const x of [-s.w * 0.22, s.w * 0.22]) {
      k.ring("accent", C, [x, s.h / 2, s.d / 2 - 0.04], 0.85, 0.07, { seg: 30, tubeSeg: 6 });
      k.rod("accent", C, [x, s.h / 2, s.d / 2 - 0.1], [x, s.h / 2, s.d / 2], 0.14, 0.14, 12);
    }
  },

  pullCord(k, { w, h }) {
    k.turned("main", C, [0, h - 4, 0], [[0, 0], [w * 0.2, 0], [w * 0.42, 1], [w / 2, 2.4], [w / 2, 4], [0, 4]], 32);
    k.rod("cloth", "#f1efe8", [0, 7, 0], [0, h - 3.8, 0], 0.13, 0.13, 6);
    k.turned("accent", C, [0, 0, 0], [[0, 0], [0.7, 0.2], [1.05, 1.4], [0.95, 3], [0.5, 5.4], [0.65, 6.2], [0.4, 7], [0, 7.1]], 20);
  },

  plugSocket: sockets(1),
  plugSocketDouble: sockets(2),
  plugSocketUsb: sockets(2, true),

  smartPlug(k, s) {
    const z = plate(k, s);
    const r = s.w * 0.33;
    const y = s.h * 0.45;
    k.rod("main", C, [0, y, z], [0, y, s.d / 2 - 0.6], r, r * 0.97, 36);
    k.rod("main", C, [0, y, s.d / 2 - 0.6], [0, y, s.d / 2], r * 0.97, r * 0.82, 36);
    pins(k, 0, y - 0.3, s.d / 2);
    k.rod("accent", C, [0, y + r - 0.2, z + 3], [0, y + r + 0.25, z + 3], 0.55, 0.5, 16);
  },

  shaverSocket(k, s) {
    const z = plate(k, s, 3.4);
    k.box("accent", C, -s.w * 0.36, s.w * 0.36, s.h * 0.22, s.h * 0.78, z - 0.2, z + 0.12);
    k.pad("main", C, -s.w * 0.33, s.w * 0.33, s.h * 0.25, s.h * 0.75, z, z + 0.5, 0.2);
    for (const y of [0.4, 0.6]) for (const x of [-0.8, 0.8]) k.rod("cloth", SLOT, [x, s.h * y, z + 0.4], [x, s.h * y, z + 0.54], 0.3, 0.3, 12);
    // the flap that keeps splashes out, standing open above
    k.pad("main", C, -s.w * 0.36, s.w * 0.36, s.h * 0.8, s.h * 0.83, z, s.d / 2, 0.15);
  },

  cookerSwitch(k, s) {
    const z = plate(k, s, s.d * 0.58);
    rocker(k, -s.w * 0.24, s.h / 2, z, 3, 4.6, 0.9);
    k.box("cloth", "#f4f3ef", -s.w * 0.24 - 0.7, -s.w * 0.24 + 0.7, s.h / 2 + 0.9, s.h / 2 + 1.2, z + 0.6, z + 0.86);
    pins(k, s.w * 0.24, s.h * 0.4, z);
    rocker(k, s.w * 0.24, s.h * 0.78, z, 1.9, 1.1, 0.45);
  },

  dataSocket(k, s) {
    const z = plate(k, s);
    for (const [i, x] of [-0.27, -0.11].entries()) {
      const at = x * s.w;
      k.rod("accent", C, [at, s.h / 2, z - 0.1], [at, s.h / 2, s.d / 2], i ? 0.5 : 0.62, i ? 0.5 : 0.62, i ? 6 : 24);
      k.rod("cloth", SLOT, [at, s.h / 2, s.d / 2 - 0.1], [at, s.h / 2, s.d / 2 + 0.02], 0.36, 0.36, 16);
    }
    for (const x of [0.1, 0.29]) {
      const at = x * s.w;
      k.pad("main", C, at - 1.15, at + 1.15, s.h / 2 - 1.2, s.h / 2 + 1.3, z - 0.1, z + 0.22, 0.12);
      k.box("cloth", SLOT, at - 0.62, at + 0.62, s.h / 2 - 0.6, s.h / 2 + 0.4, z + 0.1, z + 0.25);
      k.box("cloth", SLOT, at - 0.3, at + 0.3, s.h / 2 - 0.85, s.h / 2 - 0.55, z + 0.1, z + 0.25);
    }
  },

  thermostat(k, { w, d, h }) {
    const y = h / 2;
    const r = w / 2;
    k.rod("cloth", "#e9e8e4", [0, y, -d / 2], [0, y, -d / 2 + 0.5], r * 0.9, r * 0.9, 40);
    k.rod("main", C, [0, y, -d / 2 + 0.4], [0, y, d / 2 - 0.5], r, r, 56);
    k.rod("main", C, [0, y, d / 2 - 0.5], [0, y, d / 2 - 0.1], r, r * 0.9, 56);
    k.rod("cloth", "#0d1114", [0, y, d / 2 - 0.2], [0, y, d / 2 - 0.04], r * 0.88, r * 0.88, 56);
    // the ticks round the edge, lit up to the temperature it is set to
    for (let i = 0; i <= 30; i++) {
      const a = Math.PI * (1.25 - (i / 30) * 1.5);
      const [cx, sy] = [Math.cos(a), Math.sin(a)];
      k.beam("display", i < 19 ? "#e0813a" : "#4a545a", [cx * r * 0.66, y + sy * r * 0.66, d / 2 - 0.03], [cx * r * 0.78, y + sy * r * 0.78, d / 2 - 0.03], 0.09, 0.04);
    }
    digits(k, "20", 0, y, d / 2 - 0.02, r * 0.52, "#f4efe6");
  },

  dialThermostat(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 1.4, 0.8);
    const y = h * 0.56;
    k.ring("cloth", "#c9c7c1", [0, y, d / 2 - 1.38], w * 0.36, 0.06, { seg: 40, tubeSeg: 5 });
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1.2 - (i / 10) * 1.4);
      k.beam("cloth", BLACK, [Math.cos(a) * w * 0.38, y + Math.sin(a) * w * 0.38, d / 2 - 1.36], [Math.cos(a) * w * 0.42, y + Math.sin(a) * w * 0.42, d / 2 - 1.36], 0.08, 0.04);
    }
    k.rod("main", C, [0, y, d / 2 - 1.5], [0, y, d / 2], w * 0.33, w * 0.29, 40);
    k.box("accent", C, -0.12, 0.12, y + w * 0.1, y + w * 0.28, d / 2 - 0.05, d / 2 + 0.04);
    for (let i = -3; i <= 3; i++) k.box("cloth", "#a9a7a1", i * 0.8 - 0.2, i * 0.8 + 0.2, 0.5, 0.9, d / 2 - 1.5, d / 2 - 1.37);
  },

  heatingTimer(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.3, 0.6);
    k.box("cloth", "#20282b", -w * 0.42, w * 0.12, h * 0.4, h * 0.86, d / 2 - 0.4, d / 2 - 0.26);
    k.box("display", "#9fc2a4", -w * 0.4, w * 0.1, h * 0.43, h * 0.83, d / 2 - 0.3, d / 2 - 0.22);
    digits(k, "0730", -w * 0.15, h * 0.63, d / 2 - 0.2, h * 0.26, "#18221c");
    for (let i = 0; i < 4; i++) k.pad("accent", C, -w * 0.42 + i * w * 0.14, -w * 0.32 + i * w * 0.14, h * 0.16, h * 0.28, d / 2 - 0.5, d / 2, 0.12);
    for (const y of [0.28, 0.62]) {
      k.rod("accent", C, [w * 0.3, h * y, d / 2 - 0.4], [w * 0.3, h * y, d / 2], h * 0.1, h * 0.09, 24);
      k.box("glow", "#ffffff", w * 0.42, w * 0.45, h * y - 0.2, h * y + 0.2, d / 2 - 0.4, d / 2 - 0.2);
    }
  },

  waterCylinder(k, { w, d, h }) {
    const r = w / 2;
    const cz = -d / 2 + r;
    k.drum("cloth", "#3a3c3e", [0, 0, cz], r * 0.86, 5, 40);
    k.turned("main", C, [0, 4, cz], [[0, 0], [r * 0.95, 0], [r, 1.4], [r, h * 0.86], [r * 0.985, h * 0.88], [r * 0.9, h * 0.905], [r * 0.4, h * 0.925], [0, h * 0.93]], 48);
    for (const y of [0.33, 0.66]) k.ring("cloth", "#cfcdc7", [0, h * y, cz], r, 0.25, { rot: [Math.PI / 2, 0, 0], seg: 48, tubeSeg: 5 });
    // hot out of the top, cold in at the foot, the coil from the boiler between
    tube(k, "accent", C, [[0, h * 0.94, cz], [0, h - 1.4, cz], [r * 0.5, h - 1.2, cz], [r * 0.9, h - 1.2, cz - r * 0.5]], 1.1);
    for (const [y, x] of [[0.12, -0.5], [0.3, 0.42], [0.46, 0.42]]) {
      const z = cz + Math.sqrt(1 - x * x) * r;
      k.rod("shiny", "#c9a24a", [x * w * 0.5, h * y, z - 1], [x * w * 0.5, h * y, z + 1.6], 1.9, 1.9, 6);
      k.rod("accent", C, [x * w * 0.5, h * y, z], [x * w * 0.5, h * y, d / 2 - 1.4], 1.1, 1.1, 12);
      k.ball("accent", C, [x * w * 0.5, h * y, d / 2 - 1.4], 1.3, 12);
      k.rod("accent", C, [x * w * 0.5, 0, d / 2 - 1.4], [x * w * 0.5, h * y, d / 2 - 1.4], 1.1, 1.1, 12);
    }
    // the immersion heater's cover, a gauge and the maker's plate
    const zf = cz + r;
    k.rod("cloth", "#2b2d2f", [0, h * 0.36, zf - 2.5], [0, h * 0.36, zf + 2], 5.4, 5, 32);
    k.rod("cloth", "#f7f5f0", [0, h * 0.72, zf - 1], [0, h * 0.72, zf + 0.7], 3.2, 3.2, 28);
    k.ring("shiny", STEEL, [0, h * 0.72, zf + 0.7], 3.2, 0.25, { seg: 28, tubeSeg: 6 });
    k.beam("cloth", "#c0332b", [0, h * 0.72, zf + 0.8], [1.6, h * 0.72 + 1.6, zf + 0.8], 0.3, 0.1);
    k.box("cloth", "#dfe6ea", -5, 5, h * 0.52, h * 0.6, zf - 0.8, zf + 0.1);
  },

  waterHeater(k, { w, d, h }) {
    const r = w / 2;
    const cz = d / 2 - r;
    const y0 = h * 0.14;
    k.turned("main", C, [0, y0, cz], [[0, 0], [r * 0.6, 0.4], [r * 0.92, 2.4], [r, 6], [r, h - y0 - 6], [r * 0.92, h - y0 - 2.4], [r * 0.6, h - y0 - 0.4], [0, h - y0]], 48);
    for (const y of [0.32, 0.84]) k.box("cloth", "#6a6d70", -w * 0.3, w * 0.3, h * y - 2.5, h * y + 2.5, -d / 2, cz - r * 0.7);
    pipes(k, [-w * 0.2, w * 0.2], y0 + 1, cz);
    for (const [x, c] of [[-w * 0.2, "#c0332b"], [w * 0.2, "#2f5a86"]] as const) k.rod("cloth", c, [x, y0 - 0.6, cz], [x, y0 + 0.4, cz], 1.9, 1.9, 18);
    k.rod("cloth", "#dad8d2", [0, y0 - 1, cz], [0, y0 + 1.5, cz], 5, 5, 28);
    k.rod("cloth", "#f7f5f0", [0, h * 0.36, d / 2 - 1], [0, h * 0.36, d / 2], 3.4, 3.4, 28);
    k.ring("shiny", STEEL, [0, h * 0.36, d / 2], 3.4, 0.35, { seg: 32, tubeSeg: 6 });
    k.beam("cloth", "#c0332b", [0, h * 0.36, d / 2 + 0.05], [1.8, h * 0.36 + 1.4, d / 2 + 0.05], 0.35, 0.1);
    k.box("glow", "#ffffff", -0.5, 0.5, h * 0.25, h * 0.262, d / 2 - 0.6, d / 2);
  },

  instantHeater(k, { w, d, h }) {
    const y0 = h * 0.34;
    const z = d / 2 - 4;
    k.pad("main", C, -w / 2, w / 2, y0, h, -d / 2, z, 1.6);
    k.rod("accent", C, [0, y0 + 9, z - 0.4], [0, y0 + 9, z + 1.6], 3.4, 3.1, 32);
    k.box("cloth", BLACK, -0.15, 0.15, y0 + 10, y0 + 12, z + 1.55, z + 1.7);
    k.box("glow", "#ffffff", -0.5, 0.5, y0 + 17, y0 + 18, z - 0.2, z + 0.1);
    // a swan-neck spout under it
    tube(k, "accent", C, [[0, y0 + 0.5, 0], [0, y0 - 4, 0], [0, y0 - 6, 2], [0, y0 - 4.4, d / 2 - 2.6], [0, y0 - 9, d / 2 - 0.9], [0, 0, d / 2 - 0.9]], 0.8);
    k.rod("shiny", STEEL, [-w * 0.3, 0, -d / 4], [-w * 0.3, y0 + 0.5, -d / 4], 0.75, 0.75, 12);
  },

  panelHeater(k, { w, d, h }) {
    k.box("cloth", "#6a6d70", -w * 0.34, w * 0.34, h * 0.2, h * 0.8, -d / 2, -d / 2 + 3);
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2 + 2.4, d / 2 - 0.4, 1.2);
    const n = Math.max(6, Math.round(w / 5));
    for (let i = 0; i < n; i++) {
      const x = -w * 0.42 + ((i + 0.5) * w * 0.84) / n;
      k.box("cloth", "#55585a", x - w * 0.026, x + w * 0.026, h - 5, h - 3.8, d / 2 - 0.6, d / 2 - 0.36);
      k.box("cloth", "#55585a", x - w * 0.026, x + w * 0.026, h - 0.2, h + 0.02, -0.8, 1.4);
    }
    k.pad("accent", C, w / 2 - 13, w / 2 - 3, 4, 9, d / 2 - 0.6, d / 2, 0.3);
    k.box("display", "#7fc4d6", w / 2 - 11.6, w / 2 - 7.4, 5.4, 7.6, d / 2 - 0.1, d / 2 + 0.04);
  },

  storageHeater(k, { w, d, h }) {
    for (const x of [-1, 1]) k.box("cloth", "#3a3c3e", x * w * 0.38 - 3, x * w * 0.38 + 3, 0, 5, -d / 2 + 1, d / 2 - 2);
    k.pad("main", C, -w / 2, w / 2, 4, h - 1, -d / 2, d / 2 - 0.5, 1.4);
    k.pad("main", C, -w / 2 - 0.0, w / 2, h - 2.4, h, -d / 2, d / 2, 0.8);
    grille(k, -w * 0.4, w * 0.4, 8, 20, d / 2 - 0.5, 6);
    k.box("cloth", "#c9c7c1", -w * 0.4, w * 0.4, h * 0.42, h * 0.425, d / 2 - 0.6, d / 2 - 0.44);
    for (const x of [0.28, 0.4]) {
      k.rod("accent", C, [x * w, h - 0.3, 0], [x * w, h + 1, 0], 2, 1.8, 24);
      k.box("cloth", "#f7f5f0", x * w - 0.15, x * w + 0.15, h + 0.95, h + 1.05, 0, 1.6);
    }
  },

  loftTank(k, { w, d, h }) {
    const t = (y: number, s: number) => ({ t: y, c: [0, 0] as [number, number], r: [(w / 2) * s, (d / 2) * s] as [number, number] });
    loft(k, "main", C, "y", [t(4, 0.86), t(6, 0.89), t(h - 9, 0.965), t(h - 8, 1), t(h - 5, 1), t(h - 4.9, 0.985)], { seg: 48, square: 3 });
    loft(k, "cloth", "#4a4f52", "y", [t(h - 5, 1), t(h - 3, 1), t(h - 1.2, 0.9), t(h, 0.4)], { seg: 48, square: 3 });
    for (const x of [-0.3, 0, 0.3]) k.box("cloth", "#a9825c", x * w - 4, x * w + 4, 0, 4.2, -d / 2 + 2, d / 2 - 2);
    for (const [x, y] of [[-0.3, 0.78], [0.32, 0.2]]) {
      k.rod("shiny", "#c9a24a", [x * w, h * y, d / 2 - 5], [x * w, h * y, d / 2 - 1], 2, 2, 6);
      k.rod("accent", C, [x * w, 0, d / 2 - 1.1], [x * w, h * y + 1, d / 2 - 1.1], 1.1, 1.1, 14);
    }
  },

  waterSoftener(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h * 0.78, -d / 2, d / 2, 2.4);
    k.pad("accent", C, -w / 2, w / 2, h * 0.79, h * 0.94, -d * 0.12, d / 2, 2);
    k.pad("main", C, -w / 2, w / 2, h * 0.79, h, -d / 2, -d * 0.14, 1.8);
    k.box("cloth", "#20282b", -w * 0.28, w * 0.28, h * 0.6, h * 0.7, d / 2 - 0.4, d / 2 + 0.08);
    k.box("display", "#8fd0e4", -w * 0.24, w * 0.08, h * 0.62, h * 0.68, d / 2 - 0.1, d / 2 + 0.14);
    for (const x of [-0.2, 0.2]) k.rod("shiny", STEEL, [x * w, h * 0.9, -d / 2 + 1.2], [x * w, h * 0.9, -d / 2 - 0.0], 1.4, 1.4, 14);
  },

  airCon(k, { w, d, h }) {
    // a rounded case: its outline from the side, drawn along the wall
    const pts: Array<[number, number]> = [[-d / 2, 2], [d * 0.12, 0], [d * 0.38, h * 0.2], [d / 2, h * 0.42], [d / 2, h * 0.86], [d * 0.44, h * 0.96], [d * 0.34, h], [-d / 2, h]];
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: w - 1.2, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.6, bevelOffset: -0.5, bevelSegments: 3 });
    g.translate(0, 0, -(w - 1.2) / 2).rotateY(Math.PI / 2);
    k.add("main", C, g);
    k.beam("cloth", "#2b2f32", [-w * 0.44, h * 0.105, d * 0.257], [w * 0.44, h * 0.105, d * 0.257], 0.3, d * 0.24);
    k.box("accent", C, -w * 0.44, w * 0.44, h * 0.06, h * 0.085, d * 0.16, d * 0.42, { rot: [-0.5, 0, 0] });
    for (let i = 0; i < 26; i++) k.box("cloth", "#8f9294", -w * 0.45 + (i * w * 0.9) / 26, -w * 0.45 + ((i + 0.6) * w * 0.9) / 26, h - 0.1, h + 0.03, -d * 0.36, d * 0.24);
    k.box("cloth", "#d5d4cf", -w / 2 + 0.6, w / 2 - 0.6, h * 0.44, h * 0.448, d / 2 - 0.2, d / 2 + 0.03);
    digits(k, "21", w * 0.4, h * 0.62, d / 2 + 0.05, h * 0.13, "#6f9fb0");
  },

  portableAirCon(k, { w, d, h }) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod("cloth", BLACK, [x * w * 0.36 - 1, 2, z * d * 0.32], [x * w * 0.36 + 1, 2, z * d * 0.32], 2, 2, 16);
    const zf = d / 2;
    k.pad("main", C, -w / 2, w / 2, 3.6, h, -d / 2 + 5, zf, 4);
    k.box("accent", C, -w * 0.38, w * 0.38, h * 0.74, h * 0.9, zf - 1, zf + 0.05);
    for (let i = 0; i < 5; i++) k.box("cloth", "#55585a", -w * 0.36, w * 0.36, h * (0.755 + i * 0.028), h * (0.767 + i * 0.028), zf - 0.2, zf + 0.6, { rot: [0.5, 0, 0] });
    for (let i = 0; i < 12; i++) k.box("cloth", "#c9c7c1", -w * 0.36, w * 0.36, h * 0.12 + i * 1.7, h * 0.12 + i * 1.7 + 0.6, zf - 0.3, zf + 0.05);
    k.box("cloth", "#20282b", -w * 0.22, w * 0.22, h - 0.2, h + 0.06, 1, 9);
    k.box("display", "#8fd0e4", -w * 0.08, w * 0.08, h, h + 0.1, 3, 7);
    // the hose at the back, ribbed
    const hose: V3[] = [[0, h * 0.5, -d / 2 + 5], [0, h * 0.53, -d / 2 + 2.5]];
    k.rod("cloth", "#e4e3de", hose[0], hose[1], 7, 7, 28);
    for (let i = 0; i < 9; i++) k.ring("cloth", "#e4e3de", [0, h * 0.53 + 1.6 + i * 1.9, -d / 2 + 2.6], 6.2, 1, { rot: [Math.PI / 2, 0, 0], seg: 26, tubeSeg: 6 });
  },

  ceilingFan(k, { w, h }) {
    k.turned("accent", C, [0, h - 5, 0], [[1.4, 0], [5.4, 1.6], [6.6, 4], [6.6, 5], [0, 5]], 32);
    k.rod("accent", C, [0, 12, 0], [0, h - 4.6, 0], 1.2, 1.2, 14);
    k.turned("accent", C, [0, 0, 0], [[0, 0], [3.4, 0.3], [6.4, 1.8], [9.6, 4.4], [10.4, 6.6], [10.4, 9.4], [8.6, 11.6], [2, 13], [0, 13]], 40);
    for (let i = 0; i < 5; i++) {
      const b = dressKit(4);
      const long = w / 2 - 9;
      b.box("accent", C, 0, 9, -0.4, 0.4, -2, 2);
      // a blade, a little wider towards its rounded tip
      const s = new THREE.Shape();
      s.moveTo(6, -4.4);
      s.lineTo(long - 4, -6.4);
      s.quadraticCurveTo(long, -6.2, long, 0);
      s.quadraticCurveTo(long, 6.2, long - 4, 6.4);
      s.lineTo(6, 4.4);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.15, bevelSegments: 1 });
      g.rotateX(Math.PI / 2 + 0.2);
      b.add("main", C, g);
      k.absorb(b, new THREE.Matrix4().makeRotationY((i / 5) * Math.PI * 2 + Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(9, 8, 0)));
    }
  },

  extractorFan(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 1.2, 0.8);
    k.pad("accent", C, -w * 0.42, w * 0.42, h * 0.08, h * 0.92, d / 2 - 0.9, d / 2, 0.4);
    for (const s of [-1, 1]) k.box("cloth", "#6a6d70", -w * 0.4, w * 0.4, h / 2 + s * h * 0.405 - 0.2, h / 2 + s * h * 0.405 + 0.2, d / 2 - 1.3, d / 2 - 1.1);
  },

  ceilingVent(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[r * 0.66, h * 0.55], [r * 0.7, h * 0.3], [r * 0.96, h * 0.6], [r, h * 0.85], [r, h], [r * 0.6, h]], 40);
    k.drum("cloth", "#4a4d50", [0, h - 0.2, 0], r * 0.68, 0.2, 36);
    k.turned("accent", C, [0, 0, 0], [[0, 0], [r * 0.44, 0.1], [r * 0.5, h * 0.3], [r * 0.36, h * 0.5], [0, h * 0.5]], 36);
    k.rod("shiny", STEEL, [0, h * 0.4, 0], [0, h, 0], 0.4, 0.4, 8);
  },

  dehumidifier(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 1.4, h, -d / 2, d / 2 - 0.3, 3.4);
    for (const x of [-1, 1]) k.box("cloth", BLACK, x * w * 0.34 - 3, x * w * 0.34 + 3, 0, 2, -d * 0.32, d * 0.32);
    k.pad("accent", C, -w * 0.4, w * 0.4, 5, h * 0.36, d / 2 - 1.6, d / 2, 1);
    k.box("cloth", "#20282b", -w * 0.1, w * 0.1, h * 0.28, h * 0.31, d / 2 - 0.4, d / 2 + 0.05);
    grille(k, -w * 0.36, w * 0.36, h * 0.46, h * 0.84, d / 2 - 0.2, 11, "main");
    k.box("display", "#8fd0e4", -w * 0.09, w * 0.09, h * 0.4, h * 0.425, d / 2 - 0.4, d / 2 - 0.2);
    k.box("cloth", "#55585a", -w * 0.3, w * 0.3, h - 0.1, h + 0.03, -d * 0.26, d * 0.1);
  },

  waterCooler(k, { w, d, h }) {
    const top = h * 0.7;
    k.pad("main", C, -w / 2, w / 2, 0, top, -d / 2, d / 2 - 1.6, 2);
    k.box("accent", C, -w * 0.42, w * 0.42, h * 0.38, top - 3, d / 2 - 1.9, d / 2 - 1.4);
    k.box("cloth", "#101213", -w * 0.34, w * 0.34, h * 0.42, h * 0.56, d / 2 - 1.5, d / 2 - 1.3);
    k.pad("accent", C, -w * 0.3, w * 0.3, h * 0.41, h * 0.425, d / 2 - 2, d / 2, 0.3);
    for (const [x, c] of [[-0.16, "#2f6fa8"], [0.16, "#c0332b"]] as const) {
      k.rod("cloth", "#e9e8e4", [x * w, h * 0.545, d / 2 - 1.5], [x * w, h * 0.545, d / 2 + 0.4], 1, 1, 14);
      k.box("cloth", c, x * w - 1, x * w + 1, h * 0.553, h * 0.568, d / 2 - 1.2, d / 2 + 0.8);
    }
    // the bottle, upside down in its collar
    const r = w * 0.43;
    const b = h - top;
    k.drum("accent", C, [0, top - 0.4, -1], r * 0.62, 2, 32);
    k.turned("glass", "#8fc2dc", [0, top, -1], [[r * 0.3, 0], [r * 0.36, b * 0.12], [r * 0.9, b * 0.28], [r, b * 0.38], [r, b * 0.55], [r * 0.96, b * 0.58], [r, b * 0.61], [r, b * 0.92], [r * 0.9, b], [0, b * 0.98]], 40);
    k.turned("glass", "#5fa6cc", [0, top, -1], [[0, 0.4], [r * 0.32, b * 0.12], [r * 0.86, b * 0.28], [r * 0.95, b * 0.38], [r * 0.95, b * 0.78], [0, b * 0.78]], 36);
  },

  smartPanel(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.05, 0.5);
    const z = d / 2;
    const tile = (x0: number, x1: number, y0: number, y1: number, c: string, up = 0) => k.box("display", c, w * x0, w * x1, h * y0, h * y1, z - 0.02, z + 0.02 + up);
    k.box("display", SCREEN, -w * 0.46, w * 0.46, h * 0.07, h * 0.93, z - 0.08, z - 0.03);
    tile(-0.42, -0.06, 0.52, 0.86, "#2f4a57");
    digits(k, "20", -w * 0.24, h * 0.69, z + 0.03, h * 0.17, "#f4efe6");
    tile(-0.02, 0.19, 0.52, 0.86, "#e0a94a");
    tile(0.22, 0.42, 0.52, 0.86, "#3c5663");
    for (let i = 0; i < 4; i++) tile(-0.42 + i * 0.215, -0.23 + i * 0.215, 0.14, 0.46, ["#3c5663", "#3c5663", "#5f8f7a", "#3c5663"][i]);
    // a lamp on the lit tile, bars of sound on another
    k.rod("display", "#fff6e0", [w * 0.085, h * 0.71, z], [w * 0.085, h * 0.71, z + 0.04], h * 0.07, h * 0.07, 20);
    for (let i = 0; i < 4; i++) tile(0.27 + i * 0.028, 0.285 + i * 0.028, 0.62, 0.68 + ((i * 7) % 4) * 0.03, "#b9d3dc", 0.03);
  },

  videoIntercom(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.1, 0.9);
    const z = d / 2;
    k.box("cloth", "#0f1417", -w * 0.42, w * 0.42, h * 0.4, h * 0.94, z - 0.2, z - 0.07);
    // the front step: sky, a hedge, the path and whoever has called
    const bit = (x0: number, x1: number, y0: number, y1: number, c: string, up = 0) => k.box("display", c, w * x0, w * x1, h * y0, h * y1, z - 0.08, z - 0.04 + up);
    bit(-0.39, 0.39, 0.66, 0.92, "#b9d0dc");
    bit(-0.39, 0.39, 0.53, 0.68, "#6f8f62", 0.01);
    bit(-0.39, 0.39, 0.42, 0.54, "#b5aea2", 0.02);
    k.rod("display", "#d9a98a", [0, h * 0.73, z - 0.06], [0, h * 0.73, z], w * 0.09, w * 0.09, 20);
    k.ball("display", "#5b4032", [0, h * 0.755, z - 0.03], [w * 0.1, w * 0.07, 0.04], 14);
    k.pad("display", "#3f6f8f", -w * 0.17, w * 0.17, h * 0.42, h * 0.67, z - 0.08, z, 0.03);
    k.rod("accent", C, [-w * 0.2, h * 0.26, z - 0.3], [-w * 0.2, h * 0.26, z], w * 0.1, w * 0.095, 28);
    k.rod("cloth", "#c0453b", [w * 0.2, h * 0.26, z - 0.3], [w * 0.2, h * 0.26, z], w * 0.1, w * 0.095, 28);
    for (let i = 0; i < 5; i++) k.box("cloth", "#8f8d88", -w * 0.14 + i * w * 0.06, -w * 0.11 + i * w * 0.06, h * 0.08, h * 0.13, z - 0.2, z - 0.06);
  },

  doorChime(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, h * 0.42, h, -d / 2, d / 2, 1.1);
    for (let i = 0; i < 6; i++) k.box("cloth", "#9a9892", -w * 0.3, w * 0.3, h * (0.56 + i * 0.045), h * (0.572 + i * 0.045), d / 2 - 0.1, d / 2 + 0.04);
    // the tubes that ring
    for (const [x, y] of [[-0.27, 0.1], [0, 0], [0.27, 0.16]]) {
      k.rod("accent", C, [x * w, h * y, 0], [x * w, h * 0.45, 0], 0.95, 0.95, 18);
      k.rod("cloth", BLACK, [x * w, h * y - 0.01, 0], [x * w, h * y + 0.02, 0], 0.7, 0.7, 14);
    }
  },

  alarmPanel(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 0.4, 0.8);
    const z = d / 2 - 0.4;
    k.box("cloth", "#20282b", -w * 0.42, w * 0.42, h * 0.66, h * 0.9, z - 0.1, z + 0.05);
    k.box("display", "#8fd0e4", -w * 0.39, w * 0.39, h * 0.69, h * 0.87, z, z + 0.08);
    for (let i = 0; i < 6; i++) k.box("display", "#1a3038", -w * 0.34 + i * w * 0.085, -w * 0.28 + i * w * 0.085, h * 0.75, h * 0.8, z + 0.05, z + 0.1);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) k.pad("accent", C, -w * 0.4 + c * w * 0.17, -w * 0.26 + c * w * 0.17, h * (0.08 + r * 0.14), h * (0.18 + r * 0.14), z - 0.2, d / 2, 0.15);
    for (const [i, c] of ["#c0453b", "#d9a02b", "#4f9d6b"].entries()) k.pad("cloth", c, w * 0.2, w * 0.4, h * (0.09 + i * 0.19), h * (0.2 + i * 0.19), z - 0.2, d / 2, 0.15);
  },

  motionSensor(k, { w, d, h }) {
    const r = (t: number, half: number, deep: number) => ({ t, c: [0, -d / 2 + deep / 2] as [number, number], r: [half, deep / 2] as [number, number] });
    loft(k, "main", C, "y", [r(0, w * 0.36, d * 0.5), r(h * 0.1, w * 0.46, d * 0.72), r(h * 0.5, w / 2, d * 0.9), r(h * 0.9, w / 2, d * 0.86), r(h, w * 0.42, d * 0.7)], { seg: 28, square: 1.4 });
    k.ball("accent", C, [0, h * 0.42, d * 0.24], [w * 0.36, h * 0.24, d * 0.26], 24);
    for (const x of [-0.18, 0, 0.18]) k.box("cloth", "#c4c3bd", x * w - 0.04, x * w + 0.04, h * 0.24, h * 0.6, d * 0.3, d * 0.49);
    k.box("cloth", "#c0453b", -0.25, 0.25, h * 0.8, h * 0.83, d * 0.3, d * 0.4);
  },

  domeCamera(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, h * 0.5, 0], [[r * 0.72, 0], [r * 0.92, 0.5], [r, 1.6], [r, h * 0.5], [0, h * 0.5]], 40);
    k.ball("accent", C, [0, h * 0.54, 0], [r * 0.73, h * 0.54, r * 0.73], 28);
    k.rod("shiny", "#6f8fa0", [0, h * 0.26, r * 0.5], [0, h * 0.2, r * 0.64], r * 0.2, r * 0.18, 20);
  },

  smokeAlarm(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.6, 0], [r * 0.7, h * 0.12], [r * 0.72, h * 0.3]], 40);
    k.turned("accent", C, [0, h * 0.26, 0], [[r * 0.68, 0], [r * 0.7, h * 0.22]], 40);
    k.turned("main", C, [0, 0, 0], [[r * 0.6, h * 0.46], [r * 0.9, h * 0.42], [r, h * 0.62], [r, h], [0, h]], 40);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      k.box("main", C, Math.cos(a) * r * 0.74 - 0.12, Math.cos(a) * r * 0.74 + 0.12, h * 0.24, h * 0.46, Math.sin(a) * r * 0.74 - 0.12, Math.sin(a) * r * 0.74 + 0.12);
    }
    k.rod("cloth", "#dad8d2", [0, -0.08, 0], [0, 0.1, 0], r * 0.22, r * 0.22, 24);
    k.rod("cloth", "#c0332b", [r * 0.42, -0.08, 0], [r * 0.42, 0.1, 0], 0.22, 0.22, 10);
  },

  coAlarm(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2, 0.9);
    const z = d / 2;
    k.box("display", "#a9c4a4", -w * 0.38, -w * 0.02, h * 0.42, h * 0.76, z - 0.1, z + 0.04);
    digits(k, "0", -w * 0.2, h * 0.59, z + 0.05, h * 0.24, "#1a241c");
    for (let i = 0; i < 6; i++) k.box("accent", C, w * 0.08, w * 0.4, h * (0.3 + i * 0.09), h * (0.335 + i * 0.09), z - 0.1, z + 0.05);
    k.rod("cloth", "#dad8d2", [-w * 0.2, h * 0.22, z - 0.1], [-w * 0.2, h * 0.22, z + 0.12], h * 0.08, h * 0.08, 20);
    k.rod("cloth", "#4f9d6b", [w * 0.12, h * 0.16, z - 0.1], [w * 0.12, h * 0.16, z + 0.06], 0.22, 0.22, 10);
  },

  loftHatch(k, { w, d, h }) {
    hatchFrame(k, w, d, 0, h, 5);
    k.box("cloth", "#4a4744", -w / 2 + 5, w / 2 - 5, h * 0.55, h, -d / 2 + 5, d / 2 - 5);
    k.pad("main", C, -w / 2 + 5.5, w / 2 - 5.5, h * 0.2, h * 0.7, -d / 2 + 5.5, d / 2 - 5.5, 0.5);
    // the catch, turned with a pole
    k.rod("accent", C, [0, h * 0.05, d / 2 - 11], [0, h * 0.25, d / 2 - 11], 1.8, 1.8, 24);
    k.box("cloth", SLOT, -1.1, 1.1, 0, h * 0.06, d / 2 - 11.25, d / 2 - 10.75);
  },

  loftHatchPanelled(k, { w, d, h }) {
    hatchFrame(k, w, d, h * 0.2, h, 6);
    const [X, Z] = [w / 2 - 6.4, d / 2 - 6.4];
    k.box("cloth", "#4a4744", -X - 0.4, X + 0.4, h * 0.8, h, -Z - 0.4, Z + 0.4);
    k.box("main", C, -X, X, h * 0.55, h * 0.85, -Z, Z);
    // stiles, rails and three raised panels
    for (const s of [-1, 1]) k.box("main", C, s > 0 ? X - 7 : -X, s > 0 ? X : -X + 7, h * 0.3, h * 0.6, -Z, Z);
    const each = (2 * Z - 7) / 3;
    for (let i = 0; i <= 3; i++) k.box("main", C, -X + 7, X - 7, h * 0.3, h * 0.6, -Z + i * each, -Z + i * each + 7);
    for (let i = 0; i < 3; i++) k.pad("main", C, -X + 10, X - 10, h * 0.42, h * 0.62, -Z + i * each + 10, -Z + (i + 1) * each - 3, 0.6);
    k.rod("accent", C, [0, h * 0.2, Z - 3.5], [0, h * 0.35, Z - 3.5], 2, 2, 24);
    k.ring("accent", C, [0, h * 0.14, Z - 5], 2.2, 0.3, { rot: [Math.PI / 2 - 0.2, 0, 0], seg: 24, tubeSeg: 8 });
  },

  loftLadder(k, { w, d, h }) {
    const t = 6;
    hatchFrame(k, w, d, h - 3, h, t);
    // the dark of the loft, with a joist or two in it
    k.box("cloth", "#25221f", -w / 2 + t, w / 2 - t, h - 0.6, h - 0.2, -d / 2 + t, d / 2 - t);
    for (const z of [-0.12, 0.22]) k.box("cloth", "#6b5442", -w / 2 + t, w / 2 - t, h - 1, h - 0.5, z * d - 2.4, z * d + 2.4);
    // hinged at the back, the hatch hangs along the ladder, which runs on to the floor
    const top: [number, number] = [-d / 2 + t + 2, h - 3];
    const foot: [number, number] = [d / 2 - 5, 0];
    const lean = Math.atan2(top[1], foot[0] - top[0]);
    const long = Math.hypot(top[1], foot[0] - top[0]);
    const s = dressKit(6);
    // drawn along the slope: x across, y down the ladder, z out from it
    const X = w / 2 - t - 1;
    const leaf = Math.min(d - 2 * t - 4, long * 0.55);
    s.pad("main", C, -X, X, 1, leaf, -8, -5, 0.6);
    for (const e of [-1, 1]) {
      const x = e * (X - 6);
      // three sections of ladder, folded out
      for (let i = 0; i < 3; i++) s.box("accent", C, x - 1.3, x + 1.3, (long * i) / 3 + 0.5, (long * (i + 1)) / 3 - (i === 2 ? 3 : 0.5), -4.2, 4.2);
      for (let i = 1; i < 3; i++) s.box("shiny", STEEL, x + e * 1.3, x + e * 1.8, (long * i) / 3 - 6, (long * i) / 3 + 6, -2.4, 2.4);
      s.box("cloth", BLACK, x - 1.6, x + 1.6, long - 6, long - 3, -4.4, 4.4);
      s.box("cloth", "#8f9294", x - 1.2, x + 1.2, 6, 16, -5.4, -4);
    }
    const n = Math.max(6, Math.round(h / 25));
    for (let i = 1; i < n; i++) s.box("accent", C, -X + 7.2, X - 7.2, (long * i) / n - 1.1, (long * i) / n + 1.1, -4, 4, { rot: [Math.PI / 2 - lean - Math.PI / 2, 0, 0] });
    // from the slope's own frame: y runs down it, z towards whoever climbs
    const down = new THREE.Vector3(0, -Math.sin(lean), Math.cos(lean));
    const out = new THREE.Vector3(0, Math.cos(lean), Math.sin(lean));
    k.absorb(s, new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(down, out), down, out).setPosition(0, top[1], top[0]));
    // a handrail down one side
    const at = (l: number, o: number): V3 => [X - 3, top[1] - Math.sin(lean) * l + Math.cos(lean) * o, top[0] + Math.cos(lean) * l + Math.sin(lean) * o];
    k.rod("shiny", BLACK, at(leaf * 0.35, 12), at(leaf * 1.05, 12), 1.1, 1.1, 12);
    for (const l of [0.42, 0.98]) k.rod("shiny", BLACK, at(leaf * l, 3), at(leaf * l, 12), 0.8, 0.8, 10);
  },

  wallCharger(k, { w, d, h }) {
    const y0 = h * 0.4;
    const z = d / 2 - 3;
    k.pad("main", C, -w / 2, w / 2, y0, h, -d / 2, z - 1, 2.6);
    k.pad("accent", C, -w * 0.38, w * 0.38, y0 + (h - y0) * 0.4, h - 2.4, z - 2, z - 0.6, 0.6);
    k.box("glow", "#ffffff", -w * 0.24, w * 0.24, h - 7, h - 6.4, z - 0.8, z - 0.5);
    // the plug in its holder, and the cable looped under it
    k.rod("accent", C, [0, y0 + 5.4, z - 2], [0, y0 + 5.4, z + 1.4], 3.4, 3.1, 28);
    k.pad("accent", C, -2.2, 2.2, y0 - 3, y0 + 7, z, d / 2, 1.2);
    for (let i = 0; i < 3; i++) k.ring("accent", C, [0, h * 0.235, -d / 2 + 2.4 + i * 1.9], w * 0.5 - 0.9 - i * 0.3, 0.9, { seg: 40, tubeSeg: 10 });
    k.box("main", C, -2.4, 2.4, h * 0.36, y0 + 1, -d / 2, -d / 2 + 7);
    tube(k, "accent", C, [[0, y0 - 2.4, d / 2 - 1.5], [0.6, h * 0.2, d / 2 - 1.6], [1, 1, z - 3], [0.4, 0.9, -d / 2 + 6]], 0.9);
  },

  homeBattery(k, { w, d, h }) {
    k.box("cloth", "#6a6d70", -w * 0.4, w * 0.4, h * 0.1, h * 0.9, -d / 2, -d / 2 + 2);
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2 + 1.4, d / 2, 3);
    k.box("glow", "#ffffff", -w / 2 + 6, -w / 2 + 6.7, h * 0.3, h * 0.72, d / 2 - 0.2, d / 2 + 0.05);
    k.box("accent", C, -w / 2 + 6, -w / 2 + 6.7, h * 0.72, h * 0.86, d / 2 - 0.2, d / 2 + 0.04);
    k.box("cloth", "#cfcdc7", -w * 0.06, w * 0.06, h * 0.92, h * 0.93, d / 2 - 0.2, d / 2 + 0.05);
    for (let i = 0; i < 9; i++) k.box("cloth", "#8f9294", w / 2 - 0.3, w / 2 + 0.03, h * 0.12 + i * 3, h * 0.12 + i * 3 + 1.4, -d * 0.24, d * 0.24);
  },

  meterBox(k, { w, d, h }) {
    k.box("main", C, -w / 2 + 1, w / 2 - 1, 1, h - 1, -d / 2, d / 2 - 2);
    k.pad("main", C, -w / 2, w / 2, 0, h, d / 2 - 2.4, d / 2 - 0.8, 0.7);
    k.pad("main", C, -w / 2 + 3, w / 2 - 3, 3, h - 3, d / 2 - 1.2, d / 2 - 0.2, 0.4);
    k.rod("accent", C, [w / 2 - 6, h / 2, d / 2 - 0.4], [w / 2 - 6, h / 2, d / 2], 1.3, 1.3, 20);
    k.box("accent", C, w / 2 - 6.6, w / 2 - 5.4, h / 2 - 0.15, h / 2 + 0.15, d / 2 - 0.1, d / 2 + 0.05);
    for (const y of [0.15, 0.85]) k.rod("cloth", "#c9c7c1", [-w / 2 + 1.4, h * y - 3, d / 2 - 0.9], [-w / 2 + 1.4, h * y + 3, d / 2 - 0.9], 0.6, 0.6, 10);
    k.panel("cloth", "#e0b02c", [[-3, h * 0.74, d / 2 - 0.15], [3, h * 0.74, d / 2 - 0.15], [0, h * 0.82, d / 2 - 0.15]]);
    k.panel("accent", C, [[-0.4, h * 0.76, d / 2 - 0.1], [0.5, h * 0.775, d / 2 - 0.1], [0.2, h * 0.8, d / 2 - 0.1]]);
  },

  outdoorSocket(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d * 0.16, 1.2);
    k.pad("accent", C, -w * 0.46, w * 0.46, h * 0.1, h * 0.94, d * 0.12, d / 2, 2);
    k.box("cloth", "#55585a", -w * 0.47, w * 0.47, h * 0.5 - 0.1, h * 0.5 + 0.1, d * 0.14, d * 0.18);
    k.pad("main", C, -w * 0.12, w * 0.12, h * 0.02, h * 0.14, d * 0.1, d * 0.4, 0.5);
    for (const x of [-0.3, 0.3]) k.rod("cloth", BLACK, [x * w, -0.0, 0], [x * w, 1.4, 0], 1.3, 1.3, 18);
    for (const x of [-0.36, 0.36]) k.rod("main", C, [x * w - 1.4, h * 0.95, d * 0.16], [x * w + 1.4, h * 0.95, d * 0.16], 0.7, 0.7, 14);
  },

  outdoorTap(k, { w, d, h }) {
    const y = h * 0.52;
    k.rod("main", C, [0, y, -d / 2], [0, y, -d / 2 + 0.7], 2.7, 2.7, 28);
    k.rod("main", C, [0, y, -d / 2], [0, y, 1], 1.1, 1.1, 18);
    k.ball("main", C, [0, y, 1.4], 1.7, 20);
    tube(k, "main", C, [[0, y, 1.4], [0, y + 0.3, 4], [0, y - 0.8, d / 2 - 2.2], [0, y - 3.4, d / 2 - 1.5], [0, 2.4, d / 2 - 1.5]], 1.05);
    for (let i = 0; i < 4; i++) k.ring("main", C, [0, 0.5 + i * 0.6, d / 2 - 1.5], 1.2, 0.24, { rot: [Math.PI / 2, 0, 0], seg: 22, tubeSeg: 6 });
    k.rod("main", C, [0, y + 1, 1.4], [0, h - 2.2, 1.4], 0.75, 0.6, 14);
    k.rod("accent", C, [-w / 2 + 0.8, h - 1.4, 1.4], [w / 2 - 0.8, h - 1.4, 1.4], 0.75, 0.75, 14);
    for (const s of [-1, 1]) k.ball("accent", C, [s * (w / 2 - 0.9), h - 1.2, 1.4], [0.9, 1.1, 0.8], 14);
    k.rod("main", C, [0, h - 2.3, 1.4], [0, h, 1.4], 0.9, 0.7, 14);
  },

  alarmBox(k, { w, d, h }) {
    // a shield, narrower at its foot
    const pts: Array<[number, number]> = [[-w / 2, h], [w / 2, h], [w / 2, h * 0.36], [w * 0.3, h * 0.06], [w * 0.2, 0], [-w * 0.2, 0], [-w * 0.3, h * 0.06], [-w / 2, h * 0.36]];
    const slice = (mat: "main" | "accent", z0: number, z1: number, s: number) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, h / 2 + (y - h / 2) * s))), { depth: z1 - z0 - 0.6, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.3, bevelOffset: -0.5, bevelSegments: 2 });
      g.translate(0, 0, z0 + 0.3);
      k.add(mat, C, g);
    };
    slice("accent", -d / 2, d / 2 - 2.4, 1);
    slice("main", d / 2 - 2.8, d / 2, 0.93);
    k.box("accent", C, -w * 0.34, w * 0.34, h * 0.56, h * 0.7, d / 2 - 0.2, d / 2 + 0.06);
    k.box("cloth", "#f7f5f0", -w * 0.26, w * 0.26, h * 0.615, h * 0.645, d / 2, d / 2 + 0.1);
    for (const x of [-0.16, 0.16]) k.rod("cloth", "#c0332b", [x * w, h * 0.2, d / 2 - 0.2], [x * w, h * 0.2, d / 2 + 0.08], 0.6, 0.6, 14);
    for (let i = 0; i < 5; i++) k.box("cloth", "#9a9892", -w * 0.16, w * 0.16, h * (0.3 + i * 0.035), h * (0.31 + i * 0.035), d / 2 - 0.1, d / 2 + 0.05);
  },
} satisfies Partial<Record<HouseholdKind, Recipe>>;

/** Which strokes of a figure eight each number is drawn with: top, top left, top right, middle, bottom left, bottom right, bottom. */
const STROKES: Record<string, string> = { "0": "1110111", "1": "0010010", "2": "1011101", "3": "1011011", "4": "0111010", "5": "1101011", "6": "1101111", "7": "1010010", "8": "1111111", "9": "1111011" };

/** Numbers on a lit screen facing the room, `h` tall, their middle at (x, y). */
function digits(k: DressKit, text: string, x: number, y: number, z: number, h: number, color: string) {
  const w = h * 0.5;
  const step = w * 1.4;
  const t = h * 0.07;
  [...text].forEach((c, i) => {
    const cx = x + (i - (text.length - 1) / 2) * step;
    const across = (at: number) => k.box("display", color, cx - w / 2, cx + w / 2, at - t, at + t, z, z + 0.03);
    const up = (side: number, y0: number) => k.box("display", color, cx + (side * w) / 2 - t, cx + (side * w) / 2 + t, y0, y0 + h / 2, z, z + 0.03);
    const s = STROKES[c];
    if (s[0] === "1") across(y + h / 2);
    if (s[1] === "1") up(-1, y);
    if (s[2] === "1") up(1, y);
    if (s[3] === "1") across(y);
    if (s[4] === "1") up(-1, y - h / 2);
    if (s[5] === "1") up(1, y - h / 2);
    if (s[6] === "1") across(y - h / 2);
  });
}

type SmallRecipe = (k: DressKit, s: { w: number; d: number; h: number }) => void;

/** The smart home's small things, which stand on a shelf or a table. */
export const SYSTEMS_SMALL = {
  smartHub(k, { w, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.9, 0], [r, h * 0.2], [r, h * 0.7], [r * 0.9, h * 0.95], [r * 0.5, h], [0, h]], 44);
    k.ring("accent", C, [0, h * 0.42, 0], r + 0.02, 0.12, { rot: [Math.PI / 2, 0, 0], seg: 44, tubeSeg: 6 });
    k.box("glow", "#ffffff", -0.5, 0.5, h * 0.62, h * 0.7, r - 0.3, r + 0.05);
  },

  indoorCamera(k, { w, d, h }) {
    const r = w / 2;
    k.turned("main", C, [0, 0, 0], [[0, 0], [r * 0.9, 0], [r, 0.5], [r * 0.9, 1.1], [0, 1.3]], 36);
    k.rod("main", C, [0, 1, -d * 0.06], [0, h * 0.5, -d * 0.12], 0.6, 0.6, 14);
    k.pad("main", C, -r, r, h * 0.38, h, -d / 2, d / 2 - 0.6, r * 0.8);
    k.rod("accent", C, [0, h * 0.69, d / 2 - 1.4], [0, h * 0.69, d / 2 - 0.2], r * 0.74, r * 0.7, 36);
    k.rod("shiny", "#5f7f90", [0, h * 0.69, d / 2 - 0.3], [0, h * 0.69, d / 2], r * 0.3, r * 0.26, 24);
    k.box("glow", "#ffffff", -0.15, 0.15, h * 0.5, h * 0.53, d / 2 - 0.4, d / 2 - 0.12);
  },

  energyDisplay(k, { w, d, h }) {
    const lean = 0.28;
    const s = dressKit(2);
    s.pad("main", C, -w / 2, w / 2, 0, h / Math.cos(lean), -1.1, 1.1, 0.8);
    s.box("display", "#16242c", -w * 0.44, w * 0.44, h * 0.14, h * 0.94, 1.05, 1.14);
    digits(s, "142", -w * 0.16, h * 0.64, 1.16, h * 0.24, "#f4efe6");
    // green, amber, red: how much is being used
    for (let i = 0; i < 9; i++) s.box("display", i < 4 ? "#5fae7a" : i < 7 ? "#3f3a26" : "#3f2624", -w * 0.38 + i * w * 0.085, -w * 0.31 + i * w * 0.085, h * 0.24, h * 0.34, 1.12, 1.17);
    k.absorb(s, new THREE.Matrix4().makeTranslation(0, 0, d / 2 - 1.2).multiply(new THREE.Matrix4().makeRotationX(-lean)));
    k.beam("accent", C, [0, h * 0.62, d / 2 - 1.4 - h * 0.2], [0, 0.4, -d / 2 + 0.5], w * 0.4, 0.5);
  },

  airMonitor(k, { w, d, h }) {
    k.pad("main", C, -w / 2, w / 2, 0, h, -d / 2, d / 2, 1.1);
    k.box("accent", C, -w * 0.4, w * 0.4, h * 0.4, h * 0.88, d / 2 - 0.2, d / 2 + 0.02);
    digits(k, "46", -w * 0.1, h * 0.64, d / 2 + 0.03, h * 0.24, "#8fe0b0");
    for (let i = 0; i < 7; i++) k.box("cloth", "#8f8d88", -w * 0.36 + i * w * 0.11, -w * 0.3 + i * w * 0.11, h * 0.12, h * 0.26, d / 2 - 0.1, d / 2 + 0.03);
  },

  extensionLead(k, { w, d, h }) {
    const x0 = -w / 2 + 6;
    k.pad("main", C, x0, w / 2, 0, h, -d / 2, d / 2 - 3, 0.8);
    const n = Math.max(2, Math.round((w - 6) / 7));
    const step = (w - 7) / n;
    for (let i = 0; i < n; i++) {
      const s = dressKit(1);
      pins(s, 0, 0, 0);
      s.pad("accent", C, 2, 2.9, -0.8, 0.8, -0.1, 0.35, 0.12);
      k.absorb(s, new THREE.Matrix4().makeTranslation(x0 + 0.5 + (i + 0.5) * step, h, (-d / 2 + d / 2 - 3) / 2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
    }
    tube(k, "main", C, [[x0 + 0.5, h * 0.4, -1.5], [-w / 2 + 2, 0.6, -1], [-w / 2 + 1, 0.5, d / 2 - 3], [-w / 2 + 6, 0.5, d / 2 - 0.6], [w * 0.2, 0.5, d / 2 - 0.6], [w / 2, 0.5, d / 2 - 0.5]], 0.45);
  },
} satisfies Record<string, SmallRecipe>;

