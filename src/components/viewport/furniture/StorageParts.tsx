"use client";

import * as React from "react";
import * as THREE from "three";
import type { CellFront, DoorHandle, DoorStyle, PartId } from "@/lib/types";
import type { Lit } from "@/lib/furniture/shelfGlow";
import type { UnitCell } from "@/lib/furniture/units";
import { DOOR_T, pairHinges } from "@/lib/furniture/wardrobe";
import { setGrain } from "./board";
import { surfaceMaterial } from "../surfaceMaterials";
import { StyledFront, frontStyle } from "./StyledFront";
import { Box, type WardrobeMats } from "./WardrobeModel";

/** Pieces of storage furniture that shelves, bookcases, cabinets and media walls share. */

export type StorageMats = WardrobeMats & { part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial };

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The top laid over a bookcase or cabinet, from y0 up to y1: flat, or a stepped cornice. */
export function TopSlab({ w, d, y0, y1, style, m }: { w: number; d: number; y0: number; y1: number; style: string | undefined; m: THREE.Material }) {
  if (y1 - y0 < 0.1) return null;
  const at = (out: number, a: number, b: number) => <Box x0={-w / 2 - out} x1={w / 2 + out} y0={a} y1={b} z0={-d / 2} z1={d / 2 + out} m={m} />;
  if (style !== "cornice") return at(style === "overhang" ? 1.5 : 0.1, y0, y1);
  const step = (y1 - y0) / 3;
  return (
    <group>
      {at(0.6, y0, y0 + step)}
      {at(1.6, y0 + step, y0 + 2 * step)}
      {at(3, y0 + 2 * step, y1)}
    </group>
  );
}

/** One upright strip, stretched to size; its grain runs up it. */
const STRIP = setGrain(new THREE.BoxGeometry(1, 1, 1), "y");

/** Strips or tiles over flat areas, their backs at z: one mesh however many there are. They line up from area to area. */
export function Battens({ areas, pitch, width, rows, z, out, m }: { areas: Rect[]; pitch: number; width: number; /** Tiles: how high each is; left out, strips run the full height. */ rows?: number; z: number; out: number; m: THREE.Material }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const key = JSON.stringify([areas, pitch, width, rows, z, out]);
  const boxes = React.useMemo(() => {
    const [list, step, wide, high, at, depth] = JSON.parse(key) as [Rect[], number, number, number | null, number, number];
    const made: Array<[number, number, number, number, number, number]> = [];
    for (const a of list)
      for (let i = Math.floor((a.x0 - wide) / step); i * step < a.x1; i++) {
        const x0 = Math.max(a.x0, i * step + (step - wide) / 2);
        const x1 = Math.min(a.x1, i * step + (step + wide) / 2);
        if (x1 - x0 < 0.4) continue;
        const gap = step - wide;
        for (let j = high ? Math.floor(a.y0 / high) : 0; high ? j * high < a.y1 : j < 1; j++) {
          const y0 = high ? Math.max(a.y0, j * high + gap / 2) : a.y0;
          const y1 = high ? Math.min(a.y1, (j + 1) * high - gap / 2) : a.y1;
          if (y1 - y0 > 0.4) made.push([(x0 + x1) / 2, (y0 + y1) / 2, at + depth / 2, x1 - x0, y1 - y0, depth]);
        }
      }
    return made;
  }, [key]);
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    boxes.forEach(([x, y, zc, sx, sy, sz], i) => {
      o.position.set(x, y, zc);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [boxes]);
  if (!boxes.length) return null;
  return (
    <instancedMesh key={boxes.length} ref={ref} args={[STRIP, undefined, boxes.length]} material={m} castShadow receiveShadow />
  );
}

/** Tongue-and-groove boards over the back of a unit. */
export const BoardedBack = ({ area, z, m }: { area: Rect; z: number; m: THREE.Material }) => <Battens areas={[area]} pitch={10} width={9} z={z} out={0.8} m={m} />;

export const WARM_LED = "#ffd9a0";
const noRay = () => null;

/**
 * Strip lights under or on top of shelves, and the glow they throw over the back. Drawn, not
 * real lights, so any number of shelves can have them without slowing the room.
 */
export function ShelfLights({ areas, color }: { areas: Lit[]; color: string }) {
  const key = JSON.stringify([areas, color]);
  const [strips, wash] = React.useMemo(() => {
    const [list, hex] = JSON.parse(key) as [Lit[], string];
    const c = new THREE.Color(hex);
    const pos = { strips: [] as number[], wash: [] as number[] };
    const tint: number[] = [];
    const quad = (to: number[], a: number[], b: number[], d: number[], e: number[]) => to.push(...a, ...b, ...d, ...a, ...d, ...e);
    for (const { x0, x1, y0, y1, z0, z1, up, noStrip } of list) {
      if (x1 - x0 < 3 || y1 - y0 < 4) continue;
      const [a, b] = [x0 + 1, x1 - 1];
      // the strip, seen from in front and from below: near the front edge under a shelf, or right at the back on top
      // of one (behind what stands there), where it is seen from above
      const z = up ? z0 + 2.4 : Math.max(z0 + 1.4, z1 - 3);
      const [edge, face] = up ? [y0 + 0.05, y0 + 0.9] : [y1 - 0.05, y1 - 0.9];
      if (!noStrip) quad(pos.strips, [a, face, z], [b, face, z], [b, edge, z], [a, edge, z]);
      if (!noStrip) quad(pos.strips, [a, face, z - 1.2], [b, face, z - 1.2], [b, face, z], [a, face, z]);
      // brightest beside the strip, gone by the far side, softer at each end
      const steps = [[1, 0.28], [0.72, 0.16], [0.35, 0.06], [0, 0.01]];
      const ends = Math.min(8, (b - a) / 3);
      const xs = [[a, 0.35], [a + ends, 1], [b - ends, 1], [b, 0.35]];
      for (let j = 0; j < steps.length - 1; j++)
        for (let i = 0; i < xs.length - 1; i++) {
          const at = (k: number, l: number) => [xs[k][0], up ? y1 - (y1 - y0) * steps[l][0] : y0 + (y1 - y0) * steps[l][0], z0 + 0.15];
          // glowing up, the rows run the other way: swap them so it still faces the front
          const [low, high] = up ? [j, j + 1] : [j + 1, j];
          quad(pos.wash, at(i, low), at(i + 1, low), at(i + 1, high), at(i, high));
          const lit = (k: number, l: number) => {
            const s = xs[k][1] * steps[l][1];
            return [c.r * s, c.g * s, c.b * s];
          };
          quad(tint, lit(i, low), lit(i + 1, low), lit(i + 1, high), lit(i, high));
        }
    }
    const geometry = (at: number[]) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    const glow = geometry(pos.wash);
    glow.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
    return [geometry(pos.strips), glow];
  }, [key]);
  React.useEffect(() => () => [strips, wash].forEach((g) => g.dispose()), [strips, wash]);
  return (
    <group>
      <mesh geometry={strips} raycast={noRay}>
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={wash} raycast={noRay} renderOrder={1}>
        <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

let cane: THREE.MeshStandardMaterial | null = null;
let dark: THREE.MeshStandardMaterial | null = null;

/** Doors, drawers or a basket in one space of a bookcase, its front level with `z`. */
export function FilledCell({ at, front, z, z0, style, handle, m }: { at: Rect; front: CellFront; z: number; z0: number; style: DoorStyle; handle: DoorHandle; m: StorageMats }) {
  if (front === "basket") {
    cane ??= surfaceMaterial("#c2a06c", "rattan", { roughness: 0.8 });
    dark ??= new THREE.MeshStandardMaterial({ color: "#2f2219", roughness: 1 });
    const top = at.y0 + (at.y1 - at.y0) * 0.86;
    const cx = (at.x0 + at.x1) / 2;
    return (
      <group>
        <Box x0={at.x0 + 0.8} x1={at.x1 - 0.8} y0={at.y0 + 0.2} y1={top} z0={z0 + 1} z1={z - 1} m={cane} />
        <Box x0={at.x0 + 0.4} x1={at.x1 - 0.4} y0={top - 1.8} y1={top} z0={z0 + 0.8} z1={z - 0.6} m={cane} />
        <Box x0={cx - Math.min(5, (at.x1 - at.x0) * 0.2)} x1={cx + Math.min(5, (at.x1 - at.x0) * 0.2)} y0={top - 6} y1={top - 3.4} z0={z - 1} z1={z - 0.85} m={dark} cast={false} />
      </group>
    );
  }
  const drawers = front === "drawer" ? 1 : front === "drawers" ? 2 : 0;
  const w = at.x1 - at.x0;
  const cell = { key: "", col: 0, row: 0, stack: 1 };
  const cells: UnitCell[] = drawers
    ? Array.from({ length: drawers }, (_, i) => ({ ...cell, kind: "drawer", x0: at.x0, x1: at.x1, y0: at.y0 + ((at.y1 - at.y0) * i) / drawers, y1: at.y0 + ((at.y1 - at.y0) * (i + 1)) / drawers, hinge: "left", handleAt: "middle" }))
    : pairHinges(Math.max(1, Math.round(w / 48))).map((hinge, i, all) => ({ ...cell, kind: "door", x0: at.x0 + (w * i) / all.length, x1: at.x0 + (w * (i + 1)) / all.length, y0: at.y0, y1: at.y1, hinge, handleAt: hinge === "left" ? "right" : "left" }));
  const mats = { ...m, main: m.part("fronts", m.main) };
  return (
    <group position={[0, 0, z - DOOR_T - 0.1]}>
      {/* nothing shows through the gaps round doors and drawers */}
      {front !== "glass" && <Box x0={at.x0} x1={at.x1} y0={at.y0} y1={at.y1} z0={-0.7} z1={-0.4} m={m.main} cast={false} />}
      {cells.map((c, i) => (
        <StyledFront key={i} c={c} gap={0.3} style={front === "glass" ? (style === "barred" || style === "reeded" ? style : "glass") : frontStyle(style === "glass" ? "flat" : style, { kind: "drawer" })} handle={handle} at={c.handleAt} m={mats} />
      ))}
    </group>
  );
}
