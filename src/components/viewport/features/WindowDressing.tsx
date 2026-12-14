"use client";

import * as React from "react";
import * as THREE from "three";
import type { BayWindowFeature, Room, WindowDressing, WindowFeature } from "@/lib/types";
import { Box, useStandardMaterial } from "../primitives";
import { surfaceMaterial } from "../surfaceMaterials";

/**
 * Curtains and blinds, in the wall's local frame (cm): x along the wall, y up,
 * z out into the room from the wall face. They hang over the opening.
 */
export function WindowDressingMesh({ feature: f, room }: { feature: WindowFeature | BayWindowFeature; room: Room }) {
  const d = f.dressing;
  if (!d || d.kind === "none") return null;
  const x0 = f.offsetCm;
  const x1 = f.offsetCm + f.widthCm;
  const top = f.elevationCm + f.heightCm;
  const sill = f.type === "bayWindow" ? 0 : f.elevationCm;
  if (d.kind === "curtains" || d.kind === "sheers") return <Curtains d={d} x0={x0} x1={x1} top={top} sill={sill} room={room} />;
  return <Blind d={d} x0={x0} x1={x1} top={top} sill={f.type === "bayWindow" ? f.elevationCm : sill} room={room} />;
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

function Curtains({ d, x0, x1, top, sill, room }: { d: WindowDressing; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const sheer = d.kind === "sheers";
  const poleY = Math.min(room.ceilingHeightCm - 4, top + 12);
  const z = 9;
  const span0 = x0 - d.extendCm;
  const span1 = x1 + d.extendCm;
  const half = (span1 - span0) / 2;
  const closed = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const stack = Math.max(14, (span1 - span0) * 0.16);
  const panelW = stack + (half - stack) * closed;
  const bottom = d.length === "floor" ? 1 : d.length === "belowSill" ? Math.max(1, sill - 15) : Math.max(1, sill - 1);
  const drop = Math.max(10, poleY - 3 - bottom);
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
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.35, metalness: 0.6 }, d.hardwareColor);
  const y = bottom + drop / 2;
  return (
    <group>
      <mesh position={[(span0 + span1) / 2, poleY, z]} rotation={[0, 0, Math.PI / 2]} material={hw} castShadow>
        <cylinderGeometry args={[1.4, 1.4, span1 - span0 + 12, 12]} />
      </mesh>
      {[span0 - 6, span1 + 6].map((x) => (
        <mesh key={x} position={[x, poleY, z]} material={hw}>
          <sphereGeometry args={[2.4, 12, 10]} />
        </mesh>
      ))}
      {[span0 - 1, span1 + 1].map((x) => (
        <Box key={`b${x}`} x0={x - 0.8} x1={x + 0.8} y0={poleY - 1} y1={poleY + 1} z0={0} z1={z} material={hw} castShadow={false} />
      ))}
      <mesh geometry={geo} material={fabric} position={[span0 + panelW / 2, y, z]} castShadow={!sheer} receiveShadow />
      <mesh geometry={geo} material={fabric} position={[span1 - panelW / 2, y, z]} castShadow={!sheer} receiveShadow />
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
