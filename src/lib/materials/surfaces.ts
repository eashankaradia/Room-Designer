import type { SurfaceFinishId } from "../types";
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
];

export const surfaceFinish = (id: SurfaceFinishId | undefined): SurfaceFinishDef =>
  SURFACE_FINISHES.find((f) => f.id === id) ?? SURFACE_FINISHES[0];

export const SURFACE_GROUPS: SurfaceGroup[] = ["Fabric", "Wood", "Metal", "Stone", "Other"];
