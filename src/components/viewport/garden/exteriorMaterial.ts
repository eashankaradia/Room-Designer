"use client";

import * as THREE from "three";
import type { ExteriorWall, RoofCoveringId } from "@/lib/types";
import { completeWall } from "@/lib/exterior/walls";
import { roofSurface, wallSurface, type Surface } from "@/lib/exterior/surface";

/**
 * Materials for the outside of the house, at true size on anything whose UVs
 * are in centimetres. The pictures repeat every couple of metres, so broad
 * weathering is laid over them by where a point is on the house.
 */

/** Finishes kept ready. An older one is made again if it comes back. */
const KEEP = 14;
const mats = new Map<string, THREE.MeshStandardMaterial>();
const colours = new Map<string, THREE.DataTexture>();
const reliefs = new Map<string, { normal: THREE.DataTexture; rough: THREE.DataTexture }>();

function picture(data: Uint8Array, s: Surface, colour: boolean) {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, s.w, s.h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / s.wCm, 1 / s.hCm);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Oldest first out, freeing what the graphics chip holds of it. */
function trim<T>(kept: Map<string, T>, drop: (v: T) => void) {
  for (const [k, v] of kept) {
    if (kept.size <= KEEP) return;
    kept.delete(k);
    drop(v);
  }
}

const NOISE = /* glsl */ `
varying vec3 vHouse;
float eh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float en(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eh(i), eh(i + vec3(1,0,0)), f.x), mix(eh(i + vec3(0,1,0)), eh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(eh(i + vec3(0,0,1)), eh(i + vec3(1,0,1)), f.x), mix(eh(i + vec3(0,1,1)), eh(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Lays weathering over a material: uneven tone, faint runs down the wall and splashes near the ground. `amount` 0 to 1. */
export function weathered(m: THREE.MeshStandardMaterial, amount: number) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uWeather = { value: amount };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHouse;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHouse = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uWeather;\n${NOISE}`).replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      {
        float broad = en(vHouse * 0.55 + 3.0) * 0.6 + en(vHouse * 1.9) * 0.4;
        float runs = en(vec3(vHouse.x * 5.0, vHouse.y * 0.35, vHouse.z * 5.0));
        float splash = (1.0 - smoothstep(0.0, 0.55, vHouse.y + (broad - 0.5) * 0.3)) * step(-0.3, vHouse.y);
        float k = 1.0 + (broad - 0.5) * (0.1 + 0.3 * uWeather) - uWeather * 0.22 * smoothstep(0.55, 0.95, runs);
        diffuseColor.rgb *= k * mix(vec3(1.0), vec3(0.72, 0.7, 0.64), splash * uWeather * 0.75);
      }`,
    );
  };
  m.customProgramCacheKey = () => "weathered";
  return m;
}

/** The material of an outside wall. Shared by everything in that finish: never dispose of it. `tinted`: its geometry carries colours of its own, as everything made with a Kit does. */
export function exteriorWallMaterial(wall: ExteriorWall, tinted = true): THREE.MeshStandardMaterial {
  const w = completeWall(wall);
  return made([w.material, w.pattern, w.sheen, w.texture], [w.color, w.mortarColor], w.weathering, tinted, w.material === "standingSeam" ? 0.35 : 0, () => wallSurface(w));
}

/** The material of a roof's covering, for geometry whose UVs run along the eaves and up the slope in cm. Shared, like the walls'. */
export function roofMaterial(r: { covering: RoofCoveringId; color: string; weathering: number }): THREE.MeshStandardMaterial {
  return made(["roof", r.covering], [r.color], r.weathering, true, r.covering === "seamedMetal" ? 0.35 : 0, () => roofSurface(r.covering, r.color));
}

function made(form: unknown[], hues: string[], weathering: number, tinted: boolean, metalness: number, draw: () => Surface): THREE.MeshStandardMaterial {
  const key = JSON.stringify([form, hues, weathering, tinted]);
  const hit = mats.get(key);
  if (hit) {
    // used last, so thrown out last
    mats.delete(key);
    mats.set(key, hit);
    return hit;
  }
  const shape = JSON.stringify(form);
  const tint = JSON.stringify([form, hues]);
  let [relief, map] = [reliefs.get(shape), colours.get(tint)];
  if (!relief || !map) {
    const s = draw();
    relief ??= { normal: picture(s.normal, s, false), rough: picture(s.rough, s, false) };
    map ??= picture(s.color, s, true);
  }
  for (const [kept, k, v] of [[reliefs, shape, relief], [colours, tint, map]] as [Map<string, unknown>, string, unknown][]) {
    kept.delete(k);
    kept.set(k, v);
  }
  const m = weathered(new THREE.MeshStandardMaterial({ vertexColors: tinted, map, normalMap: relief.normal, roughnessMap: relief.rough, roughness: 1, metalness }), weathering);
  mats.set(key, m);
  // one still in use is simply sent to the graphics chip again
  trim(mats, (x) => x.dispose());
  trim(colours, (x) => x.dispose());
  trim(reliefs, (x) => {
    x.normal.dispose();
    x.rough.dispose();
  });
  return m;
}
