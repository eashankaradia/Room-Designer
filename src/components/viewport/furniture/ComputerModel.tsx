"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement } from "@/lib/types";
import { CHART, drawDesktop } from "@/lib/art/desktop";
import { laptopLayout, lightBarLayout, monitorLayout } from "@/lib/furniture/screens";
import { tvScreenIntensity } from "@/lib/lighting";
import { useUIStore } from "@/lib/store/uiStore";
import { StyledBulbs, useGlow } from "./Bulb";
import { usePieceOn } from "./Powered";
import { useHouseRoom } from "../houseContext";
import { chartTexture, inView } from "./screens";

/** Computer monitors, the light bar that sits on one, and laptops. */

type Mats = Record<"main" | "accent" | "metal", THREE.Material> & Record<"glow" | "bulb", THREE.MeshStandardMaterial>;

function Bx({ x0, x1, y0, y1, z0, z1, m, r = 0 }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number }) {
  const size: [number, number, number] = [x1 - x0, y1 - y0, z1 - z0];
  const at: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.min(r, ...size.map((s) => s / 2 - 0.01));
  if (radius > 0.1) return <RoundedBox args={size} radius={radius} smoothness={3} position={at} material={m} castShadow receiveShadow />;
  return (
    <mesh position={at} material={m} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

const pictures = new Map<boolean, THREE.CanvasTexture>();
/** The desktop every computer shows, one picture for each shape of screen. */
function desktop(wide: boolean): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  let t = pictures.get(wide);
  if (!t) {
    t = new THREE.CanvasTexture(drawDesktop(document.createElement("canvas"), wide ? 1344 : 1024, 576));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    pictures.set(wide, t);
  }
  return t;
}

/** The glass: dark and faintly shiny when off, the desktop when on. One material either way, so switching builds nothing. */
function Screen({ wide, w, h, y, z }: { wide: boolean; w: number; h: number; y: number; z: number }) {
  const on = usePieceOn();
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const house = useHouseRoom();
  const [m, chart] = React.useMemo(() => [desktop(wide), chartTexture()].map((emissiveMap) => new THREE.MeshStandardMaterial({ color: "#07080a", roughness: 0.22, metalness: 0.2, emissive: new THREE.Color("#ffffff"), emissiveMap, emissiveIntensity: 0 })), [wide]);
  React.useEffect(() => () => [m, chart].forEach((x) => x.dispose()), [m, chart]);
  // a computer on a desk is set dimmer than a TV
  React.useLayoutEffect(() => {
    m.emissiveIntensity = chart.emissiveIntensity = on ? tvScreenIntensity(realistic) * (realistic ? 0.55 : 0.7) : 0;
  }, [m, chart, on, realistic]);
  return (
    <group position={[0, y, z]}>
      <mesh material={m} onBeforeRender={inView("computer", on && !house)}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {/* the part that moves, over its place in the still picture */}
      <mesh visible={on} material={chart} position={[w * (CHART.x + CHART.w / 2 - 0.5), h * (0.5 - CHART.y - CHART.h / 2), 0.03]}>
        <planeGeometry args={[w * CHART.w, h * CHART.h]} />
      </mesh>
    </group>
  );
}

export function MonitorModel({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const { glass, y0, z } = monitorLayout(p);
  const mid = (y0 + h) / 2;
  const caseH = h - y0;
  const baseW = Math.min(26, w * 0.42);
  return (
    <group>
      {/* a thin case, thicker in the middle of its back where the works are */}
      <Bx x0={-w / 2} x1={w / 2} y0={y0} y1={h} z0={z - 1.5} z1={z} m={m.main} r={0.5} />
      <Bx x0={-w * 0.32} x1={w * 0.32} y0={mid - caseH * 0.34} y1={mid + caseH * 0.3} z0={z - 4.4} z1={z - 1.4} m={m.main} r={1.3} />
      <Screen wide={!!p.params.screenWide} w={glass.w} h={glass.h} y={glass.y} z={z + 0.04} />
      {/* its stand: a flat foot, and a neck up to the middle of the back */}
      <Bx x0={-baseW / 2} x1={baseW / 2} y0={0} y1={1} z0={-d / 2} z1={d / 2} m={m.accent} r={0.45} />
      <Bx x0={-2.6} x1={2.6} y0={0.8} y1={mid} z0={z - 6.8} z1={z - 5.2} m={m.accent} r={0.5} />
      <Bx x0={-4} x1={4} y0={mid - 4} y1={mid + 4} z0={z - 5.6} z1={z - 4.2} m={m.accent} r={0.5} />
      {p.params.lightBar && <LightBar p={p} m={m} />}
    </group>
  );
}

/** A slim bar resting on the monitor's top edge, held there by a weight behind it. */
function LightBar({ p, m }: { p: FurniturePlacement; m: Mats }) {
  useGlow(p, m);
  const l = lightBarLayout(p);
  const { z } = monitorLayout(p);
  const along: [number, number, number] = [0, 0, Math.PI / 2];
  return (
    <group>
      <mesh position={[0, l.y, l.z]} rotation={along} material={m.metal} castShadow>
        <cylinderGeometry args={[l.r, l.r, l.w, 24]} />
      </mesh>
      {/* the strip that shines, on its underside */}
      <mesh position={[0, l.y - l.r * 0.82, l.z + l.r * 0.3]} rotation={[-0.34, 0, 0]} material={m.bulb}>
        <boxGeometry args={[l.w - 1.6, 0.5, 1]} />
      </mesh>
      <Bx x0={-2.2} x1={2.2} y0={p.heightCm} y1={p.heightCm + 0.8} z0={z - 3} z1={l.z} m={m.metal} r={0.3} />
      <Bx x0={-2.2} x1={2.2} y0={p.heightCm - 5} y1={p.heightCm + 0.8} z0={z - 4.4} z1={z - 1.7} m={m.metal} r={0.6} />
      <StyledBulbs p={p} />
    </group>
  );
}

export function LaptopModel({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const { widthCm: w, depthCm: d } = p;
  const { lid, base, hinge, lean, glass } = laptopLayout(p);
  const dark = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#1d1f22", roughness: 0.75 }), []);
  React.useEffect(() => () => dark.dispose(), [dark]);
  const deep = d / 2 - hinge;
  const rows = 5;
  const keysZ = [hinge + 2, hinge + deep * 0.6];
  const step = (keysZ[1] - keysZ[0]) / rows;
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={base} z0={hinge} z1={d / 2} m={m.main} r={0.6} />
      {/* rows of keys, and the pad in front of them */}
      {Array.from({ length: rows }, (_, i) => (
        <Bx key={i} x0={-w / 2 + 1.8} x1={w / 2 - 1.8} y0={base} y1={base + 0.12} z0={keysZ[0] + i * step} z1={keysZ[0] + (i + 0.82) * step} m={dark} />
      ))}
      <Bx x0={-w * 0.17} x1={w * 0.17} y0={base} y1={base + 0.05} z0={hinge + deep * 0.66} z1={d / 2 - 0.9} m={m.accent} />
      <group position={[0, base, hinge]} rotation={[-lean, 0, 0]}>
        <Bx x0={-w / 2} x1={w / 2} y0={0} y1={lid} z0={-0.7} z1={0} m={m.main} r={0.3} />
        <Bx x0={-w / 2 + 0.25} x1={w / 2 - 0.25} y0={0.3} y1={lid - 0.25} z0={-0.1} z1={0.06} m={dark} />
        <Screen wide={false} w={glass.w} h={glass.h} y={lid / 2 + 0.3} z={0.1} />
      </group>
    </group>
  );
}
