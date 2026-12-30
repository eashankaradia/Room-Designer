"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { sofaLayout, type LRect } from "@/lib/furniture/sofa";
import { Stuffed } from "./cushion";
import { Buttons, Legs } from "./primitives";
import { armGeometry, armLine, buttonDepth, paddedGeometry, scatterGeometry, throwGeometry, type ArmStyle, type Tufting } from "./upholstery";

export interface SofaMats {
  accent: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  soft: THREE.MeshStandardMaterial;
  accentFabric: THREE.MeshStandardMaterial;
  throwCloth: THREE.MeshStandardMaterial;
  accentCloth: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
}

/** A padded block by its extents. */
export function Padded({ x0, x1, y0, y1, z0, z1, m, r, swell, tufting, seed }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r: number; swell?: number; tufting?: Tufting; seed?: number }) {
  const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
  if (w < 0.5 || h < 0.5 || d < 0.5) return null;
  return <mesh geometry={paddedGeometry({ w, h, d, r, swell, tufting, seed })} position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]} material={m} dispose={null} castShadow receiveShadow />;
}

/** A scatter cushion standing on y = 0. */
export function ScatterCushion({ shape = "square", w, h, d, m, cord, seed = 1 }: { shape?: "square" | "round" | "bolster"; w: number; h: number; d: number; m: THREE.Material; cord?: THREE.Material; seed?: number }) {
  const g = scatterGeometry(shape, w, h, d, seed);
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={g.body} material={m} dispose={null} castShadow receiveShadow />
      {cord && <mesh geometry={g.cord} material={cord} dispose={null} castShadow receiveShadow />}
    </group>
  );
}

/** A run of a modular sofa cut into its units, a hair apart, where its seats meet. */
function units(r: LRect, seats: ReturnType<typeof sofaLayout>["seats"]): LRect[] {
  const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
  const [a, b] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
  const cuts = seats
    .filter((s) => (s.facing === "front") === alongX)
    .map((s) => (alongX ? s.rect.x0 : s.rect.z0))
    .filter((v) => v > a + 20 && v < b - 20)
    .sort((p, q) => p - q);
  const at = [a, ...cuts, b];
  return at.slice(1).map((end, i) => {
    const [from, to] = [at[i] + (i ? 0.5 : 0), end - (i < cuts.length ? 0.5 : 0)];
    return alongX ? { ...r, x0: from, x1: to } : { ...r, z0: from, z1: to };
  });
}

const METAL_LEGS = new Set(["metal", "hairpin", "sled"]);

/** Sofas and armchairs, from sofaLayout. */
export function SofaModel({ p, m }: { p: FurniturePlacement; m: SofaMats }) {
  const lay = sofaLayout(p);
  const { params } = p;
  const { legHeight: legH, seatHeight: seatH, armHeight: armH, backThickness: bt } = lay;
  const cushionT = Math.min(14, (seatH - legH) * 0.45);
  const baseTop = seatH - cushionT;
  const backTop = p.heightCm - 2;
  const cushions = m.part("cushions", m.soft);
  const cord = params.piping ? m.accentCloth : undefined;
  const armStyle = params.armStyle ?? "square";
  const open = !!params.reclined;
  const openExtra = Math.max(0, (params.openDepthCm ?? lay.sectionDepth + 60) - lay.sectionDepth);
  return (
    <group>
      {(params.modular ? lay.bases.flatMap((r) => units(r, lay.seats)) : lay.bases).map((r, i) => {
        // a rolled arm is narrower below its roll, and so is what it stands on
        const narrow = (side: "x0" | "x1") => 0.4 + (armStyle === "rolled" && lay.arms.some((a) => a[side] === r[side] && a.z1 - a.z0 >= a.x1 - a.x0) ? (lay.arms[0].x1 - lay.arms[0].x0) * 0.16 : 0);
        return (
        <group key={`base${i}`}>
          <Legs w={r.x1 - r.x0} d={r.z1 - r.z0} h={legH} style={params.legs} m={METAL_LEGS.has(params.legs ?? "") ? m.metal : m.accent} inset={6} size={5} offset={[(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]} />
          <Padded x0={r.x0 + narrow("x0")} x1={r.x1 - narrow("x1")} y0={legH} y1={baseTop} z0={r.z0 + 0.4} z1={r.z1 - 0.4} m={m.fabric} r={2.4} seed={i + 1} />
        </group>
        );
      })}
      {(params.modular ? lay.backs.flatMap((r) => units(r, lay.seats)) : lay.backs).map((r, i) => (
        <Padded key={`back${i}`} x0={r.x0} x1={r.x1} y0={baseTop - 3} y1={Math.max(armH, backTop - 12)} z0={r.z0} z1={r.z1} m={m.fabric} r={4.5} swell={0.8} seed={i + 5} />
      ))}
      {lay.arms.map((r, i) => (
        <Arm key={`arm${i}`} r={r} y0={legH} y1={armH} style={armStyle} m={m.fabric} />
      ))}
      {params.throwOver && <SofaThrow lay={lay} style={armStyle} at={params.throwAt} knit={!!params.throwKnit} m={m.part("throw", m.throwCloth)} />}
      {lay.seats.map((st, i) => {
        const r = st.rect;
        const tilt = st.recliner && open ? 0.38 : 0.12;
        // back cushion sits against the seat's back edge and leans away from it
        const cushionH = Math.max(5, backTop - seatH - 2);
        const ct = Math.min(bt * 0.8, 18);
        // turned to face the way the seat does; "left" and "right" returns face along the sofa
        const turn = st.facing === "front" ? 0 : st.facing === "towardLeft" ? -Math.PI / 2 : Math.PI / 2;
        const at: [number, number, number] = st.facing === "front" ? [(r.x0 + r.x1) / 2, seatH, r.z0] : [st.facing === "towardLeft" ? r.x1 : r.x0, seatH, (r.z0 + r.z1) / 2];
        const len = st.facing === "front" ? r.x1 - r.x0 : r.z1 - r.z0;
        // one at each end first, then the seats between
        const cushioned = [0, lay.seats.length - 1, 1, lay.seats.length - 2].slice(0, params.scatter ?? 0).filter((n) => n === i).length;
        return (
          <group key={`seat${i}`}>
            <Stuffed x0={r.x0 + 0.3} x1={r.x1 - 0.3} y0={baseTop} y1={seatH} z0={r.z0} z1={r.z1} m={cushions} seed={i + 1} crown={0.42} crease={1} cord={cord} />
            <group position={at} rotation={[0, turn, 0]}>
              <group rotation={[-tilt, 0, 0]}>
                <SofaBack seed={i + 11} len={len} h={cushionH} t={ct} style={params.backStyle ?? "cushions"} m={cushions} button={m.accentFabric} cord={cord} />
                {Array.from({ length: Math.min(2, cushioned) }, (_, k) => {
                  const outer = i < lay.seats.length / 2 ? -1 : 1;
                  const side = k === 1 ? -outer : outer;
                  const size = Math.min(42, len * 0.64, cushionH + 6);
                  return (
                    <group key={k} position={[side * (len / 2 - size / 2 - 3), 0, ct * 0.4 + 5.5]} rotation={[-0.14, side * -0.12, side * 0.12]}>
                      <ScatterCushion w={size} h={size} d={14} m={m.part("scatter", m.accentCloth)} cord={cord && m.fabric} seed={i * 2 + k + 21} />
                    </group>
                  );
                })}
              </group>
            </group>
            {st.recliner && <Footrest r={r} facing={st.facing} y0={legH + 6} y1={Math.max(legH + 12, baseTop - 2)} out={open ? openExtra : 0} m={m.fabric} />}
          </group>
        );
      })}
    </group>
  );
}

/** The panel under a recliner's seat, which swings out as a footrest when it is open. */
function Footrest({ r, facing, y0, y1, out, m }: { r: LRect; facing: "front" | "towardLeft" | "towardRight"; y0: number; y1: number; out: number; m: THREE.Material }) {
  const [a, b] = out > 0 ? [0, out] : [-1.6, 0.6];
  const [e, bottom, top] = out > 0 ? [3, y1 - 12, y1 - 2] : [4, y0, y1];
  const box =
    facing === "front"
      ? { x0: r.x0 + e, x1: r.x1 - e, z0: r.z1 + a, z1: r.z1 + b }
      : facing === "towardLeft"
        ? { x0: r.x0 - b, x1: r.x0 - a, z0: r.z0 + e, z1: r.z1 - e }
        : { x0: r.x1 + a, x1: r.x1 + b, z0: r.z0 + e, z1: r.z1 - e };
  return <Padded {...box} y0={bottom} y1={top} m={m} r={out > 0 ? 3 : 0.8} swell={out > 0 ? 0.6 : 0.2} />;
}

/** An arm: square, with a rounded top, or rolled. Lies along whichever way it is longer. */
function Arm({ r, y0, y1, style, m }: { r: LRect; y0: number; y1: number; style: ArmStyle; m: THREE.Material }) {
  const alongZ = r.z1 - r.z0 >= r.x1 - r.x0;
  const t = alongZ ? r.x1 - r.x0 : r.z1 - r.z0;
  const len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
  if (t < 1 || y1 - y0 < 2) return null;
  // one along the end of a return shows its front the way the return's open side does
  return <mesh geometry={armGeometry(t, y0, y1, len, style)} position={[(r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2]} rotation={[0, alongZ ? 0 : r.x0 + r.x1 > 0 ? -Math.PI / 2 : Math.PI / 2, 0]} material={m} dispose={null} castShadow receiveShadow />;
}

/** The back of one seat, `len` wide, standing on y = 0 and facing +Z. */
function SofaBack({ len, h, t, style, m, button, seed, cord }: { cord?: THREE.Material; seed: number; len: number; h: number; t: number; style: NonNullable<FurniturePlacement["params"]["backStyle"]>; m: THREE.Material; button: THREE.Material }) {
  const z0 = -t * 0.6;
  const z1 = t * 0.4;
  if (style === "cushions") return <Stuffed x0={-len / 2 + 0.5} x1={len / 2 - 0.5} y0={0} y1={h} z0={z0} z1={z1} m={m} crown={0.62} crease={1.3} seed={seed} cord={cord} />;
  return (
    <group>
      <Padded x0={-len / 2 + 0.2} x1={len / 2 - 0.2} y0={0} y1={h} z0={z0} z1={z1} m={m} r={3.5} swell={style === "smooth" ? 1 : 0.4} tufting={style} seed={seed} />
      {style === "buttoned" && (
        <group position={[0, h / 2, z1 - buttonDepth(t) - 0.2]}>
          <Buttons w={len - 0.4} h={h} m={button} />
        </group>
      )}
    </group>
  );
}

/** A throw laid over an arm and onto the seat, or over the front of the last seat of a sofa without one. */
function SofaThrow({ lay, style, at, knit, m }: { lay: ReturnType<typeof sofaLayout>; style: ArmStyle; at?: "left" | "right" | "seat"; knit: boolean; m: THREE.Material }) {
  const arms = lay.arms.filter((a) => a.z1 - a.z0 >= a.x1 - a.x0);
  const arm = at === "seat" ? undefined : at === "right" ? arms[arms.length - 1] : arms[0];
  const seat = [...lay.seats].reverse().find((q) => q.facing === "front")?.rect;
  const key = JSON.stringify([arm, seat, lay.legHeight, lay.seatHeight, lay.armHeight, style]);
  const laid = React.useMemo(() => {
    const [a, s, legH, seatH, armH] = JSON.parse(key) as [LRect | undefined, LRect | undefined, number, number, number];
    // lying on the seat it only rests on the highest part of the cushion
    const onSeat = seatH - 0.2;
    if (a) {
      const t = a.x1 - a.x0;
      const long = a.z1 - a.z0;
      const line = armLine(t, legH, armH, style);
      const drop = Math.max(legH + 4, armH - 44);
      const top = line.findIndex((q) => q.y >= armH - 0.05);
      const over = line.filter((q, i) => (i <= top ? q.y >= drop : q.y >= onSeat + 3));
      const end = over[over.length - 1];
      // round the bottom of the arm, and out over the seat
      for (const d of [30, 60, 90]) {
        const g = (d * Math.PI) / 180;
        over.push({ x: end.x + 3 * (1 - Math.cos(g)), y: onSeat + 3 * (1 - Math.sin(g)), nx: Math.cos(g), ny: Math.sin(g) });
      }
      over.push({ x: end.x + 20, y: onSeat, nx: 0, ny: 1 });
      const width = Math.min(46, long * 0.46);
      return { geometry: throwGeometry({ over, width, seed: 4, tassel: 5, knit }), at: [(a.x0 + a.x1) / 2, 0, a.z0 + long * 0.68] as const, turn: a.x0 + a.x1 > 0 ? Math.PI : 0 };
    }
    if (!s) return null;
    const over = [{ x: s.z0 + 6, y: onSeat, nx: 0, ny: 1 }, { x: s.z1 - 4, y: onSeat, nx: 0, ny: 1 }];
    for (const d of [30, 60, 90]) {
      const g = (d * Math.PI) / 180;
      over.push({ x: s.z1 - 4 + 4 * Math.sin(g), y: onSeat - 4 * (1 - Math.cos(g)), nx: Math.sin(g), ny: Math.cos(g) });
    }
    over.push({ x: s.z1, y: Math.max(legH + 3, seatH - 28), nx: 1, ny: 0 });
    const width = Math.min(46, s.x1 - s.x0 - 8);
    return { geometry: throwGeometry({ over, width, seed: 4, tassel: 5, knit }), at: [s.x1 - width / 2 - 6, 0, 0] as const, turn: -Math.PI / 2 };
  }, [key, style, knit]);
  React.useEffect(() => () => laid?.geometry.dispose(), [laid]);
  if (!laid) return null;
  return <mesh geometry={laid.geometry} position={[...laid.at]} rotation={[0, laid.turn, 0]} material={m} castShadow receiveShadow />;
}
