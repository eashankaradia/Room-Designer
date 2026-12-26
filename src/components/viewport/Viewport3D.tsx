"use client";

import { glazing, sunPlanAzimuth } from "@/lib/daylight";
import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Grid, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Room, SavedView } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useUIStore } from "@/lib/store/uiStore";
import { RoomScene } from "./RoomScene";
import { isGarden } from "@/lib/garden/boundaries";
import { OutdoorLighting, ViewOutside } from "./garden/OutdoorLight";
import { GardenSurroundings } from "./garden/HouseOutside";
import { visiblePointerEvents } from "./pickVisible";
import { OUTDOOR_GROUND } from "./lightingContext";
import { LightingContext } from "./lightingContext";
import { CANDELA_TO_SCENE, effectiveLevel, isLight, kelvinToHex, lightOf } from "@/lib/lighting";
import { GLASS_T, daylightBounce, daylightSetup } from "@/lib/realisticLight";
import { shadowSources } from "@/lib/furniture/lights";
import { bounceLux, emittersOf } from "@/lib/lightMap";
import { SHADOW_ONLY_LAYER } from "./cutaway";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { useViewProgress } from "./progress";
import { ProgressBadge } from "./ProgressBadge";
import { useDoorwayGlow } from "./useDoorways";
import { useContextRecovery } from "@/components/ui/SafeBoundary";
import { Studio } from "./Studio";
import { thoroughMirrors } from "./mirrorPass";
import { EaseLights } from "./EaseLights";
import { Screens } from "./Screens";
import { DrawOnChange, SmoothRender, SteadyCoast, useSettledShadows } from "./redraw";

RectAreaLightUniformsLib.init();

/** Live renderer handles, used for screenshots. */
export const sceneHandles: { gl: THREE.WebGLRenderer | null; scene: THREE.Scene | null; camera: THREE.Camera | null; target: THREE.Vector3 | null } = {
  gl: null,
  scene: null,
  camera: null,
  target: null,
};

/** The current camera as a view that can be saved and returned to. */
export function currentCamera(): { position: [number, number, number]; target: [number, number, number]; zoom?: number } | null {
  const { camera, target } = sceneHandles;
  if (!camera) return null;
  let t = target;
  if (!t) {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    t = camera.position.clone().add(dir);
  }
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    position: [r(camera.position.x), r(camera.position.y), r(camera.position.z)],
    target: [r(t.x), r(t.y), r(t.z)],
    zoom: camera instanceof THREE.OrthographicCamera ? camera.zoom : undefined,
  };
}

export function captureScreenshot(): string | null {
  const { gl, scene, camera } = sceneHandles;
  if (!gl || !scene || !camera) return null;
  thoroughMirrors(gl, true);
  gl.render(scene, camera);
  thoroughMirrors(gl, false);
  return gl.domElement.toDataURL("image/png");
}

export default function Viewport3D({ room, paused = false }: { room: Room; paused?: boolean }) {
  const select = useUIStore((s) => s.select);
  const settings = useUIStore((s) => s.settings);
  const render = useUIStore((s) => s.render);
  const rendering = render.status === "rendering";
  const shadowIds = useShadowIds(room, rendering ? "high" : settings.quality);
  const lighting = React.useMemo(() => ({ room: room.lighting, shadowIds }), [room.lighting, shadowIds]);
  const garden = isGarden(room);
  const walking = useUIStore((s) => s.viewMode === "walk");
  const live = useUIStore((s) => s.live);
  const outdoor = outdoorColours(room.lighting.daylight, live ? (settings.realisticLighting ? "#1c2338" : "#39456b") : undefined);
  const { canvasKey, watch } = useContextRecovery();
  return (
    <>
    <Canvas
      key={canvasKey}
      // a still room rests: DrawOnChange asks for frames when something changes
      frameloop={paused ? "never" : rendering ? "always" : "demand"}
      // "percentage" is what three.js draws for "soft" too, after marking every material as changed, on every edit
      shadows={settings.shadows || rendering ? "percentage" : false}
      dpr={settings.quality === "high" ? [1, 2] : [1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      events={visiblePointerEvents}
      onPointerMissed={(e) => e.button === 0 && select(null)}
      className="!absolute inset-0"
      data-testid="viewport-canvas"
      onCreated={({ gl }) => {
        watch(gl.domElement);
        // asking the graphics chip about each shader makes the page wait for it: only worth it while developing
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
        useViewProgress.getState().setStage("canvas");
      }}
    >
      <color attach="background" args={[outdoor.background]} />
      <Handles />
      <DrawOnChange paused={paused} />
      <SteadyCoast />
      <EaseLights />
      <Screens />
      {rendering ? <RenderJob scale={render.scale} outdoors={garden} /> : <ViewRender />}
      <Cameras room={room} />
      {garden ? <OutdoorLighting room={room} sky={settings.sky} open={walking} /> : <Lighting room={room} realistic={settings.realisticLighting} />}
      {/* standing in a room, the windows look out on a real sky; from above, a plain backdrop keeps the plan clear */}
      {!garden && walking && <ViewOutside room={room} sky={settings.sky} />}
      <LightingContext.Provider value={lighting}>
        <RoomScene room={room} />
        {garden && <GardenSurroundings garden={room} />}
      </LightingContext.Provider>
      {!garden && !walking && <mesh name={OUTDOOR_GROUND} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow={!settings.realisticLighting}>
        <circleGeometry args={[80, 64]} />
        {/* realistic lighting exposes for indoors, so the sunlit ground outside would glare white */}
        {settings.realisticLighting ? <meshBasicMaterial color={outdoor.ground} toneMapped={false} /> : <meshStandardMaterial color={outdoor.ground} roughness={1} />}
      </mesh>}
      {settings.showGrid && outdoor.grid && !live && !garden && !walking && (
        <Grid
          position={[0, -0.009, 0]}
          infiniteGrid
          cellSize={0.1}
          cellThickness={0.5}
          cellColor="#cfc6b8"
          sectionSize={1}
          sectionThickness={1}
          sectionColor="#ad9f8c"
          fadeDistance={35}
          fadeStrength={1.5}
        />
      )}
    </Canvas>
    {!paused && <ProgressBadge />}
    </>
  );
}

/** Draws the room, and tells the loading badge once it has (building every shader first is the slow part). */
function ViewRender() {
  const onDrawn = React.useCallback(() => {
    const p = useViewProgress.getState();
    if (p.stage !== "ready") p.setStage("ready");
  }, []);
  React.useEffect(() => () => useViewProgress.getState().setStage("script"), []);
  return <SmoothRender onDrawn={onDrawn} />;
}

function Handles() {
  const { gl, scene, camera, controls } = useThree();
  const viewMode = useUIStore((s) => s.viewMode);
  React.useEffect(() => {
    sceneHandles.gl = gl;
    sceneHandles.scene = scene;
    sceneHandles.camera = camera;
    sceneHandles.target = viewMode === "walk" ? null : ((controls as unknown as OrbitControlsImpl | null)?.target ?? null);
  }, [gl, scene, camera, controls, viewMode]);
  return null;
}

/**
 * High-quality still: raises the resolution, adds ambient occlusion and shadows
 * from the brightest fittings, lets a few frames settle, then captures.
 * Mounted only while a render is running, because its post-processing takes
 * over the render loop.
 */
function RenderJob({ scale, outdoors }: { scale: number; outdoors: boolean }) {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const finishRender = useUIStore((s) => s.finishRender);
  const frames = React.useRef(0);
  const done = React.useRef(false);
  React.useEffect(() => {
    useViewProgress.getState().setRenderFrames([0, 4]);
    return () => useViewProgress.getState().setRenderFrames(null);
  }, []);
  React.useEffect(() => {
    thoroughMirrors(gl, true);
    return () => thoroughMirrors(gl, false);
  }, [gl]);
  React.useEffect(() => {
    const before = gl.getPixelRatio();
    const size = gl.domElement.getBoundingClientRect();
    const maxSide = gl.capabilities.maxTextureSize || 4096;
    const safe = Math.max(1, Math.min(scale, (maxSide * 0.9) / Math.max(size.width, size.height, 1)));
    setDpr(safe);
    return () => setDpr(before);
  }, [gl, scale, setDpr]);
  useFrame(() => {
    // N8AO is not temporal, so a few frames are enough for the resize, shadow
    // maps and texture uploads to settle. Slow GPUs pay per frame at 2-3x size.
    frames.current += 1;
    if (frames.current < 4) useViewProgress.getState().setRenderFrames([frames.current, 4]);
    if (frames.current === 4 && !done.current) {
      done.current = true;
      finishRender(gl.domElement.toDataURL("image/png"), gl.domElement.width, gl.domElement.height);
    }
  }, 2);
  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={0.6} distanceFalloff={0.6} intensity={2.2} quality={scale > 1 ? "high" : "ultra"} halfRes={false} />
      <ToneMapping mode={outdoors ? ToneMappingMode.NEUTRAL : ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

/* --------------------------------- Lighting -------------------------------- */

/**
 * Realistic lighting is exposed like an eye. Up to about 150 lux the exposure
 * is fixed, so 50 lux looks dim and under 20 lux dark. Brighter than that the
 * eye adjusts, half as much as the light goes up (in stops), so a sunny summer
 * room looks bright and airy instead of washing out to white.
 */
export const REALISTIC_EXPOSURE = 0.22;
export const ADAPT_FROM_LUX = 150;
export function realisticExposure(roomLux: number) {
  return REALISTIC_EXPOSURE * Math.sqrt(ADAPT_FROM_LUX / Math.max(ADAPT_FROM_LUX, roomLux));
}
/** Light left on a sleeping house while the day plays, so there is something to see: realistic lighting (lux) and the plain view. */
const MOON_LUX = 9;
const MOONLIGHT = 1.1;
const MOON_BLUE = new THREE.Color("#a9bbe0");
const MOST_OPEN = 4;
/** The sun patch is drawn at most this bright (lux), so it reads as warm sunlight, not a white hole. */
export const SUN_PATCH_MAX_LUX = 1800;
/** Sunlight indoors drawn no cooler than this (K): through glass, off a wooden floor, it reads warm. */
export const SUN_INDOOR_MAX_K = 4600;

export function Lighting({ room, realistic = false }: { room: Room; realistic?: boolean }) {
  if (realistic) return <RealisticLighting room={room} />;
  return <ViewLighting room={room} />;
}

/**
 * Realistic lighting: no fill light and no studio reflections. The room gets
 * the sky through its glass (panels over each pane, in RealisticDaylight), the
 * sun where it shines through the glass (its shadows come from a wall and
 * ceiling shell that stays put when walls are cut away), the lights that are
 * on, and an even share of all that bounced off the walls and ceiling.
 * Everything is in the same units as the light fittings, so a dark room looks
 * dark.
 */
function RealisticLighting({ room }: { room: Room }) {
  const quality = useUIStore((s) => s.settings.quality);
  const sky = useUIStore((s) => s.settings.sky);
  const L = room.lighting;
  const span = Math.max(room.lengthCm, room.widthCm) / CM_PER_UNIT;
  const lightRef = React.useRef<THREE.DirectionalLight>(null);
  const { gl } = useThree();
  const setup = daylightSetup(room, L, sky);
  // nothing coming in and nothing on: no light at all
  // plus light coming through open doors from the next rooms
  const doorways = useDoorwayGlow(room);
  // while the day plays there is always a little moonlight to see people by
  const moon = useUIStore((s) => (s.live ? MOON_LUX : 0));
  const lit = daylightBounce(room, setup) + bounceLux(room, emittersOf(room, L)) + doorways.bounce;
  const bounce = lit + moon;
  const warmth = React.useMemo(() => new THREE.Color(), []);
  const ambient = bounce * CANDELA_TO_SCENE;
  const sunIntensity = Math.min(setup.sunLux * GLASS_T, SUN_PATCH_MAX_LUX) * CANDELA_TO_SCENE;
  // what the eye adjusts to: the even light in the room plus a share of the sky panels' glow
  // (and, while the day plays, further into the dark than a camera would)
  const exposure = realisticExposure(bounce * 1.3) * (moon ? Math.min(MOST_OPEN, Math.max(1, Math.sqrt(150 / bounce))) : 1);
  const r = span / 2 + 2;
  React.useEffect(() => {
    const l = lightRef.current;
    if (!l) return;
    const cam = l.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 0.5;
    cam.far = 80;
    cam.layers.enable(SHADOW_ONLY_LAYER);
    cam.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  }, [r, sunIntensity > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);
  React.useEffect(() => {
    // Neutral tone mapping keeps bright colours as colours instead of bleaching them to white
    const before = gl.toneMapping;
    gl.toneMapping = THREE.NeutralToneMapping;
    return () => {
      gl.toneMapping = before;
      gl.toneMappingExposure = room.lighting.exposure;
    };
  }, [gl]); // eslint-disable-line react-hooks/exhaustive-deps
  // reflections only as bright as the room itself
  const envIntensity = Math.min(0.5, ambient / 12);
  useSettledShadows(lightRef);
  const mapSize = quality === "high" ? 4096 : 2048;
  const dist = span * 2 + 8;
  const [sx, sy, sz] = setup.sunDir;
  return (
    <>
      <ambientLight intensity={ambient} color={moon ? warmth.set("#ffe3c2").lerp(MOON_BLUE, moon / (moon + lit)) : "#ffeedd"} />
      {/* at night it stays, at no brightness: a change in the number of lights rebuilds every shader */}
      <directionalLight
        ref={lightRef}
        position={[sx * dist, sy * dist, sz * dist]}
        intensity={sunIntensity}
        color={kelvinToHex(Math.min(L.sunKelvin, SUN_INDOOR_MAX_K))}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-radius={6}
      />
      <Studio intensity={envIntensity} />
    </>
  );
}

function ViewLighting({ room }: { room: Room }) {
  const quality = useUIStore((s) => s.settings.quality);
  const L = room.lighting;
  const span = Math.max(room.lengthCm, room.widthCm) / CM_PER_UNIT;
  const lightRef = React.useRef<THREE.DirectionalLight>(null);
  const moon = useUIStore((s) => (s.live ? MOONLIGHT : 0));
  const { gl } = useThree();
  const r = span / 2 + 2;
  React.useEffect(() => {
    const l = lightRef.current;
    if (!l) return;
    const cam = l.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 0.5;
    cam.far = 80;
    cam.updateProjectionMatrix();
  }, [r, L.daylight > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // Closing curtains and blinds dims the daylight that fills the room (the sun's
  // patches are blocked by the fabric itself, which casts shadows).
  const { glassM2, openness } = glazing(room);
  const day = Math.min(1, L.daylight) * (glassM2 > 0 ? 0.12 + 0.88 * openness : 1);
  React.useEffect(() => {
    gl.toneMappingExposure = L.exposure;
  }, [gl, L.exposure]);
  useSettledShadows(lightRef);
  const mapSize = quality === "high" ? 4096 : 2048;
  // direction towards the sun: azimuth clockwise from plan north (-Z)
  const az = THREE.MathUtils.degToRad(sunPlanAzimuth(L.sunAzimuthDeg, room.compass, room));
  const el = THREE.MathUtils.degToRad(L.sunElevationDeg);
  const dist = span * 2 + 8;
  const sunPos: [number, number, number] = [Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, -Math.cos(az) * Math.cos(el) * dist];
  const sunIntensity = 2.2 * L.daylight * Math.sqrt(Math.max(0.05, Math.sin(el)));
  // the plain view leaves out what lamps throw back off the walls; by lamplight all evening that is most of the light
  const lamps = React.useMemo(() => (moon ? Math.min(0.9, bounceLux(room, emittersOf(room, room.lighting)) / 70) : 0), [moon, room]);
  const sky = new THREE.Color(moon ? "#56648c" : "#2a3346").lerp(new THREE.Color("#ffd9a8"), Math.min(1, lamps * 2.2)).lerp(new THREE.Color("#fff8ee"), day);
  const ground = new THREE.Color("#3a3530").lerp(new THREE.Color("#c79a6b"), Math.min(1, lamps * 2.2)).lerp(new THREE.Color("#e2d6c4"), day);
  return (
    <>
      <hemisphereLight args={[sky, ground, (moon + lamps) * (1 - day) + 0.03 + L.ambient * (0.45 + 0.95 * day) * (glassM2 > 0 ? 0.25 + 0.75 * openness : 1)]} />
      <ambientLight intensity={L.ambient * 0.3 * (glassM2 > 0 ? 0.3 + 0.7 * openness : 1)} color={sky} />
      {/* at night it stays, at no brightness: a change in the number of lights rebuilds every shader */}
      <directionalLight
        ref={lightRef}
        position={sunPos}
        intensity={sunIntensity}
        color={kelvinToHex(L.sunKelvin)}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      <Studio intensity={0.08 + 0.92 * day} />
    </>
  );
}

/** Background and ground follow the time of day. */
export function outdoorColours(daylight: number, night?: string) {
  const day = Math.min(1, daylight);
  return {
    background: "#" + new THREE.Color(night ?? "#161b26").lerp(new THREE.Color("#ece7df"), day).getHexString(),
    ground: "#" + new THREE.Color(night ?? "#25272c").lerp(new THREE.Color("#e3ddd3"), day).getHexString(),
    grid: day > 0.4,
  };
}

/** Which fittings may cast shadows: the brightest, up to four point and spot lights between them, in high quality only. */
function useShadowIds(room: Room, quality: "balanced" | "high") {
  const live = useUIStore((s) => s.live);
  return React.useMemo(() => {
    // lamps go on and off as the day plays: which cast shadows must not change, so none do
    if (quality !== "high" || live) return new Set<string>();
    const ranked = room.furniture
      .filter((f) => isLight(f) && f.params.lamp !== "strip")
      // light bars can't cast shadows; a track has three lights, each with its own
      .map((f) => ({ id: f.id, lights: shadowSources(f), power: effectiveLevel(f, room.lighting) * lightOf(f).lumens }))
      .filter((x) => x.power > 0 && x.lights > 0)
      .sort((a, b) => b.power - a.power);
    let left = 4;
    const ids = new Set<string>();
    for (const x of ranked) {
      if (x.lights > left) continue;
      left -= x.lights;
      ids.add(x.id);
    }
    return ids;
  }, [room.furniture, room.lighting, quality, live]);
}

/* --------------------------------- Cameras --------------------------------- */

function Cameras({ room }: { room: Room }) {
  const viewMode = useUIStore((s) => s.viewMode);
  const projection = useUIStore((s) => s.projection);
  const flat = useUIStore((s) => !!s.wallFlat);
  const ortho = viewMode === "top" || (projection === "orthographic" && viewMode !== "walk");
  return (
    <>
      {ortho ? (
        <OrthographicCamera makeDefault near={0.1} far={400} position={[10, 10, 10]} zoom={60} />
      ) : (
        <PerspectiveCamera makeDefault fov={viewMode === "walk" ? 70 : 45} near={0.05} far={400} position={[8, 8, 8]} />
      )}
      {viewMode === "walk" ? (
        <WalkControls room={room} />
      ) : (
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.12}
          enableRotate={viewMode !== "top" && !flat}
          screenSpacePanning
          maxPolarAngle={viewMode === "orbit" ? Math.PI * 0.495 : Math.PI / 2}
          minDistance={0.3}
          maxDistance={80}
        />
      )}
      <Framer room={room} ortho={ortho} />
    </>
  );
}

/** Positions the camera for the current view whenever the view, projection or room changes. */
function Framer({ room, ortho }: { room: Room; ortho: boolean }) {
  const { camera, controls, size } = useThree();
  const viewMode = useUIStore((s) => s.viewMode);
  const frameRequest = useUIStore((s) => s.frameRequest);
  const applied = React.useRef<{ request: number; view: SavedView } | null>(null);
  const L = room.lengthCm / CM_PER_UNIT;
  const W = room.widthCm / CM_PER_UNIT;
  const H = room.ceilingHeightCm / CM_PER_UNIT;
  const t = (2 * room.wallThicknessCm) / CM_PER_UNIT;

  React.useEffect(() => {
    if (viewMode === "walk" || viewMode === "plan") return;
    const orbit = controls as unknown as OrbitControlsImpl | null;
    // a view applied for this request is applied again when only the camera or its controls were swapped
    const pending = useUIStore.getState().pendingView ?? (applied.current?.request === frameRequest ? applied.current.view : null);
    if (pending && pending.mode === viewMode) {
      // the new camera (perspective <-> orthographic) mounts a frame later: wait for it
      if ((pending.projection === "orthographic") !== camera instanceof THREE.OrthographicCamera && viewMode !== "top") return;
      camera.position.set(...pending.position);
      camera.up.set(0, 1, 0);
      camera.lookAt(new THREE.Vector3(...pending.target));
      if (camera instanceof THREE.OrthographicCamera && pending.zoom) {
        camera.zoom = pending.zoom;
        camera.updateProjectionMatrix();
      }
      if (orbit) {
        orbit.target.set(...pending.target);
        orbit.update();
      }
      applied.current = { request: frameRequest, view: pending };
      useUIStore.getState().clearPendingView();
      return;
    }
    const target = new THREE.Vector3(0, viewMode === "orbit" ? H * 0.35 : 0, 0);
    const dir =
      viewMode === "top"
        ? new THREE.Vector3(0, 1, 0.0001)
        : viewMode === "dollhouse"
          ? new THREE.Vector3(0.55, 1.05, 0.85)
          : new THREE.Vector3(0.62, 0.45, 0.85);
    dir.normalize();
    const radius = 0.5 * Math.sqrt((L + t) ** 2 + (W + t) ** 2 + H ** 2);

    if (camera instanceof THREE.OrthographicCamera) {
      camera.position.copy(target).addScaledVector(dir, 40);
      const spanX = viewMode === "top" ? L + t + 1 : radius * 2.3;
      const spanY = viewMode === "top" ? W + t + 1 : radius * 1.9;
      camera.zoom = Math.max(5, Math.min(size.width / spanX, size.height / spanY));
      camera.updateProjectionMatrix();
    } else if (camera instanceof THREE.PerspectiveCamera) {
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const fit = Math.max(1, size.width / size.height < 1 ? (size.height / size.width) : 1);
      const dist = (radius / Math.sin(fov / 2)) * 1.2 * fit;
      camera.position.copy(target).addScaledVector(dir, dist);
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    if (orbit) {
      orbit.target.copy(target);
      orbit.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameRequest, room.id, L, W, H, ortho, camera, controls, viewMode]);
  return null;
}

/* ------------------------------ Walk controls ------------------------------ */

/**
 * Eye-level walkthrough. Drag to look around, WASD / arrow keys to walk,
 * Shift to move faster. The viewer stays inside the room's interior.
 */
function WalkControls({ room }: { room: Room }) {
  const { camera, gl, invalidate } = useThree();
  const eyeHeight = useUIStore((s) => s.settings.eyeHeightCm) / CM_PER_UNIT;
  const speed = useUIStore((s) => s.settings.walkSpeedCmPerSec) / CM_PER_UNIT;
  const frameRequest = useUIStore((s) => s.frameRequest);
  const keys = React.useRef(new Set<string>());
  const yaw = React.useRef(0);
  const pitch = React.useRef(0);

  const applied = React.useRef<{ request: number; view: SavedView } | null>(null);
  React.useEffect(() => {
    // like Framer: the same view again when only the camera was swapped for the walking one
    const pending = useUIStore.getState().pendingView ?? (applied.current?.request === frameRequest ? applied.current.view : null);
    if (pending && pending.mode === "walk") {
      applied.current = { request: frameRequest, view: pending };
      camera.position.set(...pending.position);
      const dx = pending.target[0] - pending.position[0];
      const dy = pending.target[1] - pending.position[1];
      const dz = pending.target[2] - pending.position[2];
      yaw.current = Math.atan2(dx, -dz);
      pitch.current = -Math.atan2(dy, Math.hypot(dx, dz));
      useUIStore.getState().clearPendingView();
      return;
    }
    camera.position.set(0, eyeHeight, Math.min(room.widthCm / CM_PER_UNIT / 2 - 0.4, 1));
    yaw.current = 0;
    pitch.current = -0.05;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, room.id, frameRequest]);

  React.useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      yaw.current += (e.clientX - lastX) * 0.004;
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - lastY) * 0.004, -1.35, 1.35);
      lastX = e.clientX;
      lastY = e.clientY;
      invalidate();
    };
    const up = (e: PointerEvent) => {
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const isTyping = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || (a as HTMLElement | null)?.isContentEditable;
    };
    const kd = (e: KeyboardEvent) => {
      if (isTyping()) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"].includes(e.code)) {
        keys.current.add(e.code);
        invalidate();
        if (e.code.startsWith("Arrow")) e.preventDefault();
      }
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    el.style.cursor = "grab";
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      el.style.cursor = "";
    };
  }, [gl, invalidate]);

  useFrame((_, delta) => {
    const k = keys.current;
    if (k.size) invalidate();
    const f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const s = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const v = speed * (k.has("ShiftLeft") || k.has("ShiftRight") ? 2 : 1) * Math.min(delta, 0.1);
    // camera looks down -Z at yaw 0; yaw rotates clockwise as you drag right
    const fx = Math.sin(yaw.current);
    const fz = -Math.cos(yaw.current);
    camera.position.x += (fx * f + -fz * s) * v;
    camera.position.z += (fz * f + fx * s) * v;
    const margin = 0.2;
    const hx = room.lengthCm / CM_PER_UNIT / 2 - margin;
    const hz = room.widthCm / CM_PER_UNIT / 2 - margin;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -hx, hx);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -hz, hz);
    camera.position.y = eyeHeight;
    camera.rotation.set(-pitch.current, -yaw.current, 0, "YXZ");
  });
  return null;
}
