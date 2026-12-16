"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshPortalMaterial } from "@react-three/drei";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { wallFrame } from "@/lib/geometry/room";
import { CANDELA_TO_SCENE, kelvinToHex } from "@/lib/lighting";
import { GLASS_T, daylightBounce, daylightSetup, type DaylightSetup } from "@/lib/realisticLight";
import { bounceLux, emittersOf } from "@/lib/lightMap";
import { doorwayM2, openingOf, roomGlow, setupFor, type Doorway, type RoomGlow } from "@/lib/doorways";
import { REFLECTANCE } from "@/lib/realisticLight";
import { surfaceM2 } from "@/lib/geometry/shape";
import { useUIStore } from "@/lib/store/uiStore";
import { HouseRoomContext, RoomRootContext } from "./houseContext";
import { LightingContext, OUTDOOR_GROUND } from "./lightingContext";
import { SHADOW_ONLY_LAYER } from "./RealisticDaylight";
import { RoomScene, wallHidden } from "./RoomScene";
import { SUN_INDOOR_MAX_K, SUN_PATCH_MAX_LUX, outdoorColours } from "./Viewport3D";
import { useDoorways } from "./useDoorways";

/**
 * The rooms on the other side of this room's doors. Each open, ajar or glazed
 * doorway is a window into the next room, drawn as it really is (its walls,
 * furniture, windows and lights, at the same time of day) in a scene of its
 * own, so its lights only light it and ours only light us. Its light comes
 * back through the doorway as a soft glowing panel (realistic lighting only),
 * and ours goes the other way into it.
 *
 * Drawn inside the room's centimetre group.
 */
export function NextDoor({ room }: { room: Room }) {
  const doorways = useDoorways(room);
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const sky = useUIStore((s) => s.settings.sky);
  // the doorways are rebuilt when the camera is swapped (a new view), or they keep drawing the old camera's view
  const cameraKey = useThree((s) => s.camera.uuid);
  const setup = React.useMemo(() => daylightSetup(room, room.lighting, sky), [room, sky]);
  const here = React.useMemo(() => roomGlow(room, room.lighting, setup), [room, setup]);
  if (!doorways.length) return null;
  return (
    <group name="next-door">
      {doorways.map((d) => (
        <React.Fragment key={d.feature.id}>
          {d.seeThrough && <Doorway key={cameraKey} room={room} d={d} realistic={realistic} setup={setup} here={here} />}
          {realistic && d.transmission > 0 && d.glow.luminance > 0 && <DoorwayGlow room={room} d={d} />}
        </React.Fragment>
      ))}
    </group>
  );
}

/** The next room's light coming through the doorway: a soft panel of light filling it, facing into this room. */
function DoorwayGlow({ room, d }: { room: Room; d: Doorway }) {
  const f = wallFrame(room, d.feature.wall);
  const intensity = d.glow.luminance * d.transmission * CANDELA_TO_SCENE;
  if (intensity <= 0.0005) return null;
  const { x0, x1, y0, y1 } = d.rect;
  return (
    <group position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
      <rectAreaLight position={[(x0 + x1) / 2, (y0 + y1) / 2, 0.5]} rotation={[0, Math.PI, 0]} width={(x1 - x0) / 100} height={(y1 - y0) / 100} intensity={intensity} color={kelvinToHex(d.glow.kelvin)} />
    </group>
  );
}

const noop = () => {};

/** One doorway: a pane in the door's opening that shows the next room, seen from wherever the camera is. */
function Doorway({ room, d, realistic, setup, here }: { room: Room; d: Doorway; realistic: boolean; setup: DaylightSetup; here: RoomGlow }) {
  const f = wallFrame(room, d.feature.wall);
  const t = room.wallThicknessCm;
  const { x0, x1, y0, y1 } = d.rect;
  const ref = React.useRef<THREE.Mesh>(null);
  const root = React.useContext(RoomRootContext);
  const wall = d.feature.wall;
  // a cut-away wall takes its doorway with it
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = !wallHidden(camera, root, room, wall, false);
  });
  const next = React.useMemo(() => ({ ...d.next, lighting: d.lighting }), [d.next, d.lighting]);
  const house = React.useMemo(() => ({ onOpen: noop, lit: true, viewFrom: room.id }), [room.id]);
  const lighting = React.useMemo(() => ({ room: d.lighting, shadowIds: new Set<string>() }), [d.lighting]);
  const daylight = Math.min(1, d.lighting.daylight);
  const outdoor = outdoorColours(daylight);
  return (
    <group position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
      {/* at the far face of the wall, so the door's lining, leaf and glass are drawn in front of it */}
      <mesh ref={ref} name="doorway" position={[(x0 + x1) / 2, (y0 + y1) / 2, -t + 0.05]} raycast={() => null}>
        <planeGeometry args={[x1 - x0, y1 - y0]} />
        <MeshPortalMaterial worldUnits events={false} blur={0} resolution={64}>
          <color attach="background" args={[outdoor.background]} />
          <mesh name={OUTDOOR_GROUND} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]}>
            <circleGeometry args={[80, 64]} />
            {realistic ? <meshBasicMaterial color={outdoor.ground} toneMapped={false} /> : <meshStandardMaterial color={outdoor.ground} roughness={1} />}
          </mesh>
          <group position={[d.place.x / CM_PER_UNIT, 0, d.place.z / CM_PER_UNIT]} rotation={[0, (d.place.turnDeg * Math.PI) / 180, 0]}>
            <NextRoomLighting next={next} d={d} realistic={realistic} setup={setup} here={here} />
            <HouseRoomContext.Provider value={house}>
              <LightingContext.Provider value={lighting}>
                <RoomScene room={next} />
              </LightingContext.Provider>
            </HouseRoomContext.Provider>
          </group>
        </MeshPortalMaterial>
      </mesh>
    </group>
  );
}

/**
 * Light for the next room's own scene (inside its turned group): the same sun
 * as here, its even bounced light, and our light coming through the doorway
 * the other way. Unlike the room's own lighting it leaves the renderer's
 * exposure alone: the eye is adjusted to the room you're standing in.
 */
function NextRoomLighting({ next, d, realistic, setup, here }: { next: Room; d: Doorway; realistic: boolean; setup: DaylightSetup; here: RoomGlow }) {
  const L = next.lighting;
  const span = Math.max(next.lengthCm, next.widthCm) / CM_PER_UNIT;
  const lightRef = React.useRef<THREE.DirectionalLight>(null);
  const targetRef = React.useRef<THREE.Object3D>(null);
  const local = setupFor(setup, d.place.turnDeg);
  const [sx, sy, sz] = local.sunDir;
  const dist = span * 2 + 8;
  const r = span / 2 + 2;
  const quality = useUIStore((s) => s.settings.quality);
  const mapSize = quality === "high" ? 2048 : 1024;
  // the other way: this room's light into the next one, through the same doorway
  const through = d.transmission;
  const intoNext = (Math.PI * here.luminance * doorwayM2(d) * through * REFLECTANCE) / (surfaceM2(next) * (1 - REFLECTANCE));
  const bounce = daylightBounce(next, local) + bounceLux(next, emittersOf(next, L)) + intoNext;
  const sunIntensity = realistic ? Math.min(local.sunLux * GLASS_T, SUN_PATCH_MAX_LUX) * CANDELA_TO_SCENE : 2.2 * L.daylight * Math.sqrt(Math.max(0.05, Math.sin((L.sunElevationDeg * Math.PI) / 180)));
  React.useLayoutEffect(() => {
    const l = lightRef.current;
    if (!l) return;
    if (targetRef.current) l.target = targetRef.current;
    const cam = l.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 0.5;
    cam.far = 80;
    if (realistic) cam.layers.enable(SHADOW_ONLY_LAYER);
    else cam.layers.disable(SHADOW_ONLY_LAYER);
    cam.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  }, [r, realistic, sunIntensity > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const twin = wallFrame(next, d.twin.wall);
  const o = openingOf(d.twin);
  const back = here.luminance * through * CANDELA_TO_SCENE;
  const day = Math.min(1, L.daylight);
  const skyC = new THREE.Color("#2a3346").lerp(new THREE.Color("#fff8ee"), day);
  const groundC = new THREE.Color("#3a3530").lerp(new THREE.Color("#e2d6c4"), day);
  const ambient = bounce * CANDELA_TO_SCENE;
  return (
    <>
      <object3D ref={targetRef} />
      {realistic ? (
        <ambientLight intensity={ambient} color="#ffeedd" />
      ) : (
        <>
          <hemisphereLight args={[skyC, groundC, 0.03 + L.ambient * (0.45 + 0.95 * day) * 0.8]} />
          <ambientLight intensity={L.ambient * 0.3 * 0.85} color={skyC} />
        </>
      )}
      {sunIntensity > 0.001 && (
        <directionalLight
          ref={lightRef}
          position={[sx * dist, sy * dist, sz * dist]}
          intensity={sunIntensity}
          color={kelvinToHex(realistic ? Math.min(L.sunKelvin, SUN_INDOOR_MAX_K) : L.sunKelvin)}
          castShadow
          shadow-mapSize={[mapSize, mapSize]}
          shadow-bias={-0.0003}
          shadow-normalBias={0.02}
          shadow-radius={6}
        />
      )}
      {realistic && back > 0.0005 && (
        // our light going into the next room: the doorway glows on its side too
        <group scale={1 / CM_PER_UNIT} position={[-next.lengthCm / 200, 0, -next.widthCm / 200]}>
          <group position={[twin.originX, 0, twin.originZ]} rotation={[0, twin.rotationY, 0]}>
            <rectAreaLight position={[(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, 0.5]} rotation={[0, Math.PI, 0]} width={(o.x1 - o.x0) / 100} height={(o.y1 - o.y0) / 100} intensity={back} color={kelvinToHex(here.kelvin)} />
          </group>
        </group>
      )}
      <Environment resolution={64} frames={1} environmentIntensity={realistic ? Math.min(0.5, ambient / 12) : 0.08 + 0.92 * day}>
        <Lightformer form="rect" intensity={1.5} color="#fff4e6" position={[0, 6, -8]} scale={[16, 6, 1]} />
        <Lightformer form="circle" intensity={2} color="#ffffff" position={[0, 12, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
      </Environment>
    </>
  );
}
