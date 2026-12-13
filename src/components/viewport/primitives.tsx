"use client";

import * as React from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";

/**
 * Axis-aligned box given by its extents in the parent's local units (centimetres
 * inside the room group). Material can be a single material or a 6-face array
 * in BoxGeometry order: +x, -x, +y, -y, +z, -z.
 */
export function Box({
  x0, x1, y0, y1, z0, z1, material, castShadow = true, receiveShadow = true, onClick, name,
}: {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  material: THREE.Material | THREE.Material[];
  castShadow?: boolean; receiveShadow?: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  name?: string;
}) {
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);
  const d = Math.abs(z1 - z0);
  if (w < 1e-4 || h < 1e-4 || d < 1e-4) return null;
  return (
    <mesh
      name={name}
      position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]}
      material={material}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      onClick={onClick}
    >
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

/** Ignore clicks that were really the end of a camera drag. */
export function clickHandler(fn: () => void) {
  return (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    e.stopPropagation();
    fn();
  };
}

/** A disposable MeshStandardMaterial that is rebuilt only when `key` changes. */
export function useStandardMaterial(params: THREE.MeshStandardMaterialParameters, key: string) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mat = React.useMemo(() => new THREE.MeshStandardMaterial(params), [key]);
  React.useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}
