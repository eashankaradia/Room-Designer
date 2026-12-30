import * as THREE from "three";

/**
 * Nothing outdoors is one even colour: sun bleaches, rain streaks and damp
 * creeps up from the ground. Worked out from where things are in the world, so
 * two fence panels, slabs or shrubs side by side never quite match, and no
 * extra pictures are loaded.
 */

/** Soft random values from a position (needs nothing else in the shader). */
export const NOISE = /* glsl */ `
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** Lighter patches lean warm and darker ones cool, as sun and shade leave them. `k` is -1 to 1. */
export const TINT = "vec3 gTint(float k) { return vec3(1.0 + k * 1.12, 1.0 + k, 1.0 + k * 0.78); }";

const WORLD = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 wPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
#else
  vec3 wPos = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
`;

/** Timber, render, stone and brick out in the weather: soft patches, faint streaks down upright faces, and darker near the ground. */
export function weathered<M extends THREE.MeshStandardMaterial>(m: M, amount: number): M {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWeather; varying float vUpright;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${WORLD}vWeather = wPos; vUpright = 1.0 - abs(normalize(mat3(modelMatrix) * normal).y);`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWeather; varying float vUpright;\n${NOISE}${TINT}`)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec2 wAlong = vec2(vWeather.x + vWeather.z * 0.83, vWeather.y);
        float wPatch = gNoise(wAlong * vec2(0.9, 1.3) + vWeather.z) * 0.6 + gNoise(wAlong * vec2(3.1, 2.2) + 7.0) * 0.4 - 0.5;
        float wStreak = (gNoise(vec2(wAlong.x * 13.0, wAlong.y * 0.7)) - 0.5) * vUpright;
        float wDamp = vUpright * smoothstep(0.34, 0.0, vWeather.y + gNoise(vec2(wAlong.x * 4.0, 2.0)) * 0.16);
        diffuseColor.rgb *= gTint((wPatch * 1.3 + wStreak * 0.7) * ${amount.toFixed(3)}) * (1.0 - wDamp * ${(amount * 1.3).toFixed(3)});`,
      );
  };
  m.customProgramCacheKey = () => `weathered:${amount}`;
  return m;
}

/** Leaves: each plant its own shade, worked out per corner of the leaf because leaves cover each other many times over. */
export function leafTint(s: { vertexShader: string }) {
  s.vertexShader = s.vertexShader
    .replace("#include <common>", `#include <common>\n${NOISE}${TINT}`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\n${WORLD}vColor.rgb *= gTint((gNoise(wPos.xz * 1.15 + 3.0) - 0.5) * 0.3);`);
}
