"use client";

import * as React from "react";
import { Check, Magnet, PenLine, Plus, Trash2 } from "lucide-react";
import { Button, NumberField, Select, cx } from "@/components/ui";
import type { AreaOutline, Room } from "@/lib/types";
import { GARDEN_PRESETS } from "@/lib/furniture/catalog";
import { PATH_LIMITS, areaOfCm2, bowSide, curveLength, edgeOfCm, movePoint, removePoint, setSideLength, sideCount, sideLength, splitSide, validArea } from "@/lib/geometry/areaShape";
import { areaCm2, cornerAngle, isValidOutline, perimeterCm, setCornerAngle, shapeOf, wallsOf } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CROSSES, keepOutline, useEditedArea } from "./areaEditing";

/** Exact numbers for the corner or side picked while shaping a garden or something laid in it. */

const r1 = (n: number) => Math.round(n * 10) / 10;
export const sqm = (cm2: number) => `${(cm2 / 10000).toFixed(2)} m²`;
export const metres = (cm: number) => `${(cm / 100).toFixed(2)} m`;
type P = { xCm: number; zCm: number };
const ROW = "grid grid-cols-3 gap-2";

/** Catch on corners, edges and the 5 cm grid, or put things exactly where you let go. */
function SnapToggle() {
  const on = useUIStore((s) => s.settings.snapping);
  const update = useUIStore((s) => s.updateSettings);
  return (
    <Button size="sm" variant="ghost" aria-pressed={on} title={on ? "Corners catch on edges, other corners and a 5 cm grid" : "Corners go exactly where you let go"} onClick={() => update({ snapping: !on })}>
      <Magnet className={cx("h-3.5 w-3.5", !on && "opacity-40")} /> {on ? "Snapping on" : "Snapping off"}
    </Button>
  );
}

const Total = ({ area, round }: { area: number; round: number }) => (
  <p className="text-[12.5px] tabular-nums text-ink-soft" data-testid="shape-total">
    <span className="font-semibold text-ink">{sqm(area)}</span> · {metres(round)} round the edge
  </p>
);

/** How far along a side a new corner goes. */
function AddCorner({ length, onAdd }: { length: number; onAdd: (at: number) => void }) {
  const [at, setAt] = React.useState<number | null>(null);
  const value = Math.min(at ?? r1(length / 2), r1(length - 5));
  return (
    <div className="flex items-end gap-2">
      <div className="w-32">
        <NumberField label="New corner at" value={value} min={5} max={r1(length - 5)} onCommit={setAt} />
      </div>
      <Button size="sm" disabled={length < 10} onClick={() => onAdd(value)}>
        <Plus className="h-3.5 w-3.5" /> Add a corner
      </Button>
    </div>
  );
}

function CornerFields({ points, index, ends, check, onMove, onAngle }: { points: P[]; index: number; /** The end of a path has no angle. */ ends: boolean; check: (points: P[]) => string | null; onMove: (to: P) => void; onAngle: (deg: number) => void }) {
  const p = points[index];
  const to = (patch: Partial<P>) => ({ xCm: p.xCm, zCm: p.zCm, ...patch });
  const moved = (patch: Partial<P>) => check(points.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  return (
    <div className={ROW}>
      <NumberField label="From the left" value={r1(p.xCm)} min={-10000} max={10000} validate={(xCm) => moved({ xCm })} onCommit={(xCm) => onMove(to({ xCm }))} />
      <NumberField label="From the top" value={r1(p.zCm)} min={-10000} max={10000} validate={(zCm) => moved({ zCm })} onCommit={(zCm) => onMove(to({ zCm }))} />
      {!ends && <NumberField label="Angle" unit="°" value={r1(cornerAngle(points, index))} min={5} max={355} validate={(deg) => check(setCornerAngle(points, index, deg))} onCommit={onAngle} />}
    </div>
  );
}

/** The garden's own outline: its size, and the picked corner or side. */
export function GardenDetails({ room }: { room: Room }) {
  const corner = useUIStore((s) => s.shapeCorner);
  const side = useUIStore((s) => s.shapeSide);
  const ui = useUIStore.getState();
  const store = useProjectStore.getState();
  const shape = shapeOf(room);
  const n = shape.points.length;
  const wall = side != null ? wallsOf(room)[side] : undefined;
  const check = (points: P[]) => (isValidOutline(points) ? null : CROSSES);
  return (
    <div className="flex flex-col gap-2" data-testid="shape-details">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Total area={areaCm2(room)} round={perimeterCm(room)} />
        <SnapToggle />
      </div>
      {corner != null && corner < n && (
        <>
          <CornerFields key={`c${corner}`} points={shape.points} index={corner} ends={false} check={check} onMove={(to) => store.moveCorner(room.id, corner, to)} onAngle={(deg) => store.setRoomShape(room.id, { ...shape, points: setCornerAngle(shape.points, corner, deg) })} />
          <Button size="sm" variant="danger" className="self-start" disabled={n <= 3} onClick={() => (store.removeCorner(room.id, corner), ui.setShapeCorner(null))}>
            <Trash2 className="h-3.5 w-3.5" /> Remove this corner
          </Button>
        </>
      )}
      {wall && (
        <div className="flex flex-wrap items-end gap-3" key={wall.id}>
          <div className="w-28">
            <NumberField label="Length" value={r1(wall.length)} min={10} max={5000} onCommit={(cm) => store.setWallLength(room.id, wall.id, cm)} />
          </div>
          <AddCorner length={wall.length} onAdd={(at) => store.splitWall(room.id, wall.id, at) && ui.setShapeCorner(wall.index + 1)} />
        </div>
      )}
    </div>
  );
}

/** The bar over the plan while changing the shape of a patio, lawn, bed, path or pond. */
export function AreaBar({ room }: { room: Room }) {
  const { piece, base: o } = useEditedArea(room);
  const corner = useUIStore((s) => s.shapeCorner);
  const side = useUIStore((s) => s.shapeSide);
  const [error, setError] = React.useState<string | null>(null);
  const ui = useUIStore.getState();
  if (!piece || !o) return null;
  const path = o.pathCm;
  const least = path ? 2 : 3;
  const keep = (next: AreaOutline) => {
    const ok = keepOutline(room, piece, next);
    setError(ok ? null : CROSSES);
    return ok;
  };
  const valid = (next: AreaOutline) => (validArea(next) ? null : CROSSES);
  const onCorner = corner != null && corner < o.points.length;
  const onSide = side != null && side < sideCount(o);
  const done = () => {
    ui.setPlanTool("select");
    ui.select({ kind: "furniture", id: piece.id });
  };
  return (
    <div className="flex flex-col gap-2" data-testid="area-bar">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div>
          <p className="text-[12.5px] font-semibold text-ink">{piece.name}</p>
          <Total area={areaOfCm2(piece)} round={edgeOfCm(piece)} />
        </div>
        <SnapToggle />
      </div>
      {!onCorner && !onSide && (
        <p className="text-[12.5px] leading-snug text-ink-soft">
          Drag a corner or a side to move it. Tap <b>+</b> to add a corner, or drag it to curve that side. Tap a measurement to type its exact length.
        </p>
      )}
      {onCorner && (
        <CornerFields
          key={`c${corner}`}
          points={o.points}
          index={corner}
         
          ends={!!path && (corner === 0 || corner === o.points.length - 1)}
          check={(points) => valid({ ...o, points: points.map((q, i) => ({ ...o.points[i], xCm: q.xCm, zCm: q.zCm })) })}
          onMove={(to) => keep(movePoint(o, corner, to))}
          onAngle={(deg) => keep({ ...o, points: setCornerAngle(o.points, corner, deg) })}
        />
      )}
      {onSide && (
        <div className="flex flex-wrap items-end gap-3" key={`s${side}`}>
          <div className="w-24">
            <NumberField label="Length" value={r1(sideLength(o, side))} min={5} max={10000} validate={(cm) => valid(setSideLength(o, side, cm))} onCommit={(cm) => keep(setSideLength(o, side, cm))} />
          </div>
          {!o.smooth && (
            <div className="w-28">
              <NumberField label="Curves out" value={o.points[side].bowCm ?? 0} min={-r1(sideLength(o, side) * 0.6)} max={r1(sideLength(o, side) * 0.6)} validate={(cm) => valid(bowSide(o, side, cm))} onCommit={(cm) => keep(bowSide(o, side, cm))} />
            </div>
          )}
          {!o.points[side].bowCm && !o.smooth && <AddCorner length={sideLength(o, side)} onAdd={(at) => keep(splitSide(o, side, at)) && ui.setShapeCorner(side + 1)} />}
          {!!o.points[side].bowCm && !o.smooth && <p className="pb-2 text-[12px] tabular-nums text-ink-soft">{metres(curveLength(o, side))} along the curve</p>}
        </div>
      )}
      {error && <p className="text-[12px] text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        {onCorner ? (
          <Button size="sm" variant="danger" disabled={o.points.length <= least} onClick={() => keep(removePoint(o, corner)) && ui.setShapeCorner(null)}>
            <Trash2 className="h-3.5 w-3.5" /> Remove this corner
          </Button>
        ) : (
          <Button size="sm" onClick={() => ui.editArea({ id: piece.id, ...(path ? { pathCm: path } : {}) }, "draw")}>
            <PenLine className="h-3.5 w-3.5" /> Draw it again
          </Button>
        )}
        {o.points.length > 2 && (
          <Button size="sm" aria-pressed={!!o.smooth} variant={o.smooth ? "primary" : "secondary"} onClick={() => keep({ ...o, smooth: o.smooth ? undefined : true, points: o.points.map((q) => ({ xCm: q.xCm, zCm: q.zCm })) })}>
            Flowing curves
          </Button>
        )}
        {path && (
          <label className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
            Width
            <span className="w-24">
              <NumberField value={path} {...PATH_LIMITS} validate={(pathCm) => valid({ ...o, pathCm })} onCommit={(pathCm) => keep({ ...o, pathCm })} />
            </span>
          </label>
        )}
        <Button size="sm" variant="primary" className="ml-auto" onClick={done}>
          <Check className="h-3.5 w-3.5" /> Done
        </Button>
      </div>
    </div>
  );
}

/** What can be drawn to its own shape, and how each is drawn. */
export const DRAWN_AREAS = GARDEN_PRESETS.filter((p) => p.category === "gardenArea" && p.params.area !== "steppingStones" && p.params.area !== "steps" && !p.params.terrain && !["garden-area-raised-patio", "garden-area-raised-lawn", "garden-area-raised-bed"].includes(p.id) && p.id !== "garden-area-patio-round" && p.id !== "garden-area-parking");
export const drawNew = (presetId: string) => useUIStore.getState().editArea({ presetId, ...(presetId === "garden-area-path" ? { pathCm: 90 } : {}) }, "draw");

/** What is being drawn: a patio, a lawn, a bed... */
export function AreaKind({ room }: { room: Room }) {
  const edit = useUIStore((s) => s.areaEdit);
  if (!edit) return null;
  const old = edit.id && room.furniture.find((f) => f.id === edit.id);
  if (old) return <span className="text-[12.5px] font-semibold text-ink">Draw {old.name.toLowerCase()} again</span>;
  const pick = (presetId: string) => {
    const { drawPoints } = useUIStore.getState();
    drawNew(presetId);
    // changing your mind keeps what's drawn so far
    useUIStore.getState().setDrawPoints(drawPoints);
  };
  return (
    <div className="w-44">
      <Select<string> ariaLabel="What to draw" value={edit.presetId ?? ""} onChange={pick} options={DRAWN_AREAS.map((p) => ({ value: p.id, label: `Draw: ${p.name}` }))} />
    </div>
  );
}

export function PathWidth() {
  const edit = useUIStore((s) => s.areaEdit);
  if (!edit?.pathCm) return null;
  return (
    <label className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
      Width
      <span className="w-24">
        <NumberField value={edit.pathCm} {...PATH_LIMITS} onCommit={(pathCm) => useUIStore.setState({ areaEdit: { ...edit, pathCm } })} />
      </span>
    </label>
  );
}
