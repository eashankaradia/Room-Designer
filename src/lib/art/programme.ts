import type { Vibe } from "../live/day";

/**
 * What's on TV while the day plays: little moving pictures, all made up here,
 * drawn on a canvas. Each says how bright it is, so the room can flicker with it.
 */
export type Programme = "cartoon" | "news" | "nature" | "football" | "film";

export function programmeAt(hour: number, vibe: Vibe): Programme {
  if (vibe === "film" && hour >= 18) return "film";
  if (hour < 10) return "cartoon";
  if (hour < 12) return "nature";
  if (hour < 14) return "news";
  if (hour < 16) return "nature";
  if (hour < 18) return "cartoon";
  if (hour === 18) return "news";
  if (hour === 19) return vibe === "cosy" ? "nature" : "football";
  return "film";
}

type Ctx = CanvasRenderingContext2D;
/** Steady made-up numbers, 0 to 1. */
const r = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const fill = (c: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};
const disc = (c: Ctx, colour: string, x: number, y: number, rx: number, ry = rx) => {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};
const fade = (c: Ctx, W: number, H: number, top: string, bottom: string) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
};
/** Hills or waves right across the picture. */
const ridge = (c: Ctx, W: number, H: number, colour: string, base: number, high: number, along: number, wave: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, base - high * (0.5 + 0.35 * Math.sin((x + along) / wave) + 0.15 * Math.sin((x + along) / (wave * 0.37))));
  c.lineTo(W, H);
  c.fill();
};

/** Draws the picture for second `t` and says how bright it is, 0 to 1. */
export function drawProgramme(c: Ctx, W: number, H: number, what: Programme, t: number): number {
  switch (what) {
    case "cartoon": {
      const scene = Math.floor(t / 9) % 3;
      fade(c, W, H, ["#6fd0f7", "#ffc36b", "#a78bf0"][scene], ["#d8f6ff", "#ffeab5", "#f3c9ff"][scene]);
      disc(c, "#fff4a8", W * 0.82, H * 0.2, H * 0.11);
      for (let i = 0; i < 4; i++) disc(c, "rgba(255,255,255,.9)", ((i * 130 - t * 14) % (W + 90) + W + 90) % (W + 90) - 45, H * (0.14 + 0.09 * (i % 3)), 32, 11);
      ridge(c, W, H, ["#7ccf5f", "#e88f4d", "#6bbf8a"][scene], H * 0.75, H * 0.2, t * 30, 60);
      ridge(c, W, H, ["#4eab43", "#cf6f36", "#459c6e"][scene], H * 0.92, H * 0.14, t * 60, 40);
      // two friends hopping along
      for (const [k, body, belly] of [[0, "#ff6f61", "#ffd2cc"], [1, "#4a7bf0", "#cfe0ff"]] as const) {
        const hop = Math.abs(Math.sin(t * 5 + k * 1.3));
        const x = W * (0.36 + 0.25 * k) + 10 * Math.sin(t * 1.3 + k);
        const y = H * 0.7 - hop * H * 0.16;
        const s = H * 0.13;
        disc(c, body, x - s * 0.6, y - s * 1.2, s * 0.24, s * 0.55);
        disc(c, body, x + s * 0.6, y - s * 1.2, s * 0.24, s * 0.55);
        disc(c, body, x, y, s * (1.06 - hop * 0.1), s * (0.95 + hop * 0.12));
        disc(c, belly, x, y + s * 0.35, s * 0.6, s * 0.45);
        for (const e of [-1, 1]) {
          disc(c, "#fff", x + e * s * 0.33, y - s * 0.22, s * 0.24);
          disc(c, "#222", x + e * s * 0.33 + s * 0.07, y - s * 0.2, s * 0.11);
        }
      }
      return 0.85;
    }
    case "news": {
      fade(c, W, H, "#123a63", "#0a1c33");
      for (let i = 0; i < 9; i++) fill(c, `rgba(120,180,230,${0.06 + 0.05 * Math.sin(t * 0.5 + i)})`, i * 48 - ((t * 6) % 48), 0, 22, H);
      // the picture beside the presenter
      const story = Math.floor(t / 7);
      fill(c, `hsl(${(story * 77) % 360} 45% 52%)`, W * 0.52, H * 0.12, W * 0.4, H * 0.46);
      ridge(c, W * 0.92, H * 0.58, "rgba(20,30,40,.0)", H * 0.5, 20, 0, 30);
      for (let i = 0; i < 6; i++) fill(c, "rgba(255,255,255,.5)", W * (0.55 + i * 0.058), H * (0.55 - 0.3 * r(story * 9 + i)), W * 0.035, H * 0.3 * r(story * 9 + i) + 3);
      const nod = 2 * Math.sin(t * 2.3);
      disc(c, "#2b2f3a", W * 0.27, H * 0.86, W * 0.14, H * 0.32);
      fill(c, "#f0f0f0", W * 0.255, H * 0.55, W * 0.03, H * 0.14);
      disc(c, "#c99272", W * 0.27, H * 0.4 + nod, H * 0.105, H * 0.14);
      disc(c, "#38241b", W * 0.27, H * 0.31 + nod, H * 0.12, H * 0.075);
      disc(c, "#7d3a34", W * 0.27, H * 0.465 + nod, H * 0.03, H * 0.008 + H * 0.012 * Math.abs(Math.sin(t * 9)));
      fill(c, "#0e4b86", 0, H * 0.76, W, H * 0.24);
      fill(c, "#c9302c", W * 0.05, H * 0.8, W * 0.2, H * 0.075);
      for (let i = 0; i < 9; i++) fill(c, "rgba(255,255,255,.85)", W * 0.28 + i * 26, H * 0.82, 8 + 14 * r(story + i), 5);
      for (let i = 0; i < 16; i++) fill(c, "rgba(255,255,255,.6)", ((i * 38 - t * 40) % (W + 40) + W + 40) % (W + 40) - 30, H * 0.92, 10 + 18 * r(i), 4);
      return 0.45;
    }
    case "nature": {
      const scene = Math.floor(t / 14) % 2;
      if (scene) {
        // under the sea
        fade(c, W, H, "#2aa5c9", "#04324f");
        for (let i = 0; i < 5; i++) {
          c.fillStyle = "rgba(220,250,255,.08)";
          c.beginPath();
          const x = W * (0.1 + 0.2 * i) + 12 * Math.sin(t * 0.4 + i);
          c.moveTo(x, 0);
          c.lineTo(x + 26, 0);
          c.lineTo(x + 90, H);
          c.lineTo(x + 10, H);
          c.fill();
        }
        for (let i = 0; i < 12; i++) {
          const way = i % 2 ? 1 : -1;
          const x = (((i * 71 + way * t * (18 + 16 * r(i))) % (W + 60)) + W + 60) % (W + 60) - 30;
          const y = H * (0.18 + 0.6 * r(i + 5)) + 5 * Math.sin(t * 2 + i);
          const s = 6 + 9 * r(i + 9);
          const colour = ["#ffb03b", "#ffe26a", "#ff7b54", "#9be7ff"][i % 4];
          disc(c, colour, x, y, s, s * 0.5);
          c.beginPath();
          c.moveTo(x - way * s * 0.8, y);
          c.lineTo(x - way * s * 1.6, y - s * 0.5);
          c.lineTo(x - way * s * 1.6, y + s * 0.5);
          c.fill();
        }
        ridge(c, W, H, "#0b4a4a", H, H * 0.14, 20 * Math.sin(t * 0.3), 26);
        return 0.5;
      }
      fade(c, W, H, "#f39a5c", "#ffe2a6");
      disc(c, "#fff1c9", W * 0.66, H * 0.42, H * 0.14);
      ridge(c, W, H, "#a5694f", H * 0.66, H * 0.24, t * 3, 90);
      ridge(c, W, H, "#6d4436", H * 0.8, H * 0.14, t * 7, 60);
      ridge(c, W, H, "#2e2019", H * 0.98, H * 0.12, t * 16, 34);
      for (let i = 0; i < 7; i++) {
        const x = (((i * 22 + t * 24) % (W + 80)) + W + 80) % (W + 80) - 40;
        const y = H * 0.25 + 9 * Math.abs(i - 3) + 4 * Math.sin(t + i);
        const f = 5 * Math.sin(t * 7 + i);
        c.strokeStyle = "#3a2620";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 7, y - f);
        c.lineTo(x, y);
        c.lineTo(x + 7, y - f);
        c.stroke();
      }
      return 0.75;
    }
    case "football": {
      const pan = 60 * Math.sin(t * 0.35);
      for (let i = -2; i < 12; i++) fill(c, i % 2 ? "#3f9a45" : "#48a94e", i * 44 + pan, 0, 44, H);
      fill(c, "#2a3246", 0, 0, W, H * 0.16);
      for (let i = 0; i < 70; i++) fill(c, `hsl(${r(i) * 360} 50% ${45 + 25 * r(i + 3)}%)`, r(i + 1) * W, r(i + 7) * H * 0.13 + Math.sin(t * 6 + i), 4, 4);
      c.strokeStyle = "rgba(255,255,255,.85)";
      c.lineWidth = 2;
      c.strokeRect(-W * 0.4 + pan * 1.5, H * 0.22, W * 1.9, H * 0.72);
      c.beginPath();
      c.moveTo(W / 2 + pan * 1.5, H * 0.22);
      c.lineTo(W / 2 + pan * 1.5, H * 0.94);
      c.stroke();
      c.beginPath();
      c.ellipse(W / 2 + pan * 1.5, H * 0.58, 44, 26, 0, 0, Math.PI * 2);
      c.stroke();
      const bx = W * (0.5 + 0.34 * Math.sin(t * 0.9)) + pan;
      const by = H * (0.58 + 0.24 * Math.sin(t * 1.37));
      for (let i = 0; i < 12; i++) {
        const own = { x: W * r(i + 20) + pan + 16 * Math.sin(t * 0.8 + i), y: H * (0.28 + 0.6 * r(i + 31)) + 9 * Math.sin(t * 1.1 + i * 2) };
        const pull = i < 4 ? 0.55 - i * 0.1 : 0.12;
        const x = own.x + (bx - own.x) * pull;
        const y = own.y + (by - own.y) * pull;
        const run = Math.sin(t * 11 + i);
        fill(c, "#efe6da", x - 3 + run * 2, y + 4, 2.5, 7);
        fill(c, "#efe6da", x + 1 - run * 2, y + 4, 2.5, 7);
        fill(c, i % 2 ? "#d8332f" : "#f5f5f5", x - 4, y - 6, 8, 10);
        disc(c, ["#c89070", "#8a5a3c", "#e2b79a"][i % 3], x, y - 9, 3.2);
      }
      disc(c, "#fff", bx, by - 4 * Math.abs(Math.sin(t * 4)), 3);
      fill(c, "rgba(10,20,40,.85)", 12, 10, 92, 16);
      fill(c, "#d8332f", 12, 10, 5, 16);
      for (const x of [26, 40, 60, 78]) fill(c, "#fff", x, 15, 9, 6);
      return 0.65;
    }
    case "film": {
      // one shot after another, some dark, some bright
      const shot = Math.floor(t / 5.5);
      const k = (t / 5.5) % 1;
      const kind = shot % 4;
      if (kind === 0) {
        // a city at night, driving
        fade(c, W, H, "#0c1230", "#3b2350");
        for (let i = 0; i < 14; i++) {
          const x = (((i * 34 - t * 20) % (W + 40)) + W + 40) % (W + 40) - 40;
          const h = H * (0.25 + 0.4 * r(i + shot));
          fill(c, "#070a18", x, H * 0.75 - h, 30, h);
          for (let j = 0; j < 8; j++) if (r(i * 9 + j) > 0.45) fill(c, "#ffd27a", x + 4 + (j % 3) * 8, H * 0.75 - h + 7 + Math.floor(j / 3) * 13, 4, 6);
        }
        fill(c, "#05060d", 0, H * 0.75, W, H * 0.25);
        for (let i = 0; i < 7; i++) disc(c, i % 2 ? "#ff5a4a" : "#fff0c0", (((i * 70 + (i % 2 ? 1 : -1) * t * 90) % W) + W) % W, H * 0.84, 5, 3);
      } else if (kind === 1) {
        // two people face to face by a fire
        fade(c, W, H, "#4d2413", "#1b0b08");
        const f = 0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7);
        disc(c, `rgba(255,150,50,${0.35 * f})`, W / 2, H * 0.95, W * 0.36 * f, H * 0.6 * f);
        disc(c, "#170b09", W * 0.2 - k * 8, H, W * 0.17, H * 0.45);
        disc(c, "#170b09", W * 0.22 - k * 8, H * 0.42, H * 0.16, H * 0.2);
        disc(c, "#170b09", W * 0.8 + k * 8, H, W * 0.17, H * 0.45);
        disc(c, "#170b09", W * 0.78 + k * 8, H * 0.42, H * 0.16, H * 0.2);
      } else if (kind === 2) {
        // snow in the mountains
        fade(c, W, H, "#7fa3c7", "#e8eff6");
        ridge(c, W, H, "#8d9fb4", H * 0.7, H * 0.4, 40 * k, 50);
        ridge(c, W, H, "#f7f9fc", H * 0.95, H * 0.2, 90 * k, 80);
        disc(c, "#1f2430", W * (0.3 + 0.3 * k), H * 0.78, 5, 13);
        for (let i = 0; i < 40; i++) disc(c, "#fff", (((r(i) * W - t * 30) % W) + W) % W, (r(i + 4) * H + t * 34) % H, 1.8);
      } else {
        // something goes bang
        fade(c, W, H, "#151a26", "#2b2a35");
        const b = Math.min(1, k * 4);
        disc(c, `rgba(255,120,40,${0.9 - 0.8 * k})`, W * 0.6, H * 0.6, W * 0.32 * b, H * 0.45 * b);
        disc(c, `rgba(255,230,160,${0.95 - 0.9 * k})`, W * 0.6, H * 0.6, W * 0.18 * b, H * 0.27 * b);
        const x = W * (0.45 - 0.35 * k);
        disc(c, "#05060a", x, H * 0.6, 7, 9);
        fill(c, "#05060a", x - 8, H * 0.64, 16, 34);
        const run = 9 * Math.sin(t * 12);
        fill(c, "#05060a", x - 6 + run, H * 0.78, 5, 30);
        fill(c, "#05060a", x + 2 - run, H * 0.78, 5, 30);
      }
      fill(c, "#000", 0, 0, W, H * 0.09);
      fill(c, "#000", 0, H * 0.91, W, H * 0.09);
      return kind === 2 ? 0.8 : kind === 3 ? 0.75 - 0.55 * k : 0.25;
    }
  }
}
