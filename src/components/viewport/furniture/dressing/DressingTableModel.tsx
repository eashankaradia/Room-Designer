"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { mirrorWings, tableDesign } from "@/lib/furniture/dressingTable";
import { Contents } from "../storage/Contents";
import { Parts, type DressingMats } from "./DressingModel";
import { buildDressingTable, type BuiltDesign } from "./buildDressingTable";

export function DressingTableBody({ p, m, fronts }: { p: FurniturePlacement; m: DressingMats; fronts: THREE.Material }) {
  const design = tableDesign(p) as BuiltDesign;
  const { widthCm, depthCm, heightCm } = p;
  const { withMirror } = p.params;
  const parts = React.useMemo(() => buildDressingTable(design, { widthCm, depthCm, heightCm }, withMirror), [design, widthCm, depthCm, heightCm, withMirror]);
  const mats = React.useMemo(() => ({ ...m, fabric: fronts }), [m, fronts]);
  return (
    <group>
      <Parts parts={parts} m={mats} />
      <Contents p={p} />
    </group>
  );
}

/** Pale silver, lit mostly by the room itself, so it goes dark when the room does. */
const wingGlass = new THREE.MeshStandardMaterial({ color: "#c3d0d4", roughness: 0.22, metalness: 0.15, envMapIntensity: 0.4 });

/**
 * The side panels of a three-part mirror. Only the middle one is a true mirror:
 * each of those has the room drawn again, so these are polished instead.
 */
export function MirrorWings({ mirror, m }: { mirror: { w: number; h: number; d: number; band: number }; m: THREE.Material }) {
  const { w, h, turn } = mirrorWings(mirror);
  const f = Math.min(3, mirror.band);
  const t = mirror.d * 0.8;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * mirror.w) / 2, 0, 0]} rotation={[0, -s * turn, 0]}>
          <mesh position={[(s * w) / 2, h / 2, 0]} material={m} castShadow receiveShadow>
            <boxGeometry args={[w, h, t]} />
          </mesh>
          <mesh position={[(s * w) / 2, h / 2, t / 2 + 0.15]} material={wingGlass} receiveShadow>
            <planeGeometry args={[w - 2 * f, h - 2 * f]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** What a round mirror stands in, so it doesn't balance on its edge. */
export function MirrorFoot({ w, m }: { w: number; m: THREE.Material }) {
  return (
    <mesh position={[0, 1, 0.4]} material={m} castShadow receiveShadow>
      <boxGeometry args={[Math.min(34, w * 0.5), 2, 6]} />
    </mesh>
  );
}
