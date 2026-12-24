"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

/*
 * Kept as they are from one render to the next: Drei draws the surroundings
 * and blurs them for every roughness again whenever its children are new
 * elements, which stopped a phone for a moment at every edit to the room.
 */
const TOP = <Lightformer form="circle" intensity={2} color="#ffffff" position={[0, 12, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />;
const NORTH = <Lightformer form="rect" intensity={1.5} color="#fff4e6" position={[0, 6, -8]} scale={[16, 6, 1]} />;
const ROOM = (
  <>
    {NORTH}
    <Lightformer form="rect" intensity={0.8} color="#e8eef4" position={[8, 4, 6]} scale={[10, 4, 1]} />
    {TOP}
  </>
);
const NEXT_ROOM = (
  <>
    {NORTH}
    {TOP}
  </>
);

/** The soft lamps shiny things reflect, `intensity` strong. `next`: the plainer set for a room seen through a doorway. */
export function Studio({ intensity, next = false }: { intensity: number; next?: boolean }) {
  const scene = useThree((s) => s.scene);
  return (
    <>
      <Environment resolution={next ? 64 : 128} frames={1}>
        {next ? NEXT_ROOM : ROOM}
      </Environment>
      <SceneShine scene={scene} intensity={intensity} />
    </>
  );
}

/** Drei only sets the strength when it draws the surroundings, so set it here, after it has. */
function SceneShine({ scene, intensity }: { scene: THREE.Scene; intensity: number }) {
  React.useLayoutEffect(() => {
    scene.environmentIntensity = intensity;
  });
  return null;
}
