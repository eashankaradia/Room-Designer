"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Studio } from "@/components/viewport/Studio";
import { surfaceMaterial } from "@/components/viewport/surfaceMaterials";
import { SWATCHES, SWATCH_COLUMNS, SWATCH_ROWS, swatchColour } from "@/lib/materials/swatches";
import { surfaceFinish } from "@/lib/materials/surfaces";
import type { SurfaceFinishId } from "@/lib/types";

/** Drawn at twice the size and scaled down by scripts/materials/swatches.mjs. */
const CELL = 256;
/** How far apart the balls stand and how big they are, in cm: small enough for a weave to show. */
const APART = 15;
const BALL = 6.6;
const COLOURS = { wall: "#efe9df", floor: "#b99a73", ceiling: "#ffffff" };

/** Where on the slab each marble shows a vein, in cm. */
const VEINS: Partial<Record<SurfaceFinishId, [number, number]>> = { marble: [49, 95], greenMarble: [74, 20], blackMarble: [22, 78] };

function Ball({ id, x, y }: { id: SurfaceFinishId; x: number; y: number }) {
  const material = React.useMemo(() => {
    const m = surfaceMaterial(swatchColour(id), id, { roughness: 0.6 });
    // metal shows only what is round it: here, the picture's pale ground, which isn't in the reflections
    if (surfaceFinish(id).group === "Metal" && id !== "blackMetal") m.emissive.set(swatchColour(id)).multiplyScalar(0.13);
    return m;
  }, [id]);
  // the pattern is laid by where a point is on the shape, so moving the shape inside its mesh chooses which bit shows
  const [u, v] = VEINS[id] ?? [0, 0];
  const geometry = React.useMemo(() => new THREE.SphereGeometry(BALL, 64, 48).translate(u, v, 0), [u, v]);
  return (
    <group position={[x, y, 0]} rotation={[0.25, -0.35, 0]}>
      <mesh position={[-u, -v, 0]} geometry={geometry} material={material} />
    </group>
  );
}

/** The picture of every material in the picker, as one sheet. */
export default function Page() {
  return (
    <div style={{ width: SWATCH_COLUMNS * CELL, height: SWATCH_ROWS * CELL, background: "#f4f1eb" }} data-testid="swatches">
      <Canvas orthographic dpr={1} gl={{ preserveDrawingBuffer: true, alpha: true }} camera={{ position: [0, 0, 5], zoom: (CELL * 100) / APART, near: 0.1, far: 10 }}>
        <hemisphereLight args={["#ffffff", "#b8a990", 0.9]} />
        <directionalLight position={[-3, 5, 4]} intensity={2.4} />
        <Studio intensity={0.75} colours={COLOURS} />
        <group scale={0.01}>
          {SWATCHES.map((id, i) => (
            <Ball key={id} id={id} x={((i % SWATCH_COLUMNS) - (SWATCH_COLUMNS - 1) / 2) * APART} y={-(Math.floor(i / SWATCH_COLUMNS) - (SWATCH_ROWS - 1) / 2) * APART} />
          ))}
        </group>
      </Canvas>
    </div>
  );
}
