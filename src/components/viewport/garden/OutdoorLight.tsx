"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import type { Room } from "@/lib/types";
import { CANDELA_TO_SCENE, kelvinToHex } from "@/lib/lighting";
import { daylightSetup, type SkyKind } from "@/lib/realisticLight";
import { groundLux, lampLux, outdoorExposure, outdoorLight, skyColours, type Rgb } from "@/lib/garden/outdoorLight";
import { useUIStore } from "@/lib/store/uiStore";
import { useSettledShadows } from "../redraw";
import { SHADOW_ONLY_LAYER } from "../cutaway";
import { MAX_ROADS, groundMaterial } from "./groundMaterial";
import { STREET_BEYOND_CM, roadRect, streetOf } from "@/lib/garden/street";
import { gardensTogether, houseInRoom } from "@/lib/garden/outside";
import { isGarden } from "@/lib/garden/boundaries";
import { turnY } from "@/lib/doorways";
import { dugOutOf } from "@/lib/garden/ground";
import { areaPolygonInPlan } from "@/lib/geometry/areaShape";
import type { Pt } from "@/lib/geometry/shape";
import { roomToHouse, storeyHeights } from "@/lib/house";
import { CM_PER_UNIT } from "@/lib/units";
import { useShownRooms } from "@/lib/live/liveStore";

/**
 * Light out of doors: the sun where it really is for the garden's compass,
 * season and time of day, casting shadows from everything, and the sky, which
 * is both what you see behind the garden and what lights the shadows. In the
 * same units as the light fittings, so lamps mean something at dusk.
 */

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uGround; uniform vec3 uSun;
uniform float uK; uniform float uDisc; uniform float uCloud; uniform float uStars; uniform float uTrees;
varying vec3 vDir;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(up, 0.42));
  float s = max(dot(d, uSun), 0.0);
  c += uGlow * (pow(s, 8.0) * 0.16 + pow(s, 90.0) * 0.5);
  // clouds, thinning out towards the horizon
  vec2 q = d.xz / (up + 0.22);
  float k = smoothstep(0.62 - uCloud * 0.42, 0.95 - uCloud * 0.3, fbm(q * 1.35 + 4.0) + 0.1);
  vec3 lit = mix(uHorizon, vec3(dot(uHorizon, vec3(0.34))), 0.5) * mix(1.5, 1.0, uCloud) + uGlow * pow(s, 4.0) * 0.12;
  c = mix(c, lit * (0.8 + 0.3 * fbm(q * 3.0)), k * smoothstep(0.02, 0.2, up) * mix(0.62, 0.85, uCloud));
  c += uGlow * uDisc * smoothstep(0.99985, 0.99996, s);
  c += uStars * step(0.9985, h3(floor(d * 190.0))) * smoothstep(0.05, 0.3, up) * vec3(0.9, 0.95, 1.0);
  if (uTrees > 0.5) {
    // a far line of trees, hazy with distance
    vec2 w = normalize(d.xz);
    float top = 0.016 + 0.05 * fbm(w * 7.0 + 3.0) + 0.012 * n2(w * 70.0);
    vec3 leaf = uGround * (0.55 + 0.5 * n2(vec2(w.x * 60.0 + w.y * 41.0, d.y * 90.0)));
    c = mix(c, mix(leaf, uHorizon * 0.8, 0.3), smoothstep(top + 0.003, top - 0.004, d.y));
  }
  c = mix(c, uGround, smoothstep(0.0, -0.02, d.y));
  gl_FragColor = vec4(c * uK, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the ground and trees far off send back, as a share of the light on them. */
const TREES: Rgb = [0.13, 0.15, 0.09];

const times = (c: Rgb, k: number) => new THREE.Vector3(c[0] * k, c[1] * k, c[2] * k);

/** Everything the scene needs to know about the light outside, for a room's moment in time. */
export function outdoorState(room: Room, sky: SkyKind) {
  const o = outdoorLight(room.lighting, sky);
  const setup = daylightSetup(room, room.lighting, sky);
  const lux = groundLux(o);
  const lamps = lampLux(room.furniture ?? [], room.lighting, (room.lengthCm * room.widthCm) / 10000);
  return { o, sunDir: setup.sunDir, groundLux: lux, exposure: outdoorExposure(lux + lamps) };
}

/** Halfway to grey. Real skylight is mixed with haze and light bounced off everything around, so shadows are only faintly blue. */
const softened = (c: Rgb): Rgb => {
  const y = c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
  return [c[0] * 0.6 + y, c[1] * 0.6 + y, c[2] * 0.6 + y];
};

function SkyDome({ radius, scale, room, sky, disc, fill = false, trees = false }: { trees?: boolean; radius: number; scale: number; room: Room; sky: SkyKind; disc: boolean; fill?: boolean }) {
  const { o, sunDir } = outdoorState(room, sky);
  const seen = skyColours(o);
  const c = fill ? { zenith: softened(seen.zenith), horizon: softened(seen.horizon), glow: seen.glow } : seen;
  // average brightness of the sky, in scene units
  const L = ((o.skyLux * CANDELA_TO_SCENE) / Math.PI) * scale;
  const G = ((groundLux(o) * CANDELA_TO_SCENE) / Math.PI) * scale;
  const night = Math.max(0, 1 - o.day * 6);
  const key = JSON.stringify([o, sunDir, scale, disc, fill, trees]);
  // one material for good, with new colours as the day goes on: a new one would have its shader built again
  const material = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: Object.fromEntries([...["uK", "uDisc", "uCloud", "uStars", "uTrees"].map((k) => [k, { value: 1 }]), ...["uZenith", "uHorizon", "uGlow", "uGround", "uSun"].map((k) => [k, { value: new THREE.Vector3() }])]),
      }),
    [],
  );
  React.useLayoutEffect(() => {
    const now: Record<string, number | THREE.Vector3> = {
      uZenith: times(c.zenith, L),
      uHorizon: times(c.horizon, L),
      uGlow: times(c.glow, L),
      uGround: times(TREES, G),
      uSun: new THREE.Vector3(...sunDir),
      uDisc: disc && !o.overcast ? 60 : 0,
      uCloud: o.overcast ? 1 : 0.18,
      uTrees: trees ? 1 : 0,
      uStars: disc && !o.overcast ? night * L * 6 : 0,
    };
    for (const [k, v] of Object.entries(now)) material.uniforms[k].value = v;
  }, [key, material]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh name="sky" material={material} raycast={() => null} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[radius, 48, 32]} />
    </mesh>
  );
}

/**
 * Sky, sun and exposure for an outdoor scene centred on the origin.
 * `scale` dims all of it, for a garden seen from inside a room (whose exposure
 * is the room's); `spanM` is how far the sun's shadows need to reach. `open`
 * is for standing in it: the sky is there, and grass to the horizon. Without it
 * you look at the place as a model, and whatever nobody has designed is left empty.
 */
export function OutdoorLighting({ room, sky, scale = 1, expose = true, spanM, open = true, roads, pits, reflect = false, trees = reflect }: { /** Trees on the horizon, which give the distance its scale. */ trees?: boolean; /** For glass that shows the sky and trees round it: a sharper picture of them, and trees on the horizon. */ reflect?: boolean; room: Room; sky: SkyKind; scale?: number; expose?: boolean; spanM?: number; open?: boolean; roads?: Road[]; pits?: Pt[][] }) {
  const quality = useUIStore((s) => s.settings.quality);
  const gl = useThree((s) => s.gl);
  const { o, sunDir, exposure: seen } = outdoorState(room, sky);
  // shown off at night, as a photograph would be: the shutter open a little longer than the eye
  const presenting = useUIStore((s) => !!s.presenting);
  // the house more than a garden, whose own lamps light it
  const house = useUIStore((s) => s.presentingHouse);
  const exposure = seen * (presenting ? 1 + Math.max(0, 1 - o.day * 6) * (house ? 2.6 : 1.1) : 1) * (presenting && house ? 1.2 : 1);
  const own = useRoads(room);
  const lightRef = React.useRef<THREE.DirectionalLight>(null);
  const targetRef = React.useRef<THREE.Object3D>(null);
  const r = (spanM ?? Math.hypot(room.lengthCm, room.widthCm) / 200) + 1.5;
  const dist = r + 25;
  // under cloud the light still mostly comes from above, so things keep a soft shadow under them
  const sunny = o.sunLux > 1;
  const lux = sunny ? o.sunLux : o.skyLux * 0.35;
  const dir: Rgb = sunny ? sunDir : [0.18, 0.96, 0.12];
  React.useLayoutEffect(() => {
    const l = lightRef.current;
    if (!l) return;
    if (targetRef.current) l.target = targetRef.current;
    const cam = l.shadow.camera;
    cam.left = cam.bottom = -r;
    cam.right = cam.top = r;
    cam.near = 0.5;
    cam.far = dist * 2 + 10;
    // fences hidden from view so you can see in still cast their shadows
    cam.layers.enable(SHADOW_ONLY_LAYER);
    cam.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  }, [r, dist]);
  useSettledShadows(lightRef);
  React.useEffect(() => {
    if (!expose) return;
    const before = { t: gl.toneMapping, e: gl.toneMappingExposure };
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = exposure;
    return () => {
      gl.toneMapping = before.t;
      gl.toneMappingExposure = before.e;
    };
  }, [gl, expose, exposure]);
  const size = quality === "high" ? 4096 : 2048;
  const far = React.useMemo(() => ({ value: new THREE.Color() }), []);
  const horizon = skyColours(o).horizon;
  const L = ((o.skyLux * CANDELA_TO_SCENE) / Math.PI) * scale;
  far.value.setRGB(horizon[0] * L * 0.8, horizon[1] * L * 0.84, horizon[2] * L * 0.8, THREE.LinearSRGBColorSpace);
  // up to the trees rather than up to the sky
  if (trees) far.value.lerp(new THREE.Color().setRGB(...(TREES.map((v) => (v * groundLux(o) * CANDELA_TO_SCENE * scale) / Math.PI) as Rgb), THREE.LinearSRGBColorSpace), 0.7);
  const skyKey = JSON.stringify([o, scale, reflect, sunDir.map((v) => Math.round(v * 30))]);
  // the same element until the sky changes: a new one makes Drei draw and blur the whole sky again (see Studio)
  const surroundings = React.useMemo(() => <SkyDome radius={50} scale={scale} room={room} sky={sky} disc={false} fill trees={reflect} />, [skyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <object3D ref={targetRef} />
      <directionalLight
        ref={lightRef}
        position={[dir[0] * dist, dir[1] * dist, dir[2] * dist]}
        intensity={lux * CANDELA_TO_SCENE * scale}
        color={sunny ? kelvinToHex(room.lighting.sunKelvin) : "#eef3ff"}
        castShadow
        shadow-mapSize={[size, size]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={sunny ? 2.5 : 14}
      />
      <Environment key={skyKey} resolution={reflect ? 256 : 64} frames={1} environmentIntensity={1}>
        {surroundings}
      </Environment>
      {open && <SkyDome radius={190} scale={scale} room={room} sky={sky} disc trees={trees} />}
      {open && <FarGround far={far} roads={roads ?? own} pits={pits ?? pitsBeside(room, [room])} />}
    </>
  );
}

/** A sunken road the ground is left open over: its edges in metres from the middle of the scene (x0, z0, x1, z1). */
export type Road = [number, number, number, number];
const NO_ROADS: Road[] = [];

/** The roads past these gardens, in the frame of `from` (which is drawn unturned round its middle). */
export function roadsBeside(from: Room, gardens: Room[], rooms: Room[]): Road[] {
  const at = houseInRoom(from);
  const place = (x: number, z: number) => {
    const p = turnY(x, z, at.turnDeg);
    return [(p.x + at.x - from.lengthCm / 2) / 100, (p.z + at.z - from.widthCm / 2) / 100];
  };
  const seen = new Set<string>();
  return gardens.flatMap((g): Road[] => {
    const road = streetOf(g, rooms, STREET_BEYOND_CM)?.leader;
    const q = road && !seen.has(road) ? roadRect(g, rooms, STREET_BEYOND_CM) : null;
    if (!q) return [];
    seen.add(road!);
    const [ax, az] = place(q[0], q[1]);
    const [bx, bz] = place(q[2], q[3]);
    return [[Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]];
  });
}

/** Where these gardens are dug down, in the frame of `from` (metres from its middle): the ground beyond is left out there too. */
export function pitsBeside(from: Room, gardens: Room[]): Pt[][] {
  const at = houseInRoom(from);
  return gardens.flatMap((g) =>
    dugOutOf(null, g.furniture).map((a) =>
      areaPolygonInPlan(a).map((q) => {
        if (g.id === from.id) return { x: (q.x - from.lengthCm / 2) / 100, z: (q.z - from.widthCm / 2) / 100 };
        const h = roomToHouse(g, q.x, q.z);
        const p = turnY(h.x, h.z, at.turnDeg);
        return { x: (p.x + at.x - from.lengthCm / 2) / 100, z: (p.z + at.z - from.widthCm / 2) / 100 };
      }),
    ),
  );
}

/** The roads past this garden and the ones that join on to it. */
function useRoads(room: Room): Road[] {
  const rooms = useShownRooms();
  return React.useMemo(() => (isGarden(room) && room.house ? roadsBeside(room, gardensTogether(room, rooms), rooms) : NO_ROADS), [room, rooms]);
}

/** Grass outside the garden, running off into the distance. */
export function FarGround({ far, y = -0.03, roads = NO_ROADS, pits = [] }: { far: { value: THREE.Color }; y?: number; roads?: Road[]; pits?: Pt[][] }) {
  const pitKey = JSON.stringify(pits);
  const geometry = React.useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.CircleGeometry(185, 72);
    if (pits.length) {
      const disc = new THREE.Shape(Array.from({ length: 72 }, (_, i) => new THREE.Vector2(185 * Math.cos((i / 36) * Math.PI), 185 * Math.sin((i / 36) * Math.PI))));
      disc.holes = pits.map((pts) => new THREE.Path(pts.map((q) => new THREE.Vector2(q.x, -q.z))));
      g = new THREE.ShapeGeometry(disc);
    }
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) * 100, -p.getZ(i) * 100);
    return g;
  }, [pitKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const holes = React.useMemo(() => ({ value: Array.from({ length: MAX_ROADS }, () => new THREE.Vector4()) }), []);
  const material = React.useMemo(() => {
    const m = groundMaterial("lawn", far, holes);
    m.color.set("#e9e7de");
    return m;
  }, [far, holes]);
  const roadKey = JSON.stringify(roads);
  React.useLayoutEffect(() => {
    holes.value.forEach((v, i) => (roads[i] ? v.set(...roads[i]) : v.set(0, 0, 0, 0)));
  }, [roadKey, holes]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  React.useEffect(() => () => {
    material.map?.dispose();
    material.dispose();
  }, [material]);
  return <mesh name="far-ground" geometry={geometry} material={material} position={[0, y, 0]} receiveShadow raycast={() => null} />;
}

/**
 * What you see out of the windows when you stand in a room: the sky at this
 * time of day and grass under it. It lights nothing (the room's own lighting
 * does that); it is only as bright as outdoors looks from inside.
 */
export function ViewOutside({ room, sky }: { room: Room; sky: SkyKind }) {
  const rooms = useShownRooms();
  // from upstairs, the ground is a storey or more down
  const up = React.useMemo(() => Math.max(0, storeyHeights(rooms.filter((r) => r.projectId === room.projectId)).get(room.house?.level ?? 0) ?? 0) / CM_PER_UNIT, [rooms, room.projectId, room.house?.level]);
  const ref = React.useRef<THREE.Group>(null);
  const { o, exposure, groundLux: lux } = outdoorState({ ...room, furniture: [] }, sky);
  const horizon = skyColours(o).horizon;
  const L = (o.skyLux * CANDELA_TO_SCENE) / Math.PI;
  const G = (lux * CANDELA_TO_SCENE) / Math.PI;
  const geometry = React.useMemo(() => new THREE.CircleGeometry(185, 72).rotateX(-Math.PI / 2), []);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const ground = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 1 }, uNear: { value: new THREE.Vector3() }, uFar: { value: new THREE.Vector3() } },
        vertexShader: "varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }",
        fragmentShader: `varying vec3 vP; uniform vec3 uNear; uniform vec3 uFar; uniform float uK;
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            float d = length(vP.xz);
            float v = n(vP.xz * 0.5) * 0.5 + n(vP.xz * 2.3) * 0.3 + n(vP.xz * 21.0) * 0.4 * smoothstep(30.0, 6.0, d);
            gl_FragColor = vec4(mix(uNear * (0.68 + 0.55 * v), uFar, smoothstep(25.0, 165.0, d)) * uK, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  React.useEffect(() => () => ground.dispose(), [ground]);
  React.useEffect(() => {
    ground.uniforms.uNear.value.set(0.1 * G, 0.15 * G, 0.045 * G);
    // up to the trees, as in OutdoorLighting
    ground.uniforms.uFar.value.set(horizon[0] * L * 0.8, horizon[1] * L * 0.84, horizon[2] * L * 0.8).lerp(times(TREES, G), 0.7);
  });
  useFrame(({ gl }) => {
    const k = seenFromInside(exposure, gl.toneMappingExposure);
    ref.current?.traverse((x) => {
      const u = ((x as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms;
      if (u?.uK) u.uK.value = k;
    });
  });
  return (
    <group ref={ref}>
      <SkyDome radius={190} scale={1} room={room} sky={sky} disc={false} trees />
      <mesh geometry={geometry} material={ground} position={[0, -0.24 - up, 0]} raycast={() => null} />
    </group>
  );
}

/** How much to dim outdoors so it looks right to an eye used to the light indoors: a little brighter than when you're out in it, and never brighter than it is. */
export const seenFromInside = (outdoorExposureNow: number, roomExposure: number) => Math.min(1, (1.3 * outdoorExposureNow) / Math.max(1e-6, roomExposure));
