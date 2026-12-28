"use client";

import * as React from "react";
import * as THREE from "three";
import { invalidate } from "@react-three/fiber";
import type { FloorMaterialId, SurfaceFinishId } from "@/lib/types";
import { floorTexture } from "@/lib/materials/floors";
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

/** Swap UV texturing for object-space triplanar texturing of `map`. */
export function makeTriplanar(material: THREE.MeshStandardMaterial, tileCm: number) {
  const scale = { value: 1 / tileCm };
  material.userData.tileCm = tileCm;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = scale;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTriPos = position;\nvTriNormal = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nuniform float uTriScale;")
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
          vec3 triW = pow(abs(normalize(vTriNormal)), vec3(4.0));
          triW /= (triW.x + triW.y + triW.z + 1e-5);
          vec4 triX = texture2D(map, vTriPos.zy * uTriScale);
          vec4 triY = texture2D(map, vTriPos.xz * uTriScale);
          vec4 triZ = texture2D(map, vTriPos.xy * uTriScale);
          diffuseColor *= triX * triW.x + triY * triW.y + triZ * triW.z;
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
  return map ? makeTriplanar(mat, PICTURES[def.id]?.colour ? PICTURES[def.id].tileCm : def.tileCm) : mat;
}
