"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurniturePlacement } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { noise } from "./bedding/cloth";
import { drawRugPattern } from "./rugPatterns";
import { rugMaterial } from "./rugSurface";
import { welt } from "./upholstery";

/** Rugs and mats: a pile that stands up in the light and rolls over at its edges, a sewn binding, tassels, and long strands on a shaggy one. */

const rugCache = new Map<string, THREE.CanvasTexture>();
/** A woven pattern for a rug, drawn across the whole rug (so a border is a border). */
function rugTexture(pattern: NonNullable<FurniturePlacement["params"]["rugPattern"]>, field: string, accent: string, w: number, d: number, round: boolean) {
  const key = [pattern, field, accent, Math.round(w), Math.round(d), round].join("|");
  const hit = rugCache.get(key);
  if (hit) return hit;
  const ppc = Math.min(4, 1024 / Math.max(w, d));
  const c = document.createElement("canvas");
  c.width = Math.max(16, Math.round(w * ppc));
  c.height = Math.max(16, Math.round(d * ppc));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  const cm = (v: number) => v * ppc;
  if (pattern === "border") {
    ctx.lineWidth = cm(4);
    const inset = cm(round ? 8 : 10);
    if (round) {
      ctx.beginPath();
      ctx.ellipse(c.width / 2, c.height / 2, c.width / 2 - inset, c.height / 2 - inset, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else ctx.strokeRect(inset, inset, c.width - 2 * inset, c.height - 2 * inset);
    ctx.lineWidth = cm(1);
    const in2 = inset + cm(7);
    if (!round) ctx.strokeRect(in2, in2, c.width - 2 * in2, c.height - 2 * in2);
  } else if (pattern === "stripes") {
    for (let x = cm(12); x < c.width; x += cm(28)) ctx.fillRect(x, 0, cm(6), c.height);
  } else if (pattern === "diamond") {
    ctx.lineWidth = cm(1.6);
    const s = cm(30);
    for (let x = -c.height; x < c.width + c.height; x += s) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + c.height, c.height);
      ctx.moveTo(x, c.height);
      ctx.lineTo(x + c.height, 0);
      ctx.stroke();
    }
  } else if (pattern === "abstract") {
    const rand = mulberry32(Math.round(w * 7 + d));
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.35 + rand() * 0.4;
      ctx.beginPath();
      ctx.ellipse(rand() * c.width, rand() * c.height, cm(15 + rand() * 45), cm(8 + rand() * 25), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern !== "plain") drawRugPattern(ctx, pattern, accent, c.width, c.height, cm);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (rugCache.size > 32) rugCache.clear();
  rugCache.set(key, tex);
  return tex;
}


/** The rug itself, lying on y = 0 with its top at `h`: worn a little uneven. Texture coordinates run once across it. */
export function rugGeometry(w: number, d: number, h: number, round: boolean, lumps: number): THREE.BufferGeometry {
  const n = noise(820);
  const r = Math.min(h * 0.8, 1.6);
  // [in from the edge, height]
  const edge: Array<[number, number]> = [[0.12 * r, 0], [0, h * 0.4], [0.12 * r, h * 0.72], [0.45 * r, h * 0.93], [r, h]];
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const add = (x: number, y: number, z: number, inside: number) => {
    if (!round) {
      // its corners are turned, not cut to a point
      const [cx, cz] = [Math.abs(x) - (w / 2 - r), Math.abs(z) - (d / 2 - r)];
      if (cx > 0 && cz > 0) {
        const k = Math.max(cx, cz) / Math.hypot(cx, cz);
        x = Math.sign(x) * (w / 2 - r + cx * k);
        z = Math.sign(z) * (d / 2 - r + cz * k);
      }
    }
    pos.push(x, inside > 0 ? y - lumps * (0.5 + 0.5 * n(x / 11, z / 11)) * Math.min(1, inside / 3) : y, z);
    uv.push(x / w + 0.5, 0.5 - z / d);
  };
  let nu: number, nv: number;
  if (round) {
    nu = 97;
    const R = Math.min(w, d) / 2;
    const rings: Array<[number, number, number]> = edge.map(([e, y]) => [R - e, y, 0]);
    const k = Math.max(4, Math.round(R / 7));
    for (let i = 1; i <= k; i++) rings.push([(R - r) * (1 - i / k), h, ((R - r) * i) / k]);
    nv = rings.length;
    for (const [q, y, inside] of rings)
      for (let i = 0; i < nu; i++) {
        const a = (i / (nu - 1)) * Math.PI * 2;
        add((Math.cos(a) * q * w) / 2 / R, y, (Math.sin(a) * q * d) / 2 / R, inside);
      }
  } else {
    const line = (len: number) => {
      const mid = Math.max(2, Math.round(len / 7));
      const ends = edge.map(([e, y]): [number, number, number] => [-len / 2 + e, y, 0]);
      return [...ends, ...Array.from({ length: mid - 1 }, (_, i): [number, number, number] => [(len - 2 * r) * ((i + 1) / mid - 0.5), h, Math.min(i + 1, mid - 1 - i) * 7]), ...ends.map(([x, y, q]): [number, number, number] => [-x, y, q]).reverse()];
    };
    const [us, vs] = [line(w), line(d)];
    nu = us.length;
    nv = vs.length;
    for (const [z, yz, iz] of vs) for (const [x, yx, ix] of us) add(x, Math.min(yx, yz), z, Math.min(ix, iz));
  }
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) {
      const k = j * nu + i;
      index.push(k, k + nu, k + 1, k + 1, k + nu, k + nu + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // the last place at the very middle of a round one has no face of its own
  const normal = g.getAttribute("normal");
  for (let i = 0; i < normal.count; i++) if (!normal.getY(i) && !normal.getX(i) && !normal.getZ(i)) normal.setY(i, 1);
  return g;
}

/** The binding sewn round a rug's edge. */
function bindingGeometry(w: number, d: number, h: number, round: boolean, wide: boolean) {
  const r = wide ? Math.max(0.4, h * 0.54) : Math.min(0.55, h * 0.42);
  const pts: THREE.Vector3[] = [];
  const at = (x: number, z: number) => pts.push(new THREE.Vector3(x, r, z));
  if (round) for (let i = 0; i < 72; i++) at(Math.cos((i / 72) * Math.PI * 2) * (w / 2 - r), Math.sin((i / 72) * Math.PI * 2) * (d / 2 - r));
  else {
    const c = Math.min(h * 0.8, 1.6);
    const [x, z] = [w / 2 - r, d / 2 - r];
    // round each corner in turn, with straight runs between them
    for (const [i, [sx, sz]] of [[1, 1], [-1, 1], [-1, -1], [1, -1]].entries())
      for (const f of [0, 0.5, 1]) {
        const a = ((i + f) * Math.PI) / 2;
        at(sx * (x - c) + Math.cos(a) * c, sz * (z - c) + Math.sin(a) * c);
      }
  }
  return welt(pts, r, true);
}

export function RugModel({ p, m, photo }: { p: FurniturePlacement; m: { cloth: THREE.Material; accentCloth: THREE.Material }; photo?: THREE.Texture | null }) {
  const round = (p.params.shape ?? "rect") !== "rect";
  // tassels are part of the rug's size, at its two short ends
  const tassel = p.params.fringe && !round && !photo ? Math.min(6, Math.max(p.widthCm, p.depthCm) * 0.05) : 0;
  const alongX = p.widthCm >= p.depthCm;
  const w = p.widthCm - (alongX ? 2 * tassel : 0);
  const d = p.depthCm - (alongX ? 0 : 2 * tassel);
  const shaggy = !!p.params.shaggy && !photo;
  const h = Math.max(0.5, p.heightCm);
  const thin = h < 0.9;
  const made = shaggy ? "shaggy" : (p.params.rugMade ?? "pile");
  const edge = p.params.rugEdge;
  const pattern = p.params.rugPattern ?? "border";
  const top = React.useMemo(() => {
    const map = photo ?? rugTexture(pattern, p.color, p.accentColor, w, d, round);
    return rugMaterial(map, [w, d], made, photo ? 0.4 : thin && made === "pile" ? 0.3 : 1);
  }, [photo, pattern, p.color, p.accentColor, w, d, round, made, thin]);
  React.useEffect(() => () => top.dispose(), [top]);
  const body = React.useMemo(() => rugGeometry(w, d, shaggy ? h * 0.6 : h, round, thin ? 0.03 : shaggy ? h * 0.15 : 0.12), [w, d, h, round, shaggy, thin]);
  React.useEffect(() => () => body.dispose(), [body]);
  const binding = React.useMemo(() => (shaggy || edge === "none" || (thin && !edge) ? null : bindingGeometry(w, d, h, round, edge === "contrast")), [w, d, h, round, shaggy, thin, edge]);
  React.useEffect(() => () => binding?.dispose(), [binding]);
  return (
    <group>
      <mesh geometry={body} material={top} receiveShadow />
      {binding && <mesh geometry={binding} material={photo || edge === "contrast" ? m.accentCloth : m.cloth} receiveShadow />}
      {shaggy && <Strands w={w} d={d} h={h} round={round} map={top.map!} />}
      {tassel > 0 && <Tassels across={alongX ? d : w} out={(alongX ? w : d) / 2} len={tassel} alongX={alongX} m={m.accentCloth} />}
    </group>
  );
}

const MOST_TUFTS = 9000;
let tuft: THREE.BufferGeometry | null = null;
/** Three strands leaning away from each other, 1 high, lit as if they were the top of the rug. */
function tuftGeometry() {
  if (tuft) return tuft;
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const at = (out: number, y: number, side: number) => pos.push(cx * out - cz * side, y, cz * out + cx * side);
    const k = pos.length / 3;
    at(0.1, 0, -0.4);
    at(0.1, 0, 0.4);
    at(0.75, 0.8, -0.32);
    at(0.75, 0.8, 0.32);
    at(1.7, 1, 0);
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  // dark down between the tufts, light at the tips
  tuft.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, (_, i) => [0.55, 0.55, 0.98, 0.98, 1.18][i % 5]).flatMap((v) => [v, v, v]), 3));
  tuft.setIndex(index);
  tuft.computeVertexNormals();
  const n = tuft.getAttribute("normal");
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i) * 0.5, Math.abs(n.getY(i)) + 0.6, n.getZ(i) * 0.5).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return tuft;
}

/** The long wool of a shaggy rug, each tuft the colour of the pattern under it. One thing to draw, however many there are. */
function Strands({ w, d, h, round, map }: { w: number; d: number; h: number; round: boolean; map: THREE.Texture }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const count = Math.min(MOST_TUFTS, Math.round((w * d * (round ? 0.785 : 1)) / 5));
  const mat = React.useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true, userData: { finish: "print" } }), []);
  React.useEffect(() => () => mat.dispose(), [mat]);
  React.useLayoutEffect(() => {
    const mesh = ref.current!;
    const picture = map.image as HTMLCanvasElement;
    const ctx = picture.getContext("2d")!;
    const px = ctx.getImageData(0, 0, picture.width, picture.height).data;
    const r = mulberry32(77);
    const at = new THREE.Object3D();
    const c = new THREE.Color();
    const long = Math.min(3.4, 1.4 + h);
    for (let i = 0; i < count; i++) {
      let x = r() - 0.5, z = r() - 0.5;
      if (round) {
        const [q, a] = [Math.sqrt(r()) / 2, r() * Math.PI * 2];
        [x, z] = [Math.cos(a) * q, Math.sin(a) * q];
      }
      const k = 0.7 + r() * 0.6;
      // whole tufts stay inside the rug's size
      const reach = 1.7 * long * k * 0.8;
      at.position.set(x * (w - reach), h * 0.45, z * (d - reach));
      at.rotation.set(0, r() * Math.PI * 2, 0);
      at.scale.set(long * k * 0.62, h * (0.5 + r() * 0.35), long * k * 0.62);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      const o = (Math.floor((z + 0.5) * (picture.height - 1)) * picture.width + Math.floor((x + 0.5) * (picture.width - 1))) * 4;
      mesh.setColorAt(i, c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace).multiplyScalar(0.82 + r() * 0.36));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [count, w, d, h, round, map]);
  return <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} geometry={tuftGeometry()} material={mat} dispose={null} receiveShadow raycast={() => null} />;
}

/** A row of knotted tassels lying on the floor at each end of a rug. */
function Tassels({ across, out, len, alongX, m }: { across: number; out: number; len: number; alongX: boolean; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const r = mulberry32(31);
    const parts: THREE.BufferGeometry[] = [];
    const n = Math.max(3, Math.round(across / 2.6));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (across - 1.5);
      const knot = len * 0.24;
      // the threads from the rug to the knot, the knot, and the loose end spreading out on the floor
      parts.push(new THREE.CylinderGeometry(0.32, 0.42, knot, 6).rotateX(Math.PI / 2).translate(x, 0.45, knot / 2 - 0.1));
      parts.push(new THREE.SphereGeometry(0.62, 8, 6).scale(1, 0.75, 1.1).translate(x, 0.5, knot + 0.2));
      for (let k = 0; k < 4; k++) {
        const l = (len - knot - 0.2) * (0.86 + r() * 0.12);
        parts.push(new THREE.CylinderGeometry(0.24, 0.13, l, 4).translate(0, -l / 2, 0).rotateX(-Math.PI / 2 + 0.03).rotateY((k - 1.5) * 0.13 + (r() - 0.5) * 0.2).translate(x, 0.32, knot + 0.3));
      }
    }
    const all = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
    parts.forEach((g) => g.dispose());
    return all;
  }, [across, len]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group rotation={[0, alongX ? Math.PI / 2 : 0, 0]}>
      {[0, Math.PI].map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <mesh geometry={geometry} position={[0, 0, out]} material={m} receiveShadow />
        </group>
      ))}
    </group>
  );
}
