"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { bathLayout, bathroomKind, type BathroomCategory } from "@/lib/furniture/bathroom";
import { Shape, block, drum, moulded, smooth, tube, turned, type Level, type P3 } from "./shaping";
import { Bx, GlassPane, ShowerRiser, Tray, Waste, useExtras, type BathroomMats, type Extras } from "./bathroomParts";
import { WalkInShower } from "./WalkInShower";

/**
 * Sinks, toilets, baths and showers. Built in centimetres like the other
 * procedural models: origin at the footprint centre on the floor, front facing
 * +Z, back (-Z) against the wall, filling width × depth × height (a bath's
 * shower screen stands above its rim). Main colour is the ceramic, or the unit,
 * panel or boxing where there is one (then the ceramic is white); accent is the
 * taps, frames and other metalwork.
 */

/** Upright cylinder (elliptical when sx/sz differ) standing on y0. */
function Cyl({ x = 0, z = 0, y0, h, rx, rz, top = 1, m, seg = 40, open = false }: { x?: number; z?: number; y0: number; h: number; rx: number; rz?: number; top?: number; m: THREE.Material; seg?: number; open?: boolean }) {
  if (h <= 0.01) return null;
  return (
    <mesh position={[x, y0 + h / 2, z]} scale={[rx, 1, rz ?? rx]} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[top, 1, h, seg, 1, open]} />
    </mesh>
  );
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
  const lip = 0.6;
  const inset = 7;
  const { tub, shelf } = bathLayout(p);
  // the tub, moved along to make room for the shelf
  const tubW = tub.x1 - tub.x0;
  const tubX = (tub.x0 + tub.x1) / 2;
  const innerW = tubW - 2 * inset;
  const innerD = d - 2 * inset;
  const floorY = Math.max(5, h - 45);
  const screen = !!p.params.showerScreen;
  const ceilingish = h + 150;
  return (
    <group>
      <group position={[tubX, 0, 0]}>
      {/* one acrylic shell: a soft-edged deck, rounded into a tub that slopes at the end you lie back on */}
      <Shape
        id={`shell${[tubW, d, h, tapEnd]}`}
        make={() => {
          const out = (y: number, i: number, c = 1.5): Level => ({ y, rx: tubW / 2 - i, rz: d / 2 - i, cx: c, back: c, front: c });
          const deep = h - floorY;
          const inn = (t: number, i: number, slope: number): Level => ({ y: h - deep * t, x: (tapEnd * slope) / 2, rx: innerW / 2 - i - slope / 2, rz: innerD / 2 - i, cx: 16 - i * 0.3, back: 13 - i * 0.3, front: 13 - i * 0.3 });
          return moulded([out(h - rim, 0), out(h - rim, 0), out(h - 1, 0), out(h - 0.3, 0.3), out(h, 1.1), out(h, 1.1), inn(0, -1.2, 0), inn(0, -1.2, 0), inn(0.008, -0.5, 0), inn(0.03, 0, 0), inn(0.3, 0.7, 5), inn(0.6, 1.8, 13), inn(0.82, 3.4, 21), inn(0.94, 6, 27), inn(0.99, 10, 31), inn(1, 14, 33), inn(1, innerD / 2 - 1, 40)], { seg: 96, top: true });
        }}
        m={x.inner}
      />
      <Waste x={tapEnd * (innerW / 2 - 18)} y={floorY} r={2.6} m={m.metal} />
      <Overflow at={[tapEnd * (innerW / 2 - 0.9), h - (h - floorY) * 0.3, 0]} dir={[-tapEnd, 0.1, 0]} m={m.metal} />
      <Tap x={tapEnd * (tubW / 2 - inset / 2 - 1)} z={0} y={h} h={11} reach={11} dir={tapEnd > 0 ? "left" : "right"} m={m.metal} />
      {screen && <ShowerRiser x={tapEnd * (tubW / 2 - 30)} z={-d / 2} y0={h + 30} y1={ceilingish} m={m.metal} dark={x.dark} />}
      </group>
      {/* panels on every side, as any of them may face the room, each tucked just under the rim */}
      <Bx x0={-w / 2 + lip} x1={w / 2 - lip} y0={0} y1={h - rim} z0={d / 2 - lip - 2} z1={d / 2 - lip} m={m.main} r={0.3} />
      <Bx x0={-w / 2 + lip} x1={w / 2 - lip} y0={0} y1={h - rim} z0={-d / 2 + lip} z1={-d / 2 + lip + 2} m={m.main} r={0.3} />
      <Bx x0={-w / 2 + lip} x1={-w / 2 + lip + 2} y0={0} y1={h - rim} z0={-d / 2 + lip} z1={d / 2 - lip} m={m.main} r={0.3} />
      <Bx x0={w / 2 - lip - 2} x1={w / 2 - lip} y0={0} y1={h - rim} z0={-d / 2 + lip} z1={d / 2 - lip} m={m.main} r={0.3} />
      {/* the top of the plinth, a thin shadow all the way round */}
      {[-1, 1].map((e) => (
        <React.Fragment key={e}>
          <Bx x0={-w / 2 + lip} x1={w / 2 - lip} y0={9.6} y1={10} z0={e * (d / 2 - lip) - 0.05} z1={e * (d / 2 - lip) + 0.05} m={x.seam} />
          <Bx x0={e * (w / 2 - lip) - 0.05} x1={e * (w / 2 - lip) + 0.05} y0={9.6} y1={10} z0={-d / 2 + lip} z1={d / 2 - lip} m={x.seam} />
        </React.Fragment>
      ))}
      {/* the shelf at one end: a slab level with the rim, a hair away from the bath */}
      {shelf && <Bx x0={shelf.x0 + (shelf.x0 > 0 ? 0.15 : 0)} x1={shelf.x1 - (shelf.x0 > 0 ? 0 : 0.15)} y0={h - rim} y1={h} z0={shelf.z0} z1={shelf.z1} m={m.part("shelf", m.main)} r={0.4} />}
      {screen && (
        <group>
          {/* hinged glass screen standing on the rim at the tap end, reaching past any shelf there */}
          <GlassPane x0={tapEnd > 0 ? tub.x1 - 80 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : tub.x0 + 80} y0={h + 0.6} y1={h + 140} z0={d / 2 - inset / 2 - 0.4} z1={d / 2 - inset / 2 + 0.4} x={x} />
          <Bx x0={tapEnd > 0 ? w / 2 - 3 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : -w / 2 + 3} y0={h} y1={h + 140} z0={d / 2 - inset / 2 - 1} z1={d / 2 - inset / 2 + 1} m={m.metal} />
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
  const tray = 4;
  const trayMat = m.main.userData.finish === "plain" ? x.glaze : m.main;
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
        <QuadrantTray cx={cx} cz={back} rx={w} rz={d} side={side} t={tray} m={trayMat} />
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
  // square enclosure: glass front (door) and glass on one side, walls on the others
  const sx = side * (w / 2 - 1);
  return (
    <group>
      <Tray w={w} d={d} t={tray} m={trayMat} />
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

export function BathroomModel({ p, m: given, ceilingCm }: { p: FurniturePlacement; m: BathroomMats; ceilingCm: number }) {
  const x = useExtras(p.color);
  const m = useChrome(given);
  const c = p.category as BathroomCategory;
  if (c === "toilet") return <ToiletModel p={p} m={m} x={x} />;
  if (c === "bath") return <BathModel p={p} m={m} x={x} />;
  if (c === "shower" && bathroomKind(c, p.params) === "walkIn") return <WalkInShower p={p} m={m} x={x} ceilingCm={ceilingCm} />;
  if (c === "shower") return <ShowerModel p={p} m={m} x={x} />;
  return <Sink p={p} m={m} x={x} />;
}
