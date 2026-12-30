"use client";

import * as React from "react";
import type * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { BOARD, drawerPull, isHollow, shelvesIn, type UnitCell, type UnitLayout } from "@/lib/furniture/units";
import { Box, Gap } from "./WardrobeModel";
import { Contents } from "./storage/Contents";

const OPEN = (105 * Math.PI) / 180;

/**
 * The box of a TV unit, sideboard, chest or kitchen unit, from unitLayout, with
 * its fronts. Shut, it is a solid block between its sides and top, as cheap to draw as it can be. Shown
 * open, the parts you can see into are hollow, doors swing on their hinges and
 * drawers slide out. `front` draws one front (door or drawer face with its
 * handle), its back at z = 0.
 */
export function UnitBody({ p, lay, m, front }: { p: FurniturePlacement; lay: UnitLayout; m: { main: THREE.Material; white: THREE.Material }; front: (c: UnitCell) => React.ReactNode }) {
  const w = p.widthCm;
  const { y0, y1, zB, zF, cells } = lay;
  const hollow = cells.filter((c) => isHollow(p, c, lay));
  const t = BOARD;
  return (
    <group>
      {!hollow.length ? (
        // sides standing up, a top lying across, and whatever is between them
        <group>
          {[-w / 2, w / 2 - t].map((x) => <Box key={x} x0={x} x1={x + t} y0={y0} y1={y1 - t} z0={zB} z1={zF} m={m.main} grain="y" />)}
          <Box x0={-w / 2 + t} x1={w / 2 - t} y0={y0} y1={y1 - t} z0={zB} z1={zF} m={m.main} />
          <Box x0={-w / 2} x1={w / 2} y0={y1 - t} y1={y1} z0={zB} z1={zF} m={m.main} grain="x" />
        </group>
      ) : (
        <group>
          <Box x0={-w / 2} x1={w / 2} y0={y0} y1={y1} z0={zB} z1={zB + t} m={m.main} />
          <Box x0={-w / 2} x1={-w / 2 + t} y0={y0} y1={y1} z0={zB + t} z1={zF} m={m.main} />
          <Box x0={w / 2 - t} x1={w / 2} y0={y0} y1={y1} z0={zB + t} z1={zF} m={m.main} />
          <Box x0={-w / 2 + t} x1={w / 2 - t} y0={y0} y1={y0 + t} z0={zB + t} z1={zF} m={m.main} />
          <Box x0={-w / 2 + t} x1={w / 2 - t} y0={y1 - t} y1={y1} z0={zB + t} z1={zF} m={m.main} />
          {cells.map((c) => (hollow.includes(c) ? <Hollow key={c.key} c={c} p={p} lay={lay} m={m} /> : <Box key={c.key} x0={Math.max(c.x0, -w / 2 + t)} x1={Math.min(c.x1, w / 2 - t)} y0={Math.max(c.y0, y0 + t)} y1={Math.min(c.y1, y1 - t)} z0={zB + t} z1={zF} m={m.main} />))}
        </group>
      )}
      {cells.map((c) => {
        if (c.kind === "open") return null;
        // behind glass a space is hollow with its door shut
        const opened = hollow.includes(c) && (c.kind !== "door" || !!p.params.doorsOpen);
        if (!opened || c.kind === "solid")
          return (
            <group key={c.key} position={[0, 0, zF]}>
              {front(c)}
              {c.kind !== "solid" && !hollow.includes(c) && <Gap x0={c.x0 + (c.x0 < -w / 2 + 0.1 ? 0.5 : 0)} x1={c.x1 - (c.x1 > w / 2 - 0.1 ? 0.5 : 0)} y0={c.y0 + (c.y0 < y0 + 0.1 ? 0.5 : 0)} y1={c.y1 - (c.y1 > y1 - 0.1 ? 0.5 : 0)} z={0} />}
            </group>
          );
        if (c.kind === "door") {
          const at = c.hinge === "left" ? c.x0 : c.x1;
          return (
            <group key={c.key} position={[at, 0, zF]} rotation={[0, c.hinge === "left" ? -OPEN : OPEN, 0]}>
              <group position={[-at, 0, 0]}>{front(c)}</group>
            </group>
          );
        }
        return (
          <group key={c.key} position={[0, 0, zF + drawerPull(zF - zB, c.row, c.stack)]}>
            {front(c)}
            <DrawerBox x0={c.x0 + t} x1={c.x1 - t} y0={c.y0 + t} y1={c.y1 - t} depth={zF - zB - 2 * t} m={m} />
            <group position={[0, 0, -zF]}>
              <Contents p={p} only={(s) => s.key === c.key} />
            </group>
          </group>
        );
      })}
      {hollow.length > 0 && <Contents p={p} only={(s) => s.kind === "shelf"} />}
    </group>
  );
}

/** Inside a part that is open: the boards either side of it, over it, and its shelves. */
function Hollow({ c, p, lay, m }: { c: UnitCell; p: FurniturePlacement; lay: UnitLayout; m: { main: THREE.Material } }) {
  const t = BOARD;
  const half = t / 2;
  const w = p.widthCm;
  const z0 = lay.zB + t;
  const z1 = lay.zF;
  const n = shelvesIn(p, c);
  const step = (c.y1 - c.y0) / n;
  return (
    <group>
      {c.x0 > -w / 2 + t && <Box x0={c.x0 - half} x1={c.x0 + half} y0={c.y0} y1={c.y1} z0={z0} z1={z1} m={m.main} />}
      {c.x1 < w / 2 - t && <Box x0={c.x1 - half} x1={c.x1 + half} y0={c.y0} y1={c.y1} z0={z0} z1={z1} m={m.main} />}
      {c.y0 > lay.y0 + t && <Box x0={c.x0} x1={c.x1} y0={c.y0 - half} y1={c.y0 + half} z0={z0} z1={z1} m={m.main} />}
      {Array.from({ length: n - 1 }, (_, i) => (
        <Box key={i} x0={c.x0 + half} x1={c.x1 - half} y0={c.y0 + (i + 1) * step - half} y1={c.y0 + (i + 1) * step + half} z0={z0} z1={z1 - 1.5} m={m.main} />
      ))}
    </group>
  );
}

/** A drawer's sides, back and bottom, behind a front whose back is at z = 0. */
export function DrawerBox({ x0, x1, y0, y1, depth, m }: { x0: number; x1: number; y0: number; y1: number; depth: number; m: { white: THREE.Material } }) {
  const t = 1.2;
  const top = y0 + (y1 - y0) * DRAWER_SIDE;
  return (
    <group>
      <Box x0={x0} x1={x1} y0={y0} y1={y0 + t} z0={-depth} z1={0} m={m.white} />
      <Box x0={x0} x1={x0 + t} y0={y0 + t} y1={top} z0={-depth} z1={0} m={m.white} />
      <Box x0={x1 - t} x1={x1} y0={y0 + t} y1={top} z0={-depth} z1={0} m={m.white} />
      <Box x0={x0 + t} x1={x1 - t} y0={y0 + t} y1={top} z0={-depth} z1={-depth + t} m={m.white} />
    </group>
  );
}
/** How much of a drawer's height its sides take. */
export const DRAWER_SIDE = 0.72;
