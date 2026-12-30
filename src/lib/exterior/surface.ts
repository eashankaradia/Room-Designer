import type { ExteriorWall, RoofCoveringId } from "../types";
import { mulberry32 } from "../materials/patterns";
import { completeWall } from "./walls";

/**
 * Pictures of the outside materials, made in code at true size: the colour, the
 * way the surface leans (a normal map) and how rough it is, for a piece that
 * repeats without a seam. No three.js here; row 0 is the bottom.
 */

export interface Surface {
  w: number;
  h: number;
  /** How much wall one picture covers. */
  wCm: number;
  hCm: number;
  /** RGBA, sRGB. */
  color: Uint8Array;
  /** RGBA: red and green are the lean, blue the way out. */
  normal: Uint8Array;
  /** RGBA with the roughness in green, as three.js reads it. */
  rough: Uint8Array;
}

/** One brick, stone, board or tile: where it is on the wall in cm. May hang over the picture's edge; it carries on at the other side. */
export interface Unit {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Soft blotches, `nx` by `ny` of them across the picture, 0 to 1. Repeats. */
function blotches(w: number, h: number, nx: number, ny: number, rand: () => number): Float32Array {
  const grid = Float32Array.from({ length: nx * ny }, rand);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = (y / h) * ny;
    const j = Math.floor(v);
    const fy = smooth(0, 1, v - j);
    const a = (j % ny) * nx;
    const b = ((j + 1) % ny) * nx;
    for (let x = 0; x < w; x++) {
      const u = (x / w) * nx;
      const i = Math.floor(u);
      const fx = smooth(0, 1, u - i);
      const i0 = i % nx;
      const i1 = (i + 1) % nx;
      out[y * w + x] = (grid[a + i0] * (1 - fx) + grid[a + i1] * fx) * (1 - fy) + (grid[b + i0] * (1 - fx) + grid[b + i1] * fx) * fy;
    }
  }
  return out;
}

/* --------------------------------- Laying --------------------------------- */

/** Bricks in a bond: the picture's size and every brick with its joints (the joint is taken off when drawn). */
export function brickUnits(pattern: string): { wCm: number; hCm: number; units: Unit[] } {
  const L = 22.5;
  const H = 7.5;
  const rows = 24;
  const wCm = pattern === "flemish" ? L * 9 : L * (pattern === "thirdBond" ? 6 : 8);
  const units: Unit[] = [];
  for (let r = 0; r < rows; r++) {
    const row = pattern === "flemish" ? [L, L / 2] : pattern === "english" && r % 2 ? [L / 2] : [L];
    const from = pattern === "stretcher" ? (r % 2) * (L / 2) : pattern === "thirdBond" ? (r % 3) * (L / 3) : pattern === "flemish" ? (r % 2) * L * 0.75 : pattern === "english" ? (r % 2) * (L / 4) : 0;
    let x = from;
    for (let i = 0; x < from + wCm - 0.01; i++) {
      const w = row[i % row.length];
      units.push({ x0: x, x1: x + w, y0: r * H, y1: (r + 1) * H });
      x += w;
    }
  }
  return { wCm, hCm: rows * H, units };
}

/** Courses of different heights, cut into stones of different lengths. */
function stoneUnits(wCm: number, heights: number[], long: [number, number], rand: () => number): { wCm: number; hCm: number; units: Unit[] } {
  const units: Unit[] = [];
  let y = 0;
  for (const h of heights) {
    const widths: number[] = [];
    let sum = 0;
    while (sum < wCm) {
      const w = h * (long[0] + rand() * (long[1] - long[0]));
      widths.push(w);
      sum += w;
    }
    const k = wCm / sum;
    let x = rand() * wCm;
    for (const w of widths) {
      units.push({ x0: x, x1: x + w * k, y0: y, y1: y + h });
      x += w * k;
    }
    y += h;
  }
  return { wCm, hCm: y, units };
}

const gridUnits = (wCm: number, hCm: number, w: number, h: number, shift: number): Unit[] =>
  Array.from({ length: Math.round(hCm / h) }, (_, r) => Array.from({ length: Math.round(wCm / w) }, (_, i) => ({ x0: i * w + (r % 2) * shift, x1: (i + 1) * w + (r % 2) * shift, y0: r * h, y1: (r + 1) * h }))).flat();

/* -------------------------------- Drawing -------------------------------- */

interface Canvas {
  w: number;
  h: number;
  ppc: number;
  color: Float32Array;
  /** Height in cm. */
  height: Float32Array;
  rough: Float32Array;
  rand: () => number;
}

function canvas(wCm: number, hCm: number, size: number, base: Rgb, rough: number, seed: number): Canvas {
  const w = size;
  const h = Math.min(size, Math.max(64, 2 ** Math.round(Math.log2((size * hCm) / wCm))));
  const color = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) color.set(base, i * 3);
  return { w, h, ppc: w / wCm, color, height: new Float32Array(w * h), rough: new Float32Array(w * h).fill(rough), rand: mulberry32(seed) };
}

interface UnitLook {
  joint: number;
  /** How far the arrises are rounded off, cm. */
  round: number;
  /** How ragged the edges are, cm. */
  wobble: number;
  /** How far it stands out of its joints, cm, and by how much that differs from one to the next. */
  proud: number;
  uneven: number;
  /** How far the face leans out towards its bottom edge, cm (lapped boards and tiles). */
  lap?: number;
  color: (rand: () => number) => Rgb;
  /** Marks on the face: a share lighter or darker, and cm in or out. x and y are cm from the unit's corner. */
  face: (i: number, x: number, y: number, seed: number) => [number, number];
  rough: number;
}

function layUnits(c: Canvas, hCm: number, units: Unit[], look: UnitLook) {
  const ppy = c.h / hCm;
  const wob = blotches(c.w, c.h, Math.round(c.w / c.ppc / 1.8), Math.round(hCm / 1.8), c.rand);
  for (const u of units) {
    const tone = look.color(c.rand);
    const seed = c.rand();
    const out = look.proud + (c.rand() - 0.5) * 2 * look.uneven;
    const [w, h] = [u.x1 - u.x0, u.y1 - u.y0];
    for (let py = Math.floor(u.y0 * ppy); py < Math.ceil(u.y1 * ppy); py++) {
      const y = (py + 0.5) / ppy - u.y0;
      if (y < 0 || y >= h) continue;
      const row = (((py % c.h) + c.h) % c.h) * c.w;
      for (let px = Math.floor(u.x0 * c.ppc); px < Math.ceil(u.x1 * c.ppc); px++) {
        const x = (px + 0.5) / c.ppc - u.x0;
        if (x < 0 || x >= w) continue;
        const i = row + (((px % c.w) + c.w) % c.w);
        // how far in from the nearest edge of the unit itself; corners are rounded
        const dx = Math.min(x, w - x) - look.joint / 2;
        const dy = Math.min(y, h - y) - look.joint / 2;
        const r = look.round + 0.2;
        const inside = dx < r && dy < r ? r - Math.hypot(r - dx, r - dy) : Math.min(dx, dy);
        const d = inside + (wob[i] - 0.5) * 2 * look.wobble;
        const px1 = 0.5 / c.ppc;
        const cover = smooth(-px1, px1, d);
        if (cover <= 0) continue;
        const [light, bump] = look.face(i, x, y, seed);
        const arris = smooth(0, Math.max(look.round, 0.05), d);
        for (let k = 0; k < 3; k++) c.color[i * 3 + k] += (tone[k] * (1 + light) * (0.86 + 0.14 * arris) - c.color[i * 3 + k]) * cover;
        c.height[i] += (out * arris + (look.lap ?? 0) * (1 - y / h) + bump - c.height[i]) * cover;
        c.rough[i] += (look.rough - c.rough[i]) * cover;
      }
    }
  }
}

function finish(c: Canvas, wCm: number, hCm: number, relief: number): Surface {
  const n = c.w * c.h;
  const color = new Uint8Array(n * 4);
  const normal = new Uint8Array(n * 4);
  const rough = new Uint8Array(n * 4);
  const [cx, cy] = [wCm / c.w, hCm / c.h];
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const i = y * c.w + x;
      const at = (dx: number, dy: number) => c.height[((y + dy + c.h) % c.h) * c.w + ((x + dx + c.w) % c.w)];
      const nx = (-(at(1, 0) - at(-1, 0)) / (2 * cx)) * relief;
      const ny = (-(at(0, 1) - at(0, -1)) / (2 * cy)) * relief;
      const l = 1 / Math.hypot(nx, ny, 1);
      normal.set([(nx * l * 0.5 + 0.5) * 255, (ny * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255], i * 4);
      // hollows are a little darker: less sky reaches them
      const around = (at(3, 0) + at(-3, 0) + at(0, 3) + at(0, -3)) / 4;
      const shade = 1 - clamp((around - c.height[i]) * 0.9 * relief, 0, 0.35);
      for (let k = 0; k < 3; k++) color[i * 4 + k] = clamp(c.color[i * 3 + k] * shade, 0, 255);
      color[i * 4 + 3] = 255;
      rough.set([255, clamp(c.rough[i]) * 255, 0, 255], i * 4);
    }
  return { w: c.w, h: c.h, wCm, hCm, color, normal, rough };
}

const shaded = (base: Rgb, k: number): Rgb => [base[0] * k, base[1] * k, base[2] * k];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const ROUGH = { matt: 0.93, satin: 0.55, gloss: 0.25 };

/** Wood grain running along a board: streaks lighter and darker, `along` cm from its end and `across` from its edge. */
function grain(along: number, across: number, seed: number) {
  const s = seed * 97;
  const wave = Math.sin(along * 0.021 + s) * 1.4 + Math.sin(along * 0.057 + s * 2) * 0.5;
  const a = Math.sin((across + wave) * 2.6 + s * 3);
  const b = Math.sin((across + wave * 1.3) * 7.3 + s * 5);
  return a * 0.6 + b * 0.4;
}

/** The picture of a wall in this finish, `size` pixels wide. */
export function wallSurface(wall: ExteriorWall, size = 1024): Surface {
  const w = completeWall(wall);
  const base = rgb(w.color);
  const mortar = rgb(w.mortarColor);
  const rough = ROUGH[w.sheen];
  const relief = w.texture;
  const seeded = mulberry32(77);

  switch (w.material) {
    case "redBrick":
    case "multiBrick":
    case "buffBrick":
    case "greyBrick":
    case "blueBrick":
    case "paintedBrick": {
      const painted = w.material === "paintedBrick";
      const lay = brickUnits(w.pattern);
      const c = canvas(lay.wCm, lay.hCm, size, painted ? shaded(base, 0.97) : mortar, painted ? rough : 0.96, 5);
      const speck = blotches(c.w, c.h, 260, 260, c.rand);
      const cloud = blotches(c.w, c.h, 60, 72, c.rand);
      if (!painted) for (let i = 0; i < c.w * c.h; i++) for (let k = 0; k < 3; k++) c.color[i * 3 + k] *= 0.9 + 0.2 * speck[i];
      const multi = w.material === "multiBrick";
      const vary = painted ? 0.015 : multi ? 0.13 : w.material === "blueBrick" ? 0.06 : 0.085;
      const burnt = blend(base, [58, 48, 52], 0.62);
      const warm = blend(base, [205, 128, 78], 0.4);
      layUnits(c, lay.hCm, lay.units, {
        joint: 1,
        round: painted ? 0.55 : 0.3,
        wobble: painted ? 0.05 : 0.11,
        proud: painted ? 0.28 : 0.42,
        uneven: painted ? 0.04 : 0.07,
        rough: painted ? rough : Math.min(rough, 0.92),
        color: (r) => {
          const pick = r();
          const tone = painted ? base : multi && pick < 0.2 ? burnt : multi && pick < 0.42 ? warm : pick < 0.07 ? blend(base, burnt, 0.5) : base;
          const k = 1 + (r() - 0.5) * 2 * vary;
          const tint = painted ? 0 : (r() - 0.5) * 10;
          return [tone[0] * k + tint, tone[1] * k, tone[2] * k - tint * 0.6];
        },
        face: (i) => (painted ? [(cloud[i] - 0.5) * 0.02, (speck[i] - 0.5) * 0.03] : [(speck[i] - 0.5) * 0.2 + (cloud[i] - 0.5) * 0.16, (speck[i] - 0.5) * 0.09 + (cloud[i] - 0.5) * 0.05]),
      });
      return finish(c, lay.wCm, lay.hCm, relief);
    }

    case "smoothRender":
    case "texturedRender":
    case "roughcast": {
      const cm = w.material === "roughcast" ? 90 : 160;
      const c = canvas(cm, cm, size, base, rough, 9);
      const broad = blotches(c.w, c.h, 7, 7, c.rand);
      const mid = blotches(c.w, c.h, 34, 34, c.rand);
      const fine = blotches(c.w, c.h, 300, 300, c.rand);
      const [bumpMid, bumpFine, stain] = w.material === "smoothRender" ? [0.035, 0.012, 0.035] : [0.06, 0.13, 0.06];
      for (let i = 0; i < c.w * c.h; i++) {
        c.height[i] = (mid[i] - 0.5) * bumpMid + (fine[i] - 0.5) * bumpFine;
        const k = 1 + (broad[i] - 0.5) * stain + (fine[i] - 0.5) * stain * 1.2;
        for (let j = 0; j < 3; j++) c.color[i * 3 + j] *= k;
      }
      if (w.material === "roughcast") {
        // small stones thrown at wet render
        for (let n = 0; n < 9500; n++) {
          const r = (0.28 + c.rand() * 0.42) * c.ppc;
          const [cx, cy] = [c.rand() * c.w, c.rand() * c.h];
          const tone = blend(base, c.rand() < 0.5 ? [225, 215, 195] : [128, 112, 96], c.rand() * 0.45);
          const flat = 0.6 + c.rand() * 0.6;
          for (let y = Math.floor(cy - r); y <= cy + r; y++)
            for (let x = Math.floor(cx - r); x <= cx + r; x++) {
              const d = Math.hypot(x - cx, (y - cy) / flat) / r;
              if (d >= 1) continue;
              const i = (((y % c.h) + c.h) % c.h) * c.w + (((x % c.w) + c.w) % c.w);
              const up = Math.sqrt(1 - d * d) * 0.32;
              if (up < c.height[i]) continue;
              c.height[i] = up;
              for (let j = 0; j < 3; j++) c.color[i * 3 + j] = tone[j] * (0.8 + 0.2 * (1 - d));
            }
        }
      }
      return finish(c, cm, cm, relief);
    }

    case "flint": {
      // nodules split to show a dark, glassy face, set close in lime
      const lay = stoneUnits(150, [8, 6.5, 9, 7, 8.5, 6, 7.5, 9.5, 7, 6.5, 8, 7.5, 9, 6, 8.5, 7, 9, 8.5, 6.5, 5], [0.8, 1.7], seeded);
      const c = canvas(lay.wCm, lay.hCm, size, mortar, 0.96, 37);
      const speck = blotches(c.w, c.h, 260, 260, c.rand);
      const cloud = blotches(c.w, c.h, 50, 50, c.rand);
      layUnits(c, lay.hCm, lay.units, {
        joint: 1.3,
        round: 2.4,
        wobble: 0.5,
        proud: 0.9,
        uneven: 0.35,
        rough: Math.min(rough, 0.5),
        color: (r) => shaded(blend(base, r() < 0.35 ? [206, 200, 188] : [52, 56, 62], r() * 0.65), 1 + (r() - 0.5) * 0.24),
        // a pale rind round the split face
        face: (i, x, y) => [(speck[i] - 0.5) * 0.12 + (cloud[i] - 0.5) * 0.4 + (Math.min(x, y) < 1.5 ? 0.16 : 0), (cloud[i] - 0.5) * 0.5],
      });
      return finish(c, lay.wCm, lay.hCm, relief);
    }

    case "tudorFrame": {
      // plaster between uprights, with a rail every 120 cm
      const [wCm, hCm] = [180, 240];
      const c = canvas(wCm, hCm, size, base, rough, 39);
      const speck = blotches(c.w, c.h, 280, 280, c.rand);
      const cloud = blotches(c.w, c.h, 20, 26, c.rand);
      for (let i = 0; i < c.w * c.h; i++) {
        const k = 1 + (cloud[i] - 0.5) * 0.09 + (speck[i] - 0.5) * 0.04;
        for (let j = 0; j < 3; j++) c.color[i * 3 + j] *= k;
        c.height[i] = (cloud[i] - 0.5) * 0.12 + (speck[i] - 0.5) * 0.03;
      }
      const beams = (units: Unit[], upright: boolean) =>
        layUnits(c, hCm, units, {
          joint: 0,
          round: 0.5,
          wobble: 0.45,
          proud: 1.8,
          uneven: 0.2,
          rough: 0.85,
          color: (r) => shaded(mortar, 1 + (r() - 0.5) * 0.3),
          face: (i, x, y, seed) => { const g = grain(upright ? y : x, upright ? x : y, seed); return [g * 0.16 + (speck[i] - 0.5) * 0.2, g * 0.05]; },
        });
      beams([0, 45, 90, 135].flatMap((x) => [0, 120].map((y) => ({ x0: x + 16, x1: x + 29, y0: y, y1: y + 120 }))), true);
      beams([0, 120].map((y) => ({ x0: 0, x1: wCm, y0: y, y1: y + 14 })), false);
      return finish(c, wCm, hCm, relief);
    }

    case "timberSlats": {
      const upright = w.pattern !== "horizontal";
      const [slat, n, along] = [6, 30, 240];
      const [wCm, hCm] = upright ? [slat * n, along] : [along, slat * n];
      // dark behind the gaps
      const c = canvas(wCm, hCm, size, [26, 24, 22], 0.95, 31);
      const speck = blotches(c.w, c.h, 280, 280, c.rand);
      layUnits(c, hCm, Array.from({ length: n }, (_, r) => {
        const at = seeded() * along;
        return upright ? { x0: r * slat, x1: (r + 1) * slat, y0: at, y1: at + along } : { x0: at, x1: at + along, y0: r * slat, y1: (r + 1) * slat };
      }), {
        joint: 1.8,
        round: 0.2,
        wobble: 0.02,
        proud: 2.4,
        uneven: 0.03,
        rough,
        color: (r) => shaded(base, 1 + (r() - 0.5) * 0.24),
        face: (i, x, y, seed) => { const g = grain(upright ? y : x, upright ? x : y, seed); return [g * 0.1 + (speck[i] - 0.5) * 0.07, g * 0.02]; },
      });
      return finish(c, wCm, hCm, relief);
    }

    case "rubbleStone":
    case "ashlarStone":
    case "splitSlate": {
      const cut = w.material === "ashlarStone";
      const slate = w.material === "splitSlate";
      const lay = cut
        ? { wCm: 240, hCm: 240, units: gridUnits(240, 240, 60, 30, w.pattern === "stack" ? 0 : 30) }
        : slate
          ? stoneUnits(180, [4, 6, 3, 7, 5, 4, 8, 3, 5, 6, 4, 7, 5, 3, 6, 5, 4, 5], [3, 8], seeded)
          : stoneUnits(240, [16, 11, 20, 13, 17, 9, 22, 14, 18, 12, 21, 15, 10, 20, 22], [1.1, 2.7], seeded);
      const c = canvas(lay.wCm, lay.hCm, size, slate ? shaded(base, 0.32) : mortar, 0.96, 13);
      const speck = blotches(c.w, c.h, 280, 280, c.rand);
      const cloud = blotches(c.w, c.h, 44, 44, c.rand);
      const lump = blotches(c.w, c.h, 24, 24, c.rand);
      layUnits(c, lay.hCm, lay.units, {
        joint: cut ? 0.5 : slate ? 0.35 : 1.7,
        round: cut ? 0.25 : slate ? 0.35 : 1.5,
        wobble: cut ? 0.02 : slate ? 0.12 : 0.55,
        proud: cut ? 0.22 : slate ? 1.1 : 1.5,
        uneven: cut ? 0.02 : slate ? 0.7 : 0.45,
        rough: Math.min(rough, cut ? 0.88 : slate ? 0.75 : 0.94),
        color: (r) => {
          const k = 1 + (r() - 0.5) * (cut ? 0.1 : 0.3);
          return shaded(blend(base, r() < 0.5 ? [196, 160, 110] : [140, 140, 138], r() * (cut ? 0.12 : 0.28)), k);
        },
        face: (i) => (cut ? [(speck[i] - 0.5) * 0.08 + (cloud[i] - 0.5) * 0.07, (speck[i] - 0.5) * 0.025] : [(speck[i] - 0.5) * 0.2 + (cloud[i] - 0.5) * 0.24, (lump[i] - 0.5) * (slate ? 0.5 : 0.9) + (cloud[i] - 0.5) * 0.3 + (speck[i] - 0.5) * 0.08]),
      });
      return finish(c, lay.wCm, lay.hCm, relief);
    }

    case "timberBoards":
    case "featherBoards":
    case "charredTimber": {
      const upright = w.pattern === "vertical";
      const lapped = w.material === "featherBoards";
      const charred = w.material === "charredTimber";
      const board = lapped ? 15 : 14;
      const n = 12;
      const across = board * n;
      // boards run on for 3 m; each row starts somewhere else
      const along = 300;
      const [wCm, hCm] = upright ? [across, along] : [along, across];
      const units = Array.from({ length: n }, (_, r) => {
        const at = seeded() * along;
        return upright ? { x0: r * board, x1: (r + 1) * board, y0: at, y1: at + along } : { x0: at, x1: at + along, y0: r * board, y1: (r + 1) * board };
      });
      const c = canvas(wCm, hCm, size, shaded(base, 0.3), 0.95, 17);
      const speck = blotches(c.w, c.h, 280, 280, c.rand);
      const cloud = blotches(c.w, c.h, upright ? 24 : 12, upright ? 12 : 24, c.rand);
      layUnits(c, hCm, units, {
        joint: lapped ? 0.12 : 0.7,
        round: lapped ? 0.1 : 0.25,
        wobble: 0.02,
        proud: lapped ? 0.2 : 0.9,
        uneven: lapped ? 0.03 : 0.06,
        lap: lapped ? 1.3 : 0,
        rough,
        color: (r) => shaded(base, 1 + (r() - 0.5) * (lapped ? 0.03 : charred ? 0.16 : 0.26)),
        face: (i, x, y, seed) => {
          const g = grain(upright ? y : x, upright ? x : y, seed);
          if (lapped) return [g * 0.012 + (cloud[i] - 0.5) * 0.03, g * 0.012];
          // charring opens the wood into small scales
          if (charred) return [g * 0.16 + (speck[i] - 0.5) * 0.3, g * 0.07 + (speck[i] - 0.5) * 0.16];
          return [g * 0.1 + (speck[i] - 0.5) * 0.07 + (cloud[i] - 0.5) * 0.12, g * 0.02];
        },
      });
      return finish(c, wCm, hCm, relief);
    }

    case "tileHanging": {
      const [tw, th] = [16.5, 11.4];
      const [wCm, hCm] = [tw * 10, th * 14];
      const c = canvas(wCm, hCm, size, shaded(base, 0.35), 0.95, 19);
      const speck = blotches(c.w, c.h, 240, 240, c.rand);
      const cloud = blotches(c.w, c.h, 40, 40, c.rand);
      layUnits(c, hCm, gridUnits(wCm, hCm, tw, th, tw / 2), {
        joint: 0.3,
        round: 0.15,
        wobble: 0.05,
        proud: 0.4,
        uneven: 0.1,
        lap: 1.2,
        rough,
        color: (r) => shaded(blend(base, [70, 52, 48], r() * r() * 0.5), 1 + (r() - 0.5) * 0.2),
        face: (i) => [(speck[i] - 0.5) * 0.14 + (cloud[i] - 0.5) * 0.14, (speck[i] - 0.5) * 0.05],
      });
      return finish(c, wCm, hCm, relief);
    }

    case "cementPanels": {
      const [wCm, hCm] = [240, 240];
      const c = canvas(wCm, hCm, size, shaded(base, 0.25), 0.95, 23);
      const speck = blotches(c.w, c.h, 300, 300, c.rand);
      const cloud = blotches(c.w, c.h, 14, 14, c.rand);
      layUnits(c, hCm, gridUnits(wCm, hCm, 120, 60, 0), {
        joint: 0.8,
        round: 0.1,
        wobble: 0,
        proud: 0.8,
        uneven: 0.02,
        rough: Math.min(rough, 0.82),
        color: (r) => shaded(base, 1 + (r() - 0.5) * 0.05),
        face: (i) => [(speck[i] - 0.5) * 0.06 + (cloud[i] - 0.5) * 0.09, (speck[i] - 0.5) * 0.01],
      });
      return finish(c, wCm, hCm, relief);
    }

    case "standingSeam": {
      const upright = w.pattern !== "horizontal";
      const cm = 172;
      const c = canvas(cm, cm, size, base, Math.min(rough, 0.6), 29);
      const cloud = blotches(c.w, c.h, upright ? 26 : 9, upright ? 9 : 26, c.rand);
      for (let y = 0; y < c.h; y++)
        for (let x = 0; x < c.w; x++) {
          const i = y * c.w + x;
          const u = ((upright ? x / c.w : y / c.h) * cm) % 43;
          // the folded seam, 1.2 cm wide and 2.5 high, and a faint waviness in the sheet
          const seam = smooth(1.4, 0.7, Math.abs(u - 21.5));
          c.height[i] = seam * 1.6 + (cloud[i] - 0.5) * 0.12;
          const k = 1 + (cloud[i] - 0.5) * 0.07;
          for (let j = 0; j < 3; j++) c.color[i * 3 + j] *= k;
        }
      return finish(c, cm, cm, relief);
    }
  }
}

/** The picture of a roof's covering: across is along the eaves, up is up the slope. */
export function roofSurface(covering: RoofCoveringId, color: string, size = 1024): Surface {
  const base = rgb(color);
  const lay = (tw: number, th: number, across: number, up: number, seed: number, look: Omit<UnitLook, "color" | "face"> & { vary: number; dark?: number; shift?: number; face?: (c: { speck: number; cloud: number }, x: number, y: number, seed: number) => [number, number] }) => {
    const [wCm, hCm] = [tw * across, th * up];
    const c = canvas(wCm, hCm, size, shaded(base, 0.3), 0.95, seed);
    const speck = blotches(c.w, c.h, 240, 240, c.rand);
    const cloud = blotches(c.w, c.h, 36, 36, c.rand);
    layUnits(c, hCm, gridUnits(wCm, hCm, tw, th, look.shift ?? tw / 2), {
      ...look,
      color: (r) => shaded(blend(base, [52, 46, 46], r() * r() * (look.dark ?? 0.4)), 1 + (r() - 0.5) * 2 * look.vary),
      face: (i, x, y, s) => look.face?.({ speck: speck[i], cloud: cloud[i] }, x, y, s) ?? [(speck[i] - 0.5) * 0.14 + (cloud[i] - 0.5) * 0.14, (speck[i] - 0.5) * 0.05],
    });
    return finish(c, wCm, hCm, 1);
  };
  switch (covering) {
    case "clayTile":
      return lay(16.5, 10, 14, 24, 41, { joint: 0.3, round: 0.15, wobble: 0.06, proud: 0.4, uneven: 0.12, lap: 1.2, rough: 0.92, vary: 0.11 });
    case "slate":
      return lay(25, 21, 10, 12, 43, { joint: 0.3, round: 0.1, wobble: 0.1, proud: 0.25, uneven: 0.08, lap: 0.55, rough: 0.6, vary: 0.09, dark: 0.25 });
    case "shingle":
      return lay(11, 13, 22, 18, 47, { joint: 0.45, round: 0.1, wobble: 0.08, proud: 0.35, uneven: 0.12, lap: 1, rough: 0.94, vary: 0.17, dark: 0.5, face: (b, x, y, s) => { const g = grain(y, x, s); return [g * 0.1 + (b.speck - 0.5) * 0.1, g * 0.03]; } });
    case "concreteTile":
      // two rolls to a tile
      return lay(30, 34, 8, 7, 53, { joint: 0.25, round: 0.2, wobble: 0.02, proud: 0.3, uneven: 0.05, lap: 1.8, rough: 0.9, vary: 0.06, dark: 0.2, shift: 0, face: (b, x) => { const roll = Math.max(0, Math.cos(((x % 15) - 7.5) * 0.62)) * (Math.abs((x % 15) - 7.5) < 2.6 ? 1 : 0); return [(b.speck - 0.5) * 0.14 + (b.cloud - 0.5) * 0.1 + roll * 0.05, roll * 1.7]; } });
    case "pantile":
      // an S across each tile: a deep trough and a round roll
      return lay(21, 30, 11, 8, 59, { joint: 0.05, round: 0.1, wobble: 0.03, proud: 0.2, uneven: 0.08, lap: 1.8, rough: 0.9, vary: 0.09, dark: 0.35, shift: 0, face: (b, x) => { const s = Math.sin((x / 21) * Math.PI * 2 + 0.6); return [(b.speck - 0.5) * 0.12 + (b.cloud - 0.5) * 0.12 + s * 0.1, s * 1.9]; } });
    case "seamedMetal":
      return wallSurface({ material: "standingSeam", color, pattern: "vertical" }, size);
    case "membrane":
    case "sedum": {
      const cm = covering === "sedum" ? 180 : 240;
      const c = canvas(cm, cm, size, base, 0.95, 61);
      const [fine, mid, broad] = [blotches(c.w, c.h, 300, 300, c.rand), blotches(c.w, c.h, 60, 60, c.rand), blotches(c.w, c.h, 11, 11, c.rand)];
      const plants = covering === "sedum";
      const other: Rgb = [138, 84, 62];
      for (let i = 0; i < c.w * c.h; i++) {
        const k = 1 + (fine[i] - 0.5) * (plants ? 0.75 : 0.08) + (mid[i] - 0.5) * (plants ? 0.4 : 0.05);
        const t = plants ? smooth(0.55, 0.8, broad[i] * 0.6 + mid[i] * 0.4) * 0.55 : 0;
        for (let j = 0; j < 3; j++) c.color[i * 3 + j] = (base[j] + (other[j] - base[j]) * t) * k;
        c.height[i] = plants ? fine[i] * 0.9 + mid[i] * 1.6 : fine[i] * 0.02;
        // the welded laps of the sheet, a metre apart
        if (!plants) c.height[i] += ((((i % c.w) / c.w) * cm) % 120 < 6 ? 0.3 : 0);
      }
      return finish(c, cm, cm, 1);
    }
  }
}
