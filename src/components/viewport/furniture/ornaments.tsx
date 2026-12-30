"use client";

import * as React from "react";
import * as THREE from "three";
import type { BowlFill, CandleKind, FlowerKind, OrnamentKind, VaseShape } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import type { DecorMats, Extras } from "./DecorModel";
import { usePieceOn } from "./Powered";
import { Shape, drum, joined, moulded, smooth, tube, turned, type P2, type P3 } from "./shaping";

/** Vases, flowers, candles, ornaments and fruit bowls. Each fills exactly width x depth x height. */

type Props = { w: number; d: number; h: number; m: DecorMats; x: Extras };
const e = (r: number, y: number): P2[] => [[r, y], [r, y]];

/** Moved and stretched to fill a box standing on the floor. */
export function fillBox(g: THREE.BufferGeometry, w: number, d: number, h: number) {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const s = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  g.translate(-c.x, -b.min.y, -c.z).scale(w / s.x, h / s.y, d / s.z);
  // a stretched ball's shading follows its new shape
  g.computeBoundingBox();
  return g;
}

/* ---------------------------------- Vases --------------------------------- */

/** How wide the mouth of each vase is, as a share of its width. */
const MOUTH: Record<VaseShape, number> = { classic: 0.33, bottle: 0.13, cylinder: 0.8, globe: 0.3, urn: 0.42, ribbed: 0.52 };

export function vaseGeometry(shape: VaseShape, r: number, h: number): THREE.BufferGeometry {
  const on = (pts: P2[]): P2[] => pts.map(([a, b]) => [a * r, b * h]);
  const lip = Math.min(0.5, r * 0.08);
  /** Outside from the foot up, over a rounded lip and down inside to where it is too dark to see. */
  const pot = (out: P2[], mouth: number, inside: P2[], foot: number, seg = 64) => {
    const R = mouth * r;
    return turned([[0, 0.02 * h], [foot * r - lip, 0.02 * h], ...e(foot * r - lip * 0.6, 0), ...e(foot * r, 0), ...on(out), [R + lip, h - lip * 0.5], [R + lip * 0.5, h], [R + lip * 0.1, h - lip * 0.4], ...on(inside)], seg);
  };
  switch (shape) {
    case "bottle":
      return pot(smooth([[0.62, 0.012], [0.92, 0.09], [1, 0.22], [0.86, 0.38], [0.42, 0.52], [0.2, 0.64], [0.15, 0.8], [0.17, 0.965]], 44), 0.13, [[0.11, 0.9], [0.1, 0.7]], 0.58);
    case "cylinder":
      return pot([[0.98, 0.012], [1, 0.03], [1, 0.5], [1, 0.975]], 0.88 - (lip / r) * 0.5, [[0.86, 0.9], [0.86, 0.3], [0, 0.3]], 0.94);
    case "globe":
      return pot(smooth([[0.5, 0.012], [0.82, 0.13], [1, 0.42], [0.86, 0.72], [0.5, 0.89], [0.37, 0.93], [0.37, 0.975]], 44), 0.3, [[0.3, 0.93], [0.6, 0.8]], 0.46);
    case "urn": {
      const body = pot([...on(smooth([[0.4, 0.012], [0.42, 0.03], [0.24, 0.07], [0.22, 0.11]], 14)).map(([a, b]): P2 => [a / r, b / h]), ...smooth([[0.3, 0.13], [0.6, 0.3], [0.76, 0.52], [0.7, 0.68], [0.42, 0.8], [0.36, 0.88], [0.46, 0.975]], 34)], 0.42, [[0.32, 0.88], [0.4, 0.78]], 0.38);
      const handles = [-1, 1].map((s) => tube([[s * r * 0.38, h * 0.88, 0], [s * r * 0.66, h * 0.91, 0], [s * r * 0.93, h * 0.82, 0], [s * r * 0.9, h * 0.68, 0], [s * r * 0.7, h * 0.61, 0]], r * 0.07, { seg: 12, n: 24 }));
      return fillBox(joined([body, ...handles]), r * 2, r * 1.54, h);
    }
    case "ribbed": {
      const out = smooth([[0.62, 0.012], [0.8, 0.08], [0.98, 0.34], [1, 0.5], [0.9, 0.74], [0.68, 0.92], [0.62, 0.975]], 30);
      const g = pot(out, 0.52, [[0.5, 0.92], [0.7, 0.7]], 0.58, 144);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [a, y, c] = [p.getX(i), p.getY(i), p.getZ(i)];
        const R = Math.hypot(a, c);
        const t = y / h;
        if (t < 0.01 || t > 0.95 || R < r * 0.72 * (t > 0.85 ? 0.85 : 1)) continue;
        const k = 1 - 0.06 * Math.min(1, t * 10, (0.95 - t) * 12) * (1 - Math.abs(Math.sin(Math.atan2(c, a) * 14)));
        p.setXYZ(i, a * k, y, c * k);
      }
      g.computeVertexNormals();
      return g;
    }
    default:
      return pot(smooth([[0.56, 0.012], [0.82, 0.1], [1, 0.36], [0.9, 0.58], [0.52, 0.8], [0.4, 0.9], [0.42, 0.97]], 44), 0.36, [[0.33, 0.9], [0.42, 0.78], [0.7, 0.6]], 0.52);
  }
}

export function Vase({ w, d, h, m, shape = "classic" }: { w: number; d?: number; h: number; m: THREE.Material; shape?: VaseShape }) {
  return (
    <group scale={[1, 1, (d ?? w) / (shape === "urn" ? w * 0.77 : w)]}>
      <Shape id={`vase${shape},${w},${h}`} make={() => vaseGeometry(shape, w / 2, h)} m={m} />
    </group>
  );
}

/* --------------------------------- Flowers -------------------------------- */

let petalMap: THREE.CanvasTexture | null = null;
/** Petals: paler and greener at the base, finely veined, in eight shades side by side so no two blooms match. */
function petalTexture() {
  if (petalMap || typeof document === "undefined") return petalMap;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  const rnd = mulberry32(17);
  for (let i = 0; i < 8; i++) {
    const l = 224 + ((i * 5) % 8) * 4;
    const s = g.createLinearGradient(0, 128, 0, 0);
    s.addColorStop(0, `rgb(${l - 34},${l - 14},${l - 50})`);
    s.addColorStop(0.25, `rgb(${l - 6},${l - 8},${l - 10})`);
    s.addColorStop(0.8, `rgb(${l},${l},${l})`);
    s.addColorStop(1, `rgb(${l - 12},${l - 22},${l - 20})`);
    g.fillStyle = s;
    g.fillRect(i * 32, 0, 32, 128);
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = `rgba(120,70,70,${0.05 + rnd() * 0.07})`;
      g.beginPath();
      g.moveTo(i * 32 + 16, 128);
      g.quadraticCurveTo(i * 32 + 16 + (k - 4) * 3, 70, i * 32 + 16 + (k - 4) * 3.6, 0);
      g.stroke();
    }
  }
  petalMap = new THREE.CanvasTexture(c);
  petalMap.colorSpace = THREE.SRGBColorSpace;
  petalMap.anisotropy = 4;
  return petalMap;
}

/** One petal or leaf, 1 long from its base out along +Z, cupped, its tip turned back. `shade` (0 to 7) picks its colouring. */
function petal(wide: number, cup: number, shade = 0, n = 5) {
  const g = new THREE.PlaneGeometry(1, 1, 4, n).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getZ(i);
    const v = p.getX(i) * 2;
    const half = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.8 * t)), 0.7) * (0.35 + 0.65 * Math.min(1, t * 1.6));
    p.setXYZ(i, v * half, cup * v * v * half + 0.12 * Math.sin(t * 3) - 0.16 * t * t * t, t - 0.12 * v * v * t);
    uv.setXY(i, (shade + 0.5 + v * 0.42) / 8, t);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A cupped petal that hugs a ball of radius R: from its base at the bottom up
 * to `top` (radians from straight up), `span` radians wide, its rim curling out by `curl`.
 */
function cupPetal(R: number, span: number, top: number, curl: number, shade: number, turn: number, tall = 1) {
  const nu = 4;
  const nv = 5;
  const g = new THREE.PlaneGeometry(1, 1, nu, nv);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const v = p.getX(i) * 2;
    const t = p.getY(i) + 0.5;
    // narrow where it joins the stem, broad above, its top edge rounded
    const wide = span * 0.5 * (0.3 + 0.7 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5));
    const a = turn + v * wide;
    const phi = Math.PI * 0.97 - (Math.PI * 0.97 - top) * t * (1 - 0.1 * v * v * t);
    const out = R * (1 + curl * Math.pow(t, 5) + 0.05 * v * v * t);
    p.setXYZ(i, Math.sin(phi) * out * Math.sin(a), (Math.cos(phi) * R + R) * tall - curl * R * 0.35 * Math.pow(t, 6), Math.sin(phi) * out * Math.cos(a));
    uv.setXY(i, (shade + 0.5 + v * 0.42) / 8, t);
  }
  g.computeVertexNormals();
  return g;
}

/** A garden rose, half open, about 2 across: petals wrapped round one another from a tight heart. */
function rose(rnd: () => number, shade: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (const [n, R, top, curl, span] of [[3, 0.2, 0.35, 0, 2.6], [4, 0.33, 0.6, 0.06, 2.1], [5, 0.48, 0.85, 0.12, 1.75], [5, 0.64, 1.08, 0.2, 1.6], [6, 0.78, 1.32, 0.28, 1.45]])
    for (let i = 0; i < n; i++) parts.push(cupPetal(R * (0.96 + rnd() * 0.08), span, top + (rnd() - 0.5) * 0.16, curl, (shade + (i % 2)) % 8, (i / n) * Math.PI * 2 + n * 1.3 + rnd() * 0.25, 1.05).translate(0, (0.78 - R) * 0.55, 0));
  return joined(parts).translate(0, -0.55, 0);
}

/** A tulip, 2 across: six smooth petals closed into an egg. */
function tulip(rnd: () => number, shade: number) {
  return joined([0, 1, 2, 3, 4, 5].map((i) => cupPetal(i % 2 ? 0.74 : 0.8, 1.5, 0.52 + rnd() * 0.12, i % 2 ? 0.02 : 0.1, (shade + (i % 2)) % 8, (i / 6) * Math.PI * 2, 1.55))).translate(0, -1.1, 0);
}

/** A daisy, 2 across, its yellow heart separate. */
function daisy(rnd: () => number, shade: number) {
  return joined(Array.from({ length: 21 }, (_, i) => petal(0.13, 0.35, shade, 3).scale(1, 1, 0.78 + rnd() * 0.1).translate(0, i % 2 ? 0.02 : 0, 0.2).rotateX(-0.12 - rnd() * 0.18).rotateY((i / 21) * Math.PI * 2)));
}

/** A plume of pampas, 1 tall: hundreds of fine strands drooping from a stalk. */
function plume(rnd: () => number, shade: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < 480; i++) {
    const t = Math.pow(rnd(), 0.85);
    const a = rnd() * Math.PI * 2;
    const len = (0.16 + 0.17 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12))) * (0.7 + rnd() * 0.5);
    const y0 = t * 0.9;
    const pts = [0, 0.5, 1].map((u): P3 => [Math.cos(a) * len * u * 0.85, y0 + len * (0.9 * u - 0.75 * u * u) + 0.03, Math.sin(a) * len * u * 0.85]);
    const s = 0.008;
    const [sx, sz] = [-Math.sin(a) * s, Math.cos(a) * s];
    const u = (shade + rnd()) / 8;
    for (let k = 0; k < 2; k++) {
      const [A, B] = [pts[k], pts[k + 1]];
      const f = k ? 0 : 0.8;
      const quad: P3[] = [[A[0] - sx, A[1], A[2] - sz], [A[0] + sx, A[1], A[2] + sz], [B[0] + sx * f, B[1], B[2] + sz * f], [B[0] - sx * f, B[1], B[2] - sz * f]];
      for (const q of [0, 1, 2, 0, 2, 3]) {
        pos.push(...quad[q]);
        uv.push(u, 0.4 + (k + (q > 1 ? 1 : 0)) * 0.2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  // lit as the soft round thing it is, not as each strand
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const v = new THREE.Vector3(pos[i], 0.12, pos[i + 2]).normalize();
    nor.set([v.x, v.y, v.z], i);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}

interface Bunch {
  blooms: THREE.BufferGeometry;
  greens: THREE.BufferGeometry;
  hearts: THREE.BufferGeometry | null;
}

/** The flowers, stems and leaves standing in a vase whose mouth is `mouth` in radius at height vh. */
export function buildBunch(kind: FlowerKind, w: number, d: number, h: number, vh: number, mouth: number): Bunch {
  const rnd = mulberry32(31);
  const reach = Math.min(w, d) / 2;
  const flowers: THREE.BufferGeometry[] = [];
  const stems: THREE.BufferGeometry[] = [];
  const hearts: THREE.BufferGeometry[] = [];
  const size = THREE.MathUtils.clamp(reach * { roses: 0.3, tulips: 0.17, daisies: 0.24, eucalyptus: 0.16, pampas: 0.2 }[kind], 1, { roses: 4.6, tulips: 2.8, daisies: 3.6, eucalyptus: 2.6, pampas: 6 }[kind]);
  const n = { roses: 11, tulips: 11, daisies: 17, eucalyptus: 9, pampas: 8 }[kind];
  const UP = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd() * 0.4;
    const spread = i === 0 ? 0 : Math.sqrt((i + rnd() * 0.6) / n);
    const r = size * (0.86 + rnd() * 0.16);
    const out = (reach - r) * spread * (kind === "pampas" ? 0.72 : 1);
    const y = h - r * (kind === "tulips" ? 1.5 : 1) - (i === 0 ? 0 : (0.02 + rnd() * 0.08 + spread * spread * (kind === "tulips" ? 0.2 : 0.24)) * h);
    const top = new THREE.Vector3(Math.cos(a) * out, y, Math.sin(a) * out);
    const at = new THREE.Vector3(Math.cos(a) * mouth * 0.7 * spread, vh * 0.98, Math.sin(a) * mouth * 0.7 * spread);
    const mid = at.clone().lerp(top, 0.55).add(new THREE.Vector3(0, (h - vh) * 0.09, 0));
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-at.x * 0.5, vh * 0.72, -at.z * 0.5), at, mid, top], false, "centripetal");
    const shade = Math.floor(rnd() * 8);
    const face = new THREE.Quaternion().setFromUnitVectors(UP, top.clone().sub(mid).normalize());
    const line = (rad: number, to = 1) => tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => curve.getPoint(u * to).toArray() as P3), rad, { seg: 7, n: 14 });
    if (kind === "eucalyptus") {
      stems.push(line(0.16));
      for (let k = 0; k < 10; k++) {
        const u = 0.3 + (k / 10) * 0.7;
        const p = curve.getPoint(u);
        const l = size * (1.75 - 0.8 * (k / 10)) * (0.85 + rnd() * 0.3);
        for (const s of [0, Math.PI]) flowers.push(petal(0.46, 0.16, Math.floor(rnd() * 8), 4).scale(l, l, l).rotateX(-0.25 - rnd() * 0.5).rotateY(k * 1.4 + s + rnd() * 0.4).translate(p.x, p.y, p.z));
      }
      flowers.push(petal(0.36, 0.3, shade, 4).scale(size * 0.7, size * 0.7, size * 0.7).rotateX(-1.2).translate(...top.toArray()));
      continue;
    }
    if (kind === "pampas") {
      stems.push(line(0.17));
      const long = (h - vh) * 0.62;
      // the plume carries on along its stalk
      const base = curve.getPoint(0.6);
      const dir = top.clone().sub(base);
      flowers.push(plume(rnd, shade).scale(long * 0.62, dir.length() * 1.04, long * 0.62).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())).translate(...base.toArray()));
      continue;
    }
    stems.push(line(kind === "daisies" ? 0.13 : kind === "tulips" ? 0.32 : 0.22));
    const head = kind === "roses" ? rose(rnd, shade) : kind === "tulips" ? tulip(rnd, shade) : daisy(rnd, shade);
    flowers.push(head.scale(r, r, r).applyQuaternion(face).translate(...top.toArray()));
    if (kind === "daisies") hearts.push(new THREE.SphereGeometry(r * 0.27, 16, 8).scale(1, 0.5, 1).applyQuaternion(face).translate(...top.toArray()));
    if (kind === "roses") {
      // the green cup under a rose, its five points showing
      for (let k = 0; k < 5; k++) stems.push(petal(0.2, 0.3, 0, 3).scale(r * 0.75, r * 0.75, r * 0.75).rotateX(0.35).rotateY((k / 5) * Math.PI * 2).applyQuaternion(face).translate(...top.clone().add(new THREE.Vector3(0, -r * 0.5, 0).applyQuaternion(face)).toArray()));
    }
    if (kind === "tulips") {
      if (i % 2) continue;
      // long straps that start in the vase and bend over
      const l = (h - vh) * (0.75 + rnd() * 0.25);
      stems.push(petal(0.11, 0.9, 0, 9).scale(l, l, l).rotateX(-1.15 + rnd() * 0.25).rotateY(-a + Math.PI / 2 + 0.5).translate(at.x, vh * 0.95, at.z));
      continue;
    }
    for (const u of kind === "roses" ? [0.42, 0.55, 0.7, 0.82] : [0.45, 0.65]) {
      const p = curve.getPoint(u);
      const l = size * (kind === "roses" ? 0.95 + rnd() * 0.35 : 0.9);
      const yaw = -a + Math.PI / 2 + (rnd() - 0.5) * 3;
      if (kind === "daisies") {
        stems.push(petal(0.12, 0.2, 0, 3).scale(l, l, l).rotateX(-0.7).rotateY(yaw).translate(...p.toArray()));
        continue;
      }
      // rose leaves grow in threes
      for (const [t, k] of [[0, 1], [0.8, 0.75], [-0.8, 0.75]]) stems.push(petal(0.34, 0.25, 0, 5).scale(l * k, l * k, l * k).rotateY(t).translate(0, 0, l * 0.35).rotateX(-0.3 - rnd() * 0.3).rotateY(yaw).translate(...p.toArray()));
    }
  }
  /** Nothing reaches outside the size it was given. */
  const fit = (list: THREE.BufferGeometry[]) => {
    const g = joined(list);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, THREE.MathUtils.clamp(p.getX(i), -w / 2, w / 2), Math.min(h, p.getY(i)), THREE.MathUtils.clamp(p.getZ(i), -d / 2, d / 2));
    return g;
  };
  return { blooms: fit(flowers), greens: fit(stems), hearts: hearts.length ? fit(hearts) : null };
}

export function Flowers({ w, d, h, m, x, kind = "roses", vase = "classic" }: Props & { kind?: FlowerKind; vase?: VaseShape }) {
  const narrow = vase === "cylinder" || vase === "ribbed" ? 0.4 : 0.5;
  const vw = Math.min(w, d) * narrow;
  const vh = h * (kind === "pampas" ? 0.36 : 0.42);
  const bunch = React.useMemo(() => buildBunch(kind, w, d, h, vh, (vw / 2) * MOUTH[vase]), [kind, w, d, h, vh, vw, vase]);
  React.useEffect(() => () => Object.values(bunch).forEach((g) => g?.dispose()), [bunch]);
  const petals = React.useMemo(() => {
    const c = m.accent.clone();
    c.side = THREE.DoubleSide;
    c.roughness = 0.75;
    c.metalness = 0;
    c.map = petalTexture();
    // light comes through petals, so their shaded sides aren't dark
    c.color.multiplyScalar(kind === "pampas" ? 1.9 : 1.45);
    c.envMapIntensity = 2;
    return c;
  }, [m.accent, kind]);
  React.useEffect(() => () => petals.dispose(), [petals]);
  return (
    <group>
      <Vase w={vw} h={vh} m={m.main} shape={vase} />
      <mesh geometry={bunch.greens} material={kind === "pampas" ? x.straw : kind === "eucalyptus" ? x.twig : x.stem} castShadow receiveShadow />
      <mesh geometry={bunch.blooms} material={petals} castShadow receiveShadow />
      {bunch.hearts && <mesh geometry={bunch.hearts} material={x.pollen} castShadow receiveShadow />}
    </group>
  );
}

/* --------------------------------- Candles -------------------------------- */

/** A pillar candle standing on 0: burnt down a little in the middle, its rim melted uneven, a run or two of wax down its side. */
function CandleBody({ r, h, seed, m, drips = 2 }: { r: number; h: number; seed: number; m: THREE.Material; drips?: number }) {
  return (
    <Shape
      id={`wax${r},${h},${seed},${drips}`}
      make={() => {
        const rnd = mulberry32(seed);
        const b = Math.min(0.35, r * 0.15, h * 0.1);
        const dip = Math.min(0.7, r * 0.3, h * 0.2);
        const body = turned([[0, 0], [r - b, 0], ...smooth([[r - b * 0.3, b * 0.3], [r, b]], 4), [r, h - b * 2.4], ...smooth([[r, h - b * 2], [r - b * 0.15, h - b * 0.7], [r - b, h], [r - b * 2, h - dip * 0.5], [r * 0.45, h - dip * 0.92], [0, h - dip]], 18)], 36);
        const p = body.attributes.position;
        const phase = rnd() * 6;
        for (let i = 0; i < p.count; i++) {
          const [px, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
          const near = Math.max(0, 1 - (h - y) / (dip * 2.2)) * Math.min(1, Math.hypot(px, z) / r);
          const a = Math.atan2(z, px);
          p.setY(i, y - near * dip * 0.5 * (0.5 + 0.5 * Math.sin(a * 2 + phase) * Math.cos(a * 3 - phase)));
        }
        body.computeVertexNormals();
        const parts = [body];
        for (let i = 0; i < drips; i++) {
          const a = 0.7 + rnd() * 1.7 + i * 2.6;
          const len = h * (0.16 + rnd() * 0.22);
          const t = r * 0.075;
          const [cx, cz] = [Math.cos(a) * (r - t * 0.7), Math.sin(a) * (r - t * 0.7)];
          parts.push(tube([[cx, h - dip * 0.8, cz], [cx, h - len, cz]], t * 0.8, { seg: 8 }), new THREE.SphereGeometry(t * 1.05, 10, 8).scale(1, 1.6, 1).translate(cx, h - len, cz));
        }
        return parts;
      }}
      m={m}
    />
  );
}

/** A candle's flame, 3 cm high. */
const CANDLE_FLAME = new THREE.LatheGeometry([[0, 0], [0.42, 0.35], [0.52, 0.8], [0.4, 1.4], [0.18, 2.2], [0, 3]].map(([r, y]) => new THREE.Vector2(r, y)), 14);

/** One candle: its wax from `y` up, its wick, and the flame when lit. */
function Candle({ cx, y, r, h, seed, m, x, lit, drips }: { cx: number; y: number; r: number; h: number; seed: number; m: DecorMats; x: Extras; lit: boolean; drips?: number }) {
  return (
    <group>
      <group position={[cx, y, 0]}><CandleBody r={r} h={h} seed={seed} m={m.main} drips={drips} /></group>
      <Shape id={`wick${r},${h}`} make={() => tube([[cx, y + h - 0.7, 0], [cx, y + h + 0.6, 0], [cx + 0.18, y + h + 1.2, 0]], 0.1, { seg: 6, n: 8 })} m={x.wick} shadow={false} />
      {lit && <mesh position={[cx, y + h + 0.6, 0]} geometry={CANDLE_FLAME} material={x.flame} />}
    </group>
  );
}

export function Candles({ w, d, h, m, x, kind = "pillars" }: Props & { kind?: CandleKind }) {
  const lit = usePieceOn();
  const third = w / 3;
  if (kind === "dinner") {
    const r = Math.min(d / 2, third / 2 - 0.3);
    const wax = Math.min(1.15, r * 0.4);
    return (
      <group>
        {[0.62, 1, 0.8].map((f, i) => {
          const cx = (i - 1) * (w / 2 - r);
          const H = h * f;
          const stick = H * 0.42;
          return (
            <group key={i}>
              {/* a turned candlestick: foot, knops, and the cup that catches the wax */}
              <Shape
                id={`stick${r},${stick},${cx}`}
                make={() => {
                  const on = (pts: P2[]): P2[] => pts.map(([a, b]) => [a * r, b * stick]);
                  return turned([[0, 0], ...e(r * 0.98, 0), [r, stick * 0.012], ...e(r, stick * 0.03), ...on(smooth([[0.93, 0.045], [0.5, 0.075], [0.2, 0.12], [0.16, 0.2]], 14)), ...on(smooth([[0.16, 0.22], [0.3, 0.27], [0.16, 0.32], [0.13, 0.45], [0.13, 0.6], [0.24, 0.65], [0.13, 0.7], [0.16, 0.8]], 26)), ...on(smooth([[0.2, 0.84], [0.5, 0.875], [0.56, 0.9]], 8)), ...e(r * 0.54, stick * 0.905), [wax * 1.35, stick * 0.885], ...e(wax * 1.3, stick), ...e(wax * 1.02, stick), [0, stick * 0.94]], 44, [cx, 0, 0]);
                }}
                m={m.metal}
              />
              <Candle cx={cx} y={stick * 0.94} r={wax} h={H - stick * 0.94 - 1.2} seed={i + 3} m={m} x={x} lit={lit} drips={1} />
            </group>
          );
        })}
      </group>
    );
  }
  if (kind === "jars" || kind === "tealights") {
    const tea = kind === "tealights";
    const r = Math.min(d / 2, third / 2 - 0.3);
    const t = Math.min(0.35, r * 0.09);
    const base = Math.min(tea ? 1.6 : 0.9, h * 0.2);
    return (
      <group>
        {[tea ? 1 : 0.86, 1, tea ? 1 : 0.86].map((f, i) => {
          const cx = (i - 1) * (w / 2 - r);
          const H = h * f;
          const fillH = tea ? 1.6 : (H - base) * 0.62;
          return (
            <group key={i}>
              {tea ? (
                <Shape id={`cup${r},${cx}`} make={() => turned([[0, base], ...e(1.85, base), ...e(1.9, base + 1.7), ...e(1.82, base + 1.7), [1.78, base + 0.3]], 36, [cx, 0, 0])} m={m.white} />
              ) : (
                <Shape id={`label${r},${H},${cx}`} make={() => new THREE.CylinderGeometry(r + 0.03, r + 0.03, H * 0.34, 20, 1, true, -0.62, 1.24).translate(cx, H * 0.4, 0)} m={x.pages} shadow={false} />
              )}
              <Candle cx={cx} y={base} r={tea ? 1.8 : r - t - 0.04} h={fillH} seed={i + 5} m={m} x={x} lit={lit} drips={0} />
              <Shape
                id={`glass${tea},${r},${H},${cx}`}
                make={() => turned(tea ? [[0, 0], ...e(r * 0.72, 0), ...smooth([[r * 0.76, H * 0.05], [r * 0.98, H * 0.5], [r - t * 0.3, H]], 14), ...e(r - t, H), ...smooth([[r * 0.98 - t, H * 0.5], [r * 0.7, base], [0, base - 0.1]], 12)] : [[0, 0], ...e(r - 0.4, 0), [r, 0.4], ...e(r, H - 0.15), [r - t * 0.5, H], ...e(r - t, H - 0.15), [r - t, base + 0.3], [r - t - 0.4, base], [0, base]], 48, [cx, 0, 0])}
                m={x.jar}
                shadow={false}
              />
            </group>
          );
        })}
      </group>
    );
  }
  const tray = Math.min(1, h * 0.06);
  const r = Math.min(d / 2 - 0.5, (w - 2) / 6);
  return (
    <group>
      <Shape
        id={`tray${w},${d},${tray}`}
        make={() => {
          const c = Math.min(d / 2, 3);
          const at = (y: number, inset: number) => ({ y, rx: w / 2 - inset, rz: d / 2 - inset, cx: c, back: c, front: c });
          const k = tray;
          return moulded([at(0, 0.3), at(k * 0.15, 0.05), at(k * 0.4, 0), at(k, 0), at(k, 0), at(k, 0.3), at(k, 0.3), at(k * 0.55, 0.4), at(k * 0.55, 0.4)], { bottom: true, top: true });
        }}
        m={m.accent}
      />
      {[0.72, 1, 0.55].map((f, i) => <Candle key={i} cx={(i - 1) * (w / 2 - r - 1)} y={tray * 0.55} r={r} h={(h - tray * 0.55 - 1.2) * f} seed={i + 3} m={m} x={x} lit={lit} />)}
    </group>
  );
}

/* -------------------------------- Ornaments ------------------------------- */

/** What an ornament is made of: its body in the main colour, and its base or details in the second. */
export function ornamentGeometry(kind: OrnamentKind, w: number, d: number, h: number): { main: THREE.BufferGeometry; accent: THREE.BufferGeometry | null } {
  switch (kind) {
    case "arches": {
      // three rainbows, one inside another, with room between them
      const t = Math.min(w * 0.062, d / 2);
      const parts = [0, 1, 2].map((i) => {
        const R = w / 2 - t - i * t * 2.5;
        const H = h - i * t * 2.5;
        const leg = Math.max(0.5, H - w / 2 + i * t * 2.5);
        const pts: P3[] = [[-R, 0, 0], [-R, leg * 0.5, 0], ...Array.from({ length: 13 }, (_, k): P3 => { const a = Math.PI - (k / 12) * Math.PI; return [Math.cos(a) * R, leg + Math.sin(a) * (H - t - leg), 0]; }), [R, leg * 0.5, 0], [R, 0, 0]];
        return tube(pts, t, { seg: 20, n: 70 }).scale(1, 1, (d / 2 / t) * (1 - i * 0.14));
      });
      return { main: fillBox(joined(parts), w, d, h), accent: null };
    }
    case "stones": {
      const rnd = mulberry32(9);
      let y = 0;
      const parts = [1, 0.8, 0.62, 0.44, 0.28].map((k, i) => {
        const g = new THREE.SphereGeometry(1, 40, 28);
        const p = g.attributes.position;
        const [a, b] = [rnd() * 6, rnd() * 6];
        for (let j = 0; j < p.count; j++) {
          const [px, py, pz] = [p.getX(j), p.getY(j), p.getZ(j)];
          const f = 1 + 0.07 * Math.sin(px * 2.2 + a) + 0.06 * Math.sin(pz * 2.6 + b);
          p.setXYZ(j, px * f, Math.sign(py) * Math.pow(Math.abs(py), 0.8), pz * f);
        }
        g.computeVertexNormals();
        const H = [0.24, 0.23, 0.2, 0.18, 0.15][i];
        g.scale(k * 0.5, H / 2, k * 0.5).rotateY(rnd() * 3).rotateZ((rnd() - 0.5) * 0.1).translate((rnd() - 0.5) * 0.05, y + H / 2, 0);
        y += H * 0.975;
        return g;
      });
      return { main: fillBox(joined(parts), w, d, h), accent: null };
    }
    case "birds": {
      const bird = (s: number, k: number, up: number) => {
        // from the tip of the tail to the breast, then the head
        const along: Array<[number, number, number, number]> = [[-1.25, 0.62, 0.05, 0.03], [-0.8, 0.6, 0.13, 0.07], [-0.35, 0.56, 0.3, 0.27], [0.1, 0.5, 0.42, 0.4], [0.45, 0.56, 0.39, 0.42], [0.66, 0.78, 0.29, 0.32], [0.76, 1.02, 0.235, 0.24], [0.86, 1.16, 0.18, 0.15], [0.93, 1.2, 0.07, 0.06]];
        const cs = [1, 2, 3].map((j) => new THREE.CatmullRomCurve3(along.map((r) => new THREE.Vector3(r[0], r[j], 0))));
        const levels = Array.from({ length: 33 }, (_, i) => {
          const [cy, rx, ry] = cs.map((c) => c.getPoint(i / 32).y);
          return { y: cs[0].getPoint(i / 32).x, x: 0, z: -cy, rx, rz: ry };
        });
        // it faces the other one
        const body = moulded(levels, { seg: 32, bottom: true, top: true }).rotateX(Math.PI / 2);
        const beak = new THREE.ConeGeometry(0.055, 0.24, 12).rotateX(Math.PI / 2).translate(0, 1.16, 1.02);
        return { body: body.rotateY((-s * Math.PI) / 2).scale(k, k * up, k).translate(s * 0.98, 0, 0), beak: beak.rotateY((-s * Math.PI) / 2).scale(k, k * up, k).translate(s * 0.98, 0, 0) };
      };
      const [a, b] = [bird(-1, 0.86, 1), bird(1, 0.68, 0.94)];
      const main = joined([a.body, b.body]);
      main.computeBoundingBox();
      const floor = main.boundingBox!.min.y;
      const feet = 0.06;
      const all = joined([main.clone(), a.beak.clone(), b.beak.clone()]);
      all.computeBoundingBox();
      const s = all.boundingBox!.getSize(new THREE.Vector3());
      const c = all.boundingBox!.getCenter(new THREE.Vector3());
      const place = (g: THREE.BufferGeometry) => g.translate(-c.x, -floor - feet, -c.z).scale(w / s.x, h / (s.y - feet), d / s.z);
      all.dispose();
      place(main);
      // flat underneath, so that they stand
      const p = main.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
      return { main, accent: place(joined([a.beak, b.beak])) };
    }
    case "ball": {
      const foot = h * 0.24;
      const R = (h - foot * 0.86) / 2;
      const g = new THREE.SphereGeometry(1, 144, 40);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
        const k = 1 - 0.05 * (1 - Math.abs(Math.sin(Math.atan2(pz, px) * 12))) * Math.min(1, Math.hypot(px, pz) * 2);
        p.setXYZ(i, px * k, py, pz * k);
      }
      g.computeVertexNormals();
      const rx = w / 2;
      const rz = d / 2;
      return {
        main: g.scale(rx, R, rz).translate(0, h - R, 0),
        accent: turned([[0, 0], ...e(0.6, 0), [0.62, foot * 0.06], ...e(0.62, foot * 0.12), ...smooth([[0.56, foot * 0.16], [0.16, foot * 0.36], [0.13, foot * 0.62], [0.3, foot * 0.94], [0.42, foot * 1.1]], 18), [0, foot]], 48).scale(rx, 1, rz),
      };
    }
    default: {
      // one thick rope tied through itself
      const pts = Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2;
        return new THREE.Vector3(Math.sin(a) + 2 * Math.sin(2 * a), Math.cos(a) - 2 * Math.cos(2 * a), -Math.sin(3 * a));
      });
      return { main: fillBox(joined([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 180, 0.62, 22, true)]), w, d, h), accent: null };
    }
  }
}

export function Ornament({ w, d, h, m, kind = "knot" }: Props & { kind?: OrnamentKind }) {
  const g = React.useMemo(() => ornamentGeometry(kind, w, d, h), [kind, w, d, h]);
  React.useEffect(() => () => [g.main, g.accent].forEach((q) => q?.dispose()), [g]);
  return (
    <group>
      <mesh geometry={g.main} material={m.main} castShadow receiveShadow />
      {g.accent && <mesh geometry={g.accent} material={m.accent} castShadow receiveShadow />}
    </group>
  );
}

/* -------------------------------- Fruit bowl ------------------------------ */

const FRUIT = {
  apple: () => turned(smooth([[0, -0.78], [0.2, -0.88], [0.5, -0.84], [0.86, -0.38], [1, 0.16], [0.86, 0.66], [0.5, 0.86], [0.2, 0.76], [0, 0.56]], 26), 28),
  orange: () => turned(smooth([[0, -0.95], [0.4, -0.88], [0.84, -0.52], [1, 0], [0.84, 0.52], [0.4, 0.88], [0.1, 0.92], [0, 0.88]], 24), 28),
  lemon: () => turned(smooth([[0, -1.28], [0.13, -1.2], [0.24, -1.02], [0.64, -0.66], [0.84, 0], [0.64, 0.66], [0.24, 1], [0.12, 1.12], [0, 1.14]], 28), 26).rotateZ(1.35),
};

export function FruitBowl({ w, d, h, m, x, fill = "mixed" }: Props & { fill?: BowlFill }) {
  const r = Math.min(w, d) / 2;
  const bh = fill === "empty" ? h : h * 0.62;
  const built = React.useMemo(() => {
    if (fill === "empty") return null;
    const rnd = mulberry32(13);
    const fr = Math.min((h - bh * 0.3) / 2.6, r * 0.31);
    const main: THREE.BufferGeometry[] = [];
    const apples: THREE.BufferGeometry[] = [];
    const stalks: THREE.BufferGeometry[] = [];
    const put = (px: number, py: number, pz: number, kind: keyof typeof FRUIT, own: boolean) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.9, rnd() * 6, (rnd() - 0.5) * 0.9));
      const k = fr * (0.93 + rnd() * 0.07);
      (own ? main : apples).push(FRUIT[kind]().scale(k, k, k).applyQuaternion(q).translate(px, py, pz));
      if (kind === "apple") stalks.push(tube([[0, k * 0.55, 0], [k * 0.03, k * 0.8, 0], [k * 0.14, k * 1.08, 0]], k * 0.045, { seg: 6, n: 6 }).applyQuaternion(q).translate(px, py, pz));
      if (kind === "orange") stalks.push(drum(k * 0.09, k * 0.86, k * 0.06, { seg: 6 }).applyQuaternion(q).translate(px, py, pz));
    };
    const one = fill === "apples" ? "apple" : fill === "lemons" ? "lemon" : "orange";
    const low = bh * 0.3 + fr;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const apple = fill === "mixed" && i === 1;
      put(Math.cos(a) * r * 0.5, low + r * 0.04, Math.sin(a) * r * 0.5, apple ? "apple" : one, !apple);
    }
    put(0, h - fr * (one === "apple" ? 1.08 : 0.97), 0, one, true);
    return { main: joined(main), apples: apples.length ? joined(apples) : null, stalks: stalks.length ? joined(stalks) : null };
  }, [r, h, bh, fill]);
  React.useEffect(() => () => void (built && Object.values(built).forEach((g) => g?.dispose())), [built]);
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      {/* a footed bowl with some thickness to its wall */}
      <Shape
        id={`bowl${r},${bh}`}
        make={() => {
          const t = Math.min(0.6, r * 0.05);
          const outer = smooth([[r * 0.36, bh * 0.1], [r * 0.66, bh * 0.22], [r * 0.9, bh * 0.56], [r, bh * 0.97]], 26);
          return turned([[0, bh * 0.03], [r * 0.33, bh * 0.03], ...e(r * 0.34, 0), ...e(r * 0.38, 0), ...e(r * 0.36, bh * 0.1), ...outer, [r - t * 0.35, bh], [r - t, bh * 0.97], ...smooth([[r * 0.9 - t, bh * 0.6], [r * 0.64, bh * 0.29], [r * 0.34, bh * 0.17], [0, bh * 0.14]], 22)], 64);
        }}
        m={m.main}
      />
      {built && (
        <>
          <mesh geometry={built.main} material={m.accent} castShadow receiveShadow />
          {built.apples && <mesh geometry={built.apples} material={x.apple} castShadow receiveShadow />}
          {built.stalks && <mesh geometry={built.stalks} material={x.twig} />}
        </>
      )}
    </group>
  );
}

