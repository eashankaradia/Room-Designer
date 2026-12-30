"use client";

import * as React from "react";
import type { Room, RoomShape } from "@/lib/types";
import { isValidOutline, outline, signedArea2, wallsOf } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { MeasurePill, measureSpot } from "./WallMeasure";

type P = { xCm: number; zCm: number };

const grid = (n: number, step: number) => Math.round(n / step) * step;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Where a dragged corner lands: on a 5 cm grid, and lined up with the corners
 * either side (and any other corner) when within `tol`, so right angles are easy.
 */
export function snapCorner(shape: RoomShape, index: number, to: P, tol: number, free: boolean): P {
  if (free) return { xCm: r1(to.xCm), zCm: r1(to.zCm) };
  let x = grid(to.xCm, 5);
  let z = grid(to.zCm, 5);
  let bx = tol;
  let bz = tol;
  shape.points.forEach((p, i) => {
    if (i === index) return;
    const dx = Math.abs(p.xCm - to.xCm);
    const dz = Math.abs(p.zCm - to.zCm);
    if (dx < bx) {
      bx = dx;
      x = p.xCm;
    }
    if (dz < bz) {
      bz = dz;
      z = p.zCm;
    }
  });
  return { xCm: x, zCm: z };
}

/**
 * Where the next drawn corner goes: straight across or down from the last
 * corner when nearly so, lined up with the first corner (so the room closes
 * square), on a 5 cm grid otherwise. Lengths from the last corner are whole cm.
 */
export function snapDrawPoint(points: P[], to: P, tol: number, free: boolean): P {
  if (free) return { xCm: r1(to.xCm), zCm: r1(to.zCm) };
  const last = points[points.length - 1];
  const first = points[0];
  let x = grid(to.xCm, 5);
  let z = grid(to.zCm, 5);
  if (first && points.length >= 2 && Math.hypot(to.xCm - first.xCm, to.zCm - first.zCm) < tol * 1.2) return { ...first };
  if (last) {
    const dx = to.xCm - last.xCm;
    const dz = to.zCm - last.zCm;
    const ang = Math.abs((Math.atan2(dz, dx) * 180) / Math.PI);
    const nearFlat = ang < 8 || ang > 172;
    const nearUpright = Math.abs(ang - 90) < 8;
    if (nearFlat) z = last.zCm;
    if (nearUpright) x = last.xCm;
    // line up with the first corner, so the last wall can close square
    if (first && points.length >= 2) {
      if (nearFlat && Math.abs(to.xCm - first.xCm) < tol) x = first.xCm;
      if (nearUpright && Math.abs(to.zCm - first.zCm) < tol) z = first.zCm;
    }
    if (nearFlat && x !== first?.xCm) x = last.xCm + Math.round(x - last.xCm);
    if (nearUpright && z !== first?.zCm) z = last.zCm + Math.round(z - last.zCm);
  }
  return { xCm: x, zCm: z };
}

/** Corner handles to drag, and a + on each wall to add a corner half way. */
export function ShapeHandles({ room, px }: { room: Room; px: (n: number) => number }) {
  const picked = useUIStore((s) => s.shapeCorner);
  const side = useUIStore((s) => s.shapeSide);
  const pts = outline(room);
  const on = side == null ? undefined : wallsOf(room)[side];
  return (
    <g data-testid="shape-handles">
      {on && <line x1={on.a.x} y1={on.a.z} x2={on.b.x} y2={on.b.z} stroke="#b07a3e" strokeWidth={px(5)} strokeLinecap="round" pointerEvents="none" />}
      {wallsOf(room).map((w) => {
        if (w.length < px(60)) return null;
        const m = { x: (w.a.x + w.b.x) / 2 + w.normal.x * px(18), z: (w.a.z + w.b.z) / 2 + w.normal.z * px(18) };
        return (
          <g key={w.id} data-split={w.id} className="cursor-pointer" aria-label="Add a corner here">
            <circle cx={m.x} cy={m.z} r={px(16)} fill="transparent" />
            <circle cx={m.x} cy={m.z} r={px(9)} fill="#fff" stroke="#b07a3e" strokeWidth={px(1.5)} />
            <path d={`M ${m.x - px(4.5)} ${m.z} H ${m.x + px(4.5)} M ${m.x} ${m.z - px(4.5)} V ${m.z + px(4.5)}`} stroke="#b07a3e" strokeWidth={px(1.8)} strokeLinecap="round" />
          </g>
        );
      })}
      {pts.map((p, i) => (
        <g key={i} data-corner={i} className="cursor-move" data-testid={`corner-${i}`}>
          <circle cx={p.x} cy={p.z} r={px(18)} fill="transparent" />
          <circle cx={p.x} cy={p.z} r={px(picked === i ? 9 : 7)} fill={picked === i ? "#b07a3e" : "#fff"} stroke="#b07a3e" strokeWidth={px(2)} />
        </g>
      ))}
    </g>
  );
}

/** Where a drawn wall's length goes: on the outside of the room so far. */
export function drawnSpot(points: P[], a: P, b: P, px: (n: number) => number) {
  const pt = (p: P) => ({ x: p.xCm, z: p.zCm });
  return measureSpot(pt(a), pt(b), px(22), signedArea2(points.map(pt)) < 0);
}

/** The outline being drawn: placed corners, the wall to the pointer, and every wall's length (tap one to type it). */
export function DrawLayer({ hover, px, editing, name, open }: { /** A path: the line doesn't close. */ open?: boolean; hover: P | null; px: (n: number) => number; /** The length being typed: a wall's index, or "next". */ editing?: string; name: string }) {
  const points = useUIStore((s) => s.drawPoints);
  const last = points[points.length - 1];
  const all = hover && last ? [...points, hover] : points;
  const len = hover && last ? Math.hypot(hover.xCm - last.xCm, hover.zCm - last.zCm) : 0;
  const closing = !open && hover && points.length >= 3 && hover.xCm === points[0].xCm && hover.zCm === points[0].zCm;
  return (
    <g pointerEvents="none" data-testid="draw-layer">
      {!open && all.length >= 3 && <polygon points={all.map((p) => `${p.xCm},${p.zCm}`).join(" ")} fill="#b07a3e" fillOpacity={0.08} />}
      <polyline points={all.map((p) => `${p.xCm},${p.zCm}`).join(" ")} fill="none" stroke="#b07a3e" strokeWidth={px(3)} strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={p.xCm} cy={p.zCm} r={px(i === 0 ? (closing ? 10 : 7) : 5)} fill={i === 0 ? "#b07a3e" : "#fff"} stroke="#b07a3e" strokeWidth={px(2)} />
      ))}
      {hover && <circle cx={hover.xCm} cy={hover.zCm} r={px(4)} fill="#b07a3e" />}
      {points.slice(1).map((b, i) =>
        editing === String(i) ? null : <MeasurePill key={`m${i}`} at={drawnSpot(points, points[i], b, px)} label={`${r1(Math.hypot(b.xCm - points[i].xCm, b.zCm - points[i].zCm))} cm`} px={px} measure={String(i)} name={name} />,
      )}
      {hover && last && len > 1 && editing !== "next" && <MeasurePill at={drawnSpot(points, last, hover, px)} label={`${Math.round(len)} cm`} px={px} tone="dark" />}
    </g>
  );
}

/** Turn the drawn corners into the room's outline, if they make a room. Returns whether it did. */
export function finishDrawing(roomId: string, points: Array<{ xCm: number; zCm: number }>, onShift?: (s: RoomShape) => void): boolean {
  if (!isValidOutline(points)) return false;
  onShift?.({ points, wallIds: points.map((_, i) => `d${i}`) });
  useProjectStore.getState().redrawRoom(roomId, points);
  useUIStore.getState().setPlanTool("shape");
  return true;
}
