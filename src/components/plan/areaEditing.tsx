"use client";

import * as React from "react";
import type { AreaOutline, FurniturePlacement, Room } from "@/lib/types";
import { isGarden } from "@/lib/garden/boundaries";
import { houseOutlines } from "@/lib/garden/ground";
import { GARDEN_PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { areaPolygonInPlan, outlineInPlan, outlineLine, outlinePolygon, placedOutline, sideCount, sideLength, sideMiddle, snapToShapes, validArea } from "@/lib/geometry/areaShape";
import { cornerAngle, outline, signedArea2, type Pt } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { snapCorner, snapDrawPoint } from "./ShapeEditor";
import { MeasurePill, measureSpot } from "./WallMeasure";

/** Drawing and reshaping a patio, lawn, bed, path or pond on the plan, with the same tools as the garden's own outline. */

type P = { xCm: number; zCm: number };
const r1 = (n: number) => Math.round(n * 10) / 10;

export const CROSSES = "The edges would cross, or a side is too short.";

/** The area being reshaped, as it is in the document. */
export function useEditedArea(room: Room) {
  const edit = useUIStore((s) => s.areaEdit);
  const piece = edit?.id ? room.furniture.find((f) => f.id === edit.id) : undefined;
  const base = React.useMemo(() => (piece ? outlineInPlan(piece) : null), [piece]);
  return { edit, piece, base };
}

/** Give an area this outline (in the garden's plan). Refused when its edges would cross. */
export function keepOutline(room: Room, piece: FurniturePlacement, o: AreaOutline): boolean {
  if (piece.locked || !validArea(o)) return false;
  useProjectStore.getState().updateFurniture(room.id, piece.id, placedOutline(piece, o));
  return true;
}

/** Turn the drawn points into an area: a new piece, or a new shape for the one being redrawn. Says what's wrong when they don't make one. */
export function finishArea(room: Room, points: P[]): string | null {
  const ui = useUIStore.getState();
  const edit = ui.areaEdit;
  if (!edit) return null;
  const path = edit.pathCm;
  // sides run clockwise, so "out" is always the same way
  const round = !path && signedArea2(points.map((p) => ({ x: p.xCm, z: p.zCm }))) < 0 ? [...points].reverse() : points;
  const o: AreaOutline = { points: round.map((p) => ({ ...p })), ...(path ? { pathCm: path } : {}) };
  if (!validArea(o)) return path ? "The path runs into itself or bends too tightly. Undo a point, or make it narrower." : "The edges cross or a side is too short. Undo a corner and try again.";
  const store = useProjectStore.getState();
  const old = edit.id ? room.furniture.find((f) => f.id === edit.id) : undefined;
  if (old) store.updateFurniture(room.id, old.id, placedOutline(old, o));
  const preset = old ? undefined : GARDEN_PRESETS.find((p) => p.id === edit.presetId);
  if (!old && !preset) return null;
  const made = preset && placementFromPreset(preset, room);
  if (made) store.addFurniture(room.id, { ...made, ...placedOutline(made, o) });
  ui.setShowFurniture(true);
  ui.editArea({ id: (old ?? made)!.id }, "shape");
  return null;
}

/** Edges worth meeting exactly: the garden's own, the house's, and the other areas'. */
export function useEdgesAround(room: Room, exceptId?: string): Pt[][] {
  const editing = useUIStore((s) => !!s.areaEdit);
  const rooms = useProjectStore((s) => s.rooms);
  return React.useMemo(
    () => (editing && isGarden(room) ? [outline(room), ...houseOutlines(room, rooms), ...room.furniture.filter((f) => f.category === "gardenArea" && f.id !== exceptId && f.params.area !== "steppingStones").map(areaPolygonInPlan)] : []),
    [editing, room, rooms, exceptId],
  );
}

export const snapAreaCorner = (o: AreaOutline, i: number, to: P, around: Pt[][], tol: number, free: boolean): P => {
  const usual = snapCorner({ points: o.points, wallIds: [] }, i, to, tol, free);
  return free ? usual : snapToShapes(to, around, tol, usual);
};

export function snapAreaDraw(points: P[], to: P, around: Pt[][], tol: number, free: boolean, path: boolean): P {
  const first = points[0];
  if (!free && !path && first && points.length >= 3 && Math.hypot(to.xCm - first.xCm, to.zCm - first.zCm) < tol * 1.2) return { xCm: first.xCm, zCm: first.zCm };
  // a path never closes on its start
  const usual = snapDrawPoint(path ? points.slice(-1) : points, to, tol, free);
  return free ? usual : snapToShapes(to, around, tol, usual);
}

export const outlineRoom = (room: Room, piece: FurniturePlacement, o: AreaOutline): Room => ({ ...room, furniture: room.furniture.map((f) => (f.id === piece.id ? { ...f, ...placedOutline(f, o) } : f)) });

/** Where a side's length is written: out from the middle of its curve. */
export const areaSpot = (o: AreaOutline, i: number, px: (n: number) => number) => {
  const [a, b] = [o.points[i], o.points[(i + 1) % o.points.length]];
  const m = sideMiddle(o, i);
  const s = measureSpot({ x: a.xCm, z: a.zCm }, { x: b.xCm, z: b.zCm }, 0);
  // beside an inside corner the two lengths would sit on each other outside: there they go inside
  const inner = !o.pathCm && [i, (i + 1) % o.points.length].some((k) => cornerAngle(o.points, k) > 200);
  const off = inner ? -px(26) : px(24) + (o.pathCm ? o.pathCm / 2 : 0);
  return { ...s, x: m.x + m.nx * off, z: m.z + m.nz * off };
};

const line = (pts: Pt[]) => pts.map((p) => `${r1(p.x)},${r1(p.z)}`).join(" ");

/** The area's edge with its corners to drag, a + on each side (tap for a corner, drag for a curve), and every side's length. */
export function AreaHandles({ o, px, typing }: { o: AreaOutline; px: (n: number) => number; typing?: string }) {
  const corner = useUIStore((s) => s.shapeCorner);
  const side = useUIStore((s) => s.shapeSide);
  const run = outlineLine(o);
  const sides = Array.from({ length: sideCount(o) }, (_, i) => {
    const [a, b] = [o.points[i], o.points[(i + 1) % o.points.length]];
    const from = run.findIndex((q) => q.x === a.xCm && q.z === a.zCm);
    const to = run.findIndex((q, k) => k > from && q.x === b.xCm && q.z === b.zCm);
    return { i, pts: [...run.slice(Math.max(0, from), to < 0 ? undefined : to + 1), { x: b.xCm, z: b.zCm }], length: sideLength(o, i), mid: sideMiddle(o, i) };
  });
  return (
    <g data-testid="area-handles">
      <polygon points={line(outlinePolygon(o))} fill="#b07a3e" fillOpacity={0.1} stroke="#b07a3e" strokeWidth={px(o.pathCm ? 1.2 : 2)} pointerEvents="none" />
      {sides.map((s) => (
        <g key={s.i} data-area-side={s.i} className="cursor-move">
          <polyline points={line(s.pts)} fill="none" stroke={side === s.i ? "#b07a3e" : "transparent"} strokeOpacity={side === s.i ? 0.9 : 1} strokeWidth={px(side === s.i ? 5 : 16)} strokeLinecap="round" pointerEvents="stroke" />
          {o.pathCm && <polyline points={line(s.pts)} fill="none" stroke="#b07a3e" strokeWidth={px(1.5)} strokeDasharray={`${px(6)} ${px(4)}`} pointerEvents="none" />}
        </g>
      ))}
      {sides.map((s) => (typing === String(s.i) || (s.length < px(46) && side !== s.i) ? null : <MeasurePill key={s.i} at={areaSpot(o, s.i, px)} px={px} label={`${r1(s.length)} cm`} measure={String(s.i)} name="side" />))}
      {sides.map((s) =>
        s.length < px(52) ? null : (
          <g key={s.i} data-area-mid={s.i} className="cursor-pointer" aria-label="Tap to add a corner, drag to curve">
            <circle cx={s.mid.x} cy={s.mid.z} r={px(14)} fill="transparent" />
            <circle cx={s.mid.x} cy={s.mid.z} r={px(8)} fill="#fff" stroke="#b07a3e" strokeWidth={px(1.5)} />
            <path d={`M ${s.mid.x - px(4)} ${s.mid.z} H ${s.mid.x + px(4)} M ${s.mid.x} ${s.mid.z - px(4)} V ${s.mid.z + px(4)}`} stroke="#b07a3e" strokeWidth={px(1.7)} strokeLinecap="round" />
          </g>
        ),
      )}
      {o.points.map((p, i) => (
        <g key={i} data-corner={i} className="cursor-move" data-testid={`area-corner-${i}`}>
          <circle cx={p.xCm} cy={p.zCm} r={px(17)} fill="transparent" />
          <circle cx={p.xCm} cy={p.zCm} r={px(corner === i ? 9 : 7)} fill={corner === i ? "#b07a3e" : "#fff"} stroke="#b07a3e" strokeWidth={px(2)} />
        </g>
      ))}
    </g>
  );
}

/** The path as wide as it will be, while its middle is being drawn. */
export function PathPreview({ points, hover, pathCm }: { points: P[]; hover: P | null; pathCm: number }) {
  const last = points[points.length - 1];
  const all = hover && last && Math.hypot(hover.xCm - last.xCm, hover.zCm - last.zCm) > 1 ? [...points, hover] : points;
  if (all.length < 2) return null;
  return <polygon points={line(outlinePolygon({ points: all, pathCm }))} fill="#b07a3e" fillOpacity={0.16} stroke="none" pointerEvents="none" />;
}

/** Where the house stands against the garden, faintly, to shape the garden round it. */
export function HouseFootprint({ room, px }: { room: Room; px: (n: number) => number }) {
  const rooms = useProjectStore((s) => s.rooms);
  const shapes = React.useMemo(() => houseOutlines(room, rooms), [room, rooms]);
  return (
    <g pointerEvents="none" data-testid="house-footprint">
      {shapes.map((pts, i) => (
        <polygon key={i} points={line(pts)} fill="#4b4540" fillOpacity={0.1} stroke="#4b4540" strokeOpacity={0.35} strokeWidth={px(1)} />
      ))}
    </g>
  );
}
