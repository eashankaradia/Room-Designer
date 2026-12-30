import type { Polish, SurfaceFinishId } from "../types";
import { mulberry32 } from "./patterns";

/**
 * Surface finishes for generated furniture. Each finish draws a neutral
 * (near-white) detail texture that the piece's colour tints, so "walnut" in a
 * paler colour still reads as walnut grain. Textures are tiled at a real-world
 * size (`tileCm`) using object-space (triplanar) mapping, so grain and weave keep
 * their scale on a 40 cm stool and a 300 cm sofa alike.
 */

export type SurfaceGroup = "Fabric" | "Wood" | "Metal" | "Stone" | "Other";

export interface SurfaceFinishDef {
  id: SurfaceFinishId;
  name: string;
  group: SurfaceGroup;
  /** Colour applied when the finish is picked (woods, metals, stones); fabrics keep the current colour. */
  swatch?: string;
  roughness: number;
  metalness: number;
  /** Fabric sheen (velvet). */
  sheen?: number;
  clearcoat?: number;
  tileCm: number;
  /** See-through (glass): how solid it looks, 0 to 1. */
  opacity?: number;
  /** Draws the detail at `size` px. Omit for a plain surface. */
  draw?: (ctx: CanvasRenderingContext2D, size: number) => void;
}

const g = (v: number, a = 1) => `rgba(${Math.round(v * 255)}, ${Math.round(v * 255)}, ${Math.round(v * 255)}, ${a})`;

function base(ctx: CanvasRenderingContext2D, size: number, v: number) {
  ctx.fillStyle = g(v);
  ctx.fillRect(0, 0, size, size);
}

function speckle(ctx: CanvasRenderingContext2D, size: number, seed: number, count: number, dot: number, lo: number, hi: number, alpha: number) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = g(lo + rand() * (hi - lo), alpha);
    ctx.fillRect(rand() * size, rand() * size, dot, dot);
  }
}

function weave(ctx: CanvasRenderingContext2D, size: number, seed: number, threads: number, contrast: number) {
  base(ctx, size, 0.9);
  const rand = mulberry32(seed);
  const step = size / threads;
  for (let i = 0; i < threads; i++) {
    const v = 0.86 + (rand() - 0.5) * contrast;
    ctx.fillStyle = g(v, 0.55);
    ctx.fillRect(0, i * step, size, step * 0.55);
    const u = 0.86 + (rand() - 0.5) * contrast;
    ctx.fillStyle = g(u, 0.45);
    ctx.fillRect(i * step, 0, step * 0.55, size);
  }
  // slubs: the irregular thicker threads that make linen look like linen
  for (let i = 0; i < threads * 2; i++) {
    ctx.fillStyle = g(rand() < 0.5 ? 0.7 : 1, 0.25);
    const y = Math.floor(rand() * threads) * step;
    const x = rand() * size;
    ctx.fillRect(x, y, step * (3 + rand() * 10), step * 0.6);
  }
}

function woodGrain(ctx: CanvasRenderingContext2D, size: number, seed: number, wavy: number, rays: boolean, contrast: number) {
  base(ctx, size, 0.86);
  const rand = mulberry32(seed);
  const lines = 70;
  for (let i = 0; i < lines; i++) {
    const y0 = (i / lines) * size + rand() * 4;
    const v = 0.86 + (rand() - 0.5) * contrast;
    ctx.strokeStyle = g(v, 0.5 + rand() * 0.4);
    ctx.lineWidth = 1 + rand() * (size / 120);
    ctx.beginPath();
    const amp = (size / 60) * wavy * (0.5 + rand());
    const freq = 1 + Math.floor(rand() * 3);
    const phase = rand() * Math.PI * 2;
    for (let t = 0; t <= 64; t++) {
      const x = (t / 64) * size;
      const y = y0 + Math.sin((t / 64) * Math.PI * 2 * freq + phase) * amp;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (rays) {
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = g(1, 0.18);
      ctx.fillRect(rand() * size, rand() * size, size / 30 + rand() * (size / 15), 1.5);
    }
  }
}

/** Vertical bands across the tile, each [from, to, shade] as fractions of the tile. */
function bands(ctx: CanvasRenderingContext2D, size: number, list: Array<[number, number, number]>, alpha = 1) {
  for (const [a, b, v] of list) {
    ctx.fillStyle = g(v, alpha);
    ctx.fillRect(a * size, 0, (b - a) * size, size);
  }
}

/** Marble-like veins wandering over the tile. */
function veins(ctx: CanvasRenderingContext2D, size: number, seed: number, count: number, lo: number, hi: number, width: number) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let a = rand() * Math.PI * 2;
    ctx.strokeStyle = g(lo + rand() * (hi - lo), 0.5);
    ctx.lineWidth = 0.6 + rand() * width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 60; k++) {
      a += (rand() - 0.5) * 0.6;
      x += Math.cos(a) * (size / 70);
      y += Math.sin(a) * (size / 70);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export const SURFACE_FINISHES: SurfaceFinishDef[] = [
  { id: "plain", name: "Plain", group: "Other", roughness: 0.6, metalness: 0, tileCm: 100 },
  { id: "linen", name: "Linen", group: "Fabric", roughness: 0.95, metalness: 0, tileCm: 8, draw: (c, s) => weave(c, s, 1, 96, 0.18) },
  { id: "wool", name: "Wool", group: "Fabric", roughness: 1, metalness: 0, tileCm: 10, draw: (c, s) => { weave(c, s, 2, 48, 0.12); speckle(c, s, 3, 6000, 2, 0.75, 1, 0.25); } },
  {
    id: "boucle",
    name: "Bouclé",
    group: "Fabric",
    roughness: 1,
    metalness: 0,
    tileCm: 6,
    draw: (c, s) => {
      base(c, s, 0.92);
      const rand = mulberry32(4);
      for (let i = 0; i < 900; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const r = s / 90 + rand() * (s / 60);
        c.strokeStyle = g(rand() < 0.5 ? 0.72 : 1, 0.55);
        c.lineWidth = s / 260;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.stroke();
      }
    },
  },
  { id: "velvet", name: "Velvet", group: "Fabric", roughness: 0.8, metalness: 0, sheen: 1, tileCm: 20, draw: (c, s) => { base(c, s, 0.9); speckle(c, s, 5, 2500, 3, 0.8, 1, 0.15); } },
  {
    id: "leather",
    name: "Leather",
    group: "Fabric",
    swatch: "#7a4b2e",
    roughness: 0.55,
    metalness: 0,
    clearcoat: 0.15,
    tileCm: 12,
    draw: (c, s) => {
      base(c, s, 0.9);
      const rand = mulberry32(6);
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = g(0.7 + rand() * 0.2, 0.35);
        c.beginPath();
        c.arc(rand() * s, rand() * s, s / 200 + rand() * (s / 160), 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  { id: "oak", name: "Oak", group: "Wood", swatch: "#c19a6b", roughness: 0.55, metalness: 0, tileCm: 60, draw: (c, s) => woodGrain(c, s, 7, 0.6, true, 0.28) },
  { id: "ash", name: "Pale ash", group: "Wood", swatch: "#dcc7a6", roughness: 0.55, metalness: 0, tileCm: 60, draw: (c, s) => woodGrain(c, s, 8, 0.4, false, 0.22) },
  { id: "walnut", name: "Walnut", group: "Wood", swatch: "#5d3d29", roughness: 0.45, metalness: 0, tileCm: 70, draw: (c, s) => woodGrain(c, s, 9, 1.6, false, 0.45) },
  { id: "darkOak", name: "Smoked oak", group: "Wood", swatch: "#4a3527", roughness: 0.5, metalness: 0, tileCm: 60, draw: (c, s) => woodGrain(c, s, 10, 0.7, true, 0.4) },
  { id: "lacquer", name: "Lacquer", group: "Wood", roughness: 0.25, metalness: 0, clearcoat: 0.6, tileCm: 100 },
  {
    id: "rattan",
    name: "Rattan cane",
    group: "Other",
    swatch: "#c8a878",
    roughness: 0.7,
    metalness: 0,
    tileCm: 6,
    draw: (c, s) => {
      base(c, s, 0.55);
      c.lineWidth = s / 14;
      for (const [a, v] of [[0, 0.95], [Math.PI / 2, 0.9], [Math.PI / 4, 1], [-Math.PI / 4, 0.85]] as const) {
        c.save();
        c.translate(s / 2, s / 2);
        c.rotate(a);
        c.strokeStyle = g(v);
        for (let k = -2; k <= 2; k++) {
          c.beginPath();
          c.moveTo(-s, (k * s) / 2);
          c.lineTo(s, (k * s) / 2);
          c.stroke();
        }
        c.restore();
      }
    },
  },
  { id: "brass", name: "Brushed brass", group: "Metal", swatch: "#b8934f", roughness: 0.32, metalness: 1, tileCm: 20, draw: (c, s) => { base(c, s, 0.95); speckle(c, s, 11, 3000, 1, 0.8, 1, 0.3); } },
  { id: "blackMetal", name: "Black metal", group: "Metal", swatch: "#262422", roughness: 0.5, metalness: 0.7, tileCm: 100 },
  { id: "chrome", name: "Chrome", group: "Metal", swatch: "#dcdcdc", roughness: 0.08, metalness: 1, tileCm: 100 },
  {
    id: "marble",
    name: "Marble",
    group: "Stone",
    swatch: "#efebe5",
    roughness: 0.2,
    metalness: 0,
    clearcoat: 0.3,
    tileCm: 90,
    draw: (c, s) => {
      base(c, s, 0.97);
      const rand = mulberry32(12);
      for (let i = 0; i < 14; i++) {
        let x = rand() * s;
        let y = rand() * s;
        let a = rand() * Math.PI * 2;
        c.strokeStyle = g(0.55 + rand() * 0.25, 0.5);
        c.lineWidth = 0.6 + rand() * 2.2;
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 60; k++) {
          a += (rand() - 0.5) * 0.6;
          x += Math.cos(a) * (s / 70);
          y += Math.sin(a) * (s / 70);
          c.lineTo(x, y);
        }
        c.stroke();
      }
    },
  },
  {
    id: "travertine",
    name: "Travertine",
    group: "Stone",
    swatch: "#d8c7a8",
    roughness: 0.6,
    metalness: 0,
    tileCm: 60,
    draw: (c, s) => {
      base(c, s, 0.9);
      const rand = mulberry32(13);
      for (let i = 0; i < 60; i++) {
        c.fillStyle = g(0.8 + rand() * 0.2, 0.4);
        c.fillRect(0, rand() * s, s, 1 + rand() * (s / 50));
      }
      for (let i = 0; i < 160; i++) {
        c.fillStyle = g(0.6, 0.5);
        c.beginPath();
        c.ellipse(rand() * s, rand() * s, 1 + rand() * (s / 80), 0.5 + rand() * 2, 0, 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  // Patterns are drawn in shades of grey too, so a stripe or a check comes out tone on tone in whatever colour the piece is.
  { id: "stripe", name: "Striped", group: "Fabric", roughness: 0.95, metalness: 0, tileCm: 9, draw: (c, s) => { weave(c, s, 21, 96, 0.1); bands(c, s, [[0.08, 0.42, 0.5], [0.52, 0.56, 0.5], [0.94, 0.98, 0.5]], 0.75); } },
  {
    id: "check",
    name: "Checked",
    group: "Fabric",
    roughness: 0.95,
    metalness: 0,
    tileCm: 10,
    draw: (c, s) => {
      weave(c, s, 22, 96, 0.1);
      c.fillStyle = g(0.4, 0.45);
      c.fillRect(0, 0, s / 2, s);
      c.fillRect(0, 0, s, s / 2);
    },
  },
  {
    id: "herringbone",
    name: "Herringbone",
    group: "Fabric",
    roughness: 1,
    metalness: 0,
    tileCm: 8,
    draw: (c, s) => {
      base(c, s, 0.95);
      const cols = 8;
      const cw = s / cols;
      const step = s / 32;
      c.lineWidth = step * 0.5;
      c.strokeStyle = g(0.55, 0.8);
      for (let i = 0; i < cols; i++) {
        c.save();
        c.beginPath();
        c.rect(i * cw, 0, cw, s);
        c.clip();
        for (let y = -cw; y < s + cw; y += step) {
          c.beginPath();
          c.moveTo(i * cw, i % 2 ? y : y + cw);
          c.lineTo((i + 1) * cw, i % 2 ? y + cw : y);
          c.stroke();
        }
        c.restore();
      }
    },
  },
  {
    id: "corduroy",
    name: "Corduroy",
    group: "Fabric",
    roughness: 0.95,
    metalness: 0,
    sheen: 0.6,
    tileCm: 6,
    draw: (c, s) => {
      base(c, s, 0.95);
      const ribs = 10;
      for (let i = 0; i < ribs; i++) {
        const grad = c.createLinearGradient((i * s) / ribs, 0, ((i + 1) * s) / ribs, 0);
        grad.addColorStop(0, g(0.5));
        grad.addColorStop(0.35, g(1));
        grad.addColorStop(0.65, g(1));
        grad.addColorStop(1, g(0.5));
        c.fillStyle = grad;
        c.fillRect((i * s) / ribs, 0, s / ribs + 1, s);
      }
      speckle(c, s, 24, 3000, 2, 0.6, 1, 0.2);
    },
  },
  { id: "tweed", name: "Tweed", group: "Fabric", roughness: 1, metalness: 0, tileCm: 12, draw: (c, s) => { weave(c, s, 25, 64, 0.35); speckle(c, s, 26, 5000, 3, 0.35, 1, 0.55); } },
  { id: "suede", name: "Suede", group: "Fabric", roughness: 0.95, metalness: 0, sheen: 0.4, tileCm: 24, draw: (c, s) => { base(c, s, 0.92); speckle(c, s, 27, 900, 26, 0.75, 1, 0.12); speckle(c, s, 28, 6000, 2, 0.75, 1, 0.2); } },
  {
    id: "quilted",
    name: "Quilted",
    group: "Fabric",
    roughness: 0.85,
    metalness: 0,
    tileCm: 14,
    draw: (c, s) => {
      base(c, s, 0.97);
      // soft shading towards each stitched line, so the diamonds look padded
      for (const [w, a] of [[s / 9, 0.08], [s / 16, 0.12], [s / 34, 0.2], [s / 110, 0.7]] as const) {
        c.strokeStyle = g(0.35, a);
        c.lineWidth = w;
        for (let k = -2; k <= 4; k++) {
          c.beginPath();
          c.moveTo((k * s) / 2, 0);
          c.lineTo((k * s) / 2 + s, s);
          c.moveTo((k * s) / 2, 0);
          c.lineTo((k * s) / 2 - s, s);
          c.stroke();
        }
      }
    },
  },
  {
    id: "knit",
    name: "Chunky knit",
    group: "Fabric",
    roughness: 1,
    metalness: 0,
    tileCm: 16,
    draw: (c, s) => {
      base(c, s, 0.42);
      // columns of stitches, each a pair of fat strands leaning into a V
      const cols = 8;
      const rows = 10;
      const [q, r] = [s / cols, s / rows];
      for (let i = 0; i < cols; i++)
        for (let j = -1; j <= rows; j++)
          for (const side of [-1, 1]) {
            c.save();
            c.translate((i + 0.5) * q + side * q * 0.24, (j + 0.5) * r);
            c.rotate(-side * 0.5);
            for (const [k, v] of [[1, 0.62], [0.78, 0.82], [0.5, 0.97]] as const) {
              c.fillStyle = g(v);
              c.beginPath();
              c.ellipse(0, 0, q * 0.23 * k, r * 0.68 * (0.7 + 0.3 * k), 0, 0, Math.PI * 2);
              c.fill();
            }
            c.restore();
          }
      speckle(c, s, 51, 5000, 2, 0.5, 1, 0.18);
    },
  },
  {
    id: "waffle",
    name: "Waffle",
    group: "Fabric",
    roughness: 1,
    metalness: 0,
    tileCm: 9,
    draw: (c, s) => {
      base(c, s, 0.97);
      const n = 6;
      const q = s / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          for (const [k, v] of [[0.8, 0.9], [0.62, 0.8], [0.42, 0.7]] as const) {
            c.fillStyle = g(v);
            c.fillRect((i + 0.5 - k / 2) * q, (j + 0.5 - k / 2) * q, q * k, q * k);
          }
      speckle(c, s, 52, 4000, 2, 0.7, 1, 0.2);
    },
  },
  { id: "pine", name: "Pine", group: "Wood", swatch: "#dcb27a", roughness: 0.6, metalness: 0, tileCm: 60, draw: (c, s) => { woodGrain(c, s, 31, 1.1, false, 0.3); const r = mulberry32(32); for (let i = 0; i < 5; i++) { const x = r() * s, y = r() * s; for (const [k, v] of [[1, 0.6], [0.55, 0.4]] as const) { c.fillStyle = g(v, 0.7); c.beginPath(); c.ellipse(x, y, (s / 34) * k, (s / 55) * k, 0, 0, Math.PI * 2); c.fill(); } } } },
  { id: "teak", name: "Teak", group: "Wood", swatch: "#a8713f", roughness: 0.5, metalness: 0, tileCm: 60, draw: (c, s) => woodGrain(c, s, 33, 1.2, false, 0.36) },
  { id: "cherry", name: "Cherry", group: "Wood", swatch: "#8f4a2c", roughness: 0.4, metalness: 0, clearcoat: 0.2, tileCm: 60, draw: (c, s) => woodGrain(c, s, 34, 0.9, false, 0.26) },
  { id: "whitewashed", name: "Whitewashed", group: "Wood", swatch: "#e6e0d5", roughness: 0.75, metalness: 0, tileCm: 60, draw: (c, s) => woodGrain(c, s, 35, 0.8, true, 0.4) },
  { id: "reclaimed", name: "Reclaimed planks", group: "Wood", swatch: "#94714f", roughness: 0.85, metalness: 0, tileCm: 60, draw: (c, s) => { woodGrain(c, s, 36, 1.8, false, 0.6); const r = mulberry32(37); for (let i = 0; i < 4; i++) { c.fillStyle = g(r() < 0.5 ? 0.35 : 1, 0.18); c.fillRect(0, (i * s) / 4, s, s / 4); c.fillStyle = g(0.12, 0.8); c.fillRect(0, (i * s) / 4, s, 3); } } },
  { id: "bamboo", name: "Bamboo", group: "Wood", swatch: "#d9bd84", roughness: 0.5, metalness: 0, tileCm: 30, draw: (c, s) => { base(c, s, 0.92); const r = mulberry32(38); for (let i = 0; i < 12; i++) { c.fillStyle = g(0.75 + r() * 0.25, 0.6); c.fillRect(0, (i * s) / 12, s, s / 12); c.fillStyle = g(0.5, 0.5); c.fillRect(0, (i * s) / 12, s, 1.5); c.fillRect(r() * s, (i * s) / 12, 4, s / 12); } } },
  { id: "chalkPaint", name: "Chalk paint", group: "Wood", roughness: 0.98, metalness: 0, tileCm: 50, draw: (c, s) => { base(c, s, 0.96); const r = mulberry32(39); for (let i = 0; i < 240; i++) { c.fillStyle = g(0.86 + r() * 0.14, 0.35); c.fillRect(r() * s - s / 6, r() * s, s / 3, 2 + r() * 4); } } },
  { id: "gold", name: "Polished gold", group: "Metal", swatch: "#d9b25a", roughness: 0.14, metalness: 1, tileCm: 100 },
  { id: "copper", name: "Copper", group: "Metal", swatch: "#b8714c", roughness: 0.26, metalness: 1, tileCm: 100 },
  { id: "steel", name: "Brushed steel", group: "Metal", swatch: "#b9bcbd", roughness: 0.38, metalness: 0.95, tileCm: 20, draw: (c, s) => { base(c, s, 0.95); const r = mulberry32(40); for (let i = 0; i < 500; i++) { c.fillStyle = g(0.75 + r() * 0.25, 0.3); c.fillRect(0, r() * s, s, 1); } } },
  { id: "bronze", name: "Dark bronze", group: "Metal", swatch: "#5b4632", roughness: 0.4, metalness: 0.85, tileCm: 20, draw: (c, s) => { base(c, s, 0.9); speckle(c, s, 41, 2500, 3, 0.65, 1, 0.25); } },
  // dark stones: a pale vein can only be lighter than a mid-grey ground, so the swatch is lighter than the stone looks
  { id: "blackMarble", name: "Black marble", group: "Stone", swatch: "#a8a4a0", roughness: 0.16, metalness: 0, clearcoat: 0.4, tileCm: 90, draw: (c, s) => { base(c, s, 0.13); veins(c, s, 42, 13, 0.7, 1, 2); } },
  { id: "greenMarble", name: "Green marble", group: "Stone", swatch: "#7fa58f", roughness: 0.16, metalness: 0, clearcoat: 0.4, tileCm: 80, draw: (c, s) => { base(c, s, 0.34); speckle(c, s, 43, 260, 34, 0.2, 0.5, 0.18); veins(c, s, 44, 18, 0.7, 1, 2.4); } },
  {
    id: "terrazzo",
    name: "Terrazzo",
    group: "Stone",
    swatch: "#eee9e0",
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.2,
    tileCm: 45,
    draw: (c, s) => {
      base(c, s, 0.97);
      const r = mulberry32(45);
      const chips = ["#b98a6a", "#6f7f78", "#c9b07a", "#4c4a48", "#d8c6b6", "#94756a"];
      for (let i = 0; i < 260; i++) {
        c.save();
        c.translate(r() * s, r() * s);
        c.rotate(r() * Math.PI);
        c.fillStyle = chips[Math.floor(r() * chips.length)];
        const q = s / 110 + r() * (s / 34);
        c.beginPath();
        c.moveTo(-q, 0);
        c.lineTo(-q * 0.2, -q * (0.4 + r() * 0.5));
        c.lineTo(q, -q * 0.1);
        c.lineTo(q * 0.3, q * (0.4 + r() * 0.4));
        c.fill();
        c.restore();
      }
    },
  },
  { id: "concrete", name: "Concrete", group: "Stone", swatch: "#b4b0a8", roughness: 0.85, metalness: 0, tileCm: 90, draw: (c, s) => { base(c, s, 0.92); speckle(c, s, 46, 300, 46, 0.75, 1, 0.12); speckle(c, s, 47, 1400, 2, 0.5, 0.8, 0.45); } },
  { id: "slate", name: "Slate", group: "Stone", swatch: "#5c6266", roughness: 0.75, metalness: 0, tileCm: 60, draw: (c, s) => { base(c, s, 0.86); const r = mulberry32(48); for (let i = 0; i < 160; i++) { c.fillStyle = g(0.6 + r() * 0.4, 0.22); c.fillRect(r() * s - s / 4, r() * s, s / 2, 2 + r() * (s / 40)); } } },
  {
    id: "wicker",
    name: "Wicker",
    group: "Other",
    swatch: "#a98a5f",
    roughness: 0.8,
    metalness: 0,
    tileCm: 8,
    draw: (c, s) => {
      base(c, s, 0.3);
      const n = 8;
      const q = s / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const flat = (i + j) % 2 === 0;
          for (let k = 0; k < 3; k++) {
            c.fillStyle = g(0.78 + 0.1 * (k === 1 ? 2 : 0));
            if (flat) c.fillRect(i * q, j * q + (k * q) / 3 + 1, q, q / 3 - 2);
            else c.fillRect(i * q + (k * q) / 3 + 1, j * q, q / 3 - 2, q);
          }
        }
    },
  },
  {
    id: "tiles",
    name: "Glazed tiles",
    group: "Other",
    roughness: 0.18,
    metalness: 0,
    clearcoat: 0.5,
    tileCm: 40,
    draw: (c, s) => {
      base(c, s, 1);
      const r = mulberry32(49);
      const q = s / 4;
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          c.fillStyle = g(0.78 + r() * 0.16);
          c.fillRect(i * q + 3, j * q + 3, q - 6, q - 6);
        }
    },
  },
  { id: "chenille", name: "Chenille", group: "Fabric", roughness: 1, metalness: 0, sheen: 0.5, tileCm: 16, draw: (c, s) => { weave(c, s, 50, 60, 0.12); speckle(c, s, 51, 5000, 3, 0.7, 1, 0.3); } },
  { id: "limestone", name: "Limestone", group: "Stone", swatch: "#d6cbb8", roughness: 0.65, metalness: 0, tileCm: 100, draw: (c, s) => { base(c, s, 0.92); speckle(c, s, 52, 5000, 3, 0.75, 1, 0.3); } },
  { id: "granite", name: "Granite", group: "Stone", swatch: "#a39c94", roughness: 0.22, metalness: 0, clearcoat: 0.2, tileCm: 60, draw: (c, s) => { base(c, s, 0.85); speckle(c, s, 53, 16000, 4, 0.2, 1, 0.7); } },
  { id: "cotton", name: "Cotton", group: "Fabric", roughness: 0.92, metalness: 0, tileCm: 12, draw: (c, s) => weave(c, s, 61, 120, 0.08) },
  { id: "jute", name: "Jute", group: "Fabric", swatch: "#b59a6d", roughness: 1, metalness: 0, tileCm: 24, draw: (c, s) => weave(c, s, 62, 50, 0.3) },
  { id: "ceramic", name: "Glazed ceramic", group: "Other", roughness: 0.14, metalness: 0, clearcoat: 1, tileCm: 100 },
  { id: "nickel", name: "Brushed nickel", group: "Metal", swatch: "#c9c3b8", roughness: 0.3, metalness: 1, tileCm: 24, draw: (c, s) => { base(c, s, 0.95); const r = mulberry32(63); for (let i = 0; i < 500; i++) { c.fillStyle = g(0.78 + r() * 0.22, 0.3); c.fillRect(0, r() * s, s, 1); } } },
  { id: "agedBrass", name: "Aged brass", group: "Metal", swatch: "#a5803f", roughness: 0.46, metalness: 1, tileCm: 30, draw: (c, s) => { base(c, s, 0.88); speckle(c, s, 64, 260, 40, 0.65, 1, 0.12); speckle(c, s, 65, 700, 3, 0.45, 0.7, 0.4); } },
  { id: "frostedGlass", name: "Frosted glass", group: "Other", swatch: "#eef1f0", roughness: 0.75, metalness: 0, opacity: 0.72, tileCm: 100 },
  { id: "clearGlass", name: "Clear glass", group: "Other", swatch: "#d5e2e0", roughness: 0.05, metalness: 0.1, opacity: 0.34, tileCm: 100 },
];

export const surfaceFinish = (id: SurfaceFinishId | undefined): SurfaceFinishDef =>
  SURFACE_FINISHES.find((f) => f.id === id) ?? SURFACE_FINISHES[0];

export const SURFACE_GROUPS: SurfaceGroup[] = ["Fabric", "Wood", "Metal", "Stone", "Other"];

/** Fabric has the shine it has; wood, metal, stone, leather and plain colours can be finished matt, satin or gloss. */
export const takesPolish = (id: SurfaceFinishId | undefined): boolean => {
  const def = surfaceFinish(id);
  return def.id === "leather" || (def.group !== "Fabric" && !["rattan", "wicker", "chalkPaint", "clearGlass", "frostedGlass"].includes(def.id));
};

/** Roughness and clear coat of a finish once it is polished (or not). */
export function polished(look: { roughness: number; metalness: number; clearcoat?: number }, polish: Polish | undefined): { roughness: number; clearcoat: number } {
  const clearcoat = look.clearcoat ?? 0;
  if (!polish) return { roughness: look.roughness, clearcoat };
  if (look.metalness > 0.5) return { roughness: { matt: 0.55, satin: 0.32, gloss: 0.08 }[polish], clearcoat: 0 };
  return { matt: { roughness: 0.85, clearcoat: 0 }, satin: { roughness: 0.42, clearcoat: 0.12 }, gloss: { roughness: 0.2, clearcoat: 0.9 } }[polish];
}

export const POLISHES: Array<{ value: Polish; label: string }> = [
  { value: "matt", label: "Matt" },
  { value: "satin", label: "Satin" },
  { value: "gloss", label: "Gloss" },
];
