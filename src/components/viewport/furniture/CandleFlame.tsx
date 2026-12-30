"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { FLICKER_GLSL } from "@/lib/furniture/flicker";
import type { PhotoHints } from "../photo/photoMaterials";
import { endFade, fade, lessMotion } from "../motion";
import { airNow } from "@/lib/furniture/air";
import { inView } from "./screens";

/**
 * A candle's flame: clear and blue round the wick, yellow-white in the body and
 * orange at the tip, leaning and stretching as the air moves. It lights up the
 * air round it a little, and the wax below it. All candles share the materials
 * here, and each finds its own rhythm from where it stands.
 */

/** Clock, brightness and how much the air is moving, the same for every candle. */
const shared = { uTime: { value: 0 }, uBoost: { value: 1 }, uAir: { value: 0 } };

/** Its height above the wick's foot (cm); the shape is drawn this size, so a photo has a flame too. */
const HEIGHT = 3.4;
const FLAME = new THREE.LatheGeometry(
  [[0, 0], [0.24, 0.12], [0.4, 0.4], [0.47, 0.8], [0.43, 1.25], [0.32, 1.8], [0.19, 2.4], [0.08, 2.95], [0, HEIGHT]].map(([r, y]) => new THREE.Vector2(r, y)),
  16,
);
const GLOW_CM = 9;
const GLOW = new THREE.PlaneGeometry(2 * GLOW_CM, 2 * GLOW_CM);

const PHASE = /* glsl */ `
  uniform float uTime;
  uniform float uAir;
  ${FLICKER_GLSL}
  float phaseHere() { return dot(modelMatrix[3].xyz, vec3(37.0, 11.0, 23.0)); }
`;
const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const flameMaterial = new THREE.ShaderMaterial({
  uniforms: shared,
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */ `
    ${PHASE}
    varying float vUp;
    varying float vFacing;
    void main() {
      float phase = phaseHere();
      float move = flicker(uTime, phase);
      vUp = position.y / ${HEIGHT.toFixed(2)};
      vec3 p = position;
      // brighter is taller and a little slimmer
      p.y *= 1.0 + 0.22 * move;
      p.xz *= 1.0 - 0.1 * move;
      // it leans from the wick up, the tip most
      float bend = vUp * vUp;
      p.x += bend * (0.3 * sin(uTime * 1.9 + phase) + 0.12 * sin(uTime * 7.3 + phase * 2.0 - vUp * 3.0));
      p.z += bend * (0.24 * sin(uTime * 1.5 + phase * 1.7) + 0.1 * sin(uTime * 6.1 + phase - vUp * 3.0));
      // in moving air it is blown to one side, trembles and burns lower
      p.x += bend * uAir * (1.0 + 0.45 * sin(uTime * 8.7 + phase));
      p.z += bend * uAir * (0.5 + 0.35 * sin(uTime * 10.3 + phase * 1.3));
      p.y *= 1.0 - 0.16 * uAir;
      vec4 at = modelViewMatrix * vec4(p, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      vec3 eye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-at.xyz);
      vFacing = abs(dot(n, eye));
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uBoost;
    varying float vUp;
    varying float vFacing;
    void main() {
      // seen through its middle there is more flame than at its edge
      float deep = smoothstep(0.05, 0.85, vFacing);
      vec3 body = mix(vec3(1.0, 0.34, 0.04), vec3(1.0, 0.74, 0.3), deep);
      vec3 colour = mix(body, vec3(1.0, 0.5, 0.12), smoothstep(0.62, 1.0, vUp) * 0.7);
      float foot = 1.0 - smoothstep(0.02, 0.24, vUp);
      colour = mix(colour, vec3(0.16, 0.3, 1.0), foot * 0.85);
      // round the wick it is almost clear
      float body01 = smoothstep(0.0, 0.32, vUp);
      float alpha = deep * mix(0.3, 0.97, body01) * (1.0 - 0.45 * smoothstep(0.8, 1.0, vUp));
      gl_FragColor = vec4(colour * uBoost * mix(0.45, 1.0, body01), alpha);
      ${FINISH}
    }`,
});
flameMaterial.userData = { flame: true } satisfies PhotoHints;

/** The soft light in the air round it, always facing you. */
const glowMaterial = new THREE.ShaderMaterial({
  uniforms: shared,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    ${PHASE}
    varying vec2 vAt;
    varying float vMove;
    void main() {
      vMove = flicker(uTime, phaseHere());
      vAt = position.xy / ${GLOW_CM.toFixed(1)};
      float cm = length(modelMatrix[0].xyz);
      vec4 at = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      // towards you, so the candle doesn't cut it in half
      at.xyz += (isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-at.xyz)) * 2.5 * cm;
      at.xy += position.xy * cm;
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uBoost;
    varying vec2 vAt;
    varying float vMove;
    void main() {
      float r = length(vAt);
      float fall = max(0.0, 1.0 - r);
      float a = (0.3 * fall * fall * fall + 0.28 * exp(-r * r * 30.0)) * (1.0 + 0.25 * vMove);
      gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * uBoost, a);
      ${FINISH}
    }`,
});

/** Wax lit from inside: brightest at the top, a faint glow at the foot. The unit cylinder it is drawn on is scaled to the candle. */
const waxMaterial = new THREE.ShaderMaterial({
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
  uniforms: shared,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    ${PHASE}
    varying float vDown;
    varying float vMove;
    void main() {
      vMove = flicker(uTime, phaseHere());
      vDown = 1.0 - position.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uBoost;
    varying float vDown;
    varying float vMove;
    void main() {
      float left = 1.0 - vDown;
      gl_FragColor = vec4(vec3(1.0, 0.34, 0.07) * 0.8 * uBoost, (0.14 + 0.45 * left * left * left) * (1.0 + 0.2 * vMove));
      ${FINISH}
    }`,
});
const WAX = new THREE.CylinderGeometry(1, 1, 1, 24).translate(0, 0.5, 0);

/** How bright it is on the screen, whatever the picture is exposed for: a flame looks as bright to eyes used to the dark. */
const ON_SCREEN = 1.3;
const tick = (gl: THREE.WebGLRenderer) => {
  shared.uTime.value = lessMotion() ? 0 : (performance.now() / 1000) % 3600;
  shared.uAir.value = lessMotion() ? 0 : airNow();
  shared.uBoost.value = ON_SCREEN / Math.max(0.05, gl.toneMappingExposure);
};
const seen = inView("flame", true);

/**
 * The flame of a candle whose wax ends at `y`, `r` across from its middle. It stays in
 * the scene unlit: lighting a candle then has no new shaders to wait for.
 */
export function CandleFlame({ x, y, z = 0, r, waxCm, lit }: { x: number; y: number; z?: number; r: number; waxCm: number; lit: boolean }) {
  const ref = React.useRef<THREE.Group>(null);
  const size = React.useRef(lit ? 1 : 0);
  const invalidate = useThree((s) => s.invalidate);
  // it grows from the wick when it is lit, and sinks back when it is put out
  React.useLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    fade(g, size.current, lit ? 1 : 0, (v) => {
      size.current = v;
      g.visible = v > 0.01;
      g.scale.setScalar(Math.max(0.01, v));
    });
    invalidate();
    return () => endFade(g);
  }, [lit, invalidate]);
  return (
    <group ref={ref} position={[x, y, z]}>
      <mesh position={[0, 0.5, 0]} scale={[1.6, 1.25, 1.6]} geometry={FLAME} material={flameMaterial} renderOrder={3} raycast={() => null} onBeforeRender={(gl) => { tick(gl); seen(); }} />
      <mesh position={[0, 2.6, 0]} geometry={GLOW} material={glowMaterial} renderOrder={4} raycast={() => null} onBeforeRender={tick} />
      <mesh position={[0, -waxCm + 0.05, 0]} scale={[r + 0.05, waxCm, r + 0.05]} geometry={WAX} material={waxMaterial} renderOrder={2} raycast={() => null} onBeforeRender={tick} />
    </group>
  );
}
