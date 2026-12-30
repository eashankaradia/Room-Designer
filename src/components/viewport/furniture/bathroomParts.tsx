"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { PartId } from "@/lib/types";
import { Shape, block, drum, moulded, smooth, tube, turned, type Level } from "./shaping";

/** What sinks, baths and showers share: their materials, glass, trays, plugholes and showers. In centimetres. */

export interface BathroomMats {
  main: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
}

export function useExtras(color: string) {
  const mats = React.useMemo(
    () => ({
      // ceramic in the piece's main colour, for all-ceramic pieces
      glaze: new THREE.MeshStandardMaterial({ color, roughness: 0.1 }),
      // the same, seen from inside a bowl
      glazeIn: new THREE.MeshStandardMaterial({ color, roughness: 0.12, side: THREE.DoubleSide }),
      ceramic: new THREE.MeshStandardMaterial({ color: "#f7f6f2", roughness: 0.1, metalness: 0 }),
      inner: new THREE.MeshStandardMaterial({ color: "#f2f1ec", roughness: 0.12, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: "#d9ecef", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      // toughened glass is green where you look into its edge
      edge: new THREE.MeshStandardMaterial({ color: "#7fb3a6", roughness: 0.1, transparent: true, opacity: 0.6 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1d1f20", roughness: 0.6 }),
      seam: new THREE.MeshStandardMaterial({ color: "#5e5a55", roughness: 0.8 }),
      waste: new THREE.MeshStandardMaterial({ color: "#9a9ea2", roughness: 0.3, metalness: 0.9 }),
    }),
    [color],
  );
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}
export type Extras = ReturnType<typeof useExtras>;

/** Box by extents. */
export function Bx({ x0, x1, y0, y1, z0, z1, m, r = 0 }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number }) {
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

/** The plughole: a chrome ring with its plug, on the floor of a basin or bath. */
export function Waste({ x = 0, y, z = 0, r = 2.2, m }: { x?: number; y: number; z?: number; r?: number; m: THREE.Material }) {
  return <Shape id={`waste${x},${y},${z},${r}`} make={() => [turned([[r * 0.8, 0.02], [r * 0.86, 0.22], [r, 0.18], [r * 1.08, 0]], 32, [x, y, z]), turned([[0, 0.42], [r * 0.5, 0.36], [r * 0.72, 0.2], [r * 0.74, 0]].reverse() as [number, number][], 32, [x, y, z])]} m={m} shadow={false} />;
}

/** Water from above: a round or square plate on a short neck, its underside at `y`. */
export function rainHead(square: boolean, r: number, y: number, z: number): THREE.BufferGeometry[] {
  if (square) return [block(-r, r, y, y + 0.9, z - r, z + r, 0.3), turned([[2.6, 0], [2.4, 0.5], [1.6, 0.9], [1.4, 2], [0, 2]], 28, [0, y + 0.85, z])];
  return [turned([[0, 0.1], [r - 0.5, 0.1], [r - 0.5, 0.1], [r, 0.3], [r, 0.7], ...smooth([[r - 0.3, 0.9], [r * 0.4, 1.2], [1.6, 1.7], [1.4, 2.8]], 14), [0, 2.8]], 56, [0, y, z])];
}

/** The rubber nozzles under it. */
export function headNozzles(square: boolean, r: number, y: number, z: number): THREE.BufferGeometry[] {
  const dot = (x: number, dz: number) => new THREE.CylinderGeometry(0.22, 0.18, 0.2, 6).translate(x, y + (square ? -0.05 : 0.05), z + dz);
  if (square) {
    const n = Math.floor((r - 1) / 2.9);
    return Array.from({ length: (2 * n + 1) ** 2 }, (_, i) => dot(((i % (2 * n + 1)) - n) * 2.9, (Math.floor(i / (2 * n + 1)) - n) * 2.9));
  }
  return Array.from({ length: Math.floor((r - 1) / 2.9) + 1 }, (_, k) => k).flatMap((k) =>
    Array.from({ length: k ? k * 7 : 1 }, (_, i) => {
      const a = (i / (k * 7 || 1)) * Math.PI * 2;
      return dot(Math.cos(a) * k * 2.9, Math.sin(a) * k * 2.9);
    }),
  );
}

/** A hand shower held at (x, hand) and the hose that hangs from it and comes back to the wall at (toX, toY). */
export function handShower(x: number, hand: number, toX: number, toY: number): THREE.BufferGeometry[] {
  const low = Math.min(hand, toY) - 22;
  return [
    tube([[x, hand - 9, 7.4], [x, hand + 2, 8.2], [x, hand + 9, 10.4]], 1.15, { seg: 16 }),
    drum(4.4, 0, 1.7, { top: 3.2, seg: 36 }).rotateX(-Math.PI / 2 + 0.55).translate(x, hand + 11, 12.6),
    tube([[x, hand - 9, 7.4], [x + (toX - x) * 0.1, hand - 18, 7.4], [x + (toX - x) * 0.4, low, 6.6], [x + (toX - x) * 0.8, low + 3, 5.6], [toX, toY - 6, 4.4], [toX, toY, 3]], 0.6, { seg: 10, n: 50 }),
  ];
}

/** A thermostatic shower on the wall at z: the bar valve and its two dials, a riser with a round rain head, and a hand shower on a slider with its hose. */
export function ShowerRiser({ x, z, y0, y1, m, dark, square = false, head = 10, reach = 20 }: { x: number; z: number; y0: number; y1: number; m: THREE.Material; dark: THREE.Material; /** The rain head: square or round, its half width, and how far it stands out. */ square?: boolean; head?: number; reach?: number }) {
  const hand = y0 + (y1 - y0) * 0.58;
  return (
    <group position={[x, 0, z]}>
      <Shape
        id={`shower${[y0, y1, square, head, reach]}`}
        make={() => {
          const v = y0 + 6;
          const parts = [
            // the valve lies across the wall on two flanges
            tube([[-9, v, 4.6], [9, v, 4.6]], 2, { seg: 24 }),
            ...[-1, 1].map((s) => drum(2.5, 0, 4.4, { seg: 28 }).rotateZ((-s * Math.PI) / 2).translate(s * 9.4, v, 4.6)),
            ...[-1, 1].map((s) => drum(2.9, 0, 0.7, { seg: 28 }).rotateX(Math.PI / 2).translate(s * 6, v, 0)),
            ...[-1, 1].map((s) => tube([[s * 6, v, 0.4], [s * 6, v, 3.4]], 1.1)),
            // the riser swings forward over the shower at the top
            tube([[0, v + 1.5, 4.6], [0, y1 - 8, 4.6], [0, y1 - 2.4, 5.6], [0, y1 - 0.9, 9], [0, y1 - 0.9, reach - 2], [0, y1 - 1.4, reach]], 0.95, { seg: 16, n: 60 }),
            tube([[0, y1 - 14, 0], [0, y1 - 14, 4.6]], 0.8),
            drum(2.2, 0, 0.6, { seg: 24 }).rotateX(Math.PI / 2).translate(0, y1 - 14, 0),
            ...rainHead(square, head, y1 - 4.2, reach),
            // slider, and the hand shower resting in it
            block(-1.6, 1.6, hand - 2, hand + 2, 3, 7.6, 1),
            tube([[0, hand - 9, 7.4], [0, hand + 2, 8.2], [0, hand + 9, 10.4]], 1.15, { seg: 16 }),
            drum(4.4, 0, 1.7, { top: 3.2, seg: 36 }).rotateX(-Math.PI / 2 + 0.55).translate(0, hand + 11, 12.6),
            // the hose hangs in a loop
            tube([[0, hand - 9, 7.4], [0.6, hand - 20, 7.6], [5, y0 - 16, 7], [8, y0 - 22, 6], [9.5, y0 - 12, 5], [6, v - 2, 4.6]], 0.6, { seg: 10, n: 50 }),
          ];
          return parts;
        }}
        m={m}
      />
      <Shape id={`nozzles${[y1, square, head, reach]}`} make={() => headNozzles(square, head, y1 - 4.2, reach)} m={dark} shadow={false} />
    </group>
  );
}

/** A sheet of glass from (x0, z0) to (x1, z1), showing green at its edges. */
export function GlassPane({ x0, x1, y0, y1, z0, z1, x }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; x: Extras }) {
  const alongX = x1 - x0 > z1 - z0;
  return (
    <group>
      <Bx x0={x0} x1={x1} y0={y0} y1={y1} z0={z0} z1={z1} m={x.glass} />
      <Shape
        id={`edge${[x0, x1, y0, y1, z0, z1]}`}
        make={() => {
          const box = (a: number, b: number, c: number, d: number, e: number, f: number) => new THREE.BoxGeometry(b - a, d - c, f - e).translate((a + b) / 2, (c + d) / 2, (e + f) / 2);
          const t = 0.25;
          return alongX ? [box(x0, x0 + t, y0, y1, z0, z1), box(x1 - t, x1, y0, y1, z0, z1), box(x0, x1, y1 - t, y1, z0, z1)] : [box(x0, x1, y0, y1, z0, z0 + t), box(x0, x1, y0, y1, z1 - t, z1), box(x0, x1, y1 - t, y1, z0, z1)];
        }}
        m={x.edge}
        shadow={false}
      />
    </group>
  );
}

/** A low stone-resin tray: a rounded lip, then a floor that sits a little below it. */
export function Tray({ w, d, t, m }: { w: number; d: number; t: number; m: THREE.Material }) {
  const at = (y: number, i: number): Level => ({ y, rx: w / 2 - i, rz: d / 2 - i, cx: 1.6, back: 1.6, front: 1.6 });
  return <Shape id={`tray${[w, d, t]}`} make={() => moulded([at(0, 0), at(0, 0), at(t - 0.6, 0), at(t - 0.1, 0.25), at(t, 0.8), at(t, 3.4), at(t - 0.2, 4), at(t - 0.6, 4.7), at(t - 0.75, 5.4), at(t - 0.8, Math.min(w, d) / 2 - 2)], { top: true, seg: 40 })} m={m} />;
}
