"use client";

import * as React from "react";
import * as THREE from "three";
import type { ProceduralParams } from "@/lib/types";
import { SpecialLampShade } from "./shades";
import { Shape, block, drum, joined, smooth, tube, turned, type P2 } from "./shaping";

/** The parts lights are made of: bulbs in their holders, hemmed fabric shades on wire frames, glass, metal hoods, ceiling roses and bases. */

const e = (r: number, y: number): P2[] => [[r, y], [r, y]];

/** A household bulb, its glass about 2r across, screwed into a holder above it (or below, `up`). `y` is the middle of the glass. */
export function BulbInHolder({ x = 0, y, z = 0, r, up = false, glass, metal, candle = false }: { x?: number; y: number; z?: number; r: number; up?: boolean; glass: THREE.Material; metal: THREE.Material; candle?: boolean }) {
  return (
    <group position={[x, y, z]} rotation={[up ? 0 : Math.PI, 0, 0]}>
      <Shape
        id={`bulb${r}${candle}`}
        make={() => turned(candle ? smooth([[r * 0.62, -r * 1.3], [r, -r * 0.3], [r * 0.86, r * 0.7], [r * 0.42, r * 1.7], [0, r * 2.5]], 22) : smooth([[r * 0.45, -r * 1.55], [r * 0.58, -r * 1.1], [r * 0.95, -r * 0.35], [r * 0.98, r * 0.25], [r * 0.66, r * 0.78], [0, r]], 22), 24)}
        m={glass}
        shadow={false}
      />
      <Shape
        id={`cap${r}${candle}`}
        make={() => {
          const top = -r * (candle ? 1.25 : 1.5);
          const R = r * (candle ? 0.66 : 0.52);
          // the screw thread, then the holder
          const thread: P2[] = Array.from({ length: 7 }, (_, i) => [R * (i % 2 ? 0.93 : 1), top - i * r * 0.07]);
          return turned([[0, top], ...thread, ...e(R * 1.25, top - r * 0.45), ...e(R * 1.25, top - r * 1.05), [R * 0.5, top - r * 1.3], [0, top - r * 1.3]].reverse() as P2[], 20);
        }}
        m={metal}
        shadow={false}
      />
    </group>
  );
}

/**
 * A lamp shade from y0 to y0 + h, open at both ends: fabric with a rolled hem
 * top and bottom, held by a ring and three wires. Globes and domes are glass.
 * The rest are in shades.tsx; `solid` is what the metal ones are drawn in.
 */
export function LampShade({ style, r, h, y0, m, solid, metal }: { style: NonNullable<ProceduralParams["shade"]>; r: number; h: number; y0: number; m: THREE.Material; solid: THREE.Material; metal: THREE.Material }) {
  if (style === "none") return null;
  if (style === "globe") {
    const gr = Math.min(r, h / 2);
    return (
      <group position={[0, y0, 0]}>
        <mesh position={[0, h / 2, 0]} material={m}>
          <sphereGeometry args={[gr, 48, 32]} />
        </mesh>
      </group>
    );
  }
  if (style === "dome") {
    return (
      <Shape
        id={`dome${r},${h},${y0}`}
        make={() => {
          const a = Array.from({ length: 19 }, (_, i): P2 => {
            const t = (i / 18) * (Math.PI / 2);
            return [Math.cos(t) * r, y0 + 0.5 + Math.sin(t) * (h - 0.5)];
          });
          // the lip at its open edge is as thick as the glass
          return turned([[r - 0.5, y0 + 0.5], [r - 0.35, y0], [r - 0.1, y0], ...a], 48);
        }}
        m={m}
        shadow={false}
      />
    );
  }
  if (style !== "drum" && style !== "cone") return <SpecialLampShade style={style} r={r} h={h} y0={y0} lit={m} solid={solid} metal={metal} />;
  const top = style === "cone" ? r * 0.45 : r * 0.92;
  const hem = Math.min(0.9, h * 0.05);
  const at = (t: number, out: number): P2 => [r + (top - r) * t + out, y0 + h * t];
  const u = hem / h;
  return (
    <group>
      <Shape id={`shade${r},${top},${h},${y0}`} make={() => turned([at(0, -0.35), at(0, 0), at(u * 0.5, 0), at(u, -0.02), ...e(...at(u * 1.05, -0.22)), at(0.25, -0.22), at(0.5, -0.22), at(0.75, -0.22), ...e(...at(1 - u * 1.05, -0.22)), at(1 - u, -0.02), at(1 - u * 0.5, 0), at(1, 0), at(1, -0.35)], 56)} m={m} shadow={false} />
      <Shape
        id={`frame${r},${top},${h},${y0}`}
        make={() => {
          const drop = Math.min(3, h * 0.15);
          const y = y0 + h - drop;
          const inner = Math.min(2.1, top * 0.4);
          const wires = [0, 1, 2].map((i) => {
            const a = 0.5 + (i * 2 * Math.PI) / 3;
            return tube([[Math.cos(a) * inner, y, Math.sin(a) * inner], [Math.cos(a) * top * 0.75, y, Math.sin(a) * top * 0.75], [Math.cos(a) * (top - 0.5), y0 + h - 0.5, Math.sin(a) * (top - 0.5)]], 0.13, { seg: 6, n: 8 });
          });
          return [new THREE.TorusGeometry(inner, 0.16, 6, 24).rotateX(Math.PI / 2).translate(0, y, 0), ...wires];
        }}
        m={metal}
        shadow={false}
      />
    </group>
  );
}

/** A spun metal hood, open at the bottom (y = 0), enamelled white inside, with a neck that takes the flex or arm. */
export function MetalHood({ r, h, dome, m, inside }: { r: number; h: number; dome?: boolean; m: THREE.Material; inside: THREE.Material }) {
  const outline = React.useCallback(
    (inset: number): P2[] => {
      const neck = r * (dome ? 0.24 : 0.36);
      const k = inset / r;
      const pts: P2[] = dome
        ? smooth([[r, h * 0.04], [r * 0.97, h * 0.3], [r * 0.8, h * 0.62], [r * 0.5, h * 0.84], [neck, h * 0.93]], 24)
        : smooth([[r, h * 0.04], [r * 0.93, h * 0.14], [r * 0.6, h * 0.62], [neck, h * 0.84]], 20);
      return pts.map(([x, y]) => [Math.max(0, x * (1 - k)), y - inset * 0.6]);
    },
    [r, h, dome],
  );
  return (
    <group>
      <Shape
        id={`hood${r},${h},${dome}`}
        make={() => {
          const neck = r * (dome ? 0.24 : 0.36);
          return turned([[r - 0.35, h * 0.02], [r - 0.1, 0], [r + 0.02, h * 0.015], ...outline(0), ...e(neck, h * 0.94), ...e(neck * 0.8, h), [0, h]], 56);
        }}
        m={m}
      />
      <Shape id={`lining${r},${h},${dome}`} make={() => turned([...outline(0.3), [0, h * 0.86]].reverse() as P2[], 48)} m={inside} shadow={false} />
    </group>
  );
}

/** The white inside of a metal shade. */
export function useLining() {
  const m = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.55 }), []);
  React.useEffect(() => () => m.dispose(), [m]);
  return m;
}

/** What a flex hangs from: a shallow cup against the ceiling, its top at `y`. */
export function CeilingRose({ x = 0, y, z = 0, r = 5.5, h = 2.6, m }: { x?: number; y: number; z?: number; r?: number; h?: number; m: THREE.Material }) {
  return <Shape id={`rose${x},${y},${z},${r},${h}`} make={() => turned([[0, -h - 0.9], ...e(0.7, -h - 0.9), ...e(0.7, -h), ...smooth([[r * 0.55, -h], [r * 0.9, -h * 0.72], [r, -h * 0.3], [r, 0]], 14), [0, 0]], 40, [x, y, z])} m={m} />;
}

/** What a table lamp stands on, up to y = h: turned, glazed or carved, on a small foot, with a metal neck. */
export function LampBase({ kind, r, h, m, metal }: { kind: NonNullable<ProceduralParams["lampBase"]>; r: number; h: number; m: THREE.Material; metal: THREE.Material }) {
  const neck = Math.min(3, h * 0.12);
  const H = h - neck;
  return (
    <group>
      <Shape
        id={`base${kind},${r},${h}`}
        make={() => {
          const on = (pts: P2[]): P2[] => pts.map(([x, y]) => [x * r, y * H]);
          if (kind === "block") return [block(-r * 0.8, r * 0.8, 0, H, -r * 0.8, r * 0.8, 0.9)];
          if (kind === "column") return turned([[0, 0], ...e(r * 0.97, 0), ...on([[1, 0.012], [1, 0.045]]), ...e(r * 0.96, H * 0.06), ...on(smooth([[0.62, 0.07], [0.46, 0.1], [0.4, 0.15], [0.38, 0.5], [0.4, 0.9]], 20)), ...on([[0.5, 0.93], [0.5, 0.96], [0.4, 0.985]]), [0, H]], 48);
          if (kind === "bottle") return turned([[0, 0], ...e(r * 0.7, 0), ...on(smooth([[0.8, 0.02], [0.98, 0.16], [1, 0.4], [0.84, 0.6], [0.42, 0.78], [0.26, 0.88], [0.24, 0.97], [0.3, 1]], 36)), [0, H]], 48);
          if (kind === "cone") return turned([[0, 0], ...e(r * 0.98, 0), ...on([[1, 0.012], [1, 0.03], [0.97, 0.05]]), ...on(smooth([[0.95, 0.055], [0.55, 0.5], [0.2, 0.96]], 14)), [0, H]], 48);
          // a round pot on a small foot
          return turned([[0, 0], ...e(r * 0.5, 0), ...on([[0.52, 0.025]]), ...on(smooth([[0.47, 0.05], [0.8, 0.17], [1, 0.46], [0.86, 0.76], [0.46, 0.94], [0.24, 0.985], [0.22, 1]], 36)), [0, H]], 48);
        }}
        m={m}
      />
      <Shape id={`neck${h}`} make={() => turned([[0, H - 0.1], ...e(1.5, H - 0.1), ...e(1.5, H + neck * 0.22), ...e(0.75, H + neck * 0.34), [0.75, h + 0.5], [0, h + 0.5]], 24)} m={metal} />
    </group>
  );
}

/** A lamp standard: a weighted base with a stepped edge, a pole with joints, and its foot switch or pull. */
export function Standard({ r, h, m, x = 0, z = 0 }: { r: number; h: number; m: THREE.Material; x?: number; z?: number }) {
  return (
    <Shape
      id={`standard${r},${h},${x},${z}`}
      make={() => {
        const parts = [
          turned([[0, 0], ...e(r - 0.25, 0), [r, 0.3], ...e(r, 1.3), [r - 0.3, 1.7], ...smooth([[r - 0.6, 1.75], [r * 0.4, 2.3], [2.2, 2.9], [1.5, 4.6]], 14), [0, 4.6]], 56, [x, 0, z]),
          tube([[x, 4, z], [x, h, z]], 0.85, { seg: 16 }),
          drum(1.15, h * 0.52, 1.6, { x, z, seg: 20 }),
          drum(1.15, h - 1.8, 1.8, { x, z, seg: 20 }),
        ];
        return joined(parts);
      }}
      m={m}
    />
  );
}

let shadeGlow: THREE.CanvasTexture | null = null;
let leafGlow: THREE.CanvasTexture | null = null;
/** How a lit shade looks: brightest level with its bulb, falling away to the hems. Laid on by height. */
export function shadeGlowMap() {
  if (shadeGlow || typeof document === "undefined") return shadeGlow;
  return (shadeGlow = glowMap([[0, 0.62], [0.05, 0.7], [0.2, 0.88], [0.45, 1], [0.65, 0.94], [0.85, 0.76], [0.95, 0.64], [1, 0.58]]));
}

/** How leaves and slats round a bulb look: bright where they are near it or behind another, only just lit at the outside. */
export function leafGlowMap() {
  if (leafGlow || typeof document === "undefined") return leafGlow;
  return (leafGlow = glowMap([[0, 0.92], [0.35, 0.72], [0.7, 0.46], [1, 0.3]]));
}

function glowMap(levels: Array<[number, number]>) {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createLinearGradient(0, 128, 0, 0);
  for (const [t, v] of levels) g.addColorStop(t, `rgb(${v * 255},${v * 252},${v * 246})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
