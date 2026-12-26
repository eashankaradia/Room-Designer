"use client";

/** Where the window with the chart is on the desktop, as shares of its width and height from the top left; its top bar isn't part of it. */
export const CHART = { x: 0.56, y: 0.15 + 24 / 576, w: 0.39, h: 0.56 - 24 / 576 };

/** That window's inside at second `t`: bars going slowly up and down and a line running along above them. */
export function drawChart(c: HTMLCanvasElement, t: number) {
  const { width: W, height: H } = c;
  const x = c.getContext("2d")!;
  x.fillStyle = "#1f2530";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#dfe6ee";
  x.fillRect(W * 0.08, H * 0.07, W * 0.34, H * 0.035);
  BARS.forEach((n, i) => {
    const h = H * 0.6 * Math.min(1, n + 0.12 * Math.sin(t * 0.9 + i * 1.7));
    x.fillStyle = i === 5 ? "#f0a25a" : "#4f9bd0";
    x.fillRect(W * (0.08 + i * 0.123), H * 0.92 - h, W * 0.08, h);
  });
  x.strokeStyle = "#8fe0b0";
  x.lineWidth = Math.max(1.5, H * 0.018);
  x.beginPath();
  for (let i = 0; i <= 40; i++) x.lineTo(W * (0.08 + i * 0.0205), H * (0.24 + 0.05 * Math.sin(i * 0.45 + t * 1.6) + 0.025 * Math.sin(i * 1.3 + t * 2.3)));
  x.stroke();
}
const BARS = [0.35, 0.52, 0.44, 0.7, 0.6, 0.86, 0.78];

/**
 * What a switched-on computer shows: a desktop with a wallpaper, a page of
 * writing and a chart in two windows, and a bar of icons along the bottom.
 * Drawn on a canvas; no real system's look or branding.
 */
export function drawDesktop(c: HTMLCanvasElement, W: number, H: number) {
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  // wallpaper: hills at first light
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#3d6c9c");
  sky.addColorStop(0.55, "#9fb9cf");
  sky.addColorStop(0.8, "#f0cfae");
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  ["#6d8ba6", "#4a6a86", "#2d4a62"].forEach((color, i) => {
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(0, H);
    for (let u = 0; u <= W; u += W / 40) x.lineTo(u, H * (0.62 + i * 0.11) + Math.sin((u / W) * (7 + i * 3) + i * 2) * H * 0.06 + Math.sin((u / W) * 17 + i) * H * 0.02);
    x.lineTo(W, H);
    x.fill();
  });
  const s = H / 576;
  const pane = (l: number, t: number, w: number, h: number, face: string, bar: string) => {
    x.fillStyle = "rgba(0,0,0,0.25)";
    x.fillRect(l + 5 * s, t + 8 * s, w, h);
    x.fillStyle = face;
    x.fillRect(l, t, w, h);
    x.fillStyle = bar;
    x.fillRect(l, t, w, 24 * s);
    ["#e2685c", "#e8b84c", "#69b56c"].forEach((color, i) => {
      x.fillStyle = color;
      x.beginPath();
      x.arc(l + (14 + i * 16) * s, t + 12 * s, 4.6 * s, 0, Math.PI * 2);
      x.fill();
    });
  };
  const line = (l: number, t: number, w: number, color: string, h = 6) => {
    x.fillStyle = color;
    x.fillRect(l, t, w, h * s);
  };
  // a page being written
  const [al, at, aw, ah] = [W * 0.05, H * 0.08, W * 0.46, H * 0.74];
  pane(al, at, aw, ah, "#fbfaf7", "#e4e1da");
  line(al + aw * 0.12, at + 52 * s, aw * 0.5, "#2c2f33", 13);
  const lengths = [0.76, 0.72, 0.75, 0.4, 0, 0.74, 0.7, 0.76, 0.73, 0.3, 0, 0.75, 0.71, 0.55];
  lengths.forEach((n, i) => n && line(al + aw * 0.12, at + (88 + i * 21) * s, aw * n, "#a9acb0"));
  // a dark window with a chart
  const [bl, bt, bw, bh] = [W * 0.56, H * 0.15, W * 0.39, H * 0.56];
  pane(bl, bt, bw, bh, "#1f2530", "#2c3442");
  line(bl + bw * 0.08, bt + 44 * s, bw * 0.34, "#dfe6ee", 9);
  BARS.forEach((n, i) => {
    x.fillStyle = i === 5 ? "#f0a25a" : "#4f9bd0";
    x.fillRect(bl + bw * (0.08 + i * 0.123), bt + bh * 0.9 - bh * 0.62 * n, bw * 0.08, bh * 0.62 * n);
  });
  // the bar along the bottom
  const [dw, dh] = [330 * s, 40 * s];
  x.fillStyle = "rgba(245,246,248,0.8)";
  x.beginPath();
  x.roundRect((W - dw) / 2, H - dh - 8 * s, dw, dh, 10 * s);
  x.fill();
  ["#4f8fd6", "#e2685c", "#69b56c", "#e8b84c", "#8a6fc4", "#3b4450", "#3fb0a8"].forEach((color, i) => {
    x.fillStyle = color;
    x.beginPath();
    x.roundRect((W - dw) / 2 + (13 + i * 45) * s, H - dh - 1 * s, 26 * s, 26 * s, 6 * s);
    x.fill();
  });
  return c;
}
