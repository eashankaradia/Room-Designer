"use client";

/**
 * Estimate a product's main and secondary colours from its photo, ignoring the
 * white or light-grey studio background most retailers use. Used to colour the
 * generated model; the user can change both.
 */
export async function sampleColours(src: string): Promise<{ main: string; accent: string } | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  const loaded = new Promise<boolean>((res) => {
    img.onload = () => res(true);
    img.onerror = () => res(false);
  });
  img.src = src;
  if (!(await loaded)) return null;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, size, size).data;
  } catch {
    return null; // tainted canvas
  }
  // background estimate: average of the border pixels
  let br = 0, bg = 0, bb = 0, bn = 0;
  for (let i = 0; i < size; i++)
    for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) {
      const o = (y * size + x) * 4;
      br += data[o]; bg += data[o + 1]; bb += data[o + 2]; bn++;
    }
  br /= bn; bg /= bn; bb /= bn;
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const [r, g, b, a] = [data[o], data[o + 1], data[o + 2], data[o + 3]];
      if (a < 200) continue;
      if (Math.hypot(r - br, g - bg, b - bb) < 28) continue; // background
      if (r > 245 && g > 245 && b > 245) continue;
      const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      const e = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
      e.r += r; e.g += g; e.b += b; e.n++;
      buckets.set(key, e);
    }
  const ranked = [...buckets.values()].filter((e) => e.n > 6).sort((a, b) => b.n - a.n).map((e) => [e.r / e.n, e.g / e.n, e.b / e.n] as const);
  if (!ranked.length) return null;
  const main = ranked[0];
  const lum = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const accent = ranked.slice(1, 8).find((c) => Math.hypot(c[0] - main[0], c[1] - main[1], c[2] - main[2]) > 70 && lum(c) < lum(main)) ?? main.map((v) => v * 0.55);
  const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
  return { main: hex(main), accent: hex(accent) };
}
