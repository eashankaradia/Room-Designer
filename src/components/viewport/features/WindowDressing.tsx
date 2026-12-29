"use client";

import * as React from "react";
import * as THREE from "three";
import type { BayWindowFeature, Room, WallId, WindowDressing, WindowFeature } from "@/lib/types";
import { Box, useStandardMaterial } from "../primitives";
import { mulberry32 } from "@/lib/materials/patterns";
import { surfaceMaterial } from "../surfaceMaterials";
import { CurtainRail, FABRIC_BELOW } from "../CurtainRail";
import { curtainSpan, curtainWidth, hangingOf } from "@/lib/curtains";
import { isBlackout, isSealed } from "@/lib/blackout";
import { drapeAt, drapeRows, drapedBoxes, touching, type DrapedBox, type Hang } from "@/lib/drape";
import { wallLength } from "@/lib/geometry/room";
import { useUIStore } from "@/lib/store/uiStore";
import { useGlide } from "../motion";
import { alcoveOf, SILL_PROUD_CM } from "@/lib/windowAlcove";

/**
 * Curtains and blinds, in the wall's local frame (cm): x along the wall, y up,
 * z out into the room from the wall face. They hang over the opening.
 */
export function WindowDressingMesh({ feature: f, room }: { feature: WindowFeature | BayWindowFeature; room: Room }) {
  const d = useDrawn(f.dressing);
  if (!d || d.kind === "none") return null;
  const x0 = f.offsetCm;
  const x1 = f.offsetCm + f.widthCm;
  const top = f.elevationCm + f.heightCm;
  const sill = f.type === "bayWindow" ? 0 : f.elevationCm;
  const blindSill = f.type === "bayWindow" ? f.elevationCm : sill;
  // curtains hang in front of the wall; a blind or shutters go back into an alcove, against the window
  const set = alcoveOf(f);
  const inside = set >= 10;
  const blindIn = (b: WindowDressing) => (inside ? <group position={[0, 0, -set]}><Blind d={b} x0={x0 + 5} x1={x1 - 5} top={top - 8} sill={blindSill + SILL_PROUD_CM + 0.2} room={room} /></group> : <Blind d={b} x0={x0} x1={x1} top={top} sill={blindSill} room={room} />);
  if (d.kind === "curtains" || d.kind === "sheers")
    return (
      <group>
        <Curtains d={d} wall={f.wall} x0={x0} x1={x1} top={top} sill={sill} room={room} />
        {d.blind && d.blind.kind !== "none" && blindIn(d.blind)}
      </group>
    );
  if (d.kind === "shutters") return <group position={[0, 0, inside ? -set : 0]}><Shutters d={d} x0={x0} x1={x1} top={top} sill={inside ? blindSill + SILL_PROUD_CM + 0.2 : blindSill} /></group>;
  return blindIn(d);
}

const DRAW_SECONDS = 1.6;
/** These are made of more or fewer parts the further they are down, which costs a moment every time: while the day plays they go straight there. */
const STEPPED = new Set(["venetian", "roman"]);

/** Curtains and blinds are drawn over a second or two instead of all at once. */
function useDrawn(d: WindowDressing | undefined): WindowDressing | undefined {
  const live = useUIStore((s) => s.live);
  const steps = !!d && (STEPPED.has(d.kind) || (!!d.blind && STEPPED.has(d.blind.kind)));
  const how = { seconds: DRAW_SECONDS, whole: 100, on: !(live && steps) };
  const main = useGlide(d?.closedPct ?? 0, how);
  const blind = useGlide(d?.blind?.closedPct ?? 0, how);
  return React.useMemo(() => {
    if (!d || (main === d.closedPct && (!d.blind || blind === d.blind.closedPct))) return d;
    return { ...d, closedPct: main, ...(d.blind ? { blind: { ...d.blind, closedPct: blind } } : {}) };
  }, [d, main, blind]);
}

/** Plantation shutters fitted across the opening: hinged panels of louvres that tilt shut. */
function Shutters({ d, x0, x1, top, sill }: { d: WindowDressing; x0: number; x1: number; top: number; sill: number }) {
  const shut = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const mat = useStandardMaterial({ color: d.color, roughness: 0.6 }, d.color);
  const w = x1 - x0;
  const h = Math.max(10, top - sill);
  const panels = Math.max(1, Math.round(w / 45));
  const pw = w / panels;
  const stile = 4.5;
  const rail = 6;
  const pitch = 8.9;
  const z = 2.5;
  // tall shutters get a divider rail half way so each half tilts like the real thing
  const mid = h > 140 ? sill + h / 2 : null;
  const bands: Array<[number, number]> = mid ? [[sill + rail, mid - rail / 2], [mid + rail / 2, top - rail]] : [[sill + rail, top - rail]];
  // open louvres lie flat (seen edge-on), shut ones stand upright and overlap
  const tilt = (Math.PI / 2) * (1 - shut) * 0.92;
  return (
    <group>
      {Array.from({ length: panels }, (_, i) => {
        const a = x0 + i * pw;
        const b = a + pw;
        return (
          <group key={i}>
            <Box x0={a} x1={a + stile} y0={sill} y1={top} z0={z - 1.5} z1={z + 1.5} material={mat} castShadow />
            <Box x0={b - stile} x1={b} y0={sill} y1={top} z0={z - 1.5} z1={z + 1.5} material={mat} castShadow />
            <Box x0={a} x1={b} y0={sill} y1={sill + rail} z0={z - 1.5} z1={z + 1.5} material={mat} castShadow />
            <Box x0={a} x1={b} y0={top - rail} y1={top} z0={z - 1.5} z1={z + 1.5} material={mat} castShadow />
            {mid && <Box x0={a} x1={b} y0={mid - rail / 2} y1={mid + rail / 2} z0={z - 1.5} z1={z + 1.5} material={mat} castShadow />}
            {bands.flatMap(([y0, y1], bi) =>
              Array.from({ length: Math.max(1, Math.floor((y1 - y0) / pitch)) }, (_, j) => (
                <mesh key={`${bi}-${j}`} position={[(a + b) / 2, y0 + pitch / 2 + j * pitch, z]} rotation={[tilt, 0, 0]} material={mat} castShadow receiveShadow>
                  <boxGeometry args={[pw - stile * 2, pitch + 0.6, 0.9]} />
                </mesh>
              )),
            )}
          </group>
        );
      })}
    </group>
  );
}

/**
 * A gathered curtain panel: a strip of fabric folded into soft pleats. The pleats
 * are held evenly at the rail and fall more loosely lower down, no two the same.
 * With `over`, it falls over those things; x is where the panel's middle is on the wall.
 */
export function pleatGeometry(width: number, height: number, folds: number, depth: number, over?: { boxes: DrapedBox[]; hang: Hang; x: number }) {
  const rows = over ? drapeRows(over.boxes, over.hang) : null;
  const g = new THREE.PlaneGeometry(width, height, Math.max(16, Math.round(folds * 12)), rows ? rows.length - 1 : 14);
  const pos = g.attributes.position;
  if (over && rows) {
    const { top, bottom } = over.hang;
    const perRow = pos.count / rows.length;
    for (let i = 0; i < pos.count; i++) {
      const y = rows[Math.floor(i / perRow)];
      pos.setY(i, y - (top + bottom) / 2);
      g.attributes.uv.setY(i, (y - bottom) / (top - bottom));
    }
  }
  const rand = mulberry32(Math.round(folds * 131 + height));
  const own = Array.from({ length: Math.ceil(folds) + 2 }, () => ({ deep: 0.7 + rand() * 0.5, lean: rand() - 0.5, soft: rand() }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // rounding can put the outermost points a hair outside
    const across = Math.min(1, Math.max(0, x / width + 0.5));
    const down = 0.5 - pos.getY(i) / height;
    const loose = Math.sqrt(down);
    const n = across * folds;
    const f = own[Math.floor(n)];
    const next = own[Math.floor(n) + 1];
    const k = n - Math.floor(n);
    const mix = (a: number, b: number) => a + (b - a) * k * k * (3 - 2 * k);
    // the sides of the panel hang straight
    const free = Math.min(1, Math.min(across, 1 - across) * folds);
    const wander = mix(f.lean, next.lean) * loose * free * 1.5;
    const deep = 1 + (mix(f.deep, next.deep) - 1) * (0.25 + 0.75 * loose);
    const t = n * Math.PI * 2 + wander;
    // rounder at the front of a fold than a plain wave
    const wave = Math.sin(t) + 0.16 * Math.sin(2 * t + f.soft) * loose;
    const z = (wave * deep * depth * (0.72 + 0.28 * loose)) / 2;
    const sway = x + Math.cos(t) * depth * 0.09 * loose * free;
    const lie = over ? drapeAt(over.boxes, over.hang, over.x + sway, pos.getY(i) + (over.hang.top + over.hang.bottom) / 2) : null;
    pos.setZ(i, lie ? z * lie.folds + lie.out : z);
    pos.setX(i, sway);
  }
  g.computeVertexNormals();
  return g;
}

/** The end of a curtain that wraps round to the wall: flat fabric from the wall out to the curtain's edge at x, bending with it. */
function returnGeometry(x: number, hang: Hang, over: DrapedBox[]) {
  const rows = drapeRows(over, hang);
  const g = new THREE.PlaneGeometry(1, 1, 1, rows.length - 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = rows[Math.floor(i / 2)];
    // a little past the edge, so no gap shows between the two
    pos.setXYZ(i, x, y, i % 2 ? hang.z + drapeAt(over, hang, x, y).out + 0.6 : 0);
  }
  g.computeVertexNormals();
  return g;
}

/** The white lining on the window side of blackout curtains. */
const LINING = "#f1eee7";
/** How far behind the fabric it is (cm). */
const LINING_BEHIND = 0.4;

/** The most a fold reaches from the middle of the fabric, as a share of the pleats' depth. */
const FOLD_REACH = 0.68;

function Curtains({ d, wall, x0, x1, top, sill, room }: { d: WindowDressing; wall: WallId; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const sheer = d.kind === "sheers";
  const blackout = isBlackout(d);
  const sealed = isSealed(d);
  const hanging = hangingOf(d);
  const wallCm = wallLength(room, wall);
  const railY = hanging === "track" ? Math.min(room.ceilingHeightCm - 1.5, top + 8) : Math.min(room.ceilingHeightCm - 4, top + 12);
  const z = 9;
  const span = curtainSpan(d, { offsetCm: x0, widthCm: x1 - x0, wallCm });
  const closed = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const panelW = curtainWidth(d, span.widthCm);
  const bottom = d.length === "floor" ? 1 : d.length === "belowSill" ? Math.max(1, sill - 15) : Math.max(1, sill - 1);
  const drop = Math.max(10, railY - FABRIC_BELOW[hanging] - bottom);
  // the same folds however far they are drawn, closer and deeper when the fabric is bunched up
  // blackout fabric is heavier, and falls in fewer, fuller folds
  const folds = Math.max(3, Math.round(span.widthCm / 2 / (blackout ? 13 : 11)));
  const depth = (sheer ? 3 : blackout ? 7 : 6) * (1.3 - 0.5 * closed);
  const fabric = React.useMemo(() => {
    if (sheer) return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const m = surfaceMaterial(d.color, "linen", { roughness: 0.95 });
    m.side = THREE.DoubleSide;
    return m;
  }, [d.color, sheer]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const fabricTop = bottom + drop;
  const left = span.x0 + panelW / 2;
  const right = span.x1 - panelW / 2;
  // as text, so moving something elsewhere in the room doesn't make the fabric again
  const boxes = JSON.stringify(drapedBoxes(room, wall, fabricTop));
  const geos = React.useMemo(() => {
    const hang: Hang = { z, foldCm: depth * FOLD_REACH, top: fabricTop, bottom };
    const over = touching(JSON.parse(boxes) as DrapedBox[], hang);
    // the two sides are the same shape unless something is in the way
    if (!over.length) return [pleatGeometry(panelW, drop, folds, depth)];
    return [left, right].map((x) => pleatGeometry(panelW, drop, folds, depth, { boxes: over, hang, x }));
  }, [boxes, panelW, drop, folds, depth, fabricTop, bottom, left, right]);
  React.useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const returns = React.useMemo(() => {
    if (!sealed) return [];
    const hang: Hang = { z, foldCm: depth * FOLD_REACH, top: fabricTop, bottom };
    const over = touching(JSON.parse(boxes) as DrapedBox[], hang);
    return [span.x0, span.x1].map((x) => returnGeometry(x, hang, over));
  }, [sealed, boxes, depth, fabricTop, bottom, span.x0, span.x1]);
  React.useEffect(() => () => returns.forEach((g) => g.dispose()), [returns]);
  const lining = useStandardMaterial({ color: LINING, roughness: 0.95, side: THREE.DoubleSide }, "lining");
  // a pole is metal, a track is painted
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.35, metalness: hanging === "track" ? 0.05 : 0.6 }, `${hanging} ${d.hardwareColor}`);
  const y = bottom + drop / 2;
  return (
    <group>
      <CurtainRail
        hanging={hanging}
        x0={span.x0}
        x1={span.x1}
        y={railY}
        z={z}
        min={0}
        max={wallCm}
        panels={[span.x0, span.x1 - panelW]}
        panelW={panelW}
        folds={folds}
        material={hw}
      />
      {[left, right].map((x, i) => (
        <mesh key={i} geometry={geos[i] ?? geos[0]} material={fabric} position={[x, y, z]} castShadow={!sheer} receiveShadow />
      ))}
      {blackout && [left, right].map((x, i) => <mesh key={`l${i}`} geometry={geos[i] ?? geos[0]} material={lining} position={[x, y, z - LINING_BEHIND]} receiveShadow />)}
      {returns.map((g, i) => <mesh key={`r${i}`} geometry={g} material={fabric} castShadow receiveShadow />)}
    </group>
  );
}

function Blind({ d, x0, x1, top, sill, room }: { d: WindowDressing; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const lowered = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const railY = Math.min(room.ceilingHeightCm - 2, top + 6);
  const bx0 = x0 - 4;
  const bx1 = x1 + 4;
  const fullDrop = Math.max(5, railY - sill);
  const drop = fullDrop * lowered;
  const z = 4;
  const smooth = isBlackout(d) && d.kind !== "roman";
  const fabric = React.useMemo(() => {
    // coated blackout fabric is smooth; a blackout roman blind has its lining behind an ordinary one
    const m = d.kind === "venetian" || smooth ? new THREE.MeshStandardMaterial({ color: d.color, roughness: smooth ? 0.75 : 0.55 }) : surfaceMaterial(d.color, "linen", { roughness: 0.95 });
    m.side = THREE.DoubleSide;
    return m;
  }, [d.color, d.kind, smooth]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.4, metalness: 0.4 }, d.hardwareColor);

  const channels = isSealed(d) && <Channels x0={bx0} x1={bx1} top={railY} sill={sill} z={z} material={hw} />;

  if (d.kind === "roller") {
    return (
      <group>
        {channels}
        <mesh position={[(bx0 + bx1) / 2, railY - 3, z]} rotation={[0, 0, Math.PI / 2]} material={hw} castShadow>
          <cylinderGeometry args={[3, 3, bx1 - bx0, 16]} />
        </mesh>
        {drop > 0.5 && <Box x0={bx0 + 1} x1={bx1 - 1} y0={railY - 3 - drop} y1={railY - 3} z0={z + 2.6} z1={z + 3} material={fabric} />}
        <Box x0={bx0 + 1} x1={bx1 - 1} y0={railY - 4.5 - drop} y1={railY - 3 - drop} z0={z + 2} z1={z + 3.6} material={hw} />
      </group>
    );
  }
  if (d.kind === "roman") {
    // the raised fabric folds into soft pleats at the bottom of the blind
    const stackH = Math.max(12, (fullDrop - drop) * 0.12 + 10);
    const folds = Math.max(2, Math.round(stackH / 6));
    const flatBottom = railY - Math.max(drop, stackH);
    return (
      <group>
        <Box x0={bx0} x1={bx1} y0={railY - 2} y1={railY + 2} z0={0} z1={z + 2} material={hw} castShadow={false} />
        <Box x0={bx0 + 1} x1={bx1 - 1} y0={flatBottom} y1={railY - 2} z0={z} z1={z + 0.6} material={fabric} />
        {Array.from({ length: folds }, (_, i) => (
          <mesh key={i} position={[(bx0 + bx1) / 2, flatBottom + 3 + i * 5.5 - (drop > stackH ? 0 : 0), z + 2]} rotation={[0, 0, Math.PI / 2]} material={fabric} castShadow>
            <cylinderGeometry args={[3, 3, bx1 - bx0 - 2, 12, 1, false]} />
          </mesh>
        ))}
      </group>
    );
  }
  if (d.kind === "vertical") {
    // 89 mm vanes hanging from the rail, drawn across from the left; open vanes turn edge-on
    const vane = 8.9;
    const width = bx1 - bx0;
    const covered = Math.max(vane * 1.5, width * lowered);
    const n = Math.max(2, Math.round(width / (vane * 0.9)));
    const pitch = n > 1 ? (covered - vane) / (n - 1) : 0;
    const bottom = Math.max(sill, 1);
    const height = Math.max(5, railY - 3 - bottom);
    const yaw = lowered >= 0.98 ? 0.25 : lowered > 0.1 ? 0.5 : 1.35;
    return (
      <group>
        <Box x0={bx0} x1={bx1} y0={railY - 3} y1={railY + 1} z0={z - 1} z1={z + 4} material={hw} castShadow={false} />
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} position={[bx0 + vane / 2 + i * pitch, bottom + height / 2, z + 1.5]} rotation={[0, yaw, 0]} material={fabric} castShadow receiveShadow>
            <boxGeometry args={[vane, height, 0.2]} />
          </mesh>
        ))}
      </group>
    );
  }
  if (d.kind === "pleated") {
    return (
      <group>
        {channels}
        <Pleated d={d} fabric={fabric} hw={hw} bx0={bx0} bx1={bx1} railY={railY} drop={drop} z={z} />
      </group>
    );
  }
  // venetian: 25 mm slats with 22 mm spacing; raised slats stack under the headrail
  const pitch = 2.2;
  const slats = Math.max(0, Math.floor(drop / pitch));
  const stackCount = Math.max(6, Math.round((fullDrop / pitch - slats) * 0.18));
  const tilt = 0.25;
  return (
    <group>
      <Box x0={bx0} x1={bx1} y0={railY - 3} y1={railY + 1} z0={z - 1} z1={z + 3} material={hw} castShadow={false} />
      {Array.from({ length: stackCount }, (_, i) => (
        <Box key={`s${i}`} x0={bx0 + 0.5} x1={bx1 - 0.5} y0={railY - 3.4 - i * 0.35} y1={railY - 3.2 - i * 0.35} z0={z - 0.5} z1={z + 2.5} material={fabric} castShadow={false} />
      ))}
      {Array.from({ length: slats }, (_, i) => (
        <mesh key={i} position={[(bx0 + bx1) / 2, railY - 3.4 - stackCount * 0.35 - (i + 1) * pitch, z + 1]} rotation={[tilt, 0, 0]} material={fabric} castShadow receiveShadow>
          <boxGeometry args={[bx1 - bx0 - 1, 0.15, 2.5]} />
        </mesh>
      ))}
    </group>
  );
}

/** What closes off the edges of a blackout blind: a channel down each side that its fabric runs in, and a box round the top. */
function Channels({ x0, x1, top, sill, z, material }: { x0: number; x1: number; top: number; sill: number; z: number; material: THREE.Material }) {
  const front = z + 5;
  const under = top - 7.5;
  return (
    <group>
      <Box x0={x0 - 1} x1={x1 + 1} y0={under} y1={top + 1.5} z0={0} z1={front} material={material} />
      <Box x0={x0 - 1} x1={x0 + 2.5} y0={sill} y1={under} z0={0} z1={front - 0.5} material={material} />
      <Box x0={x1 - 2.5} x1={x1 + 1} y0={sill} y1={under} z0={0} z1={front - 0.5} material={material} />
    </group>
  );
}

/** A pleated (concertina) blind: crisp 2 cm folds that bunch up at the top when raised. */
function Pleated({ fabric, hw, bx0, bx1, railY, drop, z }: { d: WindowDressing; fabric: THREE.Material; hw: THREE.Material; bx0: number; bx1: number; railY: number; drop: number; z: number }) {
  const geo = React.useMemo(() => {
    const h = Math.max(1, drop);
    const folds = Math.max(1, Math.round(h / 2));
    const g = new THREE.PlaneGeometry(bx1 - bx0 - 2, h, 1, folds * 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const row = Math.round(((pos.getY(i) + h / 2) / h) * folds * 2);
      pos.setZ(i, row % 2 ? 0.9 : 0);
    }
    g.computeVertexNormals();
    return g;
  }, [bx0, bx1, drop]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group>
      <Box x0={bx0} x1={bx1} y0={railY - 3} y1={railY + 1} z0={z - 1} z1={z + 3} material={hw} castShadow={false} />
      {drop > 1 && <mesh geometry={geo} material={fabric} position={[(bx0 + bx1) / 2, railY - 3 - drop / 2, z + 1]} castShadow receiveShadow />}
      <Box x0={bx0 + 0.5} x1={bx1 - 0.5} y0={railY - 5 - drop} y1={railY - 3 - drop} z0={z} z1={z + 2.5} material={hw} />
    </group>
  );
}
