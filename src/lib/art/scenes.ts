import type { ArtDesign } from "../types";

/** Ready-made pictures that look like photographs: scenes worked out dot by dot from smooth noise. */

type Rgb = [number, number, number];

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * a;
  const low = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * a;
  return top + (low - top) * b;
}
function cloud(x: number, y: number, octaves: number) {
  let sum = 0;
  let size = 0.5;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x, y) * size;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
    size /= 2;
  }
  return sum;
}
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Paints `at` (u and v from the top left, both measured in widths or heights of the shorter side) over the canvas. */
function paint(ctx: CanvasRenderingContext2D, W: number, H: number, scene: (a: number, b: number) => { row: (x: number) => (y: number) => Rgb }) {
  // half size is plenty for soft light, and four times as quick
  const w = Math.ceil(W * 0.6);
  const h = Math.ceil(H * 0.6);
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const c = small.getContext("2d")!;
  const image = c.createImageData(w, h);
  const S = Math.min(w, h);
  const { row } = scene(w / S, h / S);
  for (let i = 0; i < w; i++) {
    const at = row(i / S);
    for (let j = 0; j < h; j++) {
      const [r, g, b] = at(j / S);
      // a corner is a little darker, and film has grain
      const dx = i / w - 0.5;
      const dy = j / h - 0.5;
      const k = 1 - 0.35 * (dx * dx + dy * dy);
      const grain = (hash(i + 911, j + 77) - 0.5) * 9;
      const o = (j * w + i) * 4;
      image.data[o] = r * k + grain;
      image.data[o + 1] = g * k + grain;
      image.data[o + 2] = b * k + grain;
      image.data[o + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, W, H);
}

type Scene = (ctx: CanvasRenderingContext2D, W: number, H: number) => void;

export const SCENES: Partial<Record<ArtDesign, Scene>> = {
  // ridge behind ridge, each paler than the one in front, with mist lying between them
  mistyHills: (ctx, W, H) =>
    paint(ctx, W, H, (_, b) => ({
      row: (x) => {
        const ridges = Array.from({ length: 6 }, (_, i) => {
          const near = i / 5;
          const f = 1.1 + near * 1.1;
          const ridge = 1 - Math.abs(2 * cloud(x * f + i * 31.7, i * 7.3, 6) - 1);
          return b * (0.36 + 0.115 * i) - (ridge - 0.62) * (0.62 - near * 0.2) + (i === 5 ? 0.012 * noise(x * 160, 3) : 0);
        });
        return (y) => {
          const sky = 226 - 26 * cloud(x * 1.4, y * 3.2, 4) + 10 * (y / b);
          let v = sky;
          for (let i = 0; i < 6; i++) {
            if (y < ridges[i]) continue;
            const down = y - ridges[i];
            const dark = 196 - i * 31;
            const rock = (cloud(x * 9 + i * 5, y * 13, 4) - 0.47) * (18 + i * 12);
            v = dark + rock + (232 - dark) * smooth(0.02, 0.36, down) * (0.86 - i * 0.12);
          }
          return [v * 0.985, v, v * 1.015];
        };
      },
    })),
  sunsetSea: (ctx, W, H) =>
    paint(ctx, W, H, (a, b) => {
      const horizon = b * 0.56;
      const sun = a * 0.62;
      return {
        row: (x) => (y) => {
          if (y < horizon) {
            const up = (horizon - y) / horizon;
            let c: Rgb = mix([250, 190, 128], [214, 132, 118], smooth(0, 0.35, up));
            c = mix(c, [88, 92, 128], smooth(0.25, 1, up));
            const d = Math.hypot(x - sun, y - (horizon - 0.055));
            c = mix(c, [255, 226, 168], 0.75 * Math.exp(-d * 4.5));
            const bank = smooth(0.5, 0.72, cloud(x * 1.3, y * 7, 5) + 0.06 * up);
            c = mix(c, mix([255, 176, 122], [104, 82, 104], smooth(0.05, 0.6, up)), bank * 0.75);
            return mix(c, [255, 246, 218], 1 - smooth(0.03, 0.036, d));
          }
          const near = (y - horizon) / (b - horizon);
          const far = 1 / (near + 0.035);
          const swell = cloud(x * far * 0.7 + 40, far * 6.5, 4) - 0.47;
          const chop = cloud(x * far * 2.6, far * 17, 3) - 0.44;
          const face = swell * 1.5 + chop * 0.9;
          let c: Rgb = mix([196, 132, 112], [36, 52, 74], smooth(0, 0.75, near));
          c = mix(c, [20, 32, 52], clamp(-face * 1.6));
          c = mix(c, [226, 166, 136], clamp(face * 1.1) * (1 - near * 0.45));
          const path = Math.exp(-(((x - sun) / (0.035 + near * 0.17)) ** 2));
          return mix(c, [255, 224, 170], clamp(path * (0.35 + face * 2.6) * (1.1 - near * 0.4)));
        },
      };
    }),
  dunes: (ctx, W, H) =>
    paint(ctx, W, H, (a, b) => {
      // crests winding across the picture, lit from the left
      const crest = (i: number, x: number) => b * (0.4 + i * 0.17) + (0.16 - i * 0.012) * Math.sin(x * (2.1 + i * 0.35) + i * 2.4) + 0.05 * Math.sin(x * 4.3 + i * 5) + 0.02 * (noise(x * 3 + i * 9, i) - 0.5);
      return {
        row: (x) => {
          const lines = Array.from({ length: 4 }, (_, i) => ({ y: crest(i, x), slope: (crest(i, x + 0.01) - crest(i, x - 0.01)) / 0.02 }));
          return (y) => {
            let c: Rgb = mix([240, 214, 186], [128, 164, 192], smooth(0.05, 0.75, 1 - y / (b * 0.45)));
            lines.forEach((l, i) => {
              if (y < l.y) return;
              const down = y - l.y;
              // the face below a crest curls round with it
              const edge = 0.24 * (0.5 + 0.5 * Math.sin(x * 2.6 + i * 2.1 + down * 5)) + 0.03;
              const shade = smooth(-0.15, 0.4, l.slope) * (1 - smooth(edge * 0.8, edge * 1.25, down));
              const ripple = Math.sin((y * 95 + 6 * Math.sin(x * 7 + i) + 5 * cloud(x * 5, y * 5, 2)) * (1.3 - i * 0.22)) * (3 + i * 2.2);
              const lit = mix([234, 184, 132], [205, 142, 92], smooth(0, 0.6, down));
              c = mix(lit, [112, 68, 54], shade * 0.88);
              const dust = i < 1 ? 0.3 : 0;
              c = mix([c[0] + ripple * (1 - shade * 0.7), c[1] + ripple * 0.8 * (1 - shade * 0.7), c[2] + ripple * 0.6 * (1 - shade * 0.7)], [236, 206, 176], dust);
            });
            return c;
          };
        },
      };
    }),
  moon: (ctx, W, H) =>
    paint(ctx, W, H, (a, b) => {
      const R = 0.33;
      const craters = Array.from({ length: 90 }, (_, i) => {
        const t = hash(i, 5) * 2 * Math.PI;
        const r = Math.sqrt(hash(i, 6)) * 0.95;
        return { x: Math.cos(t) * r, y: Math.sin(t) * r, r: 0.015 + 0.09 * hash(i, 7) ** 4 };
      });
      return {
        row: (x) => (y) => {
          const u = (x - a / 2) / R;
          const v = (y - b / 2) / R;
          const d = Math.hypot(u, v);
          if (d > 1.012) {
            const star = hash(Math.floor(x * 420), Math.floor(y * 420));
            const glow = 26 * Math.exp(-(d - 1) * 5);
            const s = star > 0.9988 ? 120 * hash(Math.floor(x * 420), 3) + 40 : 0;
            return [11 + glow + s, 14 + glow + s, 22 + glow * 1.1 + s];
          }
          const z = Math.sqrt(Math.max(0, 1 - d * d));
          const seas = smooth(0.42, 0.62, cloud(u * 1.5 + 4.2, v * 1.5 + 8.1, 5));
          let k = 214 - 86 * seas + (cloud(u * 9, v * 9, 5) - 0.48) * 70;
          for (const c of craters) {
            const cx = u - c.x;
            const cy = v - c.y;
            const cd = Math.hypot(cx, cy) / c.r;
            if (cd > 1.7) continue;
            // lit on the far wall, dark on the near one, with a pale rim
            k += (cd < 1 ? ((cx + cy) / c.r) * 26 * cd : 20 * (1.7 - cd)) * 0.9;
          }
          const lit = smooth(-0.12, 0.75, z * 0.72 - u * 0.52 - v * 0.24);
          const o = clamp((1.012 - d) / 0.02);
          const c = (8 + k * lit) * o;
          return [c + 11 * (1 - o), c * 0.985 + 14 * (1 - o), c * 0.95 + 22 * (1 - o)];
        },
      };
    }),
};
