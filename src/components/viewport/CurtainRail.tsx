"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CurtainHanging } from "@/lib/curtains";
import { Box } from "./primitives";

/** How far below the middle of the pole or track the fabric starts (cm). */
export const FABRIC_BELOW: Record<CurtainHanging, number> = { pole: 3, track: 1.7 };

/**
 * What curtains hang from, in cm: x along the wall, y up, z out from it. The
 * fabric runs from x0 to x1; a pole carries on a little past it, but not
 * beyond min and max (the ends of the wall). Each curtain starts at one of
 * panels and has a ring or glider at every fold.
 */
export function CurtainRail({ hanging, x0, x1, y, z, wallZ = 0, min = -Infinity, max = Infinity, panels, panelW, folds, material }: { hanging: CurtainHanging; x0: number; x1: number; y: number; z: number; wallZ?: number; min?: number; max?: number; panels: number[]; panelW: number; folds: number; material: THREE.Material }) {
  const at = panels.flatMap((p) => Array.from({ length: folds }, (_, i) => (p + ((i + 0.5) / folds) * panelW).toFixed(1))).join(" ");
  // all the rings (or gliders) are one shape, so a wide window costs no more to draw
  const hookGeo = React.useMemo(() => {
    const one = hanging === "pole" ? new THREE.TorusGeometry(2.3, 0.35, 6, 16).rotateY(Math.PI / 2).translate(0, -0.8, 0) : new THREE.BoxGeometry(0.5, 1.2, 0.8).translate(0, -1.4, 0);
    const all = at ? at.split(" ").map((x) => one.clone().translate(Number(x), 0, 0)) : [];
    const merged = all.length ? mergeGeometries(all) : new THREE.BufferGeometry();
    for (const g of all) g.dispose();
    one.dispose();
    return merged;
  }, [at, hanging]);
  React.useEffect(() => () => hookGeo.dispose(), [hookGeo]);

  if (hanging === "track") {
    const a = Math.max(min, x0 - 0.8);
    const b = Math.min(max, x1 + 0.8);
    const brackets = Math.max(2, Math.ceil((b - a) / 70) + 1);
    return (
      <group>
        <Box x0={a} x1={b} y0={y - 1} y1={y + 1} z0={z - 1.4} z1={z + 1.4} material={material} castShadow />
        {Array.from({ length: brackets }, (_, i) => a + 4 + (i / (brackets - 1)) * (b - a - 8)).map((x) => (
          <Box key={x} x0={x - 0.9} x1={x + 0.9} y0={y - 0.5} y1={y + 0.9} z0={wallZ} z1={z - 1} material={material} castShadow={false} />
        ))}
        <mesh geometry={hookGeo} material={material} position={[0, y, z]} />
      </group>
    );
  }
  const a = Math.max(min, x0 - 6);
  const b = Math.min(max, x1 + 6);
  return (
    <group>
      <mesh position={[(a + b) / 2, y, z]} rotation={[0, 0, Math.PI / 2]} material={material} castShadow>
        <cylinderGeometry args={[1.4, 1.4, b - a, 12]} />
      </mesh>
      {[a, b]
        .filter((x) => x - 2.4 >= min && x + 2.4 <= max)
        .map((x) => (
          <mesh key={x} position={[x, y, z]} material={material}>
            <sphereGeometry args={[2.4, 12, 10]} />
          </mesh>
        ))}
      {[Math.max(a + 1, x0 - 1), Math.min(b - 1, x1 + 1)].map((x) => (
        <Box key={`b${x}`} x0={x - 0.8} x1={x + 0.8} y0={y - 1} y1={y + 1} z0={wallZ} z1={z} material={material} castShadow={false} />
      ))}
      <mesh geometry={hookGeo} material={material} position={[0, y, z]} />
    </group>
  );
}
