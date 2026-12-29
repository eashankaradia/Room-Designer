"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { DressingModel } from "./dressing/DressingModel";
import { Books, type Book } from "./books";
import { joined, smooth, tube, turned, type P2 } from "./shaping";
import { SmallModel } from "./household/HouseholdModel";
import { useGlowBoost, usePieceOn } from "./Powered";

/**
 * Home items (category "decoration", params.decor): record player, records,
 * speakers, tech, books, frames, flowers, candles, a fruit bowl, a clock, a folded
 * throw, a basket. Built in centimetres like the other procedural models:
 * origin at the footprint centre on the floor, front facing +Z, and the whole
 * thing filling exactly width × depth × height. Main colour is the body (plinth,
 * cabinet, vase, fabric), accent the detail (lid trim, cones, blooms, fruit).
 */

export interface DecorMats {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
}

/** Colours for record sleeves and book spines. */
const SPINES = ["#7d3b32", "#2f4858", "#c9a24a", "#41584f", "#e6dccb", "#8c5a4a", "#3b3a5a", "#a8643c", "#5f7a52", "#d07a5f", "#26292c", "#b7b0a4"];

function useExtras() {
  const mats = React.useMemo(
    () => ({
      vinyl: new THREE.MeshStandardMaterial({ color: "#111111", roughness: 0.25, metalness: 0.1 }),
      label: new THREE.MeshStandardMaterial({ color: "#c0453a", roughness: 0.7 }),
      lid: new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }),
      steel: new THREE.MeshStandardMaterial({ color: "#c9c9c6", roughness: 0.3, metalness: 0.9 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1b1a19", roughness: 0.6 }),
      cone: new THREE.MeshStandardMaterial({ color: "#2b2a29", roughness: 0.85 }),
      stem: new THREE.MeshStandardMaterial({ color: "#4f6b3a", roughness: 0.7, side: THREE.DoubleSide }),
      pages: new THREE.MeshStandardMaterial({ color: "#efe9dc", roughness: 0.95 }),
      sky: new THREE.MeshStandardMaterial({ color: "#a9c3d6", roughness: 0.8 }),
      hill: new THREE.MeshStandardMaterial({ color: "#7d9466", roughness: 0.8 }),
      wick: new THREE.MeshStandardMaterial({ color: "#2a2622", roughness: 1 }),
      apple: new THREE.MeshStandardMaterial({ color: "#8fb04a", roughness: 0.5 }),
      // small lights and a screen, bright enough to notice in a dim room without lighting it
      blue: new THREE.MeshStandardMaterial({ color: "#7fb4e8", emissive: "#4f9be0", emissiveIntensity: 0.5, roughness: 0.4 }),
      screen: new THREE.MeshStandardMaterial({ color: "#5f8ba6", emissive: "#35607c", emissiveIntensity: 0.35, roughness: 0.15 }),
      white: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.25, roughness: 0.4 }),
      sun: new THREE.MeshStandardMaterial({ color: "#f6cf5f", emissive: "#e0a92f", emissiveIntensity: 0.3, roughness: 0.4 }),
      beam: new THREE.MeshBasicMaterial({ color: "#eaf2ff" }),
      flame: new THREE.MeshBasicMaterial({ color: "#ffbe63" }),
      lens: new THREE.MeshPhysicalMaterial({ color: "#1a2233", roughness: 0.04, metalness: 0.2, clearcoat: 1 }),
      spines: SPINES.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })),
    }),
    [],
  );
  const on = usePieceOn();
  const boost = useGlowBoost();
  React.useLayoutEffect(() => {
    const show = (m: THREE.MeshStandardMaterial, lit: string, dark: string, glow: number) => {
      m.color.set(on ? lit : dark);
      m.emissiveIntensity = on ? glow * boost : 0;
    };
    show(mats.blue, "#7fb4e8", "#2b3036", 0.5);
    show(mats.screen, "#5f8ba6", "#0b0e11", 0.35);
    show(mats.white, "#ffffff", "#0b0e11", 0.25);
    show(mats.sun, "#f6cf5f", "#0b0e11", 0.3);
    mats.beam.color.set("#eaf2ff").multiplyScalar(boost);
    mats.flame.color.set("#ffbe63").multiplyScalar(boost);
  }, [mats, on, boost]);
  React.useEffect(() => () => {
    Object.values(mats).flat().forEach((m) => (m as THREE.Material).dispose());
  }, [mats]);
  return mats;
}

type Extras = ReturnType<typeof useExtras>;
type Shape = { w: number; d: number; h: number; m: DecorMats; x: Extras };

/** Box by extents. */
function Bx({ x0, x1, y0, y1, z0, z1, m, r = 0 }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return null;
  const pos: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  if (radius > 0.2) return <RoundedBox args={[w, h, d]} radius={radius} smoothness={3} position={pos} material={m} castShadow receiveShadow />;
  return (
    <mesh position={pos} material={m} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

/** Upright cylinder standing on y0. */
function Cyl({ x = 0, z = 0, y0, h, r, r2, m, seg = 32 }: { x?: number; z?: number; y0: number; h: number; r: number; r2?: number; m: THREE.Material; seg?: number }) {
  return (
    <mesh position={[x, y0 + h / 2, z]} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[r2 ?? r, r, h, seg]} />
    </mesh>
  );
}

/** A disc facing +Z (speaker cones, clock faces, dials). */
function FrontDisc({ x, y, z, r, depth, m }: { x: number; y: number; z: number; r: number; depth: number; m: THREE.Material }) {
  return (
    <mesh position={[x, y, z + depth / 2]} rotation={[Math.PI / 2, 0, 0]} material={m} castShadow>
      <cylinderGeometry args={[r, r, depth, 28]} />
    </mesh>
  );
}

function RecordPlayer({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const foot = Math.min(1.5, h * 0.1);
  const plinthTop = foot + h * 0.42;
  const r = Math.min(w * 0.36, d * 0.44);
  const cx = -w / 2 + r + w * 0.06;
  const deck = plinthTop + 1.6;
  const pivot: [number, number] = [w / 2 - w * 0.12, -d / 2 + d * 0.2];
  const armTo: [number, number] = [cx + r * 0.55, r * 0.45];
  const armLen = Math.hypot(armTo[0] - pivot[0], armTo[1] - pivot[1]);
  const armYaw = Math.atan2(-(armTo[1] - pivot[1]), armTo[0] - pivot[0]);
  const lidY0 = plinthTop;
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} x={sx * (w / 2 - 4)} z={sz * (d / 2 - 4)} y0={0} h={foot} r={2} m={x.dark} seg={16} />))}
      <Bx x0={-w / 2} x1={w / 2} y0={foot} y1={plinthTop} z0={-d / 2} z1={d / 2} m={m.main} r={0.6} />
      {/* platter and the record on it */}
      <Cyl x={cx} y0={plinthTop} h={1.2} r={r} m={x.steel} />
      <Cyl x={cx} y0={plinthTop + 1.2} h={0.3} r={r * 0.97} m={x.vinyl} />
      <Cyl x={cx} y0={plinthTop + 1.5} h={0.05} r={r * 0.33} m={x.label} />
      <Cyl x={cx} y0={plinthTop + 1.5} h={1} r={0.35} m={x.steel} seg={10} />
      {/* tonearm on its pivot */}
      <Cyl x={pivot[0]} z={pivot[1]} y0={plinthTop} h={3} r={1.6} m={x.steel} />
      <group position={[pivot[0], deck + 1.6, pivot[1]]} rotation={[0, armYaw, 0]}>
        <mesh position={[armLen / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={x.steel} castShadow>
          <cylinderGeometry args={[0.35, 0.35, armLen, 10]} />
        </mesh>
        <Bx x0={armLen - 1} x1={armLen + 1.2} y0={-0.8} y1={0.4} z0={-0.9} z1={0.9} m={x.dark} />
        <Cyl x={-2.5} y0={-1} h={2} r={1.2} m={x.dark} seg={16} />
      </group>
      {/* speed knob at the front corner */}
      <Cyl x={w / 2 - 4} z={d / 2 - 4} y0={plinthTop} h={0.9} r={1.4} m={m.metal} seg={16} />
      {/* smoked dust lid, closed */}
      <mesh position={[0, (lidY0 + h) / 2, 0]} material={x.lid} renderOrder={2}>
        <boxGeometry args={[w - 0.4, h - lidY0, d - 0.4]} />
      </mesh>
      <Bx x0={-w / 2 + 0.2} x1={w / 2 - 0.2} y0={h - 0.25} y1={h} z0={-d / 2 + 0.2} z1={d / 2 - 0.2} m={x.lid} />
    </group>
  );
}

function Records({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const t = 1.4;
  const wallH = h * 0.7;
  const sleeves = React.useMemo(() => {
    const rnd = mulberry32(7);
    const n = Math.max(4, Math.floor((d - 2 * t - 2) / 1.1));
    return Array.from({ length: n }, (_, i) => ({ z: -d / 2 + t + 1 + i * ((d - 2 * t - 2) / n), c: Math.floor(rnd() * SPINES.length), tilt: (rnd() - 0.5) * 0.08 }));
  }, [d]);
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={t} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2} x1={-w / 2 + t} y0={0} y1={wallH} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={w / 2 - t} x1={w / 2} y0={0} y1={wallH} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={wallH * 0.55} z0={-d / 2} z1={-d / 2 + t} m={m.main} />
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={wallH * 0.55} z0={d / 2 - t} z1={d / 2} m={m.main} />
      {sleeves.map((s, i) => (
        <mesh key={i} position={[0, t + (h - t) / 2, s.z]} rotation={[s.tilt, 0, 0]} material={x.spines[s.c]} castShadow>
          <boxGeometry args={[Math.min(31.4, w - 2 * t - 0.6), h - t - 0.3, 0.5]} />
        </mesh>
      ))}
    </group>
  );
}

function Speaker({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const woofer = Math.min(w * 0.36, h * 0.25);
  const tweeter = Math.min(w * 0.13, h * 0.08);
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2 - 0.6} m={m.main} r={0.5} />
      <Bx x0={-w / 2 + 0.3} x1={w / 2 - 0.3} y0={0.3} y1={h - 0.3} z0={d / 2 - 0.8} z1={d / 2 - 0.2} m={m.accent} />
      <FrontDisc x={0} y={h * 0.36} z={d / 2 - 0.3} r={woofer} depth={0.3} m={x.dark} />
      <FrontDisc x={0} y={h * 0.36} z={d / 2 - 0.2} r={woofer * 0.7} depth={0.2} m={x.cone} />
      <FrontDisc x={0} y={h * 0.36} z={d / 2 - 0.1} r={woofer * 0.2} depth={0.1} m={x.steel} />
      <FrontDisc x={0} y={h * 0.76} z={d / 2 - 0.3} r={tweeter} depth={0.3} m={x.steel} />
    </group>
  );
}

function SmartSpeaker({ w, d, h, m }: { w: number; d: number; h: number; m: DecorMats }) {
  const r = Math.min(w, d) / 2;
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <Cyl y0={0} h={h * 0.93} r={r} r2={r * 0.94} m={m.fabric} />
      <Cyl y0={h * 0.93} h={h * 0.07} r={r * 0.94} r2={r * 0.88} m={m.accent} />
    </group>
  );
}

function Radio({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const body = h * 0.82;
  const front = d / 2;
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={body} z0={-d / 2} z1={d / 2 - 0.3} m={m.main} r={1.5} />
      <Bx x0={-w / 2 + 1.5} x1={w * 0.08} y0={1.5} y1={body - 1.5} z0={front - 0.6} z1={front} m={m.accent} r={0.4} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Bx key={i} x0={-w / 2 + 2.5} x1={w * 0.08 - 1} y0={2.6 + i * ((body - 5) / 5)} y1={2.9 + i * ((body - 5) / 5)} z0={front - 0.1} z1={front + 0.05} m={x.cone} />
      ))}
      <FrontDisc x={w * 0.3} y={body * 0.62} z={front - 0.5} r={Math.min(w * 0.13, body * 0.22)} depth={0.5} m={m.accent} />
      <FrontDisc x={w * 0.22} y={body * 0.22} z={front - 0.5} r={1.1} depth={1.1} m={x.dark} />
      <FrontDisc x={w * 0.38} y={body * 0.22} z={front - 0.5} r={1.1} depth={1.1} m={x.dark} />
      {/* carry handle */}
      <Bx x0={-w * 0.3} x1={-w * 0.27} y0={body} y1={h} z0={-0.8} z1={0.8} m={x.steel} />
      <Bx x0={w * 0.27} x1={w * 0.3} y0={body} y1={h} z0={-0.8} z1={0.8} m={x.steel} />
      <Bx x0={-w * 0.3} x1={w * 0.3} y0={h - 0.6} y1={h} z0={-0.8} z1={0.8} m={m.accent} />
    </group>
  );
}

function BooksStack({ w, d, h, m }: Shape) {
  const books = React.useMemo(() => {
    const rnd = mulberry32(11);
    const n = Math.max(2, Math.min(5, Math.round(h / 3)));
    const parts = Array.from({ length: n }, () => 0.7 + rnd() * 0.6);
    const sum = parts.reduce((a, b) => a + b, 0);
    let y = 0;
    return parts.map((p, i): Book => {
      const t = (p / sum) * h;
      const shrink = 1 - i * 0.07;
      // the bottom one fills the size exactly; the rest are smaller, so they can lie askew
      const b: Book = { at: [0, y, 0], size: [t, w * shrink, d * shrink], flat: true, turn: i ? (rnd() - 0.5) * 0.14 * Math.min(1, i) : 0, color: SPINES[Math.floor(rnd() * SPINES.length)], own: i === 0 ? "main" : i === 1 ? "accent" : undefined };
      y += t;
      return b;
    });
  }, [w, d, h]);
  return <Books books={books} seed={11} main={m.main} accent={m.accent} />;
}

function BooksRow({ w, d, h, m }: Shape) {
  const end = 1;
  const endH = h * 0.62;
  const books = React.useMemo(() => {
    const rnd = mulberry32(23);
    const out: Book[] = [];
    let cur = -w / 2 + end + 0.2;
    const stop = w / 2 - end - 0.2;
    let i = 0;
    while (cur < stop - 1.5) {
      const t = Math.min(stop - cur, 1.8 + rnd() * 2.8);
      const bh = h * (0.74 + rnd() * 0.26);
      const bd = d * (0.72 + rnd() * 0.28);
      out.push({ at: [cur + (t - 0.05) / 2, 0, d / 2 - bd / 2], size: [t - 0.05, bh, bd], color: SPINES[Math.floor(rnd() * SPINES.length)], own: i % 5 === 0 ? "main" : i % 7 === 3 ? "accent" : undefined });
      cur += t;
      i++;
    }
    if (out.length) out[Math.floor(out.length / 2)].size[1] = h;
    return out;
  }, [w, d, h]);
  return (
    <group>
      {/* bent metal bookends, a foot running under the first few books */}
      {[-1, 1].map((s) => (
        <Bx key={s} x0={s < 0 ? -w / 2 : w / 2 - end} x1={s < 0 ? -w / 2 + end : w / 2} y0={0} y1={endH} z0={-d / 2} z1={d / 2} m={m.metal} r={0.45} />
      ))}
      <Books books={books} seed={23} main={m.main} accent={m.accent} />
    </group>
  );
}

function PhotoFrame({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const t = Math.min(1.6, d * 0.3);
  const lean = Math.atan2(Math.max(0, d - t), h) * 0.9;
  const fh = h / Math.cos(lean);
  const f = Math.min(1.6, w * 0.1);
  const mount = Math.min(1.6, w * 0.08);
  const zf = d / 2 - t;
  return (
    <group>
      <group position={[0, 0, zf]} rotation={[-lean, 0, 0]}>
        <Bx x0={-w / 2} x1={w / 2} y0={0} y1={fh} z0={0} z1={t} m={m.main} />
        <Bx x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={fh - f} z0={t} z1={t + 0.05} m={m.accent} />
        <Bx x0={-w / 2 + f + mount} x1={w / 2 - f - mount} y0={f + mount + (fh - 2 * f - 2 * mount) * 0.4} y1={fh - f - mount} z0={t} z1={t + 0.1} m={x.sky} />
        <Bx x0={-w / 2 + f + mount} x1={w / 2 - f - mount} y0={f + mount} y1={f + mount + (fh - 2 * f - 2 * mount) * 0.4} z0={t} z1={t + 0.1} m={x.hill} />
      </group>
      {/* easel strut at the back */}
      <Bx x0={-0.8} x1={0.8} y0={0} y1={h * 0.6} z0={-d / 2} z1={-d / 2 + 0.4} m={m.main} />
    </group>
  );
}

function Vase({ w, h, m }: { w: number; h: number; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const r = w / 2;
    // thrown on a wheel: a foot, a full belly, a neck, and a lip you can see into
    const out = smooth([[r * 0.56, h * 0.012], [r * 0.82, h * 0.1], [r, h * 0.36], [r * 0.9, h * 0.58], [r * 0.52, h * 0.8], [r * 0.4, h * 0.9], [r * 0.46, h * 0.985]], 40);
    const outline: P2[] = [[0, 0], [r * 0.52, 0], ...out, [r * 0.44, h], [r * 0.4, h * 0.99], [r * 0.33, h * 0.9], [r * 0.42, h * 0.78], [r * 0.7, h * 0.6]];
    return turned(outline, 56);
  }, [w, h]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}

/** One petal, 1 long from its base out along +Z, cupped, its tip turned back. */
function petal(wide: number, cup: number) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 5).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getZ(i);
    const v = p.getX(i) * 2;
    const half = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.8 * t)), 0.7) * (0.35 + 0.65 * Math.min(1, t * 1.6));
    p.setXYZ(i, v * half, cup * v * v * half + 0.12 * Math.sin(t * 3) - 0.16 * t * t * t, t - 0.12 * v * v * t);
  }
  return g;
}

/** A full bloom about 2 across, facing up: rings of petals, opening from a tight heart. */
function bloom(rnd: () => number) {
  const parts: THREE.BufferGeometry[] = [];
  for (const [n, len, pitch, up] of [[8, 1.02, 0.42, 0], [8, 0.94, 0.72, 0.02], [7, 0.82, 0.98, 0.04], [6, 0.7, 1.2, 0.06], [5, 0.6, 1.4, 0.08]])
    for (let i = 0; i < n; i++) {
      const s = len * (0.92 + rnd() * 0.16);
      parts.push(petal(0.5, 0.62).scale(s, s, s).rotateX(-pitch - (rnd() - 0.5) * 0.16).rotateY((i / n) * Math.PI * 2 + n + rnd() * 0.3).translate(0, up, 0));
    }
  return joined(parts);
}

function Flowers({ w, d, h, m, x }: Shape) {
  const vw = Math.min(w, d) * 0.5;
  const vh = h * 0.42;
  const { blooms, greens } = React.useMemo(() => {
    const rnd = mulberry32(31);
    const reach = Math.min(w, d) / 2;
    const flowers: THREE.BufferGeometry[] = [];
    const stems: THREE.BufferGeometry[] = [];
    const size = THREE.MathUtils.clamp(reach * 0.33, 1.6, 5.4);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
      const spread = i === 0 ? 0 : 0.45 + rnd() * 0.55;
      const r = size * (i === 0 ? 1 : 0.78 + rnd() * 0.22);
      const out = (reach - r) * spread;
      const y = i === 0 ? h - r * 0.95 : h - r - 1 - (0.06 + rnd() * 0.16 + spread * 0.1) * h;
      const top = new THREE.Vector3(Math.cos(a) * out, y, Math.sin(a) * out);
      const mouth = new THREE.Vector3(Math.cos(a) * vw * 0.13 * spread, vh * 0.97, Math.sin(a) * vw * 0.13 * spread);
      const mid = mouth.clone().lerp(top, 0.55).add(new THREE.Vector3(0, h * 0.04, 0));
      stems.push(tube([[mouth.x * 0.5, vh * 0.7, mouth.z * 0.5], mouth.toArray(), mid.toArray(), [top.x, top.y - 0.1, top.z]], 0.2, { seg: 6, n: 10 }));
      // it faces the way its stem ends
      const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(mid).normalize());
      flowers.push(bloom(rnd).scale(r, r, r).applyQuaternion(face).translate(...top.toArray()));
      stems.push(new THREE.SphereGeometry(r * 0.24, 8, 6).translate(top.x, top.y - r * 0.08, top.z));
      for (const u of [0.35, 0.75]) {
        const at = mouth.clone().lerp(mid, u);
        const l = size * (1.3 + rnd() * 0.5);
        const yaw = -a + Math.PI / 2 + (rnd() - 0.5) * 2;
        const leaf = petal(0.24, 0.3).scale(l, l, l).rotateX(-0.45 - rnd() * 0.4).rotateY(yaw).translate(...at.toArray());
        stems.push(leaf);
      }
    }
    const fit = (list: THREE.BufferGeometry[]) => {
      const g = joined(list);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, THREE.MathUtils.clamp(p.getX(i), -w / 2, w / 2), Math.min(h, p.getY(i)), THREE.MathUtils.clamp(p.getZ(i), -d / 2, d / 2));
      return g;
    };
    return { blooms: fit(flowers), greens: fit(stems) };
  }, [w, d, h, vw, vh]);
  React.useEffect(() => () => [blooms, greens].forEach((g) => g.dispose()), [blooms, greens]);
  const petals = React.useMemo(() => {
    const c = m.accent.clone();
    c.side = THREE.DoubleSide;
    c.roughness = 0.75;
    return c;
  }, [m.accent]);
  React.useEffect(() => () => petals.dispose(), [petals]);
  return (
    <group>
      <Vase w={vw} h={vh} m={m.main} />
      <mesh geometry={greens} material={x.stem} castShadow receiveShadow />
      <mesh geometry={blooms} material={petals} castShadow receiveShadow />
    </group>
  );
}

/** A pillar candle standing on 0: burnt down a little in the middle, its rim melted uneven, a run or two of wax down its side. */
function CandleBody({ r, h, seed, m }: { r: number; h: number; seed: number; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const rnd = mulberry32(seed);
    const e = Math.min(0.35, r * 0.15, h * 0.1);
    const dip = Math.min(0.7, r * 0.3, h * 0.2);
    const body = turned([[0, 0], [r - e, 0], ...smooth([[r - e * 0.3, e * 0.3], [r, e]], 4), [r, h - e * 2.4], ...smooth([[r, h - e * 2], [r - e * 0.15, h - e * 0.7], [r - e, h], [r - e * 2, h - dip * 0.5], [r * 0.45, h - dip * 0.92], [0, h - dip]], 18)], 36);
    const p = body.attributes.position;
    const phase = rnd() * 6;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const near = Math.max(0, 1 - (h - y) / (dip * 2.2)) * Math.min(1, Math.hypot(x, z) / r);
      const a = Math.atan2(z, x);
      p.setY(i, y - near * dip * 0.5 * (0.5 + 0.5 * Math.sin(a * 2 + phase) * Math.cos(a * 3 - phase)));
    }
    body.computeVertexNormals();
    const parts = [body];
    for (let i = 0; i < 2; i++) {
      const a = 0.7 + rnd() * 1.7 + i * 2.6;
      const len = h * (0.16 + rnd() * 0.22);
      const t = r * 0.075;
      const [cx, cz] = [Math.cos(a) * (r - t * 0.7), Math.sin(a) * (r - t * 0.7)];
      parts.push(tube([[cx, h - dip * 0.8, cz], [cx, h - len, cz]], t * 0.8, { seg: 8 }), new THREE.SphereGeometry(t * 1.05, 10, 8).scale(1, 1.6, 1).translate(cx, h - len, cz));
    }
    return joined(parts);
  }, [r, h, seed]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}

/** A candle's flame, 3 cm high. */
const CANDLE_FLAME = new THREE.LatheGeometry([[0, 0], [0.42, 0.35], [0.52, 0.8], [0.4, 1.4], [0.18, 2.2], [0, 3]].map(([r, y]) => new THREE.Vector2(r, y)), 14);

function Candles({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const tray = Math.min(1, h * 0.06);
  const r = Math.min(d / 2 - 0.5, (w - 2) / 6);
  const heights = [0.72, 1, 0.55];
  const lit = usePieceOn();
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={tray} z0={-d / 2} z1={d / 2} m={m.accent} r={0.4} />
      {heights.map((f, i) => {
        const cx = (i - 1) * (w / 2 - r - 1);
        const ch = (h - tray - 1.2) * f;
        return (
          <group key={i}>
            <group position={[cx, tray, 0]}><CandleBody r={r} h={ch} seed={i + 3} m={m.main} /></group>
            <Cyl x={cx} y0={tray + ch - 0.7} h={1.9} r={0.12} m={x.wick} seg={6} />
            {lit && <mesh position={[cx, tray + ch + 0.6, 0]} geometry={CANDLE_FLAME} material={x.flame} />}
          </group>
        );
      })}
    </group>
  );
}

function Bowl({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const r = Math.min(w, d) / 2;
  const bh = h * 0.6;
  const points = React.useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      pts.push(new THREE.Vector2(r * 0.35 + (r - r * 0.35) * Math.sin(a), bh * (1 - Math.cos(a))));
    }
    pts.push(new THREE.Vector2(r * 0.95, bh), new THREE.Vector2(r * 0.33, 0.6));
    return pts;
  }, [r, bh]);
  const fruit = React.useMemo(() => {
    const fr = Math.min((h - bh * 0.45) / 2, r * 0.3);
    const ring = r * 0.42;
    return [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return { pos: [Math.cos(a) * ring, bh * 0.45 + fr * 0.9, Math.sin(a) * ring] as [number, number, number], r: fr * (i % 2 ? 0.9 : 1), apple: i === 2 };
    }).concat([{ pos: [0, h - fr * 0.92, 0], r: fr * 0.92, apple: false }]);
  }, [r, h, bh]);
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <mesh material={m.main} castShadow receiveShadow>
        <latheGeometry args={[points, 32]} />
      </mesh>
      {fruit.map((f, i) => (
        <mesh key={i} position={f.pos} material={f.apple ? x.apple : m.accent} castShadow>
          <sphereGeometry args={[f.r, 16, 12]} />
        </mesh>
      ))}
    </group>
  );
}

function Clock({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const foot = Math.min(1.2, h * 0.06);
  const faceR = Math.min(w, h - foot) * 0.36;
  const cy = foot + (h - foot) * 0.5;
  const front = d / 2;
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={foot} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2 + 0.8} x1={w / 2 - 0.8} y0={foot} y1={h} z0={-d / 2 + 0.5} z1={d / 2 - 0.8} m={m.main} r={Math.min(w, h) * 0.2} />
      <FrontDisc x={0} y={cy} z={front - 1} r={faceR + 0.6} depth={0.6} m={m.metal} />
      <FrontDisc x={0} y={cy} z={front - 0.8} r={faceR} depth={0.6} m={m.accent} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <Bx key={i} x0={Math.sin(a) * faceR * 0.82 - 0.2} x1={Math.sin(a) * faceR * 0.82 + 0.2} y0={cy + Math.cos(a) * faceR * 0.82 - 0.2} y1={cy + Math.cos(a) * faceR * 0.82 + 0.2} z0={front - 0.2} z1={front - 0.1} m={x.dark} />;
      })}
      {/* ten past ten */}
      <group position={[0, cy, front - 0.1]} rotation={[0, 0, -Math.PI / 3]}>
        <Bx x0={-0.25} x1={0.25} y0={0} y1={faceR * 0.75} z0={0} z1={0.1} m={x.dark} />
      </group>
      <group position={[0, cy, front - 0.05]} rotation={[0, 0, Math.PI / 3]}>
        <Bx x0={-0.3} x1={0.3} y0={0} y1={faceR * 0.5} z0={0} z1={0.1} m={x.dark} />
      </group>
    </group>
  );
}

function Throw({ w, d, h, m }: { w: number; d: number; h: number; m: DecorMats }) {
  const layers = Math.max(2, Math.min(4, Math.round(h / 2.5)));
  const t = h / layers;
  return (
    <group>
      {Array.from({ length: layers }, (_, i) => (
        <group key={i}>
          <Bx x0={-w / 2 + i * 0.3} x1={w / 2 - i * 0.2} y0={i * t} y1={(i + 1) * t} z0={-d / 2 + i * 0.2} z1={d / 2 - i * 0.3} m={m.fabric} r={t * 0.48} />
          <Bx x0={w / 2 - i * 0.2 - w * 0.16} x1={w / 2 - i * 0.2 - w * 0.12} y0={i * t + 0.05} y1={(i + 1) * t - 0.05} z0={-d / 2 + i * 0.2 - 0.02} z1={d / 2 - i * 0.3 + 0.02} m={m.accent} />
        </group>
      ))}
    </group>
  );
}

function Basket({ w, d, h, m }: { w: number; d: number; h: number; m: DecorMats }) {
  const r = Math.min(w, d) / 2;
  const handleR = Math.min(3, h * 0.1);
  const body = h - handleR * 0.4;
  const side = React.useMemo(() => {
    const mat = m.main.clone();
    mat.side = THREE.DoubleSide;
    return mat;
  }, [m.main]);
  React.useEffect(() => () => side.dispose(), [side]);
  const bands = Math.max(3, Math.round(body / 6));
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <Cyl y0={0} h={0.8} r={r * 0.9} m={m.main} />
      <mesh position={[0, body / 2, 0]} material={side} castShadow receiveShadow>
        <cylinderGeometry args={[r - 0.6, r * 0.9, body, 40, 1, true]} />
      </mesh>
      {Array.from({ length: bands }, (_, i) => {
        const y = ((i + 0.5) / bands) * body;
        const rr = r * 0.9 + (r - 0.6 - r * 0.9) * (y / body);
        return (
          <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.accent}>
            <torusGeometry args={[rr + 0.1, 0.35, 6, 40]} />
          </mesh>
        );
      })}
      <mesh position={[0, body, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.accent} castShadow>
        <torusGeometry args={[r - 0.6, 0.7, 8, 40]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (r - 0.6), body - handleR * 0.6, 0]} rotation={[0, Math.PI / 2, 0]} material={m.accent} castShadow>
          <torusGeometry args={[handleR, 0.45, 6, 16, Math.PI]} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------- Tech ---------------------------------- */

function GamesConsole({ w, d, h, m, x }: Shape) {
  const cw = w * 0.62;
  const z1 = d / 2;
  return (
    <group>
      {/* console lying flat: a dark core between two pale shells */}
      <Bx x0={-w / 2} x1={-w / 2 + cw} y0={0} y1={h * 0.34} z0={-d / 2} z1={z1} m={m.main} r={1.2} />
      <Bx x0={-w / 2 + 0.6} x1={-w / 2 + cw - 0.6} y0={h * 0.3} y1={h * 0.7} z0={-d / 2} z1={z1 - 0.8} m={m.accent} />
      <Bx x0={-w / 2} x1={-w / 2 + cw} y0={h * 0.66} y1={h} z0={-d / 2} z1={z1} m={m.main} r={1.2} />
      <Bx x0={-w / 2 + 2} x1={-w / 2 + 3.4} y0={h * 0.47} y1={h * 0.53} z0={z1 - 0.9} z1={z1 - 0.7} m={x.blue} />
      <Bx x0={-w / 2 + cw * 0.35} x1={-w / 2 + cw * 0.9} y0={h * 0.48} y1={h * 0.52} z0={z1 - 0.9} z1={z1 - 0.7} m={x.dark} />
      {/* controller beside it */}
      <group position={[w / 2 - w * 0.17, 0, d * 0.12]} rotation={[0, -0.25, 0]} scale={(w * 0.34) / 15.5}>
        <Bx x0={-4.6} x1={4.6} y0={1.2} y1={4.6} z0={-4} z1={2.4} m={m.main} r={1.2} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 5.4, 2.4, 1.2]} rotation={[0.25, 0, s * 0.35]} material={m.main} castShadow>
              <capsuleGeometry args={[2, 4.4, 6, 14]} />
            </mesh>
            <Cyl x={s * 2.6} z={1} y0={4.4} h={1.2} r={1} m={m.accent} seg={16} />
            <Cyl x={s * 5} z={-1.6} y0={4} h={0.8} r={1.2} m={m.accent} seg={16} />
          </group>
        ))}
        <Bx x0={-2} x1={2} y0={4.5} y1={4.8} z0={-3.4} z1={-0.6} m={m.accent} r={0.1} />
      </group>
    </group>
  );
}

function Soundbar({ w, d, h, m, x }: Shape) {
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0.5} y1={h} z0={-d / 2} z1={d / 2 - 0.4} m={m.main} r={Math.min(2, h * 0.3)} />
      {/* cloth grille round the front */}
      <Bx x0={-w / 2 + 2} x1={w / 2 - 2} y0={1.2} y1={h - 0.9} z0={d / 2 - 1.5} z1={d / 2} m={m.accent} r={0.6} />
      <Bx x0={-w / 2 + 6} x1={w / 2 - 6} y0={0} y1={0.6} z0={-d / 2 + 1.5} z1={d / 2 - 2} m={x.dark} />
      {[-3, -1, 1, 3].map((i) => (
        <Cyl key={i} x={i * 1.3} z={0} y0={h - 0.05} h={0.15} r={0.4} m={x.steel} seg={12} />
      ))}
    </group>
  );
}

function WifiRouter({ w, d, h, m, x }: Shape) {
  const t = d * 0.5;
  return (
    <group>
      <Bx x0={-w * 0.32} x1={w * 0.32} y0={0} y1={1.2} z0={-d / 2} z1={d / 2} m={m.main} r={0.5} />
      <Bx x0={-w / 2} x1={w / 2} y0={0.8} y1={h} z0={-t / 2} z1={t / 2} m={m.main} r={1.6} />
      {[0, 1, 2, 3].map((i) => (
        <Bx key={i} x0={-1.1 - i * 0.0} x1={1.1} y0={h * 0.3 + i * 1.5} y1={h * 0.3 + 0.4 + i * 1.5} z0={t / 2 - 0.05} z1={t / 2 + 0.08} m={i === 3 ? x.blue : m.accent} />
      ))}
    </group>
  );
}

function SmartDisplay({ w, d, h, m, x }: Shape) {
  return (
    <group>
      <mesh position={[0, h * 0.28, -d * 0.12]} material={m.main} castShadow receiveShadow scale={[1, 1, (d * 0.76) / (w * 0.7)]}>
        <cylinderGeometry args={[w * 0.22, w * 0.35, h * 0.56, 32]} />
      </mesh>
      <group position={[0, h * 0.54, d * 0.18]} rotation={[-0.3, 0, 0]}>
        <Bx x0={-w / 2} x1={w / 2} y0={-h * 0.44} y1={h * 0.44} z0={0} z1={1.3} m={m.main} r={0.6} />
        <Bx x0={-w / 2 + 1} x1={w / 2 - 1} y0={-h * 0.44 + 1} y1={h * 0.44 - 1} z0={1.3} z1={1.36} m={x.screen} />
        {/* the time and today's weather */}
        <Bx x0={-w / 2 + 2.5} x1={-w / 2 + 9} y0={0.6} y1={2.8} z0={1.36} z1={1.4} m={x.white} />
        <Bx x0={-w / 2 + 2.5} x1={-w / 2 + 7} y0={-1.4} y1={-0.8} z0={1.36} z1={1.4} m={x.white} />
        <FrontDisc x={w / 2 - 4.5} y={0.6} z={1.36} r={1.7} depth={0.05} m={x.sun} />
      </group>
    </group>
  );
}

function ProjectorBox({ w, d, h, m, x }: Shape) {
  const on = usePieceOn();
  const r = h * 0.3;
  const cx = w * 0.22;
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} x={sx * (w / 2 - 3)} z={sz * (d / 2 - 3)} y0={0} h={1} r={1.1} m={x.dark} seg={14} />))}
      <Bx x0={-w / 2} x1={w / 2} y0={0.9} y1={h} z0={-d / 2} z1={d / 2 - 1} m={m.main} r={1.8} />
      <FrontDisc x={cx} y={h / 2 + 0.4} z={d / 2 - 1.2} r={r + 0.9} depth={1.2} m={m.accent} />
      <FrontDisc x={cx} y={h / 2 + 0.4} z={d / 2 - 0.1} r={r} depth={0.1} m={on ? x.beam : x.lens} />
      {Array.from({ length: 7 }, (_, i) => (
        <Bx key={i} x0={-w / 2 + 3} x1={-w * 0.02} y0={h * 0.25 + i * h * 0.08} y1={h * 0.25 + i * h * 0.08 + 0.35} z0={d / 2 - 1.02} z1={d / 2 - 0.9} m={x.dark} />
      ))}
    </group>
  );
}

function RobotVacuum({ w, d, h, m, x }: Shape) {
  const dockD = d * 0.34;
  const r = Math.min(w / 2, (d - dockD * 0.55) / 2);
  const cz = d / 2 - r;
  return (
    <group>
      {/* the dock: a bin tower with a ramp the vacuum backs onto */}
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={h * 0.3} y1={h} z0={-d / 2} z1={-d / 2 + dockD} m={m.main} r={2} />
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={0} y1={h * 0.32} z0={-d / 2} z1={-d / 2 + dockD * 0.4} m={m.main} />
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={0} y1={1} z0={-d / 2} z1={cz} m={m.accent} />
      <Bx x0={-w * 0.12} x1={w * 0.12} y0={h * 0.72} y1={h * 0.735} z0={-d / 2 + dockD} z1={-d / 2 + dockD + 0.1} m={x.blue} />
      {/* the vacuum */}
      <Cyl z={cz} y0={1} h={7} r={r} m={m.main} seg={48} />
      <Cyl z={cz} y0={2} h={3.5} r={r + 0.15} m={m.accent} seg={48} />
      <Cyl z={cz} y0={8} h={0.25} r={r * 0.94} m={m.main} seg={48} />
      <Cyl z={cz - r * 0.25} y0={8} h={2} r={r * 0.24} m={m.accent} seg={28} />
      <Cyl z={cz + r * 0.45} y0={8.2} h={0.25} r={r * 0.09} m={x.steel} seg={16} />
    </group>
  );
}

function AirPurifier({ w, d, h, m, x }: Shape) {
  const r = Math.min(w, d) / 2;
  const slats = 34;
  return (
    <group>
      <Cyl y0={0} h={h * 0.04} r={r * 0.92} m={x.dark} />
      <Cyl y0={h * 0.04} h={h * 0.6} r={r * 0.965} m={m.accent} seg={48} />
      {Array.from({ length: slats }, (_, i) => {
        const a = (i / slats) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * r * 0.97, h * 0.34, Math.sin(a) * r * 0.97]} rotation={[0, -a, 0]} material={m.main} castShadow>
            <boxGeometry args={[r * 0.06, h * 0.6, 1.1]} />
          </mesh>
        );
      })}
      <Cyl y0={h * 0.64} h={h * 0.34} r={r} m={m.main} seg={48} />
      <Cyl y0={h * 0.98} h={h * 0.02} r={r * 0.96} r2={r * 0.9} m={m.main} seg={48} />
      <Cyl y0={h * 0.985} h={h * 0.017} r={r * 0.62} m={x.dark} seg={40} />
      <Cyl y0={h * 0.99} h={h * 0.0125} r={r * 0.3} m={m.accent} seg={32} />
      <Bx x0={-1.2} x1={1.2} y0={h * 0.8} y1={h * 0.808} z0={r - 0.05} z1={r + 0.02} m={x.blue} />
    </group>
  );
}

function TowerFan({ w, d, h, m, x }: Shape) {
  const r = Math.min(w, d) / 2;
  const b = r * 0.5;
  const n = Math.max(10, Math.round((h * 0.66) / 2.2));
  return (
    <group>
      <Cyl y0={0} h={2.4} r={r} r2={r * 0.94} m={m.main} seg={48} />
      <Cyl y0={2.4} h={h * 0.08} r={b * 0.7} m={m.accent} seg={28} />
      <Cyl y0={2.4 + h * 0.08} h={h * 0.92 - 4.4} r={b} m={m.main} seg={40} />
      <Cyl y0={h - 2} h={2} r={b} r2={b * 0.86} m={m.accent} seg={40} />
      {/* the grille it blows through */}
      <Bx x0={-b * 0.62} x1={b * 0.62} y0={h * 0.2} y1={h * 0.88} z0={b * 0.5} z1={b * 0.86} m={x.dark} />
      {Array.from({ length: n }, (_, i) => (
        <Bx key={i} x0={-b * 0.62} x1={b * 0.62} y0={h * 0.21 + (i * h * 0.66) / n} y1={h * 0.21 + (i * h * 0.66) / n + 0.6} z0={b * 0.5} z1={b * 0.98} m={m.accent} />
      ))}
      <Bx x0={-1.6} x1={1.6} y0={h * 0.915} y1={h * 0.922} z0={b - 0.05} z1={b + 0.06} m={x.blue} />
    </group>
  );
}

/** The model for a home item; a plain vase when it doesn't say what it is. */
export function DecorModel({ p, m }: { p: FurniturePlacement; m: DecorMats }) {
  const x = useExtras();
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const a = { w, d, h, m, x };
  switch (p.params.decor) {
    case "gamesConsole":
      return <GamesConsole {...a} />;
    case "soundbar":
      return <Soundbar {...a} />;
    case "router":
      return <WifiRouter {...a} />;
    case "smartDisplay":
      return <SmartDisplay {...a} />;
    case "projector":
      return <ProjectorBox {...a} />;
    case "robotVacuum":
      return <RobotVacuum {...a} />;
    case "airPurifier":
      return <AirPurifier {...a} />;
    case "towerFan":
      return <TowerFan {...a} />;
    case "recordPlayer":
      return <RecordPlayer {...a} />;
    case "records":
      return <Records {...a} />;
    case "speaker":
      return <Speaker {...a} />;
    case "smartSpeaker":
      return <SmartSpeaker {...a} />;
    case "radio":
      return <Radio {...a} />;
    case "booksStack":
      return <BooksStack {...a} />;
    case "booksRow":
      return <BooksRow {...a} />;
    case "photoFrame":
      return <PhotoFrame {...a} />;
    case "flowers":
      return <Flowers {...a} />;
    case "candles":
      return <Candles {...a} />;
    case "bowl":
      return <Bowl {...a} />;
    case "clock":
      return <Clock {...a} />;
    case "throw":
      return <Throw {...a} />;
    case "basket":
      return <Basket {...a} />;
    case "heels":
    case "trainers":
    case "ankleBoots":
    case "handbag":
    case "hat":
    case "hatBoxes":
    case "shoeBoxes":
    case "suitcases":
    case "foldedClothes":
    case "jewelleryBox":
    case "necklaceStand":
    case "watchBox":
    case "perfume":
    case "makeupBrushes":
    case "makeupOrganiser":
    case "vanityMirror":
    case "hairDryer":
      return <DressingModel p={p} m={m} accessory={p.params.decor} />;
    case "vase":
    case undefined:
      return <Vase w={w} h={h} m={m.main} />;
    default:
      // kitchen, bathroom, desk, pets, games and Christmas
      return <SmallModel p={p} m={m} kind={p.params.decor} />;
  }
}
