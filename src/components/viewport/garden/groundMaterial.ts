"use client";

import * as THREE from "three";
import type { FloorMaterialId } from "@/lib/types";
import { floorMaterial, floorTexture } from "@/lib/materials/floors";
import { MATT } from "./gardenMaterials";

/**
 * Ground outdoors: the material's own picture at real size, with broad, soft
 * lighter and darker patches over it (worked out from the position in the
 * world), so a large lawn or patio doesn't look like a repeated tile.
 * Geometry UVs are in centimetres.
 */

const NOISE = /* glsl */ `
varying vec3 vGroundPos;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** How strongly the patches show. Grass and soil vary a lot; paving a little. */
const patchiness = (id: FloorMaterialId) => (id === "lawn" || id === "meadow" || id === "soil" || id === "bark" ? 0.34 : id === "artificial-grass" ? 0.08 : 0.14);

const growing = (id: FloorMaterialId) => id === "lawn" || id === "meadow" || id === "soil" || id === "bark";

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** How many sunken roads the ground outside can be left open over. */
export const MAX_ROADS = 4;

/** `fade`: the ground outside the garden, which melts into the sky's colour far away. `holes`: rectangles (x0, z0, x1, z1, in its own frame) left open in it. */
export function groundMaterial(id: FloorMaterialId, fade?: { value: THREE.Color }, holes?: { value: THREE.Vector4[] }): THREE.MeshStandardMaterial {
  const key = `${id}${fade ? ":far" : ""}`;
  const hit = fade ? undefined : cache.get(key);
  if (hit) return hit;
  const def = floorMaterial(id);
  const map = floorTexture(id).clone();
  map.repeat.set(1 / def.tileCm, 1 / def.tileCm);
  map.rotation = def.rotation ?? 0;
  map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.4, roughness: def.roughness, metalness: 0 });
  const amount = patchiness(id).toFixed(3);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vGroundPos;${holes ? "varying vec2 vGroundOwn;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGroundPos = (modelMatrix * vec4(position, 1.0)).xyz;${holes ? "vGroundOwn = position.xz;" : ""}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}${fade ? "uniform vec3 uFar;" : ""}${holes ? `uniform vec4 uHoles[${MAX_ROADS}]; varying vec2 vGroundOwn;` : ""}`)
      .replace(
        "#include <map_fragment>",
        `${holes ? `for (int i = 0; i < ${MAX_ROADS}; i++) if (vGroundOwn.x > uHoles[i].x && vGroundOwn.y > uHoles[i].y && vGroundOwn.x < uHoles[i].z && vGroundOwn.y < uHoles[i].w) discard;` : ""}
        #include <map_fragment>
        float gp = gNoise(vGroundPos.xz * 0.55) * 0.5 + gNoise(vGroundPos.xz * 1.7 + 9.0) * 0.32 + gNoise(vGroundPos.xz * 5.0 + 3.0) * 0.18;
        diffuseColor.rgb *= 1.0 + (gp - 0.5) * 2.0 * ${amount};`,
      );
    if (growing(id)) s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", MATT);
    if (holes) s.uniforms.uHoles = holes;
    if (fade) {
      s.uniforms.uFar = fade;
      s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, uFar, smoothstep(30.0, 165.0, length(vGroundPos.xz)));\n#include <opaque_fragment>");
    }
  };
  m.customProgramCacheKey = () => `ground:${amount}:${!!fade}:${!!holes}:${growing(id)}`;
  if (!fade) cache.set(key, m);
  return m;
}
