import * as THREE from "three";
import { CANDELA_TO_SCENE, kelvinToRgb } from "@/lib/lighting";
import type { DaylightSetup } from "@/lib/realisticLight";
import { mulberry32 } from "@/lib/materials/patterns";

const W = 2048;
const H = 1024;

/**
 * Outdoors as the camera in a room sees it: out of focus, and brighter than the
 * room without burning out. Really it is some ten times brighter; photographers
 * bring it down with a second exposure.
 */
const HELD_BACK = 0.34;
/** The sky of a clear evening after sunset, against which a lamplit room is taken, and of the dead of night. */
const DUSK = 0.06;
const NIGHT = 0.008;

/** Smooth noise that repeats after `period`. */
function noise(seed: number) {
  const rand = mulberry32(seed);
  const table = Float32Array.from({ length: 4096 }, rand);
  const at = (x: number, y: number, p: number) => table[(((x % p) + p) % p + y * 57) & 4095];
  return (x: number, y: number, period: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const f = x - xi, g = y - yi;
    const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (at(xi, yi, period) * (1 - u) + at(xi + 1, yi, period) * u) * (1 - v) + (at(xi, yi + 1, period) * (1 - u) + at(xi + 1, yi + 1, period) * u) * v;
  };
}

/** Sky, thin cloud, a far line of trees and a lawn, all round, in linear light in the scene's units. After dark, `dusk` runs from 0 at night to 1 soon after sunset. */
export function outsideTexture(setup: DaylightSetup, dark: boolean, dusk = 0): THREE.DataTexture {
  const data = new Float32Array(W * H * 4);
  const n = noise(5);
  const fbm = (x: number, y: number, p: number) => n(x, y, p) * 0.5 + n(x * 2, y * 2 + 11, p * 2) * 0.27 + n(x * 4, y * 4 + 23, p * 4) * 0.15 + n(x * 8, y * 8 + 5, p * 8) * 0.08;
  const L = dark ? NIGHT + (DUSK - NIGHT) * dusk : (setup.skyLux * CANDELA_TO_SCENE * HELD_BACK) / Math.PI;
  const low = kelvinToRgb(5200);
  const warm = dark ? 0 : Math.max(0, 1 - setup.sunElevationDeg / 25);
  const sunny = setup.sunLux > 0 ? 1 : 0.55;
  // how high the trees reach at each bearing, in turns of the sky
  const trees = Array.from({ length: W }, (_, i) => {
    const t = i / W;
    return 0.004 + 0.026 * fbm(t * 9, 3, 9) + 0.009 * n(t * 60, 8, 60);
  });
  for (let j = 0; j < H; j++) {
    // the first row is straight down
    const v = (j + 0.5) / H - 0.5;
    for (let i = 0; i < W; i++) {
      const t = i / W;
      let r: number, g: number, b: number;
      const edge = (trees[i] - v) / 0.007;
      const tree = Math.min(1, Math.max(0, edge));
      const up = Math.max(0, v) * 2;
      const cloud = Math.min(1, Math.max(0, (fbm(t * 14, up * 9 + 40, 14) - 0.42) * 3.2));
      const blue = Math.min(1, up * 1.7);
      r = 1.25 - 0.62 * blue;
      g = 1.25 - 0.42 * blue;
      b = 1.25 - 0.08 * blue;
      r += (1.35 * low[0] * (1 + 0.1 * warm) - r) * cloud * 0.8;
      g += (1.35 - g) * cloud * 0.8;
      b += (1.35 * (1 - 0.15 * warm) - b) * cloud * 0.8;
      if (tree > 0) {
        const leaf = 0.55 + 0.9 * fbm(t * 90, v * 170 + 60, 90);
        r += ((0.1 + 0.2 * leaf) * sunny - r) * tree;
        g += ((0.11 + 0.21 * leaf) * sunny - g) * tree;
        b += ((0.11 + 0.13 * leaf) * sunny - b) * tree;
      }
      if (v < 0) {
        const lawn = Math.min(1, -v / 0.012);
        const near = 0.75 + 0.5 * fbm(t * 40, v * 60 + 90, 40);
        r += (0.27 * near * sunny - r) * lawn;
        g += (0.31 * near * sunny - g) * lawn;
        b += (0.17 * near * sunny - b) * lawn;
      }
      const k = (j * W + i) * 4;
      data[k] = r * L * (dark ? 0.42 : 1);
      data[k + 1] = g * L * (dark ? 0.62 : 1);
      data[k + 2] = b * L * (dark ? 1.25 : 1);
      data[k + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
