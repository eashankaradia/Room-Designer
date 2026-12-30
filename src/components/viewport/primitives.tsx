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
  x0, x1, y0, y1, z0, z1, material, castShadow = true, receiveShadow = true, onClick, name, uvCm = false,
}: {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  material: THREE.Material | THREE.Material[];
  castShadow?: boolean; receiveShadow?: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  name?: string;
  /** UVs in the parent's centimetres, so tiled finishes keep their real size and line up across boxes. */
  uvCm?: boolean;
}) {
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);
  const d = Math.abs(z1 - z0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const cz = (z0 + z1) / 2;
  const geometry = React.useMemo(() => (uvCm ? cmBoxGeometry(w, h, d, cx, cy, cz) : null), [uvCm, w, h, d, cx, cy, cz]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (w < 1e-4 || h < 1e-4 || d < 1e-4) return null;
  return (
    <mesh
      name={name}
      position={[cx, cy, cz]}
      material={material}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      onClick={onClick}
      geometry={geometry ?? undefined}
    >
      {!geometry && <boxGeometry args={[w, h, d]} />}
    </mesh>
  );
}

/**
 * A box whose UVs are its faces' positions in the parent frame (cm): faces
 * facing ±Z use (x, y), ±X use (z, y), ±Y use (x, z).
 */
export function cmBoxGeometry(w: number, h: number, d: number, cx: number, cy: number, cz: number) {
  const g = new THREE.BoxGeometry(Math.max(w, 1e-4), Math.max(h, 1e-4), Math.max(d, 1e-4));
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const y = pos.getY(i) + cy;
    const z = pos.getZ(i) + cz;
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (nx > 0.5) uv.setXY(i, z, y);
    else if (ny > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true;
  return g;
}

/** Everything of one material in something, gathered into one mesh. */
export function Part({ g, m, cast = true }: { g: THREE.BufferGeometry | null; m: THREE.Material; cast?: boolean }) {
  return g && <mesh geometry={g} material={m} castShadow={cast} receiveShadow />;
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
