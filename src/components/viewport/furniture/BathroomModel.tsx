"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { bathroomKind, type BathroomCategory } from "@/lib/furniture/bathroom";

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
      glaze: new THREE.MeshStandardMaterial({ color, roughness: 0.18 }),
      // the same, seen from inside a bowl
      glazeIn: new THREE.MeshStandardMaterial({ color, roughness: 0.2, side: THREE.DoubleSide }),
      ceramic: new THREE.MeshStandardMaterial({ color: "#f7f6f2", roughness: 0.18, metalness: 0 }),
      inner: new THREE.MeshStandardMaterial({ color: "#f2f1ec", roughness: 0.2, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: "#d9ecef", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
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

/** Rounded-rectangle path centred on (cx, cy). */
function roundRect(path: THREE.Path, cx: number, cy: number, w: number, h: number, r: number) {
  const rr = Math.max(0.01, Math.min(r, w / 2 - 0.01, h / 2 - 0.01));
  const x = cx - w / 2;
  const y = cy - h / 2;
  path.moveTo(x + rr, y);
  path.lineTo(x + w - rr, y);
  path.quadraticCurveTo(x + w, y, x + w, y + rr);
  path.lineTo(x + w, y + h - rr);
  path.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  path.lineTo(x + rr, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - rr);
  path.lineTo(x, y + rr);
  path.quadraticCurveTo(x, y, x + rr, y);
}

type Outline = { kind: "rect"; cx: number; cz: number; w: number; d: number; r: number } | { kind: "ellipse"; cx: number; cz: number; rx: number; rz: number };

function outlinePath(path: THREE.Path, o: Outline) {
  // shape space: x = world x, y = -world z (the slab is turned to lie flat)
  if (o.kind === "rect") roundRect(path, o.cx, -o.cz, o.w, o.d, o.r);
  else path.absellipse(o.cx, -o.cz, o.rx, o.rz, 0, Math.PI * 2, false, 0);
}

/** A flat slab (rim, deck, seat) with an optional hole, top face at y0 + t. */
function Slab({ outer, hole, y0, t, m }: { outer: Outline; hole?: Outline; y0: number; t: number; m: THREE.Material }) {
  const key = JSON.stringify([outer, hole, t]);
  const geom = React.useMemo(() => {
    const [outer, hole, t] = JSON.parse(key) as [Outline, Outline | undefined, number];
    const s = new THREE.Shape();
    outlinePath(s, outer);
    if (hole) {
      const h = new THREE.Path();
      outlinePath(h, hole);
      s.holes.push(h);
    }
    return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 32 });
  }, [key]);
  React.useEffect(() => () => geom.dispose(), [geom]);
  return <mesh geometry={geom} position={[0, y0, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m} castShadow receiveShadow />;
}

/** A bowl: the lower half of an ellipsoid, open at the top (y = rim). */
function Bowl({ cx = 0, cz = 0, rim, rx, rz, depth, m }: { cx?: number; cz?: number; rim: number; rx: number; rz: number; depth: number; m: THREE.Material }) {
  return (
    <mesh position={[cx, rim, cz]} scale={[rx, depth, rz]} material={m} receiveShadow>
      <sphereGeometry args={[1, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
    </mesh>
  );
}

/** A deck-mounted mixer tap: column at (x, z) rising from y, spout reaching towards +Z (or along +X/-X). */
function Tap({ x, z, y, h = 16, reach = 12, dir = "front", m }: { x: number; z: number; y: number; h?: number; reach?: number; dir?: "front" | "right" | "left"; m: THREE.Material }) {
  const top = y + h;
  const spout =
    dir === "front"
      ? { x0: x - 0.9, x1: x + 0.9, z0: z, z1: z + reach }
      : dir === "right"
        ? { x0: x, x1: x + reach, z0: z - 0.9, z1: z + 0.9 }
        : { x0: x - reach, x1: x, z0: z - 0.9, z1: z + 0.9 };
  return (
    <group>
      <Cyl x={x} z={z} y0={y} h={h} rx={1.6} top={0.8} m={m} seg={20} />
      <Bx {...spout} y0={top - 1.8} y1={top} m={m} r={0.8} />
      <Bx x0={x - 0.5} x1={x + 0.5} y0={top} y1={top + 2} z0={z - 4} z1={z} m={m} r={0.4} />
    </group>
  );
}

/** A riser rail with a shower head, fixed to the wall at z (the head reaches out towards +Z). */
function ShowerRiser({ x, z, y0, y1, m }: { x: number; z: number; y0: number; y1: number; m: THREE.Material }) {
  return (
    <group>
      <Cyl x={x} z={z + 2.5} y0={y0} h={y1 - y0} rx={1} m={m} seg={14} />
      <Bx x0={x - 1.5} x1={x + 1.5} y0={y0 + 8} y1={y0 + 18} z0={z} z1={z + 4} m={m} r={1} />
      <Bx x0={x - 0.8} x1={x + 0.8} y0={y1 - 1.6} y1={y1} z0={z} z1={z + 18} m={m} r={0.6} />
      <Cyl x={x} z={z + 18} y0={y1 - 3} h={2} rx={9} m={m} seg={32} />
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
  const outer: Outline = { kind: "rect", cx: 0, cz: 0, w, d, r: unit ? 1 : Math.min(8, d * 0.25) };
  const hole: Outline = { kind: "ellipse", cx: bowl.cx, cz: bowl.cz, rx: bowl.rx, rz: bowl.rz };
  const deckY = h - deckT;
  const basin = (
    <group>
      <Slab outer={outer} hole={hole} y0={deckY} t={deckT} m={ceramic} />
      <Bowl cx={bowl.cx} cz={bowl.cz} rim={h - 0.01} rx={bowl.rx} rz={bowl.rz} depth={bowlDepth} m={unit ? m.part("basin", x.inner) : x.glazeIn} />
      <Cyl x={bowl.cx} z={bowl.cz} y0={h - bowlDepth - 0.05} h={0.15} rx={2} m={x.waste} />
      <Tap x={0} z={back + tapDeck / 2} y={h} h={Math.min(16, Math.max(8, w * 0.25))} reach={Math.max(6, bowl.rz * 0.7)} m={m.metal} />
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
        <Bx x0={-w / 2} x1={w / 2} y0={base} y1={top} z0={back} z1={d / 2 - 2} m={m.main} />
        <Bx x0={-w / 2} x1={-w / 2 + 1.8} y0={top} y1={deckY} z0={back} z1={d / 2 - 2} m={m.main} />
        <Bx x0={w / 2 - 1.8} x1={w / 2} y0={top} y1={deckY} z0={back} z1={d / 2 - 2} m={m.main} />
        <Bx x0={-w / 2} x1={w / 2} y0={top} y1={deckY} z0={back} z1={back + 1.8} m={m.main} />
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
  if (kind === "pedestal") {
    const colTop = h - bowlDepth;
    return (
      <group>
        {basin}
        <Bowl cx={bowl.cx} cz={bowl.cz - 0.5} rim={deckY} rx={bowl.rx + 1.5} rz={bowl.rz + 1.5} depth={bowlDepth + 1} m={ceramic} />
        <Cyl z={back + Math.max(9, d * 0.3)} y0={0} h={colTop} rx={Math.min(10, w * 0.18)} rz={Math.min(9, d * 0.22)} top={1.15} m={ceramic} />
      </group>
    );
  }
  // cloakroom: wall-hung basin with a chrome bottle trap into the wall
  return (
    <group>
      {basin}
      <Bowl cx={bowl.cx} cz={bowl.cz - 0.5} rim={deckY} rx={bowl.rx + 1.5} rz={bowl.rz + 1.5} depth={bowlDepth + 1} m={ceramic} />
      <Cyl x={0} z={bowl.cz} y0={h - bowlDepth - 22} h={22} rx={1.6} m={m.metal} seg={16} />
      <Cyl x={0} z={bowl.cz} y0={h - bowlDepth - 30} h={9} rx={3} m={m.metal} seg={20} />
      <Bx x0={-1.2} x1={1.2} y0={h - bowlDepth - 26} y1={h - bowlDepth - 23.6} z0={back} z1={bowl.cz} m={m.metal} />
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
  const pz = d / 2 - panLen / 2;
  const panBase = kind === "wallHung" ? Math.min(25, seatTop - 15) : 0;
  const seatY = seatTop - 2.5;
  const seat: Outline = { kind: "ellipse", cx: 0, cz: pz + 1, rx: panW / 2 - 0.5, rz: panLen / 2 - 0.5 };
  return (
    <group>
      {/* pan: wider at the rim, narrowing to the foot */}
      <Cyl z={pz} y0={panBase} h={seatY - panBase} rx={(panW / 2 - 1) * 0.8} rz={(panLen / 2 - 1) * 0.8} top={1.25} m={ceramic} />
      {kind !== "wallHung" && <Cyl z={pz - 3} y0={0} h={seatY * 0.55} rx={panW * 0.3} rz={panLen * 0.33} top={1.25} m={ceramic} />}
      {/* neck back to the cistern / wall */}
      <Bx x0={-panW * 0.3} x1={panW * 0.3} y0={panBase + 2} y1={seatY} z0={back + behind - 1} z1={pz} m={ceramic} r={3} />
      {/* seat and lid, lid down */}
      <Slab outer={seat} y0={seatY} t={1.2} m={x.ceramic} />
      <Slab outer={{ ...seat, rx: seat.rx - 0.8, rz: seat.rz - 0.6, cz: seat.cz + 0.2 }} y0={seatY + 1.2} t={1.3} m={x.ceramic} />
      <Cyl x={-panW * 0.22} z={back + behind + 2} y0={seatY} h={2.2} rx={1.2} m={m.metal} seg={12} />
      <Cyl x={panW * 0.22} z={back + behind + 2} y0={seatY} h={2.2} rx={1.2} m={m.metal} seg={12} />
      {kind === "closeCoupled" && (
        <group>
          <Bx x0={-w / 2 + 1} x1={w / 2 - 1} y0={seatTop - 2} y1={h - 2} z0={back} z1={back + behind} m={ceramic} r={2.5} />
          <Bx x0={-w / 2 + 0.5} x1={w / 2 - 0.5} y0={h - 2.5} y1={h} z0={back - 0.3} z1={back + behind + 0.6} m={ceramic} r={1} />
          <Cyl x={0} z={back + behind / 2} y0={h} h={0.4} rx={2.8} m={m.metal} seg={24} />
        </group>
      )}
      {kind !== "closeCoupled" && (
        <group>
          {/* unit or boxing the cistern hides in */}
          <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h - 2} z0={back} z1={back + behind} m={m.main} r={0.3} />
          <Bx x0={-w / 2 - 0.5} x1={w / 2 + 0.5} y0={h - 2} y1={h} z0={back} z1={back + behind + 1} m={m.main} r={0.3} />
          {/* flush plate (front for a wall-hung frame, on top for a unit) */}
          {kind === "wallHung" ? (
            <Bx x0={-11} x1={11} y0={h - 30} y1={h - 15} z0={back + behind} z1={back + behind + 0.6} m={m.metal} r={0.4} />
          ) : (
            <Cyl x={0} z={back + behind / 2} y0={h} h={0.4} rx={2.8} m={m.metal} seg={24} />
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
    const rim = 2.5;
    const depth = Math.max(10, h - 14);
    return (
      <group>
        {/* plinth, the tub's outside, its rolled rim and the inside */}
        <Cyl y0={0} h={6} rx={w / 2 - 14} rz={d / 2 - 10} m={m.metal} />
        <Cyl y0={6} h={h - 6 - rim} rx={w / 2 - 3} rz={d / 2 - 3} top={(w / 2) / (w / 2 - 3)} m={x.glaze} open />
        <Slab outer={{ kind: "ellipse", cx: 0, cz: 0, rx: w / 2 + 0.6, rz: d / 2 + 0.6 }} hole={{ kind: "ellipse", cx: 0, cz: 0, rx: w / 2 - 4, rz: d / 2 - 4 }} y0={h - rim} t={rim} m={x.ceramic} />
        <Bowl rim={h - 0.01} rx={w / 2 - 4} rz={d / 2 - 4} depth={depth} m={x.inner} />
        <Tap x={tapEnd * (w / 2 - 3)} z={0} y={h} h={12} reach={10} dir={tapEnd > 0 ? "left" : "right"} m={m.metal} />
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
      {/* deck round the top, open tub inside */}
      <Slab outer={{ kind: "rect", cx: 0, cz: 0, w, d, r: 1 }} hole={{ kind: "rect", cx: 0, cz: 0, w: innerW, d: innerD, r: 12 }} y0={h - rim} t={rim} m={x.ceramic} />
      <Bx x0={-innerW / 2} x1={innerW / 2} y0={floorY - 1} y1={floorY} z0={-innerD / 2} z1={innerD / 2} m={x.ceramic} r={0.5} />
      <Bx x0={-innerW / 2 - 0.5} x1={-innerW / 2} y0={floorY - 1} y1={h - rim} z0={-innerD / 2} z1={innerD / 2} m={x.ceramic} />
      <Bx x0={innerW / 2} x1={innerW / 2 + 0.5} y0={floorY - 1} y1={h - rim} z0={-innerD / 2} z1={innerD / 2} m={x.ceramic} />
      <Bx x0={-innerW / 2} x1={innerW / 2} y0={floorY - 1} y1={h - rim} z0={-innerD / 2 - 0.5} z1={-innerD / 2} m={x.ceramic} />
      <Bx x0={-innerW / 2} x1={innerW / 2} y0={floorY - 1} y1={h - rim} z0={innerD / 2} z1={innerD / 2 + 0.5} m={x.ceramic} />
      <Cyl x={tapEnd * (innerW / 2 - 8)} z={0} y0={floorY} h={0.15} rx={2.2} m={x.waste} />
      {/* bath panel along the front, end panels in case an end is open */}
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h - rim} z0={d / 2 - 2} z1={d / 2} m={m.main} r={0.3} />
      <Bx x0={-w / 2} x1={-w / 2 + 2} y0={0} y1={h - rim} z0={-d / 2} z1={d / 2 - 2} m={m.main} />
      <Bx x0={w / 2 - 2} x1={w / 2} y0={0} y1={h - rim} z0={-d / 2} z1={d / 2 - 2} m={m.main} />
      <Tap x={tapEnd * (w / 2 - inset / 2 - 1)} z={0} y={h} h={8} reach={9} dir={tapEnd > 0 ? "left" : "right"} m={m.metal} />
      {screen && (
        <group>
          {/* hinged glass screen standing on the rim at the tap end, and a shower on the back wall */}
          <Bx x0={tapEnd > 0 ? w / 2 - 80 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : -w / 2 + 80} y0={h} y1={h + 140} z0={d / 2 - inset / 2 - 0.4} z1={d / 2 - inset / 2 + 0.4} m={x.glass} />
          <Bx x0={tapEnd > 0 ? w / 2 - 3 : -w / 2 + 2} x1={tapEnd > 0 ? w / 2 - 2 : -w / 2 + 3} y0={h} y1={h + 140} z0={d / 2 - inset / 2 - 1} z1={d / 2 - inset / 2 + 1} m={m.metal} />
          <ShowerRiser x={tapEnd * (w / 2 - 30)} z={-d / 2} y0={h + 30} y1={ceilingish} m={m.metal} />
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
        <ShowerRiser x={cx + side * w * 0.35} z={back} y0={95} y1={h - 5} m={m.metal} />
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
        <Bx x0={-w / 2} x1={w / 2} y0={0} y1={tray} z0={back} z1={d / 2} m={x.glaze} r={0.5} />
        <Bx x0={-w / 2 + 6} x1={w / 2 - 6} y0={tray} y1={tray + 0.1} z0={back + 4} z1={back + 7} m={x.waste} />
        <Bx x0={x0} x1={x1} y0={tray} y1={h} z0={d / 2 - 4 - g / 2} z1={d / 2 - 4 + g / 2} m={x.glass} />
        <Bx x0={x0} x1={x1} y0={tray} y1={tray + 2} z0={d / 2 - 5.5} z1={d / 2 - 2.5} m={m.metal} />
        <Bx x0={free - 0.8} x1={free + 0.8} y0={h - 2} y1={h - 0.4} z0={back} z1={d / 2 - 4} m={m.metal} r={0.6} />
        {/* ceiling-style rain head on an arm from the back wall, over the glass end */}
        <Bx x0={(x0 + x1) / 2 - 0.8} x1={(x0 + x1) / 2 + 0.8} y0={h - 1.6} y1={h} z0={back} z1={back + 25} m={m.metal} r={0.6} />
        <Bx x0={(x0 + x1) / 2 - 12} x1={(x0 + x1) / 2 + 12} y0={h - 2.4} y1={h - 1.6} z0={back + 25} z1={back + 49} m={m.metal} r={0.6} />
        <Bx x0={(x0 + x1) / 2 - 8} x1={(x0 + x1) / 2 + 8} y0={105} y1={125} z0={back} z1={back + 3} m={m.metal} r={1} />
      </group>
    );
  }
  // square enclosure: glass front (door) and glass on one side, walls on the others
  const sx = side * (w / 2 - 1);
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={tray} z0={back} z1={d / 2} m={x.glaze} r={0.6} />
      <Cyl x={0} z={0} y0={tray} h={0.15} rx={4.5} m={x.waste} />
      <Bx x0={-w / 2} x1={w / 2} y0={tray} y1={h} z0={d / 2 - 1 - g / 2} z1={d / 2 - 1 + g / 2} m={x.glass} />
      <Bx x0={sx - g / 2} x1={sx + g / 2} y0={tray} y1={h} z0={back} z1={d / 2 - 1} m={x.glass} />
      {/* frame: corner post, wall channels, top rail, handle on the door */}
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={tray} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={-side * (w / 2) - (side > 0 ? 0 : 2)} x1={-side * (w / 2) + (side > 0 ? 2 : 0)} y0={tray} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={tray} y1={h} z0={back} z1={back + 2} m={m.metal} />
      <Bx x0={-w / 2} x1={w / 2} y0={h - 2} y1={h} z0={d / 2 - 2.2} z1={d / 2} m={m.metal} />
      <Bx x0={sx - 1.2} x1={sx + 1.2} y0={h - 2} y1={h} z0={back} z1={d / 2} m={m.metal} />
      <Bx x0={side * 2 - 0.7} x1={side * 2 + 0.7} y0={95} y1={125} z0={d / 2} z1={d / 2 + 4} m={m.metal} r={0.5} />
      <ShowerRiser x={-side * w * 0.15} z={back} y0={95} y1={h - 5} m={m.metal} />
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

export function BathroomModel({ p, m }: { p: FurniturePlacement; m: BathroomMats }) {
  const x = useExtras(p.color);
  const c = p.category as BathroomCategory;
  if (c === "toilet") return <ToiletModel p={p} m={m} x={x} />;
  if (c === "bath") return <BathModel p={p} m={m} x={x} />;
  if (c === "shower") return <ShowerModel p={p} m={m} x={x} />;
  return <Sink p={p} m={m} x={x} />;
}
