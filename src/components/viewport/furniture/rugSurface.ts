import * as THREE from "three";
import type { RugMade } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { reliefFrom } from "../surfaceMaterials";

/** What a rug's top is made of, drawn from above as heights: tufts, loops, a flat weave or braids of jute. Repeats every WEAVE_CM. */
export const WEAVE_CM = 24;
const N = 512;

type Height = (x: number, y: number) => number;
const bump = (v: number) => Math.sqrt(Math.max(0, 1 - v * v));

/** Cells of tufts scattered on a jittered grid that joins up at the edges: how near the middle of one a place is, and which. */
function tufts(across: number, seed: number): Height {
  const r = mulberry32(seed);
  const spots = Array.from({ length: across * across }, () => [r(), r(), 0.72 + r() * 0.28]);
  const cell = N / across;
  return (x, y) => {
    const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
    let best = 9;
    let tone = 1;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const s = spots[((cy + j + across) % across) * across + ((cx + i + across) % across)];
        const q = Math.hypot(cx + i + s[0] - x / cell, cy + j + s[1] - y / cell);
        if (q < best) [best, tone] = [q, s[2]];
      }
    return (1 - Math.min(1, best) * 0.7) * tone;
  };
}

/** Rows of loops, each row half a loop along from the last. */
function loops(across: number, rows: number, seed: number): Height {
  const r = mulberry32(seed);
  const tone = Array.from({ length: across * rows }, () => 0.78 + r() * 0.22);
  return (x, y) => {
    const row = Math.floor((y / N) * rows);
    const at = (x / N) * across + (row % 2) * 0.5;
    const i = Math.floor(at) % across;
    return (0.25 + 0.75 * bump((at % 1) * 2 - 1) * bump((((y / N) * rows) % 1) * 2 - 1)) * tone[row * across + i];
  };
}

/** Thick yarn over thin: ribs that cross, each going over one and under the next. */
const flat = (across: number, rows: number, seed: number): Height => {
  const r = mulberry32(seed);
  const tone = Array.from({ length: rows }, () => 0.86 + r() * 0.14);
  return (x, y) => {
    const v = (y / N) * rows;
    const u = (x / N) * across + (Math.floor(v) % 2) * 0.5;
    return (0.35 + 0.65 * bump((v % 1) * 2 - 1) * (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * u)))) * tone[Math.floor(v)];
  };
};

/** Braids side by side: strands crossing from each edge of a braid to its middle. */
const braids = (rows: number, across: number, seed: number): Height => {
  const fibre = tufts(128, seed);
  return (x, y) => {
    const v = ((y / N) * rows) % 1;
    const off = Math.abs(v - 0.5) * 2;
    const u = ((x / N) * across + off * 0.55 + (v > 0.5 ? 0.5 : 0)) % 1;
    return (0.2 + 0.8 * bump(off * 0.96) * (0.45 + 0.55 * bump(u * 2 - 1))) * (0.72 + 0.28 * fibre(x, y));
  };
};

/** How deep each looks (cm from the lowest thread to the highest). */
const MADE: Record<RugMade | "shaggy", { height: () => Height; deep: number; dark: number }> = {
  pile: { height: () => tufts(60, 5), deep: 0.3, dark: 0.5 },
  shaggy: { height: () => tufts(18, 6), deep: 1, dark: 0.8 },
  loop: { height: () => loops(34, 48, 7), deep: 0.35, dark: 0.55 },
  flat: { height: () => flat(44, 80, 8), deep: 0.12, dark: 0.4 },
  jute: { height: () => braids(16, 26, 9), deep: 0.5, dark: 0.6 },
};

export const weaveDepth = (made: RugMade | "shaggy") => MADE[made].deep;

const cache = new Map<string, THREE.CanvasTexture>();
/** Its heights as a grey picture, light where it stands up. */
export function weaveTexture(made: RugMade | "shaggy"): THREE.CanvasTexture {
  const hit = cache.get(made);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const at = MADE[made].height();
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = Math.round(THREE.MathUtils.clamp(at(x, y), 0, 1) * 255);
      img.data.set([v, v, v, 255], (y * N + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache.set(made, t);
  return t;
}

/** The top of a rug: its pattern, or a picture of it, with the weave standing up over it. The mesh's texture coordinates run once across it, `size` cm. */
export function rugMaterial(map: THREE.Texture, size: [number, number], made: RugMade | "shaggy", strength = 1): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, userData: { pileCm: size, weave: made } });
  return addWeave(m, made, new THREE.Vector2(size[0], size[1]).divideScalar(WEAVE_CM), strength);
}

/** Stands a weave up over a material's own picture. `repeat`: how many of its tiles go across one of the picture's. */
export function addWeave(m: THREE.MeshStandardMaterial, made: RugMade | "shaggy", repeat: THREE.Vector2, strength = 1): THREE.MeshStandardMaterial {
  const { deep, dark } = MADE[made];
  const uniforms = {
    uWeave: { value: weaveTexture(made) },
    uWeaveRepeat: { value: repeat },
    uWeaveDepth: { value: (deep * strength) / 100 },
    uWeaveDark: { value: dark * strength },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uWeave;\nuniform vec2 uWeaveRepeat;\nuniform float uWeaveDepth;\nuniform float uWeaveDark;")
      // against its own blur, so that far away the rug is exactly the colour picked
      .replace("#include <map_fragment>", "#include <map_fragment>\nfloat weaveH = texture2D(uWeave, vMapUv * uWeaveRepeat).g;\ndiffuseColor.rgb *= max(0.0, 1.0 + uWeaveDark * (weaveH / max(0.1, texture2D(uWeave, vMapUv * uWeaveRepeat, 5.0).g) - 1.0));")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${reliefFrom("weaveH", "uWeaveDepth")}`);
  };
  m.customProgramCacheKey = () => "rug-weave";
  return m;
}
