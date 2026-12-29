"use client";

import * as React from "react";
import type * as THREE from "three";
import { frameCm, frameDef } from "@/lib/furniture/frames";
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
  const gw = w - 2 * f;
  const gh = h - 2 * f;
  return (
    <group position={[0, h / 2, 0]}>
      <Board shape={shape} w={f > 0 ? gw + 0.2 : w - 1} h={f > 0 ? gh + 0.2 : h - 1} z0={back} z1={Math.max(back + 0.1, glass - 0.36)} m={m.main} />
      {f > 0 && <Frame design={design} shape={shape} w={w} h={h} f={f} back={back} front={d / 2} glass={glass} m={m.main} />}
      <group position={[0, 0, glass - PROUD]}>
        <MirrorGlass w={gw} h={gh} shape={shape} />
      </group>
      {p.params.bevelledGlass && (
        <group position={[0, 0, glass]}>
          <GlassBevel shape={shape} w={gw} h={gh} />
        </group>
      )}
    </group>
  );
}
