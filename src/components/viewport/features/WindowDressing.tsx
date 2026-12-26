"use client";

import * as React from "react";
import * as THREE from "three";
import type { BayWindowFeature, Room, WallId, WindowDressing, WindowFeature } from "@/lib/types";
import { Box, useStandardMaterial } from "../primitives";
import { surfaceMaterial } from "../surfaceMaterials";
import { CurtainRail, FABRIC_BELOW } from "../CurtainRail";
import { curtainSpan, curtainWidth, hangingOf } from "@/lib/curtains";
import { wallLength } from "@/lib/geometry/room";
import { useThree } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";
import { touchShadows } from "../redraw";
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

const DRAW_MS = 1800;
const DRAW_STEPS = 16;
/** These are made of more or fewer parts the further they are down, which costs a moment every time: straight there. */
const STEPPED = new Set(["venetian", "roman"]);

/** While the day plays, curtains and blinds are drawn over a couple of seconds instead of all at once. */
function useDrawn(d: WindowDressing | undefined): WindowDressing | undefined {
  const live = useUIStore((s) => s.live);
  const get = useThree((s) => s.get);
  const to = d?.closedPct ?? 0;
  const [now, setNow] = React.useState(to);
  const shown = React.useRef(to);
  const eased = live && !!d && !STEPPED.has(d.kind) && !(d.blind && STEPPED.has(d.blind.kind));
  React.useEffect(() => {
    const show = (pct: number) => {
      shown.current = pct;
      setNow(pct);
      touchShadows();
      get().invalidate();
    };
    const from = shown.current;
    if (from === to) return;
    if (!eased) return show(to);
    let step = 0;
    const id = setInterval(() => {
      step += 1;
      const k = step / DRAW_STEPS;
      show(step === DRAW_STEPS ? to : from + (to - from) * k * k * (3 - 2 * k));
      if (step === DRAW_STEPS) clearInterval(id);
    }, DRAW_MS / DRAW_STEPS);
    return () => clearInterval(id);
  }, [to, eased, get]);
  return React.useMemo(() => {
    const pct = eased ? now : to;
    if (!d || pct === d.closedPct) return d;
    return { ...d, closedPct: pct, ...(d.blind ? { blind: { ...d.blind, closedPct: pct } } : {}) };
  }, [d, eased, now, to]);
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

/** A gathered curtain panel: a strip of fabric folded into soft pleats. */
function pleatGeometry(width: number, height: number, folds: number, depth: number) {
  const seg = Math.max(8, Math.round(folds * 6));
  const g = new THREE.PlaneGeometry(width, height, seg, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = (x / width + 0.5) * folds * Math.PI * 2;
    pos.setZ(i, (Math.sin(t) * depth) / 2);
  }
  g.computeVertexNormals();
  return g;
}

function Curtains({ d, wall, x0, x1, top, sill, room }: { d: WindowDressing; wall: WallId; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const sheer = d.kind === "sheers";
  const hanging = hangingOf(d);
  const wallCm = wallLength(room, wall);
  const railY = hanging === "track" ? Math.min(room.ceilingHeightCm - 1.5, top + 8) : Math.min(room.ceilingHeightCm - 4, top + 12);
  const z = 9;
  const span = curtainSpan(d, { offsetCm: x0, widthCm: x1 - x0, wallCm });
  const closed = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const panelW = curtainWidth(d, span.widthCm);
  const bottom = d.length === "floor" ? 1 : d.length === "belowSill" ? Math.max(1, sill - 15) : Math.max(1, sill - 1);
  const drop = Math.max(10, railY - FABRIC_BELOW[hanging] - bottom);
  // more, deeper folds when the fabric is bunched up
  const folds = Math.max(3, Math.round((panelW / 11) * (1.6 - 0.6 * closed)));
  const depth = (sheer ? 3 : 6) * (1.3 - 0.5 * closed);
  const fabric = React.useMemo(() => {
    if (sheer) return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const m = surfaceMaterial(d.color, "linen", { roughness: 0.95 });
    m.side = THREE.DoubleSide;
    return m;
  }, [d.color, sheer]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const geo = React.useMemo(() => pleatGeometry(panelW, drop, folds, depth), [panelW, drop, folds, depth]);
  React.useEffect(() => () => geo.dispose(), [geo]);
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
      <mesh geometry={geo} material={fabric} position={[span.x0 + panelW / 2, y, z]} castShadow={!sheer} receiveShadow />
      <mesh geometry={geo} material={fabric} position={[span.x1 - panelW / 2, y, z]} castShadow={!sheer} receiveShadow />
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
  const fabric = React.useMemo(() => {
    const m = d.kind === "venetian" ? new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.55 }) : surfaceMaterial(d.color, "linen", { roughness: 0.95 });
    m.side = THREE.DoubleSide;
    return m;
  }, [d.color, d.kind]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.4, metalness: 0.4 }, d.hardwareColor);

  if (d.kind === "roller") {
    return (
      <group>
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
    return <Pleated d={d} fabric={fabric} hw={hw} bx0={bx0} bx1={bx1} railY={railY} drop={drop} z={z} />;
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
