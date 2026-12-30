"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import { boardGeometry, setGrain, type Grain } from "./board";
import type { LegStyle, ProceduralParams } from "@/lib/types";

/** Shapes the furniture models share, in centimetres, standing on y = 0. */

/** Box by extents in the local frame. With little or no rounding it is a board: eased edges, and grain along its longest side unless `grain` says. */
export function B({ x0, x1, y0, y1, z0, z1, m, r = 0, grain }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number; grain?: Grain }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return null;
  const pos: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  if (radius > 0.6) {
    return (
      <RoundedBox args={[w, h, d]} radius={radius} smoothness={3} position={pos} material={m} castShadow receiveShadow />
    );
  }
  return <mesh position={pos} geometry={boardGeometry(w, h, d, grain, x0 * 0.7 + y0 * 0.3 + z0 * 0.1)} material={m} dispose={null} castShadow receiveShadow />;
}

const UP = new THREE.Vector3(0, 1, 0);

/** A round bar from a to b, `r0` thick at a and `r1` at b. */
export function Bar({ a, b, r0, r1 = r0, m, seg = 12 }: { a: [number, number, number]; b: [number, number, number]; r0: number; r1?: number; m: THREE.Material; seg?: number }) {
  const from = new THREE.Vector3(...a);
  const along = new THREE.Vector3(...b).sub(from);
  const len = along.length();
  return <mesh position={from.addScaledVector(along, 0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(UP, along.normalize())} geometry={rodGeometry(r1, r0, len, seg)} material={m} dispose={null} castShadow receiveShadow />;
}

const rods = new Map<string, THREE.BufferGeometry>();
/** An upright round bar, its grain along it. Shared between bars alike. */
export function rodGeometry(top: number, bottom: number, len: number, seg: number) {
  return rod([top, bottom, len, seg], () => new THREE.CylinderGeometry(top, bottom, len, seg));
}
const turnedLeg = (size: number, h: number) => rod([size, h], () => new THREE.LatheGeometry(TURNED.map(([r, y]) => new THREE.Vector2((r * size) / 1.7, y * h)), 24));
function rod(size: number[], make: () => THREE.BufferGeometry) {
  const key = size.map((v) => v.toFixed(2)).join("|");
  let g = rods.get(key);
  if (!g) {
    if (rods.size > 200) rods.clear();
    rods.set(key, (g = setGrain(make(), "y", size[size.length - 1] * 1.7, size[0] * 9)));
  }
  return g;
}

/** A flat panel lying down, with rounded corners seen from above. */
export function Slab({ w, d, y0, y1, r, m }: { w: number; d: number; y0: number; y1: number; r: number; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const x = w / 2;
    const z = d / 2;
    const s = new THREE.Shape();
    s.moveTo(-x + r, -z);
    s.lineTo(x - r, -z);
    s.absarc(x - r, -z + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x, z - r);
    s.absarc(x - r, z - r, r, 0, Math.PI / 2, false);
    s.lineTo(-x + r, z);
    s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-x, -z + r);
    s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5, false);
    return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 12 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  }, [w, d, y0, y1, r]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}

/** Upholstery buttons in staggered rows over a w × h face at z = 0, centred. Drawn as one thing, however many there are. */
export function Buttons({ w, h, m }: { w: number; h: number; m: THREE.Material }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const spots = React.useMemo(() => {
    const cols = Math.max(2, Math.round(w / 17));
    const rows = Math.max(1, Math.round(h / 15));
    return Array.from({ length: rows }, (_, r) => {
      const n = cols - (r % 2);
      return Array.from({ length: n }, (_, c) => [((c + 0.5) / n - 0.5) * w * (n / cols), ((r + 0.5) / rows - 0.5) * h] as const);
    }).flat();
  }, [w, h]);
  React.useLayoutEffect(() => {
    const at = new THREE.Matrix4();
    spots.forEach(([x, y], i) => ref.current!.setMatrixAt(i, at.makeTranslation(x, y, 0)));
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh key={spots.length} ref={ref} args={[undefined, undefined, spots.length]} material={m}>
      <sphereGeometry args={[1.1, 10, 8]} />
    </instancedMesh>
  );
}

/** The outline of a turned wooden leg, as [radius, height] fractions. */
const TURNED: Array<[number, number]> = [[0.3, 0], [0.42, 0.05], [0.42, 0.1], [0.28, 0.14], [0.55, 0.42], [0.9, 0.66], [0.55, 0.72], [0.95, 0.76], [0.55, 0.8], [1, 0.84], [1, 1]];

export function Legs({ w, d, h, style, m, inset = 5, size = 4.5, offset = [0, 0] }: { w: number; d: number; h: number; style: LegStyle | undefined; m: THREE.Material; inset?: number; size?: number; offset?: [number, number] }) {
  if (h <= 0.5 || style === "none" || style === "plinth") return null;
  const xs = [offset[0] - w / 2 + inset, offset[0] + w / 2 - inset];
  const zs = [offset[1] - d / 2 + inset, offset[1] + d / 2 - inset];
  if (style === "sled") {
    // a flat bar running round each end, resting on the floor
    const t = Math.min(1.6, h * 0.3);
    return (
      <group>
        {xs.map((x) => (
          <group key={x}>
            <B x0={x - t} x1={x + t} y0={0} y1={t} z0={zs[0]} z1={zs[1]} m={m} />
            {h > 2 * t && <B x0={x - t} x1={x + t} y0={h - t} y1={h} z0={zs[0]} z1={zs[1]} m={m} />}
            {zs.map((z, i) => (
              <B key={z} x0={x - t} x1={x + t} y0={0} y1={h} z0={i ? z - t : z} z1={i ? z : z + t} m={m} />
            ))}
          </group>
        ))}
      </group>
    );
  }
  return (
    <group>
      {xs.flatMap((x, i) =>
        zs.map((z, k) => {
          const key = `${x}${z}`;
          // away from the middle of the piece
          const ox = i ? 1 : -1;
          const oz = k ? 1 : -1;
          if (style === "tapered")
            // thickest at the top, like any turned or tapered leg
            return <Bar key={key} a={[x, 0, z]} b={[x, h, z]} r0={size * 0.32} r1={size * 0.5} m={m} seg={20} />;
          if (style === "metal")
            return (
              <mesh key={key} position={[x, h / 2, z]} material={m} castShadow receiveShadow>
                <cylinderGeometry args={[0.8, 0.8, h, 10]} />
              </mesh>
            );
          if (style === "splayed") {
            // feet near the corners, tops tucked in
            const lean = Math.min(h * 0.22, w * 0.2, d * 0.2);
            return <Bar key={key} a={[x + ox * (inset - 2), 0, z + oz * (inset - 2)]} b={[x + ox * (inset - 2) - ox * lean, h, z + oz * (inset - 2) - oz * lean]} r0={size * 0.26} r1={size * 0.5} m={m} seg={20} />;
          }
          if (style === "hairpin") {
            const spread = Math.min(5, h * 0.3);
            return (
              <group key={key}>
                <Bar a={[x, 0.5, z]} b={[x - ox * spread, h, z]} r0={0.6} m={m} seg={8} />
                <Bar a={[x, 0.5, z]} b={[x, h, z - oz * spread]} r0={0.6} m={m} seg={8} />
                <mesh position={[x, 0.6, z]} material={m}>
                  <sphereGeometry args={[0.9, 10, 8]} />
                </mesh>
              </group>
            );
          }
          if (style === "turned")
            return <mesh key={key} geometry={turnedLeg(size, h)} position={[x, 0, z]} material={m} dispose={null} castShadow receiveShadow />;
          return <B key={key} x0={x - size / 2} x1={x + size / 2} y0={0} y1={h} z0={z - size / 2} z1={z + size / 2} m={m} />;
        }),
      )}
    </group>
  );
}

/** What holds a table's top up when it isn't four legs, up to y = h. */
export function TableBase({ kind, w, d, fit, h, m }: { kind: Exclude<NonNullable<ProceduralParams["tableBase"]>, "legs">; w: number; d: number; fit: number; h: number; m: THREE.Material }) {
  const s = Math.min(w, d);
  // long tables stand on two
  const xs = w > d * 1.7 ? [-w * 0.28, w * 0.28] : [0];
  const tulip = React.useMemo(() => ([[0, 0], [0.3, 0], [0.3, 0.02], [0.14, 0.07], [0.055, 0.22], [0.045, 0.5], [0.06, 0.75], [0.13, 0.95], [0.18, 1], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r * s, y * h)), [s, h]);
  if (kind === "pedestal")
    return (
      <group>
        {xs.map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, h / 2, 0]} material={m} castShadow>
              <cylinderGeometry args={[s * 0.08, s * 0.1, h, 24]} />
            </mesh>
            <mesh position={[0, 1, 0]} scale={[s * 0.3, 1, s * 0.3]} material={m} castShadow receiveShadow>
              <cylinderGeometry args={[1, 1, 2, 32]} />
            </mesh>
          </group>
        ))}
      </group>
    );
  if (kind === "tulip")
    return (
      <group>
        {xs.map((x) => (
          <mesh key={x} position={[x, 0, 0]} material={m} castShadow receiveShadow>
            <latheGeometry args={[tulip, 36]} />
          </mesh>
        ))}
      </group>
    );
  if (kind === "drum")
    return (
      <group>
        {xs.map((x) => (
          <mesh key={x} position={[x, h / 2, 0]} material={m} castShadow receiveShadow>
            <cylinderGeometry args={[s * 0.27, s * 0.27, h, 40]} />
          </mesh>
        ))}
      </group>
    );
  // `fit` keeps the feet under a round top
  const reach = (w * fit) / 2 - Math.min(22, w * 0.18) * fit;
  const ends = [-reach, reach];
  const foot = (d * fit) / 2 - Math.min(6, d * 0.12);
  const t = Math.min(6, s * 0.07);
  if (kind === "cross")
    return (
      <group>
        {ends.map((x) => (
          <group key={x}>
            <Beam a={[x, 0, -foot]} b={[x, h, foot]} t={t} m={m} />
            <Beam a={[x, 0, foot]} b={[x, h, -foot]} t={t} m={m} />
          </group>
        ))}
        <B x0={ends[0]} x1={ends[1]} y0={h / 2 - t / 2} y1={h / 2 + t / 2} z0={-t / 2} z1={t / 2} m={m} />
      </group>
    );
  // trestles: an A at each end and a beam between them
  return (
    <group>
      {ends.map((x) => (
        <group key={x}>
          <Beam a={[x, 0, -foot]} b={[x, h, -foot * 0.25]} t={t} m={m} />
          <Beam a={[x, 0, foot]} b={[x, h, foot * 0.25]} t={t} m={m} />
          <B x0={x - t / 2} x1={x + t / 2} y0={h * 0.3} y1={h * 0.3 + t} z0={-foot * 0.75} z1={foot * 0.75} m={m} />
        </group>
      ))}
      <B x0={ends[0]} x1={ends[1]} y0={h * 0.3} y1={h * 0.3 + t} z0={-t / 2} z1={t / 2} m={m} />
    </group>
  );
}

/** A square timber from a to b in a plane across the table; its ends finish level with a and b. */
function Beam({ a, b, t, m }: { a: [number, number, number]; b: [number, number, number]; t: number; m: THREE.Material }) {
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const lean = Math.atan2(dz, dy);
  // cut short so that its square ends stay between the floor and the top
  const len = Math.hypot(dy, dz) - t * Math.abs(Math.tan(lean)) * Math.cos(lean);
  return (
    <mesh position={[a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]} rotation={[lean, 0, 0]} material={m} castShadow receiveShadow>
      <boxGeometry args={[t, len, t]} />
    </mesh>
  );
}
