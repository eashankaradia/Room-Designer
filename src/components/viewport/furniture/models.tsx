"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * Procedural, dimension-driven furniture models.
 *
 * Every model is built in centimetres in a local frame with its origin at the
 * centre of the footprint on the floor: X = width, Y = height, Z = depth with the
 * front facing +Z. The overall bounding box always equals the stored width,
 * depth and height, so what you see is exactly what you measured.
 * These are approximations of real products, and the UI labels them as such.
 */

type Mats = {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  soft: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  mirror: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
};

function useMats(p: FurniturePlacement, photo?: THREE.Texture | null): Mats {
  const mats = React.useMemo<Mats>(() => {
    const main = new THREE.Color(p.color);
    return {
      main: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.6 }),
      accent: new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.45, metalness: isDark(p.accentColor) ? 0.3 : 0.05 }),
      fabric: photo ? new THREE.MeshStandardMaterial({ map: photo, roughness: 0.95 }) : new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.95 }),
      soft: new THREE.MeshStandardMaterial({ color: main.clone().offsetHSL(0, -0.03, 0.05), roughness: 0.95 }),
      wood: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.55 }),
      metal: new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.35, metalness: 0.8 }),
      white: new THREE.MeshStandardMaterial({ color: "#f3f0ea", roughness: 0.85 }),
      glow: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.9, emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0.35, side: THREE.DoubleSide }),
      mirror: new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 }),
      soil: new THREE.MeshStandardMaterial({ color: "#3b2f26", roughness: 1 }),
      leaf: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, flatShading: true }),
    };
  }, [p.color, p.accentColor, photo]);
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

function isDark(hex: string) {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.3;
}

/** Box by extents in the local frame. */
function B({ x0, x1, y0, y1, z0, z1, m, r = 0 }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return null;
  const pos: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  if (radius > 0.2) {
    return (
      <RoundedBox args={[w, h, d]} radius={radius} smoothness={3} position={pos} material={m} castShadow receiveShadow />
    );
  }
  return (
    <mesh position={pos} material={m} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

function Legs({ w, d, h, style, m, inset = 5, size = 4.5 }: { w: number; d: number; h: number; style: string | undefined; m: THREE.Material; inset?: number; size?: number }) {
  if (h <= 0.5 || style === "none" || style === "plinth") return null;
  const xs = [-w / 2 + inset, w / 2 - inset];
  const zs = [-d / 2 + inset, d / 2 - inset];
  return (
    <group>
      {xs.flatMap((x) =>
        zs.map((z) =>
          style === "tapered" ? (
            <mesh key={`${x}${z}`} position={[x, h / 2, z]} material={m} castShadow>
              <cylinderGeometry args={[size * 0.32, size * 0.5, h, 12]} />
            </mesh>
          ) : style === "metal" ? (
            <mesh key={`${x}${z}`} position={[x, h / 2, z]} material={m} castShadow>
              <cylinderGeometry args={[0.8, 0.8, h, 10]} />
            </mesh>
          ) : (
            <B key={`${x}${z}`} x0={x - size / 2} x1={x + size / 2} y0={0} y1={h} z0={z - size / 2} z1={z + size / 2} m={m} />
          ),
        ),
      )}
    </group>
  );
}

/* ---------------------------------- Seating --------------------------------- */

function Sofa({ p, m, single }: { p: FurniturePlacement; m: Mats; single?: boolean }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const chaise = single ? "none" : p.params.chaise ?? "none";
  const sd = chaise === "none" ? d : Math.min(d, p.params.seatDepthCm ?? 95);
  const legH = p.params.legs === "none" || p.params.legs === "plinth" ? 0 : Math.min(14, h * 0.15);
  const seatH = Math.min(p.params.seatHeightCm ?? 45, h - 10);
  const arms = p.params.arms ?? "both";
  const armW = Math.min(20, w * 0.12);
  const armH = Math.min(h, seatH + 20);
  const backT = Math.min(22, sd * 0.25);
  const left = arms === "both" || arms === "left";
  const right = arms === "both" || arms === "right";
  const ix0 = -w / 2 + (left ? armW : 0);
  const ix1 = w / 2 - (right ? armW : 0);
  const cushionT = Math.min(14, (seatH - legH) * 0.45);
  const baseTop = seatH - cushionT;
  const back = -d / 2;
  const front = back + sd;
  // chaise "right" as seen from the front of the sofa is the sofa's local -X end
  const chaiseW = Math.min(w * 0.4, 95);
  const cx0 = chaise === "right" ? ix0 : ix1 - chaiseW;
  const cx1 = chaise === "right" ? ix0 + chaiseW : ix1;
  const seatCount = Math.max(1, Math.min(4, Math.round((ix1 - ix0) / 75)));
  const seatW = (ix1 - ix0) / seatCount;

  return (
    <group>
      <Legs w={w} d={sd} h={legH} style={p.params.legs} m={m.accent} inset={6} size={5} />
      {chaise !== "none" && (
        <Legs w={chaiseW} d={d - sd} h={legH} style={p.params.legs} m={m.accent} inset={6} size={5} />
      )}
      {/* base frame */}
      <B x0={-w / 2} x1={w / 2} y0={legH} y1={baseTop} z0={back} z1={front} m={m.fabric} r={3} />
      {/* back */}
      <B x0={ix0} x1={ix1} y0={baseTop} y1={h - 2} z0={back} z1={back + backT * 0.6} m={m.fabric} r={4} />
      {/* arms */}
      {left && <B x0={-w / 2} x1={-w / 2 + armW} y0={legH} y1={armH} z0={back} z1={chaise === "right" ? d / 2 : front} m={m.fabric} r={5} />}
      {right && <B x0={w / 2 - armW} x1={w / 2} y0={legH} y1={armH} z0={back} z1={chaise === "left" ? d / 2 : front} m={m.fabric} r={5} />}
      {/* seat cushions */}
      {Array.from({ length: seatCount }, (_, i) => {
        const x0 = ix0 + i * seatW;
        const inChaise = chaise !== "none" && x0 + seatW / 2 > cx0 && x0 + seatW / 2 < cx1;
        if (inChaise) return null;
        return <B key={i} x0={x0 + 0.5} x1={x0 + seatW - 0.5} y0={baseTop} y1={seatH} z0={back + backT * 0.6} z1={front} m={m.soft} r={4} />;
      })}
      {/* back cushions */}
      {Array.from({ length: seatCount }, (_, i) => {
        const x0 = ix0 + i * seatW;
        return (
          <group key={`b${i}`} position={[x0 + seatW / 2, seatH, back + backT * 0.6]} rotation={[-0.12, 0, 0]}>
            <B x0={-seatW / 2 + 1} x1={seatW / 2 - 1} y0={0} y1={Math.max(5, h - seatH - 4)} z0={0} z1={backT * 0.75} m={m.soft} r={5} />
          </group>
        );
      })}
      {/* chaise */}
      {chaise !== "none" && (
        <>
          <B x0={cx0} x1={cx1} y0={legH} y1={baseTop} z0={front - 5} z1={d / 2} m={m.fabric} r={3} />
          <B x0={cx0 + 0.5} x1={cx1 - 0.5} y0={baseTop} y1={seatH} z0={back + backT * 0.6} z1={d / 2} m={m.soft} r={4} />
        </>
      )}
    </group>
  );
}

function DiningChair({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? 46, h - 5);
  const t = 4;
  return (
    <group>
      <Legs w={w} d={d} h={seatH - t} style={p.params.legs ?? "tapered"} m={m.wood} inset={3} size={3.5} />
      <B x0={-w / 2} x1={w / 2} y0={seatH - t} y1={seatH} z0={-d / 2} z1={d / 2} m={m.wood} r={1} />
      <B x0={-w / 2 + 2} x1={w / 2 - 2} y0={seatH} y1={seatH + 2.5} z0={-d / 2 + 4} z1={d / 2 - 2} m={m.fabric} r={1} />
      {[-1, 1].map((s) => (
        <B key={s} x0={s * (w / 2 - 2) - 1.6} x1={s * (w / 2 - 2) + 1.6} y0={seatH} y1={h} z0={-d / 2 + 0.5} z1={-d / 2 + 3.5} m={m.wood} />
      ))}
      <B x0={-w / 2 + 1} x1={w / 2 - 1} y0={h - 14} y1={h} z0={-d / 2} z1={-d / 2 + 3} m={m.wood} r={1} />
    </group>
  );
}

/* ---------------------------------- Tables ---------------------------------- */

function Table({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const top = Math.min(4, h * 0.12);
  const shape = p.params.shape ?? "rect";
  const legStyle = p.params.legs ?? "block";
  if (shape !== "rect") {
    return (
      <group>
        <mesh position={[0, h - top / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.wood} castShadow receiveShadow>
          <cylinderGeometry args={[1, 1, top, 48]} />
        </mesh>
        <mesh position={[0, (h - top) / 2, 0]} material={m.accent} castShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.08, Math.min(w, d) * 0.1, h - top, 24]} />
        </mesh>
        <mesh position={[0, 1, 0]} scale={[Math.min(w, d) * 0.3, 1, Math.min(w, d) * 0.3]} material={m.accent} castShadow receiveShadow>
          <cylinderGeometry args={[1, 1, 2, 32]} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={h - top} y1={h} z0={-d / 2} z1={d / 2} m={m.wood} r={0.8} />
      {p.category === "coffeeTable" && h > 30 && (
        <B x0={-w / 2 + 6} x1={w / 2 - 6} y0={h * 0.25} y1={h * 0.25 + 2} z0={-d / 2 + 6} z1={d / 2 - 6} m={m.wood} />
      )}
      <Legs w={w} d={d} h={h - top} style={legStyle} m={legStyle === "metal" ? m.metal : m.accent} inset={legStyle === "block" ? 5 : 6} size={legStyle === "block" ? 6 : 4.5} />
    </group>
  );
}

/* --------------------------------- Storage ---------------------------------- */

function Cabinet({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const style = p.params.legs ?? "plinth";
  const legH = style === "plinth" ? Math.min(7, h * 0.06) : style === "none" ? 0 : Math.min(p.category === "tvUnit" ? 12 : 16, h * 0.25);
  const fronts = p.params.fronts ?? "doors";
  const sections = Math.max(1, Math.round(p.params.sections ?? Math.max(1, Math.round(w / 60))));
  const gap = 0.4;
  const bodyY0 = legH;
  const frontZ = d / 2;
  const innerH = h - bodyY0 - 2;
  const colW = (w - 2) / sections;
  const handle = (x: number, y: number, vertical: boolean, len = 12) =>
    vertical ? (
      <B x0={x - 0.6} x1={x + 0.6} y0={y - len / 2} y1={y + len / 2} z0={frontZ + 1.6} z1={frontZ + 3.4} m={m.metal} />
    ) : (
      <B x0={x - len / 2} x1={x + len / 2} y0={y - 0.6} y1={y + 0.6} z0={frontZ + 1.6} z1={frontZ + 3.4} m={m.metal} />
    );

  const columns = Array.from({ length: sections }, (_, i) => {
    const x0 = -w / 2 + 1 + i * colW;
    const x1 = x0 + colW;
    const kind = fronts === "mixed" ? (sections >= 3 && i === Math.floor(sections / 2) ? "drawers" : "doors") : fronts;
    if (kind === "open") {
      return (
        <group key={i}>
          <B x0={x0 + gap} x1={x1 - gap} y0={bodyY0 + 1} y1={bodyY0 + 1 + innerH} z0={frontZ - 1.5} z1={frontZ - 1} m={m.main} />
          <B x0={x0 + 1} x1={x1 - 1} y0={bodyY0 + innerH / 2 - 1} y1={bodyY0 + innerH / 2 + 1} z0={-d / 2 + 2} z1={frontZ - 1} m={m.main} />
        </group>
      );
    }
    if (kind === "drawers") {
      const n = Math.max(1, Math.min(8, Math.round(innerH / (p.category === "chestOfDrawers" ? 20 : 18))));
      const dh = innerH / n;
      return (
        <group key={i}>
          {Array.from({ length: n }, (_, j) => {
            const y0 = bodyY0 + 1 + j * dh;
            return (
              <group key={j}>
                <B x0={x0 + gap} x1={x1 - gap} y0={y0 + gap} y1={y0 + dh - gap} z0={frontZ} z1={frontZ + 1.6} m={m.main} r={0.3} />
                {handle((x0 + x1) / 2, y0 + dh / 2, false, Math.min(14, colW * 0.4))}
              </group>
            );
          })}
        </group>
      );
    }
    const tall = p.category === "wardrobe";
    const hy = tall ? bodyY0 + Math.min(110, innerH * 0.55) : bodyY0 + innerH * 0.75;
    return (
      <group key={i}>
        <B x0={x0 + gap} x1={x1 - gap} y0={bodyY0 + 1 + gap} y1={bodyY0 + 1 + innerH - gap} z0={frontZ} z1={frontZ + 1.6} m={m.main} r={0.3} />
        {handle(i % 2 === 0 ? x1 - 4 : x0 + 4, hy, true, tall ? 28 : 12)}
      </group>
    );
  });

  return (
    <group>
      {style === "plinth" && legH > 0 && <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={0} y1={legH} z0={-d / 2 + 3} z1={frontZ - 4} m={m.accent} />}
      {style !== "plinth" && <Legs w={w} d={d} h={legH} style={style} m={style === "metal" ? m.metal : m.accent} inset={5} size={4.5} />}
      <B x0={-w / 2} x1={w / 2} y0={bodyY0} y1={h} z0={-d / 2} z1={frontZ} m={m.main} r={0.5} />
      {columns}
    </group>
  );
}

/* ----------------------------------- Bed ------------------------------------ */

function Bed({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const legH = 8;
  const frameTop = Math.min(32, h * 0.3);
  const head = 8;
  const mattressT = 22;
  const mw = w - 12;
  const md = d - head - 10;
  const mz0 = -d / 2 + head + 2;
  const mTop = frameTop + mattressT;
  const pillows = w >= 120 ? 2 : 1;
  const pw = (mw - 10) / pillows;
  return (
    <group>
      <Legs w={w} d={d} h={legH} style={p.params.legs ?? "block"} m={m.accent} inset={6} size={6} />
      <B x0={-w / 2} x1={w / 2} y0={legH} y1={frameTop} z0={-d / 2 + head} z1={d / 2} m={m.fabric} r={3} />
      <B x0={-w / 2} x1={w / 2} y0={legH} y1={h} z0={-d / 2} z1={-d / 2 + head} m={m.fabric} r={3} />
      <B x0={-mw / 2} x1={mw / 2} y0={frameTop} y1={mTop} z0={mz0} z1={mz0 + md} m={m.white} r={5} />
      {/* duvet over the lower two thirds */}
      <B x0={-mw / 2 - 3} x1={mw / 2 + 3} y0={frameTop + 6} y1={mTop + 4} z0={mz0 + md * 0.32} z1={mz0 + md + 3} m={m.accent} r={4} />
      {Array.from({ length: pillows }, (_, i) => {
        const x0 = -mw / 2 + 5 + i * pw;
        return <B key={i} x0={x0 + 2} x1={x0 + pw - 2} y0={mTop} y1={mTop + 13} z0={mz0 + 4} z1={mz0 + 40} m={m.white} r={6} />;
      })}
    </group>
  );
}

/* ---------------------------------- Soft ----------------------------------- */

function Rug({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = Math.max(0.5, p.heightCm);
  if ((p.params.shape ?? "rect") !== "rect") {
    return (
      <group>
        <mesh position={[0, h / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.accent} receiveShadow>
          <cylinderGeometry args={[1, 1, h, 64]} />
        </mesh>
        <mesh position={[0, h / 2 + 0.05, 0]} scale={[w / 2 - 8, 1, d / 2 - 8]} material={m.fabric} receiveShadow>
          <cylinderGeometry args={[1, 1, h, 64]} />
        </mesh>
      </group>
    );
  }
  const border = Math.min(10, w * 0.05, d * 0.05);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} />
      <B x0={-w / 2 + border} x1={w / 2 - border} y0={0} y1={h + 0.05} z0={-d / 2 + border} z1={d / 2 - border} m={m.fabric} />
    </group>
  );
}

function Curtains({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const panelW = w * 0.28;
  const folds = Math.max(3, Math.round(panelW / 9));
  const r = Math.min(d * 0.35, panelW / folds / 1.6);
  return (
    <group>
      {/* pole */}
      <mesh position={[0, h - 2, -d / 2 + 3]} rotation={[0, 0, Math.PI / 2]} material={m.metal} castShadow>
        <cylinderGeometry args={[1.4, 1.4, w, 12]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (w / 2 - panelW / 2), 0, -d / 2 + 4 + r]}>
          {Array.from({ length: folds }, (_, i) => (
            <mesh key={i} position={[-panelW / 2 + (i + 0.5) * (panelW / folds), (h - 4) / 2, (i % 2) * r * 0.6]} material={m.fabric} castShadow receiveShadow>
              <cylinderGeometry args={[r, r * 1.15, h - 4, 10, 1, true]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* --------------------------------- Lighting -------------------------------- */

function Lamp({ p, m, ceilingCm }: { p: FurniturePlacement; m: Mats; ceilingCm: number }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const kind = p.params.lamp ?? "floor";
  const shadeR = w / 2;
  if (kind === "pendant") {
    const cord = Math.max(0, ceilingCm - (p.elevationCm + h));
    return (
      <group>
        <mesh position={[0, h + cord / 2, 0]} material={m.metal}>
          <cylinderGeometry args={[0.3, 0.3, cord, 6]} />
        </mesh>
        <mesh position={[0, h / 2, 0]} material={m.glow} castShadow>
          <cylinderGeometry args={[shadeR * 0.35, shadeR, h, 32, 1, true]} />
        </mesh>
        <pointLight position={[0, h * 0.3, 0]} intensity={0.6} distance={0} decay={2} color="#ffd9a6" />
      </group>
    );
  }
  if (kind === "table") {
    const baseH = h * 0.5;
    return (
      <group>
        <mesh position={[0, baseH / 2, 0]} material={m.accent} castShadow>
          <sphereGeometry args={[Math.min(w * 0.28, baseH / 2), 24, 16]} />
        </mesh>
        <mesh position={[0, baseH + 2, 0]} material={m.metal}>
          <cylinderGeometry args={[0.6, 0.6, 4, 8]} />
        </mesh>
        <mesh position={[0, baseH + (h - baseH) / 2, 0]} material={m.glow} castShadow>
          <cylinderGeometry args={[shadeR * 0.7, shadeR, h - baseH, 32, 1, true]} />
        </mesh>
        <pointLight position={[0, baseH + (h - baseH) / 2, 0]} intensity={0.25} distance={0} decay={2} color="#ffd9a6" />
      </group>
    );
  }
  // floor lamp (also used for wall lights)
  const shadeH = Math.min(35, h * 0.22);
  return (
    <group>
      <mesh position={[0, 1.2, 0]} material={m.metal} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.4, w * 0.42, 2.4, 32]} />
      </mesh>
      <mesh position={[0, (h - shadeH) / 2, 0]} material={m.metal} castShadow>
        <cylinderGeometry args={[0.9, 0.9, h - shadeH, 10]} />
      </mesh>
      <mesh position={[0, h - shadeH / 2, 0]} material={m.glow} castShadow>
        <cylinderGeometry args={[shadeR * 0.75, shadeR, shadeH, 32, 1, true]} />
      </mesh>
      <pointLight position={[0, h - shadeH / 2, 0]} intensity={0.4} distance={0} decay={2} color="#ffd9a6" />
    </group>
  );
}

/* ---------------------------------- Others ---------------------------------- */

function Mirror({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = Math.max(1, p.depthCm);
  const h = p.heightCm;
  if (p.params.shape === "round" || p.params.shape === "oval") {
    return (
      <group position={[0, h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh scale={[w / 2, 1, h / 2]} material={m.main} castShadow>
          <cylinderGeometry args={[1, 1, d, 48]} />
        </mesh>
        <mesh position={[0, -d / 2 - 0.05, 0]} scale={[w / 2 - 3, 1, h / 2 - 3]} material={m.mirror}>
          <cylinderGeometry args={[1, 1, 0.2, 48]} />
        </mesh>
      </group>
    );
  }
  const f = Math.min(4, w * 0.06);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.main} />
      <B x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={d / 2} z1={d / 2 + 0.2} m={m.mirror} />
    </group>
  );
}

function Plant({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const potH = Math.min(40, h * 0.32);
  const potR = Math.min(w * 0.3, 22);
  const blobs = React.useMemo(() => {
    const rand = mulberry32(Math.round(w * 13 + h * 7));
    return Array.from({ length: 14 }, () => {
      const a = rand() * Math.PI * 2;
      const rr = rand() * w * 0.3;
      const y = potH + 8 + rand() * (h - potH - 14);
      const s = 7 + rand() * Math.min(14, w * 0.18);
      return { x: Math.cos(a) * rr, z: Math.sin(a) * rr, y, s };
    });
  }, [w, h, potH]);
  return (
    <group>
      <mesh position={[0, potH / 2, 0]} material={m.accent} castShadow receiveShadow>
        <cylinderGeometry args={[potR, potR * 0.8, potH, 24]} />
      </mesh>
      <mesh position={[0, potH - 1, 0]} material={m.soil}>
        <cylinderGeometry args={[potR - 1, potR - 1, 1, 24]} />
      </mesh>
      <mesh position={[0, potH + (h - potH) * 0.35, 0]} material={m.soil}>
        <cylinderGeometry args={[0.8, 1.2, (h - potH) * 0.7, 6]} />
      </mesh>
      {blobs.map((b, i) => (
        <mesh key={i} position={[b.x, Math.min(b.y, h - b.s * 0.6), b.z]} material={m.leaf} castShadow>
          <icosahedronGeometry args={[b.s, 0]} />
        </mesh>
      ))}
    </group>
  );
}

function Vase({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const points = React.useMemo(() => {
    const r = w / 2;
    return [
      [0, 0], [r * 0.6, 0], [r * 0.9, h * 0.12], [r, h * 0.4], [r * 0.7, h * 0.75], [r * 0.38, h * 0.9], [r * 0.45, h], [r * 0.4, h],
    ].map(([x, y]) => new THREE.Vector2(x, y));
  }, [w, h]);
  return (
    <mesh material={m.main} castShadow receiveShadow>
      <latheGeometry args={[points, 32]} />
    </mesh>
  );
}

/** A framed print or picture: the product photo on the front face. */
function Print({ p, m, photo }: { p: FurniturePlacement; m: Mats; photo: THREE.Texture }) {
  const w = p.widthCm;
  const d = Math.max(1, p.depthCm);
  const h = p.heightCm;
  const f = Math.min(3, w * 0.05, h * 0.05);
  const face = React.useMemo(() => new THREE.MeshStandardMaterial({ map: photo, roughness: 0.7 }), [photo]);
  React.useEffect(() => () => face.dispose(), [face]);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} />
      <mesh position={[0, h / 2, d / 2 + 0.06]} material={face}>
        <planeGeometry args={[w - 2 * f, h - 2 * f]} />
      </mesh>
    </group>
  );
}

/**
 * The generated model for a placement. `photo`, when given, is the product
 * photo: laid across a rug's top, or shown on the face of a print.
 */
export function FurnitureModel({ p, ceilingCm, photo }: { p: FurniturePlacement; ceilingCm: number; photo?: THREE.Texture | null }) {
  const m = useMats(p, p.category === "rug" ? photo : null);
  if (photo && p.category === "decoration") return <Print p={p} m={m} photo={photo} />;
  switch (p.category) {
    case "sofa":
      return <Sofa p={p} m={m} />;
    case "armchair":
      return <Sofa p={p} m={m} single />;
    case "diningChair":
      return <DiningChair p={p} m={m} />;
    case "coffeeTable":
    case "diningTable":
      return <Table p={p} m={m} />;
    case "tvUnit":
    case "sideboard":
    case "bedsideTable":
    case "wardrobe":
    case "chestOfDrawers":
      return <Cabinet p={p} m={m} />;
    case "bed":
      return <Bed p={p} m={m} />;
    case "rug":
      return <Rug p={p} m={m} />;
    case "curtains":
      return <Curtains p={p} m={m} />;
    case "lighting":
      return <Lamp p={p} m={m} ceilingCm={ceilingCm} />;
    case "mirror":
      return <Mirror p={p} m={m} />;
    case "plant":
      return <Plant p={p} m={m} />;
    case "decoration":
      return <Vase p={p} m={m} />;
    default:
      return <B x0={-p.widthCm / 2} x1={p.widthCm / 2} y0={0} y1={p.heightCm} z0={-p.depthCm / 2} z1={p.depthCm / 2} m={m.main} r={2} />;
  }
}
