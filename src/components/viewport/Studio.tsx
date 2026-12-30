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

/** How bright the walls stand in what shiny things reflect, where a white one is 1. */
const SHELL = 0.16;
/** What the walls in the reflections add to the light on everything, as a hemisphere light would count it: take this off that light. */
export const SHELL_FILL = SHELL * 0.72 * Math.PI;

/** The room's own colours, for metal and glazes to reflect instead of darkness. */
export interface RoomColours {
  wall: string;
  floor: string;
  ceiling: string;
}

/** The walls, floor and ceiling as a plain box round everything, in the room's colours but always about as bright. */
function shell({ wall, floor, ceiling }: RoomColours) {
  const shade = (hex: string, bright: number) => {
    const c = new THREE.Color(hex);
    const lum = Math.max(0.02, c.r * 0.21 + c.g * 0.72 + c.b * 0.07);
    // the hue of the surface, at a set brightness, so that the colour of a wall never changes how light the room is
    return c.multiplyScalar(1 / lum).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(bright * SHELL);
  };
  const side = shade(wall, 0.72);
  const faces = [side, side, shade(ceiling, 1.0), shade(floor, 0.44), side, side];
  return (
    <mesh scale={[24, 10, 24]} position={[0, 2, 0]}>
      <boxGeometry />
      {faces.map((color, i) => (
        <meshBasicMaterial key={i} attach={`material-${i}`} color={color} side={THREE.BackSide} toneMapped={false} />
      ))}
    </mesh>
  );
}

/** The soft lamps shiny things reflect, `intensity` strong, in a room of these `colours`. `next`: the plainer set for a room seen through a doorway. */
export function Studio({ intensity, next = false, colours }: { intensity: number; next?: boolean; colours?: RoomColours }) {
  const scene = useThree((s) => s.scene);
  const { wall, floor, ceiling } = colours ?? {};
  // new elements only when a colour changes (see above)
  const around = React.useMemo(
    () => (next ? NEXT_ROOM : <>{ROOM}{wall && floor && ceiling ? shell({ wall, floor, ceiling }) : null}</>),
    [next, wall, floor, ceiling],
  );
  return (
    <>
      <Environment resolution={next ? 64 : 128} frames={1}>
        {around}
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
