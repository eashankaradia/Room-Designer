"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DoorHandle, DoorStyle, FurniturePlacement } from "@/lib/types";
import { DOOR_T, bayInside, drawerColumns, openRail, seesThrough, wardrobeLayout, type WardrobeDoor, type WardrobeLayout, type WardrobeRun } from "@/lib/furniture/wardrobe";
import { hasThings } from "@/lib/furniture/storage";
import { drawerIsOpen, drawerPull } from "@/lib/furniture/units";
import { Contents, Standing } from "./storage/Contents";
import { DrawerBox } from "./UnitBody";
import { Parts } from "./dressing/DressingModel";
import { dressKit, foldedStack, hang } from "./dressing/shapes";
import { boardGeometry, type Grain } from "./board";
import { Bar, rodGeometry } from "./primitives";
import { MirrorGlass } from "./MirrorGlass";
import { surfaceMaterial } from "../surfaceMaterials";
import { SceneRoomContext } from "../houseContext";
import { hasWalkers } from "../people/crowd";
import { useLiveOpen } from "../people/liveOpen";

/**
 * Wardrobes, built from wardrobeLayout: one or two runs of carcass (a corner
 * wardrobe is two), each with hinged or sliding doors in one of several door
 * styles, any of them mirrors, and drawers, plinth or legs and a cornice.
 * Shown open, the hinged doors swing out and the first sliding door slides
 * behind the next, and the rail, clothes and shelves inside show.
 * Main colour is the carcass and doors; accent is the handles, legs and frame.
 */

export interface WardrobeMats {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
}

const CLOTHES = ["#3d4a5c", "#c9c2b5", "#7d2f35", "#e8e4dc", "#2f3a33", "#a88a63", "#5d6f86", "#d6b9a3", "#252525", "#8a9a7b"];
const OPEN_DEG = 100;

/** A board by its extents: eased edges, and grain along its longest side unless `grain` says. */
export function Box({ x0, x1, y0, y1, z0, z1, m, cast = true, grain }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material; cast?: boolean; grain?: Grain }) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return null;
  return <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]} geometry={boardGeometry(w, h, d, grain, x0 * 0.7 + y0 * 0.3 + z0 * 0.1)} material={m} dispose={null} castShadow={cast} receiveShadow />;
}

let gapMaterial: THREE.MeshStandardMaterial | null = null;
/** The dark you see between two shut doors or drawers, just in front of the cupboard behind them, whose front is at `z`. */
export function Gap({ x0, x1, y0, y1, z }: { x0: number; x1: number; y0: number; y1: number; z: number }) {
  gapMaterial ??= new THREE.MeshStandardMaterial({ color: "#1d1916", roughness: 1 });
  return <Box x0={x0} x1={x1} y0={y0} y1={y1} z0={z - 0.4} z1={z + 0.06} m={gapMaterial} cast={false} />;
}

export function useExtras() {
  const mats = React.useMemo(
    () => ({
      glass: new THREE.MeshStandardMaterial({ color: "#c9d3d4", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }),
      cane: surfaceMaterial("#dcc296", "rattan", { roughness: 0.7 }),
      shadow: new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.9 }),
    }),
    [],
  );
  React.useEffect(() => () => [mats.glass, mats.cane, mats.shadow].forEach((m) => m.dispose()), [mats]);
  return mats;
}
export type Extras = ReturnType<typeof useExtras>;

export function WardrobeModel({ p, m }: { p: FurniturePlacement; m: WardrobeMats }) {
  const lay = wardrobeLayout(p);
  const x = useExtras();
  // people walking about may open a door: the inside is there for them, out of sight until they do
  const walkers = hasWalkers(React.useContext(SceneRoomContext));
  const opened = lay.doors === "hinged" && !lay.showInside && walkers;
  const [inside] = React.useState(() => new Set<THREE.Group>());
  const [ajar] = React.useState(() => new Set<number>());
  const onSwing = React.useCallback(
    (door: number, open: boolean) => {
      if (open) ajar.add(door);
      else ajar.delete(door);
      inside.forEach((g) => void (g.visible = ajar.size > 0));
    },
    [inside, ajar],
  );
  if (lay.doors === "open") return <ClothesRail p={p} m={m} />;
  return (
    <group>
      {lay.runs.map((run, i) => (
        <group key={i} position={[run.cx, 0, run.cz]} rotation={[0, run.yaw, 0]}>
          <Run run={run} index={i} lay={lay} p={p} m={m} x={x} opened={opened ? inside : null} onSwing={onSwing} />
        </group>
      ))}
    </group>
  );
}

function Run({ run, index, lay, p, m, x, opened, onSwing }: { run: WardrobeRun; index: number; lay: WardrobeLayout; p: FurniturePlacement; m: WardrobeMats; x: Extras; opened: Set<THREE.Group> | null; onSwing: (door: number, open: boolean) => void }) {
  const insideRef = React.useCallback(
    (g: THREE.Group | null) => {
      if (!g || !opened) return;
      g.visible = false;
      opened.add(g);
      return () => void opened.delete(g);
    },
    [opened],
  );
  const L = run.length;
  const D = run.depth;
  const h = p.heightCm;
  const t = 1.8;
  const zB = -D / 2;
  const zF = zB + run.carcassDepth;
  const legs = p.params.legs ?? "plinth";
  const top = h - lay.corniceH;
  const sliding = lay.doors === "sliding";
  const dividers = run.bays.slice(1).map((b) => b.x0);
  const standing = React.useContext(Standing);
  // its own clothes are only a stand-in until the person says what goes in it
  const ready = p.params.filled !== false && !hasThings(p);
  const cols = drawerColumns(run);
  const allDrawers = lay.runs.flatMap((r, ri) => drawerColumns(r).flatMap((_, c) => Array.from({ length: lay.drawerCount }, (_, i) => `r${ri}d${i}c${c}`)));
  const isOut = (i: number, c: number) => drawerIsOpen(p, `r${index}d${i}c${c}`, allDrawers, true);
  const anyOut = Array.from({ length: lay.drawerCount }, (_, i) => cols.some((_, c) => isOut(i, c))).some(Boolean);
  return (
    <group>
      {/* base */}
      {legs === "plinth" && lay.baseH > 0 && <Box x0={-L / 2 + 1} x1={L / 2 - 1} y0={0} y1={lay.baseH} z0={zB + 2} z1={zF - 3} m={m.main} />}
      {legs !== "plinth" && legs !== "none" && lay.baseH > 0 && <WardrobeLegs L={L} zB={zB} zF={zF} h={lay.baseH} style={legs} m={legs === "metal" ? m.metal : m.accent} />}
      {/* carcass: back, sides, bottom, top, the shelf over the drawers */}
      <Box x0={-L / 2} x1={L / 2} y0={lay.baseH} y1={top} z0={zB} z1={zB + t} m={m.main} />
      <Box x0={-L / 2} x1={-L / 2 + t} y0={lay.baseH} y1={top} z0={zB} z1={zF} m={m.main} />
      <Box x0={L / 2 - t} x1={L / 2} y0={lay.baseH} y1={top} z0={zB} z1={zF} m={m.main} />
      <Box x0={-L / 2} x1={L / 2} y0={top - t} y1={top} z0={zB} z1={zF} m={m.main} />
      <Box x0={-L / 2} x1={L / 2} y0={anyOut ? lay.doorY0 : lay.baseH} y1={lay.doorY0 + t} z0={zB} z1={zF} m={m.main} />
      {anyOut && <Box x0={-L / 2} x1={L / 2} y0={lay.baseH} y1={lay.baseH + 1} z0={zB} z1={zF} m={m.main} />}
      {/* the corner part of a back run, behind the return, is closed off */}
      {run.doorX0 > -L / 2 + 1 && <Box x0={-L / 2} x1={run.doorX0} y0={lay.doorY0} y1={top} z0={zF - t} z1={zF} m={m.main} />}
      {run.doorX1 < L / 2 - 1 && <Box x0={run.doorX1} x1={L / 2} y0={lay.doorY0} y1={top} z0={zF - t} z1={zF} m={m.main} />}
      {lay.corniceH > 0 && (
        <>
          <Box x0={-L / 2 - 1.5} x1={L / 2 + 1.5} y0={h - lay.corniceH * 0.45} y1={h} z0={zB} z1={D / 2 + 1.5} m={m.main} />
          <Box x0={-L / 2 - 0.7} x1={L / 2 + 0.7} y0={top} y1={h - lay.corniceH * 0.45} z0={zB} z1={D / 2 + 0.7} m={m.main} />
        </>
      )}
      {(lay.showInside || opened) && (
        <group ref={insideRef}>
          {/* light lining inside, so the clothes read against it */}
          <Box x0={-L / 2 + t} x1={L / 2 - t} y0={lay.doorY0 + t} y1={top - t} z0={zB + t} z1={zB + t + 0.2} m={m.white} cast={false} />
          {dividers.map((dx, i) => (
            <Box key={i} x0={dx - t / 2} x1={dx + t / 2} y0={lay.doorY0 + t} y1={top - t} z0={zB + t} z1={zF - 0.5} m={m.white} />
          ))}
          {run.bays.map((b, i) => (
            <Bay key={i} x0={b.x0 + (i === 0 ? t : t / 2)} x1={b.x1 - (i === run.bays.length - 1 ? t : t / 2)} y0={lay.doorY0 + t} y1={top - t} z0={zB + t} z1={zF - 1} fill={b.fill} bare={p.params.noShelves?.includes(`r${index}b${i}`)} m={m} seed={i * 7 + Math.round(L)} clothes={ready} empty={(j) => standing.includes(`"r${index}b${i}s${j}"`)} />
          ))}
          <Contents p={p} shut={!!opened} only={(s) => s.key.startsWith(`r${index}b`)} />
        </group>
      )}
      {!lay.showInside && !opened && !sliding && run.doorX1 > run.doorX0 && <Gap x0={run.doorX0 + 0.4} x1={run.doorX1 - 0.4} y0={lay.doorY0 + 0.4} y1={top - 0.4} z={zF} />}
      {/* drawers below the doors */}
      {Array.from({ length: lay.drawerCount }, (_, i) => {
        const y0 = lay.baseH + i * lay.drawerH;
        return cols.map(({ x0: a, x1: b }, c) => {
          const out = isOut(i, c);
          return (
            <group key={`${i}-${c}`} position={[0, 0, out ? drawerPull(zF - zB, i, lay.drawerCount) : 0]}>
              {out ? (
                <>
                  <group position={[0, 0, zF]}>
                    <DrawerBox x0={a + t} x1={b - t} y0={y0 + 1.6} y1={y0 + lay.drawerH - 1.6} depth={zF - zB - 2 * t} m={m} />
                  </group>
                  <Contents p={p} only={(s) => s.key === `r${index}d${i}c${c}`} />
                </>
              ) : (
                anyOut ? <Box x0={a + 0.2} x1={b - 0.2} y0={y0} y1={y0 + lay.drawerH} z0={zB + t} z1={zF} m={m.main} /> : <Gap x0={a} x1={b} y0={y0} y1={y0 + lay.drawerH} z={zF} />
              )}
              <Box x0={a + 0.2} x1={b - 0.2} y0={y0 + 0.2} y1={y0 + lay.drawerH - 0.2} z0={zF} z1={zF + DOOR_T} m={m.main} />
              <Handle kind={lay.handle} at={[(a + b) / 2, y0 + lay.drawerH / 2, zF + DOOR_T]} horizontal len={Math.min(lay.handle === "long" ? 40 : 18, (b - a) * 0.5)} m={m} x={x} />
            </group>
          );
        });
      })}
      {sliding && (
        <>
          <Box x0={run.doorX0} x1={run.doorX1} y0={top - 3} y1={top} z0={zF} z1={D / 2} m={m.metal} />
          <Box x0={run.doorX0} x1={run.doorX1} y0={lay.doorY0} y1={lay.doorY0 + 1} z0={zF} z1={D / 2} m={m.metal} />
        </>
      )}
      {run.doors.map((dr) => (
        <Door key={dr.index} dr={dr} id={`${p.id}:${dr.index}`} onSwing={onSwing} zF={zF} y0={sliding ? lay.doorY0 + 1 : lay.doorY0} y1={sliding ? top - 3 : top} lay={lay} m={m} x={x} />
      ))}
    </group>
  );
}

export function WardrobeLegs({ L, zB, zF, h, style, m }: { L: number; zB: number; zF: number; h: number; style: string; m: THREE.Material }) {
  const xs = [-L / 2 + 4, L / 2 - 4];
  const zs = [zB + 4, zF - 4];
  return (
    <group>
      {xs.flatMap((lx) =>
        zs.map((lz) =>
          style === "block" ? (
            <Box key={`${lx}${lz}`} x0={lx - 2.5} x1={lx + 2.5} y0={0} y1={h} z0={lz - 2.5} z1={lz + 2.5} m={m} />
          ) : (
            <Bar key={`${lx}${lz}`} a={[lx, 0, lz]} b={[lx, h, lz]} r0={style === "metal" ? 0.9 : 1.4} r1={style === "metal" ? 0.9 : 2.3} m={m} seg={18} />
          ),
        ),
      )}
    </group>
  );
}

/** Inside one bay: a rail with clothes under a hat shelf, or shelves of folded clothes. */
function Bay({ x0, x1, y0, y1, z0, z1, fill, bare = false, m, seed, shelf = true, clothes = true, empty }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; fill: "hang" | "shelves"; bare?: boolean; m: WardrobeMats; seed: number; shelf?: boolean; clothes?: boolean; empty?: (shelf: number) => boolean }) {
  const w = x1 - x0;
  const zc = (z0 + z1) / 2;
  const n = fill === "shelves" ? bayInside(y0, y1, fill).shelves.length : 0;
  const free = Array.from({ length: n }, (_, i) => (empty?.(i) ? "" : i)).join();
  if (w < 8 || bare) return null;
  const worn = clothes && <BayClothes x0={x0} x1={x1} y0={y0} y1={y1} z0={z0} z1={z1} shelves={n} free={free} rail={shelf ? undefined : y1 - 12} seed={seed} m={m} />;
  if (fill === "shelves") {
    const gap = (y1 - y0) / n;
    return (
      <group>
        {Array.from({ length: n }, (_, i) => {
          const sy = y0 + i * gap;
          return (
            <group key={i}>
              {i > 0 && <Box x0={x0} x1={x1} y0={sy - 0.9} y1={sy + 0.9} z0={z0} z1={z1} m={m.white} />}
            </group>
          );
        })}
        {worn}
      </group>
    );
  }
  const railY = shelf ? bayInside(y0, y1, fill).rail! : y1 - 12;
  return (
    <group>
      {shelf && <Box x0={x0} x1={x1} y0={railY + 6} y1={railY + 7.8} z0={z0} z1={z1} m={m.white} />}
      {shelf && <mesh position={[(x0 + x1) / 2, railY, zc]} rotation={[0, 0, Math.PI / 2]} material={m.metal}>
        <cylinderGeometry args={[0.8, 0.8, w, 10]} />
      </mesh>}
      {worn}
    </group>
  );
}

/** What a bay holds until the person says: clothes along the rail, or folded on the shelves named in `free`. */
const BayClothes = React.memo(function BayClothes({ x0, x1, y0, y1, z0, z1, shelves, free, rail, seed, m }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; shelves: number; free: string; rail?: number; seed: number; m: WardrobeMats }) {
  const parts = React.useMemo(() => {
    const k = dressKit(seed + 1);
    const w = x1 - x0;
    const zc = (z0 + z1) / 2;
    const depth = z1 - z0;
    const color = (i: number) => CLOTHES[(((seed + i) % CLOTHES.length) + CLOTHES.length) % CLOTHES.length];
    if (shelves) {
      const gap = (y1 - y0) / shelves;
      const stacks = Math.max(1, Math.floor((w - 4) / 30));
      const sw = (w - 4) / stacks;
      const d = Math.min(36, depth * 0.72);
      for (const i of free.split(",").filter(Boolean).map(Number))
        for (let s = 0; s < stacks; s++) {
          const tall = Math.min(gap - 8, 10 + ((seed + i + s) % 3) * 6);
          foldedStack(k, x0 + 2 + (s + 0.5) * sw, y0 + i * gap + 0.9, z1 - 3 - d / 2, Math.min(34, sw - 3), d, tall, (j) => ({ mat: (i + s + j) % 3 === 1 ? "woven" : "knit", color: color(i * 3 + s + j * 3) }));
        }
    } else {
      const railY = rail ?? bayInside(y0, y1, "hang").rail!;
      const count = Math.max(1, Math.min(14, Math.floor((w - 6) / 6)));
      const step = (w - 6) / count;
      const half = Math.min(24, depth / 2 - 2);
      for (let i = 0; i < count; i++) {
        const kind = (["shirt", "shirt", "shirt", "dress", "coat", "trousers"] as const)[Math.floor((i / count) * 6)];
        const usual = { shirt: 74, dress: 108, coat: 104, trousers: 84 }[kind];
        hang(k, kind, color(i), x0 + 3 + (i + 0.5) * step, railY, zc, half * k.between(0.92, 1), Math.min(railY - y0 - 6, usual * k.between(0.92, 1.08)), seed + i * 7, step);
      }
    }
    return k.merged();
  }, [x0, x1, y0, y1, z0, z1, shelves, free, rail, seed]);
  const mats = React.useMemo(() => ({ main: m.main, accent: m.main, metal: m.metal, fabric: m.main, white: m.white }), [m]);
  return <Parts parts={parts} m={mats} />;
});
let steel: THREE.MeshStandardMaterial | null = null;
const hinges = new Map<number, THREE.BufferGeometry>();
/** The sprung hinges on the back of an open door, `h` tall: a cup let into it and an arm to the side of the cabinet. x = 0 is its hinge edge, and the door runs towards +X. */
export function Hinges({ h, left }: { h: number; left: boolean }) {
  steel ??= new THREE.MeshStandardMaterial({ color: "#b9bcbf", metalness: 0.85, roughness: 0.32 });
  const key = Math.round(h);
  let g = hinges.get(key);
  if (!g) {
    const n = h > 160 ? 4 : h > 95 ? 3 : 2;
    const in1 = Math.min(10, h * 0.16);
    const parts = Array.from({ length: n }, (_, i) => in1 + (i * (h - 2 * in1)) / (n - 1)).flatMap((y) => [
      new THREE.CylinderGeometry(1.75, 1.75, 0.3, 20).rotateX(Math.PI / 2).translate(2.4, y, -0.1),
      new THREE.BoxGeometry(1.5, 1.3, 1).translate(1.5, y, -0.6),
      new THREE.BoxGeometry(0.9, 1.7, 4.6).translate(0.75, y, -3.1),
    ]);
    hinges.set(key, (g = mergeGeometries(parts)!));
    parts.forEach((q) => q.dispose());
  }
  return <mesh geometry={g} material={steel} rotation={[0, 0, left ? 0 : Math.PI]} position={[0, left ? 0 : h, 0]} dispose={null} receiveShadow />;
}

/** One door, hinged (swinging out about its hinge edge) or sliding on its track. */
function Door({ dr, id, onSwing, zF, y0, y1, lay, m, x }: { dr: WardrobeDoor; id: string; onSwing: (door: number, open: boolean) => void; zF: number; y0: number; y1: number; lay: WardrobeLayout; m: WardrobeMats; x: Extras }) {
  const dw = dr.x1 - dr.x0;
  const dh = y1 - y0;
  const left = dr.hinge === "left";
  const swung = React.useRef<THREE.Group>(null);
  const at = (open: number) => ((left ? -1 : 1) * open * OPEN_DEG * Math.PI) / 180;
  useLiveOpen(id, (open) => {
    if (swung.current) swung.current.rotation.y = at(open ?? (dr.open ? 1 : 0));
    onSwing(dr.index, !!open);
  });
  if (dr.hinge === "slide") {
    const z = zF + 0.2 + dr.track * 2.6;
    const handleSide: "left" | "right" = dr.index % 2 === 0 ? "left" : "right";
    return (
      <group position={[(dr.x0 + dr.x1) / 2 + dr.slideBy, y0, z]}>
        <Leaf w={dw} h={dh} style={dr.style} handle={lay.handle} handleSide={handleSide} sliding m={m} x={x} />
      </group>
    );
  }
  return (
    <group ref={swung} position={[left ? dr.x0 : dr.x1, y0, zF]} rotation={[0, at(dr.open ? 1 : 0), 0]}>
      {dr.open && <Hinges h={dh} left={left} />}
      <group position={[left ? dw / 2 : -dw / 2, 0, 0]}>
        <Leaf w={dw - 0.4} h={dh - 0.4} style={dr.style} handle={lay.handle} handleSide={left ? "right" : "left"} handleY={Math.max(12, Math.min(dh - 12, 105 - y0))} m={m} x={x} />
      </group>
    </group>
  );
}

/** A door leaf, centred on x = 0, from y = 0 up, its back at z = 0 and its face at z = DOOR_T. */
export function Leaf({ w, h, style, handle, handleSide, handleY, sliding = false, grain = "y", m, x }: { w: number; h: number; style: DoorStyle; handle: DoorHandle; handleSide: "left" | "right"; handleY?: number; sliding?: boolean; grain?: Grain; m: WardrobeMats; x: Extras }) {
  const T = DOOR_T;
  const slim = style === "slimShaker";
  const hx = handleSide === "right" ? w / 2 - (sliding ? 3 : 4.5) : -w / 2 + (sliding ? 3 : 4.5);
  const hy = handleY ?? h / 2;
  const frame = (f: number, mat: THREE.Material = m.main) => (
    <>
      <Box x0={-w / 2} x1={-w / 2 + f} y0={0} y1={h} z0={0} z1={T} m={mat} />
      <Box x0={w / 2 - f} x1={w / 2} y0={0} y1={h} z0={0} z1={T} m={mat} />
      <Box x0={-w / 2 + f} x1={w / 2 - f} y0={0} y1={f} z0={0} z1={T} m={mat} />
      <Box x0={-w / 2 + f} x1={w / 2 - f} y0={h - f} y1={h} z0={0} z1={T} m={mat} />
    </>
  );
  let face: React.ReactNode;
  if (style === "shaker" || slim) {
    const f = slim ? Math.min(2.6, w * 0.08, h * 0.12) : Math.min(8, w * 0.14, h * 0.2);
    face = (
      <>
        {frame(f)}
        <Box x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={0} z1={T - 0.7} m={m.main} grain={grain} />
        {h > 150 && !slim && <Box x0={-w / 2 + f} x1={w / 2 - f} y0={h * 0.62 - f / 2} y1={h * 0.62 + f / 2} z0={0} z1={T} m={m.main} />}
      </>
    );
  } else if (style === "raised") {
    // a frame, a groove, and a panel standing proud in the middle
    const f = Math.min(6.5, w * 0.14, h * 0.18);
    const split = h > 150 ? [[f, h * 0.6 - f / 2], [h * 0.6 + f / 2, h - f]] : [[f, h - f]];
    face = (
      <>
        {frame(f)}
        {split.length > 1 && <Box x0={-w / 2 + f} x1={w / 2 - f} y0={split[0][1]} y1={split[1][0]} z0={0} z1={T} m={m.main} />}
        {split.map(([a, b]) => {
          const g = Math.min(3.4, (w - 2 * f) * 0.14, (b - a) * 0.18);
          return (
            <React.Fragment key={a}>
              <Box x0={-w / 2 + f} x1={w / 2 - f} y0={a} y1={b} z0={0} z1={T - 1.1} m={m.main} />
              <Box x0={-w / 2 + f + g * 0.5} x1={w / 2 - f - g * 0.5} y0={a + g * 0.5} y1={b - g * 0.5} z0={0} z1={T - 0.7} m={m.main} />
              <Box x0={-w / 2 + f + g} x1={w / 2 - f - g} y0={a + g} y1={b - g} z0={0} z1={T - 0.2} m={m.main} grain={grain} />
            </React.Fragment>
          );
        })}
      </>
    );
  } else if (style === "beaded") {
    const f = Math.min(6, w * 0.13, h * 0.18);
    const n = Math.max(2, Math.round((w - 2 * f) / 7));
    const step = (w - 2 * f) / n;
    face = (
      <>
        {frame(f)}
        <Box x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={0} z1={T - 1.2} m={m.main} />
        {Array.from({ length: n }, (_, i) => (
          <Box key={i} x0={-w / 2 + f + i * step + 0.25} x1={-w / 2 + f + (i + 1) * step - 0.25} y0={f} y1={h - f} z0={0} z1={T - 0.6} m={m.main} />
        ))}
      </>
    );
  } else if (style === "fluted") {
    const n = Math.max(3, Math.floor((w - 1) / 3.2));
    const step = (w - 1) / n;
    face = (
      <>
        <Box x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={0} z1={T - 0.6} m={m.main} />
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} position={[-w / 2 + 0.5 + (i + 0.5) * step, h / 2, T - 0.6]} scale={[1, 1, 0.55]} geometry={rodGeometry(step / 2, step / 2, h - 0.6, 10)} material={m.main} dispose={null} castShadow receiveShadow />
        ))}
      </>
    );
  } else if (style === "louvred") {
    const f = Math.min(6, w * 0.12, h * 0.2);
    const n = Math.max(3, Math.floor((h - 2 * f) / 5));
    const step = (h - 2 * f) / n;
    face = (
      <>
        {frame(f)}
        <Box x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={0} z1={0.3} m={x.shadow} cast={false} />
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} position={[0, f + (i + 0.5) * step, T / 2]} rotation={[-0.6, 0, 0]} material={m.main} castShadow receiveShadow>
            <boxGeometry args={[w - 2 * f, step * 1.05, 0.5]} />
          </mesh>
        ))}
      </>
    );
  } else if (seesThrough(style)) {
    const f = style === "glass" ? Math.min(6, w * 0.12) : Math.min(4.5, w * 0.11, h * 0.16);
    const across = Math.max(2, Math.round((w - 2 * f) / 18));
    const up = Math.max(2, Math.round((h - 2 * f) / 26));
    const ribs = Math.max(4, Math.round((w - 2 * f) / 1.8));
    face = (
      <>
        {frame(f)}
        <Box x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={T / 2 - 0.2} z1={T / 2 + 0.2} m={x.glass} cast={false} />
        {style === "barred" && (
          <>
            {Array.from({ length: across - 1 }, (_, i) => -w / 2 + f + ((i + 1) * (w - 2 * f)) / across).map((bx) => <Box key={`x${bx}`} x0={bx - 0.7} x1={bx + 0.7} y0={f} y1={h - f} z0={T / 2 - 0.4} z1={T - 0.2} m={m.main} />)}
            {Array.from({ length: up - 1 }, (_, i) => f + ((i + 1) * (h - 2 * f)) / up).map((by) => <Box key={`y${by}`} x0={-w / 2 + f} x1={w / 2 - f} y0={by - 0.7} y1={by + 0.7} z0={T / 2 - 0.4} z1={T - 0.25} m={m.main} />)}
          </>
        )}
        {style === "reeded" &&
          Array.from({ length: ribs }, (_, i) => (
            <mesh key={i} position={[-w / 2 + f + ((i + 0.5) * (w - 2 * f)) / ribs, h / 2, T / 2 + 0.2]} scale={[1, 1, 0.45]} material={x.glass}>
              <cylinderGeometry args={[(w - 2 * f) / ribs / 2, (w - 2 * f) / ribs / 2, h - 2 * f, 8, 1, true]} />
            </mesh>
          ))}
      </>
    );
  } else if (style === "rattan") {
    const f = Math.min(5, w * 0.12, h * 0.2);
    face = (
      <>
        {frame(f)}
        <Box x0={-w / 2 + f} x1={w / 2 - f} y0={f} y1={h - f} z0={0.2} z1={T - 0.7} m={x.cane} />
      </>
    );
  } else if (style === "mirror") {
    const f = sliding ? 1.2 : Math.min(2.5, w * 0.05);
    face = (
      <>
        <Box x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={0} z1={T} m={sliding ? m.metal : m.main} />
        <group position={[0, h / 2, T + 0.06]}>
          <MirrorGlass w={w - 2 * f} h={h - 2 * f} />
        </group>
      </>
    );
  } else {
    face = <Box x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={0} z1={T} m={m.main} grain={grain} />;
  }
  const len = handle === "long" ? Math.min(h * 0.6, 120) : Math.min(30, h * 0.3);
  return (
    <group>
      {face}
      {sliding && (handle === "edge" || handle === "long") ? (
        <Box x0={hx - 0.6} x1={hx + 0.6} y0={2} y1={h - 2} z0={T} z1={T + 1.6} m={m.metal} />
      ) : (
        <Handle kind={handle} at={[hx, handle === "long" ? h / 2 : hy, T]} len={len} m={m} x={x} />
      )}
    </group>
  );
}

let leather: THREE.MeshStandardMaterial | null = null;

/** A handle on a face at z = `at[2]`, vertical unless `horizontal`. */
export function Handle({ kind, at, len, horizontal = false, m, x }: { kind: DoorHandle; at: [number, number, number]; len: number; horizontal?: boolean; m: WardrobeMats; x: Extras }) {
  const [hx, hy, z] = at;
  if (kind === "none") return null;
  if (kind === "knob")
    return (
      <mesh position={[hx, hy, z]} rotation={[Math.PI / 2, 0, 0]} geometry={turnedKnob(KNOB)} material={m.metal} dispose={null} castShadow />
    );
  if (kind === "disc")
    return (
      <mesh position={[hx, hy, z]} rotation={[Math.PI / 2, 0, 0]} geometry={turnedKnob(DISC)} material={m.metal} dispose={null} castShadow />
    );
  if (kind === "leather") {
    // a strap folded over on itself, held by a stud
    const [a, b] = horizontal ? [4.2, 1.3] : [1.3, 4.2];
    leather ??= new THREE.MeshStandardMaterial({ color: "#8b5a35", roughness: 0.75 });
    return (
      <group>
        <Box x0={hx - a} x1={hx + a} y0={hy - b} y1={hy + b} z0={z} z1={z + 1.5} m={leather} />
        <mesh position={[hx - (horizontal ? 2.9 : 0), hy + (horizontal ? 0 : 2.9), z + 1.6]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
          <cylinderGeometry args={[0.6, 0.6, 0.4, 14]} />
        </mesh>
      </group>
    );
  }
  if (kind === "finger") {
    // a slot cut through the front, rounded at both ends
    const l = 5;
    const r = 1.5;
    return (
      <group>
        <Box x0={hx - (horizontal ? l : r)} x1={hx + (horizontal ? l : r)} y0={hy - (horizontal ? r : l)} y1={hy + (horizontal ? r : l)} z0={z} z1={z + 0.06} m={x.shadow} cast={false} />
        {[-l, l].map((e) => (
          <mesh key={e} position={[hx + (horizontal ? e : 0), hy + (horizontal ? 0 : e), z + 0.06]} material={x.shadow}>
            <circleGeometry args={[r, 18]} />
          </mesh>
        ))}
      </group>
    );
  }
  if (kind === "ring")
    return (
      <group position={[hx, hy, z]}>
        <mesh position={[0, 0, 0.4]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
          <cylinderGeometry args={[1.6, 1.6, 0.8, 16]} />
        </mesh>
        <mesh position={[0, -2.6, 1.1]} material={m.metal} castShadow>
          <torusGeometry args={[2.6, 0.35, 8, 24]} />
        </mesh>
      </group>
    );
  if (kind === "cup")
    return (
      <group position={[hx, hy, z]} rotation={[0, 0, horizontal ? 0 : -Math.PI / 2]}>
        <mesh geometry={cupPull()} material={m.metal} dispose={null} castShadow receiveShadow />
      </group>
    );
  if (kind === "edge") {
    // a metal lip on the top edge of a drawer, or along the free edge of a door
    return horizontal ? (
      <Box x0={hx - len / 2} x1={hx + len / 2} y0={hy + 6} y1={hy + 8} z0={z} z1={z + 1.8} m={m.metal} />
    ) : (
      <Box x0={hx - 0.7} x1={hx + 0.7} y0={hy - 20} y1={hy + 20} z0={z} z1={z + 2} m={m.metal} />
    );
  }
  // a round bar on two stand-offs
  const ends = [-len / 2 + 1.5, len / 2 - 1.5];
  const at2 = (along: number, out: number): [number, number, number] => (horizontal ? [hx + along, hy, z + out] : [hx, hy + along, z + out]);
  return (
    <group>
      <Bar a={at2(-len / 2, 2.2)} b={at2(len / 2, 2.2)} r0={0.6} m={m.metal} seg={14} />
      {ends.map((e, i) => <Bar key={i} a={at2(e, 0)} b={at2(e, 2)} r0={0.75} r1={0.5} m={m.metal} />)}
    </group>
  );
}

const KNOB = [[0, 0], [1.05, 0], [1.05, 0.25], [0.6, 0.55], [0.55, 1.2], [1.2, 1.7], [1.55, 2.15], [1.45, 2.5], [1, 2.72], [0, 2.8]];
const DISC = [[0, 0], [3, 0], [3.15, 0.2], [3.4, 1.4], [3.35, 1.65], [3.1, 1.8], [0, 1.72]];
const pulls = new Map<unknown, THREE.BufferGeometry>();
/** A knob turned on a lathe, standing up from y = 0. */
function turnedKnob(line: number[][]) {
  let g = pulls.get(line);
  if (!g) pulls.set(line, (g = new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), 24)));
  return g;
}
/** A cup pull: a quarter of an egg on a thin plate, open underneath for your fingers. */
function cupPull() {
  let g = pulls.get("cup");
  if (g) return g;
  const outside = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI, 0, Math.PI / 2).scale(4.6, 3.6, 2.6).translate(0, -1.6, 0.2);
  const inside = outside.clone().scale(0.93, 0.93, 0.93);
  const idx = Array.from(inside.index!.array);
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  inside.setIndex(idx).computeVertexNormals();
  const plate = new THREE.BoxGeometry(9.8, 3.8, 0.25).translate(0, 0.15, 0.13);
  pulls.set("cup", (g = mergeGeometries([outside, inside, plate])!));
  return g;
}

/** An open clothes rail: two uprights, a top rail, a shelf underneath, and clothes. */
function ClothesRail({ p, m }: { p: FurniturePlacement; m: WardrobeMats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const r = 1.4;
  const rail = openRail(p);
  return (
    <group>
      {[-w / 2 + r, w / 2 - r].map((ux, i) => (
        <group key={i}>
          <mesh position={[ux, h / 2, 0]} material={m.metal} castShadow>
            <cylinderGeometry args={[r, r, h, 12]} />
          </mesh>
          <Box x0={ux - r} x1={ux + r} y0={0} y1={2.4} z0={-d / 2} z1={d / 2} m={m.metal} />
        </group>
      ))}
      <mesh position={[0, h - r, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal} castShadow>
        <cylinderGeometry args={[r, r, w, 12]} />
      </mesh>
      <Box x0={-w / 2 + 2 * r} x1={w / 2 - 2 * r} y0={14} y1={16} z0={-d / 2 + 2} z1={d / 2 - 2} m={m.main} />
      <Contents p={p} />
      <Bay clothes={p.params.filled !== false && !hasThings(p)} x0={rail.x0} x1={rail.x1} y0={16} y1={h + 8 - r} z0={-d / 2} z1={d / 2} fill="hang" m={m} seed={Math.round(w)} shelf={false} />
    </group>
  );
}
