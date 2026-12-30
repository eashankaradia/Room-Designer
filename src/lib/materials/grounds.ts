import type { FloorMaterialDef } from "./floors";
import { mulberry32 } from "./patterns";
import { finishDef, layTile, layingOf, type LaidAs, type LayUnit } from "../garden/laying";
import type { FloorMaterialId } from "../types";

/**
 * Ground for gardens, drawn like the indoor floors: seamless, at real size.
 * To add one: its id in FloorMaterialId (types.ts) and an entry here. It is then
 * offered for the garden's ground and for patios, paths and decks.
 */

type Hsl = [number, number, number];
const css = ([h, s, l]: Hsl, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;
const vary = (rand: () => number, [h, s, l]: Hsl, dh: number, ds: number, dl: number): Hsl => [h + (rand() - 0.5) * dh, s + (rand() - 0.5) * ds, l + (rand() - 0.5) * dl];

/** Draw at every wrap that touches the tile, so shapes over an edge carry on at the other side. */
function wrapped(ctx: CanvasRenderingContext2D, size: number, x: number, y: number, r: number, draw: () => void) {
  for (const dx of [-size, 0, size])
    for (const dy of [-size, 0, size]) {
      if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue;
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw();
      ctx.restore();
    }
}

function blotches(ctx: CanvasRenderingContext2D, size: number, rand: () => number, n: number, r0: number, r1: number, colors: Hsl[], alpha: number) {
  for (let i = 0; i < n; i++) {
    const r = r0 + rand() * (r1 - r0);
    const c = colors[Math.floor(rand() * colors.length)];
    wrapped(ctx, size, rand() * size, rand() * size, r, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, css(c, alpha));
      g.addColorStop(1, css(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }
}

/** Short strokes seen from above: grass blades. */
function grass(base: Hsl, seed: number, blades: number, lenCm: number, spread: [number, number, number], extra?: (ctx: CanvasRenderingContext2D, size: number, ppc: number, rand: () => number) => void) {
  return (ctx: CanvasRenderingContext2D, size: number, ppc: number) => {
    const rand = mulberry32(seed);
    ctx.fillStyle = css([base[0], base[1], base[2] - 9]);
    ctx.fillRect(0, 0, size, size);
    blotches(ctx, size, rand, 60, size * 0.05, size * 0.16, [[base[0] - 8, base[1], base[2] + 4], [base[0] + 8, base[1], base[2] - 8]], 0.3);
    ctx.lineCap = "round";
    for (let i = 0; i < blades; i++) {
      const c = vary(rand, [base[0], base[1], base[2] + (i / blades) * 7], ...spread);
      const a = rand() * Math.PI * 2;
      const len = lenCm * ppc * (0.5 + rand());
      const x = rand() * size;
      const y = rand() * size;
      wrapped(ctx, size, x, y, len, () => {
        ctx.strokeStyle = css(c, 0.85);
        ctx.lineWidth = Math.max(0.8, 0.28 * ppc * (0.6 + rand() * 0.6));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5, Math.cos(a + 0.5) * len, Math.sin(a + 0.5) * len);
        ctx.stroke();
      });
    }
    extra?.(ctx, size, ppc, rand);
  };
}

function daisies(ctx: CanvasRenderingContext2D, size: number, ppc: number, rand: () => number) {
  for (let i = 0; i < 70; i++) {
    const r = ppc * (0.7 + rand() * 0.5);
    const yellow = rand() < 0.3;
    wrapped(ctx, size, rand() * size, rand() * size, r * 2, () => {
      ctx.fillStyle = yellow ? "#e8c53a" : "#f4f2ea";
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(Math.cos((k * Math.PI) / 3) * r * 0.6, Math.sin((k * Math.PI) / 3) * r * 0.6, r * 0.45, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = "#d9a92c";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, 7);
      ctx.fill();
    });
  }
}

/** One slab: its own shade, soft mottling, a worn edge. */
function slab(ctx: CanvasRenderingContext2D, rand: () => number, x: number, y: number, w: number, h: number, base: Hsl, rough: number, ppc: number) {
  const c = vary(rand, base, 8, 8, 10);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = css(c);
  ctx.fillRect(x, y, w, h);
  const n = Math.round((w * h) / (ppc * ppc) / 14);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = css(vary(rand, c, 14, 10, 16 * rough), 0.16);
    ctx.beginPath();
    ctx.ellipse(x + rand() * w, y + rand() * h, ppc * (0.5 + rand() * 4), ppc * (0.4 + rand() * 1.8), rand() * 3, 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = css([c[0], c[1], c[2] - 16], 0.5);
  ctx.lineWidth = ppc * 0.5;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = css([c[0], c[1], c[2] + 12], 0.35);
  ctx.lineWidth = ppc * 0.3;
  ctx.strokeRect(x + ppc * 0.5, y + ppc * 0.5, w - ppc, h - ppc);
  ctx.restore();
}

/** Mixed sizes laid in a repeating pattern, as sandstone packs are (90 x 60, 60 x 60, 60 x 30, 30 x 30). */
function mixedPaving(base: Hsl, seed: number, joint: string) {
  // 180 x 180 cm in 30 cm units: x, y, w, h
  const LAY = [[0, 0, 3, 2], [3, 0, 2, 2], [5, 0, 1, 2], [0, 2, 2, 2], [2, 2, 1, 1], [2, 3, 1, 1], [3, 2, 3, 2], [0, 4, 1, 2], [1, 4, 3, 2], [4, 4, 2, 1], [4, 5, 2, 1]];
  return (ctx: CanvasRenderingContext2D, size: number, ppc: number) => {
    const rand = mulberry32(seed);
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, size, size);
    const u = 30 * ppc;
    const j = 1.1 * ppc;
    for (let rx = 0; rx < Math.round(size / (6 * u)); rx++)
      for (let ry = 0; ry < Math.round(size / (6 * u)); ry++)
        for (const [x, y, w, h] of LAY) slab(ctx, rand, (rx * 6 + x) * u + j / 2, (ry * 6 + y) * u + j / 2, w * u - j, h * u - j, base, 1, ppc);
  };
}

function regularPaving(base: Hsl, seed: number, wCm: number, hCm: number, joint: string, jointCm: number, rough: number) {
  return (ctx: CanvasRenderingContext2D, size: number, ppc: number) => {
    const rand = mulberry32(seed);
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, size, size);
    const w = wCm * ppc;
    const h = hCm * ppc;
    const j = jointCm * ppc;
    for (let r = 0; r < Math.round(size / h); r++)
      for (let c = -1; c <= Math.round(size / w); c++) {
        const seedHere = Math.floor(((c + Math.round(size / w)) % Math.round(size / w)) * 97 + r * 131 + seed);
        slab(ctx, mulberry32(seedHere), c * w + (r % 2 ? w / 2 : 0) + j / 2, r * h + j / 2, w - j, h - j, base, rough, ppc);
      }
    void rand;
  };
}

/** Deck boards across the tile, grooved, with a dark gap between them and screws at the joists. */
function decking(base: Hsl, seed: number, boardCm: number, composite: boolean) {
  return (ctx: CanvasRenderingContext2D, size: number, ppc: number) => {
    const rand = mulberry32(seed);
    const bh = boardCm * ppc;
    const n = Math.round(size / bh);
    for (let i = 0; i < n; i++) {
      const y = i * bh;
      const c = vary(rand, base, composite ? 2 : 6, composite ? 3 : 8, composite ? 4 : 10);
      ctx.fillStyle = css(c);
      ctx.fillRect(0, y, size, bh);
      // grain, wavy but periodic across the tile
      for (let k = 0; k < (composite ? 14 : 26); k++) {
        const gy = y + rand() * bh;
        const amp = rand() * ppc * 0.35;
        const f = 1 + Math.floor(rand() * 4);
        const ph = rand() * 7;
        ctx.strokeStyle = css([c[0], c[1], c[2] + (rand() < 0.6 ? -13 : 9)], 0.16 + rand() * 0.18);
        ctx.lineWidth = Math.max(0.6, rand() * ppc * 0.22);
        ctx.beginPath();
        for (let t = 0; t <= 48; t++) ctx.lineTo((t / 48) * size, gy + Math.sin((t / 48) * Math.PI * 2 * f + ph) * amp);
        ctx.stroke();
      }
      if (!composite)
        for (let k = 0; k < 2; k++) {
          const kx = rand() * size;
          ctx.fillStyle = css([c[0], c[1], c[2] - 22], 0.55);
          ctx.beginPath();
          ctx.ellipse(kx, y + bh * (0.25 + rand() * 0.5), ppc * 1.1, ppc * 0.55, 0, 0, 7);
          ctx.fill();
        }
      // grooves
      const grooves = composite ? 3 : 7;
      for (let g = 1; g < grooves; g++) {
        ctx.fillStyle = css([c[0], c[1], c[2] - 16], composite ? 0.2 : 0.4);
        ctx.fillRect(0, y + (g * bh) / grooves, size, Math.max(0.8, ppc * 0.18));
      }
      ctx.fillStyle = "rgba(18, 13, 9, 0.92)";
      ctx.fillRect(0, y, size, Math.max(1, ppc * 0.55));
      ctx.fillStyle = css([c[0], c[1], c[2] + 14], 0.35);
      ctx.fillRect(0, y + ppc * 0.55, size, Math.max(0.8, ppc * 0.2));
      if (!composite)
        for (let sx = 0; sx < size; sx += 50 * ppc)
          for (const f of [0.28, 0.76]) {
            ctx.fillStyle = "rgba(60,56,50,0.8)";
            ctx.beginPath();
            ctx.arc(sx + ppc, y + bh * f, ppc * 0.32, 0, 7);
            ctx.fill();
          }
    }
  };
}

/** Loose pieces lying on each other, each with a lit top and a shadow under it. */
function loose(base: Hsl[], under: Hsl, seed: number, count: number, sizeCm: [number, number], flat: number, spread: [number, number, number]) {
  return (ctx: CanvasRenderingContext2D, size: number, ppc: number) => {
    const rand = mulberry32(seed);
    ctx.fillStyle = css(under);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i++) {
      const c = vary(rand, base[Math.floor(rand() * base.length)], ...spread);
      const depth = 0.55 + 0.45 * (i / count);
      const a = ppc * (sizeCm[0] + rand() * (sizeCm[1] - sizeCm[0]));
      const b = a * (flat + rand() * (1 - flat) * 0.6);
      const rot = rand() * 7;
      const pts = Array.from({ length: 7 }, (_, k) => {
        const t = (k / 7) * Math.PI * 2;
        const j = 0.8 + rand() * 0.35;
        return [Math.cos(t) * a * j, Math.sin(t) * b * j] as const;
      });
      wrapped(ctx, size, rand() * size, rand() * size, a * 1.6, () => {
        const shape = () => {
          ctx.beginPath();
          pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
        };
        ctx.save();
        ctx.translate(ppc * 0.15, ppc * 0.22);
        ctx.rotate(rot);
        shape();
        ctx.fillStyle = "rgba(15,11,8,0.4)";
        ctx.fill();
        ctx.restore();
        ctx.rotate(rot);
        shape();
        ctx.fillStyle = css([c[0], c[1], c[2] * depth]);
        ctx.fill();
        ctx.scale(0.6, 0.6);
        shape();
        ctx.fillStyle = css([c[0], c[1], Math.min(96, c[2] * depth + 7)], 0.5);
        ctx.fill();
      });
    }
  };
}

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l * 100];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100];
}

/** One slab, block or board of a laid pattern, at (0, 0) of the canvas. */
function layUnit(ctx: CanvasRenderingContext2D, u: LayUnit, l: LaidAs, base: Hsl, rand: () => number, ppc: number) {
  const deck = l.kind === "deck";
  const c = vary(rand, base, 8 * l.vary, 8 * l.vary, (deck ? 9 : 11) * l.vary);
  const xs = u.pts.map((p) => p.x);
  const zs = u.pts.map((p) => p.z);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const [w, d] = [Math.max(...xs) - x0, Math.max(...zs) - z0];
  const [mx, mz] = [x0 + w / 2, z0 + d / 2];
  const j = l.jointCm / 2;
  // drawn in by half the joint all round
  const path = () => {
    ctx.beginPath();
    if (u.pts.length === 4 && l.pattern !== "random") ctx.rect((x0 + j) * ppc, (z0 + j) * ppc, (w - 2 * j) * ppc, (d - 2 * j) * ppc);
    else {
      u.pts.forEach((p, i) => {
        const k = Math.max(0.5, 1 - (j * 2.4) / Math.max(1, Math.min(w, d)));
        const [x, z] = [(mx + (p.x - mx) * k) * ppc, (mz + (p.z - mz) * k) * ppc];
        if (i) ctx.lineTo(x, z);
        else ctx.moveTo(x, z);
      });
      ctx.closePath();
    }
  };
  ctx.save();
  path();
  ctx.fillStyle = css(c);
  ctx.fill();
  ctx.clip();
  if (deck) {
    // grain along the board
    const [len, wide] = u.upright ? [d, w] : [w, d];
    const line = (off: number, colour: string, width: number, amp: number, f: number, ph: number) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(0.6, width * ppc);
      ctx.beginPath();
      for (let t = 0; t <= 24; t++) {
        const a = (t / 24) * len;
        const b = off + Math.sin((t / 24) * Math.PI * 2 * f + ph) * amp;
        ctx.lineTo((u.upright ? x0 + b : x0 + a) * ppc, (u.upright ? z0 + a : z0 + b) * ppc);
      }
      ctx.stroke();
    };
    const n = Math.round(wide * (l.vary > 0.5 ? 2 : 1));
    for (let i = 0; i < n; i++) line(rand() * wide, css([c[0], c[1], c[2] + (rand() < 0.6 ? -13 : 9)], 0.14 + rand() * 0.2), rand() * 0.22, rand() * 0.35, 1 + rand() * 3, rand() * 7);
    if (l.finish === "grooved") for (let g = 1; g < 7; g++) line((g * wide) / 7, css([c[0], c[1], c[2] - 18], 0.55), 0.2, 0, 0, 0);
    if (l.vary > 0.5)
      for (const a of [2, len - 2])
        for (const f of [0.26, 0.74]) {
          ctx.fillStyle = "rgba(60,56,50,0.8)";
          ctx.beginPath();
          ctx.arc((u.upright ? x0 + wide * f : x0 + a) * ppc, (u.upright ? z0 + a : z0 + wide * f) * ppc, ppc * 0.32, 0, 7);
          ctx.fill();
        }
  } else {
    const rough = l.finish === "riven" ? 1.5 : l.finish === "textured" ? 1 : 0.5;
    const n = Math.min(900, Math.round((w * d) / 12));
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = css(vary(rand, c, 14, 10, 15 * rough), 0.15);
      ctx.beginPath();
      ctx.ellipse((x0 + rand() * w) * ppc, (z0 + rand() * d) * ppc, ppc * (0.4 + rand() * Math.min(4, w / 6)), ppc * (0.3 + rand() * 1.6), rand() * 3, 0, 7);
      ctx.fill();
    }
  }
  // a worn edge, dark outside and light just in
  path();
  ctx.strokeStyle = css([c[0], c[1], c[2] - 17], 0.55);
  ctx.lineWidth = ppc * 0.5;
  ctx.stroke();
  ctx.restore();
}

/** Draw a laid material as it has been chosen: `w` x `h` pixels cover exactly one repeat of its pattern. */
export function drawLaid(ctx: CanvasRenderingContext2D, w: number, h: number, l: LaidAs) {
  const tile = layTile(l);
  const base = hexToHsl(l.color);
  ctx.save();
  ctx.scale(w / (tile.wCm * 10), h / (tile.dCm * 10));
  const ppc = 10;
  ctx.fillStyle = l.jointColor;
  ctx.fillRect(0, 0, tile.wCm * ppc, tile.dCm * ppc);
  tile.units.forEach((u, i) => {
    const [x0, x1] = [Math.min(...u.pts.map((p) => p.x)), Math.max(...u.pts.map((p) => p.x))];
    const [z0, z1] = [Math.min(...u.pts.map((p) => p.z)), Math.max(...u.pts.map((p) => p.z))];
    for (const dx of [-tile.wCm, 0, tile.wCm])
      for (const dz of [-tile.dCm, 0, tile.dCm]) {
        if (x1 + dx <= 0 || x0 + dx >= tile.wCm || z1 + dz <= 0 || z0 + dz >= tile.dCm) continue;
        ctx.save();
        ctx.translate(dx * ppc, dz * ppc);
        // the same unit looks the same wherever it comes in again
        layUnit(ctx, u, l, base, mulberry32(i * 131 + 17), ppc);
        ctx.restore();
      }
  });
  ctx.restore();
}

/** A laid material as it usually comes, for the floor list. */
const usual = (id: FloorMaterialId) => (ctx: CanvasRenderingContext2D, size: number) => drawLaid(ctx, size, size, layingOf(id)!);
const laid = (id: FloorMaterialId, name: string): FloorMaterialDef => {
  const l = layingOf(id)!;
  const t = layTile(l);
  return { id, name, group: "Garden", swatch: l.color, tileCm: t.wCm, tileDCm: t.dCm, roughness: finishDef(l.finish).roughness, draw: usual(id) };
};

const LAWN: Hsl = [84, 27, 41];

export const GROUND_MATERIALS: FloorMaterialDef[] = [
  { id: "lawn", name: "Lawn", group: "Garden", swatch: "#64803c", tileCm: 160, roughness: 0.95, draw: grass(LAWN, 71, 26000, 2.6, [22, 16, 15]) },
  { id: "meadow", name: "Lawn with wild flowers", group: "Garden", swatch: "#7c8d45", tileCm: 160, roughness: 0.95, draw: grass([78, 33, 42], 73, 22000, 4, [30, 18, 18], daisies) },
  { id: "artificial-grass", name: "Artificial grass", group: "Garden", swatch: "#558a3c", tileCm: 100, roughness: 0.85, draw: grass([98, 38, 38], 77, 26000, 1.9, [10, 10, 11]) },
  { id: "sandstone-paving", name: "Sandstone paving", group: "Garden", swatch: "#c2ab87", tileCm: 360, roughness: 0.88, draw: mixedPaving([36, 30, 64], 81, "hsl(36 14% 46%)") },
  { id: "porcelain-paving", name: "Porcelain paving", group: "Garden", swatch: "#b7b5b0", tileCm: 360, roughness: 0.55, draw: regularPaving([40, 4, 70], 83, 90, 60, "hsl(40 4% 42%)", 0.5, 0.45) },
  { id: "slate-paving", name: "Slate paving", group: "Garden", swatch: "#5c646a", tileCm: 360, roughness: 0.75, draw: regularPaving([208, 9, 37], 85, 90, 60, "hsl(210 5% 26%)", 0.9, 1) },
  { id: "block-paving", name: "Block paving", group: "Garden", swatch: "#8f6a58", tileCm: 160, roughness: 0.9, draw: regularPaving([16, 24, 45], 87, 20, 10, "hsl(24 12% 24%)", 0.4, 0.8) },
  { id: "deck-softwood", name: "Timber decking", group: "Garden", swatch: "#a5794f", tileCm: 240, roughness: 0.8, draw: decking([29, 38, 48], 91, 12, false) },
  { id: "deck-composite", name: "Composite decking", group: "Garden", swatch: "#6f6a66", tileCm: 240, roughness: 0.7, draw: decking([24, 5, 40], 93, 15, true) },
  { id: "gravel", name: "Gravel", group: "Garden", swatch: "#b0a694", tileCm: 100, roughness: 0.92, draw: loose([[36, 16, 66], [30, 12, 56], [40, 8, 76], [24, 22, 52]], [34, 12, 30], 95, 9000, [0.6, 1.25], 0.65, [10, 8, 14]) },
  { id: "bark", name: "Bark chippings", group: "Garden", swatch: "#6b4630", tileCm: 110, roughness: 0.96, draw: loose([[20, 38, 30], [24, 34, 38], [16, 34, 23]], [18, 34, 12], 97, 5200, [1.2, 3], 0.28, [8, 12, 12]) },
  { id: "soil", name: "Soil", group: "Garden", swatch: "#4b3628", tileCm: 120, roughness: 0.98, draw: loose([[24, 30, 21], [22, 26, 26], [26, 22, 17]], [24, 30, 13], 99, 9000, [0.35, 1.3], 0.7, [6, 8, 7]) },
  { id: "tarmac", name: "Tarmac", group: "Garden", swatch: "#55565a", tileCm: 100, roughness: 0.94, draw: loose([[220, 4, 34], [215, 3, 29], [30, 4, 40], [220, 3, 25]], [220, 5, 19], 101, 26000, [0.25, 0.7], 0.75, [10, 3, 8]) },
  { id: "resin-gravel", name: "Resin-bound gravel", group: "Garden", swatch: "#b89b74", tileCm: 90, roughness: 0.85, draw: loose([[34, 34, 60], [28, 30, 50], [40, 28, 70], [22, 24, 42]], [32, 26, 40], 103, 22000, [0.25, 0.6], 0.8, [8, 8, 10]) },
  { id: "brushed-concrete", name: "Concrete", group: "Garden", swatch: "#aeaba4", tileCm: 400, roughness: 0.92, draw: regularPaving([42, 5, 65], 105, 200, 200, "hsl(40 5% 40%)", 1, 0.5) },
  { id: "pavement", name: "Pavement slabs", group: "Garden", swatch: "#a8a59e", tileCm: 360, roughness: 0.93, draw: regularPaving([42, 5, 62], 107, 60, 60, "hsl(40 6% 36%)", 0.9, 0.7) },
  laid("limestone-paving", "Limestone paving"),
  laid("travertine-paving", "Travertine paving"),
  laid("natural-stone-paving", "Natural stone paving"),
  laid("brick-paving", "Brick paving"),
  laid("deck-oak", "Oak decking"),
  laid("deck-teak", "Teak decking"),
  laid("deck-cedar", "Cedar decking"),
  laid("deck-composite-dark", "Dark composite decking"),
  { id: "decorative-stone", name: "Decorative stone", group: "Garden", swatch: "#c9c3b6", tileCm: 120, roughness: 0.8, draw: loose([[40, 10, 78], [34, 8, 66], [30, 6, 58], [42, 12, 84]], [34, 10, 30], 109, 2600, [1.6, 3.2], 0.7, [10, 6, 12]) },
];
