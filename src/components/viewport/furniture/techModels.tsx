"use client";

import * as React from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import type { DecorMats, Extras } from "./DecorModel";
import { Shape, block, drum, joined, moulded, smooth, tube, turned, type P2 } from "./shaping";

/**
 * Speakers, consoles and players, built the way the real ones are: drivers with
 * a rubber surround and a cone you can see into, grilles, buttons, ports round
 * the back. Each fills exactly width x depth x height, its front towards +Z.
 */

export type Props = { w: number; d: number; h: number; m: DecorMats; x: Extras };

/** A round part facing the front: its outline [radius, how far forward], its middle at (x, y, z). */
export const facing = (pts: P2[], x: number, y: number, z: number, seg = 40) => turned(pts, seg).rotateX(Math.PI / 2).translate(x, y, z);
/** An outline read from the middle outwards, turned over so that it faces the front. */
export const dish = (pts: P2[], x: number, y: number, z: number, seg = 40) => facing([...pts].reverse(), x, y, z, seg);
const ring = (r: number, t: number, x: number, y: number, z: number) => new THREE.TorusGeometry(r, t, 10, 48).translate(x, y, z);

let clothMap: THREE.CanvasTexture | null = null;
/** Speaker cloth: a fine open weave, about 4 mm to a repeat. */
function speakerCloth() {
  if (clothMap || typeof document === "undefined") return clothMap;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#8a8a8a";
  g.fillRect(0, 0, 64, 64);
  const rnd = mulberry32(5);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const v = 200 + rnd() * 55;
      g.fillStyle = `rgb(${v},${v},${v})`;
      if ((x + y) % 2) g.fillRect(x * 8, y * 8 + 1.5, 8, 5);
      else g.fillRect(x * 8 + 1.5, y * 8, 5, 8);
    }
  clothMap = new THREE.CanvasTexture(c);
  clothMap.colorSpace = THREE.SRGBColorSpace;
  clothMap.wrapS = clothMap.wrapT = THREE.RepeatWrapping;
  clothMap.anisotropy = 4;
  return clothMap;
}

/** The piece's own colour as speaker cloth; `u` and `v` say how many times the weave goes round and up. */
function useCloth(base: THREE.MeshStandardMaterial, u: number, v: number) {
  const mat = React.useMemo(() => {
    const map = speakerCloth()?.clone() ?? null;
    if (map) map.repeat.set(Math.max(1, Math.round(u)), Math.max(1, Math.round(v)));
    const c = base.clone();
    c.map = map;
    c.bumpMap = null;
    c.normalMap = null;
    c.roughnessMap = null;
    c.roughness = 1;
    c.metalness = 0;
    return c;
  }, [base, u, v]);
  React.useEffect(() => () => {
    mat.map?.dispose();
    mat.dispose();
  }, [mat]);
  return mat;
}

/** Laid on flat from the front: the weave the right way up on a panel. */
function flatUv(g: THREE.BufferGeometry, w: number, h: number) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / w + 0.5, p.getY(i) / h], i * 2);
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

export function Speaker({ w, d, h, m, x }: Props) {
  const woofer = Math.min(w * 0.38, h * 0.24);
  const tweeter = Math.min(w * 0.17, h * 0.1);
  const [wy, ty] = [h * 0.35, h * 0.76];
  const z = d / 2 - 0.9;
  const id = `${w},${d},${h}`;
  /** How far behind the front the cones reach. */
  const deep = Math.min(woofer * 0.4, d * 0.3);
  return (
    <group>
      <Shape id={`box${id}`} make={() => [block(-w / 2, w / 2, 0.5, h, -d / 2 + 0.6, z - deep, 0.35), ...[-1, 1].map((s) => block(s < 0 ? -w / 2 : w / 2 - 0.4, s < 0 ? -w / 2 + 0.4 : w / 2, 0.5, h, z - deep - 0.8, z, 0.15)), block(-w / 2, w / 2, h - 0.4, h, z - deep - 0.8, z, 0.15), block(-w / 2, w / 2, 0.5, 0.9, z - deep - 0.8, z, 0.15)]} m={m.main} />
      <Shape id={`baffle${id}`} make={() => {
        // the front board, cut for its two drivers
        const [a, b0, b1] = [w / 2 - 0.36, 0.86, h - 0.36];
        const face = new THREE.Shape([new THREE.Vector2(-a, b0), new THREE.Vector2(a, b0), new THREE.Vector2(a, b1), new THREE.Vector2(-a, b1)]);
        for (const [y, r] of [[wy, woofer * 0.88], [ty, tweeter * 0.9]]) face.holes.push(new THREE.Path().absarc(0, y, r, 0, Math.PI * 2, true));
        return [new THREE.ExtrudeGeometry(face, { depth: deep + 0.25, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, z - deep)];
      }} m={m.accent} />
      <Shape
        id={`rubber${id}`}
        make={() => [
          // the surround bulges between the frame and the cone
          ring(woofer * 0.79, woofer * 0.085, 0, wy, z + 0.42),
          ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(1.1, 0, 0.6, { x: sx * (w / 2 - 2.2), z: sz * (d / 2 - 3), seg: 16 }))),
          dish([[0, -2.4], [1.6, -2.4], [1.75, -0.2], [2.4, 0], [2.4, 0.2], [0, 0.2]], 0, h * 0.62, d / 2 - 0.55, 28).rotateY(Math.PI),
        ]}
        m={x.cone}
      />
      <Shape
        id={`cone${id}`}
        make={() => [
          dish(smooth([[woofer * 0.2, -woofer * 0.2], [woofer * 0.42, -woofer * 0.13], [woofer * 0.74, 0.35]], 14), 0, wy, z + 0.25, 48),
          dish(smooth([[0, 0.12 * woofer], [woofer * 0.12, 0.095 * woofer], [woofer * 0.22, 0]], 8), 0, wy, z + 0.2 - woofer * 0.18, 32),
          // the tweeter's flared mouth
          dish(smooth([[tweeter * 0.34, -0.35], [tweeter * 0.5, -0.2], [tweeter * 0.9, 0.32]], 8), 0, ty, z + 0.25, 40),
        ]}
        m={x.driver}
      />
      <Shape
        id={`metal${id}`}
        make={() => [
          dish([[woofer * 0.86, 0], [woofer * 0.88, 0.5], [woofer * 0.98, 0.5], [woofer, 0.38], [woofer, 0]], 0, wy, z + 0.2, 56),
          dish([[tweeter * 0.88, 0], [tweeter * 0.9, 0.5], [tweeter, 0.45], [tweeter, 0]], 0, ty, z + 0.2, 48),
          dish(smooth([[0, 0.42], [tweeter * 0.2, 0.36], [tweeter * 0.33, 0]], 8), 0, ty, z + 0.05, 28),
          ...Array.from({ length: 6 }, (_, i) => {
            const a = ((i + 0.5) / 6) * Math.PI * 2;
            return dish([[0, 0.12], [0.22, 0.1], [0.27, 0]], Math.cos(a) * woofer * 0.93, wy + Math.sin(a) * woofer * 0.93, z + 0.68, 10);
          }),
          // where the cable goes in at the back
          ...[-1, 1].map((s) => dish([[0, 0.6], [0.55, 0.6], [0.55, 0]], s * 1.4, h * 0.2, d / 2 - 0.6, 14).rotateY(Math.PI)),
        ]}
        m={x.steel}
      />
    </group>
  );
}

export function SmartSpeaker({ w, d, h, m, x }: Props) {
  const r = Math.min(w, d) / 2;
  const cloth = useCloth(m.fabric, (r * Math.PI * 2) / 3, h / 3);
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <Shape id={`foot${r}`} make={() => drum(r * 0.84, 0, 0.8)} m={x.cone} />
      <Shape id={`body${r},${h}`} make={() => turned(smooth([[r * 0.86, 0.5], [r * 0.97, h * 0.05], [r, h * 0.14], [r, h * 0.8], [r * 0.975, h * 0.93], [r * 0.9, h * 0.975]], 30), 56)} m={cloth} />
      <Shape id={`top${r},${h}`} make={() => turned([[r * 0.9, h * 0.968], [r * 0.9, h * 0.985], [r * 0.87, h], [r * 0.87, h], [r * 0.5, h * 0.994], [0, h * 0.99]], 56)} m={m.accent} />
      {/* louder, quieter, and the microphone switch */}
      <Shape
        id={`marks${r},${h}`}
        make={() => [
          block(-r * 0.6, -r * 0.36, h * 0.99, h * 0.9975, -0.1, 0.1, 0.02),
          block(r * 0.36, r * 0.6, h * 0.99, h * 0.9975, -0.1, 0.1, 0.02),
          block(r * 0.48 - 0.1, r * 0.48 + 0.1, h * 0.99, h * 0.9975, -r * 0.12, r * 0.12, 0.02),
          drum(0.28, h * 0.99, h * 0.008, { z: r * 0.5, seg: 14 }),
        ]}
        m={x.steel}
        shadow={false}
      />
    </group>
  );
}

export function Soundbar({ w, d, h, m, x }: Props) {
  const front = d / 2;
  const cap = Math.min(1.6, w * 0.03);
  const cloth = useCloth(m.accent, w / 3, h / 3);
  const id = `${w},${d},${h}`;
  return (
    <group>
      <Shape id={`shell${id}`} make={() => [block(-w / 2 + cap, w / 2 - cap, h * 0.86, h, -d / 2, front - 0.5, 0.35), block(-w / 2 + cap, w / 2 - cap, 0.5, h * 0.9, -d / 2, front - 1.2, 0.3), block(-w / 2, -w / 2 + cap, 0.5, h, -d / 2, front, 0.35), block(w / 2 - cap, w / 2, 0.5, h, -d / 2, front, 0.35)]} m={m.main} />
      {/* cloth stretched round the front, over its top edge */}
      <Shape id={`cloth${id}`} make={() => flatUv(block(-w / 2 + cap + 0.05, w / 2 - cap - 0.05, 0.75, h * 0.94, front - 2.4, front, 0.9), w, h)} m={cloth} />
      <Shape id={`feet${id}`} make={() => [-1, 1].map((s) => block(s * w * 0.36 - w * 0.06, s * w * 0.36 + w * 0.06, 0, 0.6, -d * 0.32, d * 0.3, 0.2))} m={x.cone} />
      <Shape id={`keys${id}`} make={() => [-3, -1, 1, 3].map((i) => drum(0.5, h - 0.03, 0.03, { x: i * 1.3, z: -d * 0.05, seg: 20 })).map((g) => g.translate(0, 0, 0))} m={x.steel} shadow={false} />
      <Shape id={`light${id}`} make={() => [0, 1, 2].map((i) => dish([[0, 0.05], [0.16, 0]], w * 0.42 - i * 1.1, h * 0.5, front, 10))} m={x.white} shadow={false} />
      {/* sockets in a recess behind */}
      <Shape id={`ports${id}`} make={() => [block(-w * 0.12, w * 0.12, h * 0.25, h * 0.62, -d / 2 - 0.01, -d / 2 + 0.3, 0.05)]} m={x.dark} shadow={false} />
    </group>
  );
}

let discMap: THREE.CanvasTexture | null = null;
/** A record from above: grooves, the shiny gaps between tracks, and a light catching them. */
function vinylMap() {
  if (discMap || typeof document === "undefined") return discMap;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0d0d0e";
  g.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(3);
  for (let r = 90; r < 250; r += 1.5) {
    const v = [128, 163, 201, 236].some((t) => Math.abs(r - t) < 2) ? 6 : 17 + rnd() * 12;
    g.strokeStyle = `rgb(${v},${v},${v + 1})`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(256, 256, r, 0, 7);
    g.stroke();
  }
  // the bow-tie of light every record shows
  for (const a of [0.6, 0.6 + Math.PI]) {
    const s = g.createConicGradient(a - 0.32, 256, 256);
    s.addColorStop(0, "rgba(255,255,255,0)");
    s.addColorStop(0.05, "rgba(255,255,255,0.16)");
    s.addColorStop(0.1, "rgba(255,255,255,0)");
    s.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = s;
    g.beginPath();
    g.arc(256, 256, 250, 0, 7);
    g.arc(256, 256, 88, 0, 7, true);
    g.fill();
  }
  discMap = new THREE.CanvasTexture(c);
  discMap.colorSpace = THREE.SRGBColorSpace;
  discMap.anisotropy = 8;
  return discMap;
}

export function RecordPlayer({ w, d, h, m, x }: Props) {
  const foot = Math.min(1.6, h * 0.11);
  const top = foot + h * 0.38;
  const r = Math.min(w * 0.36, d * 0.43);
  const cx = -w / 2 + r + w * 0.05;
  const cz = 0.2;
  const play = top + 1.75;
  const px = w / 2 - w * 0.115;
  const pz = -d / 2 + d * 0.2;
  // the needle on the first track
  const nx = cx + r * 0.62;
  const nz = cz + r * 0.6;
  const id = `${w},${d},${h}`;
  const disc = React.useMemo(() => new THREE.MeshStandardMaterial({ map: vinylMap(), roughness: 0.32, metalness: 0.1 }), []);
  React.useEffect(() => () => disc.dispose(), [disc]);
  const ly = top + 0.25;
  const arm = play + 1.5;
  return (
    <group>
      <Shape id={`feet${id}`} make={() => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(2.1, 0, foot + 0.1, { x: sx * (w / 2 - 4), z: sz * (d / 2 - 4), top: 1.8, seg: 24 })))} m={x.cone} />
      <Shape id={`plinth${id}`} make={() => block(-w / 2, w / 2, foot, top, -d / 2, d / 2, 0.45)} m={m.main} />
      <Shape
        id={`platter${id}`}
        make={() => [
          turned([[0, 0], [r, 0], [r, 0], [r, 0.25], [r * 0.985, 0.35], [r * 0.985, 0.8], [r, 0.9], [r, 1.2], [r, 1.2], [0, 1.2]], 72, [cx, top, cz]),
          drum(0.36, top + 1.2, 1.4, { x: cx, z: cz, seg: 14, top: 0.28 }),
          // the arm's pillar, its bearing and the weight behind it
          drum(2.6, top, 0.5, { x: px, z: pz }),
          drum(1.5, top + 0.4, arm - top - 0.7, { x: px, z: pz, seg: 28 }),
          tube([[px - 0.5, arm - 0.3, pz], [px + 0.5, arm - 0.3, pz]], 1, { seg: 16 }),
          tube([[px, arm, pz - 1.2], [px, arm, pz + 1], [px + 0.4, arm, pz + (nz - pz) * 0.42], [nx + 1.6, arm - 0.1, pz + (nz - pz) * 0.86], [nx + 0.5, arm - 0.35, nz - 0.4]], 0.32, { seg: 12, n: 40 }),
          // pitch slider's plate and the start button
          drum(1.5, top, 0.35, { x: w / 2 - 4.2, z: d / 2 - 4, seg: 28 }),
          drum(0.8, top, 0.35, { x: w / 2 - 8, z: d / 2 - 4, seg: 20 }),
        ]}
        m={x.steel}
      />
      <Shape id={`weight${id}`} make={() => [drum(1.35, 0, 2.2, { seg: 28 }).rotateX(Math.PI / 2).translate(px, arm, pz - 3.3), block(nx - 0.4, nx + 0.9, arm - 1.15, arm - 0.35, nz - 1.4, nz + 0.9, 0.18), block(nx - 0.1, nx + 0.55, play - 0.05, arm - 1.05, nz - 0.7, nz + 0.3, 0.1), ...[-1, 1].map((s) => block(s * w * 0.3 - 1.6, s * w * 0.3 + 1.6, top - 0.6, top + 0.9, -d / 2, -d / 2 + 0.9, 0.2))]} m={x.dark} />
      <mesh position={[cx, play - 0.24, cz]} rotation={[-Math.PI / 2, 0, 0]} material={disc} receiveShadow>
        <circleGeometry args={[r * 0.975, 72]} />
      </mesh>
      <Shape id={`edge${id}`} make={() => turned([[r * 0.97, top + 1.2], [r * 0.975, top + 1.2], [r * 0.985, play - 0.38], [r * 0.975, play - 0.24]], 72, [cx, 0, cz])} m={x.vinyl} />
      <Shape id={`label${id}`} make={() => [drum(r * 0.33, play - 0.25, 0.04, { x: cx, z: cz, seg: 40 })]} m={x.label} shadow={false} />
      <Shape id={`print${id}`} make={() => [new THREE.RingGeometry(r * 0.27, r * 0.285, 40).rotateX(-Math.PI / 2).translate(cx, play - 0.2, cz), block(cx - r * 0.17, cx + r * 0.17, play - 0.205, play - 0.198, cz - r * 0.17, cz - r * 0.12, 0.001), block(cx - r * 0.12, cx + r * 0.12, play - 0.205, play - 0.198, cz + r * 0.12, cz + r * 0.15, 0.001)]} m={x.pages} shadow={false} />
      {/* the smoked lid, closed: four sides and a top with some thickness to them */}
      <Shape
        id={`lid${id}`}
        make={() => {
          const t = 0.35;
          const [a, b] = [w / 2 - 0.3, d / 2 - 0.3];
          return [block(-a, a, h - t, h, -b, b, 0.15), block(-a, a, ly, h - t, b - t, b, 0.1), block(-a, a, ly, h - t, -b, -b + t, 0.1), block(-a, -a + t, ly, h - t, -b + t, b - t, 0.1), block(a - t, a, ly, h - t, -b + t, b - t, 0.1)];
        }}
        m={x.lid}
        shadow={false}
      />
    </group>
  );
}

export function Radio({ w, d, h, m, x }: Props) {
  const body = h * 0.84;
  const front = d / 2;
  const id = `${w},${d},${h}`;
  const [gx0, gx1] = [-w / 2 + 1.6, w * 0.1];
  const cloth = useCloth(m.accent, (gx1 - gx0) / 3, body / 3);
  const cx = w * 0.3;
  const cy = body * 0.63;
  const R = Math.min(w * 0.15, body * 0.27);
  return (
    <group>
      <Shape id={`case${id}`} make={() => [block(-w / 2, w / 2, 0.5, body, -d / 2, front - 0.7, 1.7)]} m={m.main} />
      <Shape id={`feet${id}`} make={() => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(0.8, 0, 0.7, { x: sx * (w / 2 - 3), z: sz * (d / 2 - 2.6), seg: 14 })))} m={x.cone} />
      <Shape id={`grille${id}`} make={() => { const g = block(gx0, gx1, 2, body - 1.6, front - 0.9, front - 0.45, 0.2); return flatUv(g.translate(-(gx0 + gx1) / 2, 0, 0), gx1 - gx0, body).translate((gx0 + gx1) / 2, 0, 0); }} m={cloth} />
      <Shape
        id={`trim${id}`}
        make={() => [
          tube([[gx0, 2, front - 0.5], [gx1, 2, front - 0.5]], 0.16, { seg: 8 }),
          tube([[gx0, body - 1.6, front - 0.5], [gx1, body - 1.6, front - 0.5]], 0.16, { seg: 8 }),
          tube([[gx0, 2, front - 0.5], [gx0, body - 1.6, front - 0.5]], 0.16, { seg: 8 }),
          tube([[gx1, 2, front - 0.5], [gx1, body - 1.6, front - 0.5]], 0.16, { seg: 8 }),
          dish([[R * 0.95, 0], [R * 0.96, 0.35], [R * 1.05, 0.3], [R * 1.07, 0]], cx, cy, front - 0.75, 48),
          // knobs with a milled edge
          ...[-1, 1].map((s) => joined([dish([[0, 1.05], [0.95, 1], [1.05, 0.88], [1.1, 0]], cx + s * R * 0.62, body * 0.19, front - 1.05, 24), ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return block(-0.07, 0.07, -0.07, 0.07, 0.1, 0.85, 0.02).translate(cx + s * R * 0.62 + Math.cos(a) * 1.08, body * 0.19 + Math.sin(a) * 1.08, front - 1.05); })])),
          ...[-1, 1].map((s) => drum(0.9, body - 0.3, 0.9, { x: s * w * 0.32, seg: 18 })),
        ]}
        m={x.steel}
      />
      <Shape id={`dial${id}`} make={() => dish([[0, 0.2], [R * 0.95, 0.2], [R * 0.95, 0]], cx, cy, front - 0.72, 48)} m={m.accent} />
      <Shape
        id={`marks${id}`}
        make={() => [
          ...Array.from({ length: 21 }, (_, i) => {
            const a = Math.PI * (1.2 - (i / 20) * 1.4);
            const long = i % 5 === 0;
            return block(-0.05, 0.05, R * (long ? 0.66 : 0.74), R * 0.84, 0, 0.03, 0.01).rotateZ(a - Math.PI / 2).translate(cx, cy, front - 0.52);
          }),
        ]}
        m={x.dark}
        shadow={false}
      />
      <Shape id={`needle${id}`} make={() => [block(-0.09, 0.09, -R * 0.12, R * 0.78, 0, 0.08, 0.02).rotateZ(-0.7).translate(cx, cy, front - 0.48), dish([[0, 0.16], [R * 0.1, 0.12], [R * 0.12, 0]], cx, cy, front - 0.48, 18)]} m={x.label} shadow={false} />
      {/* a strap for carrying it, held by its two studs */}
      <Shape id={`strap${id}`} make={() => { const pts = smooth([[0, body + 0.35], [w * 0.05, h - 0.9], [w * 0.14, h - 0.2], [w * 0.5, h - 0.2], [w * 0.59, h - 0.9], [w * 0.64, body + 0.35]], 30).map(([a, b]): [number, number, number] => [a - w * 0.32, b, 0]); return tube(pts, 0.2, { n: 40, seg: 10 }).scale(1, 1, 5); }} m={x.dark} />
    </group>
  );
}

/** A games controller about 15.5 wide, 5 high and 10 deep, at the middle of its foot. */
function controller() {
  // half of it: a full shoulder running down into a grip that turns inwards
  const half = (s: number) => {
    const rows: Array<[number, number, number, number, number]> = [[-4.3, 4.4, 3.3, 2.4, 0.75], [-3.6, 4.4, 3.2, 3.2, 1.35], [-2, 4.6, 3.1, 3.3, 1.6], [0, 4.9, 2.9, 2.9, 1.7], [1.8, 5.4, 2.5, 2.1, 1.6], [3.4, 5.9, 2, 1.65, 1.4], [4.6, 6.2, 1.65, 1.35, 1.2], [5.1, 6.25, 1.55, 0.7, 0.65]];
    const curve = (k: number) => new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[0], r[k], 0)));
    const cs = [1, 2, 3, 4].map(curve);
    const levels = Array.from({ length: 25 }, (_, i) => {
      const [cx, cy, rx, ry] = cs.map((c) => c.getPoint(i / 24).y);
      // lofted along the way it points, then laid down
      return { y: cs[0].getPoint(i / 24).x, x: s * cx, z: -cy, rx, rz: ry };
    });
    return moulded(levels, { seg: 32, bottom: true, top: true }).rotateX(Math.PI / 2);
  };
  const grips = [half(-1), half(1)];
  return {
    body: [...grips, block(-4.4, 4.4, 1.75, 4.62, -3.9, 1.7, 1)],
    dark: [
      ...[-1, 1].flatMap((s) => [
        // sticks in their wells, with a dished top
        turned([[1.5, 4.1], [1.45, 4.6], [1.2, 4.62]].reverse() as P2[], 28, [s * 2.55, 0, 1]),
        turned([[0, 5.25], [0.6, 5.28], [0.92, 5.45], [1.05, 5.36], [1, 5.15], [0.5, 5], [0.5, 4.3]].reverse() as P2[], 28, [s * 2.55, 0, 1]),
        // shoulder buttons
        block(s * 4.8 - 1.5, s * 4.8 + 1.5, 2.7, 4.1, -4.75, -3.4, 0.5),
      ]),
      // arrows on the left, four buttons on the right
      block(-5.75, -3.95, 4.55, 5.02, -1.95, -1.35, 0.12),
      block(-5.15, -4.55, 4.55, 5.02, -2.55, -0.75, 0.12),
      ...[[0, -0.95], [0.95, 0], [0, 0.95], [-0.95, 0]].map(([a, b]) => drum(0.42, 4.6, 0.45, { x: 4.85 + a, z: -1.65 + b, seg: 18 })),
    ],
    pad: [block(-1.95, 1.95, 4.4, 4.72, -3.5, -0.7, 0.25)],
  };
}

export function GamesConsole({ w, d, h, m, x }: Props) {
  const cw = w * 0.62;
  const x0 = -w / 2;
  const x1 = x0 + cw;
  const f = d / 2;
  const s = (w * 0.34) / 15.5;
  const id = `${w},${d},${h}`;
  const at: [number, number, number] = [w / 2 - w * 0.175, 0, d * 0.12];
  return (
    <group>
      {/* two pale shells, their front corners swept, round a dark core with its slot, ports and cooling fins */}
      <Shape
        id={`shell${id}`}
        make={() => {
          const lid = block(x0, x1, h * 0.7, h, -d / 2, f, Math.min(0.9, h * 0.08));
          const p = lid.attributes.position;
          for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0 && p.getX(i) < (x0 + x1) / 2) p.setZ(i, p.getZ(i) - h * 0.12);
          lid.computeVertexNormals();
          return [lid, block(x0, x1, 0.4, h * 0.32, -d / 2, f, Math.min(0.9, h * 0.08))];
        }}
        m={m.main}
      />
      <Shape id={`core${id}`} make={() => [block(x0 + 0.7, x1 - 0.7, h * 0.28, h * 0.74, -d / 2 + 0.3, f - 1.1, 0.2), ...Array.from({ length: 11 }, (_, i) => block(x0 + 0.35, x1 - 0.35, h * 0.36, h * 0.66, -d / 2 + 1 + i * 1.1, -d / 2 + 1.5 + i * 1.1, 0.05))]} m={m.accent} />
      <Shape id={`slot${id}`} make={() => [block(x0 + cw * 0.4, x0 + cw * 0.92, h * 0.55, h * 0.58, f - 1.2, f - 1.04, 0.02), block(x0 + cw * 0.14, x0 + cw * 0.2, h * 0.44, h * 0.5, f - 1.2, f - 1.04, 0.02), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(1.2, 0, 0.5, { x: (x0 + x1) / 2 + sx * cw * 0.4, z: sz * d * 0.4, seg: 14 })))]} m={x.cone} />
      <Shape id={`line${id}`} make={() => [block(x0 + 1.4, x1 - 1.4, h * 0.685, h * 0.7, f - 1.15, f - 1.02, 0.02)]} m={x.blue} shadow={false} />
      <group position={at} rotation={[0, -0.25, 0]} scale={s}>
        <Shape id="pad-body" make={() => controller().body} m={m.main} />
        <Shape id="pad-dark" make={() => controller().dark} m={m.accent} />
        <Shape id="pad-touch" make={() => controller().pad} m={m.main} />
      </group>
    </group>
  );
}
