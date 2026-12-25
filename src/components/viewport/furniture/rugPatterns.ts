import type { RugPattern } from "@/lib/types";

/** Rug patterns drawn in the second colour over the rug's ground. `cm` turns centimetres into canvas pixels. */
export function drawRugPattern(ctx: CanvasRenderingContext2D, pattern: RugPattern, accent: string, w: number, h: number, cm: (v: number) => number) {
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;
  // whole repeats across the rug, so a pattern never ends part-way through
  const fit = (span: number, size: number) => span / Math.max(1, Math.round(span / cm(size)));
  if (pattern === "check") {
    const sx = fit(w, 40);
    const sy = fit(h, 40);
    ctx.globalAlpha = 0.45;
    for (let x = 0; x < w - 1; x += sx) ctx.fillRect(x, 0, sx / 2, h);
    for (let y = 0; y < h - 1; y += sy) ctx.fillRect(0, y, w, sy / 2);
  } else if (pattern === "chevron") {
    const sx = fit(w, 36);
    const sy = fit(h, 26);
    ctx.lineWidth = sy * 0.32;
    ctx.lineJoin = "miter";
    for (let y = -sy; y < h + sy * 2; y += sy) {
      ctx.beginPath();
      for (let x = 0, up = 0; x <= w + 1; x += sx / 2, up ^= 1) ctx[x === 0 ? "moveTo" : "lineTo"](x, y + (up ? -sx / 4 : sx / 4));
      ctx.stroke();
    }
  } else if (pattern === "trellis") {
    const sx = fit(w, 34);
    const sy = fit(h, 46);
    ctx.lineWidth = cm(1.4);
    for (let x = 0; x < w - 1; x += sx)
      for (let y = 0; y < h - 1; y += sy)
        for (const [ox, oy] of [[0, 0], [sx / 2, sy / 2]]) {
          // an ogee: two S-curves meeting at the top and bottom
          const cx = x + ox + sx / 2;
          const top = y + oy;
          ctx.beginPath();
          for (const s of [-1, 1]) {
            ctx.moveTo(cx, top);
            ctx.bezierCurveTo(cx, top + sy * 0.25, cx + (s * sx) / 2, top + sy * 0.25, cx + (s * sx) / 2, top + sy / 2);
            ctx.bezierCurveTo(cx + (s * sx) / 2, top + sy * 0.75, cx, top + sy * 0.75, cx, top + sy);
          }
          ctx.stroke();
        }
  } else if (pattern === "dots") {
    const sx = fit(w, 22);
    const sy = fit(h, 22);
    for (let j = 0, y = sy / 2; y < h; y += sy, j++)
      for (let x = j % 2 ? sx : sx / 2; x < w; x += sx) {
        ctx.beginPath();
        ctx.arc(x, y, cm(2.6), 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (pattern === "fade") {
    const g = ctx.createLinearGradient(0, 0, w >= h ? w : 0, w >= h ? 0 : h);
    g.addColorStop(0, `${accent}00`);
    g.addColorStop(1, accent);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (pattern === "medallion") {
    const edge = Math.min(cm(24), w * 0.14, h * 0.14);
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = edge * 0.62;
    ctx.strokeRect(edge * 0.55, edge * 0.55, w - edge * 1.1, h - edge * 1.1);
    ctx.lineWidth = cm(1);
    ctx.strokeRect(edge * 1.25, edge * 1.25, w - edge * 2.5, h - edge * 2.5);
    // rings of petals round the middle, and a quarter of one in each corner
    const flower = (cx: number, cy: number, rx: number, ry: number) => {
      [1, 0.72, 0.42].forEach((f, ring) => {
        const n = 16 - ring * 4;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ctx.save();
          ctx.translate(cx + Math.cos(a) * rx * f * 0.8, cy + Math.sin(a) * ry * f * 0.8);
          ctx.rotate(Math.atan2(Math.sin(a) * ry, Math.cos(a) * rx));
          ctx.beginPath();
          ctx.ellipse(0, 0, Math.min(rx, ry) * 0.15 * (f + 0.2), Math.min(rx, ry) * 0.07 * (f + 0.4), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * f, ry * f, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
    };
    const iw = w / 2 - edge * 1.4;
    const ih = h / 2 - edge * 1.4;
    ctx.save();
    ctx.beginPath();
    ctx.rect(edge * 1.4, edge * 1.4, 2 * iw, 2 * ih);
    ctx.clip();
    flower(w / 2, h / 2, iw * 0.72, ih * 0.72);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) flower(w / 2 + sx * iw, h / 2 + sy * ih, iw * 0.36, ih * 0.36);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** A strip of tassels hanging down from the top edge, white on nothing, that repeats sideways. */
export function drawFringe(canvas: HTMLCanvasElement) {
  const n = 12;
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  const step = canvas.width / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(x - 5, 0);
    ctx.lineTo(x + 5, 0);
    ctx.lineTo(x + step * 0.36, 90 - (i % 3) * 5);
    ctx.lineTo(x - step * 0.36, 92 - ((i + 1) % 3) * 5);
    ctx.fill();
    ctx.fillStyle = "#b9b9b9";
    ctx.fillRect(x - 6, 14, 12, 5);
    for (const s of [-0.18, 0, 0.18]) ctx.fillRect(x + s * step, 26, 1.5, 60);
  }
  return canvas;
}
