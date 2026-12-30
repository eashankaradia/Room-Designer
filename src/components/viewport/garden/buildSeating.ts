"use client";

import type { Kit } from "./kit";
import { opt, tint, type Dim, type Recipe } from "./plantForms";
import { gardenChair, legsAt, slats } from "./woodwork";

/** Outdoor sofas, tables and chairs whose shape and frame can be chosen. Same frame as the other garden items. */

type Layout = "left" | "right" | "u" | "straight";

/** An outdoor sofa along the back, with an arm of seats down either side or both. */
export function sofa(k: Kit, s: Dim, layout: Layout) {
  const frame = opt<string>(s, "frame") ?? "wicker";
  const legs = opt<string>(s, "legs") ?? "none";
  const cushion = opt<number>(s, "cushion") ?? 14;
  const corner = layout !== "straight";
  const sd = corner ? Math.min(78, s.d * 0.42, s.w * (layout === "u" ? 0.32 : 0.42)) : s.d;
  const sh = s.h * 0.4;
  const back = s.h * 0.86;
  const [L, R, B] = [-s.w / 2, s.w / 2, -s.d / 2];
  const F = B + sd;
  // everything is worked out with the corner on the left, and turned over for the right
  const flip = layout === "right" ? -1 : 1;
  const X = (a: number, b: number): [number, number] => (flip > 0 ? [a, b] : [-b, -a]);
  const base = legs === "tall" ? sh * 0.62 : legs === "short" ? Math.min(8, sh * 0.3) : 3;
  const mat = frame === "wicker" ? "wicker" : frame === "metal" ? "metal" : "wood";
  const armR = layout !== "u";

  // which stretches of seat there are: along the back, then down the sides
  const runs: Array<[number, number, number, number]> = [[L, R, B, F]];
  if (corner) runs.push([L, L + sd, F, s.d / 2]);
  if (layout === "u") runs.push([R - sd, R, F, s.d / 2]);

  if (frame === "wicker") {
    for (const [x0, x1, z0, z1] of runs) k.pad("wicker", s.c, ...X(x0, x1), base, sh, z0, z1, 2);
    k.pad("wicker", s.c, ...X(L, R), base, back, B, B + 9, 2);
    k.pad("wicker", s.c, ...X(L, L + 9), base, corner ? back : back * 0.8, B + 9, corner ? s.d / 2 : F, 2);
    k.pad("wicker", s.c, ...X(R - 9, R), base, armR ? back * 0.8 : back, B + 9, armR ? F : s.d / 2, 2);
  } else {
    const t = frame === "metal" ? 3.5 : 6;
    for (const [x0, x1, z0, z1] of runs) {
      for (const z of [z0, z1 - t]) k.box(mat, s.c, ...X(x0, x1), sh - 7, sh, z, z + t);
      for (const x of [x0, x1 - t]) k.box(mat, s.c, ...X(x, x + t), sh - 7, sh - 0.2, z0 + t, z1 - t);
      const n = Math.max(2, Math.round((z1 - z0) / 12));
      for (let i = 0; i < n; i++) k.box(mat, s.c, ...X(x0 + t, x1 - t), sh - 3, sh - 0.6, z0 + ((z1 - z0) * (i + 0.15)) / n, z0 + ((z1 - z0) * (i + 0.85)) / n);
    }
    // rails behind the cushions, and arms at the open ends
    const rail = (x0: number, x1: number, z0: number, z1: number, top: number) => {
      const along = x1 - x0 > z1 - z0;
      const len = along ? x1 - x0 : z1 - z0;
      const posts = Math.max(1, Math.round(len / 90));
      for (let i = 0; i <= posts; i++) {
        const at = ((len - t) * i) / posts;
        if (along) k.box(mat, s.c, ...X(x0 + at, x0 + at + t), 0, top, z0, z0 + t);
        else k.box(mat, s.c, ...X(x0, x0 + t), 0, top, z0 + at, z0 + at + t);
      }
      const bars = frame === "metal" ? 2 : 3;
      for (let i = 0; i < bars; i++) {
        const y = top - ((top - sh) * i) / bars;
        const h = frame === "metal" ? 3 : Math.min(9, ((top - sh) / bars) * 0.75);
        if (along) k.box(mat, s.c, ...X(x0, x1), y - h, y, z0 + t * 0.2, z0 + t * 0.8);
        else k.box(mat, s.c, ...X(x0 + t * 0.2, x0 + t * 0.8), y - h, y, z0, z1);
      }
    };
    rail(L, R, B, B + t, back);
    rail(L, L + t, B + t, corner ? s.d / 2 : F, corner ? back : back * 0.8);
    rail(R - t, R, B + t, armR ? F : s.d / 2, armR ? back * 0.8 : back);
  }
  if (legs !== "none" || frame !== "wicker") {
    const t = legs === "tall" ? 3 : 5;
    for (const [x0, x1, z0, z1] of runs) for (const x of [x0 + 1, x1 - 1 - t]) for (const z of [z0 + 1, z1 - 1 - t]) k.box(frame === "wicker" ? "metal" : mat, frame === "wicker" ? "#2b2c2e" : s.c, ...X(x, x + t), 0, frame === "wicker" ? base : sh - 6, z, z + t);
  }

  // as drawn, cushions keep pace with the sofa's height; a chosen thickness is exactly that
  const t = cushion === 14 ? s.h * 0.2 : Math.min(cushion, s.h * 0.42);
  const seat = (x0: number, x1: number, z0: number, z1: number) => k.pad("fabric", s.a, ...X(x0 + 0.5, x1 - 0.5), sh, sh + t, z0 + 0.5, z1 - 0.5, 5);
  const behind = (x0: number, x1: number) => k.pad("fabric", s.a, ...X(x0 + 1, x1 - 1), sh + t - 1, s.h, B + 8, B + 24, 6, { rot: [-0.14, 0, 0] });
  const from = corner ? L + sd : L + 9;
  const to = layout === "u" ? R - sd : R - 9;
  const n = Math.max(1, Math.round((to - from) / 68));
  const cw = (to - from) / n;
  if (corner) seat(L + 9, L + sd, B + 9, F);
  for (let i = 0; i < n; i++) {
    seat(from + i * cw, from + (i + 1) * cw, B + 9, F);
    behind(from + i * cw, from + (i + 1) * cw);
  }
  if (corner) behind(L + 23, L + sd);
  if (layout === "u") {
    seat(R - sd, R - 9, B + 9, F);
    behind(R - sd, R - 23);
  }
  if (corner) {
    const m = Math.max(1, Math.round((s.d - sd) / 72));
    const cd = (s.d - sd) / m;
    for (let i = 0; i < m; i++) {
      const z0 = F + i * cd;
      seat(L + 9, L + sd, z0, z0 + cd);
      k.pad("fabric", s.a, ...X(L + 8, L + 24), sh + t - 1, s.h, z0 + 1, z0 + cd - 1, 6, { rot: [0, 0, 0.14 * flip] });
      if (layout === "u") {
        seat(R - sd, R - 9, z0, z0 + cd);
        k.pad("fabric", s.a, R - 24, R - 8, sh + t - 1, s.h, z0 + 1, z0 + cd - 1, 6, { rot: [0, 0, -0.14] });
      }
    }
  }
  const scatterTop = Math.min(sh + t + 36, s.h + 8);
  if (layout !== "u") k.pad("fabric", "#8a9a86", ...X(R - 58, R - 16), sh + t, scatterTop, B + 24, B + 34, 5, { rot: [-0.3, 0.2 * flip, 0] });
  if (corner && (opt<boolean>(s, "table") ?? true)) {
    const [x0, x1] = layout === "u" ? [L + sd + 28, R - sd - 28] : [L + sd + 28, Math.min(R - 5, L + sd + 95)];
    const z1 = Math.min(s.d / 2 - 5, F + 95);
    if (x1 - x0 > 15 && z1 - F - 28 > 15) {
      if (frame === "wicker") k.pad("wicker", s.c, ...X(x0, x1), 0, sh * 0.95, F + 28, z1, 2);
      else {
        for (const x of [x0 + 2, x1 - 6]) for (const z of [F + 30, z1 - 6]) k.box(mat, s.c, ...X(x, x + 4), 0, sh * 0.95 - 3, z, z + 4);
        k.box(mat, s.c, ...X(x0, x1), sh * 0.95 - 4, sh * 0.95, F + 28, z1);
      }
      k.box("glass", "#ffffff", ...X(x0 - 1, x1 + 1), sh * 0.95, sh * 0.95 + 0.8, F + 27, z1 + 1);
    }
  }
}

export const SEATING = {
  outdoorSofa: (k: Kit, s: Dim) => sofa(k, s, opt<Layout>(s, "layout") ?? "left"),
  gardenSofa: (k: Kit, s: Dim) => sofa(k, s, "straight"),
  gardenDiningChair: (k: Kit, s: Dim) => gardenChair(k, 0, 0, 0, s.w, s.d, s.h, s.a, s.c),
  gardenTable(k, s) {
    slats(k, s.c, -s.w / 2, s.w / 2, -s.d / 2, s.d / 2, s.h, 3, 9, true);
    k.box("metal", s.a, -s.w / 2 + 10, s.w / 2 - 10, s.h - 8, s.h - 3, -s.d / 2 + 8, s.d / 2 - 8);
    const base = opt<string>(s, "base");
    const X = s.w / 2 - Math.min(24, s.w * 0.14);
    if (base === "cross")
      for (const x of [-X, X]) {
        k.beam("metal", s.a, [x, 0, -s.d / 2 + 6], [x, s.h - 4, s.d / 2 - 12], 6, 3);
        k.beam("metal", s.a, [x, 0, s.d / 2 - 6], [x, s.h - 4, -s.d / 2 + 12], 6, 3);
      }
    else if (base === "trestle") {
      for (const x of [-X, X]) {
        k.box("wood", s.c, x - 5, x + 5, 0, 7, -s.d * 0.38, s.d * 0.38);
        k.box("wood", s.c, x - 5, x + 5, 7, s.h - 8, -8, 8);
      }
      k.box("wood", s.c, -X, X, s.h * 0.3, s.h * 0.3 + 10, -2.5, 2.5);
    } else legsAt(k, "metal", s.a, s.w, s.d, s.h - 3, 6, 3);
  },
  gardenCoffeeTable(k, s) {
    if (opt(s, "frame") === "concrete") {
      k.pad("render", s.c, -s.w / 2, s.w / 2, s.h - 7, s.h, -s.d / 2, s.d / 2, 1);
      for (const x of [-1, 1]) k.box("render", tint(s.c, -0.05), x * s.w * 0.36 - 5, x * s.w * 0.36 + 5, 0, s.h - 7, -s.d * 0.38, s.d * 0.38);
      return;
    }
    slats(k, s.c, -s.w / 2, s.w / 2, -s.d / 2, s.d / 2, s.h, 2.5, 8, true);
    k.box("metal", s.a, -s.w / 2 + 4, s.w / 2 - 4, s.h - 6, s.h - 2.5, -s.d / 2 + 4, s.d / 2 - 4);
    legsAt(k, "metal", s.a, s.w, s.d, s.h - 2.5, 4, 2);
  },
} satisfies Record<string, Recipe>;
