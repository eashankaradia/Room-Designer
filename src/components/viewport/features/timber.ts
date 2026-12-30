import * as React from "react";
import * as THREE from "three";
import type { FittingFinish, GlassKind, GlassLines, SurfaceFinishId } from "@/lib/types";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { glassOf } from "../materials";
import { surfaceMaterial } from "../surfaceMaterials";

/** Turns a wood's pattern, so its grain runs up a part instead of along it: merged parts have no grain of their own (see makeTriplanar). */
export function grainUp(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("attribute vec3 grain;", "const vec3 grain = vec3(1.0, 0.0, 0.0);");
  };
  m.customProgramCacheKey = () => `${key} up`;
  m.userData = { ...m.userData, grain: 1 };
  return m;
}

/** What a door or window frame is made of: `up` for upright parts, `across` for level ones, so wood grain follows both. Paint is the same for the two. */
export function useTimber(color: string, finish: SurfaceFinishId | undefined, roughness: number, metal = false) {
  const mats = React.useMemo(() => {
    if (metal) {
      const coated = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.45 });
      return { up: coated, across: coated };
    }
    if (!finish) {
      const paint = new THREE.MeshStandardMaterial({ color, roughness, userData: { finish: "brushmarks" } });
      return { up: paint, across: paint };
    }
    const across = surfaceMaterial(color, finish, { roughness });
    across.userData = { ...across.userData, grain: 0 };
    return { up: grainUp(surfaceMaterial(color, finish, { roughness })), across };
  }, [color, finish, roughness, metal]);
  React.useEffect(() => () => [mats.up, mats.across].forEach((m) => m.dispose()), [mats]);
  return mats;
}

/** The glass of a window or door: the room's own when it is clear. */
export function useGlass(kind: GlassKind | undefined, clear: THREE.Material) {
  const other = React.useMemo(() => (kind === "tinted" || kind === "frosted" ? glassOf(kind) : null), [kind]);
  React.useEffect(() => () => other?.dispose(), [other]);
  return other ?? clear;
}

/** The metal of handles and hinges. */
export function useFittings(finish: FittingFinish | undefined, nickel: THREE.MeshStandardMaterial) {
  const other = React.useMemo(() => (finish && finish !== "nickel" ? surfaceMaterial(surfaceFinish(finish).swatch!, finish, { roughness: 0.3 }) : null), [finish]);
  React.useEffect(() => () => other?.dispose(), [other]);
  return other ?? nickel;
}

/** Strips on the glass: lead looks dark against the light, unless they have a colour of their own. */
export function useStrips(f: { lines?: GlassLines }, lead: THREE.Material) {
  const color = f.lines?.color;
  const own = React.useMemo(() => (color ? new THREE.MeshStandardMaterial({ color, roughness: 0.5 }) : null), [color]);
  React.useEffect(() => () => own?.dispose(), [own]);
  return own ?? lead;
}
