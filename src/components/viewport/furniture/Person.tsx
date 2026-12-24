"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { touchShadows } from "../redraw";
import type { FurniturePlacement, Room } from "@/lib/types";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { footprintParts, partsOverlap, footprint } from "@/lib/geometry/furniture";

/**
 * A plain mannequin for judging scale: standing, seated (hips on the seat,
 * thighs forward, feet down) or walking. Proportions follow the person's
 * height; clothes take the piece's two colours. Units are cm, origin on the
 * floor under the body's centre, facing +Z like every other piece.
 */

const SKIN = "#d8c3ad";

type Pose = { thighL: number; thighR: number; kneeL: number; kneeR: number; armL: number; armR: number; elbow: number; lean: number };

function useMats(p: FurniturePlacement) {
  return React.useMemo(
    () => ({
      skin: new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75 }),
      top: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85 }),
      bottom: new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.85 }),
      shoe: new THREE.MeshStandardMaterial({ color: "#2b2724", roughness: 0.6 }),
    }),
    [p.color, p.accentColor],
  );
}

function Capsule({ r, len, m, y = 0 }: { r: number; len: number; m: THREE.Material; y?: number }) {
  return (
    <mesh position={[0, y, 0]} material={m} castShadow>
      <capsuleGeometry args={[r, Math.max(0.01, len - 2 * r), 4, 10]} />
    </mesh>
  );
}

const D = THREE.MathUtils.degToRad;

/** The body, posed. `poseRef` lets the walker animate limbs without re-rendering. */
export function PersonBody({ p, pose, poseRef }: { p: FurniturePlacement; pose: "stand" | "sit" | "walk"; poseRef?: React.MutableRefObject<Pose> }) {
  const m = useMats(p);
  const H = p.heightCm;
  const legR = 0.046 * H;
  const thigh = 0.245 * H;
  const shin = 0.255 * H;
  const armR = 0.032 * H;
  const upper = 0.175 * H;
  const fore = 0.2 * H;
  const hipW = 0.058 * H;
  const shoulderW = 0.122 * H;
  const torsoLen = 0.29 * H;
  const headR = 0.062 * H;

  const sitting = pose === "sit";
  const hipY = sitting ? (p.params.sitCm ?? 45) - 3 + legR : thigh + shin + 0.03 * H;
  const hipZ = sitting ? -0.09 * H : 0;

  const thighLRef = React.useRef<THREE.Group>(null);
  const thighRRef = React.useRef<THREE.Group>(null);
  const kneeLRef = React.useRef<THREE.Group>(null);
  const kneeRRef = React.useRef<THREE.Group>(null);
  const armLRef = React.useRef<THREE.Group>(null);
  const armRRef = React.useRef<THREE.Group>(null);
  const elbowLRef = React.useRef<THREE.Group>(null);
  const elbowRRef = React.useRef<THREE.Group>(null);
  const torsoRef = React.useRef<THREE.Group>(null);
  const base: Pose = sitting
    ? { thighL: -88, thighR: -86, kneeL: 88, kneeR: 84, armL: -18, armR: -20, elbow: -45, lean: -8 }
    : { thighL: 0, thighR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, elbow: -8, lean: 0 };

  useFrame(() => {
    const q = poseRef?.current ?? base;
    if (thighLRef.current) thighLRef.current.rotation.x = D(q.thighL);
    if (thighRRef.current) thighRRef.current.rotation.x = D(q.thighR);
    if (kneeLRef.current) kneeLRef.current.rotation.x = D(q.kneeL);
    if (kneeRRef.current) kneeRRef.current.rotation.x = D(q.kneeR);
    if (armLRef.current) armLRef.current.rotation.x = D(q.armL);
    if (armRRef.current) armRRef.current.rotation.x = D(q.armR);
    if (elbowLRef.current) elbowLRef.current.rotation.x = D(q.elbow);
    if (elbowRRef.current) elbowRRef.current.rotation.x = D(q.elbow);
    if (torsoRef.current) torsoRef.current.rotation.x = D(q.lean);
  });

  const leg = (side: 1 | -1) => (
    <group ref={side < 0 ? thighLRef : thighRRef} position={[side * hipW, 0, 0]} rotation={[D(side < 0 ? base.thighL : base.thighR), 0, 0]}>
      <Capsule r={legR} len={thigh} m={m.bottom} y={-thigh / 2} />
      <group ref={side < 0 ? kneeLRef : kneeRRef} position={[0, -thigh, 0]} rotation={[D(side < 0 ? base.kneeL : base.kneeR), 0, 0]}>
        <Capsule r={legR * 0.82} len={shin} m={m.bottom} y={-shin / 2} />
        <mesh position={[0, -shin + 1.5, legR * 0.9]} material={m.shoe} castShadow>
          <boxGeometry args={[legR * 1.7, 4, 0.15 * H]} />
        </mesh>
      </group>
    </group>
  );
  const arm = (side: 1 | -1) => (
    <group ref={side < 0 ? armLRef : armRRef} position={[side * shoulderW, torsoLen - armR, 0]} rotation={[D(side < 0 ? base.armL : base.armR), 0, D(side * 6)]}>
      <Capsule r={armR} len={upper} m={m.top} y={-upper / 2} />
      <group ref={side < 0 ? elbowLRef : elbowRRef} position={[0, -upper, 0]} rotation={[D(base.elbow), 0, 0]}>
        <Capsule r={armR * 0.85} len={fore} m={m.skin} y={-fore / 2} />
      </group>
    </group>
  );

  return (
    <group position={[0, hipY, hipZ]}>
      {leg(-1)}
      {leg(1)}
      {/* pelvis */}
      <mesh position={[0, 0.01 * H, 0]} rotation={[0, 0, Math.PI / 2]} material={m.bottom} castShadow>
        <capsuleGeometry args={[0.07 * H, hipW * 1.4, 4, 10]} />
      </mesh>
      <group ref={torsoRef} rotation={[D(base.lean), 0, 0]}>
        {/* chest: a capsule squashed front to back */}
        <mesh position={[0, torsoLen * 0.55, 0]} scale={[1, 1, 0.62]} material={m.top} castShadow>
          <capsuleGeometry args={[0.1 * H, torsoLen * 0.55, 4, 12]} />
        </mesh>
        {arm(-1)}
        {arm(1)}
        <Capsule r={0.028 * H} len={0.06 * H} m={m.skin} y={torsoLen + 0.02 * H} />
        <mesh position={[0, torsoLen + 0.075 * H + headR * 0.7, 0.005 * H]} scale={[0.9, 1.08, 1]} material={m.skin} castShadow>
          <sphereGeometry args={[headR, 20, 16]} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- Walking --------------------------------- */

const CELL = 20;

/** Free floor cells a person can walk through: inside the walls and clear of furniture. */
function walkGrid(room: Pick<Room, "lengthCm" | "widthCm" | "furniture">, selfId: string) {
  const nx = Math.max(1, Math.floor(room.lengthCm / CELL));
  const nz = Math.max(1, Math.floor(room.widthCm / CELL));
  const blocks = room.furniture
    .filter((f) => f.id !== selfId && !CATEGORY_META[f.category].underlay && f.category !== "person" && f.category !== "curtains" && f.elevationCm < 100 && !(f.category === "lighting" && f.params.lamp !== "floor"))
    .flatMap((f) => footprintParts(f));
  const free = new Uint8Array(nx * nz);
  const margin = 22;
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      const x = (i + 0.5) * (room.lengthCm / nx);
      const z = (k + 0.5) * (room.widthCm / nz);
      if (x < margin || z < margin || x > room.lengthCm - margin || z > room.widthCm - margin) continue;
      const body = [footprint({ xCm: x, zCm: z, widthCm: 2 * margin, depthCm: 2 * margin, rotationDeg: 0 })];
      if (!partsOverlap(blocks, body)) free[i * nz + k] = 1;
    }
  return { nx, nz, free, cx: room.lengthCm / nx, cz: room.widthCm / nz };
}

function pathTo(g: ReturnType<typeof walkGrid>, from: number, to: number): number[] | null {
  const prev = new Int32Array(g.nx * g.nz).fill(-1);
  const q = [from];
  prev[from] = from;
  while (q.length) {
    const c = q.shift()!;
    if (c === to) break;
    const i = Math.floor(c / g.nz);
    const k = c % g.nz;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di;
      const b = k + dk;
      if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
      const n = a * g.nz + b;
      if (!g.free[n] || prev[n] >= 0) continue;
      // no cutting corners past furniture
      if (di && dk && (!g.free[a * g.nz + k] || !g.free[i * g.nz + b])) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[to] < 0) return null;
  const out = [to];
  while (out[0] !== from) out.unshift(prev[out[0]]);
  return out;
}

/**
 * A person strolling between random free spots at walking pace, turning to
 * face where they're going, with a pause at each stop. Only the scene moves:
 * the saved position (where they start) isn't changed.
 */
export function Walker({ p, room, onSelect }: { p: FurniturePlacement; room: Pick<Room, "lengthCm" | "widthCm" | "furniture">; onSelect: () => void }) {
  const group = React.useRef<THREE.Group>(null);
  const layout = room.furniture.map((f) => `${f.id}:${f.xCm},${f.zCm},${f.rotationDeg},${f.widthCm},${f.depthCm}`).join("|");
  const grid = React.useMemo(() => walkGrid(room, p.id), [layout, room.lengthCm, room.widthCm, p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = React.useRef({ x: p.xCm, z: p.zCm, heading: (-p.rotationDeg * Math.PI) / 180, path: [] as { x: number; z: number }[], wait: 0.6, phase: 0, moving: 0 });
  const pose = React.useRef<Pose>({ thighL: 0, thighR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, elbow: -10, lean: 0 });
  const speed = 105 * (p.heightCm / 175); // cm/s

  React.useEffect(() => {
    state.current.x = p.xCm;
    state.current.z = p.zCm;
    state.current.path = [];
  }, [p.xCm, p.zCm, grid]);

  useFrame(({ invalidate }, dt0) => {
    // out for a stroll: keep drawing, shadow and all
    invalidate();
    touchShadows();
    const dt = Math.min(dt0, 0.05);
    const s = state.current;
    const cellOf = (x: number, z: number) => Math.max(0, Math.min(grid.nx - 1, Math.floor(x / grid.cx))) * grid.nz + Math.max(0, Math.min(grid.nz - 1, Math.floor(z / grid.cz)));
    if (!s.path.length) {
      s.wait -= dt;
      if (s.wait <= 0) {
        const frees: number[] = [];
        for (let n = 0; n < grid.free.length; n++) if (grid.free[n]) frees.push(n);
        const start = cellOf(s.x, s.z);
        for (let tries = 0; tries < 6 && frees.length; tries++) {
          const target = frees[Math.floor(Math.random() * frees.length)];
          const route = pathTo(grid, grid.free[start] ? start : target, target);
          if (route && route.length > 3) {
            s.path = route.map((c) => ({ x: (Math.floor(c / grid.nz) + 0.5) * grid.cx, z: ((c % grid.nz) + 0.5) * grid.cz }));
            break;
          }
        }
        s.wait = 1 + Math.random() * 2;
      }
    }
    let moving = false;
    if (s.path.length) {
      const t = s.path[0];
      const dx = t.x - s.x;
      const dz = t.z - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4) s.path.shift();
      else {
        moving = true;
        const want = Math.atan2(dx, dz);
        let diff = want - s.heading;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        s.heading += diff * Math.min(1, dt * 6);
        const step = Math.min(dist, speed * dt * (Math.abs(diff) > 1.2 ? 0.3 : 1));
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
      }
    }
    s.moving += ((moving ? 1 : 0) - s.moving) * Math.min(1, dt * 5);
    s.phase += dt * (speed / (0.38 * p.heightCm)) * Math.PI;
    const a = Math.sin(s.phase) * s.moving;
    const q = pose.current;
    q.thighL = 24 * a;
    q.thighR = -24 * a;
    q.kneeL = Math.max(0, -Math.sin(s.phase + 0.6)) * 35 * s.moving;
    q.kneeR = Math.max(0, Math.sin(s.phase + 0.6)) * 35 * s.moving;
    q.armL = -20 * a;
    q.armR = 20 * a;
    q.lean = 3 * s.moving;
    const g = group.current;
    if (g) {
      g.position.set(s.x, Math.abs(Math.cos(s.phase)) * 1.5 * s.moving, s.z);
      g.rotation.y = s.heading;
    }
  });

  return (
    <group
      ref={group}
      position={[p.xCm, 0, p.zCm]}
      name={`furniture-${p.id}`}
      onClick={(e) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        onSelect();
      }}
    >
      <PersonBody p={p} pose="walk" poseRef={pose} />
    </group>
  );
}
