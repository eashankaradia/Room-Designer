"use client";

import * as React from "react";
import * as THREE from "three";
import type { Room, WallId } from "@/lib/types";
import { FAR_PAVEMENT_CM, KERB_CM, KERB_WIDTH_CM, kerbDrop, streetOf, sunkFrom, type StreetRun } from "@/lib/garden/street";
import { wallFrame } from "@/lib/geometry/room";
import { mulberry32 } from "@/lib/materials/patterns";
import { clickHandler } from "../primitives";
import { groundMaterial } from "./groundMaterial";

/** Just under the plot's own ground, so a fence along the edge stands on the plot. */
const PAVE_Y = -0.3;

const kerbMaterial = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.9, metalness: 0 });
const paintMaterial = new THREE.MeshStandardMaterial({ color: "#e4e2da", roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const drainMaterial = new THREE.MeshStandardMaterial({ color: "#2b2c2d", roughness: 0.7, metalness: 0.4 });

/** The road and pavement past a front garden or driveway, drawn in the frame of the side they run past (cm). */
export function StreetModel({ room, rooms, whole, beyond, onSelect }: { room: Room; rooms: Room[]; whole: boolean; beyond: number; onSelect: (side: WallId) => void }) {
  const run = React.useMemo(() => streetOf(room, rooms, beyond), [room, rooms, beyond]);
  const id = JSON.stringify(run);
  const parts = React.useMemo(() => (run ? build(run) : null), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => {
    if (parts) Object.values(parts).forEach((g) => g.dispose());
  }, [parts]);
  // with the whole house drawn, neighbouring places share one street
  if (!run || !parts || (whole && run.leader !== room.id)) return null;
  const f = wallFrame(room, run.side);
  return (
    <group name="street" position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]} onClick={clickHandler(() => onSelect(run.side))}>
      <mesh geometry={parts.pavement} material={groundMaterial("pavement")} receiveShadow />
      <mesh geometry={parts.road} material={groundMaterial("tarmac")} receiveShadow />
      <mesh geometry={parts.kerbs} material={kerbMaterial} receiveShadow />
      <mesh geometry={parts.paint} material={paintMaterial} receiveShadow />
      <mesh geometry={parts.drains} material={drainMaterial} receiveShadow />
    </group>
  );
}

type P3 = [number, number, number];

/** Four-cornered faces gathered into one geometry, with uv in cm. */
class Faces {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  /** Corners anticlockwise as seen from the front. */
  quad(a: P3, b: P3, c: P3, d: P3, shade = 1, color?: THREE.Color) {
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(...p);
      this.uv.push(p[0], -p[2]);
      if (color) this.col.push(color.r * shade, color.g * shade, color.b * shade);
    }
  }
  /** A flat rectangle facing up; `out` runs away from the plot (towards -z). */
  flat(u0: number, u1: number, out0: number, out1: number, y: number) {
    this.quad([u0, y, -out0], [u1, y, -out0], [u1, y, -out1], [u0, y, -out1]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col.length) g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

function build(run: StreetRun) {
  const { from, to, kerb, farKerb } = run;
  const top = (u: number) => PAVE_Y - kerbDrop(run, u);
  const roadY = PAVE_Y - KERB_CM;

  const pavement = new Faces();
  const back = Math.max(0, kerb - KERB_WIDTH_CM);
  const slope = sunkFrom(run);
  if (slope > 0) pavement.flat(from, to, 0, slope, PAVE_Y);
  const bends = [from, ...run.drops.flatMap(([a, b]) => [a - 90, a, b, b + 90]), to].filter((u) => u >= from && u <= to).sort((p, q) => p - q);
  for (let i = 1; i < bends.length; i++) {
    const [u0, u1] = [bends[i - 1], bends[i]];
    if (u1 - u0 > 0.5) pavement.quad([u0, PAVE_Y, -slope], [u1, PAVE_Y, -slope], [u1, top(u1), -back], [u0, top(u0), -back]);
  }
  pavement.flat(from, to, farKerb + KERB_WIDTH_CM, farKerb + FAR_PAVEMENT_CM, PAVE_Y);

  const road = new Faces();
  road.flat(from, to, kerb, farKerb, roadY);

  // kerb stones, each a little different, with a thin joint between them
  const kerbs = new Faces();
  const rand = mulberry32(31);
  const color = new THREE.Color("#a7a59f");
  const n = Math.max(1, Math.round((to - from) / 91.5));
  const len = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const u0 = from + i * len + 0.3;
    const u1 = from + (i + 1) * len - 0.3;
    for (const far of [false, true]) {
      const shade = 0.9 + rand() * 0.2;
      const [y0, y1] = far ? [PAVE_Y, PAVE_Y] : [top(u0), top(u1)];
      const [near, away] = far ? [-farKerb, -farKerb - KERB_WIDTH_CM] : [-back, -kerb];
      kerbs.quad([u0, y0, near], [u1, y1, near], [u1, y1, away], [u0, y0, away], shade, color);
      // the face towards the road
      if (far) kerbs.quad([u0, roadY, near], [u1, roadY, near], [u1, y1, near], [u0, y0, near], shade * 0.92, color);
      else kerbs.quad([u1, roadY, away], [u0, roadY, away], [u0, y0, away], [u1, y1, away], shade * 0.92, color);
    }
  }

  // a broken line down the middle of a road wide enough for two cars
  const paint = new Faces();
  const mid = (kerb + farKerb) / 2;
  if (farKerb - kerb >= 450) for (let u = from + 200; u + 200 < to; u += 600) paint.flat(u, u + 200, mid - 5, mid + 5, roadY + 0.2);

  const drains = new Faces();
  for (let u = from + 700; u < to; u += 2000) {
    if (kerbDrop(run, u) > 0 || kerbDrop(run, u + 45) > 0) continue;
    for (let k = 0; k < 7; k++) drains.flat(u + k * 6.4, u + k * 6.4 + 4.4, kerb + 3, kerb + 40, roadY + 0.3);
  }
  return { pavement: pavement.build(), road: road.build(), kerbs: kerbs.build(), paint: paint.build(), drains: drains.build() };
}
