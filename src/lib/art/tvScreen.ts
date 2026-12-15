"use client";

/**
 * A switched-on TV's holding screen: a streaming app's home menu (dark
 * background, a featured show across the top, rows of posters), drawn on a
 * canvas. Original artwork and made-up titles, no real service's branding.
 */
export function drawStreamingMenu(c: HTMLCanvasElement) {
  const W = (c.width = 1024);
  const H = (c.height = 576);
  const ctx = c.getContext("2d")!;
  const rand = seeded(7);

  ctx.fillStyle = "#121212";
  ctx.fillRect(0, 0, W, H);

  // featured show: a moody coastal sunset filling the top of the screen
  const heroH = 330;
  const sky = ctx.createLinearGradient(0, 0, 0, heroH);
  sky.addColorStop(0, "#1d2b4a");
  sky.addColorStop(0.45, "#b0503a");
  sky.addColorStop(0.7, "#f0a25a");
  sky.addColorStop(1, "#2a1a1a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, heroH);
  ctx.fillStyle = "rgba(255,214,150,0.95)";
  ctx.beginPath();
  ctx.arc(720, 190, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1418";
  ctx.beginPath();
  ctx.moveTo(380, heroH);
  ctx.lineTo(560, 170);
  ctx.lineTo(640, 230);
  ctx.lineTo(760, 150);
  ctx.lineTo(1024, 240);
  ctx.lineTo(1024, heroH);
  ctx.fill();
  // a lone figure on the ridge
  ctx.fillRect(598, 186, 6, 22);
  ctx.beginPath();
  ctx.arc(601, 181, 5, 0, Math.PI * 2);
  ctx.fill();
  // fade the left side and the bottom into the background so the text reads
  const left = ctx.createLinearGradient(0, 0, 560, 0);
  left.addColorStop(0, "rgba(18,18,18,0.95)");
  left.addColorStop(1, "rgba(18,18,18,0)");
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, 560, heroH);
  const bottom = ctx.createLinearGradient(0, heroH - 90, 0, heroH);
  bottom.addColorStop(0, "rgba(18,18,18,0)");
  bottom.addColorStop(1, "rgba(18,18,18,1)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, heroH - 90, W, 90);

  // top bar: wordmark, menu, search and profile
  const top = ctx.createLinearGradient(0, 0, 0, 60);
  top.addColorStop(0, "rgba(0,0,0,0.7)");
  top.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 60);
  ctx.fillStyle = "#e50914";
  ctx.font = "900 30px Arial Black, Arial, sans-serif";
  ctx.fillText("STREAMR", 36, 42);
  ctx.font = "500 15px Arial, sans-serif";
  const menu = ["Home", "TV Shows", "Films", "New & Popular", "My List"];
  let x = 220;
  menu.forEach((m, i) => {
    ctx.fillStyle = i === 0 ? "#ffffff" : "#c8c8c8";
    ctx.font = (i === 0 ? "700 " : "400 ") + "15px Arial, sans-serif";
    ctx.fillText(m, x, 38);
    x += ctx.measureText(m).width + 26;
  });
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(900, 31, 8, 0, Math.PI * 2);
  ctx.moveTo(906, 37);
  ctx.lineTo(913, 44);
  ctx.stroke();
  ctx.fillStyle = "#3f8fd6";
  roundRect(ctx, 945, 18, 28, 28, 4);
  ctx.fill();

  // the featured show's title, blurb and buttons
  ctx.fillStyle = "#e50914";
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText("S E R I E S", 40, 120);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 54px Georgia, serif";
  ctx.fillText("THE LONG", 38, 175);
  ctx.fillText("COAST", 38, 228);
  ctx.fillStyle = "#e6e6e6";
  ctx.font = "400 15px Arial, sans-serif";
  ctx.fillText("A lighthouse keeper finds a map that", 40, 258);
  ctx.fillText("leads somewhere it shouldn't.", 40, 278);
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 40, 292, 104, 36, 5);
  ctx.fill();
  ctx.fillStyle = "#111111";
  ctx.beginPath();
  ctx.moveTo(58, 301);
  ctx.lineTo(74, 310);
  ctx.lineTo(58, 319);
  ctx.fill();
  ctx.font = "700 16px Arial, sans-serif";
  ctx.fillText("Play", 84, 316);
  ctx.fillStyle = "rgba(120,120,120,0.75)";
  roundRect(ctx, 156, 292, 138, 36, 5);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(176, 310, 9, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillRect(175, 308, 2, 7);
  ctx.fillRect(175, 304, 2, 2);
  ctx.fillText("More info", 194, 316);

  // rows of posters
  const rows = [
    { title: "Continue watching", y: 360, progress: true },
    { title: "Trending now", y: 468, progress: false },
  ];
  const palettes = [
    ["#2d3a6b", "#e07a5f"],
    ["#1b4332", "#95d5b2"],
    ["#3d0c11", "#d00000"],
    ["#22223b", "#c9ada7"],
    ["#003049", "#fcbf49"],
    ["#432818", "#ffe6a7"],
    ["#10002b", "#c77dff"],
    ["#283618", "#dda15e"],
  ];
  const tileW = 172;
  const tileH = 92;
  for (const row of rows) {
    ctx.fillStyle = "#e5e5e5";
    ctx.font = "700 16px Arial, sans-serif";
    ctx.fillText(row.title, 40, row.y - 8);
    for (let i = 0; i < 6; i++) {
      const tx = 40 + i * (tileW + 8);
      const [a, b] = palettes[Math.floor(rand() * palettes.length)];
      ctx.save();
      roundRect(ctx, tx, row.y, tileW, tileH, 4);
      ctx.clip();
      const g = ctx.createLinearGradient(tx, row.y, tx + tileW, row.y + tileH);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.fillRect(tx, row.y, tileW, tileH);
      // simple poster artwork: a big shape and a short title
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.arc(tx + 30 + rand() * 110, row.y + 20 + rand() * 50, 18 + rand() * 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(tx, row.y + tileH - 30, tileW, 30);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 13px Arial, sans-serif";
      ctx.fillText(TITLES[Math.floor(rand() * TITLES.length)], tx + 10, row.y + tileH - 11);
      if (i === 0 && !row.progress) {
        ctx.fillStyle = "#e50914";
        ctx.fillRect(tx, row.y, 26, 18);
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 11px Arial, sans-serif";
        ctx.fillText("TOP", tx + 3, row.y + 13);
      }
      ctx.restore();
      if (row.progress) {
        ctx.fillStyle = "#4d4d4d";
        ctx.fillRect(tx + 8, row.y + tileH + 6, tileW - 16, 3);
        ctx.fillStyle = "#e50914";
        ctx.fillRect(tx + 8, row.y + tileH + 6, (tileW - 16) * (0.2 + rand() * 0.7), 3);
      }
    }
  }
  return c;
}

const TITLES = ["NIGHT SHIFT", "HOLLOW BAY", "PAPER CROWNS", "THE ORCHARD", "SIGNAL", "LOW TIDE", "GLASSHOUSE", "NORTHBOUND", "KIN", "SALT & IRON", "THE QUIET", "AFTERGLOW"];

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
