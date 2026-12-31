"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurniturePlacement } from "@/lib/types";
import { PICTURE_LIGHT_FINISHES, headLayout, pictureLightLayout, ringLayout, trackHeads } from "@/lib/furniture/lights";
import { dressingMirror, mirrorBulbs, mirrorEdge } from "@/lib/furniture/dressingTable";
import { StyledBulbs, useGlow } from "./Bulb";
import { BulbInHolder, CeilingRose, LampShade, MetalHood, Standard, useLining } from "./lampParts";
import { Shape, drum, smooth, tube, turned, type P2 } from "./shaping";

type Mats = Record<"main" | "accent" | "metal" | "glow" | "bulb", THREE.MeshStandardMaterial>;
type V3 = [number, number, number];

/** A round bar between two points. */
function Rod({ a, b, r = 0.6, m }: { a: V3; b: V3; r?: number; m: THREE.Material }) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const len = dir.length();
  if (len < 0.05) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return (
    <mesh position={from.add(to).multiplyScalar(0.5)} quaternion={q} material={m} castShadow>
      <cylinderGeometry args={[r, r, len, 18]} />
    </mesh>
  );
}

/** A bar bent through several points. */
function Bent({ points, r, m }: { points: V3[]; r: number; m: THREE.Material }) {
  const key = points.flat().join(",");
  const geometry = React.useMemo(
    () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 56, r, 16),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, r],
  );
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow />;
}

function Disc({ at, r, h, m, top = r }: { at: V3; r: number; h: number; m: THREE.Material; top?: number }) {
  return (
    <group position={[at[0], at[1] - h / 2, at[2]]}>
      <Shape id={`disc${r},${top},${h}`} make={() => drum(r, 0, h, { top })} m={m} />
    </group>
  );
}

function Ball({ at, r, m }: { at: V3; r: number; m: THREE.Material }) {
  return (
    <mesh position={at} material={m}>
      <sphereGeometry args={[r, 40, 26]} />
    </mesh>
  );
}

/** A metal shade, open at the bottom, with its bulb inside. `y` is the open edge. */
function Hood({ x, y, z, r, h, m, bulb, metal, dome }: { x: number; y: number; z: number; r: number; h: number; m: THREE.Material; bulb: THREE.Material; metal: THREE.Material; dome?: boolean }) {
  const lining = useLining();
  const b = Math.min(3, r * 0.4, h * 0.22);
  return (
    <group position={[x, y, z]}>
      <MetalHood r={r} h={h} dome={dome} m={m} inside={lining} />
      <BulbInHolder y={h * 0.32} r={b} glass={bulb} metal={metal} />
    </group>
  );
}

/** Cord and ceiling rose above a hanging fitting. */
function Cords({ at, top, m, r = 0.25 }: { at: Array<[number, number, number]>; top: number; m: THREE.Material; r?: number }) {
  return <>{at.map(([x, y, z], i) => <Rod key={i} a={[x, y, z]} b={[x, top, z]} r={r} m={m} />)}</>;
}

/** The fittings with a design of their own (params.lampStyle), and the light sold on its own for over a picture. */
export function StyledLamp({ p, m, ceilingCm }: { p: FurniturePlacement; m: Mats; ceilingCm: number }) {
  return (
    <group>
      <Body p={p} m={m} ceilingCm={ceilingCm} />
      <StyledBulbs p={p} />
    </group>
  );
}

function Body({ p, m, ceilingCm }: { p: FurniturePlacement; m: Mats; ceilingCm: number }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  // the ceiling, in the fitting's own frame
  const top = Math.max(h, ceilingCm - p.elevationCm);
  if (p.params.lamp === "picture") return <PictureLightBody w={w} y={h - 1.8} z={d / 2 - 1.5} back={-d / 2} foot={Math.min(h * 0.3, 3)} arms={w > 40 ? 2 : 1} metal={m.metal} bulb={m.bulb} />;
  switch (p.params.lampStyle) {
    case "chandelier": {
      const R = Math.min(w, d) / 2 - 2.5;
      const cupY = h * 0.45;
      return (
        <group>
          <Cords at={[[0, h - 2, 0]]} top={top} m={m.metal} r={0.4} />
          <CeilingRose y={top} r={6.5} m={m.metal} />
          {/* the turned column: finial, bowl, waist, and a ring for the chain */}
          <Shape
            id={`column${h}`}
            make={() => turned([[0, 0], ...smooth([[0.6, 0.4], [1.8, 1.8], [1.1, 3.6], [0.7, h * 0.1], [h * 0.07, h * 0.17], [h * 0.078, h * 0.22], [h * 0.04, h * 0.28], [1.2, h * 0.34], [1.3, h * 0.5], [2.9, h * 0.6], [3, h * 0.64], [1.3, h * 0.72], [0.9, h * 0.86], [1.6, h * 0.92], [0.8, h * 0.98]], 70), [0, h]], 40)}
            m={m.metal}
          />
          <Shape
            id={`arms${R},${h}`}
            make={() =>
              Array.from({ length: 6 }, (_, i) => {
                const a = (i * Math.PI) / 3;
                const [c, s] = [Math.cos(a), Math.sin(a)];
                const on = (u: number, y: number): V3 => [c * R * u, y, s * R * u];
                return [
                  tube([on(0.04, h * 0.24), on(0.2, h * 0.3), on(0.42, h * 0.2), on(0.68, h * 0.14), on(0.9, h * 0.22), on(1, cupY - 1.4)], 0.55, { n: 36 }),
                  // a small scroll where the arm leaves the column
                  tube([on(0.24, h * 0.29), on(0.34, h * 0.36), on(0.25, h * 0.41), on(0.19, h * 0.36), on(0.24, h * 0.335)], 0.32, { seg: 8 }),
                  // the pan that catches the wax, and the cup
                  turned([[0, -1.6], ...smooth([[0.8, -1.5], [1.2, -0.7], [2.3, 0], [2.5, 0.5]], 12), [2.3, 0.45], [1.5, 0.05], [1.5, 0.05], [1.45, 1.6], [1.45, 1.6], [0, 1.6]] as P2[], 28, on(1, cupY - 0.4)),
                ];
              }).flat()
            }
            m={m.metal}
          />
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i * Math.PI) / 3;
            const [x, z] = [Math.cos(a) * R, Math.sin(a) * R];
            return (
              <group key={i}>
                <Disc at={[x, cupY + h * 0.07, z]} r={1.1} h={h * 0.13} m={m.main} />
                <BulbInHolder x={x} y={cupY + h * 0.135 + 2.9} z={z} r={1.45} up candle glass={m.bulb} metal={m.metal} />
              </group>
            );
          })}
        </group>
      );
    }
    case "cluster": {
      const r = Math.min(w, d) * 0.21;
      const R = Math.min(w, d) / 2 - r;
      const globes: V3[] = [0, 1, 2].map((i) => {
        const a = Math.PI / 6 + (i * 2 * Math.PI) / 3;
        return [Math.cos(a) * R, r + ((h - 2 * r) * i) / 2, Math.sin(a) * R];
      });
      return (
        <group>
          <Disc at={[0, top - 1.2, 0]} r={Math.min(w, d) * 0.36} h={2.4} m={m.metal} />
          <Cords at={globes.map(([x, y, z]) => [x, y + r, z])} top={top} m={m.metal} />
          {globes.map((g, i) => (
            <group key={i}>
              <Ball at={g} r={r} m={m.glow} />
              <Shape id={`cap${g.join()},${r}`} make={() => turned([[r * 0.42, -r * 0.08], [r * 0.42, -r * 0.08], [r * 0.42, r * 0.1], [r * 0.36, r * 0.16], [r * 0.16, r * 0.2], [r * 0.14, r * 0.42], [0, r * 0.42]], 32, [g[0], g[1] + r * 0.98, g[2]])} m={m.metal} />
            </group>
          ))}
        </group>
      );
    }
    case "row": {
      const r = Math.min(d / 2, w * 0.13);
      const xs = [-1, 0, 1].map((i) => i * (w / 2 - r));
      return (
        <group>
          <mesh position={[0, top - 1.2, 0]} material={m.metal}>
            <boxGeometry args={[w * 0.8, 2.4, 6]} />
          </mesh>
          {xs.map((x) => (
            <group key={x}>
              <Rod a={[x, h * 0.9, 0]} b={[x * 0.86, top - 2, 0]} r={0.25} m={m.metal} />
              <Hood x={x} y={0} z={0} r={r} h={h * 0.78} m={m.main} bulb={m.bulb} metal={m.metal} dome />
              <Disc at={[x, h * 0.86, 0]} r={2} top={1.3} h={h * 0.26} m={m.metal} />
            </group>
          ))}
        </group>
      );
    }
    case "bar":
      return (
        <group>
          <mesh position={[0, h / 2 + 0.3, 0]} material={m.main} castShadow>
            <boxGeometry args={[w, h - 0.6, d]} />
          </mesh>
          <mesh position={[0, 0.3, 0]} material={m.bulb}>
            <boxGeometry args={[w - 2, 0.6, Math.max(1, d - 2)]} />
          </mesh>
          <Cords at={[[-w * 0.4, h, 0], [w * 0.4, h, 0]]} top={top} m={m.metal} r={0.15} />
          {[-w * 0.4, w * 0.4].map((x) => <Disc key={x} at={[x, top - 0.8, 0]} r={3} h={1.6} m={m.metal} />)}
        </group>
      );
    case "flush": {
      const r = Math.min(w, d) / 2;
      return (
        <group>
          <Shape id={`rim${r},${h}`} make={() => turned([[r * 0.93, h * 0.28], [r * 0.93, h * 0.22], [r * 0.95, h * 0.2], [r * 0.99, h * 0.2], [r, h * 0.26], [r, h - 0.3], [r - 0.3, h], [r - 0.3, h], [0, h]], 64)} m={m.metal} />
          {/* a softly bowed opal diffuser */}
          <Shape id={`opal${r},${h}`} make={() => turned(smooth([[0, 0], [r * 0.5, h * 0.03], [r * 0.82, h * 0.12], [r * 0.935, h * 0.27]], 24), 64)} m={m.glow} shadow={false} />
        </group>
      );
    }
    case "track": {
      const t = ((p.light?.tiltDeg ?? 0) * Math.PI) / 180;
      const len = h * 0.62;
      const r = Math.min(3.6, d * 0.36);
      return (
        <group>
          <mesh position={[0, h - 1, 0]} material={m.metal}>
            <boxGeometry args={[w, 2, 3.4]} />
          </mesh>
          {trackHeads(w).map((x) => (
            <group key={x} position={[x, h * 0.55, 0]}>
              <Rod a={[0, 0, 0]} b={[0, h * 0.45 - 2, 0]} r={0.6} m={m.metal} />
              <group rotation={[-t, 0, 0]}>
                {/* a can with cooling grooves at the back, its lens set just inside the rim */}
                <Shape
                  id={`head${r},${len}`}
                  make={() => turned([[r * 0.82, -len / 2 + 0.9], [r * 0.86, -len / 2], [r * 0.86, -len / 2], [r * 0.97, -len / 2], [r, -len / 2 + 0.3], ...Array.from({ length: 4 }, (_, i): P2[] => [[r, len * (0.16 + i * 0.07)], [r, len * (0.16 + i * 0.07)], [r * 0.9, len * (0.17 + i * 0.07)], [r * 0.9, len * (0.205 + i * 0.07)], [r, len * (0.215 + i * 0.07)], [r, len * (0.215 + i * 0.07)]]).flat(), [r * 0.94, len / 2], [r * 0.94, len / 2], [0, len / 2]], 40)}
                  m={m.main}
                />
                <Disc at={[0, -len / 2 + 0.2, 0]} r={r * 0.84} h={0.5} m={m.bulb} />
              </group>
            </group>
          ))}
        </group>
      );
    }
    case "upDown": {
      const r = Math.min(w / 2, d / 2 - 1);
      return (
        <group>
          <mesh position={[0, h / 2, -d / 2 + 0.6]} material={m.metal}>
            <boxGeometry args={[w * 0.7, h * 0.6, 1.2]} />
          </mesh>
          <Rod a={[0, h / 2, -d / 2]} b={[0, h / 2, 0]} r={1} m={m.metal} />
          <Disc at={[0, h / 2, 1]} r={r} h={h - 0.4} m={m.main} />
          <Disc at={[0, h - 0.1, 1]} r={r * 0.82} h={0.3} m={m.bulb} />
          <Disc at={[0, 0.1, 1]} r={r * 0.82} h={0.3} m={m.bulb} />
        </group>
      );
    }
    case "swing": {
      const s = headLayout(p);
      const y = h * 0.82;
      const back = -d / 2;
      return (
        <group>
          <mesh position={[0, h * 0.75, back + 0.7]} material={m.metal}>
            <boxGeometry args={[Math.min(8, w * 0.5), h * 0.5, 1.4]} />
          </mesh>
          <Rod a={[0, y, back]} b={[0, y, s.z]} r={0.6} m={m.metal} />
          <Ball at={[0, y, (back + s.z) / 2]} r={1.2} m={m.metal} />
          <Rod a={[0, y, s.z]} b={[0, s.y + s.h, s.z]} r={0.6} m={m.metal} />
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} metal={m.metal} />
        </group>
      );
    }
    case "arc": {
      const s = headLayout(p);
      const r = Math.min(d / 2, w * 0.18);
      const x0 = -w / 2 + r;
      return (
        <group>
          <Disc at={[x0, 2.5, 0]} r={r} h={5} m={m.accent} />
          <Disc at={[x0, 6.5, 0]} r={2} top={1.5} h={4} m={m.metal} />
          <Bent r={1.1} m={m.metal} points={[[x0, 4, 0], [x0, h * 0.55, 0], [x0 + w * 0.12, h * 0.86, 0], [x0 + w * 0.36, h - 1.2, 0], [s.x - w * 0.07, h * 0.94, 0], [s.x, s.y + s.h, 0]]} />
          <Hood x={s.x} y={s.y} z={0} r={s.r} h={s.h} m={m.main} bulb={m.bulb} metal={m.metal} dome />
        </group>
      );
    }
    case "tripod": {
      const shadeH = Math.min(35, h * 0.24);
      const joint = h - shadeH - 6;
      const R = Math.min(w, d) / 2 - 1.5;
      const r = Math.min(w, d) * 0.4;
      const style = p.params.shade ?? "drum";
      return (
        <group>
          {[0, 1, 2].map((i) => {
            const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
            const at = (u: number, out = 0): V3 => [Math.cos(a) * (R + (2.6 - R) * u + out), 0.6 + (joint - 0.6) * u, Math.sin(a) * (R + (2.6 - R) * u + out)];
            return (
              <group key={i}>
                <mesh position={new THREE.Vector3(...at(0.5))} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...at(1)).sub(new THREE.Vector3(...at(0))).normalize())} material={m.accent} castShadow receiveShadow>
                  <cylinderGeometry args={[1.55, 0.95, new THREE.Vector3(...at(1)).distanceTo(new THREE.Vector3(...at(0))), 20]} />
                </mesh>
                <Rod a={at(0)} b={at(0.03)} r={1.12} m={m.metal} />
                <Rod a={at(0.42)} b={[0, 0.6 + (joint - 0.6) * 0.42, 0]} r={0.3} m={m.metal} />
              </group>
            );
          })}
          <Disc at={[0, joint, 0]} r={3.8} h={2.4} m={m.metal} />
          <Rod a={[0, joint, 0]} b={[0, h - shadeH * 0.8, 0]} r={0.8} m={m.metal} />
          <LampShade style={style} r={r} h={shadeH} y0={h - shadeH} m={m.glow} solid={m.main} metal={m.metal} />
          <BulbInHolder y={h - shadeH * 0.5} r={2.8} up glass={m.bulb} metal={m.metal} />
        </group>
      );
    }
    case "reading": {
      const s = headLayout(p);
      const base = Math.min(w / 2, 13);
      const z0 = -d / 2 + base;
      return (
        <group>
          <Standard r={base} h={h - 0.2} z={z0} m={m.metal} />
          <Rod a={[0, h - 1, z0]} b={[0, h - 1, s.z]} r={0.7} m={m.metal} />
          <Rod a={[0, h - 1, s.z]} b={[0, s.y + s.h, s.z]} r={0.7} m={m.metal} />
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} metal={m.metal} />
        </group>
      );
    }
    case "desk": {
      const s = headLayout(p);
      const base = Math.min(w / 2, d * 0.2);
      const z0 = -d / 2 + base;
      const elbow: V3 = [0, h * 0.58, z0 - base * 0.4];
      return (
        <group>
          <Disc at={[0, 1, z0]} r={base} h={2} m={m.main} />
          <Rod a={[0, 2, z0]} b={elbow} r={0.7} m={m.metal} />
          <Ball at={elbow} r={1.3} m={m.metal} />
          <Rod a={elbow} b={[0, h - 1, s.z - s.r * 0.3]} r={0.7} m={m.metal} />
          <Rod a={[0, h - 1, s.z - s.r * 0.3]} b={[0, s.y + s.h, s.z]} r={0.9} m={m.metal} />
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} metal={m.metal} />
        </group>
      );
    }
    case "mushroom": {
      const r = Math.min(w, d) / 2;
      return (
        <group>
          {/* one blown stem that swells into its foot, and a cap that rolls under at the edge */}
          <Shape id={`stem${r},${h}`} make={() => turned([[0, 0], [r * 0.58, 0], ...smooth([[r * 0.61, h * 0.012], [r * 0.56, h * 0.05], [r * 0.34, h * 0.16], [r * 0.24, h * 0.34], [r * 0.27, h * 0.5], [r * 0.38, h * 0.62]], 30)], 48)} m={m.accent} />
          <Shape id={`cap${r},${h}`} make={() => turned(smooth([[r * 0.4, h * 0.585], [r * 0.8, h * 0.545], [r * 0.96, h * 0.56], [r, h * 0.62], [r * 0.93, h * 0.75], [r * 0.7, h * 0.9], [r * 0.36, h * 0.98], [0, h]], 44), 56)} m={m.glow} shadow={false} />
        </group>
      );
    }
    case "ring": {
      const { y, r, tube } = ringLayout(p);
      const base = Math.min(d / 2, w * 0.36);
      return (
        <group>
          <Disc at={[0, 0.8, 0]} r={base} top={base * 0.96} h={1.6} m={m.metal} />
          <Rod a={[0, 1.4, 0]} b={[0, y - r - tube * 0.4, 0]} r={0.7} m={m.metal} />
          {/* the ring faces the front: a dark back with the lit tube set into it */}
          <mesh position={[0, y, -tube * 0.35]} scale={[1, 1, 0.8]} material={m.metal} castShadow>
            <torusGeometry args={[r, tube, 14, 56]} />
          </mesh>
          <mesh position={[0, y, tube * 0.2]} scale={[1, 1, 0.8]} material={m.bulb}>
            <torusGeometry args={[r, tube * 0.86, 14, 56]} />
          </mesh>
        </group>
      );
    }
    default:
      return null;
  }
}

/** The lights on a dressing table's mirror (params.mirrorLights), on its frame. One mesh, however many bulbs. */
export function DressingMirrorLights({ p, m }: { p: FurniturePlacement; m: Pick<Mats, "glow" | "bulb"> }) {
  useGlow(p, m);
  const mirror = dressingMirror(p);
  const key = mirror ? [mirror.w, mirror.h, mirror.band, mirror.shape].join() : "";
  const strips = p.params.mirrorLights === "strips";
  const geometry = React.useMemo(() => {
    if (!mirror) return null;
    const { w, h, band } = mirror;
    const curved = mirror.shape === "round" || mirror.shape === "arch";
    const parts = strips && curved
      ? [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorEdge(mirror, band / 2).slice(0, mirror.shape === "round" ? -1 : undefined).map(([x, y]) => new THREE.Vector3(x, y, 0.2)), mirror.shape === "round"), 96, band * 0.24, 8, mirror.shape === "round")]
      : strips
      ? [-1, 1].map((s) => new THREE.BoxGeometry(band * 0.5, h - 2 * band, 1.2).translate((s * (w - band)) / 2, h / 2, 0.6))
      : mirrorBulbs(mirror).map(([x, y]) => new THREE.SphereGeometry(band * 0.36, 16, 12).translate(x, y, band * 0.25));
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return merged;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, strips]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!mirror || !geometry) return null;
  return (
    <group>
      <mesh position={[0, mirror.y, mirror.z + mirror.d / 2]} geometry={geometry} material={m.bulb} />
      <StyledBulbs p={p} />
    </group>
  );
}

/** The slim tube on its arms: `y` and `z` are the tube's middle, `back` the wall, `foot` where the arms are fixed. */
function PictureLightBody({ w, y, z, back, foot, arms, metal, bulb }: { w: number; y: number; z: number; back: number; foot: number; arms: number; metal: THREE.Material; bulb: THREE.Material }) {
  const xs = arms === 2 ? [-w * 0.3, w * 0.3] : [0];
  return (
    <group>
      {xs.map((x) => (
        <group key={x}>
          <Bent r={0.45} m={metal} points={[[x, foot, back + 0.5], [x, y + 0.6, back + (z - back) * 0.3], [x, y + 1.6, back + (z - back) * 0.7], [x, y + 0.8, z]]} />
          <mesh position={[x, foot, back + 0.5]} material={metal}>
            <boxGeometry args={[3, 3, 1]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, y, z]} rotation={[0, 0, Math.PI / 2]} material={metal} castShadow>
        <cylinderGeometry args={[1.5, 1.5, w, 20]} />
      </mesh>
      {/* the lit slot, on the side of the tube that faces the picture */}
      <mesh position={[0, y - 1.1, z - 0.6]} rotation={[0.45, 0, 0]} material={bulb}>
        <boxGeometry args={[w - 1.5, 0.9, 1.3]} />
      </mesh>
    </group>
  );
}

/** The light above a picture that has one (params.pictureLight): it sticks out over the frame, whose size stays the picture's own. */
export function PictureLight({ p, m }: { p: FurniturePlacement; m: Pick<Mats, "glow" | "bulb"> }) {
  useGlow(p, m);
  const finish = PICTURE_LIGHT_FINISHES[p.params.pictureLightFinish ?? "brass"];
  const metal = React.useMemo(() => new THREE.MeshStandardMaterial({ color: finish.color, roughness: 0.4, metalness: finish.label === "White" ? 0.05 : 0.35 }), [finish]);
  React.useEffect(() => () => metal.dispose(), [metal]);
  const l = pictureLightLayout(p);
  return (
    <group>
      <PictureLightBody w={l.tube} y={l.y} z={l.z} back={-p.depthCm / 2} foot={p.heightCm + 1.5} arms={l.arms} metal={metal} bulb={m.bulb} />
      <StyledBulbs p={p} />
    </group>
  );
}
