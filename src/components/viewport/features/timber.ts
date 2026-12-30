import * as React from "react";
import * as THREE from "three";
import type { FittingFinish, SurfaceFinishId } from "@/lib/types";
import { surfaceFinish } from "@/lib/materials/surfaces";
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
export function useTimber(color: string, finish: SurfaceFinishId | undefined, roughness: number) {
  const mats = React.useMemo(() => {
    if (!finish) {
      const paint = new THREE.MeshStandardMaterial({ color, roughness, userData: { finish: "brushmarks" } });
      return { up: paint, across: paint };
    }
    const across = surfaceMaterial(color, finish, { roughness });
    across.userData = { ...across.userData, grain: 0 };
    return { up: grainUp(surfaceMaterial(color, finish, { roughness })), across };
  }, [color, finish, roughness]);
  React.useEffect(() => () => [mats.up, mats.across].forEach((m) => m.dispose()), [mats]);
  return mats;
}

/** The metal of handles and hinges. */
export function useFittings(finish: FittingFinish | undefined, nickel: THREE.MeshStandardMaterial) {
  const other = React.useMemo(() => (finish && finish !== "nickel" ? surfaceMaterial(surfaceFinish(finish).swatch!, finish, { roughness: 0.3 }) : null), [finish]);
  React.useEffect(() => () => other?.dispose(), [other]);
  return other ?? nickel;
}
