"use client";

import * as React from "react";
import * as THREE from "three";
import { invalidate } from "@react-three/fiber";
import type { FloorMaterialId, Polish, SurfaceFinishId } from "@/lib/types";
import { floorTexture } from "@/lib/materials/floors";
import { likelyFinish } from "@/lib/materials/likely";
import pictures from "@/lib/materials/textures.json";
import { polished, surfaceFinish, takesPolish, type SurfaceFinishDef } from "@/lib/materials/surfaces";
import { longestRun, setGrain } from "./furniture/board";

/**
 * Furniture finish materials. Detail textures are applied with object-space
 * triplanar mapping (`uTriScale` = 1 / tile size in cm), so grain and weave keep
 * their real size on any part of any piece, and don't stretch on long boxes.
 */

const texCache = new Map<string, THREE.CanvasTexture>();

export function surfaceTexture(def: SurfaceFinishDef): THREE.CanvasTexture | null {
  if (!def.draw || typeof document === "undefined") return null;
  const hit = texCache.get(def.id);
  if (hit) return hit;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  def.draw(canvas.getContext("2d")!, size);
  const tex = new THREE.CanvasTexture(canvas);
  if (PICTURES[def.id]?.colour) void showPicture(def.id, canvas, tex);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  texCache.set(def.id, tex);
  return tex;
}

const PICTURES = pictures as Record<string, { tileCm: number; reliefCm: number; rough: number[]; gain?: number; colour?: boolean; height?: boolean }>;
/** A finish's average on screen, as light: near white, so that a piece keeps the colour picked for it. */
const NEAR_WHITE = 0.76;

/** Replaces the drawn detail by a small picture of the real surface once that has loaded. */
async function showPicture(id: string, canvas: HTMLCanvasElement, tex: THREE.Texture) {
  const img = new Image();
  img.src = `/materials/${id}-small.webp`;
  try {
    await img.decode();
  } catch {
    return; // the drawn one will do
  }
  const { tintPixels } = await import("./photo/photoTextures");
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { gain } = PICTURES[id];
  if (gain) tintPixels(ctx, canvas.width, new THREE.Color(gain * NEAR_WHITE, gain * NEAR_WHITE, gain * NEAR_WHITE));
  tex.needsUpdate = true;
  invalidate();
}

let pile: THREE.CanvasTexture | null = null;
/** Cut wool tufts seen from above, near white, repeating every PILE_CM. */
export const PILE_CM = 24;
export function pileTexture(): THREE.CanvasTexture {
  if (pile) return pile;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#e2e2e2";
  ctx.fillRect(0, 0, 512, 512);
  pile = new THREE.CanvasTexture(canvas);
  pile.wrapS = pile.wrapT = THREE.RepeatWrapping;
  pile.colorSpace = THREE.SRGBColorSpace;
  pile.anisotropy = 8;
  void showPicture("pile", canvas, pile);
  return pile;
}

/**
 * The top of a rug: its pattern (or a picture of it) with tufts of real size
 * over it, standing up in the light. The mesh's texture coordinates run once
 * across the whole rug, `size` cm. `tuft`: how big the tufts are, 1 for an ordinary pile.
 */
export function rugMaterial(map: THREE.Texture, size: [number, number], tuft: number, reliefCm: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, userData: { pileCm: size } });
  const uniforms = {
    uPile: { value: pileTexture() },
    uPileRepeat: { value: new THREE.Vector2(size[0], size[1]).divideScalar(PILE_CM * tuft) },
    uPileRelief: { value: reliefCm / 100 },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uPile;\nuniform vec2 uPileRepeat;\nuniform float uPileRelief;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n// against its own blur, so that no blotch shows again and again across a big rug\nfloat pileH = texture2D(uPile, vMapUv * uPileRepeat).g;\ndiffuseColor.rgb *= pileH / max(0.1, texture2D(uPile, vMapUv * uPileRepeat, 5.0).g);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${reliefFrom("pileH", "uPileRelief")}`);
  };
  m.customProgramCacheKey = () => "rug-pile";
  return m;
}

/** Shader lines that tilt the surface as if `height` (0 to 1) stood `depth` metres out of it. */
export const reliefFrom = (height: string, depth: string) => `{
  vec2 reliefD = vec2(dFdx(${height}), dFdy(${height})) * ${depth};
  vec3 reliefS = dFdx(-vViewPosition);
  vec3 reliefT = dFdy(-vViewPosition);
  vec3 reliefA = cross(reliefT, normal);
  vec3 reliefB = cross(normal, reliefS);
  float reliefDet = dot(reliefS, reliefA) * faceDirection;
  normal = normalize(abs(reliefDet) * normal - sign(reliefDet) * (reliefD.x * reliefA + reliefD.y * reliefB));
}`;

const painted = new Map<FloorMaterialId, Promise<boolean>>();
/** Lays the real floor over the drawn one once its picture has loaded, and tells `texture` (a copy of the shared one). */
export function useFloorPicture(id: FloorMaterialId, texture: THREE.Texture) {
  React.useEffect(() => {
    let over = false;
    let p = painted.get(id);
    if (!p) painted.set(id, (p = import("./photo/photoTextures").then((m) => m.paintFloor(id, floorTexture(id).image as HTMLCanvasElement)).catch(() => false)));
    void p.then((done) => {
      if (over || !done) return;
      texture.needsUpdate = true;
      invalidate();
    });
    return () => {
      over = true;
    };
  }, [id, texture]);
}

/** How deep the relief of a finish with no picture of its own is, in cm from its darkest to its palest: read off its drawing. */
const DRAWN: Partial<Record<SurfaceFinishId, number>> = { knit: 0.5, waffle: 0.22, quilted: 0.5, wicker: 0.25, rattan: 0.18, reclaimed: 0.08, bamboo: 0.04, tiles: 0.1, chalkPaint: 0.01, bronze: 0.004 };
/** The light in the editing view is softer than a real room's, so relief is drawn a little deeper than it is. */
const DEEPER = 1.7;
/** Finishes with a direction, which runs along the longest side of each part. */
const DIRECTIONAL = new Set<string>(["oak", "ash", "walnut", "darkOak", "pine", "teak", "cherry", "whitewashed", "reclaimed", "bamboo", "brass", "steel", "nickel"]);

const details = new Map<string, THREE.CanvasTexture>();

/** Computers get relief drawn finely enough to see each thread; phones a quarter of it, which costs a quarter to fetch and keep. */
const fine = () => typeof matchMedia !== "undefined" && !matchMedia("(pointer: coarse)").matches && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 4;

/**
 * The relief and shine of a finish in one picture: which way the surface leans
 * (red and green) and how rough it is (blue, 128 for its average). Flat until
 * the picture it is worked out from has arrived. Null for a smooth finish.
 */
function detailTexture(def: SurfaceFinishDef): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const hit = details.get(def.id);
  if (hit) return hit;
  const pic = PICTURES[def.id];
  const drawn = DRAWN[def.id];
  if (!pic?.height && drawn === undefined) return null;
  const size = fine() ? 1024 : 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 4;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgb(128,128,128)";
  ctx.fillRect(0, 0, 4, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  details.set(def.id, texture);
  void (async () => {
    const own = pic?.height ? await loadPicture(`/materials/${def.id}-height${size > 512 ? "" : "-small"}.webp`) : null;
    const from = own ?? (def.draw ? (surfaceTexture(def)?.image as HTMLCanvasElement | undefined) : undefined);
    if (!from) return;
    const big = document.createElement("canvas");
    big.width = big.height = size;
    const c = big.getContext("2d", { willReadFrequently: true })!;
    c.imageSmoothingQuality = "high";
    c.drawImage(from, 0, 0, size, size);
    const data = c.getImageData(0, 0, size, size);
    reliefPixels(data.data, size, (own ? pic!.reliefCm : drawn ?? 0.02) * DEEPER, own ? pic!.tileCm : def.tileCm, pic?.rough ?? [1.06, 0.94]);
    c.putImageData(data, 0, 0);
    // a texture keeps the size it was first sent to the graphics chip with, so this one starts again
    texture.dispose();
    texture.image = big;
    texture.needsUpdate = true;
    invalidate();
  })();
  return texture;
}

async function loadPicture(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    return null; // flat will do
  }
}

/** Turns heights (0 to 255, repeating) into which way the surface leans and how rough it is, in place. Exported for tests. */
export function reliefPixels(d: Uint8ClampedArray, size: number, reliefCm: number, tileCm: number, [low, high]: number[]) {
  const h = new Float32Array(size * size);
  let sum = 0;
  for (let i = 0; i < h.length; i++) sum += h[i] = d[i * 4] / 255;
  const mean = low + (high - low) * (sum / h.length);
  const slope = ((reliefCm / tileCm) * size) / 2;
  for (let y = 0; y < size; y++) {
    const up = ((y + size - 1) % size) * size;
    const down = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const sx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)]) * slope;
      // the picture's top is the texture's top, so up the picture is up the surface
      const sy = (h[up + x] - h[down + x]) * slope;
      const n = 1 / Math.sqrt(1 + sx * sx + sy * sy);
      d[i * 4] = 128 - sx * n * 127;
      d[i * 4 + 1] = 128 - sy * n * 127;
      d[i * 4 + 2] = (128 * (low + (high - low) * h[i])) / mean;
      d[i * 4 + 3] = 255;
    }
  }
}

const waiting = new Set<THREE.BufferGeometry>();
/**
 * Gives a part that doesn't say which way its grain runs (see furniture/board.ts)
 * the usual way, along its longest side, and a place of its own in the tree, so
 * that two legs don't match. Done once the picture it was first seen in is
 * finished, for the next one.
 */
function grainLater(this: THREE.Material, _r: unknown, _s: unknown, _c: unknown, geometry: THREE.BufferGeometry, object: THREE.Object3D) {
  if (geometry.attributes.grain || waiting.has(geometry) || !geometry.attributes.position) return;
  // the material knows better, for parts merged into one shape
  if (this.userData.grain !== undefined) return;
  waiting.add(geometry);
  const p = object.position;
  const place = Math.abs(Math.sin(p.x * 12.99 + p.y * 78.23 + p.z * 37.72)) * 43.7;
  queueMicrotask(() => {
    waiting.delete(geometry);
    const run = longestRun(geometry);
    setGrain(geometry, run, (place % 1) * 90, ((place * 7) % 1) * 90);
    invalidate();
  });
}

/**
 * Swap UV texturing for object-space triplanar texturing of `map`, with the
 * relief and shine of `detail` (see detailTexture). `gain` brightens it, for a
 * colour that has to come out exactly as picked. Positions are in cm, also on a
 * mesh drawn to another size with `scale`. A part's "grain" attribute says
 * which way its grain runs and where in the tree it was cut from.
 */
export function makeTriplanar(material: THREE.MeshStandardMaterial, tileCm: number, detail: THREE.Texture | null = null, gain = 1) {
  const uniforms = { uTriScale: { value: 1 / tileCm }, uTriDetail: { value: detail }, uTriGain: { value: gain } };
  material.userData.tileCm = tileCm;
  if (DIRECTIONAL.has(material.userData.finish)) material.onBeforeRender = grainLater as unknown as THREE.Material["onBeforeRender"];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 grain;\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying float vTriRun;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTriPos = position;
        vTriNormal = normal;
        // a unit shape stretched to size: back to its real cm (rooms are drawn at 1 to 100)
        vec3 triSize = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        #ifdef USE_INSTANCING
        triSize *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #endif
        vTriPos *= triSize * 100.0;
        // grain runs along x unless the part says otherwise: 1 for y, 2 for z
        vTriRun = grain.x;
        if (grain.x > 1.5) { vTriPos = vTriPos.zyx; vTriNormal = vTriNormal.zyx; }
        else if (grain.x > 0.5) { vTriPos = vTriPos.yxz; vTriNormal = vTriNormal.yxz; }
        vTriPos += vec3(grain.y, grain.z, grain.y * 0.37 + grain.z);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vTriPos;
        varying vec3 vTriNormal;
        varying float vTriRun;
        uniform float uTriScale;
        uniform float uTriGain;
        #ifdef TRI_DETAIL
        uniform sampler2D uTriDetail;
        uniform mat3 normalMatrix;
        #endif
        // most of a piece faces one way, so most of it reads one picture, not three
        vec4 triTake(sampler2D t, vec2 uv, vec2 dx, vec2 dy, float w) { return w > 0.0 ? textureGrad(t, uv, dx, dy) * w : vec4(0.0); }`,
      )
      .replace(
        "#include <map_fragment>",
        `vec3 triW = pow(abs(normalize(vTriNormal)), vec3(4.0));
        triW = max(triW / (triW.x + triW.y + triW.z + 1e-5) - 0.03, 0.0);
        triW /= (triW.x + triW.y + triW.z + 1e-5);
        vec3 triP = vTriPos * uTriScale;
        vec3 triDx = dFdx(triP);
        vec3 triDy = dFdy(triP);
        #ifdef USE_MAP
          vec4 triC = triTake(map, triP.zy, triDx.zy, triDy.zy, triW.x) + triTake(map, triP.xz, triDx.xz, triDy.xz, triW.y) + triTake(map, triP.xy, triDx.xy, triDy.xy, triW.z);
          diffuseColor.rgb *= triC.rgb * uTriGain;
        #endif`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        #ifdef TRI_DETAIL
          vec4 triDX = triTake(uTriDetail, triP.zy, triDx.zy, triDy.zy, triW.x);
          vec4 triDY = triTake(uTriDetail, triP.xz, triDx.xz, triDy.xz, triW.y);
          vec4 triDZ = triTake(uTriDetail, triP.xy, triDx.xy, triDy.xy, triW.z);
          roughnessFactor = clamp(roughnessFactor * (triDX.b + triDY.b + triDZ.b) * 1.992, 0.03, 1.0);
        #endif`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #ifdef TRI_DETAIL
          vec2 triLX = triDX.rg * 2.0 - 1.004 * triW.x;
          vec2 triLY = triDY.rg * 2.0 - 1.004 * triW.y;
          vec2 triLZ = triDZ.rg * 2.0 - 1.004 * triW.z;
          vec3 triLean = vec3(triLY.x + triLZ.x, triLX.y + triLZ.y, triLX.x + triLY.y);
          if (vTriRun > 1.5) triLean = triLean.zyx;
          else if (vTriRun > 0.5) triLean = triLean.yxz;
          triLean = normalMatrix * triLean;
          float triLen = length(triLean);
          // normalMatrix carries the room's scale: keep the lean, not its size
          float triSizeN = length(normalMatrix[0]) + 1e-6;
          if (triLen > 0.0) normal = normalize(normal + triLean / triSizeN);
        #endif`,
      );
  };
  if (detail) material.defines = { ...material.defines, TRI_DETAIL: "" };
  material.customProgramCacheKey = () => "triplanar";
  return material;
}

/** A material for a finish tinted by `color`. Plain finishes use `fallback` roughness/metalness. `polish`: matt, satin or gloss, when it isn't the finish's own. */
export function surfaceMaterial(
  color: string,
  id: SurfaceFinishId | undefined,
  fallback: { roughness: number; metalness?: number },
  polish?: Polish,
): THREE.MeshStandardMaterial {
  const def = surfaceFinish(id);
  const plain = def.id === "plain";
  const metalness = plain ? (fallback.metalness ?? 0) : def.metalness;
  const { roughness, clearcoat } = polished({ roughness: plain ? fallback.roughness : def.roughness, metalness, clearcoat: def.clearcoat }, takesPolish(id) ? polish : undefined);
  const map = plain ? null : surfaceTexture(def);
  const seeThrough = def.opacity === undefined ? {} : { transparent: true, opacity: def.opacity, depthWrite: false };
  const params = { color, roughness, metalness, map, userData: { finish: def.id, ...(polish && { polish }) }, ...seeThrough };
  const mat =
    def.sheen || clearcoat
      ? new THREE.MeshPhysicalMaterial({
          ...params,
          sheen: def.sheen ?? 0,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35),
          clearcoat,
          clearcoatRoughness: polish === "gloss" ? 0.06 : def.id === "ceramic" ? 0.04 : 0.25,
        })
      : new THREE.MeshStandardMaterial(params);
  if (plain) return mat;
  const detail = detailTexture(def);
  return map || detail ? makeTriplanar(mat, tileOf(def), detail) : mat;
}
const tileOf = (def: SurfaceFinishDef) => PICTURES[def.id]?.tileCm ?? def.tileCm;

/** One material shared by everything of the same look, for the many small things in a room. Never dispose of it. */
const shared = new Map<string, THREE.MeshStandardMaterial>();
export function sharedSurface(color: string, id: SurfaceFinishId, polish?: Polish): THREE.MeshStandardMaterial {
  const key = `${color}|${id}|${polish ?? ""}`;
  let m = shared.get(key);
  if (!m) shared.set(key, (m = surfaceMaterial(color, id, { roughness: 0.6 }, polish)));
  return m;
}

/**
 * A material for something no finish was chosen for: cloth where it is as dull
 * as cloth, wood where it is the colour of wood, paint otherwise. The weave or
 * grain is laid under the exact colour picked, which on average stays as it is.
 */
export function naturalMaterial(color: string, look: { roughness: number; metalness?: number }, cloth: SurfaceFinishId = "linen"): THREE.MeshStandardMaterial {
  const guess = likelyFinish(new THREE.Color(color), look.roughness, look.metalness ?? 0);
  if (!guess || guess === "brushmarks") return surfaceMaterial(color, undefined, look);
  const id = guess === "linen" ? cloth : guess;
  const map = surfaceTexture(surfaceFinish(id));
  if (!map) return surfaceMaterial(color, undefined, look);
  const m = new THREE.MeshStandardMaterial({ color, roughness: look.roughness, metalness: look.metalness ?? 0, map, userData: { finish: id } });
  return makeTriplanar(m, PICTURES[id].tileCm, detailTexture(surfaceFinish(id)), 1 / NEAR_WHITE);
}
