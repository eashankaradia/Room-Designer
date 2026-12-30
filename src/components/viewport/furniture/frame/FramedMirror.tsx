"use client";

import * as React from "react";
import type * as THREE from "three";
import { cornerCm, frameCm, frameDef, hasJoints } from "@/lib/furniture/frames";
import { mirrorShape } from "@/lib/furniture/mirrorShape";
import type { FurniturePlacement } from "@/lib/types";
import { MirrorGlass } from "../MirrorGlass";
import { Board, Frame, GlassBevel } from "./Frame";

/** How far MirrorGlass stands its glass in front of where it is put, cm. */
const PROUD = 0.3;

/** A mirror in its frame, d cm deep, standing on y = 0 and centred on z. */
export function FramedMirror({ p, d, m }: { p: FurniturePlacement; d: number; m: { main: THREE.Material } }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const design = p.params.frameDesign;
  const shape = design === "sunburst" ? "round" : mirrorShape(p);
  const f = frameCm(p);
  const back = -d / 2;
  const inner = back + d * frameDef(design).height({ u: 1, s: 0, f: Math.max(f, 0.1), repeat: 1, corners: true });
  // the glass is held just behind the inside edge of the frame; without one it stands on its backing
  const glass = f > 0 ? inner - Math.min(0.5, (inner - back) * 0.35) : d / 2 + PROUD;
  // a pebble's glass is cut a little big, out of sight under the frame
  const rim = 2 * f * (shape === "organic" ? 0.6 : 1);
  const gw = w - rim;
  const gh = h - rim;
  const radius = shape === "rect" ? cornerCm(p) : 0;
  const inside = Math.max(0, radius - f);
  return (
    <group position={[0, h / 2, 0]}>
      <Board shape={shape} w={f > 0 ? gw + 0.2 : w - 1} h={f > 0 ? gh + 0.2 : h - 1} z0={back} z1={Math.max(back + 0.1, glass - 0.36)} radius={f > 0 ? inside : Math.max(0, radius - 0.5)} m={m.main} />
      {f > 0 && <Frame design={design} shape={shape} w={w} h={h} f={f} back={back} front={d / 2} glass={glass} m={m.main} radius={radius} joint={hasJoints(p) ? p.params.frameJoint : undefined} />}
      <group position={[0, 0, glass - PROUD]}>
        <MirrorGlass w={gw} h={gh} shape={shape} radius={inside} />
      </group>
      {p.params.bevelledGlass && (
        <group position={[0, 0, glass]}>
          <GlassBevel shape={shape} w={gw} h={gh} radius={inside} />
        </group>
      )}
    </group>
  );
}
