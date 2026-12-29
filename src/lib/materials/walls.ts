import type {
  DecorativeFinish,
  PaintSheen,
  PanellingStyle,
  Room,
  WallFinish,
  WallpaperPattern,
  WallId,
} from "../types";
import { mulberry32 } from "./patterns";

/**
 * Wall finishes: paint, wallpaper, panelling and decorative plaster, brick and tile.
 *
 * Patterns are drawn to a canvas at a known real-world size (`tileWCm` x `tileHCm`),
 * and the wall's UVs are in centimetres, so a 53 cm wallpaper repeat or a 21.5 cm
 * brick stays its true size on any wall. Pure canvas code; no three.js here.
 */

export const DEFAULT_UPPER_COLOR = "#efebe4";

export function resolveWallFinish(room: Pick<Room, "wallFinish" | "wallFinishes">, side: WallId): WallFinish {
  return room.wallFinishes[side] ?? room.wallFinish;
}

/** The colour that best represents a finish (plan view, swatches). */
export function finishSwatch(f: WallFinish): string {
  return f.color;
}

export const SHEENS: Record<PaintSheen, { label: string; roughness: number }> = {
  matt: { label: "Matt", roughness: 0.95 },
  eggshell: { label: "Eggshell", roughness: 0.72 },
  satin: { label: "Satin", roughness: 0.5 },
};

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, ppc: number, f: WallFinish) => void;

export interface PatternDef<Id extends string> {
  id: Id;
  name: string;
  tileWCm: number;
  /** 0 = the pattern spans the band's full height (panelling drawn per band). */
  tileHCm: number;
  roughness: number;
  /** Relief taken from the pattern's own shading; 0 = flat. */
  bump: number;
  defaultPattern: string;
  draw: Draw;
}

/* ---------------------------------- helpers --------------------------------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Lighten (amount > 0) or darken (< 0) a colour, -1..1. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

/** Fine speckle so flat colours don't look like plastic. */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, strength: number, dot = 2) {
  const rand = mulberry32(seed);
  const count = (w * h) / (dot * dot) * 0.5;
  for (let i = 0; i < count; i++) {
    const light = rand() < 0.5;
    ctx.fillStyle = light ? `rgba(255,255,255,${rand() * strength})` : `rgba(0,0,0,${rand() * strength})`;
    ctx.fillRect(rand() * w, rand() * h, dot, dot);
  }
}

/** Soft blotches that wrap across the tile edges. */
function clouds(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, rMin: number, rMax: number, light: string, dark: string, alpha: number) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = rMin + rand() * (rMax - rMin);
    const col = rand() < 0.5 ? light : dark;
    for (const dx of [-w, 0, w])
      for (const dy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, rgba(col, alpha * (0.4 + rand() * 0.6)));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
  }
}

function toHex(css: string) {
  const m = css.match(/\d+/g);
  if (!m) return css;
  return "#" + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("");
}

/* --------------------------------- wallpaper -------------------------------- */

export const WALLPAPERS: PatternDef<WallpaperPattern>[] = [
  {
    id: "stripe",
    name: "Regency stripe",
    tileWCm: 26.5,
    tileHCm: 50,
    roughness: 0.85,
    bump: 0,
    defaultPattern: "#c9b9a0",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = f.patternColor ?? "#c9b9a0";
      ctx.fillRect(0, 0, 13.25 * ppc, h);
      ctx.fillStyle = rgba(f.patternColor ?? "#c9b9a0", 0.6);
      ctx.fillRect(15 * ppc, 0, 0.8 * ppc, h);
      ctx.fillRect(24.7 * ppc, 0, 0.8 * ppc, h);
      grain(ctx, w, h, 5, 0.035);
    },
  },
  {
    id: "pinstripe",
    name: "Pinstripe",
    tileWCm: 8,
    tileHCm: 50,
    roughness: 0.85,
    bump: 0,
    defaultPattern: "#a99880",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = f.patternColor ?? "#a99880";
      ctx.fillRect(0, 0, 0.45 * ppc, h);
      grain(ctx, w, h, 6, 0.03);
    },
  },
  {
    id: "check",
    name: "Soft check",
    tileWCm: 24,
    tileHCm: 24,
    roughness: 0.85,
    bump: 0,
    defaultPattern: "#b8a993",
    draw: (ctx, w, h, ppc, f) => {
      const p = f.patternColor ?? "#b8a993";
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = rgba(p, 0.38);
      ctx.fillRect(0, 0, 12 * ppc, h);
      ctx.fillRect(0, 0, w, 12 * ppc);
      grain(ctx, w, h, 7, 0.03);
    },
  },
  {
    id: "trellis",
    name: "Trellis",
    tileWCm: 26.5,
    tileHCm: 34,
    roughness: 0.85,
    bump: 0,
    defaultPattern: "#8f9c88",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = f.patternColor ?? "#8f9c88";
      ctx.lineWidth = 0.7 * ppc;
      ctx.beginPath();
      // diamonds that meet at the tile edges
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w / 2, h);
      ctx.lineTo(0, h / 2);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = f.patternColor ?? "#8f9c88";
      for (const [x, y] of [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2], [0, -h / 2], [w, -h / 2]]) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1 * ppc, 0, Math.PI * 2);
        ctx.fill();
      }
      grain(ctx, w, h, 8, 0.03);
    },
  },
  {
    id: "ogee",
    name: "Ogee damask",
    tileWCm: 26.5,
    tileHCm: 40,
    roughness: 0.7,
    bump: 0,
    defaultPattern: "#c4b394",
    draw: (ctx, w, h, ppc, f) => {
      const p = f.patternColor ?? "#c4b394";
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = p;
      ctx.lineWidth = 0.9 * ppc;
      for (const ox of [0, w]) {
        ctx.beginPath();
        ctx.moveTo(ox, 0);
        ctx.bezierCurveTo(ox + w * 0.55, h * 0.15, ox - w * 0.05, h * 0.35, ox + w * 0.5 * (ox === 0 ? 1 : -1), h / 2);
        ctx.bezierCurveTo(ox + w * 0.05 * (ox === 0 ? 1 : -1), h * 0.65, ox + w * 0.45 * (ox === 0 ? 1 : -1), h * 0.85, ox, h);
        ctx.stroke();
      }
      // motif in the cell
      ctx.fillStyle = rgba(p, 0.8);
      const cx = w / 2;
      const cy = h * 0.25;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 2.2 * ppc, 4.5 * ppc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, h * 0.75, 2.2 * ppc, 4.5 * ppc, 0, 0, Math.PI * 2);
      ctx.ellipse(w, h * 0.75, 2.2 * ppc, 4.5 * ppc, 0, 0, Math.PI * 2);
      ctx.fill();
      grain(ctx, w, h, 9, 0.03);
    },
  },
  {
    id: "botanical",
    name: "Botanical",
    tileWCm: 53,
    tileHCm: 53,
    roughness: 0.85,
    bump: 0,
    defaultPattern: "#7d8f6f",
    draw: (ctx, w, h, ppc, f) => {
      const p = f.patternColor ?? "#7d8f6f";
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const rand = mulberry32(31);
      for (let i = 0; i < 16; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const a = rand() * Math.PI * 2;
        const len = (6 + rand() * 6) * ppc;
        const tone = rand() < 0.5 ? p : toHex(shade(p, 0.25));
        for (const dx of [-w, 0, w])
          for (const dy of [-h, 0, h]) {
            ctx.save();
            ctx.translate(x + dx, y + dy);
            ctx.rotate(a);
            ctx.strokeStyle = tone;
            ctx.lineWidth = 0.35 * ppc;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(len * 1.6, 0);
            ctx.stroke();
            ctx.fillStyle = tone;
            for (let k = 0; k < 4; k++) {
              const t = (k + 0.6) * len * 0.36;
              for (const s of [-1, 1]) {
                ctx.beginPath();
                ctx.ellipse(t, s * len * 0.18, len * 0.22, len * 0.08, s * 0.6, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }
      }
      grain(ctx, w, h, 10, 0.03);
    },
  },
  {
    id: "grasscloth",
    name: "Grasscloth",
    tileWCm: 91,
    tileHCm: 60,
    roughness: 0.95,
    bump: 0.6,
    defaultPattern: "#b9a685",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const rand = mulberry32(12);
      const strands = Math.round((h / ppc) * 5);
      for (let i = 0; i < strands; i++) {
        const y = rand() * h;
        const dark = rand() < 0.5;
        ctx.fillStyle = dark ? `rgba(0,0,0,${0.03 + rand() * 0.09})` : `rgba(255,255,255,${0.04 + rand() * 0.1})`;
        const x = rand() * w;
        const len = (10 + rand() * 60) * ppc;
        ctx.fillRect(x, y, len, Math.max(1, 0.12 * ppc));
        ctx.fillRect(x - w, y, len, Math.max(1, 0.12 * ppc));
      }
      ctx.fillStyle = rgba(f.patternColor ?? "#b9a685", 0.35);
      ctx.fillRect(0, 0, Math.max(1, 0.25 * ppc), h); // panel seam
    },
  },
];

/* --------------------------------- panelling -------------------------------- */

function bevelRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bevel: number, base: string, recessed: boolean) {
  ctx.fillStyle = shade(base, recessed ? -0.04 : 0);
  ctx.fillRect(x, y, w, h);
  const hi = recessed ? shade(base, -0.22) : shade(base, 0.28);
  const lo = recessed ? shade(base, 0.22) : shade(base, -0.22);
  ctx.fillStyle = hi; // top and left edges
  ctx.fillRect(x, y, w, bevel);
  ctx.fillRect(x, y, bevel, h);
  ctx.fillStyle = lo; // bottom and right edges
  ctx.fillRect(x, y + h - bevel, w, bevel);
  ctx.fillRect(x + w - bevel, y, bevel, h);
}

export const PANELLING: PatternDef<PanellingStyle>[] = [
  {
    id: "shaker",
    name: "Shaker panels",
    tileWCm: 60,
    tileHCm: 0,
    roughness: 0.6,
    bump: 1,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const stile = 9 * ppc;
      const top = 9 * ppc;
      const bottom = Math.min(24 * ppc, h * 0.25);
      bevelRect(ctx, stile / 2, top, w - stile, h - top - bottom, Math.max(1.5, 0.9 * ppc), f.color, true);
      grain(ctx, w, h, 13, 0.02);
    },
  },
  {
    id: "picture",
    name: "Picture-frame moulding",
    tileWCm: 90,
    tileHCm: 0,
    roughness: 0.75,
    bump: 1,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const inset = 10 * ppc;
      const top = 12 * ppc;
      const bottom = Math.min(26 * ppc, h * 0.25);
      const m = 2.8 * ppc;
      const x = inset;
      const y = top;
      const fw = w - 2 * inset;
      const fh = h - top - bottom;
      ctx.lineWidth = m;
      ctx.strokeStyle = shade(f.color, 0.18);
      ctx.strokeRect(x, y, fw, fh);
      ctx.lineWidth = Math.max(1, 0.5 * ppc);
      ctx.strokeStyle = shade(f.color, -0.25);
      ctx.strokeRect(x + m / 2, y + m / 2, fw - m, fh - m);
      grain(ctx, w, h, 14, 0.02);
    },
  },
  {
    id: "tongueGroove",
    name: "Tongue and groove",
    tileWCm: 9,
    tileHCm: 100,
    roughness: 0.6,
    bump: 1,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = shade(f.color, -0.45);
      ctx.fillRect(0, 0, Math.max(1, 0.45 * ppc), h);
      ctx.fillStyle = shade(f.color, 0.25);
      ctx.fillRect(0.45 * ppc, 0, Math.max(1, 0.35 * ppc), h);
      grain(ctx, w, h, 15, 0.02);
    },
  },
  {
    id: "slatted",
    name: "Slatted",
    tileWCm: 6,
    tileHCm: 100,
    roughness: 0.55,
    bump: 1.6,
    defaultPattern: "#2c2926",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.patternColor ?? "#2c2926";
      ctx.fillRect(0, 0, w, h);
      const slat = 4 * ppc;
      const g = ctx.createLinearGradient(1 * ppc, 0, 1 * ppc + slat, 0);
      g.addColorStop(0, shade(f.color, 0.12));
      g.addColorStop(0.5, f.color);
      g.addColorStop(1, shade(f.color, -0.15));
      ctx.fillStyle = g;
      ctx.fillRect(1 * ppc, 0, slat, h);
      const rand = mulberry32(16);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.05})`;
        ctx.fillRect(1 * ppc + rand() * slat, 0, Math.max(1, 0.1 * ppc), h);
      }
    },
  },
  {
    id: "boardBatten",
    name: "Board and batten",
    tileWCm: 45,
    tileHCm: 0,
    roughness: 0.62,
    bump: 1.3,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const batten = 7 * ppc;
      const rail = 9 * ppc;
      // raised vertical batten at the tile edge, a top rail along the full width
      const raised = (x: number, y: number, bw: number, bh: number) => {
        ctx.fillStyle = shade(f.color, 0.05);
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = shade(f.color, 0.25);
        ctx.fillRect(x, y, Math.max(1, 0.6 * ppc), bh);
        ctx.fillStyle = shade(f.color, -0.28);
        ctx.fillRect(x + bw - Math.max(1, 0.6 * ppc), y, Math.max(1, 0.6 * ppc), bh);
      };
      raised(0, 0, batten, h);
      ctx.fillStyle = shade(f.color, 0.05);
      ctx.fillRect(0, 0, w, rail);
      ctx.fillStyle = shade(f.color, -0.3);
      ctx.fillRect(0, rail, w, Math.max(1, 0.6 * ppc));
      grain(ctx, w, h, 17, 0.02);
    },
  },
  {
    id: "fluted",
    name: "Fluted (reeded)",
    tileWCm: 3,
    tileHCm: 100,
    roughness: 0.55,
    bump: 2,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      // a half-round reed: light on the left, shadow on the right
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, shade(f.color, -0.3));
      g.addColorStop(0.12, shade(f.color, 0.18));
      g.addColorStop(0.45, shade(f.color, 0.08));
      g.addColorStop(0.85, shade(f.color, -0.12));
      g.addColorStop(1, shade(f.color, -0.35));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      grain(ctx, w, h, 18, 0.015);
    },
  },
  {
    id: "grid",
    name: "Grid panelling",
    tileWCm: 50,
    tileHCm: 50,
    roughness: 0.62,
    bump: 1.2,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const b = 4.5 * ppc;
      const e = Math.max(1, 0.5 * ppc);
      ctx.fillStyle = shade(f.color, 0.06);
      ctx.fillRect(0, 0, w, b);
      ctx.fillRect(0, 0, b, h);
      ctx.fillStyle = shade(f.color, 0.26);
      ctx.fillRect(0, 0, w, e);
      ctx.fillRect(0, 0, e, h);
      ctx.fillStyle = shade(f.color, -0.28);
      ctx.fillRect(b, b, w - b, e);
      ctx.fillRect(b, b, e, h - b);
      grain(ctx, w, h, 19, 0.02);
    },
  },
  {
    id: "arched",
    name: "Arched panels",
    tileWCm: 60,
    tileHCm: 0,
    roughness: 0.65,
    bump: 1.2,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const inset = 9 * ppc;
      const top = 12 * ppc;
      const bottom = Math.min(24 * ppc, h * 0.2);
      const pw = w - 2 * inset;
      const r = pw / 2;
      const path = (o: number) => {
        ctx.beginPath();
        ctx.moveTo(inset + o, h - bottom - o);
        ctx.lineTo(inset + o, top + r);
        ctx.arc(w / 2, top + r, r - o, Math.PI, 0);
        ctx.lineTo(w - inset - o, h - bottom - o);
        ctx.closePath();
      };
      ctx.lineWidth = 2.6 * ppc;
      ctx.strokeStyle = shade(f.color, 0.2);
      path(0);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.5 * ppc);
      ctx.strokeStyle = shade(f.color, -0.28);
      path(1.3 * ppc);
      ctx.stroke();
      grain(ctx, w, h, 20, 0.02);
    },
  },
];

/* -------------------------------- decorative -------------------------------- */

export const DECORATIVE: PatternDef<DecorativeFinish>[] = [
  {
    id: "limewash",
    name: "Limewash",
    tileWCm: 160,
    tileHCm: 160,
    roughness: 0.97,
    bump: 0.2,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      clouds(ctx, w, h, 21, 70, 8 * ppc, 30 * ppc, toHex(shade(f.color, 0.3)), toHex(shade(f.color, -0.18)), 0.35);
      grain(ctx, w, h, 22, 0.03);
    },
  },
  {
    id: "microcement",
    name: "Microcement",
    tileWCm: 160,
    tileHCm: 160,
    roughness: 0.75,
    bump: 0.15,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      clouds(ctx, w, h, 23, 90, 4 * ppc, 18 * ppc, toHex(shade(f.color, 0.15)), toHex(shade(f.color, -0.15)), 0.3);
      grain(ctx, w, h, 24, 0.06, 1);
    },
  },
  {
    id: "venetian",
    name: "Venetian plaster",
    tileWCm: 120,
    tileHCm: 120,
    roughness: 0.28,
    bump: 0.05,
    defaultPattern: "",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      const rand = mulberry32(25);
      for (let i = 0; i < 120; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = (5 + rand() * 25) * ppc;
        ctx.fillStyle = rand() < 0.5 ? rgba(toHex(shade(f.color, 0.25)), 0.12) : rgba(toHex(shade(f.color, -0.15)), 0.1);
        for (const dx of [-w, 0, w])
          for (const dy of [-h, 0, h]) {
            ctx.beginPath();
            ctx.ellipse(x + dx, y + dy, r, r * 0.35, rand() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
          }
      }
    },
  },
  {
    id: "brick",
    name: "Exposed brick",
    tileWCm: 45,
    tileHCm: 30,
    roughness: 0.92,
    bump: 2.2,
    defaultPattern: "#cfc6b6",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.patternColor ?? "#cfc6b6";
      ctx.fillRect(0, 0, w, h);
      const rand = mulberry32(27);
      const bw = 21.5 * ppc;
      const bh = 6.5 * ppc;
      const j = 1 * ppc;
      for (let row = 0; row < 4; row++) {
        const y = row * (bh + j) + j / 2;
        const off = row % 2 === 0 ? 0 : (bw + j) / 2;
        for (let k = -1; k < 3; k++) {
          const x = off + k * (bw + j) + j / 2;
          ctx.fillStyle = shade(f.color, (rand() - 0.5) * 0.3);
          ctx.fillRect(x, y, bw, bh);
          ctx.fillStyle = `rgba(0,0,0,${rand() * 0.12})`;
          ctx.fillRect(x, y + bh * 0.6, bw, bh * 0.4);
        }
      }
      grain(ctx, w, h, 28, 0.1, 1.5);
    },
  },
  {
    id: "metroTile",
    name: "Metro tiles",
    tileWCm: 40.6,
    tileHCm: 20.6,
    roughness: 0.18,
    bump: 1.2,
    defaultPattern: "#d8d4cc",
    draw: (ctx, w, h, ppc, f) => {
      ctx.fillStyle = f.patternColor ?? "#d8d4cc";
      ctx.fillRect(0, 0, w, h);
      const tw = 20 * ppc;
      const th = 10 * ppc;
      const g = 0.3 * ppc;
      for (let row = 0; row < 2; row++) {
        const y = row * (th + g) + g / 2;
        const off = row === 0 ? 0 : (tw + g) / 2;
        for (let k = -1; k < 3; k++) {
          const x = off + k * (tw + g) + g / 2;
          const grad = ctx.createLinearGradient(x, y, x, y + th);
          grad.addColorStop(0, shade(f.color, 0.12));
          grad.addColorStop(0.15, f.color);
          grad.addColorStop(0.85, f.color);
          grad.addColorStop(1, shade(f.color, -0.12));
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, tw, th);
        }
      }
    },
  },
];

export const wallpaperDef = (id: WallpaperPattern | undefined) => WALLPAPERS.find((d) => d.id === id) ?? WALLPAPERS[0];
export const panellingDef = (id: PanellingStyle | undefined) => PANELLING.find((d) => d.id === id) ?? PANELLING[0];
export const decorativeDef = (id: DecorativeFinish | undefined) => DECORATIVE.find((d) => d.id === id) ?? DECORATIVE[0];

/** The patterned part of a finish, or null for plain paint. */
export function patternOf(f: WallFinish): PatternDef<string> | null {
  switch (f.kind ?? "paint") {
    case "wallpaper":
      return wallpaperDef(f.wallpaper);
    case "panelling":
      return panellingDef(f.panelling);
    case "decorative":
      return decorativeDef(f.decorative);
    default:
      return null;
  }
}

/** Where panelling, tiles, brick or plaster stop and paint takes over; null when one finish covers the full height. */
export function panelSplit(f: WallFinish, ceilingCm: number): number | null {
  const hgt = (f.kind === "panelling" ? f.panelHeightCm : f.kind === "decorative" ? f.decorativeHeightCm : 0) ?? 0;
  return hgt > 0 && hgt < ceilingCm ? hgt : null;
}

/** Where part-width panelling starts and stops along a wall, from its left corner; null when it runs the whole wall. */
export function panelSpan(f: WallFinish, wallCm: number): [number, number] | null {
  const w = (f.kind === "panelling" ? f.panelWidthCm : 0) ?? 0;
  if (w <= 0 || w >= wallCm) return null;
  const spare = wallCm - w;
  const place = f.panelPlace ?? "centre";
  const from = place === "left" ? 0 : place === "right" ? spare : place === "custom" ? Math.min(spare, Math.max(0, f.panelFromCm ?? 0)) : spare / 2;
  return [from, from + w];
}

/** Canvas size and scale for drawing a pattern tile. Full-height patterns use the band height. */
export function tileSize(def: PatternDef<string>, bandHeightCm: number, maxPx = 1024, wCm = def.tileWCm) {
  const hCm = def.tileHCm || bandHeightCm;
  const ppc = Math.min(10, maxPx / Math.max(wCm, hCm));
  return { wCm, hCm, ppc, wPx: Math.max(8, Math.round(wCm * ppc)), hPx: Math.max(8, Math.round(hCm * ppc)) };
}

/** A key that changes whenever the drawn pattern would change. */
export function patternKey(f: WallFinish, bandHeightCm: number) {
  const def = patternOf(f);
  if (!def) return `paint:${f.color}`;
  return [def.id, f.color, f.patternColor ?? def.defaultPattern, def.tileHCm ? "" : Math.round(bandHeightCm)].join("|");
}

/** The finish in words; given the ceiling height (and the wall's length), it also says where a part-height or part-width finish stops. */
export function finishLabel(f: WallFinish, ceilingCm?: number, wallCm = Infinity): string {
  const def = patternOf(f);
  if (!def) return `${SHEENS[f.sheen ?? "matt"].label} paint`;
  const split = ceilingCm === undefined ? null : panelSplit(f, ceilingCm);
  const wide = ceilingCm !== undefined && panelSpan(f, wallCm) ? `, ${Math.round(f.panelWidthCm!)} cm wide` : "";
  return (split === null ? def.name : `${def.name} up to ${Math.round(split)} cm`) + wide;
}
