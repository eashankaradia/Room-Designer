"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { Stuffed } from "./cushion";
import { B, Bar, Buttons, Legs } from "./primitives";
import { Padded } from "./SofaModel";
import { buttonDepth, paddedGeometry, poufGeometry, turnedSeat, welt } from "./upholstery";

/** The simple seats: a plain dining chair and stool, office chairs, footstools and benches. (Chair designs are in seating/.) */

type M = THREE.MeshStandardMaterial;
export interface SeatMats {
  main: M;
  accent: M;
  fabric: M;
  accentFabric: M;
  accentCloth: M;
  wood: M;
  metal: M;
  part: (id: PartId, fallback: M) => M;
}
interface Props {
  p: FurniturePlacement;
  m: SeatMats;
}

/** A back or rail that curves round whoever sits against it: its ends `bend` cm further forward than its middle. */
function Curved({ x0, x1, y0, y1, z0, z1, m, r, swell = 0, bend }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r: number; swell?: number; bend: number }) {
  return <mesh geometry={paddedGeometry({ w: x1 - x0, h: y1 - y0, d: z1 - z0, r, swell, bend })} position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]} material={m} dispose={null} castShadow receiveShadow />;
}

/** A bent bar through points. */
function Bent({ points, r, m }: { points: Array<[number, number, number]>; r: number; m: THREE.Material }) {
  const key = JSON.stringify(points);
  const g = React.useMemo(() => welt((JSON.parse(key) as Array<[number, number, number]>).map((q) => new THREE.Vector3(...q)), r), [key, r]);
  React.useEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} material={m} castShadow receiveShadow />;
}

export function DiningChair({ p, m }: Props) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? 46, h - 5);
  const t = 4;
  const back = -d / 2;
  const rail = (y0: number, y1: number) => <Curved x0={-w / 2 + 1} x1={w / 2 - 1} y0={y0} y1={y1} z0={back} z1={back + 2.2} m={m.wood} r={1} bend={1.2} />;
  return (
    <group>
      <Legs w={w} d={d} h={seatH - t} style={p.params.legs ?? "tapered"} m={m.wood} inset={3} size={3.5} />
      <B x0={-w / 2} x1={w / 2} y0={seatH - t} y1={seatH} z0={back} z1={d / 2} m={m.wood} r={1} />
      <Padded x0={-w / 2 + 1.6} x1={w / 2 - 1.6} y0={seatH - 0.6} y1={seatH + 2.6} z0={back + 4} z1={d / 2 - 1.4} m={m.fabric} r={1.5} swell={0.4} />
      {[-1, 1].map((s) => (
        <Bar key={s} a={[s * (w / 2 - 2.4), seatH - 1, back + 2.6]} b={[s * (w / 2 - 2.4), h - 1.2, back + 1.7]} r0={1.6} r1={1.15} m={m.wood} seg={16} />
      ))}
      {rail(h - 14, h)}
      {h - seatH > 34 && rail(seatH + (h - 14 - seatH) * 0.45, seatH + (h - 14 - seatH) * 0.45 + 5)}
    </group>
  );
}

export function BarStool({ p, m }: Props) {
  const w = p.widthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? h, h);
  const r = w / 2;
  const seatT = 5;
  const legR = r * 0.66;
  const ringY = Math.min(30, seatH * 0.4);
  const at = (y: number) => legR + (r * 0.93 - legR) * (1 - y / (seatH - seatT));
  const corners = [45, 135, 225, 315].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]);
  return (
    <group>
      <mesh geometry={turnedSeat(r * 0.95, seatT, 0.9)} position={[0, seatH, 0]} material={m.main} dispose={null} castShadow receiveShadow />
      {h > seatH + 5 && <Curved x0={-r * 0.8} x1={r * 0.8} y0={seatH + Math.min(4, (h - seatH) * 0.2)} y1={h} z0={-r} z1={-r + 2.2} m={m.main} r={1} bend={r * 0.16} />}
      {h > seatH + 5 && [-1, 1].map((s) => <Bar key={s} a={[s * r * 0.42, seatH - 2, -r * 0.8]} b={[s * r * 0.42, h - (h - seatH) * 0.3, -r + 0.6]} r0={0.8} m={m.metal} />)}
      {corners.map(([c, s], i) => (
        <group key={i}>
          <Bar a={[c * at(0), 0.6, s * at(0)]} b={[c * legR, seatH - seatT + 0.4, s * legR]} r0={0.95} r1={1.1} m={m.metal} seg={14} />
          {/* rubber feet */}
          <mesh position={[c * at(0), 0.5, s * at(0)]} material={m.accent}>
            <cylinderGeometry args={[1.25, 1.35, 1, 14]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, ringY, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.metal} castShadow>
        <torusGeometry args={[at(ringY), 0.8, 10, 48]} />
      </mesh>
      <mesh position={[0, seatH - seatT - 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
        <torusGeometry args={[legR, 0.7, 8, 36]} />
      </mesh>
    </group>
  );
}

export function OfficeChair({ p, m }: Props) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? 48, h - 20);
  const r = Math.min(w, d) / 2;
  const seatW = Math.min(w - 8, 52);
  const seatD = Math.min(d - 8, 50);
  // a headrest takes the top of the chair's height
  const headrest = p.params.headrest ? Math.min(14, (h - seatH) * 0.25) : 0;
  const backTop = headrest ? h - headrest - 3 : h;
  const back = m.part("back", m.fabric);
  const under = seatH - 8;
  const zb = -d / 2;
  const lumbar = seatH + 8 + (backTop - seatH - 8) * 0.34;
  return (
    <group>
      {/* five-star base on twin castors */}
      {[0, 72, 144, 216, 288].map((a) => (
        <group key={a} rotation={[0, (a * Math.PI) / 180, 0]}>
          <Bar a={[0, 8.6, 2]} b={[0, 6.4, r - 2.6]} r0={2.1} r1={1.25} m={m.accent} seg={16} />
          <mesh position={[0, 5.6, r - 3]} material={m.accent}>
            <cylinderGeometry args={[1.5, 0.9, 2.4, 14]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 1.25, 2.6, r - 3]} rotation={[0, 0, Math.PI / 2]} material={m.accent} castShadow>
              <cylinderGeometry args={[2.6, 2.6, 1.7, 22]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 8.6, 0]} material={m.accent} castShadow>
        <cylinderGeometry args={[3.3, 4, 5, 26]} />
      </mesh>
      {/* the gas lift, and what tilts the seat */}
      <Bar a={[0, 10, 0]} b={[0, 10 + (under - 10) * 0.62, 0]} r0={2.5} m={m.accent} seg={22} />
      <Bar a={[0, 12, 0]} b={[0, under, 0]} r0={1.4} m={m.metal} seg={18} />
      <Padded x0={-9} x1={9} y0={under - 3} y1={under + 1.6} z0={-11} z1={8} m={m.accent} r={1.6} swell={0} />
      <Bar a={[8, under - 1, 2]} b={[Math.min(20, seatW / 2 - 3), under - 1.6, 3]} r0={0.5} m={m.accent} />
      <Padded x0={-seatW / 2 + 1.5} x1={seatW / 2 - 1.5} y0={seatH - 7.6} y1={seatH - 5} z0={-seatD / 2 + 3} z1={seatD / 2 + 0.5} m={m.accent} r={1.2} swell={0} />
      <Padded x0={-seatW / 2} x1={seatW / 2} y0={seatH - 6.4} y1={seatH} z0={-seatD / 2 + 2} z1={seatD / 2 + 2} m={m.fabric} r={3} swell={0.6} />
      {/* curved back on a spine */}
      <Bent points={[[0, under, -8], [0, under - 0.5, -seatD / 2], [0, seatH + 2, zb + 2], [0, lumbar, zb + 1.6], [0, Math.min(backTop - 6, lumbar + 12), zb + 2.4]]} r={1.7} m={m.accent} />
      <Curved x0={-seatW / 2 + 2} x1={seatW / 2 - 2} y0={seatH + 8} y1={backTop} z0={zb + 2.2} z1={zb + 7} m={back} r={2.2} swell={0.4} bend={4} />
      {headrest > 0 && (
        <group>
          {[-1, 1].map((s) => <Bar key={s} a={[s * 4, backTop - 5, zb + 4]} b={[s * 4, h - headrest / 2, zb + 4]} r0={0.6} m={m.metal} />)}
          <Curved x0={-seatW * 0.27} x1={seatW * 0.27} y0={h - headrest} y1={h} z0={zb + 3} z1={zb + 9} m={back} r={2.8} swell={0.4} bend={1.5} />
        </group>
      )}
      {(p.params.arms ?? "both") !== "none" && [-1, 1].map((s) => {
        const x = s * (seatW / 2 + 1);
        return (
          <group key={s}>
            <Bent points={[[s * (seatW / 2 - 12), seatH - 7, -2], [x - s * 1.5, seatH - 7, -2], [x, seatH - 4, -2], [x, seatH + 8, -1], [x, seatH + 20.6, 0]]} r={1.25} m={m.accent} />
            <Bar a={[x, seatH + 6, -1.2]} b={[x, seatH + 14, -0.5]} r0={1.75} m={m.accent} seg={16} />
            <Padded x0={x - 3.2} x1={x + 3.2} y0={seatH + 20.4} y1={seatH + 23.2} z0={-12} z1={12} m={m.accent} r={1.3} swell={0.1} />
          </group>
        );
      })}
    </group>
  );
}

export function Footstool({ p, m }: Props) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const round = (p.params.shape ?? "rect") !== "rect";
  const legs = p.params.legs ?? "tapered";
  const legH = legs === "none" || legs === "plinth" ? 0 : Math.min(14, h * 0.35);
  const metal = legs === "metal" || legs === "hairpin" || legs === "sled";
  const T = h - legH;
  if (round)
    return (
      <group>
        <mesh geometry={poufGeometry(w, T, d, !!p.params.buttoned)} position={[0, legH, 0]} material={m.fabric} dispose={null} castShadow receiveShadow />
        {p.params.buttoned && (
          <mesh position={[0, h - Math.min(2.2, T * 0.1) + 0.5, 0]} scale={[1, 0.45, 1]} material={m.accentFabric}>
            <sphereGeometry args={[1.8, 18, 12]} />
          </mesh>
        )}
        <Legs w={w * 0.7} d={d * 0.7} h={legH} style={legs} m={metal ? m.metal : m.accent} inset={3} size={3.5} />
      </group>
    );
  return (
    <group>
      {/* the top is the panel's front, laid on its back */}
      <mesh geometry={paddedGeometry({ w, h: d, d: T, r: 3.4, swell: 0.9, tufting: p.params.buttoned ? "buttoned" : "smooth" })} position={[0, legH + T / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.fabric} dispose={null} castShadow receiveShadow />
      <Legs w={w} d={d} h={legH} style={legs} m={metal ? m.metal : m.accent} inset={5} size={4} />
      {p.params.buttoned && (
        <group position={[0, h - buttonDepth(T) - 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <Buttons w={w} h={d} m={m.accentFabric} />
        </group>
      )}
    </group>
  );
}

export function Bench({ p, m }: Props) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const cushion = p.params.upholstered ? Math.min(6, h * 0.15) : 0;
  const top = 4;
  const legs = p.params.legs ?? "block";
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={h - cushion - top} y1={h - cushion} z0={-d / 2} z1={d / 2} m={m.wood} r={0.6} />
      {cushion > 0 && <Stuffed x0={-w / 2 + 1} x1={w / 2 - 1} y0={h - cushion} y1={h} z0={-d / 2 + 1} z1={d / 2 - 1} m={m.accentCloth} crown={0.35} crease={0.6} />}
      {legs === "plinth" ? (
        <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={0} y1={h - cushion - top} z0={-d / 2 + 3} z1={d / 2 - 3} m={m.wood} />
      ) : (
        <Legs w={w} d={d} h={h - cushion - top} style={legs} m={m.part("legs", legs === "metal" ? m.metal : m.wood)} inset={4} size={4.5} />
      )}
    </group>
  );
}
