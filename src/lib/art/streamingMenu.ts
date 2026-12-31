/**
 * What a TV shows when it is on: the menu of a streaming service, with someone
 * looking for something to watch. The service, the shows and their pictures are
 * all made up here, so nothing real is copied.
 */

type Ctx = CanvasRenderingContext2D;
type Paint = (c: Ctx, W: number, H: number) => void;

/** The menu is laid out on this many units, however many dots it is drawn with. */
export const MENU_W = 640;
export const MENU_H = 360;

/* -------------------------------- Pictures ------------------------------- */

/** Steady made-up numbers, 0 to 1. */
const r = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const box = (c: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};
const disc = (c: Ctx, colour: string, x: number, y: number, rx: number, ry = rx) => {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};
const sky = (c: Ctx, W: number, H: number, ...colours: string[]) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  colours.forEach((colour, i) => g.addColorStop(i / (colours.length - 1), colour));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
};
/** Light spreading out from a point. */
const glow = (c: Ctx, rgb: string, x: number, y: number, size: number, strong = 0.8) => {
  const g = c.createRadialGradient(x, y, 0, x, y, size);
  g.addColorStop(0, `rgba(${rgb},${strong})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - size, y - size, size * 2, size * 2);
};
const shape = (c: Ctx, colour: string, ...pts: [number, number][]) => {
  c.fillStyle = colour;
  c.beginPath();
  pts.forEach(([x, y]) => c.lineTo(x, y));
  c.fill();
};
/** Mountains (sharp) or hills (not) right across the picture. */
const range = (c: Ctx, W: number, H: number, colour: string, base: number, high: number, seed: number, sharp: boolean) => {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, H);
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    const wave = sharp ? Math.abs(((u * 3.1 + r(seed)) % 1) - 0.5) * 1.5 + Math.abs(((u * 7.7 + r(seed + 1)) % 1) - 0.5) * 0.5 : 0.5 + 0.35 * Math.sin(u * 6 + seed) + 0.15 * Math.sin(u * 15 + seed * 2);
    c.lineTo(u * W, H * (base - high * wave));
  }
  c.lineTo(W, H);
  c.fill();
};
const stars = (c: Ctx, W: number, H: number, n: number, seed: number) => {
  for (let i = 0; i < n; i++) disc(c, `rgba(255,255,255,${0.3 + 0.7 * r(i + seed)})`, W * r(i * 2 + seed), H * r(i * 3 + seed + 1), 0.4 + 1.1 * r(i + seed + 2));
};
/** Someone standing with their back to us, in a long coat. */
const figure = (c: Ctx, colour: string, x: number, foot: number, tall: number) => {
  disc(c, colour, x, foot - tall * 0.9, tall * 0.075, tall * 0.1);
  shape(c, colour, [x - tall * 0.06, foot - tall * 0.81], [x + tall * 0.06, foot - tall * 0.81], [x + tall * 0.15, foot - tall * 0.7], [x + tall * 0.17, foot - tall * 0.2], [x - tall * 0.17, foot - tall * 0.2], [x - tall * 0.15, foot - tall * 0.7]);
  box(c, colour, x - tall * 0.08, foot - tall * 0.22, tall * 0.06, tall * 0.22);
  box(c, colour, x + tall * 0.02, foot - tall * 0.22, tall * 0.06, tall * 0.22);
};

const PICTURES = {
  beacon: (c, W, H) => {
    sky(c, W, H, "#0b1d33", "#28506e", "#d98a5b");
    shape(c, "rgba(255,236,170,.35)", [W * 0.7, H * 0.27], [0, H * 0.02], [0, H * 0.34]);
    glow(c, "255,240,190", W * 0.7, H * 0.27, H * 0.35, 1);
    shape(c, "#e9e1d3", [W * 0.675, H * 0.32], [W * 0.725, H * 0.32], [W * 0.745, H * 0.78], [W * 0.655, H * 0.78]);
    box(c, "#b5372c", W * 0.667, H * 0.44, W * 0.066, H * 0.1);
    box(c, "#b5372c", W * 0.66, H * 0.63, W * 0.08, H * 0.1);
    box(c, "#20242b", W * 0.672, H * 0.22, W * 0.056, H * 0.1);
    box(c, "#fff3c0", W * 0.682, H * 0.24, W * 0.036, H * 0.06);
    shape(c, "#14202c", [W * 0.5, H], [W * 0.6, H * 0.78], [W * 0.8, H * 0.76], [W, H * 0.9], [W, H]);
    for (let i = 0; i < 4; i++) range(c, W, H, ["#1f4a60", "#173b50", "#102c3e", "#0a1f2e"][i], 0.84 + i * 0.05, 0.05, i * 2.1, false);
  },
  orbit: (c, W, H) => {
    sky(c, W, H, "#05060f", "#140f2c");
    stars(c, W, H, 110, 3);
    glow(c, "90,140,255", W * 0.72, H * 0.62, H * 0.95, 0.55);
    disc(c, "#3f78c9", W * 0.72, H * 0.62, H * 0.44);
    c.save();
    c.beginPath();
    c.arc(W * 0.72, H * 0.62, H * 0.44, 0, Math.PI * 2);
    c.clip();
    for (let i = 0; i < 9; i++) disc(c, i % 2 ? "rgba(235,245,255,.4)" : "rgba(60,150,120,.7)", W * (0.5 + 0.45 * r(i + 4)), H * (0.2 + 0.85 * r(i + 14)), W * 0.13, H * 0.05);
    disc(c, "rgba(3,5,20,.72)", W * 0.83, H * 0.78, H * 0.52);
    c.restore();
    // a station, with its two wings out
    c.save();
    c.translate(W * 0.47, H * 0.3);
    c.rotate(-0.35);
    box(c, "#8a95a5", -W * 0.1, -H * 0.006, W * 0.2, H * 0.012);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) box(c, "#c9803a", side * W * (0.05 + i * 0.022) - W * 0.0095, -H * 0.06, W * 0.019, H * 0.12);
    box(c, "#eef2f7", -W * 0.026, -H * 0.035, W * 0.052, H * 0.07);
    disc(c, "#eef2f7", 0, -H * 0.05, W * 0.014, H * 0.035);
    box(c, "#ffd98a", -W * 0.014, -H * 0.01, W * 0.028, H * 0.02);
    c.restore();
  },
  neon: (c, W, H) => {
    sky(c, W, H, "#150a33", "#6a1f6e", "#f0587a");
    glow(c, "255,120,150", W * 0.62, H * 0.62, H * 0.7);
    for (let i = 0; i < 15; i++) {
      const h = H * (0.25 + 0.5 * r(i + 2));
      box(c, i % 2 ? "#160c2c" : "#22103a", W * (i / 14.5) - 6, H * 0.84 - h, W * 0.075, h);
      for (let j = 0; j < 18; j++) if (r(i * 21 + j) > 0.55) box(c, ["#ffd27a", "#6fe6ff", "#ff7fc0"][(i + j) % 3], W * (i / 14.5) + (j % 3) * W * 0.02, H * 0.87 - h + Math.floor(j / 3) * H * 0.07, W * 0.008, H * 0.025);
    }
    box(c, "#0d0720", 0, H * 0.84, W, H * 0.16);
    for (let i = 0; i < 12; i++) box(c, ["rgba(255,120,190,.5)", "rgba(110,230,255,.5)"][i % 2], W * r(i + 50), H * 0.85, W * 0.012, H * 0.14 * r(i + 60));
    figure(c, "#07040f", W * 0.62, H * 0.97, H * 0.6);
  },
  dunes: (c, W, H) => {
    sky(c, W, H, "#e8713c", "#f8b765", "#ffe3ac");
    disc(c, "#fff3cf", W * 0.68, H * 0.34, H * 0.17);
    range(c, W, H, "#d98d4e", 0.72, 0.16, 1, false);
    range(c, W, H, "#b9653a", 0.86, 0.2, 4.4, false);
    range(c, W, H, "#7b3a2a", 1, 0.2, 2.2, false);
    for (let i = 0; i < 4; i++) figure(c, "#331711", W * (0.55 + i * 0.075), H * (0.82 - i * 0.012), H * (0.2 - i * 0.02));
  },
  peak: (c, W, H) => {
    sky(c, W, H, "#4f8fc4", "#cfe5f4");
    range(c, W, H, "#9db7cf", 0.75, 0.5, 5, true);
    shape(c, "#f6fafd", [W * 0.35, H], [W * 0.66, H * 0.14], [W, H]);
    shape(c, "#8ea9c4", [W * 0.66, H * 0.14], [W * 0.7, H * 0.4], [W * 0.66, H * 0.62], [W * 0.76, H], [W, H]);
    range(c, W, H, "#ffffff", 0.98, 0.14, 8, false);
    figure(c, "#d2382c", W * 0.56, H * 0.93, H * 0.26);
  },
  woods: (c, W, H) => {
    sky(c, W, H, "#0c2a2b", "#2b6a5c", "#bfe0a8");
    glow(c, "240,255,190", W * 0.64, H * 0.62, H * 0.6);
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 11; i++) {
        const x = W * ((i + r(i + layer * 20)) / 10.5);
        const h = H * (0.5 + 0.35 * r(i + layer * 7));
        const foot = H * (0.86 + layer * 0.08);
        if (layer && Math.abs(x - W * 0.64) < W * 0.12) continue;
        for (let k = 0; k < 4; k++) shape(c, ["#2f6757", "#17423b", "#081f1f"][layer], [x, foot - h + k * h * 0.2], [x - h * (0.09 + k * 0.045), foot - h * 0.62 + k * h * 0.2], [x + h * (0.09 + k * 0.045), foot - h * 0.62 + k * h * 0.2]);
      }
    range(c, W, H, "#061718", 1, 0.1, 3, false);
    figure(c, "#061718", W * 0.62, H * 0.95, H * 0.3);
    figure(c, "#061718", W * 0.67, H * 0.95, H * 0.2);
  },
  kitchen: (c, W, H) => {
    sky(c, W, H, "#f3d9b1", "#e2a566");
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) box(c, (i + j) % 2 ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.14)", W * i * 0.125 + 2, H * j * 0.17 + 2, W * 0.125 - 4, H * 0.17 - 4);
    box(c, "#6b3d25", 0, H * 0.74, W, H * 0.26);
    box(c, "#7f4b2f", 0, H * 0.74, W, H * 0.04);
    disc(c, "#fbf7ef", W * 0.68, H * 0.76, W * 0.2, H * 0.075);
    disc(c, "#d9542f", W * 0.68, H * 0.7, W * 0.13, H * 0.11);
    for (let i = 0; i < 9; i++) disc(c, ["#7fae3c", "#ffd35c", "#f3efe2"][i % 3], W * (0.58 + 0.2 * r(i + 3)), H * (0.62 + 0.08 * r(i + 9)), W * 0.018, H * 0.024);
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = W * 0.008;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      for (let k = 0; k <= 12; k++) c.lineTo(W * (0.62 + i * 0.06 + 0.012 * Math.sin(k * 0.9 + i)), H * (0.54 - k * 0.028));
      c.stroke();
    }
  },
  robot: (c, W, H) => {
    sky(c, W, H, "#54c7ec", "#c9f3ff");
    for (let i = 0; i < 5; i++) disc(c, "#fff", W * (0.1 + i * 0.22), H * (0.16 + 0.1 * (i % 2)), W * 0.08, H * 0.05);
    range(c, W, H, "#7ad46a", 0.9, 0.18, 1, false);
    range(c, W, H, "#4fae54", 1, 0.14, 4, false);
    const x = W * 0.68;
    box(c, "#6d7a88", x - W * 0.005, H * 0.18, W * 0.01, H * 0.12);
    disc(c, "#ff5b4d", x, H * 0.17, H * 0.035);
    const part = (colour: string, l: number, t: number, w: number, h: number) => {
      c.fillStyle = colour;
      c.beginPath();
      c.roundRect(x + W * l, H * t, W * w, H * h, H * 0.05);
      c.fill();
    };
    part("#f2a93b", -0.1, 0.28, 0.2, 0.28);
    part("#ef8d2f", -0.08, 0.59, 0.16, 0.26);
    part("#6d7a88", -0.13, 0.61, 0.035, 0.19);
    part("#6d7a88", 0.095, 0.61, 0.035, 0.19);
    part("#6d7a88", -0.06, 0.86, 0.045, 0.07);
    part("#6d7a88", 0.015, 0.86, 0.045, 0.07);
    for (const s of [-1, 1]) {
      disc(c, "#fff", x + s * W * 0.042, H * 0.4, H * 0.062);
      disc(c, "#1d2530", x + s * W * 0.042 + 1, H * 0.4, H * 0.032);
    }
    part("#7a3f12", -0.03, 0.49, 0.06, 0.025);
  },
  case: (c, W, H) => {
    sky(c, W, H, "#0a0f14", "#26343a");
    shape(c, "rgba(255,214,130,.32)", [W * 0.64, H * 0.12], [W * 0.4, H], [W * 0.92, H]);
    glow(c, "255,220,150", W * 0.64, H * 0.12, H * 0.3, 1);
    box(c, "#05080a", W * 0.636, 0, W * 0.008, H * 0.1);
    figure(c, "#05080a", W * 0.66, H * 0.96, H * 0.68);
    box(c, "#05080a", W * 0.615, H * 0.305, W * 0.09, H * 0.025);
    box(c, "#05080a", W * 0.637, H * 0.24, W * 0.046, H * 0.08);
    c.strokeStyle = "rgba(190,215,230,.25)";
    c.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      c.beginPath();
      c.moveTo(W * r(i), H * r(i + 90));
      c.lineTo(W * r(i) - 3, H * r(i + 90) + 13);
      c.stroke();
    }
  },
  reef: (c, W, H) => {
    sky(c, W, H, "#3fc3dd", "#0d6d99", "#06304f");
    for (let i = 0; i < 5; i++) shape(c, "rgba(230,255,255,.1)", [W * (0.2 + i * 0.16), 0], [W * (0.25 + i * 0.16), 0], [W * (0.16 + i * 0.18), H], [W * (0.04 + i * 0.18), H]);
    for (let i = 0; i < 18; i++) {
      const s = H * (0.025 + 0.03 * r(i + 8));
      const x = W * r(i + 1);
      const y = H * (0.15 + 0.6 * r(i + 30));
      const colour = ["#ffb03b", "#ffe26a", "#ff7b54"][i % 3];
      disc(c, colour, x, y, s, s * 0.5);
      shape(c, colour, [x + s * 0.8, y], [x + s * 1.6, y - s * 0.5], [x + s * 1.6, y + s * 0.5]);
    }
    disc(c, "#3d7a5a", W * 0.66, H * 0.5, W * 0.1, H * 0.11);
    disc(c, "#5fa57a", W * 0.66, H * 0.47, W * 0.075, H * 0.07);
    disc(c, "#7fc493", W * 0.54, H * 0.47, W * 0.03, H * 0.045);
    shape(c, "#7fc493", [W * 0.6, H * 0.56], [W * 0.66, H * 0.57], [W * 0.57, H * 0.75]);
    shape(c, "#7fc493", [W * 0.7, H * 0.56], [W * 0.75, H * 0.55], [W * 0.78, H * 0.68]);
    for (let i = 0; i < 12; i++) disc(c, ["#e8567c", "#f28c4c", "#a35bd0"][i % 3], W * (i / 11), H * (0.98 - 0.05 * r(i)), W * 0.05, H * 0.1);
  },
  castle: (c, W, H) => {
    sky(c, W, H, "#1c1440", "#6b4a9b", "#f1a7a0");
    stars(c, W, H * 0.5, 40, 9);
    disc(c, "#fdf0d8", W * 0.8, H * 0.26, H * 0.11);
    range(c, W, H, "#4a3470", 0.8, 0.3, 2, true);
    const wall = "#1b1233";
    for (const [x, w, top] of [[0.5, 0.06, 0.42], [0.6, 0.08, 0.27], [0.71, 0.06, 0.38], [0.79, 0.05, 0.5]]) {
      box(c, wall, W * x, H * top, W * w, H * (0.9 - top));
      shape(c, "#3a2260", [W * (x - 0.012), H * top], [W * (x + w / 2), H * (top - 0.18)], [W * (x + w + 0.012), H * top]);
      box(c, "#ffcf70", W * (x + w * 0.4), H * (top + 0.07), W * w * 0.22, H * 0.055);
    }
    box(c, wall, W * 0.5, H * 0.64, W * 0.34, H * 0.3);
    range(c, W, H, "#0f0a20", 1, 0.17, 6, false);
  },
  road: (c, W, H) => {
    sky(c, W, H, "#ff8a5c", "#ffd08a");
    disc(c, "#fff0c8", W * 0.6, H * 0.5, H * 0.17);
    range(c, W, H, "#a4553f", 0.62, 0.22, 7, true);
    box(c, "#c98a52", 0, H * 0.58, W, H * 0.42);
    shape(c, "#34302f", [W * 0.585, H * 0.58], [W * 0.615, H * 0.58], [W, H], [W * 0.2, H]);
    for (const [a, b] of [[0.62, 0.66], [0.71, 0.78], [0.86, 1]]) shape(c, "#ffe9b8", [W * 0.598, H * a], [W * 0.602, H * a], [W * 0.607, H * b], [W * 0.593, H * b]);
    c.fillStyle = "#c2272d";
    c.beginPath();
    c.roundRect(W * 0.64, H * 0.7, W * 0.16, H * 0.12, H * 0.04);
    c.fill();
    shape(c, "#2a3a48", [W * 0.665, H * 0.71], [W * 0.685, H * 0.62], [W * 0.755, H * 0.62], [W * 0.775, H * 0.71]);
    for (const x of [0.655, 0.755]) box(c, "#151515", W * x, H * 0.8, W * 0.03, H * 0.06);
    for (const x of [0.65, 0.775]) box(c, "#ffdf90", W * x, H * 0.74, W * 0.015, H * 0.025);
  },
} satisfies Record<string, Paint>;

/* ---------------------------------- Shows -------------------------------- */

interface Show {
  name: string;
  picture: keyof typeof PICTURES;
  kind: string;
  about: [string, string];
  serif?: boolean;
}
export const SHOWS: Show[] = [
  { name: "The Last Beacon", picture: "beacon", kind: "Drama · 2 series", about: ["A keeper guards a light that no ship", "has needed for forty years."], serif: true },
  { name: "Far Orbit", picture: "orbit", kind: "Sci-fi · 3 series", about: ["Six strangers, one small station,", "and a signal from the dark side."] },
  { name: "Neon Harbour", picture: "neon", kind: "Thriller · 1 series", about: ["In a city that never goes dark,", "somebody is switching off the lights."] },
  { name: "Salt and Sand", picture: "dunes", kind: "Adventure · 2h 11m", about: ["Four traders cross the great desert", "with a map that is only half true."], serif: true },
  { name: "Whiteout Ridge", picture: "peak", kind: "Documentary · 1h 34m", about: ["The first winter climb of a mountain", "everyone said to leave alone."] },
  { name: "Hollow Wood", picture: "woods", kind: "Mystery · 2 series", about: ["Every autumn the path moves.", "This year it has moved indoors."], serif: true },
  { name: "Second Helpings", picture: "kitchen", kind: "Cookery · 5 series", about: ["Home cooks remake the one dish", "their family never lets them forget."] },
  { name: "Bolt & Biscuit", picture: "robot", kind: "Children · 4 series", about: ["A tidy robot, a very untidy dog,", "and a whole hill to look after."] },
  { name: "The Quiet Case", picture: "case", kind: "Crime · 3 series", about: ["A detective who hates the rain", "gets one case, and a wet October."], serif: true },
  { name: "Reef Life", picture: "reef", kind: "Nature · 1 series", about: ["One old turtle, one long swim,", "and everybody met along the way."] },
  { name: "Crown of Thistle", picture: "castle", kind: "Fantasy · 2 series", about: ["Three sisters, two thrones,", "and a very patient dragon."], serif: true },
  { name: "Long Way Round", picture: "road", kind: "Comedy · 1h 48m", about: ["A wedding, a borrowed car,", "and nine hundred miles of advice."] },
];

interface Row {
  title: string;
  /** Which shows, in order. */
  shows: number[];
  /** How far along the row they look before going down to the next. */
  along: number;
  /** Part-watched: a line under each says how far they got. */
  begun?: boolean;
}
export const ROWS: Row[] = [
  { title: "Popular at home", shows: [0, 2, 10, 1, 8, 5, 3, 7], along: 3 },
  { title: "Carry on watching", shows: [6, 8, 1, 9, 5, 7, 0], along: 2, begun: true },
  { title: "Worth staying up for", shows: [3, 11, 4, 10, 2, 5, 1, 9], along: 4 },
  { title: "Something for everyone", shows: [7, 9, 6, 11, 4, 0, 10], along: 2 },
  { title: "Edge of your seat", shows: [5, 8, 2, 1, 3, 10, 0], along: 3 },
];

/* --------------------------------- Looking ------------------------------- */

/** One press of the remote slides the menu for this long (s). */
export const SLIDE_S = 0.5;
/** Then a glance at what it landed on, or a proper read of the last one in the row. */
const GLANCE_S = 0.75;
const READ_S = 2.6;

/** Every press of the remote in one trip down the menu: where it goes from, and when. */
interface Press {
  at: number;
  row: number;
  along: number;
  down: boolean;
}
const PRESSES: Press[] = [];
let trip = 0;
ROWS.forEach((row, i) => {
  // a moment on the first one in the row, then along, then down
  for (let along = 0; along <= row.along; along++) {
    trip += along === row.along ? READ_S : GLANCE_S;
    PRESSES.push({ at: trip, row: i, along, down: along === row.along });
    trip += SLIDE_S;
  }
});
/** How long it takes to go all the way down; under the last row comes the first again. */
export const TRIP_S = trip;

export interface MenuState {
  /** Row and place along it the menu is at, or is leaving. */
  row: number;
  along: number;
  /** Sliding on to the next one along, or to the start of the row below; 0 at rest, up to 1. */
  slide: number;
  down: boolean;
  /** Seconds until it next moves; 0 while it is sliding. */
  still: number;
}

/** Where the menu has got to at second `t`. It goes round for ever, with no jump. */
export function menuAt(t: number): MenuState {
  const now = ((t % TRIP_S) + TRIP_S) % TRIP_S;
  const { at, row, along, down } = PRESSES.find((q) => now < q.at + SLIDE_S) ?? PRESSES[0];
  const u = Math.max(0, now - at) / SLIDE_S;
  // off quickly, then settling
  return { row, along, down, slide: 1 - Math.pow(1 - Math.min(1, u), 3), still: Math.max(0, at - now) };
}

const wrap = (n: number, of: number) => ((n % of) + of) % of;
const showAt = (row: number, along: number) => {
  const { shows } = ROWS[wrap(row, ROWS.length)];
  return shows[wrap(along, shows.length)];
};

/* --------------------------------- Drawing ------------------------------- */

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', 'Noto Serif', serif";
const RED = "#e0322f";
const BACK = "#0d0e11";
/** Left edge of everything, the tiles, and where the rows are. */
const LEFT = 34;
const TILE = { w: 136, h: 76, gap: 9 };
const ROW_Y = 232;
const ROW_STEP = 112;
/** The big picture behind the menu's top half. */
const BIG = { x: 210, y: 0, w: 430, h: 242 };

/** Each show's picture is only ever painted once, big and as a tile with its name on. */
const painted = new Map<string, HTMLCanvasElement>();
function picture(show: number, tile: boolean, dots: number) {
  const key = `${show}${tile}${dots}`;
  const ready = painted.get(key);
  if (ready) return ready;
  const { w, h } = tile ? TILE : BIG;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * dots);
  canvas.height = Math.round(h * dots);
  const c = canvas.getContext("2d")!;
  c.scale(canvas.width / w, canvas.height / h);
  const { name, picture: what, serif } = SHOWS[show];
  if (!tile) {
    PICTURES[what](c, w, h);
    // melts into the menu on the left and underneath
    for (const [x, y, stops] of [[w, 0, [0, 0.55]], [0, h, [0.45, 1]]] as const) {
      const g = c.createLinearGradient(0, 0, x, y);
      const from = x ? 1 : 0;
      g.addColorStop(stops[0], `rgba(13,14,17,${from})`);
      g.addColorStop(stops[1], `rgba(13,14,17,${1 - from})`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  } else {
    c.beginPath();
    c.roundRect(0, 0, w, h, 4);
    c.clip();
    PICTURES[what](c, w, h);
    const g = c.createLinearGradient(0, h * 0.35, 0, h);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.75)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff";
    c.font = `${serif ? 700 : 800} 13px ${serif ? SERIF : FONT}`;
    c.fillText(name, 8, h - 10, w - 16);
  }
  painted.set(key, canvas);
  return canvas;
}

function words(c: Ctx, text: string, x: number, y: number, size: number, colour: string, weight = 400, font = FONT) {
  c.font = `${weight} ${size}px ${font}`;
  c.fillStyle = colour;
  c.fillText(text, x, y);
}

/** The top half: the show they are on, with its picture. */
function drawShow(c: Ctx, show: number, alpha: number, dots: number) {
  if (alpha <= 0) return;
  const { name, kind, about, serif } = SHOWS[show];
  c.globalAlpha = alpha;
  c.drawImage(picture(show, false, dots), BIG.x, BIG.y, BIG.w, BIG.h);
  words(c, name, LEFT, 98, 33, "#fff", serif ? 700 : 800, serif ? SERIF : FONT);
  words(c, kind, LEFT, 120, 12.5, "#7ed08a", 600);
  about.forEach((line, i) => words(c, line, LEFT, 142 + i * 17, 13, "#d5d7db"));
  c.globalAlpha = 1;
}

/** Draws the menu at second `t`, over the whole canvas. */
export function drawMenu(c: Ctx, t: number) {
  const { row, along, slide, down } = menuAt(t);
  const dots = c.canvas.width / MENU_W;
  c.save();
  c.scale(dots, c.canvas.height / MENU_H);
  box(c, BACK, 0, 0, MENU_W, MENU_H);

  // one show gives way to the next: gone by half way, so their names never lie over each other
  drawShow(c, showAt(row, along), 1 - slide * 2, dots);
  drawShow(c, down ? showAt(row + 1, 0) : showAt(row, along + 1), slide * 2 - 1, dots);

  words(c, "TELLY", LEFT, 33, 17, RED, 900);
  let x = 114;
  for (const label of ["Home", "Series", "Films", "My list"]) {
    const here = label === "Home";
    words(c, label, x, 32, 11.5, here ? "#fff" : "#a9acb2", here ? 700 : 400);
    x += c.measureText(label).width + 18;
  }

  const step = TILE.w + TILE.gap;
  for (let k = 0; k < 3; k++) {
    const y = ROW_Y + (k - (down ? slide : 0)) * ROW_STEP;
    if (y > MENU_H + 12) continue;
    const { title, begun } = ROWS[wrap(row + k, ROWS.length)];
    // the row they are on is bright, those under it wait their turn, and the one they leave fades as it goes up
    c.globalAlpha = y < ROW_Y ? Math.max(0, 1 - ((ROW_Y - y) / ROW_STEP) * 2.2) : 1 - 0.45 * Math.min(1, (y - ROW_Y) / ROW_STEP);
    if (c.globalAlpha < 0.01) continue;
    words(c, title, LEFT, y - 10, 13.5, "#fff", 700);
    const first = k ? 0 : along + (down ? 0 : slide);
    for (let n = Math.max(0, Math.ceil(first) - 1); n < first + 5; n++) {
      const x = LEFT + (n - first) * step;
      const show = showAt(row + k, n);
      c.drawImage(picture(show, true, dots), x, y, TILE.w, TILE.h);
      if (begun) {
        box(c, "rgba(255,255,255,.35)", x + 8, y + TILE.h - 5, TILE.w - 16, 2.5);
        box(c, RED, x + 8, y + TILE.h - 5, (TILE.w - 16) * (0.2 + 0.65 * r(show + 3)), 2.5);
      }
    }
    c.globalAlpha = 1;
  }
  // the frame round the one they are on stays put; the rows slide under it
  c.strokeStyle = "#fff";
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(LEFT - 3, ROW_Y - 3, TILE.w + 6, TILE.h + 6, 6);
  c.stroke();
  c.restore();
}
