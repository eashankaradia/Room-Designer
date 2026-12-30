"use client";

import * as THREE from "three";
import type { FloorMaterialId } from "../types";
import { herringbonePlanks, mulberry32 } from "./patterns";
import { GROUND_MATERIALS } from "./grounds";

/**
 * Procedural, seamlessly-repeating floor textures drawn to a known real-world size.
 * Each texture covers `tileCm` x `tileCm`, so a 500 cm floor uses repeat = 500 / tileCm
 * and boards, tiles and grout keep their true dimensions in the scene.
 */
export interface FloorMaterialDef {
  id: FloorMaterialId;
  name: string;
  group: "Wood" | "Carpet" | "Stone & tile" | "Garden";
  swatch: string;
  tileCm: number;
  /** When the picture repeats at another distance downwards than across. */
  tileDCm?: number;
  roughness: number;
  /** Rotation of the pattern on the floor (radians). */
  rotation?: number;
  draw: (ctx: CanvasRenderingContext2D, size: number, pxPerCm: number) => void;
}

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

function drawWoodPlank(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  base: [number, number, number],
  horizontal: boolean,
  pxPerCm: number,
) {
  const [hue, sat, light] = base;
  const l = light + (rand() - 0.5) * 9;
  const s = sat + (rand() - 0.5) * 8;
  ctx.fillStyle = hsl(hue + (rand() - 0.5) * 4, s, l);
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  // grain: long, gently wavy strokes along the board
  const along = horizontal ? w : h;
  const across = horizontal ? h : w;
  const lines = Math.max(6, Math.round(across / (pxPerCm * 0.45)));
  for (let i = 0; i < lines; i++) {
    const offset = (i + rand()) * (across / lines);
    const dark = rand() < 0.5;
    ctx.strokeStyle = dark ? `hsla(${hue}, ${s}%, ${l - 14}%, ${0.12 + rand() * 0.18})` : `hsla(${hue}, ${s}%, ${l + 8}%, ${0.1 + rand() * 0.12})`;
    ctx.lineWidth = Math.max(0.6, rand() * pxPerCm * 0.25);
    ctx.beginPath();
    const amp = rand() * pxPerCm * 0.6;
    const freq = 1 + rand() * 3;
    const phase = rand() * Math.PI * 2;
    for (let t = 0; t <= 40; t++) {
      const a = (t / 40) * along;
      const b = offset + Math.sin((t / 40) * Math.PI * freq + phase) * amp;
      const px = horizontal ? x + a : x + b;
      const py = horizontal ? y + b : y + a;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // occasional knot
  if (rand() < 0.25) {
    const kx = horizontal ? x + rand() * w : x + w / 2 + (rand() - 0.5) * w * 0.5;
    const ky = horizontal ? y + h / 2 + (rand() - 0.5) * h * 0.5 : y + rand() * h;
    const r = pxPerCm * (0.4 + rand() * 0.8);
    const g = ctx.createRadialGradient(kx, ky, 0, kx, ky, r * 2);
    g.addColorStop(0, `hsla(${hue}, ${s}%, ${l - 25}%, 0.6)`);
    g.addColorStop(1, `hsla(${hue}, ${s}%, ${l - 25}%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(kx, ky, horizontal ? r * 2 : r, horizontal ? r : r * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // board joint
  ctx.strokeStyle = `hsla(${hue}, ${s}%, ${l - 30}%, 0.55)`;
  ctx.lineWidth = Math.max(1, pxPerCm * 0.12);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export interface FloorPlank {
  /** Cm from the tile's corner; a board can run past the edge, where it comes back in at the other side. */
  x: number;
  y: number;
  length: number;
  width: number;
  seed: number;
}

/** Where the boards of a plank floor lie in one tile. Each row is exactly one tile long, so it repeats without a seam. */
export function plankLayout(tileCm: number, seed: number, plankWidthCm = 20): FloorPlank[] {
  const rand = mulberry32(seed);
  const out: FloorPlank[] = [];
  const rows = Math.round(tileCm / plankWidthCm);
  for (let r = 0; r < rows; r++) {
    let x = -rand() * 120;
    const end = x + tileCm;
    while (x < end - 0.4) {
      const length = Math.min(70 + rand() * 110, end - x);
      out.push({ x, y: r * plankWidthCm, length, width: plankWidthCm, seed: Math.floor(rand() * 1e9) });
      x += length;
    }
  }
  return out;
}

/** The boards of each plank floor, for whoever draws it. */
export const PLANKS: Partial<Record<FloorMaterialId, { seed: number; widthCm: number }>> = {
  "natural-oak": { seed: 11, widthCm: 20 },
  "dark-oak": { seed: 23, widthCm: 20 },
  walnut: { seed: 37, widthCm: 18 },
};

function plankFloor(base: [number, number, number], id: FloorMaterialId) {
  return (ctx: CanvasRenderingContext2D, size: number, pxPerCm: number) => {
    const { seed, widthCm } = PLANKS[id]!;
    for (const b of plankLayout(size / pxPerCm, seed, widthCm))
      for (const dx of [0, size]) {
        const x = b.x * pxPerCm + dx;
        if (x + b.length * pxPerCm < 0 || x > size) continue;
        drawWoodPlank(ctx, mulberry32(b.seed), x, b.y * pxPerCm, b.length * pxPerCm, b.width * pxPerCm, base, true, pxPerCm);
      }
  };
}

export function noiseFill(ctx: CanvasRenderingContext2D, size: number, seed: number, base: [number, number, number], spread: number, dot: number) {
  const rand = mulberry32(seed);
  const [h, s, l] = base;
  ctx.fillStyle = hsl(h, s, l);
  ctx.fillRect(0, 0, size, size);
  const count = (size * size) / (dot * dot) * 0.9;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = hsl(h + (rand() - 0.5) * 6, s + (rand() - 0.5) * 6, l + (rand() - 0.5) * spread);
    ctx.fillRect(rand() * size, rand() * size, dot, dot);
  }
}

function tiles(base: [number, number, number], tileCm: number, groutCm: number, seed: number, veined: boolean) {
  return (ctx: CanvasRenderingContext2D, size: number, pxPerCm: number) => {
    const rand = mulberry32(seed);
    const [h, s, l] = base;
    ctx.fillStyle = hsl(h, Math.max(0, s - 4), l - 18);
    ctx.fillRect(0, 0, size, size);
    const step = tileCm * pxPerCm;
    const grout = groutCm * pxPerCm;
    const n = Math.round(size / step);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = i * step + grout / 2;
        const y = j * step + grout / 2;
        const w = step - grout;
        const tl = l + (rand() - 0.5) * 5;
        ctx.fillStyle = hsl(h + (rand() - 0.5) * 4, s, tl);
        ctx.fillRect(x, y, w, w);
        // mottling
        for (let k = 0; k < 220; k++) {
          ctx.fillStyle = `hsla(${h}, ${s}%, ${tl + (rand() - 0.5) * 10}%, 0.25)`;
          const r = rand() * pxPerCm * 2.5;
          ctx.beginPath();
          ctx.arc(x + rand() * w, y + rand() * w, r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (veined) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, w, w);
          ctx.clip();
          for (let v = 0; v < 3; v++) {
            ctx.strokeStyle = `hsla(${h}, ${s}%, ${tl - 20}%, ${0.15 + rand() * 0.2})`;
            ctx.lineWidth = 0.5 + rand() * 1.5;
            ctx.beginPath();
            let vx = x + rand() * w;
            let vy = y;
            ctx.moveTo(vx, vy);
            while (vy < y + w) {
              vx += (rand() - 0.5) * pxPerCm * 6;
              vy += pxPerCm * (2 + rand() * 4);
              ctx.lineTo(vx, vy);
            }
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
  };
}

export const FLOOR_MATERIALS: FloorMaterialDef[] = [
  { id: "natural-oak", name: "Natural oak", group: "Wood", swatch: "#c9a77c", tileCm: 400, roughness: 0.55, draw: plankFloor([33, 42, 64], "natural-oak") },
  { id: "dark-oak", name: "Dark oak", group: "Wood", swatch: "#6f5136", tileCm: 400, roughness: 0.5, draw: plankFloor([28, 35, 33], "dark-oak") },
  { id: "walnut", name: "Walnut", group: "Wood", swatch: "#5b3f2c", tileCm: 400, roughness: 0.45, draw: plankFloor([22, 32, 27], "walnut") },
  {
    id: "herringbone-oak",
    name: "Herringbone oak",
    group: "Wood",
    swatch: "#c19a6b",
    tileCm: 120,
    roughness: 0.5,
    rotation: Math.PI / 4,
    draw: (ctx, size, pxPerCm) => {
      const rand = mulberry32(51);
      for (const p of herringbonePlanks(60, 12)) {
        const horizontal = p.w > p.h;
        const plankSeed = Math.floor(rand() * 1e9);
        for (const dx of [-size, 0, size]) {
          for (const dy of [-size, 0, size]) {
            const x = p.x * pxPerCm + dx;
            const y = p.y * pxPerCm + dy;
            const w = p.w * pxPerCm;
            const h = p.h * pxPerCm;
            if (x + w < 0 || y + h < 0 || x > size || y > size) continue;
            drawWoodPlank(ctx, mulberry32(plankSeed), x, y, w, h, [32, 40, 58], horizontal, pxPerCm);
          }
        }
      }
    },
  },
  {
    id: "carpet-oatmeal",
    name: "Oatmeal carpet",
    group: "Carpet",
    swatch: "#cfc3ae",
    tileCm: 60,
    roughness: 0.98,
    draw: (ctx, size) => noiseFill(ctx, size, 7, [38, 22, 76], 12, 2),
  },
  {
    id: "carpet-grey",
    name: "Soft grey carpet",
    group: "Carpet",
    swatch: "#a9a6a0",
    tileCm: 60,
    roughness: 0.98,
    draw: (ctx, size) => noiseFill(ctx, size, 9, [40, 4, 64], 12, 2),
  },
  { id: "stone-tile", name: "Limestone tile", group: "Stone & tile", swatch: "#d8cfbf", tileCm: 120, roughness: 0.6, draw: tiles([40, 20, 80], 60, 0.4, 5, true) },
  { id: "porcelain-tile", name: "Porcelain tile", group: "Stone & tile", swatch: "#e9e7e2", tileCm: 120, roughness: 0.3, draw: tiles([40, 8, 90], 60, 0.3, 3, false) },
  {
    id: "polished-concrete",
    name: "Polished concrete",
    group: "Stone & tile",
    swatch: "#a8a39b",
    tileCm: 300,
    roughness: 0.4,
    draw: (ctx, size) => {
      noiseFill(ctx, size, 13, [35, 6, 64], 6, 3);
      const rand = mulberry32(99);
      for (let i = 0; i < 60; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 20 + rand() * 120;
        for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
          const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          const light = rand() < 0.5 ? 50 : 72;
          g.addColorStop(0, `hsla(35, 6%, ${light}%, 0.18)`);
          g.addColorStop(1, `hsla(35, 6%, ${light}%, 0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        }
      }
    },
  },
  ...GROUND_MATERIALS,
];

/** The floors to offer: gardens have ground, rooms have floors. */
export const floorsFor = (garden: boolean) => FLOOR_MATERIALS.filter((m) => (m.group === "Garden") === garden);

export const floorMaterial = (id: FloorMaterialId): FloorMaterialDef =>
  FLOOR_MATERIALS.find((m) => m.id === id) ?? FLOOR_MATERIALS[0];

const textureCache = new Map<string, THREE.CanvasTexture>();

/** Shared base texture per material; clone it to set a per-surface repeat. */
export function floorTexture(id: FloorMaterialId, maxAnisotropy = 8): THREE.CanvasTexture {
  const cached = textureCache.get(id);
  if (cached) return cached;
  const def = floorMaterial(id);
  // boards get twice the detail where there is room for it
  const size = def.group === "Wood" && def.tileCm > 200 && !window.matchMedia?.("(pointer: coarse)").matches ? 2048 : 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  def.draw(ctx, size, size / def.tileCm);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  textureCache.set(id, tex);
  return tex;
}

let plasterTex: THREE.CanvasTexture | null = null;
/** Subtle near-white plaster/paint texture, tinted by the material colour. Covers 100 cm. */
export function plasterTexture(): THREE.CanvasTexture {
  if (plasterTex) return plasterTex;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  noiseFill(ctx, size, 3, [40, 6, 97], 3, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  plasterTex = tex;
  return tex;
}
