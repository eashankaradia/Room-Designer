"use client";

import * as React from "react";
import * as THREE from "three";
import { invalidate } from "@react-three/fiber";
import type { FloorMaterialId, SurfaceFinishId } from "@/lib/types";
import { floorTexture } from "@/lib/materials/floors";
import { likelyFinish } from "@/lib/materials/likely";
import pictures from "@/lib/materials/textures.json";
import { surfaceFinish, type SurfaceFinishDef } from "@/lib/materials/surfaces";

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

const PICTURES = pictures as Record<string, { tileCm: number; gain?: number; colour?: boolean }>;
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
const reliefFrom = (height: string, depth: string) => `{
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

/** How deep the weave or grain looks, in cm from its darkest thread to its palest. Fine: at a distance it fades out by itself. */
const RELIEF: Partial<Record<SurfaceFinishId, number>> = {
  linen: 0.1, wool: 0.16, boucle: 0.34, chenille: 0.22, tweed: 0.16, herringbone: 0.12, corduroy: 0.3, velvet: 0.05, suede: 0.05, stripe: 0.06, check: 0.06,
  leather: 0.06, knit: 0.7, waffle: 0.4, quilted: 0.5, wicker: 0.4, rattan: 0.3,
  oak: 0.03, ash: 0.03, walnut: 0.025, darkOak: 0.03, pine: 0.02, teak: 0.025, cherry: 0.015, whitewashed: 0.04, reclaimed: 0.08,
};

/**
 * Swap UV texturing for object-space triplanar texturing of `map`. Pale threads
 * stand proud of dark ones (`reliefCm`), read off the picture itself, so relief
 * costs no more pictures. `gain` brightens it, for a colour that has to come
 * out exactly as picked. A part made by `board` (see furniture/board.ts) also
 * says which way its grain runs and where in the tree it was cut from.
 */
export function makeTriplanar(material: THREE.MeshStandardMaterial, tileCm: number, reliefCm = 0, gain = 1) {
  const uniforms = { uTriScale: { value: 1 / tileCm }, uTriRelief: { value: reliefCm / 100 }, uTriGain: { value: gain } };
  material.userData.tileCm = tileCm;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 grain;\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTriPos = position;
        vTriNormal = normal;
        // grain runs along x unless the part says otherwise: 1 for y, 2 for z
        if (grain.x > 1.5) { vTriPos = vTriPos.zyx; vTriNormal = vTriNormal.zyx; }
        else if (grain.x > 0.5) { vTriPos = vTriPos.yxz; vTriNormal = vTriNormal.yxz; }
        vTriPos += vec3(grain.y, grain.z, grain.y * 0.37 + grain.z);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nuniform float uTriScale;\nuniform float uTriRelief;\nuniform float uTriGain;")
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
          vec3 triW = pow(abs(normalize(vTriNormal)), vec3(4.0));
          triW /= (triW.x + triW.y + triW.z + 1e-5);
          vec4 triX = texture2D(map, vTriPos.zy * uTriScale);
          vec4 triY = texture2D(map, vTriPos.xz * uTriScale);
          vec4 triZ = texture2D(map, vTriPos.xy * uTriScale);
          vec4 triC = triX * triW.x + triY * triW.y + triZ * triW.z;
          diffuseColor.rgb *= triC.rgb * uTriGain;
        #endif`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #ifdef USE_MAP
        if (uTriRelief > 0.0) ${reliefFrom("triC.g", "uTriRelief")}
        #endif`,
      );
  };
  material.customProgramCacheKey = () => "triplanar";
  return material;
}

/** A material for a finish tinted by `color`. Plain finishes use `fallback` roughness/metalness. */
export function surfaceMaterial(
  color: string,
  id: SurfaceFinishId | undefined,
  fallback: { roughness: number; metalness?: number },
): THREE.MeshStandardMaterial {
  const def = surfaceFinish(id);
  if (def.id === "plain") return new THREE.MeshStandardMaterial({ color, roughness: fallback.roughness, metalness: fallback.metalness ?? 0, userData: { finish: "plain" } });
  const map = surfaceTexture(def);
  const physical = def.sheen || def.clearcoat;
  const seeThrough = def.opacity === undefined ? {} : { transparent: true, opacity: def.opacity, depthWrite: false };
  const params = { color, roughness: def.roughness, metalness: def.metalness, map, userData: { finish: def.id }, ...seeThrough };
  const mat = physical
    ? new THREE.MeshPhysicalMaterial({
        ...params,
        sheen: def.sheen ?? 0,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35),
        clearcoat: def.clearcoat ?? 0,
        clearcoatRoughness: 0.25,
      })
    : new THREE.MeshStandardMaterial(params);
  return map ? makeTriplanar(mat, PICTURES[def.id]?.colour ? PICTURES[def.id].tileCm : def.tileCm, RELIEF[def.id]) : mat;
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
  return makeTriplanar(m, PICTURES[id].tileCm, RELIEF[id], 1 / NEAR_WHITE);
}
