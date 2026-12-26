"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurniturePlacement } from "@/lib/types";
import { PICTURE_LIGHT_FINISHES, headLayout, pictureLightLayout, ringLayout, trackHeads } from "@/lib/furniture/lights";
import { dressingMirror, mirrorBulbs, mirrorEdge } from "@/lib/furniture/dressingTable";
import { StyledBulbs, useGlow } from "./Bulb";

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
      <cylinderGeometry args={[r, r, len, 12]} />
    </mesh>
  );
}

/** A bar bent through several points. */
function Bent({ points, r, m }: { points: V3[]; r: number; m: THREE.Material }) {
  const key = points.flat().join(",");
  const geometry = React.useMemo(
    () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 40, r, 10),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, r],
  );
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow />;
}

function Disc({ at, r, h, m, top = r }: { at: V3; r: number; h: number; m: THREE.Material; top?: number }) {
  return (
    <mesh position={at} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[top, r, h, 36]} />
    </mesh>
  );
}

function Ball({ at, r, m }: { at: V3; r: number; m: THREE.Material }) {
  return (
    <mesh position={at} material={m}>
      <sphereGeometry args={[r, 28, 18]} />
    </mesh>
  );
}

/** A metal shade, open at the bottom, with its bulb inside. `y` is the open edge. */
function Hood({ x, y, z, r, h, m, bulb, dome }: { x: number; y: number; z: number; r: number; h: number; m: THREE.Material; bulb: THREE.Material; dome?: boolean }) {
  const shade = useDoubleSided(m as THREE.MeshStandardMaterial);
  return (
    <group position={[x, y, z]}>
      {dome ? (
        <mesh scale={[1, h / r, 1]} material={shade} castShadow>
          <sphereGeometry args={[r, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ) : (
        <mesh position={[0, h / 2, 0]} material={shade} castShadow>
          <cylinderGeometry args={[r * 0.4, r, h, 36, 1, true]} />
        </mesh>
      )}
      {!dome && <Disc at={[0, h, 0]} r={r * 0.4} h={0.6} m={m} />}
      <Ball at={[0, h * 0.32, 0]} r={Math.min(3.2, r * 0.42)} m={bulb} />
    </group>
  );
}

function useDoubleSided(m: THREE.MeshStandardMaterial) {
  const two = React.useMemo(() => {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    return c;
  }, [m]);
  React.useEffect(() => () => two.dispose(), [two]);
  return two;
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
          <Disc at={[0, top - 1, 0]} r={6} h={2} m={m.metal} />
          <Rod a={[0, h * 0.12, 0]} b={[0, h, 0]} r={1.1} m={m.metal} />
          <Ball at={[0, h * 0.62, 0]} r={3} m={m.metal} />
          <Ball at={[0, h * 0.2, 0]} r={h * 0.075} m={m.metal} />
          <Ball at={[0, 2, 0]} r={2} m={m.metal} />
          <Rod a={[0, 2, 0]} b={[0, h * 0.2, 0]} r={0.6} m={m.metal} />
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i * Math.PI) / 3;
            const c = Math.cos(a);
            const s = Math.sin(a);
            return (
              <group key={i}>
                <Bent r={0.6} m={m.metal} points={[[0, h * 0.24, 0], [c * R * 0.35, h * 0.16, s * R * 0.35], [c * R * 0.8, h * 0.2, s * R * 0.8], [c * R, cupY - 1, s * R]]} />
                <Disc at={[c * R, cupY - 0.4, s * R]} r={1.4} top={2.5} h={1.4} m={m.metal} />
                <Disc at={[c * R, cupY + h * 0.08, s * R]} r={1.1} h={h * 0.15} m={m.main} />
                <mesh position={[c * R, cupY + h * 0.2, s * R]} scale={[1, 1.9, 1]} material={m.bulb}>
                  <sphereGeometry args={[1.6, 14, 12]} />
                </mesh>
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
              <Disc at={[g[0], g[1] + r, g[2]]} r={r * 0.36} h={2.4} m={m.metal} />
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
              <Hood x={x} y={0} z={0} r={r} h={h * 0.78} m={m.main} bulb={m.bulb} dome />
              <Disc at={[x, h * 0.86, 0]} r={2.2} h={h * 0.28} m={m.metal} />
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
          <Disc at={[0, h * 0.6, 0]} r={r} h={h * 0.8} m={m.metal} />
          <Disc at={[0, h * 0.12, 0]} r={r * 0.9} top={r * 0.94} h={h * 0.24} m={m.glow} />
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
                <Disc at={[0, 0, 0]} r={r} h={len} m={m.main} />
                <Disc at={[0, -len / 2 - 0.1, 0]} r={r * 0.8} h={0.3} m={m.bulb} />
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
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} />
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
          <Bent r={1.1} m={m.metal} points={[[x0, 4, 0], [x0, h * 0.55, 0], [x0 + w * 0.12, h * 0.86, 0], [x0 + w * 0.36, h - 1.2, 0], [s.x - w * 0.07, h * 0.94, 0], [s.x, s.y + s.h, 0]]} />
          <Hood x={s.x} y={s.y} z={0} r={s.r} h={s.h} m={m.main} bulb={m.bulb} dome />
        </group>
      );
    }
    case "tripod": {
      const shadeH = Math.min(35, h * 0.24);
      const joint = h - shadeH - 6;
      const R = Math.min(w, d) / 2 - 1.5;
      const r = Math.min(w, d) * 0.4;
      const style = p.params.shade ?? "drum";
      const topR = style === "cone" ? r * 0.5 : r * 0.92;
      return (
        <group>
          {[0, 1, 2].map((i) => {
            const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
            return <Rod key={i} a={[Math.cos(a) * R, 0.6, Math.sin(a) * R]} b={[Math.cos(a) * 2, joint, Math.sin(a) * 2]} r={1.3} m={m.accent} />;
          })}
          <Disc at={[0, joint, 0]} r={3.6} h={3} m={m.accent} />
          <Rod a={[0, joint, 0]} b={[0, h - shadeH * 0.6, 0]} r={0.8} m={m.metal} />
          {style !== "none" && (
            <mesh position={[0, h - shadeH / 2, 0]} material={m.glow}>
              <cylinderGeometry args={[topR, r, shadeH, 40, 1, true]} />
            </mesh>
          )}
          <Ball at={[0, h - shadeH * 0.55, 0]} r={2.8} m={m.bulb} />
        </group>
      );
    }
    case "reading": {
      const s = headLayout(p);
      const base = Math.min(w / 2, 13);
      const z0 = -d / 2 + base;
      return (
        <group>
          <Disc at={[0, 1.2, z0]} r={base} h={2.4} m={m.metal} />
          <Rod a={[0, 2, z0]} b={[0, h - 1, z0]} r={0.9} m={m.metal} />
          <Rod a={[0, h - 1, z0]} b={[0, h - 1, s.z]} r={0.7} m={m.metal} />
          <Rod a={[0, h - 1, s.z]} b={[0, s.y + s.h, s.z]} r={0.7} m={m.metal} />
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} />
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
          <Hood x={0} y={s.y} z={s.z} r={s.r} h={s.h} m={m.main} bulb={m.bulb} />
        </group>
      );
    }
    case "mushroom": {
      const r = Math.min(w, d) / 2;
      return (
        <group>
          <Disc at={[0, 1, 0]} r={r * 0.62} top={r * 0.58} h={2} m={m.accent} />
          <Disc at={[0, h * 0.3, 0]} r={r * 0.34} top={r * 0.24} h={h * 0.56} m={m.accent} />
          <mesh position={[0, h * 0.54, 0]} scale={[1, (h * 0.46) / r, 1]} material={m.glow}>
            <sphereGeometry args={[r, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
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
