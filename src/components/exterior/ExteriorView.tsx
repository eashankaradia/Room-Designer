"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { HouseFacing, Room, WallId } from "@/lib/types";
import { useContextRecovery } from "@/components/ui/SafeBoundary";
import { useUIStore } from "@/lib/store/uiStore";
import { CM_PER_UNIT } from "@/lib/units";
import { planUpBearing } from "@/lib/daylight";
import { CANDELA_TO_SCENE, defaultRoomLighting } from "@/lib/lighting";
import { houseBounds, houseRect } from "@/lib/house";
import { isGarden } from "@/lib/garden/boundaries";
import { houseFromOutside, type OutsideRoom, type OutsideWall } from "@/lib/garden/outside";
import { openingRect } from "@/lib/geometry/room";
import { trimOf } from "@/lib/exterior/trim";
import { houseTop } from "@/lib/exterior/roof";
import { entranceOf, FACING_DIR, facingOf, frontOf, wallKey, type HouseSide, type WallStretch } from "@/lib/exterior/design";
import { RoomScene } from "../viewport/RoomScene";
import { HouseRoomContext, type HouseRoomContextValue } from "../viewport/houseContext";
import { LightingContext } from "../viewport/lightingContext";
import type { PresentMoment } from "@/lib/garden/present";
import { OutdoorLighting, outdoorState, pitsBeside, roadsBeside } from "../viewport/garden/OutdoorLight";
import type { SkyKind } from "@/lib/realisticLight";
import { buildHouse, showParts } from "../viewport/garden/buildHouse";
import { useExterior } from "../viewport/garden/useExterior";
import { DrawOnChange, SmoothRender, SteadyCoast, touchShadows } from "../viewport/redraw";
import { outdoorColours } from "../viewport/Viewport3D";
import { visiblePointerEvents } from "../viewport/pickVisible";

/** What has been tapped on the outside of the house. */
export type ExteriorPick = { kind: "wall"; roomId: string; wall: WallId; /** How far up it was tapped, cm above the ground. */ y: number } | { kind: "opening"; roomId: string; featureId: string } | { kind: "roof"; roomId: string };

/** Where to look from: straight at one side, or from the front corner. A new object moves the camera even to the same place. */
export interface ExteriorShot {
  from: HouseSide | "corner" | "property" | PresentShot;
}

/** Where a photographer would stand to show the house off. */
export type PresentShot = "approach" | "street" | "garden" | "entrance" | "above";
export const PRESENT_SHOTS: { id: PresentShot; label: string }[] = [
  { id: "approach", label: "Corner" },
  { id: "street", label: "Front" },
  { id: "entrance", label: "Front door" },
  { id: "garden", label: "Back" },
  { id: "above", label: "From above" },
];
export type Shutter = () => Promise<Blob | null>;
/** Eye level, in metres. */
const EYE = 1.65;

const noop = () => {};
/** A finger or mouse that moved further than this was turning the view. */
const TAP_SLIP = 6;
const FOV = 38;

/** The whole house from outside, standing among its gardens, drive and road. The same model the garden shows. */
export function ExteriorView({ rooms, picked, lit, onPick, shot, presenting = null, turning = false, onCamera }: { /** Shown off at this time of day, out in the open: only to look at. */ presenting?: PresentMoment | null; /** Going slowly round it. */ turning?: boolean; /** Hands over the way to take a picture of the view. */ onCamera?: (take: Shutter | null) => void; rooms: Room[]; picked: ExteriorPick | null; /** Stretches of wall to outline. */ lit: WallStretch[]; onPick: (p: ExteriorPick | null) => void; shot: ExteriorShot }) {
  const { canvasKey, watch } = useContextRecovery();
  const shadows = useUIStore((s) => s.settings.shadows);
  const quality = useUIStore((s) => s.settings.quality);
  const sky = useUIStore((s) => s.settings.sky);
  const outside = useOutsideRooms(rooms);
  const design = useExterior(rooms[0]?.projectId ?? null);
  const front = frontOf(rooms, design.front);
  const gardens = rooms.filter(isGarden);
  // the garden's own time of day, but never so golden that a colour can't be judged
  const daylight = React.useMemo(() => {
    const l = (gardens[0] ?? (presenting ? rooms[0] : undefined))?.lighting ?? defaultRoomLighting();
    if (presenting) return l;
    return { ...l, sunKelvin: Math.max(l.sunKelvin, 5900) };
  }, [gardens[0]?.lighting, presenting, presenting && rooms[0]?.lighting]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = houseBounds(rooms);
  const [cx, cz] = [(b.x0 + b.x1) / 200, (b.z0 + b.z1) / 200];
  const oriented = rooms.find((r) => r.compass);
  // a home whose compass was never set is shown off with the sun on its front
  const up = oriented ? planUpBearing(oriented.compass, oriented) - oriented.house.rotationDeg : presenting ? 212 - { north: 0, east: 90, south: 180, west: 270 }[front] : null;
  const sunRoom = React.useMemo(
    () => ({ lengthCm: b.x1 - b.x0, widthCm: b.z1 - b.z0, house: { xCm: b.x0, zCm: b.z0, rotationDeg: 0, level: 0 }, lighting: daylight, features: [], furniture: [], compass: up === null ? undefined : { wall: "north", bearingDeg: up } }) as unknown as Room,
    [b.x0, b.x1, b.z0, b.z1, daylight, up],
  );
  const around = React.useMemo(() => (presenting ? { roads: roadsBeside(sunRoom, rooms.filter(isGarden), rooms), pits: pitsBeside(sunRoom, rooms.filter(isGarden)) } : null), [presenting, sunRoom, rooms]);
  return (
    <Canvas
      key={canvasKey}
      onCreated={({ gl }) => watch(gl.domElement)}
      frameloop="demand"
      data-testid="exterior-canvas"
      events={visiblePointerEvents}
      onPointerMissed={(e) => e.type === "click" && onPick(null)}
      shadows={shadows ? "percentage" : false}
      dpr={quality === "high" || presenting ? [1, 2] : [1, 1.5]}
      gl={{ antialias: true }}
      camera={{ position: [cx, 6, cz + 20], fov: FOV, near: 0.1, far: 600 }}
    >
      <color attach="background" args={[outdoorColours(daylight.daylight).background]} />
      <DrawOnChange />
      <SmoothRender />
      <SteadyCoast />
      <OrbitControls makeDefault enableDamping maxPolarAngle={presenting ? 1.8 : Math.PI / 2 - 0.02} autoRotate={turning} autoRotateSpeed={-0.7} minDistance={0.6} maxDistance={120} />
      <Shots outside={outside} rooms={rooms} front={front} highest={houseTop(outside, design)} shot={shot} />
      <group position={[cx, 0, cz]}>
        {!presenting && <Judging room={sunRoom} sky={sky} />}
        <OutdoorLighting room={sunRoom} sky={sky} open={!!presenting} expose={!!presenting} reflect={!!presenting} roads={around?.roads} pits={around?.pits} spanM={Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 200 + 1} />
      </group>
      <House outside={outside} projectId={rooms[0]?.projectId ?? null} onPick={presenting ? noop : onPick} lit={presenting === "night"} />
      {presenting === "night" && <PorchLight outside={outside} front={front} />}
      {presenting && <Standing turning={turning} />}
      {onCamera && <Camera onReady={onCamera} />}
      <Outline outside={outside} picked={picked} lit={lit} />
      {gardens.map((g) => (
        <GardenInPlace key={g.id} garden={g} standing={!!presenting} />
      ))}
    </Canvas>
  );
}

/** Light bounced back off the ground and everything round the house, which keeps the shaded sides' colours true, and a little less glare than a garden in full sun. */
function Judging({ room, sky }: { room: Room; sky: SkyKind }) {
  const get = useThree((s) => s.get);
  const exposure = outdoorState(room, sky).exposure * 0.72;
  React.useLayoutEffect(() => {
    const { gl, invalidate } = get();
    const before = { t: gl.toneMapping, e: gl.toneMappingExposure };
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = exposure;
    invalidate();
    return () => {
      gl.toneMapping = before.t;
      gl.toneMappingExposure = before.e;
    };
  }, [get, exposure]);
  return <hemisphereLight args={["#fff6ea", "#e8dccb"]} intensity={0.75 / exposure} />;
}

/** The outside walls and roofs of a home, for the picture and for working out which walls a change reaches. */
export function useOutsideRooms(rooms: Room[]): OutsideRoom[] {
  return React.useMemo(() => houseFromOutside(rooms, rooms.filter(isGarden), true), [rooms]);
}

function GardenInPlace({ garden, standing }: { garden: Room; /** You are out there with it: its road runs off into the distance. */ standing: boolean }) {
  const rect = houseRect(garden);
  const lighting = React.useMemo(() => ({ room: garden.lighting, shadowIds: new Set<string>() }), [garden.lighting]);
  const house = React.useMemo<HouseRoomContextValue>(() => ({ onOpen: noop, ...(standing && { lit: true, houseDrawn: true }) }), [standing]);
  return (
    <group position={[(rect.x0 + rect.x1) / 200, 0, (rect.z0 + rect.z1) / 200]} rotation={[0, -THREE.MathUtils.degToRad(garden.house.rotationDeg), 0]}>
      <HouseRoomContext.Provider value={house}>
        <LightingContext.Provider value={lighting}>
          <RoomScene room={garden} />
        </LightingContext.Provider>
      </HouseRoomContext.Provider>
    </group>
  );
}

function House({ outside, projectId, onPick, lit }: { /** After dark, with the lights on. */ lit: boolean; outside: OutsideRoom[]; projectId: string | null; onPick: (p: ExteriorPick) => void }) {
  const design = useExterior(projectId);
  // furniture moving about indoors changes nothing out here
  const key = JSON.stringify([outside.map((r) => [r.room.id, r.floor, r.top, r.under, r.edge, r.walls.map((w) => [w.wall.id, w.x0, w.x1, w.y0, w.y1, w.thick, w.gaps, w.features])]), design, lit]);
  const house = React.useMemo(() => {
    const built = buildHouse(outside, design, lit);
    showParts(built.meshes, built.parts.map(() => true));
    return built;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const get = useThree((s) => s.get);
  React.useEffect(() => {
    touchShadows();
    get().invalidate();
    return () => house.meshes.forEach((m) => m.geometry.dispose());
  }, [house, get]);
  const pick = (i: number) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > TAP_SLIP || !e.face) return;
    e.stopPropagation();
    const at = e.face.a;
    const run = house.meshes[i].runs.find((r) => at >= r.start && at < r.start + r.count);
    if (!run) return;
    const { room, wall, on } = house.parts[run.part];
    if (on) return onPick({ kind: "wall", roomId: room.room.id, wall: on.wall.id, y: e.eventObject.worldToLocal(e.point.clone()).y });
    if (!wall) return onPick({ kind: "roof", roomId: room.room.id });
    // where on the wall: a window or door there is what was meant, its sill and frame too
    const p = e.eventObject.worldToLocal(e.point.clone());
    const { a, dir } = wall.wall;
    const u = (p.x - a.x) * dir.x + (p.z - a.z) * dir.z;
    const y = p.y - room.floor;
    // a canopy or porch stands well clear of the wall, over and beside its door
    const clear = -((p.x - a.x) * wall.wall.normal.x + (p.z - a.z) * wall.wall.normal.z) - wall.thick > 6;
    const f = wall.features.find((x) => {
      const r = openingRect(x)!;
      if (clear && trimOf(design, x, room.room.house.level).canopy !== "none" && u > r.x0 - 36 && u < r.x1 + 36 && y < r.y1 + 110) return true;
      return u > x.offsetCm - 3 && u < x.offsetCm + x.widthCm + 3 && y > r.y0 - 6 && y < r.y1 + 1;
    });
    onPick(f ? { kind: "opening", roomId: room.room.id, featureId: f.id } : { kind: "wall", roomId: room.room.id, wall: wall.wall.id, y: p.y });
  };
  return (
    <group scale={1 / CM_PER_UNIT} name="house-outside">
      {house.meshes.map((m, i) => (
        <mesh key={i} geometry={m.geometry} material={m.material} castShadow={!m.material.transparent} receiveShadow onClick={pick(i)} />
      ))}
    </group>
  );
}

/** The lamp over the front door, after dark. */
function PorchLight({ outside, front }: { outside: OutsideRoom[]; front: HouseFacing }) {
  const at = entranceOf(outside, front);
  if (!at) return null;
  const out = FACING_DIR[at.way];
  return <pointLight position={[at.x / 100 + out.x * 0.75, 2.05, at.z / 100 + out.z * 0.75]} color="#ffcf94" intensity={42 * CANDELA_TO_SCENE} decay={2} distance={14} />;
}

/** Keeps you above the ground, and the frames coming while the view turns by itself. */
function Standing({ turning }: { turning: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => void (turning && invalidate()), [turning, invalidate]);
  useFrame(({ camera }) => {
    if (camera.position.y < 0.5) camera.position.y = 0.5;
    if (turning) invalidate();
  });
  return null;
}

function Camera({ onReady }: { onReady: (take: Shutter | null) => void }) {
  const get = useThree((s) => s.get);
  React.useEffect(() => {
    onReady(() => {
      const { gl, scene, camera } = get();
      // what is on screen is gone by the time it could be read, so it is drawn again
      gl.render(scene, camera);
      return new Promise((done) => gl.domElement.toBlob(done, "image/jpeg", 0.95));
    });
    return () => onReady(null);
  }, [onReady, get]);
  return null;
}

/* -------------------------------- Selection ------------------------------- */

/** The stretches of a wall seen from outside, from its bottom to its top. */
function stretches(w: OutsideWall): [number, number][] {
  const out: [number, number][] = [];
  let from = w.x0;
  for (const g of w.gaps.filter((q) => q.y0 <= 0 && q.y1 >= w.y1).sort((p, q) => p.x0 - q.x0)) {
    if (g.x0 > from + 1) out.push([from, Math.min(g.x0, w.x1)]);
    from = Math.max(from, g.x1);
  }
  if (from < w.x1 - 1) out.push([from, w.x1]);
  return out;
}

function Outline({ outside, picked, lit }: { outside: OutsideRoom[]; picked: ExteriorPick | null; lit: WallStretch[] }) {
  const geometry = React.useMemo(() => {
    const pts: number[] = [];
    const box = (r: OutsideRoom, w: OutsideWall, x0: number, x1: number, y0: number, y1: number, out: number) => {
      const { a, dir, normal } = w.wall;
      const at = (u: number, y: number) => [a.x + dir.x * u - normal.x * out, r.floor + y, a.z + dir.z * u - normal.z * out];
      const c = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
      for (let i = 0; i < 4; i++) pts.push(...c[i], ...c[(i + 1) % 4]);
    };
    for (const r of outside)
      for (const w of r.walls) {
        if (picked?.kind === "opening" && picked.roomId === r.room.id) {
          const f = w.features.find((x) => x.id === picked.featureId);
          if (f) box(r, w, f.offsetCm - 2, f.offsetCm + f.widthCm + 2, f.elevationCm - 2, f.elevationCm + f.heightCm + 2, w.thick + 1.5 + (f.type === "bayWindow" ? f.projectionCm : 0));
        } else if (picked?.kind === "wall") {
          const key = wallKey(r.room.id, w.wall.id);
          for (const s of lit) if (s.key === key || s.key === `${key}^`) for (const [x0, x1] of stretches(w)) box(r, w, x0, x1, Math.max(0, s.from - r.floor), s.to - r.floor, w.thick + 1.5);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return pts.length ? g : null;
  }, [outside, picked, lit]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <lineSegments scale={1 / CM_PER_UNIT} geometry={geometry} renderOrder={10} raycast={() => null}>
      <lineBasicMaterial color="#d98a35" toneMapped={false} transparent opacity={0.95} />
    </lineSegments>
  );
}

/* --------------------------------- Camera --------------------------------- */

const MOVE_MS = 900;

/** Where the camera stands for a shot, and what it looks at, in metres. `aspect` is the picture's width over its height. */
export function shotFrom(outside: OutsideRoom[], rooms: Room[], front: HouseFacing, highest: number, from: ExteriorShot["from"], aspect: number, /** How much of the top of the picture the buttons cover, 0 to 1. */ covered = 0) {
  const seen = outside.length ? outside.map((r) => r.edge).flat() : [{ x: 0, z: 0 }, { x: 500, z: 500 }];
  let b = { x0: Math.min(...seen.map((p) => p.x)), x1: Math.max(...seen.map((p) => p.x)), z0: Math.min(...seen.map((p) => p.z)), z1: Math.max(...seen.map((p) => p.z)) };
  if (from === "property") b = houseBounds(rooms);
  const top = Math.max(250, highest) / 100 + 0.2;
  const c = new THREE.Vector3((b.x0 + b.x1) / 200, 0, (b.z0 + b.z1) / 200);
  const [w, d] = [(b.x1 - b.x0) / 100, (b.z1 - b.z0) / 100];
  const halfV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const fit = (wide: number, tall: number) => Math.max(tall / 2 / halfV / (1 - covered), wide / 2 / (halfV * aspect)) * 1.24;
  // the middle of what is seen sits below the buttons
  const lift = (far: number) => far * halfV * covered * 0.8;
  if (from === "property" || from === "corner") {
    const f = FACING_DIR[front];
    const r = FACING_DIR[facingOf("right", front)];
    const high = from === "property" ? 0.75 : 0.26;
    const dir = new THREE.Vector3(f.x + r.x * 0.72, high, f.z + r.z * 0.72).normalize();
    const reach = fit(Math.hypot(w, d), top + (from === "property" ? Math.min(w, d) * 0.6 : 0));
    const far = reach + Math.min(w, d) * 0.3;
    const target = c.clone().setY(top * 0.42 + lift(far));
    return { target, position: target.clone().addScaledVector(dir, far) };
  }
  // shown off, the buttons are along the bottom
  const under = (far: number) => far * halfV * 0.12;
  if (from === "approach" || from === "garden") {
    const f = FACING_DIR[from === "garden" ? facingOf("back", front) : front];
    const r = FACING_DIR[facingOf("right", front)];
    const dir = new THREE.Vector3(f.x + r.x * 0.62, 0, f.z + r.z * 0.62).normalize();
    const far = fit(Math.hypot(w, d) * 0.9, top) * 1.06 + Math.min(w, d) * 0.3;
    const target = c.clone().setY(top * 0.44 - under(far));
    // over the garden fence at the back
    return { target, position: c.clone().addScaledVector(dir, far).setY(from === "garden" ? 2.7 : EYE) };
  }
  if (from === "above") {
    const f = FACING_DIR[front];
    const r = FACING_DIR[facingOf("left", front)];
    const dir = new THREE.Vector3(f.x + r.x * 0.8, 0.62, f.z + r.z * 0.8).normalize();
    const target = c.clone().setY(top * 0.35);
    const far = fit(Math.hypot(w, d), top) * 1.05 + Math.min(w, d) * 0.3;
    target.y -= under(far);
    return { target, position: target.clone().addScaledVector(dir, far) };
  }
  if (from === "entrance") {
    const at = entranceOf(outside, front);
    if (at) {
      const out = FACING_DIR[at.way];
      const side = FACING_DIR[facingOf("right", at.way)];
      const far = Math.max(5.6, 3.4 / aspect / halfV / 2);
      const target = new THREE.Vector3(at.x / 100, 0, at.z / 100).setY(1.05);
      return { target, position: target.clone().add(new THREE.Vector3(out.x * far + side.x * far * 0.14, EYE - 1.05, out.z * far + side.z * far * 0.14)) };
    }
  }
  const n = FACING_DIR[facingOf(from === "street" || from === "entrance" ? "front" : from, front)];
  const [wide, deep] = n.x ? [d, w] : [w, d];
  // from the near wall of the house, a little above eye level
  const back = fit(wide, top);
  const far = deep / 2 + back;
  const target = c.clone().setY(from === "street" || from === "entrance" ? top / 2 - under(back) : top / 2 + lift(back));
  return { target, position: new THREE.Vector3(c.x + n.x * far, from === "street" || from === "entrance" ? EYE : Math.max(1.7, top * 0.42), c.z + n.z * far) };
}

function Shots({ outside, rooms, front, highest, shot }: { highest: number; outside: OutsideRoom[]; rooms: Room[]; front: HouseFacing; shot: ExteriorShot }) {
  const get = useThree((s) => s.get);
  const move = React.useRef<{ t: number; from: THREE.Vector3; to: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3 } | null>(null);
  const first = React.useRef(true);
  const latest = React.useRef({ outside, rooms, front, highest });
  React.useEffect(() => {
    latest.current = { outside, rooms, front, highest };
  });
  React.useEffect(() => {
    const { camera, size, invalidate } = get();
    const l = latest.current;
    const to = shotFrom(l.outside, l.rooms, l.front, l.highest, shot.from, size.width / Math.max(1, size.height), Math.min(0.4, (size.width < 640 ? 140 : 90) / Math.max(1, size.height)));
    const controls = get().controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (first.current || !controls) {
      camera.position.copy(to.position);
      camera.lookAt(to.target);
      controls?.target.copy(to.target);
      controls?.update();
    }
    move.current = { t: first.current ? 1 : 0, from: camera.position.clone(), to: to.position, a: controls?.target.clone() ?? to.target, b: to.target };
    first.current = false;
    invalidate();
  }, [shot, get]);
  // taking hold of the view stops it
  const controls = useThree((s) => s.controls) as unknown as THREE.EventDispatcher<{ start: object }> | null;
  React.useEffect(() => {
    const stop = () => void (move.current = null);
    controls?.addEventListener("start", stop);
    return () => controls?.removeEventListener("start", stop);
  }, [controls]);
  useFrame(({ camera, controls: c, invalidate }, seconds) => {
    const m = move.current;
    const orbit = c as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!m || !orbit) return;
    m.t = Math.min(1, m.t + (Math.min(seconds, 0.1) * 1000) / MOVE_MS);
    const k = m.t * m.t * (3 - 2 * m.t);
    orbit.target.lerpVectors(m.a, m.b, k);
    // swing round the house rather than through it
    const [p, q] = [m.from.clone().sub(m.a), m.to.clone().sub(m.b)];
    const [r0, r1] = [Math.hypot(p.x, p.z), Math.hypot(q.x, q.z)];
    const a0 = Math.atan2(p.z, p.x);
    let turn = Math.atan2(q.z, q.x) - a0;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const r = r0 + (r1 - r0) * k;
    camera.position.set(orbit.target.x + Math.cos(a0 + turn * k) * r, orbit.target.y + p.y + (q.y - p.y) * k, orbit.target.z + Math.sin(a0 + turn * k) * r);
    orbit.update();
    if (m.t >= 1) move.current = null;
    else invalidate();
  });
  return null;
}
