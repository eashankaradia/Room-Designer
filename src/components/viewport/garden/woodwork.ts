"use client";

import * as THREE from "three";
import { Kit } from "./kit";
import { tint } from "./plantForms";

/** Parts that garden furniture and buildings share: slatted tops, chairs, legs, boarding, doors and roofs. */

export const STEEL = "#c3c7c9";
export const BLACK = "#1d1e20";

/** A slatted timber top or seat from x0..x1, z0..z1 with its surface at y. */
export function slats(k: Kit, c: string, x0: number, x1: number, z0: number, z1: number, y: number, t: number, slat: number, across = false) {
  const [a, b] = across ? [z0, z1] : [x0, x1];
  const n = Math.max(1, Math.round((b - a) / (slat + 0.8)));
  const s = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const p = a + i * s;
    if (across) k.box("wood", c, x0, x1, y - t, y, p + 0.4, p + s - 0.4, { vary: 0.08 });
    else k.box("wood", c, p + 0.4, p + s - 0.4, y - t, y, z0, z1, { vary: 0.08 });
  }
}

export function gardenChair(k: Kit, x: number, z: number, turn: number, w: number, d: number, h: number, frame: string, seat: string) {
  // built round the origin facing +z, then turned into place
  const sub = new Kit(Math.round(x * 7 + z * 13 + 99));
  sub.swap = k.swap;
  const sh = h * 0.52;
  for (const sx of [-1, 1]) {
    sub.beam("metal", frame, [sx * (w / 2 - 1.5), 0, d / 2 - 3], [sx * (w / 2 - 1.5), sh + 19, d / 2 - 5], 2.4, 2.4);
    sub.beam("metal", frame, [sx * (w / 2 - 1.5), 0, -d / 2 + 2], [sx * (w / 2 - 1.5), h, -d / 2 + 1.4], 2.4, 2.4);
    sub.box("wood", seat, sx * (w / 2 - 1.5) - 2.6, sx * (w / 2 - 1.5) + 2.6, sh + 18, sh + 20, -d / 2 + 2, d / 2 - 2);
  }
  slats(sub, seat, -w / 2 + 3, w / 2 - 3, -d / 2 + 4, d / 2 - 4, sh, 1.8, 6, true);
  for (let i = 0; i < 5; i++) sub.box("wood", seat, -w / 2 + 3, w / 2 - 3, sh + 10 + i * ((h - sh - 12) / 5), sh + 10 + (i + 0.8) * ((h - sh - 12) / 5), -d / 2 + 2, -d / 2 + 3.6, { vary: 0.08 });
  k.absorb(sub, new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
}

export const legsAt = (k: Kit, mat: "wood" | "metal", c: string, w: number, d: number, h: number, t: number, inset = 0) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(mat, c, x * (w / 2 - inset) - (x > 0 ? t : 0), x * (w / 2 - inset) + (x > 0 ? 0 : t), 0, h, z * (d / 2 - inset) - (z > 0 ? t : 0), z * (d / 2 - inset) + (z > 0 ? 0 : t));
};

/** Overlapping boards on a building's sides. */
export function clad(k: Kit, c: string, w: number, d: number, y0: number, y1: number, board = 12, skip?: { x0: number; x1: number; y1: number }) {
  const n = Math.max(1, Math.round((y1 - y0) / board));
  const s = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const a = y0 + i * s;
    const b = a + s + 0.8;
    k.box("wood", c, -w / 2, w / 2, a, b, -d / 2, -d / 2 + 1.8, { rot: [0.045, 0, 0] });
    for (const x of [-1, 1]) k.box("wood", c, x * (w / 2) - (x > 0 ? 1.8 : 0), x * (w / 2) + (x > 0 ? 0 : 1.8), a, b, -d / 2, d / 2, { rot: [0, 0, x * 0.045] });
    if (skip && a < skip.y1) {
      k.box("wood", c, -w / 2, skip.x0, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
      k.box("wood", c, skip.x1, w / 2, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
    } else k.box("wood", c, -w / 2, w / 2, a, b, d / 2 - 1.8, d / 2, { rot: [-0.045, 0, 0] });
  }
}

/** A gate or shed door: upright boards on ledges. Hinge at x0 (or on the right), closed in the z = 0 plane. */
export function boardDoor(k: Kit, c: string, x0: number, x1: number, y0: number, y1: number, z: number, hungRight = false) {
  const X = (a: number, b: number): [number, number] => (hungRight ? [x0 + x1 - b, x0 + x1 - a] : [a, b]);
  const n = Math.max(1, Math.round((x1 - x0) / 11));
  const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) k.box("wood", c, x0 + i * s + 0.15, x0 + (i + 1) * s - 0.15, y0, y1, z, z + 2);
  for (const f of [0.14, 0.82]) k.box("wood", tint(c, -0.12), x0 + 2, x1 - 2, y0 + (y1 - y0) * f - 5, y0 + (y1 - y0) * f + 5, z - 2.2, z);
  k.beam("wood", tint(c, -0.12), [hungRight ? x1 - 5 : x0 + 5, y0 + (y1 - y0) * 0.17, z - 1.1], [hungRight ? x0 + 5 : x1 - 5, y0 + (y1 - y0) * 0.79, z - 1.1], 9, 2.1);
  for (const f of [0.14, 0.82]) k.box("metal", BLACK, ...X(x0, x0 + (x1 - x0) * 0.5), y0 + (y1 - y0) * f - 2, y0 + (y1 - y0) * f + 2, z + 2, z + 2.5);
  for (const side of [-3.6, 3]) k.box("metal", BLACK, ...X(x1 - 9, x1 - 6), y0 + (y1 - y0) * 0.5, y0 + (y1 - y0) * 0.5 + 12, z + side, z + side + 1.6);
}
