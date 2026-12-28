/**
 * Developing a photo: from the light that reached the camera (linear, any
 * strength) to a picture, the way a camera and its raw converter do it.
 * Exposure and white balance are measured from the picture itself, bright
 * windows roll off softly instead of clipping, and the lens adds a little of its
 * own. Changing any of it needs no new rendering.
 */

export interface DevelopSettings {
  /** Brighter or darker than measured, in stops. */
  stops: number;
  /** Warmer (up to 1) or cooler (down to -1) than measured. */
  warmth: number;
  /** Film grain, darker corners and glow round highlights: 0 for none, 1 as a full-frame camera would. */
  lens: number;
}
export const DEVELOP: DevelopSettings = { stops: 0, warmth: 0, lens: 1 };

export interface Meter {
  exposure: number;
  /** Multipliers for red, green and blue that make the light look neutral. */
  balance: [number, number, number];
}

const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where the middle of a sunny room's brightness is put, and a lamplit one's. */
const KEY_DAY = 0.42;
const KEY_NIGHT = 0.27;
/** The usual light (scene radiance) of a room by day and by lamplight, between which the key moves. */
const DAY = 1.6;
const NIGHT = 0.12;
/** How much of the light's own colour is taken out: all of it would turn an evening grey. */
const NEUTRAL_DAY = 0.8;
const NEUTRAL_NIGHT = 0.68;

/** Reads the light in a picture as a camera does: by the middle of the room rather than the bright window. */
export function meter(px: Float32Array, w: number, h: number): Meter {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  const all: number[] = [];
  const at: number[] = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      const l = lum(px[i], px[i + 1], px[i + 2]);
      if (!Number.isFinite(l) || l <= 0) continue;
      all.push(l);
      at.push(i);
    }
  if (!all.length) return { exposure: 1, balance: [1, 1, 1] };
  const sorted = Float32Array.from(all).sort();
  const pick = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  // between the median and the upper tones, so dark furniture doesn't push a pale room to white
  const middle = Math.max(1e-6, Math.sqrt(pick(0.5) * pick(0.72)));
  const day = clamp(Math.log(middle / NIGHT) / Math.log(DAY / NIGHT), 0, 1);
  const key = KEY_NIGHT + (KEY_DAY - KEY_NIGHT) * day;
  const lo = pick(0.45) * 0.999;
  const hi = pick(0.92) * 1.001;
  let r = 0, g = 0, b = 0;
  for (let k = 0; k < all.length; k++) {
    if (all[k] < lo || all[k] > hi) continue;
    r += px[at[k]] / all[k];
    g += px[at[k] + 1] / all[k];
    b += px[at[k] + 2] / all[k];
  }
  const n = NEUTRAL_NIGHT + (NEUTRAL_DAY - NEUTRAL_NIGHT) * day;
  // pale rooms are painted a little warm: aim there, not at grey
  const gain = (v: number, aim: number) => (v > 0 && g > 0 ? clamp(Math.pow((aim * g) / v, n), 0.4, 3) : 1);
  return { exposure: key / middle, balance: [gain(r, 1.035), 1, gain(b, 0.93)] };
}

/** AgX (Troy Sobotka), with the contrast and colour a printed interior photo has. */
const IN = [0.856627153315983, 0.0951212405381588, 0.0482516061458583, 0.137318972929847, 0.761241990602591, 0.101439036467562, 0.11189821299995, 0.0767994186031903, 0.811302368396859];
const OUT = [1.1271005818144368, -0.11060664309660323, -0.016493938717834573, -0.1413297634984383, 1.157823702216272, -0.016493938717834257, -0.14132976349843826, -0.11060664309660294, 1.2519364065950405];
const MIN_EV = -12.47393;
const MAX_EV = 4.026069;
const CONTRAST = 1.18;
const COLOUR = 1.2;

function curve(x: number) {
  const x2 = x * x;
  const x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
const STEPS = 4096;
let table: Float32Array | null = null;
/** The curve, worked out once: it is read three times for every pixel. */
function toned() {
  if (table) return table;
  table = new Float32Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) table[i] = Math.pow(clamp(curve(i / STEPS), 0, 1), CONTRAST);
  return table;
}

/** A soft glow round what is very bright, a few times smaller than the picture. */
function halo(px: Float32Array, w: number, h: number, gain: [number, number, number]) {
  const s = Math.max(2, Math.round(w / 240));
  const gw = Math.ceil(w / s);
  const gh = Math.ceil(h / s);
  let a = new Float32Array(gw * gh * 3);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const i = (Math.min(h - 1, y * s + (s >> 1)) * w + Math.min(w - 1, x * s + (s >> 1))) * 4;
      for (let c = 0; c < 3; c++) a[(y * gw + x) * 3 + c] = clamp(px[i + c] * gain[c] - 1.2, 0, 6);
    }
  const r = Math.max(2, Math.round(gw / 60));
  for (let pass = 0; pass < 4; pass++) {
    const across = pass % 2 === 0;
    const b = new Float32Array(a.length);
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++)
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += a[((across ? y : clamp(y + k, 0, gh - 1)) * gw + (across ? clamp(x + k, 0, gw - 1) : x)) * 3 + c];
          b[(y * gw + x) * 3 + c] = sum / (2 * r + 1);
        }
    a = b;
  }
  return { a, gw, gh, s };
}

/** The finished picture as 8-bit sRGB. `flip`: the first row of the light is the bottom one. */
export function develop(px: Float32Array, w: number, h: number, set: DevelopSettings = DEVELOP, flip = false, read: Meter = meter(px, w, h)): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const e = read.exposure * Math.pow(2, set.stops);
  const warm = Math.pow(1.28, set.warmth);
  const gain: [number, number, number] = [e * read.balance[0] * warm, e * read.balance[1], (e * read.balance[2]) / warm];
  const t = toned();
  const look = (v: number) => t[Math.round(clamp((Math.log2(Math.max(v, 1e-10)) - MIN_EV) / (MAX_EV - MIN_EV), 0, 1) * STEPS)];
  const glow = set.lens > 0 ? halo(px, w, h, gain) : null;
  const cx = w / 2;
  const cy = h / 2;
  const far = cx * cx + cy * cy;
  let seed = 1234567;
  for (let y = 0; y < h; y++) {
    const from = flip ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const i = (from * w + x) * 4;
      const d = ((x - cx) ** 2 + (y - cy) ** 2) / far;
      const shade = 1 - 0.16 * set.lens * d * d;
      let r = px[i] * gain[0];
      let g = px[i + 1] * gain[1];
      let b = px[i + 2] * gain[2];
      if (glow) {
        // between the four nearest places of the small picture
        const fx = clamp(x / glow.s - 0.5, 0, glow.gw - 1.001);
        const fy = clamp(from / glow.s - 0.5, 0, glow.gh - 1.001);
        const x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
        const q = (y0 * glow.gw + x0) * 3;
        const across = glow.gw > 1 ? 3 : 0, down = glow.gh > 1 ? glow.gw * 3 : 0;
        const mix = (c: number) => (glow.a[q + c] * (1 - u) + glow.a[q + across + c] * u) * (1 - v) + (glow.a[q + down + c] * (1 - u) + glow.a[q + down + across + c] * u) * v;
        const much = 0.05 * set.lens;
        r += mix(0) * much;
        g += mix(1) * much;
        b += mix(2) * much;
      }
      r = Math.max(0, r * shade) || 0;
      g = Math.max(0, g * shade) || 0;
      b = Math.max(0, b * shade) || 0;
      const p = look(IN[0] * r + IN[1] * g + IN[2] * b);
      const q = look(IN[3] * r + IN[4] * g + IN[5] * b);
      const s = look(IN[6] * r + IN[7] * g + IN[8] * b);
      const l = lum(p, q, s);
      const P = l + (p - l) * COLOUR;
      const Q = l + (q - l) * COLOUR;
      const S = l + (s - l) * COLOUR;
      // grain is strongest in the middle tones
      seed = (seed * 16807) % 2147483647;
      const grain = set.lens * 5 * (seed / 2147483647 - 0.5) * (1 - Math.abs(2 * l - 0.9) * 0.6);
      const k = (y * w + x) * 4;
      out[k] = 255 * (OUT[0] * P + OUT[1] * Q + OUT[2] * S) + grain;
      out[k + 1] = 255 * (OUT[3] * P + OUT[4] * Q + OUT[5] * S) + grain;
      out[k + 2] = 255 * (OUT[6] * P + OUT[7] * Q + OUT[8] * S) + grain;
      out[k + 3] = 255;
    }
  }
  return out;
}
