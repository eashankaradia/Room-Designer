"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { hangsOnWall, placementFromPreset, type FurniturePreset } from "@/lib/furniture/catalog";
import { switched } from "@/lib/furniture/switches";
import { defaultRoomLighting, isLight, lampOf } from "@/lib/lighting";
import { HouseRoomContext } from "../viewport/houseContext";
import { FurnitureModel } from "../viewport/furniture/models";
import { LightingContext } from "../viewport/lightingContext";

/** The plain backdrop: a dimmer one for lights, which are shown switched on. */
const STAGE_COLOR = "#e5ded3";
const DIM_COLOR = "#857c71";

/** On its own, so its mirrors are plain shiny glass: there is no room for them to show. */
const ALONE = { onOpen: () => {} };
/** Lamps are shown switched on. */
/** Shown switched on in their pictures. */
const SCREENS = new Set(["tv", "monitor", "laptop"]);
const LIGHTS_ON = { room: { ...defaultRoomLighting(), fixtures: 1, overhead: true }, shadowIds: new Set<string>() };
/** What shiny things and mirror glass reflect: a pale room with soft lamps in it. Kept as it is, so it is only drawn once. */
const SURROUNDINGS = (
  <>
    <mesh scale={50}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshBasicMaterial color="#a9abaa" side={THREE.BackSide} />
    </mesh>
    <Lightformer form="rect" intensity={2.5} color="#ffffff" position={[-6, 6, 8]} scale={[7, 10, 1]} />
    <Lightformer form="rect" intensity={1.2} color="#f4ead9" position={[9, 3, 4]} scale={[4, 10, 1]} />
    <Lightformer form="circle" intensity={2} color="#ffffff" position={[0, 12, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
  </>
);
/** Cord shown above a light or plant that hangs. */
const CORD_CM = 25;
const EMPTY_ROOM = { lengthCm: 2000, widthCm: 2000, ceilingHeightCm: 240, furniture: [] };

type Stand = "floor" | "wall" | "ceiling";

function standOf(p: FurniturePreset): Stand {
  if (hangsOnWall(p)) return "wall";
  const lamp = isLight(p) ? lampOf(p) : null;
  return p.params.hanging || lamp === "pendant" || lamp === "ceiling" || lamp === "spot" ? "ceiling" : "floor";
}

/** Where to look from: the front and a little to the side, higher for something flat on the floor. */
function lookFrom(p: FurniturePreset, stand: Stand): THREE.Vector3 {
  if (stand === "wall") return new THREE.Vector3(0.42, 0.2, 1);
  // flat on the ceiling: seen from below
  if (stand === "ceiling" && p.category === "household" && p.heightCm < Math.max(p.widthCm, p.depthCm)) return new THREE.Vector3(0.4, -1, 0.85);
  if (stand === "ceiling") return new THREE.Vector3(0.42, isLight(p) && p.params.lamp !== "pendant" ? -0.35 : 0.08, 1);
  if (p.heightCm < Math.min(p.widthCm, p.depthCm) * 0.12) return new THREE.Vector3(0.3, 1, 0.85);
  return new THREE.Vector3(0.55, 0.45, 1);
}

/**
 * One piece on its own on a plain backdrop, lit softly, with the camera as close
 * as shows all of it. Goes inside a Canvas; `onFramed` gets the middle of the piece,
 * for controls to turn round.
 */
export function PieceStage({ preset, onFramed }: { preset: FurniturePreset; onFramed?: (middle: THREE.Vector3) => void }) {
  const get = useThree((s) => s.get);
  const piece = React.useRef<THREE.Group>(null);
  const sun = React.useRef<THREE.DirectionalLight>(null);
  const stand = standOf(preset);
  const fixed = stand === "ceiling" && isLight(preset) && lampOf(preset) !== "pendant";
  const backdrop = isLight(preset) ? DIM_COLOR : STAGE_COLOR;
  const item = React.useMemo(() => {
    const p = placementFromPreset(preset, EMPTY_ROOM);
    // a hood drawn up to the ceiling keeps the height it has there; everything else starts from the ground
    return { ...p, id: preset.id, elevationCm: 0, params: SCREENS.has(p.category) ? switched(p, true) : p.params };
  }, [preset]);

  // measured as drawn, and again when a person or a car that is fetched arrives
  const framed = React.useRef("");
  const frame = React.useCallback(() => {
    const { camera, size, invalidate } = get();
    if (!piece.current || !sun.current) return;
    // before the first picture nothing round it has been given its scale yet
    piece.current.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(piece.current);
    if (box.isEmpty()) return;
    const key = [...box.min.toArray(), ...box.max.toArray(), size.width, size.height].map((n) => n.toFixed(3)).join();
    if (key === framed.current) return;
    framed.current = key;
    const middle = frameBox(camera as THREE.PerspectiveCamera, box, lookFrom(preset, stand), size.width / size.height);
    const reach = box.getSize(new THREE.Vector3()).length();
    const { shadow, target } = sun.current;
    sun.current.position.copy(middle).add(new THREE.Vector3(-0.45, 1, stand === "wall" ? 1.1 : 0.55).normalize().multiplyScalar(reach * 2));
    target.position.copy(middle);
    target.updateMatrixWorld();
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.1, far: reach * 5 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = reach * 0.004;
    onFramed?.(middle);
    invalidate();
  }, [get, preset, stand, onFramed]);
  React.useEffect(() => {
    frame();
    const id = setInterval(frame, 200);
    return () => clearInterval(id);
  }, [frame]);

  return (
    <>
      <color attach="background" args={[backdrop]} />
      <hemisphereLight args={["#ffffff", "#b9ad9c", 0.8]} />
      <directionalLight ref={sun} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-radius={5} />
      <Environment resolution={128} frames={1} environmentIntensity={0.8}>
        {SURROUNDINGS}
      </Environment>
      <group scale={0.01}>
        <group ref={piece}>
          <HouseRoomContext.Provider value={ALONE}>
            <LightingContext.Provider value={LIGHTS_ON}>
              <FurnitureModel p={item} ceilingCm={item.heightCm + (fixed ? 0 : CORD_CM)} />
            </LightingContext.Provider>
          </HouseRoomContext.Provider>
        </group>
        {stand !== "ceiling" && (
          <mesh rotation-x={stand === "floor" ? -Math.PI / 2 : 0} position={stand === "floor" ? [0, -0.05, 0] : [0, 0, -item.depthCm / 2 - 0.05]} receiveShadow raycast={() => null}>
            <planeGeometry args={[6000, 6000]} />
            <shadowMaterial opacity={0.2} />
          </mesh>
        )}
        {fixed && (
          // the ceiling, which hides what is let into it
          <mesh rotation-x={Math.PI / 2} position={[0, item.heightCm + 0.05, 0]} raycast={() => null}>
            <planeGeometry args={[6000, 6000]} />
            <meshBasicMaterial color={backdrop} toneMapped={false} />
          </mesh>
        )}
      </group>
    </>
  );
}

/** Put the camera where all of the box shows, seen from `dir`, with a margin. Returns the middle of it. */
function frameBox(camera: THREE.PerspectiveCamera, box: THREE.Box3, dir: THREE.Vector3, aspect: number): THREE.Vector3 {
  const middle = box.getCenter(new THREE.Vector3());
  dir = dir.clone().normalize();
  const place = (dist: number) => {
    camera.position.copy(middle).addScaledVector(dir, dist);
    camera.lookAt(middle);
  };
  place(1);
  const inv = camera.quaternion.clone().invert();
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.88;
  let dist = 0;
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).sub(middle).applyQuaternion(inv);
        dist = Math.max(dist, p.z + Math.abs(p.y) / tan, p.z + Math.abs(p.x) / (tan * aspect));
      }
  place(dist);
  camera.near = dist / 50;
  camera.far = dist * 20;
  camera.updateProjectionMatrix();
  return middle;
}
