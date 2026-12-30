import * as THREE from "three";
import { mulberry32 } from "../materials/patterns";
import type { PlantSpecies } from "../types";

/**
 * Small drawn pictures for plants: the veins of a leaf, bark, soil, gravel,
 * moss and basket weave. All near white, so they shade the colour under them,
 * and shared by every plant in the home.
 */

export type LeafVeins = "pinnate" | "parallel";
export type PlantTexture = LeafVeins | "bark" | "soil" | "gravel" | "moss" | "weave";

const cache = new Map<PlantTexture, THREE.CanvasTexture>();
const grey = (v: number, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;

/** Long narrow leaves have veins running along them, the rest have ribs out from the middle. */
export function veinsOf(species: PlantSpecies): LeafVeins {
  return ["snakePlant", "yucca", "kentiaPalm"].includes(species) ? "parallel" : "pinnate";
}

const DRAW: Record<PlantTexture, (ctx: CanvasRenderingContext2D, s: number) => void> = {
  pinnate(ctx, s) {
    ctx.fillStyle = grey(0.88);
    ctx.fillRect(0, 0, s, s);
    const r = mulberry32(5);
    // the blade between two ribs is a little darker in its middle, as it bulges
    const ribs = 11;
    for (const side of [-1, 1])
      for (let i = -3; i <= ribs; i++) {
        const y = (i / ribs) * s;
        const curve = (from: number) => {
          ctx.beginPath();
          ctx.moveTo(s / 2, from);
          ctx.quadraticCurveTo(s / 2 + side * s * 0.3, from + s * 0.08, s / 2 + side * s * 0.52, from + s * 0.24);
        };
        curve(y + s / ribs / 2);
        ctx.strokeStyle = grey(0.7, 0.35);
        ctx.lineWidth = s / ribs / 2;
        ctx.stroke();
        curve(y);
        ctx.strokeStyle = grey(1, 0.75);
        ctx.lineWidth = s / 130;
        ctx.stroke();
      }
    // the fine net between them, and a few marks of age
    for (let i = 0; i < 500; i++) {
      const [x, y] = [r() * s, r() * s];
      ctx.strokeStyle = grey(r() < 0.5 ? 1 : 0.72, 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * s * 0.06, y + (r() - 0.3) * s * 0.05);
      ctx.stroke();
    }
    ctx.fillStyle = grey(1, 0.9);
    ctx.fillRect(s / 2 - s / 90, 0, s / 45, s);
  },
  parallel(ctx, s) {
    ctx.fillStyle = grey(0.9);
    ctx.fillRect(0, 0, s, s);
    const r = mulberry32(8);
    for (let x = 0; x < s; x += 2) {
      ctx.fillStyle = grey(0.74 + r() * 0.26, 0.5);
      ctx.fillRect(x, 0, 1 + r() * 2, s);
    }
  },
  bark(ctx, s) {
    ctx.fillStyle = grey(0.86);
    ctx.fillRect(0, 0, s, s);
    const r = mulberry32(12);
    for (let i = 0; i < 260; i++) {
      const x = r() * s;
      const y = r() * s;
      const len = s * (0.05 + r() * 0.2);
      for (const dx of [-s, 0, s]) {
        ctx.strokeStyle = grey(r() < 0.65 ? 0.45 : 1, 0.45);
        ctx.lineWidth = 1 + r() * 4;
        ctx.beginPath();
        ctx.moveTo(x + dx, y);
        ctx.quadraticCurveTo(x + dx + (r() - 0.5) * 14, y + len / 2, x + dx + (r() - 0.5) * 8, y + len);
        ctx.stroke();
      }
    }
  },
  soil(ctx, s) {
    crumbs(ctx, s, 3, 1700, 1, 5, 0.5, 1, 0.7);
  },
  gravel(ctx, s) {
    crumbs(ctx, s, 4, 1100, 6, 13, 0.72, 1, 0.45);
  },
  moss(ctx, s) {
    crumbs(ctx, s, 6, 3200, 1, 4, 0.55, 1, 0.6);
  },
  weave(ctx, s) {
    ctx.fillStyle = grey(0.42);
    ctx.fillRect(0, 0, s, s);
    const n = 8;
    const c = s / n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const over = (i + j) % 2 === 0;
        const g = ctx.createLinearGradient(i * c, 0, (i + 1) * c, 0);
        const [edge, mid] = over ? [0.6, 1] : [0.5, 0.72];
        g.addColorStop(0, grey(edge));
        g.addColorStop(0.5, grey(mid));
        g.addColorStop(1, grey(edge));
        ctx.fillStyle = g;
        ctx.fillRect(i * c, j * c + c * 0.08, c, c * 0.84);
        ctx.fillStyle = grey(0.5, 0.35);
        for (const k of [0.36, 0.64]) ctx.fillRect(i * c, j * c + c * k, c, 1.5);
      }
  },
};

/** Lumps lying on each other, each lit from one side. */
function crumbs(ctx: CanvasRenderingContext2D, s: number, seed: number, n: number, r0: number, r1: number, lo: number, hi: number, shade: number) {
  ctx.fillStyle = grey(lo * 0.7);
  ctx.fillRect(0, 0, s, s);
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const [x, y] = [r() * s, r() * s];
    const a = r0 + r() * (r1 - r0);
    const b = a * (0.6 + r() * 0.4);
    const turn = r() * Math.PI;
    const v = lo + r() * (hi - lo);
    ctx.fillStyle = grey(v * shade);
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 1.5, a, b, turn, 0, 7);
    ctx.fill();
    ctx.fillStyle = grey(v);
    ctx.beginPath();
    ctx.ellipse(x, y, a * 0.9, b * 0.85, turn, 0, 7);
    ctx.fill();
  }
}

export function plantTexture(id: PlantTexture): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const hit = cache.get(id);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  DRAW[id](canvas.getContext("2d")!, 256);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (id === "weave") t.repeat.set(5, 2);
  if (id === "bark") t.repeat.set(1, 1);
  cache.set(id, t);
  return t;
}
