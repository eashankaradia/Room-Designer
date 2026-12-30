"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { bathroomKind, type BathroomCategory } from "@/lib/furniture/bathroom";
import { Shape, block, drum, moulded, smooth, tube, turned, type Level, type P3 } from "./shaping";

/**
 * Sinks, toilets, baths and showers. Built in centimetres like the other
 * procedural models: origin at the footprint centre on the floor, front facing
 * +Z, back (-Z) against the wall, filling width × depth × height (a bath's
 * shower screen stands above its rim). Main colour is the ceramic, or the unit,
 * panel or boxing where there is one (then the ceramic is white); accent is the
 * taps, frames and other metalwork.
 */

export interface BathroomMats {
  main: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
}

function useExtras(color: string) {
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
type Extras = ReturnType<typeof useExtras>;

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

/** Upright cylinder (elliptical when sx/sz differ) standing on y0. */
function Cyl({ x = 0, z = 0, y0, h, rx, rz, top = 1, m, seg = 40, open = false }: { x?: number; z?: number; y0: number; h: number; rx: number; rz?: number; top?: number; m: THREE.Material; seg?: number; open?: boolean }) {
  if (h <= 0.01) return null;
  return (
    <mesh position={[x, y0 + h / 2, z]} scale={[rx, 1, rz ?? rx]} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[top, 1, h, seg, 1, open]} />
    </mesh>
  );
}

/** The plughole: a chrome ring with its plug, on the floor of a basin or bath. */
function Waste({ x = 0, y, z = 0, r = 2.2, m }: { x?: number; y: number; z?: number; r?: number; m: THREE.Material }) {
  return <Shape id={`waste${x},${y},${z},${r}`} make={() => [turned([[r * 0.8, 0.02], [r * 0.86, 0.22], [r, 0.18], [r * 1.08, 0]], 32, [x, y, z]), turned([[0, 0.42], [r * 0.5, 0.36], [r * 0.72, 0.2], [r * 0.74, 0]].reverse() as [number, number][], 32, [x, y, z])]} m={m} shadow={false} />;
}

/** The overflow, set in a wall that faces `dir`. */
function Overflow({ at, dir, m }: { at: P3; dir: P3; m: THREE.Material }) {
  return (
    <Shape
      id={`overflow${at},${dir}`}
      make={() => {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
        return [new THREE.TorusGeometry(1.5, 0.28, 10, 28).rotateX(Math.PI / 2), drum(0.9, -0.1, 0.35, { seg: 24 })].map((g) => g.applyQuaternion(q).translate(...at));
      }}
      m={m}
      shadow={false}
    />
  );
}

/** A deck-mounted mixer tap at (x, z) on y: a round body on a base ring, a spout that curves out and down, and a lever on top. */
function Tap({ x, z, y, h = 16, reach = 12, dir = "front", m }: { x: number; z: number; y: number; h?: number; reach?: number; dir?: "front" | "right" | "left"; m: THREE.Material }) {
  const turn = dir === "front" ? 0 : dir === "right" ? Math.PI / 2 : -Math.PI / 2;
  return (
    <group position={[x, y, z]} rotation={[0, turn, 0]}>
      <Shape
        id={`tap${h},${reach}`}
        make={() => {
          const top = h * 0.74;
          return [
            turned([[0, 0], [2.6, 0], [2.6, 0], [2.6, 0.35], [2.3, 0.6], [1.75, 0.75], [1.75, 0.75], ...smooth([[1.7, 0.9], [1.55, h * 0.3], [1.6, top]], 10), [1.6, top], [1.45, top + 0.35], [0, top + 0.4]], 32),
            tube([[0, h * 0.46, 0.6], [0, h * 0.6, reach * 0.28], [0, h * 0.63, reach * 0.62], [0, h * 0.55, reach * 0.9], [0, h * 0.4, reach]], 1.05, { seg: 18, n: 36 }),
            // the aerator at the end of the spout
            drum(1.2, h * 0.36, 1, { z: reach, seg: 24 }),
            // the lever, tipped up a little towards the user
            turned([[0, 0], [1.6, 0], [1.6, 0], [1.6, h * 0.1], [1.2, h * 0.15], [0, h * 0.17]], 28, [0, top + 0.5, 0]),
            tube([[0, top + h * 0.12, 0.3], [0, h * 0.96, 3], [0, h - 0.55, 5.4]], 0.5, { seg: 12 }),
          ];
        }}
        m={m}
      />
    </group>
  );
}

/** A thermostatic shower on the wall at z: the bar valve and its two dials, a riser with a round rain head, and a hand shower on a slider with its hose. */
function ShowerRiser({ x, z, y0, y1, m, dark }: { x: number; z: number; y0: number; y1: number; m: THREE.Material; dark: THREE.Material }) {
  const reach = 20;
  const head = 10;
  const hand = y0 + (y1 - y0) * 0.58;
  return (
    <group position={[x, 0, z]}>
      <Shape
        id={`shower${y0},${y1}`}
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
            // rain head
            turned([[0, 0.1], [head - 0.5, 0.1], [head - 0.5, 0.1], [head, 0.3], [head, 0.7], ...smooth([[head - 0.3, 0.9], [head * 0.4, 1.2], [1.6, 1.7], [1.4, 2.8]], 14), [0, 2.8]], 56, [0, y1 - 4.2, reach]),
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
      {/* rubber nozzles */}
      <Shape
        id={`nozzles${y1}`}
        make={() =>
          [0, 1, 2, 3].flatMap((k) =>
            Array.from({ length: k ? k * 7 : 1 }, (_, i) => {
              const a = (i / (k * 7 || 1)) * Math.PI * 2;
              return new THREE.CylinderGeometry(0.22, 0.18, 0.2, 6).translate(Math.cos(a) * k * 2.9, y1 - 4.15, reach + Math.sin(a) * k * 2.9);
            }),
          )
        }
        m={dark}
        shadow={false}
      />
    </group>
  );
}

/** A sheet of glass from (x0, z0) to (x1, z1), showing green at its edges. */
function GlassPane({ x0, x1, y0, y1, z0, z1, x }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; x: Extras }) {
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

/* --------------------------------- Sinks ---------------------------------- */

function Sink({ p, m, x }: { p: FurniturePlacement; m: BathroomMats; x: Extras }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = bathroomKind("bathroomSink", p.params);
  const unit = kind === "vanity" || kind === "wallVanity";
  const ceramic = unit ? m.part("basin", x.ceramic) : x.glaze;
  const deckT = unit ? 2 : 3;
  const back = -d / 2;
  // the bowl takes most of the top, set forward of the tap deck
  const tapDeck = Math.min(10, d * 0.25);
  const bowl = { cx: 0, cz: back + tapDeck + (d - tapDeck - 4) / 2, rx: Math.max(5, w / 2 - (unit ? 6 : 5)), rz: Math.max(5, (d - tapDeck - 4) / 2 - 2) };
  const bowlDepth = Math.min(15, h * 0.2);
  const deckY = h - deckT;
  // one casting: up the outside, over a rounded rim, across the deck and down into the bowl
  const c = unit ? 1 : Math.min(8, d * 0.25);
  const edge = Math.min(1, deckT * 0.4);
  const rim = (inset: number, y: number): Level => ({ y, rx: w / 2 - inset, rz: d / 2 - inset, cx: Math.max(0.1, c - inset), back: Math.max(0.1, (unit ? c : c * 0.4) - inset), front: Math.max(0.1, c - inset) });
  // squarer than an oval, softer than a box
  const inside = (k: number, y: number): Level => ({ y, x: bowl.cx, z: bowl.cz - (1 - k) * bowl.rz * 0.12, rx: bowl.rx * k, rz: bowl.rz * k, cx: bowl.rx * k * (0.62 + 0.38 * (1 - k)), back: bowl.rz * k * 0.8, front: bowl.rz * k });
  const basin = (
    <group>
      <Shape
        id={`basin${[w, d, h, kind]}`}
        make={() => {
          const top = h - 0.02;
          return moulded(
            [rim(0, deckY), rim(0, deckY), rim(0, h - edge), rim(edge * 0.3, h - edge * 0.3), rim(edge, h), rim(edge, h), inside(1.045, h), inside(1.045, h), inside(1.02, top - 0.25), inside(1, top - 0.9), inside(0.965, h - bowlDepth * 0.35), inside(0.9, h - bowlDepth * 0.65), inside(0.76, h - bowlDepth * 0.87), inside(0.5, h - bowlDepth * 0.98), inside(0.14, h - bowlDepth), inside(0.01, h - bowlDepth)],
            { seg: 72 },
          );
        }}
        m={unit ? m.part("basin", x.inner) : x.glazeIn}
      />
      <Waste x={bowl.cx} y={h - bowlDepth} z={bowl.cz - bowl.rz * 0.1} m={x.waste} />
      <Overflow at={[0, h - bowlDepth * 0.32, bowl.cz - bowl.rz * 0.985]} dir={[0, 0.2, 1]} m={x.waste} />
      <Tap x={0} z={back + tapDeck / 2 + 0.6} y={h} h={Math.min(16, Math.max(9, w * 0.25))} reach={Math.max(6, bowl.rz * 0.75)} m={m.metal} />
    </group>
  );
  if (kind === "vanity" || kind === "wallVanity") {
    const base = kind === "wallVanity" ? Math.max(0, h - 50) : 10;
    const top = deckY - bowlDepth - 1;
    const twoDoors = w >= 50;
    const drawers = kind === "wallVanity";
    return (
      <group>
        {basin}
        {/* plinth set back, or nothing under a wall-hung unit */}
        {kind === "vanity" && <Bx x0={-w / 2 + 2} x1={w / 2 - 2} y0={0} y1={base} z0={back} z1={d / 2 - 5} m={m.main} />}
        {/* carcass: solid below the bowl, open sides and front up to the deck so the bowl shows from above */}
        <Bx x0={-w / 2 + 1.8} x1={w / 2 - 1.8} y0={base} y1={top} z0={back} z1={d / 2 - 2} m={m.main} />
        {/* each side is one board from top to bottom, so its grain runs unbroken */}
        <Bx x0={-w / 2} x1={-w / 2 + 1.8} y0={base} y1={deckY} z0={back} z1={d / 2 - 2} m={m.main} />
        <Bx x0={w / 2 - 1.8} x1={w / 2} y0={base} y1={deckY} z0={back} z1={d / 2 - 2} m={m.main} />
        <Bx x0={-w / 2 + 1.8} x1={w / 2 - 1.8} y0={top} y1={deckY} z0={back} z1={back + 1.8} m={m.main} />
        {/* fronts */}
        <Bx x0={-w / 2} x1={w / 2} y0={base + 0.3} y1={deckY - 0.3} z0={d / 2 - 2} z1={d / 2} m={m.main} r={0.3} />
        {drawers ? (
          <>
            <Bx x0={-w / 2 + 0.5} x1={w / 2 - 0.5} y0={(base + deckY) / 2 - 0.2} y1={(base + deckY) / 2 + 0.2} z0={d / 2} z1={d / 2 + 0.05} m={x.seam} />
            {[0.75, 0.25].map((f) => (
              <Bx key={f} x0={-Math.min(12, w * 0.25)} x1={Math.min(12, w * 0.25)} y0={base + (deckY - base) * f + 2} y1={base + (deckY - base) * f + 3.2} z0={d / 2} z1={d / 2 + 2} m={m.metal} r={0.5} />
            ))}
          </>
        ) : (
          <>
            {twoDoors && <Bx x0={-0.2} x1={0.2} y0={base + 0.3} y1={deckY - 0.3} z0={d / 2} z1={d / 2 + 0.05} m={x.seam} />}
            {(twoDoors ? [-1, 1] : [1]).map((sd) => (
              <Bx key={sd} x0={sd * 3 - 0.6} x1={sd * 3 + 0.6} y0={deckY - 22} y1={deckY - 6} z0={d / 2} z1={d / 2 + 2} m={m.metal} r={0.5} />
            ))}
          </>
        )}
      </group>
    );
  }
  // the outside of the bowl, swelling down from the rim and drawn in underneath
  const belly = (k: number, y: number): Level => ({ y, z: back + (d / 2) * k, rx: (w / 2) * k, rz: (d / 2) * k, cx: (w / 2) * k * (0.35 + 0.65 * (1 - k)) + c * 0.3, back: (d / 2) * k * 0.35, front: (d / 2) * k * 0.8 });
  const under = <Shape id={`under${[w, d, h]}`} make={() => moulded([belly(0.34, deckY - bowlDepth * 1.02), belly(0.44, deckY - bowlDepth), belly(0.66, deckY - bowlDepth * 0.82), belly(0.86, deckY - bowlDepth * 0.5), belly(0.96, deckY - bowlDepth * 0.18), belly(0.99, deckY + 0.1)], { bottom: true })} m={ceramic} />;
  if (kind === "pedestal") {
    const colTop = h - bowlDepth;
    return (
      <group>
        {basin}
        {under}
        {/* the pedestal: a waisted column on a spreading foot, flat at the back */}
        <Shape
          id={`pedestal${[w, d, h]}`}
          make={() => {
            const z = back + Math.max(9, d * 0.3);
            const [px, pz] = [Math.min(10, w * 0.18), Math.min(9, d * 0.22)];
            const at = (k: number, y: number): Level => ({ y, z, rx: px * k, rz: pz * k, back: pz * k * 0.5 });
            return moulded([at(1.18, 0), at(1.2, 0.6), at(1.18, 2), at(1.02, 5), at(0.88, colTop * 0.25), at(0.82, colTop * 0.55), at(0.9, colTop * 0.82), at(1.15, colTop)], { bottom: true, seg: 48 });
          }}
          m={ceramic}
        />
      </group>
    );
  }
  // cloakroom: wall-hung basin with a chrome bottle trap into the wall
  const trap = h - bowlDepth;
  return (
    <group>
      {basin}
      {under}
      <Shape
        id={`trap${[w, d, h]}`}
        make={() => [
          tube([[0, trap + 1, bowl.cz], [0, trap - 20, bowl.cz]], 1.6, { seg: 20 }),
          drum(2.3, trap - 4, 2, { z: bowl.cz, seg: 28 }),
          turned([[0, 0], ...smooth([[1.8, 0.1], [2.9, 0.8], [3.1, 2], [3.1, 7.4], [2.7, 8.4]], 16), [2.7, 8.4], [2.7, 9.4], [2.7, 9.4], [0, 9.4]], 32, [0, trap - 27, bowl.cz]),
          tube([[0, trap - 20.6, bowl.cz], [0, trap - 20.6, back + 0.4]], 1.3, { seg: 18 }),
          drum(2.8, 0, 0.7, { seg: 28 }).rotateX(Math.PI / 2).translate(0, trap - 20.6, back),
        ]}
        m={m.metal}
      />
    </group>
  );
}

/* -------------------------------- Toilets --------------------------------- */

function ToiletModel({ p, m, x }: { p: FurniturePlacement; m: BathroomMats; x: Extras }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = bathroomKind("toilet", p.params);
  const back = -d / 2;
  const seatTop = 42;
  const ceramic = kind === "closeCoupled" ? x.glaze : x.ceramic;
  // cistern (close-coupled) or the unit / boxing behind the pan
  const behind = kind === "closeCoupled" ? Math.min(19, d * 0.3) : Math.min(22, d * 0.32);
  const panW = Math.min(kind === "closeCoupled" ? w : 37, w);
  const panLen = Math.min(52, d - behind);
  const panBase = kind === "wallHung" ? Math.min(25, seatTop - 15) : 0;
  const lidH = 3.6;
  const rimY = seatTop - lidH + 1.1;
  const hang = kind === "wallHung";
  // from above a pan is a D: round at the front, straighter towards the back, where it runs on to the wall
  const from = back + behind - 0.5;
  const len = d / 2 - from;
  const level = (y: number, k: number, front: number, start = 0): Level => {
    const rz = (len - front - start) / 2;
    return { y, z: from + start + rz, rx: (panW / 2) * k, rz, cx: (panW / 2) * k * 0.96, back: Math.min(4, rz * 0.3), front: rz * 1.28 };
  };
  const lid = (y: number, inset: number): Level => {
    const rz = (panLen - 3.5) / 2 - inset;
    return { y, z: d / 2 - panLen + 3.5 + rz + inset, rx: panW / 2 - inset, rz, cx: (panW / 2 - inset) * 0.98, back: Math.max(0.5, 5 - inset), front: rz * 1.22 };
  };
  const flush = (at: P3, r: number) => (
    <>
      <Shape id={`flush${at},${r}`} make={() => [turned([[r * 0.86, 0], [r * 0.86, 0], [r * 0.9, 0.3], [r, 0.24], [r, 0]], 40, at), ...[0, 1].map((i) => new THREE.CylinderGeometry(r * 0.8, r * 0.82, 0.34, 24, 1, false, i ? 0.35 : 2.55, i ? 1.75 : 4.05).translate(at[0], at[1] + 0.1, at[2]))]} m={m.metal} />
    </>
  );
  return (
    <group>
      {/* the pan, cast in one: foot, waist, the swell of the bowl and its rim */}
      <Shape
        id={`pan${[w, d, h, kind]}`}
        make={() =>
          moulded(
            hang
              ? [level(panBase, 0.5, len * 0.36), level(panBase + 0.8, 0.6, len * 0.28), level(panBase + 3.5, 0.76, len * 0.17), level(panBase + 7, 0.88, len * 0.09), level(rimY - 5, 0.95, 2.4), level(rimY - 2.6, 0.97, 1.3), level(rimY - 0.6, 0.97, 1.2), level(rimY, 0.94, 1.6)]
              : [level(0, 0.66, len * 0.24), level(0, 0.66, len * 0.24), level(1.4, 0.66, len * 0.24), level(2.2, 0.63, len * 0.255), level(rimY * 0.3, 0.58, len * 0.27), level(rimY * 0.5, 0.64, len * 0.22), level(rimY * 0.7, 0.8, len * 0.12), level(rimY * 0.84, 0.92, len * 0.045), level(rimY - 2.6, 0.965, 1.4), level(rimY - 0.6, 0.97, 1.2), level(rimY, 0.94, 1.6)],
            { seg: 72, bottom: true, top: true },
          )
        }
        m={ceramic}
      />
      {/* seat, a hair of shadow, then the lid: both gently domed with soft edges */}
      <Shape
        id={`seat${[w, d, h, kind]}`}
        make={() => {
          const y = rimY + 0.15;
          return [
            moulded([lid(y, 0.5), lid(y + 0.15, 0.2), lid(y + 0.9, 0.1), lid(y + 1.05, 0.5)], { bottom: true, top: true, seg: 72 }),
            moulded([lid(y + 1.2, 0.5), lid(y + 1.35, 0.1), lid(y + 2, 0), lid(y + 2.4, 0.5), lid(y + 2.55, 1.6), lid(y + 2.7, 5), lid(y + 2.75, 9)], { bottom: true, top: true, seg: 72 }),
          ];
        }}
        m={x.ceramic}
      />
      <Shape id={`hinge${[w, d, h, kind]}`} make={() => [-1, 1].map((s) => tube([[s * panW * 0.24 - 2, rimY + 1.3, d / 2 - panLen + 2.6], [s * panW * 0.24 + 2, rimY + 1.3, d / 2 - panLen + 2.6]], 1.05, { seg: 18 }))} m={m.metal} />
      {kind === "closeCoupled" && (
        <group>
          {/* the cistern widens a little towards its lid */}
          <Shape
            id={`cistern${[w, d, h]}`}
            make={() => {
              const rz = behind / 2;
              const at = (y: number, i: number, c = 3.5): Level => ({ y, z: back + rz - i * 0.3, rx: w / 2 - 0.9 - i, rz: rz - i * 0.7, cx: c, back: 0.8, front: c });
              const y1 = h - 3.2;
              return [
                moulded([at(seatTop - 3, 4), at(seatTop - 2.6, 2.8), at(seatTop - 1, 1.9), at(seatTop + 6, 1.3), at(y1, 0.4)], { bottom: true, top: true }),
                moulded([at(y1 + 0.2, 0.6), at(y1 + 0.5, -0.4), at(h - 1.1, -0.6), at(h - 0.35, -0.2), at(h - 0.05, 0.8), at(h, 2.4), at(h, 5)], { bottom: true, top: true }),
              ];
            }}
            m={ceramic}
          />
          {flush([0, h - 0.05, back + behind / 2], 2.9)}
          {/* the water feed at the side */}
          <Shape id={`feed${[w, d, h]}`} make={() => [tube([[-w * 0.36, seatTop - 2, back + 4], [-w * 0.36, seatTop - 12, back + 4], [-w * 0.38, seatTop - 20, back + 2.5], [-w * 0.38, seatTop - 21, back]], 0.6, { seg: 10 }), drum(1.6, 0, 0.5, { seg: 20 }).rotateX(Math.PI / 2).translate(-w * 0.38, seatTop - 21, back)]} m={m.metal} />
        </group>
      )}
      {kind !== "closeCoupled" && (
        <group>
          {/* unit or boxing the cistern hides in */}
          <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h - 2} z0={back} z1={back + behind} m={m.main} r={0.3} />
          <Bx x0={-w / 2 - 0.5} x1={w / 2 + 0.5} y0={h - 2} y1={h} z0={back} z1={back + behind + 1} m={m.main} r={0.5} />
          {/* flush plate (front for a wall-hung frame, on top for a unit) */}
          {hang ? (
            <Shape id={`plate${[w, d, h]}`} make={() => [block(-12, 12, h - 31, h - 14.5, back + behind, back + behind + 0.7, 0.3), block(-10.6, 1.6, h - 29, h - 16.5, back + behind + 0.6, back + behind + 1.1, 0.25), block(2.4, 10.6, h - 29, h - 16.5, back + behind + 0.6, back + behind + 1.1, 0.25)]} m={m.metal} />
          ) : (
            flush([0, h, back + behind / 2], 2.9)
          )}
        </group>
      )}
    </group>
  );
}

/* --------------------------------- Baths ---------------------------------- */

function BathModel({ p, m, x }: { p: FurniturePlacement; m: BathroomMats; x: Extras }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = bathroomKind("bath", p.params);
  const tapEnd = p.params.fittingSide === "right" ? 1 : -1;
  if (kind === "freestanding") {
    const depth = Math.max(10, h - 14);
    const at = (y: number, inset: number): Level => ({ y, rx: w / 2 - inset, rz: d / 2 - inset * 0.8 });
    const wall = 3.4;
    const roll = h - 2.6;
    return (
      <group>
        {/* a rolled rim, sides that sweep in to a narrower foot, and the inside following them */}
        <Shape id={`tub${[w, d, h]}`} make={() => moulded([at(0, 15), at(0, 15), at(1.2, 14.4), at(4, 13.4), at(h * 0.22, 10), at(h * 0.45, 6.6), at(h * 0.7, 3.8), at(h * 0.88, 2.2), at(roll - 0.8, 1.6)], { bottom: true, seg: 96 })} m={x.glaze} />
        <Shape
          id={`tubin${[w, d, h]}`}
          make={() => {
            const f = h - depth;
            return moulded([at(roll - 0.9, 1.7), at(roll - 0.5, 0.4), at(roll + 0.5, 0), at(h - 0.9, 0.2), at(h - 0.2, 1), at(h, 1.9), at(h - 0.2, 2.8), at(h - 1, wall + 0.2), at(h * 0.8, wall + 1.6), at(f + depth * 0.5, wall + 4.4), at(f + depth * 0.22, wall + 8), at(f + depth * 0.07, wall + 13), at(f + 0.6, wall + 19), at(f, wall + 26), at(f, w * 0.42)], { seg: 96, top: true });
          }}
          m={x.inner}
        />
        <Waste x={tapEnd * w * 0.16} y={h - depth} r={2.6} m={m.metal} />
        <Overflow at={[tapEnd * (w / 2 - wall - 2.6), h * 0.76, 0]} dir={[-tapEnd, 0.15, 0]} m={m.metal} />
        <Tap x={tapEnd * (w / 2 - 2.6)} z={0} y={h - 0.2} h={13} reach={13} dir={tapEnd > 0 ? "left" : "right"} m={m.metal} />
      </group>
    );
  }
  const rim = 3;
  const inset = 7;
  const innerW = w - 2 * inset;
  const innerD = d - 2 * inset;
  const floorY = Math.max(5, h - 45);
  const screen = !!p.params.showerScreen;
  const ceilingish = h + 150;
  return (
    <group>
      {/* one acrylic shell: a soft-edged deck, rounded into a tub that slopes at the end you lie back on */}
      <Shape
        id={`shell${[w, d, h, tapEnd]}`}
        make={() => {
          const out = (y: number, i: number, c = 1.5): Level => ({ y, rx: w / 2 - i, rz: d / 2 - i, cx: c, back: c, front: c });
          const deep = h - floorY;
          const inn = (t: number, i: number, slope: number): Level => ({ y: h - deep * t, x: (tapEnd * slope) / 2, rx: innerW / 2 - i - slope / 2, rz: innerD / 2 - i, cx: 16 - i * 0.3, back: 13 - i * 0.3, front: 13 - i * 0.3 });
          return moulded([out(h - rim, 0), out(h - rim, 0), out(h - 1, 0), out(h - 0.3, 0.3), out(h, 1.1), out(h, 1.1), inn(0, -1.2, 0), inn(0, -1.2, 0), inn(0.008, -0.5, 0), inn(0.03, 0, 0), inn(0.3, 0.7, 5), inn(0.6, 1.8, 13), inn(0.82, 3.4, 21), inn(0.94, 6, 27), inn(0.99, 10, 31), inn(1, 14, 33), inn(1, innerD / 2 - 1, 40)], { seg: 96, top: true });
        }}
        m={x.inner}
      />
      <Waste x={tapEnd * (innerW / 2 - 18)} y={floorY} r={2.6} m={m.metal} />
      <Overflow at={[tapEnd * (innerW / 2 - 0.9), h - (h - floorY) * 0.3, 0]} dir={[-tapEnd, 0.1, 0]} m={m.metal} />
      {/* bath panel along the front, end panels in case an end is open */}
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h - rim} z0={d / 2 - 2.6} z1={d / 2 - 0.6} m={m.main} r={0.3} />
      {/* the plinth under it, in shadow */}
      <Bx x0={-w / 2 + 0.4} x1={w / 2 - 0.4} y0={9.6} y1={10} z0={d / 2 - 0.65} z1={d / 2 - 0.57} m={x.seam} />
      <Bx x0={-w / 2} x1={-w / 2 + 2} y0={0} y1={h - rim} z0={-d / 2} z1={d / 2 - 2.6} m={m.main} />
      <Bx x0={w / 2 - 2} x1={w / 2} y0={0} y1={h - rim} z0={-d / 2} z1={d / 2 - 2.6} m={m.main} />
      <Tap x={tapEnd * (w / 2 - inset / 2 - 1)} z={0} y={h} h={11} reach={11} dir={tapEnd > 0 ? "left" : "right"} m={m.metal} />
      {screen && (
        <group>
          {/* hinged glass screen standing on the rim at the tap end, and a shower on the back wall */}
          <GlassPane x0={tapEnd > 0 ? w / 2 - 80 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : -w / 2 + 80} y0={h + 0.6} y1={h + 140} z0={d / 2 - inset / 2 - 0.4} z1={d / 2 - inset / 2 + 0.4} x={x} />
          <Bx x0={tapEnd > 0 ? w / 2 - 3 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : -w / 2 + 3} y0={h} y1={h + 140} z0={d / 2 - inset / 2 - 1} z1={d / 2 - inset / 2 + 1} m={m.metal} />
          <ShowerRiser x={tapEnd * (w / 2 - 30)} z={-d / 2} y0={h + 30} y1={ceilingish} m={m.metal} dark={x.dark} />
        </group>
      )}
    </group>
  );
}

/* -------------------------------- Showers --------------------------------- */

function ShowerModel({ p, m, x }: { p: FurniturePlacement; m: BathroomMats; x: Extras }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = bathroomKind("shower", p.params);
  const side = p.params.fittingSide === "left" ? -1 : 1;
  const tray = kind === "walkIn" ? 3 : 4;
  const g = 0.8; // glass thickness
  const back = -d / 2;
  if (kind === "quadrant") {
    // curved glass from the back wall round to the side wall; the corner is at the back on the other side
    const cx = -side * (w / 2);
    const r = Math.min(w, d);
    const sx = w / r;
    const sz = d / r;
    return (
      <group>
        <QuadrantTray cx={cx} cz={back} rx={w} rz={d} side={side} t={tray} m={x.glaze} />
        <Cyl x={cx + side * w * 0.3} z={back + d * 0.3} y0={tray} h={0.15} rx={4} m={x.waste} />
        <mesh position={[cx, tray + (h - tray) / 2, back]} scale={[sx, 1, sz]} material={x.glass}>
          <cylinderGeometry args={[r - 1, r - 1, h - tray, 48, 1, true, side > 0 ? 0 : -Math.PI / 2, Math.PI / 2]} />
        </mesh>
        {/* frame along the top and up each end */}
        <mesh position={[cx, h - 1, back]} scale={[sx, 1, sz]} material={m.metal}>
          <cylinderGeometry args={[r - 0.6, r - 0.6, 2, 48, 1, true, side > 0 ? 0 : -Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <Bx x0={cx + (side > 0 ? 0 : -2)} x1={cx + (side > 0 ? 2 : 0)} y0={tray} y1={h} z0={back + d - 2} z1={back + d} m={m.metal} />
        <Bx x0={cx + side * w - (side > 0 ? 2 : 0)} x1={cx + side * w + (side > 0 ? 0 : 2)} y0={tray} y1={h} z0={back} z1={back + 2} m={m.metal} />
        <ShowerRiser x={cx + side * w * 0.35} z={back} y0={95} y1={h - 5} m={m.metal} dark={x.dark} />
      </group>
    );
  }
  if (kind === "walkIn") {
    // one fixed panel along the front from one end, open at the other; a bar steadies it to the back wall
    const panel = Math.min(w - 50, Math.max(70, w * 0.62));
    const x0 = side < 0 ? -w / 2 : w / 2 - panel;
    const x1 = side < 0 ? -w / 2 + panel : w / 2;
    const free = side < 0 ? x1 : x0;
    return (
      <group>
        <Tray w={w} d={d} t={tray} m={x.glaze} />
        <Bx x0={-w / 2 + 6} x1={w / 2 - 6} y0={tray - 0.7} y1={tray - 0.45} z0={back + 6} z1={back + 9} m={x.waste} />
        <GlassPane x0={x0} x1={x1} y0={tray} y1={h} z0={d / 2 - 4 - g / 2} z1={d / 2 - 4 + g / 2} x={x} />
        <Bx x0={x0} x1={x1} y0={tray} y1={tray + 2} z0={d / 2 - 5.5} z1={d / 2 - 2.5} m={m.metal} />
        <Bx x0={free - 0.8} x1={free + 0.8} y0={h - 2} y1={h - 0.4} z0={back} z1={d / 2 - 4} m={m.metal} r={0.6} />
        <ShowerRiser x={(x0 + x1) / 2} z={back} y0={100} y1={h} m={m.metal} dark={x.dark} />
      </group>
    );
  }
  // square enclosure: glass front (door) and glass on one side, walls on the others
  const sx = side * (w / 2 - 1);
  return (
    <group>
      <Tray w={w} d={d} t={tray} m={x.glaze} />
      <Waste y={tray - 0.7} r={4.2} m={x.waste} />
      <GlassPane x0={-w / 2} x1={w / 2} y0={tray} y1={h} z0={d / 2 - 1 - g / 2} z1={d / 2 - 1 + g / 2} x={x} />
      {/* the meeting edge of the sliding door */}
      <Bx x0={-0.7} x1={0.7} y0={tray + 1} y1={h - 2} z0={d / 2 - 1.9} z1={d / 2 - 0.2} m={m.metal} />
      <GlassPane x0={sx - g / 2} x1={sx + g / 2} y0={tray} y1={h} z0={back} z1={d / 2 - 1} x={x} />
      {/* frame: corner post, wall channels, top rail, handle on the door */}
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={tray} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={-side * (w / 2) - (side > 0 ? 0 : 2)} x1={-side * (w / 2) + (side > 0 ? 2 : 0)} y0={tray} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={tray} y1={h} z0={back} z1={back + 2} m={m.metal} />
      <Bx x0={-w / 2} x1={w / 2} y0={h - 2} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={h - 2} y1={h} z0={back} z1={d / 2} m={m.metal} />
      <Shape id={`handle${side},${d}`} make={() => tube([[side * 5, 95, d / 2 - 0.4], [side * 5, 95, d / 2 + 2.4], [side * 5, 97, d / 2 + 3.4], [side * 5, 123, d / 2 + 3.4], [side * 5, 125, d / 2 + 2.4], [side * 5, 125, d / 2 - 0.4]], 0.7, { n: 60 })} m={m.metal} />
      <ShowerRiser x={-side * w * 0.15} z={back} y0={95} y1={h - 5} m={m.metal} dark={x.dark} />
    </group>
  );
}

/** A low stone-resin tray: a rounded lip, then a floor that sits a little below it. */
function Tray({ w, d, t, m }: { w: number; d: number; t: number; m: THREE.Material }) {
  const at = (y: number, i: number): Level => ({ y, rx: w / 2 - i, rz: d / 2 - i, cx: 1.6, back: 1.6, front: 1.6 });
  return <Shape id={`tray${[w, d, t]}`} make={() => moulded([at(0, 0), at(0, 0), at(t - 0.6, 0), at(t - 0.1, 0.25), at(t, 0.8), at(t, 3.4), at(t - 0.2, 4), at(t - 0.6, 4.7), at(t - 0.75, 5.4), at(t - 0.8, Math.min(w, d) / 2 - 2)], { top: true, seg: 40 })} m={m} />;
}

/** A quarter-circle tray in the corner at (cx, cz), sweeping towards +Z and towards `side`. */
function QuadrantTray({ cx, cz, rx, rz, side, t, m }: { cx: number; cz: number; rx: number; rz: number; side: number; t: number; m: THREE.Material }) {
  const geom = React.useMemo(() => {
    // shape space: x = world x, y = -world z
    const s = new THREE.Shape();
    s.moveTo(cx, -cz);
    s.lineTo(cx + side * rx, -cz);
    s.absellipse(cx, -cz, rx, rz, side > 0 ? 0 : Math.PI, side > 0 ? -Math.PI / 2 : (3 * Math.PI) / 2, side > 0, 0);
    s.lineTo(cx, -cz);
    return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 40 });
  }, [cx, cz, rx, rz, side, t]);
  React.useEffect(() => () => geom.dispose(), [geom]);
  return <mesh geometry={geom} rotation={[-Math.PI / 2, 0, 0]} material={m} castShadow receiveShadow />;
}

/** Taps are polished brighter than furniture metal, unless a finish was picked for them. */
function useChrome(given: BathroomMats): BathroomMats {
  const m = React.useMemo(() => {
    if (given.metal.userData.finish !== "plain") return given;
    const metal = given.metal.clone();
    metal.roughness = 0.16;
    // part of it pale, so that it still reads as chrome where there is little to reflect
    metal.metalness = 0.6;
    return { ...given, metal };
  }, [given]);
  React.useEffect(() => () => void (m !== given && m.metal.dispose()), [m, given]);
  return m;
}

export function BathroomModel({ p, m: given }: { p: FurniturePlacement; m: BathroomMats }) {
  const x = useExtras(p.color);
  const m = useChrome(given);
  const c = p.category as BathroomCategory;
  if (c === "toilet") return <ToiletModel p={p} m={m} x={x} />;
  if (c === "bath") return <BathModel p={p} m={m} x={x} />;
  if (c === "shower") return <ShowerModel p={p} m={m} x={x} />;
  return <Sink p={p} m={m} x={x} />;
}
