"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DoorFeature, GarageDoorLook } from "@/lib/types";
import { rollerSlats, sectionPlaces, trackRadius, upAndOverPlace } from "@/lib/garageDoor";
import { Box, useStandardMaterial } from "../primitives";
import { useHouseRoom } from "../houseContext";
import { touchShadows } from "../redraw";
import type { FeatureProps } from "./Features";
import { doorNow, sendDoor } from "./garageMotion";

const LINING = 2;
const SECTIONS = 5;
const LEAF_T = 4;
const frosted = new THREE.MeshStandardMaterial({ color: "#dfe8ea", roughness: 0.35, metalness: 0 });

/**
 * A garage door in its wall's frame (cm). It hangs on the garage side of the
 * wall and goes up and back into the garage: seen from the driveway that is
 * away from you, so the way it goes follows the door's `swing`.
 */
export function GarageDoorMesh({ feature: f, room, mats }: FeatureProps<DoorFeature>) {
  const t = room.wallThicknessCm;
  const { opens, look, windows } = f.garage!;
  const leafMat = useStandardMaterial({ color: f.color, roughness: 0.5, metalness: 0.05, vertexColors: opens !== "roller", side: opens === "roller" ? THREE.DoubleSide : THREE.FrontSide }, `${f.color}:${opens}`);
  const inside = f.swing === "inward";
  const into = inside ? 1 : -1;
  const base = inside ? 0 : -t;
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const w = f.widthCm - 2 * LINING;
  const h = f.heightCm - LINING;
  const headroom = room.ceilingHeightCm - f.heightCm;
  // drawn by the garage when both sides are drawn at once
  const drawLeaf = !(useHouseRoom() && f.sharedId && !inside);

  const key = f.sharedId ?? f.id;
  const target = Math.min(1, Math.max(0, f.openAngleDeg / 90));
  React.useLayoutEffect(() => sendDoor(key, target), [key, target]);
  const panels = React.useRef<Array<THREE.Group | null>>([]);
  const curtain = React.useRef<THREE.Mesh>(null);
  const last = React.useRef(-1);

  const sectionH = h / SECTIONS;
  const sections = React.useMemo(() => (opens === "roller" ? [] : Array.from({ length: SECTIONS }, (_, i) => sectionGeometry(w, sectionH, look, into, !!windows && i === SECTIONS - 2, opens === "sectional" ? 1 : 0))), [opens, w, sectionH, look, into, windows]);
  const slats = React.useMemo(() => (opens === "roller" ? curtainGeometry(w, h) : null), [opens, w, h]);
  React.useEffect(() => () => sections.forEach((s) => s.forEach((g) => g.dispose())), [sections]);
  React.useEffect(() => () => slats?.geometry.dispose(), [slats]);
  React.useLayoutEffect(() => void (last.current = -1), [sections, slats, base, headroom]);

  useFrame(({ invalidate }) => {
    const { open, moving } = doorNow(key, target);
    if (moving) invalidate();
    if (open === last.current) return;
    if (last.current >= 0) touchShadows();
    last.current = open;
    if (opens === "roller") {
      const m = curtain.current;
      if (!m || !slats) return;
      m.position.y = open * h;
      const n = rollerSlats(h, open);
      m.visible = n > 0;
      m.geometry.setDrawRange(0, n * slats.perSlat);
      return;
    }
    const places = opens === "sectional" ? sectionPlaces(h, SECTIONS, trackRadius(headroom), open) : null;
    const tip = upAndOverPlace(h, open);
    for (let i = 0; i < SECTIONS; i++) {
      const g = panels.current[i];
      if (!g) continue;
      // each section's middle and lean; a one-piece door is its sections in one plane
      const s = (i + 0.5) * sectionH;
      const p = places?.[i] ?? { y: tip.y + Math.cos(tip.lean) * s, z: tip.z + Math.sin(tip.lean) * s, lean: tip.lean };
      g.position.set(0, p.y, into * (p.z + (LEAF_T / 2) * Math.cos(p.lean)));
      g.rotation.x = into * p.lean;
    }
  });

  const y = room.ceilingHeightCm;
  const track = f.heightCm + Math.min(trackRadius(headroom), Math.max(0, headroom - 3));
  return (
    <group>
      {/* the floor through the wall, and the lining of the opening */}
      <Box x0={x0} x1={x1} y0={-2} y1={0.3} z0={-t} z1={0} material={mats.stone} castShadow={false} />
      <Box x0={x0} x1={x0 + LINING} y0={0} y1={f.heightCm} z0={-t} z1={0} material={mats.skirting} />
      <Box x0={x1 - LINING} x1={x1} y0={0} y1={f.heightCm} z0={-t} z1={0} material={mats.skirting} />
      <Box x0={x0} x1={x1} y0={h} y1={f.heightCm} z0={-t} z1={0} material={mats.skirting} />
      {drawLeaf && (
        <group position={[(x0 + x1) / 2, 0, base]}>
          {sections.map(([body, glass], i) => (
            <group key={i} ref={(g) => { panels.current[i] = g; }}>
              <mesh geometry={body} material={leafMat} castShadow receiveShadow />
              {glass && <mesh geometry={glass} material={frosted} receiveShadow />}
              {i === 1 && (
                <mesh position={[0, -sectionH * 0.3, -into * (LEAF_T / 2 + 2.6)]} material={mats.metal} castShadow>
                  <boxGeometry args={[16, 2.4, 2]} />
                </mesh>
              )}
            </group>
          ))}
          {slats && <mesh ref={curtain} geometry={slats.geometry} material={leafMat} position={[0, 0, into * 3]} castShadow receiveShadow />}
        </group>
      )}
      {/* what holds it up, on the garage side */}
      {inside && opens === "roller" && (
        <>
          <Box x0={x0 - 6} x1={x1 + 6} y0={h - 1} y1={Math.min(y - 1, h + 30)} z0={0.2} z1={30} material={leafMat} />
          {[x0 - 5, x1 - LINING].map((x) => <Box key={x} x0={x} x1={x + 7} y0={0} y1={h} z0={0} z1={7} material={mats.metal} />)}
        </>
      )}
      {inside && opens !== "roller" &&
        [x0 - 4, x1].map((x) => (
          <React.Fragment key={x}>
            <Box x0={x} x1={x + 4} y0={0} y1={opens === "sectional" ? f.heightCm : h} z0={0} z1={6} material={mats.metal} />
            <Box x0={x} x1={x + 4} y0={(opens === "sectional" ? track : h) - 3} y1={(opens === "sectional" ? track : h) + 2} z0={opens === "sectional" ? 14 : 0} z1={h + 20} material={mats.metal} />
          </React.Fragment>
        ))}
    </group>
  );
}

/** A box in a shade of the door's colour. `faces`: every side is lit like its front, for mouldings too thin for the sun's shadows to find their edges. */
function box(w: number, h: number, d: number, x: number, y: number, z: number, shade = 1, faces = 0) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const n = g.attributes.position.count;
  g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
  if (faces) for (let i = 0; i < n; i++) g.attributes.normal.setXYZ(i, 0, 0, faces);
  return g;
}

/** One section of a door, centred on the origin with its patterned face away from the garage; and its panes, if it has any. */
function sectionGeometry(w: number, h: number, look: GarageDoorLook, into: number, windows: boolean, joint: number): THREE.BufferGeometry[] {
  const out = -into;
  const face = out * (LEAF_T / 2);
  // the slab shows as the shadow line in the grooves between what stands on it
  const parts = [box(w, h, LEAF_T, 0, 0, 0, 0.55)];
  const raise = (cx: number, cy: number, pw: number, ph: number, d = 0.9, shade = 1) => parts.push(box(pw, ph, d, cx, cy, face + (out * d) / 2, shade, out));
  const cells = Math.max(2, Math.round(w / 58));
  const cw = w / cells;
  // the back is plain
  parts.push(box(w, h - 1, 0.4, 0, 0, -face - out * 0.2, 1, into));
  if (windows) {
    raise(0, 0, w, h - joint, 0.5);
    const panes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < cells; i++) {
      const cx = -w / 2 + (i + 0.5) * cw;
      panes.push(box(cw - 18, h - 18, LEAF_T + 1.4, cx, 0, 0));
      for (const s of [-1, 1]) {
        raise(cx, s * (h / 2 - 7.5), cw - 14, 2.4, 1.2, 0.82);
        raise(cx + s * (cw / 2 - 8), 0, 2.4, h - 15, 1.2, 0.82);
      }
    }
    return [merge(parts), merge(panes)];
  }
  if (look === "ribbed") {
    const rows = Math.max(2, Math.round(h / 11));
    for (let i = 0; i < rows; i++) raise(0, -h / 2 + ((i + 0.5) * h) / rows, w, h / rows - 1.3);
  } else if (look === "boarded") {
    const n = Math.max(4, Math.round(w / 12));
    for (let i = 0; i < n; i++) raise(-w / 2 + ((i + 0.5) * w) / n, 0, w / n - 1.2, h - joint);
  } else if (look === "georgian") {
    raise(0, 0, w, h - joint, 0.5);
    for (let i = 0; i < cells; i++) {
      const cx = -w / 2 + (i + 0.5) * cw;
      raise(cx, 0, cw - 14, h - 13, 0.9, 0.72);
      raise(cx, 0, cw - 16, h - 15, 1.4, 0.9);
      raise(cx, 0, cw - 23, h - 22, 1.9);
    }
  } else raise(0, 0, w, h - joint);
  return [merge(parts)];
}

function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

/** A roller curtain: rounded slats from the floor up, in order, so the ones already rolled up can be left out. */
function curtainGeometry(w: number, h: number) {
  const n = Math.round(h / 7.7);
  const pitch = h / n;
  const steps = 5;
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < steps; k++) {
      const a = [k / steps, (k + 1) / steps].map((v) => ({ y: (i + v) * pitch, z: Math.sin(v * Math.PI) * 1.4, slope: Math.cos(v * Math.PI) }));
      const quad = [[-w / 2, a[0]], [w / 2, a[0]], [w / 2, a[1]], [-w / 2, a[0]], [w / 2, a[1]], [-w / 2, a[1]]] as const;
      for (const [x, p] of quad) {
        pos.push(x, p.y, p.z);
        const len = Math.hypot(p.slope * 0.6, 1);
        nor.push(0, (-p.slope * 0.6) / len, 1 / len);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return { geometry, perSlat: steps * 6 };
}
