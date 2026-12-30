"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { BookLay, FurniturePlacement } from "@/lib/types";
import { booksInStack } from "@/lib/furniture/ornaments";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";
import { DressingModel } from "./dressing/DressingModel";
import { Books, type Book } from "./books";
import { Candles, Flowers, FruitBowl, Ornament, Vase } from "./ornaments";
import { GamesConsole, Radio, RecordPlayer, SmartSpeaker, Soundbar, Speaker } from "./techModels";
import { SmallModel } from "./household/HouseholdModel";
import { barrelRadius } from "@/lib/furniture/projection";
import { useGlowBoost, usePieceOn } from "./Powered";
import { paddedGeometry } from "./upholstery";

/**
 * Home items (category "decoration", params.decor): record player, records,
 * speakers, tech, books, frames, flowers, candles, a fruit bowl, a clock, a folded
 * throw, a basket. Built in centimetres like the other procedural models:
 * origin at the footprint centre on the floor, front facing +Z, and the whole
 * thing filling exactly width × depth × height. Main colour is the body (plinth,
 * cabinet, vase, fabric), accent the detail (lid trim, cones, blooms, fruit).
 */

export interface DecorMats {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
}

/** Colours for record sleeves and book spines. */
const SPINES = ["#7d3b32", "#2f4858", "#c9a24a", "#41584f", "#e6dccb", "#8c5a4a", "#3b3a5a", "#a8643c", "#5f7a52", "#d07a5f", "#26292c", "#b7b0a4"];

function useExtras() {
  const mats = React.useMemo(
    () => ({
      vinyl: new THREE.MeshStandardMaterial({ color: "#111111", roughness: 0.25, metalness: 0.1 }),
      label: new THREE.MeshStandardMaterial({ color: "#c0453a", roughness: 0.7 }),
      lid: new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }),
      steel: new THREE.MeshStandardMaterial({ color: "#c9c9c6", roughness: 0.3, metalness: 0.65 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1b1a19", roughness: 0.6 }),
      cone: new THREE.MeshStandardMaterial({ color: "#1f1e1d", roughness: 0.85 }),
      driver: new THREE.MeshStandardMaterial({ color: "#6d6a64", roughness: 0.6, metalness: 0.15 }),
      stem: new THREE.MeshStandardMaterial({ color: "#4f6b3a", roughness: 0.7, side: THREE.DoubleSide }),
      pages: new THREE.MeshStandardMaterial({ color: "#efe9dc", roughness: 0.95 }),
      sky: new THREE.MeshStandardMaterial({ color: "#a9c3d6", roughness: 0.8 }),
      hill: new THREE.MeshStandardMaterial({ color: "#7d9466", roughness: 0.8 }),
      wick: new THREE.MeshStandardMaterial({ color: "#2a2622", roughness: 1 }),
      pollen: new THREE.MeshStandardMaterial({ color: "#d9a02f", roughness: 0.95 }),
      straw: new THREE.MeshStandardMaterial({ color: "#c2a878", roughness: 0.95, side: THREE.DoubleSide }),
      twig: new THREE.MeshStandardMaterial({ color: "#76654a", roughness: 0.9, side: THREE.DoubleSide }),
      jar: new THREE.MeshStandardMaterial({ color: "#e9f0ef", roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
      apple: new THREE.MeshStandardMaterial({ color: "#8fb04a", roughness: 0.5 }),
      // small lights and a screen, bright enough to notice in a dim room without lighting it
      blue: new THREE.MeshStandardMaterial({ color: "#7fb4e8", emissive: "#4f9be0", emissiveIntensity: 0.5, roughness: 0.4 }),
      white: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.25, roughness: 0.4 }),
      beam: new THREE.MeshBasicMaterial({ color: "#eaf2ff" }),
      lens: new THREE.MeshPhysicalMaterial({ color: "#1a2233", roughness: 0.04, metalness: 0.2, clearcoat: 1 }),
      spines: SPINES.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })),
    }),
    [],
  );
  const on = usePieceOn();
  const boost = useGlowBoost();
  React.useLayoutEffect(() => {
    const show = (m: THREE.MeshStandardMaterial, lit: string, dark: string, glow: number) => {
      m.color.set(on ? lit : dark);
      m.emissiveIntensity = on ? glow * boost : 0;
    };
    show(mats.blue, "#7fb4e8", "#2b3036", 0.5);
    show(mats.white, "#ffffff", "#0b0e11", 0.25);
    mats.beam.color.set("#eaf2ff").multiplyScalar(boost);
  }, [mats, on, boost]);
  React.useEffect(() => () => {
    Object.values(mats).flat().forEach((m) => (m as THREE.Material).dispose());
  }, [mats]);
  return mats;
}

export type Extras = ReturnType<typeof useExtras>;
type Shape = { w: number; d: number; h: number; m: DecorMats; x: Extras };

/** Box by extents. */
function Bx({ x0, x1, y0, y1, z0, z1, m, r = 0 }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; r?: number }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return null;
  const pos: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  if (radius > 0.2) return <RoundedBox args={[w, h, d]} radius={radius} smoothness={3} position={pos} material={m} castShadow receiveShadow />;
  return (
    <mesh position={pos} material={m} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

/** Upright cylinder standing on y0. */
function Cyl({ x = 0, z = 0, y0, h, r, r2, m, seg = 32 }: { x?: number; z?: number; y0: number; h: number; r: number; r2?: number; m: THREE.Material; seg?: number }) {
  return (
    <mesh position={[x, y0 + h / 2, z]} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[r2 ?? r, r, h, seg]} />
    </mesh>
  );
}

/** A disc facing +Z (speaker cones, clock faces, dials). */
function FrontDisc({ x, y, z, r, depth, m }: { x: number; y: number; z: number; r: number; depth: number; m: THREE.Material }) {
  return (
    <mesh position={[x, y, z + depth / 2]} rotation={[Math.PI / 2, 0, 0]} material={m} castShadow>
      <cylinderGeometry args={[r, r, depth, 28]} />
    </mesh>
  );
}

function Records({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const t = 1.4;
  const wallH = h * 0.7;
  const sleeves = React.useMemo(() => {
    const rnd = mulberry32(7);
    const n = Math.max(4, Math.floor((d - 2 * t - 2) / 1.1));
    return Array.from({ length: n }, (_, i) => ({ z: -d / 2 + t + 1 + i * ((d - 2 * t - 2) / n), c: Math.floor(rnd() * SPINES.length), tilt: (rnd() - 0.5) * 0.08 }));
  }, [d]);
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={t} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2} x1={-w / 2 + t} y0={0} y1={wallH} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={w / 2 - t} x1={w / 2} y0={0} y1={wallH} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={wallH * 0.55} z0={-d / 2} z1={-d / 2 + t} m={m.main} />
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={wallH * 0.55} z0={d / 2 - t} z1={d / 2} m={m.main} />
      {sleeves.map((s, i) => (
        <mesh key={i} position={[0, t + (h - t) / 2, s.z]} rotation={[s.tilt, 0, 0]} material={x.spines[s.c]} castShadow>
          <boxGeometry args={[Math.min(31.4, w - 2 * t - 0.6), h - t - 0.3, 0.5]} />
        </mesh>
      ))}
    </group>
  );
}

function BooksStack({ w, d, h, m, count }: Shape & { count?: number }) {
  const books = React.useMemo(() => {
    const rnd = mulberry32(11);
    const n = booksInStack(h, count);
    const parts = Array.from({ length: n }, () => 0.7 + rnd() * 0.6);
    const sum = parts.reduce((a, b) => a + b, 0);
    let y = 0;
    return parts.map((p, i): Book => {
      const t = (p / sum) * h;
      const shrink = 1 - (i / Math.max(5, n)) * 0.35;
      // the bottom one fills the size exactly; the rest are smaller, so they can lie askew
      const b: Book = { at: [0, y, 0], size: [t, w * shrink, d * shrink], flat: true, turn: i ? (rnd() - 0.5) * 0.14 * Math.min(1, i) : 0, color: SPINES[Math.floor(rnd() * SPINES.length)], own: i === 0 ? "main" : i === 1 ? "accent" : undefined };
      y += t;
      return b;
    });
  }, [w, d, h, count]);
  return <Books books={books} seed={11} main={m.main} accent={m.accent} />;
}

function BooksRow({ w, d, h, m, lay = "upright" }: Shape & { lay?: BookLay }) {
  const end = 1;
  const endH = h * 0.62;
  const books = React.useMemo(() => {
    const rnd = mulberry32(23);
    const out: Book[] = [];
    let cur = -w / 2 + end + 0.2;
    const stop = w / 2 - end - 0.2;
    let i = 0;
    let run = 0;
    while (cur < stop - 1.5) {
      const left = stop - cur;
      // now and then a few lie flat, or the last of a group leans on the rest
      if (lay === "mixed" && run >= 4 && left > h * 0.62 + 4) {
        const across = Math.min(left - 3, h * (0.7 + rnd() * 0.12));
        let y = 0;
        for (let k = 0; k < 3; k++) {
          const t = 2 + rnd() * 1.6;
          out.push({ at: [cur + across / 2, y, 0], size: [t, across * (1 - k * 0.06), d * (0.9 - k * 0.08)], flat: true, turn: (rnd() - 0.5) * 0.08, color: SPINES[Math.floor(rnd() * SPINES.length)] });
          y += t;
        }
        cur += across + 0.3;
        run = 0;
        continue;
      }
      const t = Math.min(left, 1.8 + rnd() * 2.8);
      let bh = h * (0.74 + rnd() * 0.26);
      const bd = d * (0.72 + rnd() * 0.28);
      const lean = lay === "leaning" && run >= 3 && left > h * 0.3 + t ? 0.17 + rnd() * 0.1 : 0;
      if (lean) {
        // it takes more room along the shelf, resting its top edge on the book before it
        bh *= 0.94;
        const foot = Math.sin(lean) * bh;
        out.push({ at: [cur + foot + (t - 0.05) / 2, 0, d / 2 - bd / 2], size: [t - 0.05, bh, bd], lean, color: SPINES[Math.floor(rnd() * SPINES.length)] });
        cur += foot + t * 1.04 + 0.3;
        run = 0;
        i++;
        continue;
      }
      out.push({ at: [cur + (t - 0.05) / 2, 0, d / 2 - bd / 2], size: [t - 0.05, bh, bd], color: SPINES[Math.floor(rnd() * SPINES.length)], own: i % 5 === 0 ? "main" : i % 7 === 3 ? "accent" : undefined });
      cur += t;
      i++;
      run++;
    }
    // the tallest one standing sets the height
    const tall = out.filter((b) => !b.flat && !b.lean);
    if (tall.length) tall[Math.floor(tall.length / 2)].size[1] = h;
    return out;
  }, [w, d, h, lay]);
  return (
    <group>
      {/* bent metal bookends, a foot running under the first few books */}
      {[-1, 1].map((s) => (
        <Bx key={s} x0={s < 0 ? -w / 2 : w / 2 - end} x1={s < 0 ? -w / 2 + end : w / 2} y0={0} y1={endH} z0={-d / 2} z1={d / 2} m={m.metal} r={0.45} />
      ))}
      <Books books={books} seed={23} main={m.main} accent={m.accent} />
    </group>
  );
}

function PhotoFrame({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const t = Math.min(1.6, d * 0.3);
  const lean = Math.atan2(Math.max(0, d - t), h) * 0.9;
  const fh = h / Math.cos(lean);
  const f = Math.min(1.6, w * 0.1);
  const mount = Math.min(1.6, w * 0.08);
  const zf = d / 2 - t;
  return (
    <group>
      <group position={[0, 0, zf]} rotation={[-lean, 0, 0]}>
        <Bx x0={-w / 2} x1={w / 2} y0={0} y1={fh} z0={0} z1={t} m={m.main} />
        <Bx x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={fh - f} z0={t} z1={t + 0.05} m={m.accent} />
        <Bx x0={-w / 2 + f + mount} x1={w / 2 - f - mount} y0={f + mount + (fh - 2 * f - 2 * mount) * 0.4} y1={fh - f - mount} z0={t} z1={t + 0.1} m={x.sky} />
        <Bx x0={-w / 2 + f + mount} x1={w / 2 - f - mount} y0={f + mount} y1={f + mount + (fh - 2 * f - 2 * mount) * 0.4} z0={t} z1={t + 0.1} m={x.hill} />
      </group>
      {/* easel strut at the back */}
      <Bx x0={-0.8} x1={0.8} y0={0} y1={h * 0.6} z0={-d / 2} z1={-d / 2 + 0.4} m={m.main} />
    </group>
  );
}

function Clock({ w, d, h, m, x }: { w: number; d: number; h: number; m: DecorMats; x: Extras }) {
  const foot = Math.min(1.2, h * 0.06);
  const faceR = Math.min(w, h - foot) * 0.36;
  const cy = foot + (h - foot) * 0.5;
  const front = d / 2;
  return (
    <group>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={foot} z0={-d / 2} z1={d / 2} m={m.main} />
      <Bx x0={-w / 2 + 0.8} x1={w / 2 - 0.8} y0={foot} y1={h} z0={-d / 2 + 0.5} z1={d / 2 - 0.8} m={m.main} r={Math.min(w, h) * 0.2} />
      <FrontDisc x={0} y={cy} z={front - 1} r={faceR + 0.6} depth={0.6} m={m.metal} />
      <FrontDisc x={0} y={cy} z={front - 0.8} r={faceR} depth={0.6} m={m.accent} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <Bx key={i} x0={Math.sin(a) * faceR * 0.82 - 0.2} x1={Math.sin(a) * faceR * 0.82 + 0.2} y0={cy + Math.cos(a) * faceR * 0.82 - 0.2} y1={cy + Math.cos(a) * faceR * 0.82 + 0.2} z0={front - 0.2} z1={front - 0.1} m={x.dark} />;
      })}
      {/* ten past ten */}
      <group position={[0, cy, front - 0.1]} rotation={[0, 0, -Math.PI / 3]}>
        <Bx x0={-0.25} x1={0.25} y0={0} y1={faceR * 0.75} z0={0} z1={0.1} m={x.dark} />
      </group>
      <group position={[0, cy, front - 0.05]} rotation={[0, 0, Math.PI / 3]}>
        <Bx x0={-0.3} x1={0.3} y0={0} y1={faceR * 0.5} z0={0} z1={0.1} m={x.dark} />
      </group>
    </group>
  );
}

/** A throw folded over on itself, its fringe hanging out of one end. */
function Throw({ w, d, h, m }: { w: number; d: number; h: number; m: DecorMats }) {
  const layers = Math.max(2, Math.min(4, Math.round(h / 2.5)));
  const t = h / layers;
  const fringe = Math.min(4, w * 0.1);
  const strands = React.useMemo(() => {
    const r = mulberry32(19);
    const n = Math.round(d / 0.8);
    return mergeGeometries(
      Array.from({ length: layers * n }, (_, i) => {
        const y = (Math.floor(i / n) + 0.4 + r() * 0.2) * t;
        const len = fringe * (0.8 + r() * 0.2);
        const g = new THREE.CylinderGeometry(0.07, 0.17, len + 1, 5);
        g.rotateZ(Math.PI / 2 - 0.12 * r()).rotateY((r() - 0.5) * 0.3);
        return g.translate(w / 2 - fringe + len / 2 - 0.5, y - Math.min(0.3, t * 0.1), ((i % n) + 0.5) * (d / n) - d / 2);
      }),
    )!;
  }, [w, d, t, layers, fringe]);
  React.useEffect(() => () => strands.dispose(), [strands]);
  return (
    <group>
      {Array.from({ length: layers }, (_, i) => {
        const [x0, x1] = [-w / 2 + i * 0.4, w / 2 - fringe - ((i * 7) % 3) * 0.3];
        const [z0, z1] = [-d / 2 + ((i * 5) % 3) * 0.3, d / 2 - ((i * 4) % 3) * 0.4];
        // each fold sinks into the one under it
        return <mesh key={i} geometry={paddedGeometry({ w: x1 - x0, h: t * 1.12, d: z1 - z0, r: t * 0.5, swell: t * 0.1, seed: i + 3 })} position={[(x0 + x1) / 2, i * t + (t * 1.12) / 2 - (i ? t * 0.12 : 0), (z0 + z1) / 2]} material={m.fabric} dispose={null} castShadow receiveShadow />;
      })}
      <mesh geometry={strands} material={m.accent} castShadow receiveShadow />
    </group>
  );
}

function Basket({ w, d, h, m }: { w: number; d: number; h: number; m: DecorMats }) {
  const r = Math.min(w, d) / 2;
  const handleR = Math.min(3, h * 0.1);
  const body = h - handleR * 0.4;
  const side = React.useMemo(() => {
    const mat = m.main.clone();
    mat.side = THREE.DoubleSide;
    return mat;
  }, [m.main]);
  React.useEffect(() => () => side.dispose(), [side]);
  const bands = Math.max(3, Math.round(body / 6));
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <Cyl y0={0} h={0.8} r={r * 0.9} m={m.main} />
      <mesh position={[0, body / 2, 0]} material={side} castShadow receiveShadow>
        <cylinderGeometry args={[r - 0.6, r * 0.9, body, 40, 1, true]} />
      </mesh>
      {Array.from({ length: bands }, (_, i) => {
        const y = ((i + 0.5) / bands) * body;
        const rr = r * 0.9 + (r - 0.6 - r * 0.9) * (y / body);
        return (
          <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.accent}>
            <torusGeometry args={[rr + 0.1, 0.35, 6, 40]} />
          </mesh>
        );
      })}
      <mesh position={[0, body, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.accent} castShadow>
        <torusGeometry args={[r - 0.6, 0.7, 8, 40]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (r - 0.6), body - handleR * 0.6, 0]} rotation={[0, Math.PI / 2, 0]} material={m.accent} castShadow>
          <torusGeometry args={[handleR, 0.45, 6, 16, Math.PI]} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------- Tech ---------------------------------- */

function WifiRouter({ w, d, h, m, x }: Shape) {
  const t = d * 0.5;
  return (
    <group>
      <Bx x0={-w * 0.32} x1={w * 0.32} y0={0} y1={1.2} z0={-d / 2} z1={d / 2} m={m.main} r={0.5} />
      <Bx x0={-w / 2} x1={w / 2} y0={0.8} y1={h} z0={-t / 2} z1={t / 2} m={m.main} r={1.6} />
      {[0, 1, 2, 3].map((i) => (
        <Bx key={i} x0={-1.1 - i * 0.0} x1={1.1} y0={h * 0.3 + i * 1.5} y1={h * 0.3 + 0.4 + i * 1.5} z0={t / 2 - 0.05} z1={t / 2 + 0.08} m={i === 3 ? x.blue : m.accent} />
      ))}
    </group>
  );
}

let homeScreen: THREE.CanvasTexture | null = null;
/** What a smart display shows: the time, today's weather and the week ahead. */
function smartScreen() {
  if (homeScreen || typeof document === "undefined") return homeScreen;
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 384;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 640, 384);
  sky.addColorStop(0, "#274b63");
  sky.addColorStop(0.6, "#5e8ea6");
  sky.addColorStop(1, "#d9b48c");
  g.fillStyle = sky;
  g.fillRect(0, 0, 640, 384);
  g.fillStyle = "#ffffff";
  g.font = "300 118px system-ui, sans-serif";
  g.fillText("10:09", 40, 150);
  g.font = "400 28px system-ui, sans-serif";
  g.fillText("Saturday morning", 46, 196);
  g.fillText("Sunny, 18°", 452, 150);
  g.fillStyle = "#ffd76a";
  g.beginPath();
  g.arc(520, 82, 32, 0, 7);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.16)";
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.roundRect(40 + i * 114, 250, 102, 100, 16);
    g.fill();
  }
  g.font = "400 22px system-ui, sans-serif";
  ["Sun", "Mon", "Tue", "Wed", "Thu"].forEach((t, i) => {
    g.fillStyle = "#ffffff";
    g.fillText(t, 70 + i * 114, 284);
    g.fillText(`${[19, 17, 15, 16, 20][i]}°`, 74 + i * 114, 336);
  });
  homeScreen = new THREE.CanvasTexture(c);
  homeScreen.colorSpace = THREE.SRGBColorSpace;
  homeScreen.anisotropy = 4;
  return homeScreen;
}

function SmartDisplay({ w, d, h, m }: Shape) {
  const on = usePieceOn();
  const boost = useGlowBoost();
  const picture = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#0b0e11", roughness: 0.15, emissive: "#ffffff", emissiveMap: smartScreen(), emissiveIntensity: 0 }), []);
  React.useEffect(() => () => picture.dispose(), [picture]);
  React.useLayoutEffect(() => {
    picture.emissiveIntensity = on ? 0.85 * boost : 0;
  }, [picture, on, boost]);
  return (
    <group>
      <mesh position={[0, h * 0.28, -d * 0.12]} material={m.main} castShadow receiveShadow scale={[1, 1, (d * 0.76) / (w * 0.7)]}>
        <cylinderGeometry args={[w * 0.22, w * 0.35, h * 0.56, 32]} />
      </mesh>
      <group position={[0, h * 0.54, d * 0.18]} rotation={[-0.3, 0, 0]}>
        <Bx x0={-w / 2} x1={w / 2} y0={-h * 0.44} y1={h * 0.44} z0={0} z1={1.3} m={m.main} r={0.6} />
        <mesh position={[0, 0, 1.36]} material={picture}>
          <planeGeometry args={[w - 1.6, h * 0.88 - 1.6]} />
        </mesh>
      </group>
    </group>
  );
}

function ProjectorBox({ w, d, h, m, x }: Shape) {
  const on = usePieceOn();
  const r = h * 0.3;
  const cx = w * 0.22;
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} x={sx * (w / 2 - 3)} z={sz * (d / 2 - 3)} y0={0} h={1} r={1.1} m={x.dark} seg={14} />))}
      <Bx x0={-w / 2} x1={w / 2} y0={0.9} y1={h} z0={-d / 2} z1={d / 2 - 1} m={m.main} r={1.8} />
      <FrontDisc x={cx} y={h / 2 + 0.4} z={d / 2 - 1.2} r={r + 0.9} depth={1.2} m={m.accent} />
      <FrontDisc x={cx} y={h / 2 + 0.4} z={d / 2 - 0.1} r={r} depth={0.1} m={on ? x.beam : x.lens} />
      {Array.from({ length: 7 }, (_, i) => (
        <Bx key={i} x0={-w / 2 + 3} x1={-w * 0.02} y0={h * 0.25 + i * h * 0.08} y1={h * 0.25 + i * h * 0.08 + 0.35} z0={d / 2 - 1.02} z1={d / 2 - 0.9} m={x.dark} />
      ))}
    </group>
  );
}

/** A little drum on a cradle, tipped to any angle by hand: the kind you carry from room to room. */
function PortableProjector({ w, d, h, m, x }: Shape) {
  const on = usePieceOn();
  const r = barrelRadius({ widthCm: w, heightCm: h });
  const y = h - r;
  const foot = Math.min(w, d) / 2;
  const arm = Math.min(1.4, (w / 2 - r) * 0.8);
  return (
    <group>
      <mesh position={[0, 0.8, 0]} scale={[w / 2 / foot, 1, d / 2 / foot]} material={m.main} castShadow receiveShadow>
        <cylinderGeometry args={[foot * 0.94, foot, 1.6, 48]} />
      </mesh>
      <Bx x0={-w / 2 + 0.2} x1={w / 2 - 0.2} y0={1.4} y1={2.8} z0={-d * 0.16} z1={d * 0.16} m={m.main} r={0.6} />
      {[-1, 1].map((s) => (
        <Bx key={s} x0={s > 0 ? w / 2 - arm : -w / 2} x1={s > 0 ? w / 2 : -w / 2 + arm} y0={1.6} y1={y + 1.8} z0={-d * 0.15} z1={d * 0.15} m={m.main} r={0.6} />
      ))}
      <mesh position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]} material={x.steel}>
        <cylinderGeometry args={[0.9, 0.9, w - 0.6, 20]} />
      </mesh>
      <mesh position={[0, y, -0.4]} rotation={[Math.PI / 2, 0, 0]} material={m.main} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 0.96, d - 0.8, 56]} />
      </mesh>
      <FrontDisc x={0} y={y} z={d / 2 - 0.9} r={r * 0.9} depth={0.5} m={m.accent} />
      <FrontDisc x={0} y={y} z={d / 2 - 0.5} r={r * 0.46} depth={0.4} m={x.steel} />
      <FrontDisc x={0} y={y} z={d / 2 - 0.2} r={r * 0.38} depth={0.2} m={on ? x.beam : x.lens} />
      {/* the speaker's slots round the back */}
      {[0.2, 0.3, 0.4].map((k) => (
        <mesh key={k} position={[0, y, -d * k]} material={x.dark}>
          <torusGeometry args={[r * 0.985, 0.16, 8, 56]} />
        </mesh>
      ))}
    </group>
  );
}

function RobotVacuum({ w, d, h, m, x }: Shape) {
  const dockD = d * 0.34;
  const r = Math.min(w / 2, (d - dockD * 0.55) / 2);
  const cz = d / 2 - r;
  return (
    <group>
      {/* the dock: a bin tower with a ramp the vacuum backs onto */}
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={h * 0.3} y1={h} z0={-d / 2} z1={-d / 2 + dockD} m={m.main} r={2} />
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={0} y1={h * 0.32} z0={-d / 2} z1={-d / 2 + dockD * 0.4} m={m.main} />
      <Bx x0={-w * 0.45} x1={w * 0.45} y0={0} y1={1} z0={-d / 2} z1={cz} m={m.accent} />
      <Bx x0={-w * 0.12} x1={w * 0.12} y0={h * 0.72} y1={h * 0.735} z0={-d / 2 + dockD} z1={-d / 2 + dockD + 0.1} m={x.blue} />
      {/* the vacuum */}
      <Cyl z={cz} y0={1} h={7} r={r} m={m.main} seg={48} />
      <Cyl z={cz} y0={2} h={3.5} r={r + 0.15} m={m.accent} seg={48} />
      <Cyl z={cz} y0={8} h={0.25} r={r * 0.94} m={m.main} seg={48} />
      <Cyl z={cz - r * 0.25} y0={8} h={2} r={r * 0.24} m={m.accent} seg={28} />
      <Cyl z={cz + r * 0.45} y0={8.2} h={0.25} r={r * 0.09} m={x.steel} seg={16} />
    </group>
  );
}

function AirPurifier({ w, d, h, m, x }: Shape) {
  const r = Math.min(w, d) / 2;
  const slats = 34;
  return (
    <group>
      <Cyl y0={0} h={h * 0.04} r={r * 0.92} m={x.dark} />
      <Cyl y0={h * 0.04} h={h * 0.6} r={r * 0.965} m={m.accent} seg={48} />
      {Array.from({ length: slats }, (_, i) => {
        const a = (i / slats) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * r * 0.97, h * 0.34, Math.sin(a) * r * 0.97]} rotation={[0, -a, 0]} material={m.main} castShadow>
            <boxGeometry args={[r * 0.06, h * 0.6, 1.1]} />
          </mesh>
        );
      })}
      <Cyl y0={h * 0.64} h={h * 0.34} r={r} m={m.main} seg={48} />
      <Cyl y0={h * 0.98} h={h * 0.02} r={r * 0.96} r2={r * 0.9} m={m.main} seg={48} />
      <Cyl y0={h * 0.985} h={h * 0.017} r={r * 0.62} m={x.dark} seg={40} />
      <Cyl y0={h * 0.99} h={h * 0.0125} r={r * 0.3} m={m.accent} seg={32} />
      <Bx x0={-1.2} x1={1.2} y0={h * 0.8} y1={h * 0.808} z0={r - 0.05} z1={r + 0.02} m={x.blue} />
    </group>
  );
}

function TowerFan({ w, d, h, m, x }: Shape) {
  const r = Math.min(w, d) / 2;
  const b = r * 0.5;
  const n = Math.max(10, Math.round((h * 0.66) / 2.2));
  return (
    <group>
      <Cyl y0={0} h={2.4} r={r} r2={r * 0.94} m={m.main} seg={48} />
      <Cyl y0={2.4} h={h * 0.08} r={b * 0.7} m={m.accent} seg={28} />
      <Cyl y0={2.4 + h * 0.08} h={h * 0.92 - 4.4} r={b} m={m.main} seg={40} />
      <Cyl y0={h - 2} h={2} r={b} r2={b * 0.86} m={m.accent} seg={40} />
      {/* the grille it blows through */}
      <Bx x0={-b * 0.62} x1={b * 0.62} y0={h * 0.2} y1={h * 0.88} z0={b * 0.5} z1={b * 0.86} m={x.dark} />
      {Array.from({ length: n }, (_, i) => (
        <Bx key={i} x0={-b * 0.62} x1={b * 0.62} y0={h * 0.21 + (i * h * 0.66) / n} y1={h * 0.21 + (i * h * 0.66) / n + 0.6} z0={b * 0.5} z1={b * 0.98} m={m.accent} />
      ))}
      <Bx x0={-1.6} x1={1.6} y0={h * 0.915} y1={h * 0.922} z0={b - 0.05} z1={b + 0.06} m={x.blue} />
    </group>
  );
}

/** The model for a home item; a plain vase when it doesn't say what it is. */
export function DecorModel({ p, m }: { p: FurniturePlacement; m: DecorMats }) {
  const x = useExtras();
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const a = { w, d, h, m, x };
  switch (p.params.decor) {
    case "gamesConsole":
      return <GamesConsole {...a} />;
    case "soundbar":
      return <Soundbar {...a} />;
    case "router":
      return <WifiRouter {...a} />;
    case "smartDisplay":
      return <SmartDisplay {...a} />;
    case "projector":
      return <ProjectorBox {...a} />;
    case "portableProjector":
      return <PortableProjector {...a} />;
    case "robotVacuum":
      return <RobotVacuum {...a} />;
    case "airPurifier":
      return <AirPurifier {...a} />;
    case "towerFan":
      return <TowerFan {...a} />;
    case "recordPlayer":
      return <RecordPlayer {...a} />;
    case "records":
      return <Records {...a} />;
    case "speaker":
      return <Speaker {...a} />;
    case "smartSpeaker":
      return <SmartSpeaker {...a} />;
    case "radio":
      return <Radio {...a} />;
    case "booksStack":
      return <BooksStack {...a} count={p.params.bookCount} />;
    case "booksRow":
      return <BooksRow {...a} lay={p.params.bookLay} />;
    case "photoFrame":
      return <PhotoFrame {...a} />;
    case "flowers":
      return <Flowers {...a} kind={p.params.flowerKind} vase={p.params.vaseShape} />;
    case "ornament":
      return <Ornament {...a} kind={p.params.ornament} />;
    case "candles":
      return <Candles {...a} kind={p.params.candleKind} />;
    case "bowl":
      return <FruitBowl {...a} fill={p.params.bowlFill} />;
    case "clock":
      return <Clock {...a} />;
    case "throw":
      return <Throw {...a} />;
    case "basket":
      return <Basket {...a} />;
    case "heels":
    case "trainers":
    case "ankleBoots":
    case "handbag":
    case "hat":
    case "hatBoxes":
    case "shoeBoxes":
    case "suitcases":
    case "foldedClothes":
    case "jewelleryBox":
    case "necklaceStand":
    case "watchBox":
    case "perfume":
    case "makeupBrushes":
    case "makeupOrganiser":
    case "vanityMirror":
    case "hairDryer":
      return <DressingModel p={p} m={m} accessory={p.params.decor} />;
    case "vase":
    case undefined:
      return <Vase w={w} d={d} h={h} m={m.main} shape={p.params.vaseShape} />;
    default:
      // kitchen, bathroom, desk, pets, games and Christmas
      return <SmallModel p={p} m={m} kind={p.params.decor} />;
  }
}
