"use client";

import type { ArtDesign } from "../types";
import { SCENES } from "./scenes";
export type { ArtDesign };

/** Ready-made pictures for wall art: original, generic designs drawn on a canvas. */
export const ART_DESIGNS: Array<{ id: ArtDesign; name: string }> = [
  { id: "abstract", name: "Abstract shapes" },
  { id: "botanical", name: "Botanical leaves" },
  { id: "landscape", name: "Rolling hills" },
  { id: "geometric", name: "Geometric" },
  { id: "lineArt", name: "Line drawing" },
  { id: "sunsetArch", name: "Sunset arches" },
  { id: "coastal", name: "Coastal" },
  { id: "brushwork", name: "Black and white brushwork" },
  { id: "mistyHills", name: "Misty mountains" },
  { id: "sunsetSea", name: "Sea at sunset" },
  { id: "dunes", name: "Sand dunes" },
  { id: "moon", name: "The moon" },
];

/** Steady made-up numbers, 0 to 1. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw a design to fill a canvas of the given aspect (width / height). */
export function drawArt(design: ArtDesign, aspect: number, canvas: HTMLCanvasElement = document.createElement("canvas"), long = 768) {
  const W = (canvas.width = Math.round(aspect >= 1 ? long : long * aspect));
  const H = (canvas.height = Math.round(aspect >= 1 ? long / aspect : long));
  const ctx = canvas.getContext("2d")!;
  const scene = SCENES[design];
  if (scene) {
    scene(ctx, W, H);
    return canvas;
  }
  const S = Math.min(W, H);
  const rand = seeded(design.length * 31 + 5);
  switch (design) {
    case "abstract": {
      ctx.fillStyle = "#efe6d8";
      ctx.fillRect(0, 0, W, H);
      const cols = ["#c96f4a", "#e3b778", "#7d8f74", "#2f3a4a", "#d9a38f"];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = cols[i % cols.length];
        blob(ctx, W * (0.15 + rand() * 0.7), H * (0.15 + rand() * 0.7), S * (0.12 + rand() * 0.16), rand);
      }
      ctx.strokeStyle = "#2f3a4a";
      ctx.lineWidth = S * 0.012;
      ctx.beginPath();
      ctx.arc(W * 0.7, H * 0.3, S * 0.14, Math.PI * 0.1, Math.PI * 1.2);
      ctx.stroke();
      break;
    }
    case "botanical": {
      ctx.fillStyle = "#f3eee4";
      ctx.fillRect(0, 0, W, H);
      const greens = ["#4f6b4a", "#7c9a6d", "#2e4634"];
      for (let i = 0; i < 3; i++) {
        const x = W * (0.3 + i * 0.2);
        const top = H * (0.15 + rand() * 0.15);
        ctx.strokeStyle = greens[i];
        ctx.fillStyle = greens[i];
        ctx.lineWidth = S * 0.014;
        ctx.beginPath();
        ctx.moveTo(x, H * 0.92);
        ctx.quadraticCurveTo(x + (rand() - 0.5) * W * 0.2, H * 0.55, x + (rand() - 0.5) * W * 0.1, top);
        ctx.stroke();
        for (let k = 0; k < 7; k++) {
          const t = 0.2 + k * 0.11;
          const ly = H * 0.92 - (H * 0.92 - top) * t;
          const side = k % 2 ? 1 : -1;
          leaf(ctx, x, ly, S * (0.17 - k * 0.012), side * (0.6 + rand() * 0.3));
        }
      }
      break;
    }
    case "landscape": {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#f6d7b8");
      sky.addColorStop(0.6, "#f2e8da");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#e9a15f";
      ctx.beginPath();
      ctx.arc(W * 0.68, H * 0.34, S * 0.09, 0, Math.PI * 2);
      ctx.fill();
      const hills = ["#b9c4a3", "#8ea07c", "#64795a", "#3e5240"];
      hills.forEach((c, i) => {
        ctx.fillStyle = c;
        const base = H * (0.45 + i * 0.13);
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, base);
        for (let x = 0; x <= W; x += W / 6) ctx.quadraticCurveTo(x + W / 12, base - H * (0.05 + rand() * 0.08), x + W / 6, base + (rand() - 0.5) * H * 0.04);
        ctx.lineTo(W, H);
        ctx.fill();
      });
      break;
    }
    case "geometric": {
      ctx.fillStyle = "#f1ebe1";
      ctx.fillRect(0, 0, W, H);
      const cols = ["#d4553a", "#2b4c7e", "#e8b23c", "#1f1f1f", "#7aa095"];
      const n = 3;
      const cw = W / n;
      const rows = Math.max(2, Math.round(H / cw));
      const ch = H / rows;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < n; c++) {
          const x = c * cw;
          const y = r * ch;
          const m = Math.min(cw, ch);
          ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
          const kind = Math.floor(rand() * 4);
          ctx.beginPath();
          if (kind === 0) ctx.arc(x + cw / 2, y + ch / 2, m * 0.38, 0, Math.PI * 2);
          else if (kind === 1) ctx.arc(x + cw / 2, y + ch, m * 0.48, Math.PI, 0);
          else if (kind === 2) ctx.rect(x + cw * 0.15, y + ch * 0.15, cw * 0.7, ch * 0.7);
          else {
            ctx.moveTo(x + cw * 0.1, y + ch * 0.9);
            ctx.lineTo(x + cw / 2, y + ch * 0.1);
            ctx.lineTo(x + cw * 0.9, y + ch * 0.9);
          }
          ctx.fill();
        }
      break;
    }
    case "lineArt": {
      ctx.fillStyle = "#f6f2ea";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#1e1e1e";
      ctx.lineWidth = S * 0.007;
      ctx.lineCap = "round";
      const cx = W / 2;
      const cy = H / 2;
      const s = S * 0.32;
      // a single continuous line: a face in profile
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.9, cy + s * 1.2);
      ctx.bezierCurveTo(cx - s * 0.7, cy + s * 0.4, cx - s * 0.9, cy - s * 0.4, cx - s * 0.2, cy - s * 0.9);
      ctx.bezierCurveTo(cx + s * 0.3, cy - s * 1.2, cx + s * 0.6, cy - s * 0.6, cx + s * 0.35, cy - s * 0.25);
      ctx.bezierCurveTo(cx + s * 0.6, cy - s * 0.05, cx + s * 0.4, cy + s * 0.05, cx + s * 0.32, cy + s * 0.1);
      ctx.bezierCurveTo(cx + s * 0.45, cy + s * 0.25, cx + s * 0.2, cy + s * 0.3, cx + s * 0.28, cy + s * 0.42);
      ctx.bezierCurveTo(cx + s * 0.3, cy + s * 0.6, cx, cy + s * 0.7, cx - s * 0.1, cy + s * 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.05, cy - s * 0.3);
      ctx.quadraticCurveTo(cx + s * 0.15, cy - s * 0.38, cx + s * 0.22, cy - s * 0.3);
      ctx.stroke();
      ctx.fillStyle = "#d98b6a";
      ctx.beginPath();
      ctx.arc(cx - s * 0.55, cy - s * 0.55, s * 0.28, 0, Math.PI * 2);
      ctx.globalAlpha = 0.6;
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case "sunsetArch": {
      ctx.fillStyle = "#f4e9dc";
      ctx.fillRect(0, 0, W, H);
      const cols = ["#c45d3c", "#e39a6b", "#efc39a", "#9c6b4f", "#d9b08c"];
      const cx = W / 2;
      const base = H * 0.78;
      for (let i = 0; i < cols.length; i++) {
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.arc(cx, base, S * (0.42 - i * 0.075), Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = "#f4e9dc";
      ctx.fillRect(0, base, W, H - base);
      ctx.fillStyle = "#c45d3c";
      ctx.beginPath();
      ctx.arc(cx + S * 0.3, H * 0.2, S * 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "coastal": {
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      sky.addColorStop(0, "#9ec3d8");
      sky.addColorStop(1, "#e6eef0");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.55);
      const sea = ctx.createLinearGradient(0, H * 0.55, 0, H * 0.78);
      sea.addColorStop(0, "#3f7c99");
      sea.addColorStop(1, "#8fc0c9");
      ctx.fillStyle = sea;
      ctx.fillRect(0, H * 0.55, W, H * 0.23);
      ctx.fillStyle = "#e9dcc3";
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H * 0.8);
      ctx.quadraticCurveTo(W * 0.5, H * 0.74, W, H * 0.82);
      ctx.lineTo(W, H);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = S * 0.006;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.79);
      ctx.quadraticCurveTo(W * 0.5, H * 0.73, W, H * 0.81);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 3; i++) {
        const x = W * (0.2 + rand() * 0.6);
        const y = H * (0.12 + rand() * 0.2);
        ctx.beginPath();
        ctx.ellipse(x, y, S * 0.1, S * 0.03, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // a small sail on the horizon
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(W * 0.62, H * 0.55);
      ctx.lineTo(W * 0.66, H * 0.47);
      ctx.lineTo(W * 0.66, H * 0.55);
      ctx.fill();
      break;
    }
    case "brushwork": {
      ctx.fillStyle = "#f5f3ef";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#151515";
      for (let i = 0; i < 4; i++) {
        const y = H * (0.2 + i * 0.2);
        ctx.globalAlpha = 0.85 - i * 0.12;
        ctx.beginPath();
        ctx.moveTo(W * 0.12, y);
        for (let x = 0.12; x <= 0.88; x += 0.04) ctx.lineTo(W * x, y - S * (0.02 + rand() * 0.035));
        for (let x = 0.88; x >= 0.12; x -= 0.04) ctx.lineTo(W * x, y + S * (0.02 + rand() * 0.035));
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
  }
  return canvas;
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rand: () => number) {
  const n = 7;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.7 + rand() * 0.5);
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
  });
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(x0, y0, mx, my);
  }
  const [x0, y0] = pts[0];
  const [x1, y1] = pts[1];
  ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  ctx.fill();
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2 + angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.35, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.35, 0, 0);
  ctx.fill();
  ctx.restore();
}
