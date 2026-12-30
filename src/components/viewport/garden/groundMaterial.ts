"use client";

import * as THREE from "three";
import type { FloorMaterialId, Laying } from "@/lib/types";
import { finishDef, isCustomLaid, layTile, layingOf } from "@/lib/garden/laying";
import { drawLaid } from "@/lib/materials/grounds";
import { floorMaterial, floorTexture } from "@/lib/materials/floors";
import { MATT } from "./gardenMaterials";
import { NOISE, TINT } from "./variation";

/**
 * Ground outdoors: the material's own picture at real size, with broad, soft
 * lighter and darker patches over it (worked out from the position in the
 * world), so a large lawn or patio doesn't look like a repeated tile.
 * Geometry UVs are in centimetres.
 */

/** How strongly the patches show. Grass and soil vary a lot; paving a little. */
const patchiness = (id: FloorMaterialId) => (id === "lawn" || id === "meadow" || id === "soil" || id === "bark" ? 0.34 : id === "artificial-grass" ? 0.08 : 0.14);

const growing = (id: FloorMaterialId) => id === "lawn" || id === "meadow" || id === "soil" || id === "bark";

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** How many sunken roads the ground outside can be left open over. */
export const MAX_ROADS = 4;

/** How many chosen looks are kept ready. */
const KEPT = 40;
const custom = new Map<string, THREE.MeshStandardMaterial>();

/** Paving, boards or loose ground with its own colour, size, pattern, joints and finish. */
export function groundAs(id: FloorMaterialId, laying?: Laying): THREE.MeshStandardMaterial {
  const l = layingOf(id, laying);
  if (!laying || !isCustomLaid(laying) || (!l && !laying.color)) return groundMaterial(id);
  const key = JSON.stringify(l ? [id, l.color, l.longCm, l.wideCm, l.jointCm, l.jointColor, l.pattern, l.finish, l.turnDeg] : [id, laying.color]);
  const hit = custom.get(key);
  if (hit) {
    custom.delete(key);
    custom.set(key, hit);
    return hit;
  }
  let m: THREE.MeshStandardMaterial;
  if (l) {
    const tile = layTile(l);
    const most = window.matchMedia?.("(pointer: coarse)").matches ? 1024 : 2048;
    const canvas = document.createElement("canvas");
    // boards need their detail across, not along
    canvas.width = Math.round(Math.min(most, tile.wCm * (l.kind === "deck" && l.pattern !== "herringbone" ? 2 : 5)));
    canvas.height = Math.round(Math.min(most, tile.dCm * 5));
    drawLaid(canvas.getContext("2d")!, canvas.width, canvas.height, l);
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.repeat.set(1 / tile.wCm, 1 / tile.dCm);
    map.rotation = (-l.turnDeg * Math.PI) / 180;
    const f = finishDef(l.finish);
    m = make(id, map, f.roughness, f.bump);
  } else {
    m = make(id, pictureOf(id), floorMaterial(id).roughness, 1.4);
    // the picture's own colour, shifted to the one chosen
    const from = new THREE.Color(floorMaterial(id).swatch);
    const to = new THREE.Color(laying.color);
    m.color.setRGB(Math.min(4, to.r / Math.max(0.01, from.r)), Math.min(4, to.g / Math.max(0.01, from.g)), Math.min(4, to.b / Math.max(0.01, from.b)));
  }
  custom.set(key, m);
  if (custom.size > KEPT) {
    const [old, was] = custom.entries().next().value!;
    custom.delete(old);
    // anything still showing it draws it again from its picture
    was.map?.dispose();
    was.dispose();
  }
  return m;
}

function pictureOf(id: FloorMaterialId): THREE.Texture {
  const def = floorMaterial(id);
  const map = floorTexture(id).clone();
  map.repeat.set(1 / def.tileCm, 1 / (def.tileDCm ?? def.tileCm));
  map.rotation = def.rotation ?? 0;
  map.needsUpdate = true;
  return map;
}

/** `fade`: the ground outside the garden, which melts into the sky's colour far away. `holes`: rectangles (x0, z0, x1, z1, in its own frame) left open in it. */
export function groundMaterial(id: FloorMaterialId, fade?: { value: THREE.Color }, holes?: { value: THREE.Vector4[] }): THREE.MeshStandardMaterial {
  const hit = fade ? undefined : cache.get(id);
  if (hit) return hit;
  const l = layingOf(id);
  const m = make(id, pictureOf(id), floorMaterial(id).roughness, l && floorMaterial(id).tileDCm ? finishDef(l.finish).bump : 1.4, fade, holes);
  if (!fade) cache.set(id, m);
  return m;
}

function make(id: FloorMaterialId, map: THREE.Texture, roughness: number, bumpScale: number, fade?: { value: THREE.Color }, holes?: { value: THREE.Vector4[] }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale, roughness, metalness: 0 });
  const amount = patchiness(id).toFixed(3);
  const worn = !growing(id) && id !== "artificial-grass";
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vGroundPos;${holes ? "varying vec2 vGroundOwn;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGroundPos = (modelMatrix * vec4(position, 1.0)).xyz;${holes ? "vGroundOwn = position.xz;" : ""}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vGroundPos;\n${NOISE}${TINT}${fade ? "uniform vec3 uFar;" : ""}${holes ? `uniform vec4 uHoles[${MAX_ROADS}]; varying vec2 vGroundOwn;` : ""}`)
      .replace(
        "#include <map_fragment>",
        `${holes ? `for (int i = 0; i < ${MAX_ROADS}; i++) if (vGroundOwn.x > uHoles[i].x && vGroundOwn.y > uHoles[i].y && vGroundOwn.x < uHoles[i].z && vGroundOwn.y < uHoles[i].w) discard;` : ""}
        #include <map_fragment>
        float gp = gNoise(vGroundPos.xz * 0.55) * 0.5 + gNoise(vGroundPos.xz * 1.7 + 9.0) * 0.32 + gNoise(vGroundPos.xz * 5.0 + 3.0) * 0.18;
        diffuseColor.rgb *= gTint((gp - 0.5) * 2.0 * ${amount});${worn ? `
        // where rain has stood: a darker bloom with a soft edge, a little smoother than the dry stone round it
        float gStain = smoothstep(0.56, 0.8, gNoise(vGroundPos.xz * 1.15 + 21.0) * 0.7 + gNoise(vGroundPos.xz * 6.3) * 0.3);
        diffuseColor.rgb *= 1.0 - gStain * 0.13;` : ""}`,
      );
    if (worn) s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - gStain * 0.16;");
    if (growing(id)) s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", MATT);
    if (holes) s.uniforms.uHoles = holes;
    if (fade) {
      s.uniforms.uFar = fade;
      s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, uFar, smoothstep(30.0, 165.0, length(vGroundPos.xz)));\n#include <opaque_fragment>");
    }
  };
  m.customProgramCacheKey = () => `ground:${amount}:${!!fade}:${!!holes}:${growing(id)}:${worn}`;
  return m;
}
