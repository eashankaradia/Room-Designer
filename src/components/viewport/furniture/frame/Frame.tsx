"use client";

import * as React from "react";
import * as THREE from "three";
import type { FrameDesign } from "@/lib/types";
import { frameDef, type FrameDef } from "@/lib/furniture/frames";
import { archRise, outlineOf, type MirrorShape } from "@/lib/furniture/mirrorShape";
import { beadsAlong, mould, type Corners, type Run } from "./moulding";

/** Lengths of moulding (none unless wanted), made again only when their shape changes. */
export function useRuns(shape: MirrorShape, w: number, h: number, d: FrameDef, f: number, back: number, front: number, glass: number, wanted = true, radius = 0, joint?: Corners["joint"]): Run[] {
  const runs = React.useMemo(() => (wanted ? mould(shape, w, h, d, f, back, front, glass, { radius, joint }) : []), [shape, w, h, d, f, back, front, glass, wanted, radius, joint]);
  React.useEffect(() => () => runs.forEach((r) => r.geometry.dispose()), [runs]);
  return runs;
}

/** A frame w × h cm centred on the origin and facing +Z, from `back` to `front`, holding glass at `glass`. */
export function Frame({ design, shape = "rect", w, h, f, back, front, glass, m, radius = 0, joint }: { radius?: number; joint?: Corners["joint"]; design: FrameDesign | undefined; shape?: MirrorShape; w: number; h: number; f: number; back: number; front: number; glass: number; m: THREE.Material }) {
  const d = frameDef(design);
  if (d.id === "sunburst") return <Sunburst w={w} h={h} f={f} back={back} front={front} glass={glass} m={m} />;
  return (
    <group>
      <Moulding d={d} shape={shape} w={w} h={h} f={f} back={back} front={front} glass={glass} m={m} radius={radius} joint={joint} />
      {shape === "rect" && joint === "blocks" && <Blocks w={w} h={h} f={f} back={back} front={front} m={m} />}
      {d.beads && <Beads d={d} shape={shape} w={w} h={h} f={f} back={back} front={front} m={m} radius={radius} skip={joint === "blocks" ? f : 0} />}
      {d.id === "panes" && <Panes shape={shape} w={w - 2 * f} h={h - 2 * f} f={f} from={glass} to={front - (front - glass) * 0.25} m={m} />}
    </group>
  );
}

interface Box {
  shape: MirrorShape;
  w: number;
  h: number;
  f: number;
  back: number;
  front: number;
  m: THREE.Material;
}

function Moulding({ d, shape, w, h, f, back, front, glass, m, radius, joint }: Box & { d: FrameDef; glass: number; radius?: number; joint?: Corners["joint"] }) {
  const runs = useRuns(shape, w, h, d, f, back, front, glass - 0.05, true, radius, joint);
  return runs.map((r, i) => <mesh key={i} geometry={r.geometry} rotation={[0, 0, r.turn]} material={m} castShadow receiveShadow />);
}

function Beads({ d, shape, w, h, f, back, front, m, radius, skip }: Box & { d: FrameDef; radius: number; skip: number }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const r = d.beads!.r * f;
  const spots = React.useMemo(() => beadsAlong(shape, w, h, d.beads!.u * f, r, radius).filter(([x, y]) => !skip || Math.abs(x) < w / 2 - skip - r || Math.abs(y) < h / 2 - skip - r), [shape, w, h, f, r, d, radius, skip]);
  const z = back + (front - back) * 0.45;
  const tall = Math.min(1, ((front - back) * 0.5) / r);
  React.useLayoutEffect(() => {
    const at = new THREE.Matrix4();
    spots.forEach(([x, y], i) => ref.current!.setMatrixAt(i, at.makeScale(r, r, r * tall).setPosition(x, y, z)));
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [spots, z, r, tall]);
  return (
    <instancedMesh key={spots.length} ref={ref} args={[undefined, undefined, spots.length]} material={m} castShadow receiveShadow>
      <sphereGeometry args={[1, 12, 8]} />
    </instancedMesh>
  );
}

/** A square block in each corner with a turned roundel on it. */
function Blocks({ w, h, f, back, front, m }: Omit<Box, "shape">) {
  const disc = React.useMemo(() => new THREE.LatheGeometry([[0.38, 0], [0.34, 0.15], [0.28, 0.15], [0.22, 0.05], [0.16, 0.06], [0.1, 0.17], [0, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateX(Math.PI / 2), []);
  React.useEffect(() => () => disc.dispose(), [disc]);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => (
    <group key={`${x}${y}`} position={[x * (w / 2 - f / 2), y * (h / 2 - f / 2), 0]}>
      <mesh position={[0, 0, (back + front + 0.3) / 2]} material={m} castShadow receiveShadow>
        <boxGeometry args={[f, f, front + 0.3 - back]} />
      </mesh>
      <mesh geometry={disc} position={[0, 0, front + 0.3]} scale={[f, f, Math.min(f, 6)]} material={m} castShadow receiveShadow />
    </group>
  ));
}

/** Glazing bars dividing the mirror into panes. */
function Panes({ shape, w, h, f, from, to, m }: { shape: MirrorShape; w: number; h: number; f: number; from: number; to: number; m: THREE.Material }) {
  const bar = Math.max(0.8, f * 0.5);
  const cols = Math.max(2, Math.min(5, Math.round(w / 26)));
  const rows = Math.max(2, Math.min(8, Math.round(h / 34)));
  const z = (from + to) / 2;
  const deep = to - from;
  const rise = shape === "arch" ? archRise(w, h) : 0;
  // how far a bar reaches before it meets the frame
  const oval = shape === "round" || shape === "organic";
  const top = (x: number) => (oval ? (h / 2) * Math.sqrt(1 - ((2 * x) / w) ** 2) : h / 2 - rise + (rise ? rise * Math.sqrt(1 - ((2 * x) / w) ** 2) : 0));
  const reach = (y: number) => {
    if (oval) return (w / 2) * Math.sqrt(Math.max(0, 1 - ((2 * y) / h) ** 2));
    const over = y - (h / 2 - rise);
    return rise && over > 0 ? (w / 2) * Math.sqrt(Math.max(0, 1 - (over / rise) ** 2)) : w / 2;
  };
  return (
    <group>
      {Array.from({ length: cols - 1 }, (_, i) => {
        const x = -w / 2 + ((i + 1) * w) / cols;
        const y1 = top(x);
        const y0 = oval ? -y1 : -h / 2;
        return (
          <mesh key={`c${i}`} position={[x, (y0 + y1) / 2, z]} material={m} castShadow receiveShadow>
            <boxGeometry args={[bar, y1 - y0, deep]} />
          </mesh>
        );
      })}
      {Array.from({ length: rows - 1 }, (_, i) => {
        const y = -h / 2 + ((i + 1) * h) / rows;
        return (
          <mesh key={`r${i}`} position={[0, y, z - 0.03]} material={m} castShadow receiveShadow>
            <boxGeometry args={[2 * reach(y), bar, deep]} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Rays of three lengths round a ring. */
function Sunburst({ w, h, f, back, front, glass, m }: Omit<Box, "shape"> & { glass: number }) {
  const ring = Math.min(3, f * 0.22);
  const iw = w - 2 * (f - ring);
  const ih = h - 2 * (f - ring);
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const n = 72;
  const ray = React.useMemo(() => new THREE.CylinderGeometry(0.16, 0.5, 1, 4, 1).translate(0, 0.5, 0), []);
  React.useEffect(() => () => ray.dispose(), [ray]);
  React.useLayoutEffect(() => {
    const at = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    const wide = Math.min(1.6, (Math.PI * (iw + ih)) / 2 / n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const reach = i % 6 === 0 ? 1 : i % 2 === 0 ? 0.78 : 0.5;
      const x0 = c * (iw / 2 - ring / 2);
      const y0 = s * (ih / 2 - ring / 2);
      const x1 = c * (iw / 2 + (w - iw) * 0.5 * reach);
      const y1 = s * (ih / 2 + (h - ih) * 0.5 * reach);
      at.compose(new THREE.Vector3(x0, y0, back + (front - back) * (i % 2 ? 0.25 : 0.4)), q.setFromAxisAngle(Z, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2), new THREE.Vector3(wide, Math.hypot(x1 - x0, y1 - y0), wide * 0.6));
      ref.current!.setMatrixAt(i, at);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [w, h, iw, ih, ring, back, front]);
  return (
    <group>
      <instancedMesh ref={ref} args={[ray, undefined, n]} material={m} castShadow receiveShadow />
      <Moulding d={frameDef("rounded")} shape="round" w={iw} h={ih} f={ring} back={back} front={front} glass={glass} m={m} />
    </group>
  );
}

/** A flat board in the shape of the frame, w × h cm centred on the origin, from z0 to z1. */
export function Board({ shape, w, h, z0, z1, m, radius = 0 }: { shape: MirrorShape; w: number; h: number; z0: number; z1: number; m: THREE.Material; radius?: number }) {
  const geometry = React.useMemo(() => {
    if (shape === "rect" && radius < 0.05) return new THREE.BoxGeometry(w, h, z1 - z0).translate(0, 0, (z0 + z1) / 2);
    return new THREE.ExtrudeGeometry(new THREE.Shape(outlineOf(shape, w, h, radius).map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0);
  }, [shape, w, h, z0, z1, radius]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}

const SLOPE: FrameDef = { ...frameDef("plain"), pattern: undefined, height: ({ u }) => u, steps: () => [0, 1] };
let polished: THREE.MeshStandardMaterial | null = null;

/** The sloping polished edge of bevelled glass, lying on the glass at z = 0. */
export function GlassBevel({ shape, w, h, radius }: { shape: MirrorShape; w: number; h: number; radius: number }) {
  const f = Math.min(2.5, Math.min(w, h) * 0.05);
  const runs = useRuns(shape, w, h, SLOPE, f, 0.02, 0.4, 0.02, true, radius);
  const m = (polished ??= new THREE.MeshStandardMaterial({ color: "#f2f7f8", roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, userData: { finish: "print" } }));
  return runs.map((r, i) => <mesh key={i} geometry={r.geometry} rotation={[0, 0, r.turn]} material={m} />);
}
