"use client";

import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, PenLine, Trash2, Undo2, X } from "lucide-react";
import { Button, cx } from "@/components/ui";
import type { Room } from "@/lib/types";
import { isGarden } from "@/lib/garden/boundaries";
import { isValidOutline, outline, shapeOf, templateShape } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { finishDrawing } from "./ShapeEditor";
import { AreaBar, AreaKind, GardenDetails, PathWidth } from "./ShapeDetails";
import { finishArea } from "./areaEditing";

type Template = "rect" | "L" | "T" | "bay";
const TEMPLATES: Array<{ id: Template; label: string }> = [
  { id: "rect", label: "Rectangle" },
  { id: "L", label: "L-shape" },
  { id: "T", label: "T-shape" },
  { id: "bay", label: "With a bay" },
];

/** The bar over the plan while reshaping the room or drawing its walls. */
export function ShapeToolbar({ room }: { room: Room }) {
  const tool = useUIStore((s) => s.planTool);
  const area = useUIStore((s) => !!s.areaEdit);
  const inSetup = useUIStore((s) => s.setup?.roomId === room.id);
  return (
    <div className="pointer-events-auto mx-auto w-full max-w-xl rounded-xl border border-line bg-surface/95 p-2.5 shadow-soft backdrop-blur" data-testid="shape-toolbar">
      {inSetup && <SetupSteps room={room} step={1} />}
      {tool === "draw" ? <DrawBar room={room} /> : area ? <AreaBar room={room} /> : <ReshapeBar room={room} />}
    </div>
  );
}

const STEP_NAMES = ["Walls", "Doors and windows", "Furniture"];

/** "Step 1 of 3" header for a new room's setup, with a way out. */
export function SetupSteps({ room, step }: { room: Room; step: 1 | 2 }) {
  const setSetup = useUIStore((s) => s.setSetup);
  return (
    <div className="mb-2 flex items-center gap-2 border-b border-line pb-2" data-testid="setup-steps">
      <ol className="flex flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px]">
        {STEP_NAMES.map((name, i) => (
          <li key={name} className={cx("flex items-center gap-1", i + 1 === step ? "font-semibold text-ink" : i + 1 < step ? "text-ink-soft" : "text-ink-faint")}>
            <span className={cx("flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10.5px]", i + 1 === step ? "bg-ink text-canvas" : "bg-panel")}>{i + 1}</span>
            {name}
            {i < STEP_NAMES.length - 1 && <span className="text-ink-faint">›</span>}
          </li>
        ))}
      </ol>
      <Button size="sm" variant="ghost" onClick={() => setSetup(room.id, null)}>
        Skip to furniture
      </Button>
    </div>
  );
}

function ReshapeBar({ room }: { room: Room }) {
  const corner = useUIStore((s) => s.shapeCorner);
  const picked = useUIStore((s) => s.shapeCorner ?? s.shapeSide) != null;
  const setTool = useUIStore((s) => s.setPlanTool);
  const setCorner = useUIStore((s) => s.setShapeCorner);
  const corners = shapeOf(room).points.length;
  const garden = isGarden(room);
  const inSetup = useUIStore((s) => s.setup?.roomId === room.id);
  const setSetup = useUIStore((s) => s.setSetup);
  const applyTemplate = (t: Template) => {
    const s = templateShape(t, room.lengthCm, room.widthCm);
    useProjectStore.getState().redrawRoom(room.id, s.points);
    setCorner(null);
  };
  return (
    <div className="flex flex-col gap-2">
      {garden && <GardenDetails room={room} />}
      {!(garden && picked) && (
        <>
      <p className="text-[12.5px] leading-snug text-ink-soft">
        <span className="font-semibold text-ink">Shape the {garden ? "garden" : "walls"}.</span> Drag a corner or a {garden ? "side" : "wall"} to move it. Tap <b>+</b> on a {garden ? "side" : "wall"} to add a corner there. Tap a measurement to type
        its exact length.
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-ink-faint">Start from</span>
        {TEMPLATES.map((t) => (
          <Button key={t.id} size="sm" variant="ghost" onClick={() => applyTemplate(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" onClick={() => setTool("draw")}>
          <PenLine className="h-3.5 w-3.5" /> {garden ? "Draw the fences" : "Draw the walls"}
        </Button>
        {!garden && corner != null && corner < corners && (
          <Button size="sm" variant="danger" disabled={corners <= 3} onClick={() => (useProjectStore.getState().removeCorner(room.id, corner), setCorner(null))}>
            <Trash2 className="h-3.5 w-3.5" /> Remove this corner
          </Button>
        )}
        {inSetup ? (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setSetup(room.id, "openings")}>
            Next: doors and windows <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setTool("select")}>
            <Check className="h-3.5 w-3.5" /> Done
          </Button>
        )}
      </div>
    </div>
  );
}

const DIRS = [
  { label: "Right", icon: ArrowRight, dx: 1, dz: 0 },
  { label: "Down", icon: ArrowDown, dx: 0, dz: 1 },
  { label: "Left", icon: ArrowLeft, dx: -1, dz: 0 },
  { label: "Up", icon: ArrowUp, dx: 0, dz: -1 },
];

function DrawBar({ room }: { room: Room }) {
  const points = useUIStore((s) => s.drawPoints);
  const setPoints = useUIStore((s) => s.setDrawPoints);
  const setTool = useUIStore((s) => s.setPlanTool);
  const [len, setLen] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const area = useUIStore((s) => s.areaEdit);
  const path = !!area?.pathCm;
  const valid = path ? points.length >= 2 : isValidOutline(points);
  const garden = isGarden(room);
  const side = garden ? "side" : "wall";
  const typed = Number(len.replace(",", "."));
  const add = (dx: number, dz: number) => {
    if (!(typed > 0)) return setError(`Type the ${side}'s length first.`);
    // typed walls start from the room's top-left corner when nothing is drawn yet
    const start = points[points.length - 1] ?? (() => {
      const o = outline(room)[0];
      return { xCm: o.x, zCm: o.z };
    })();
    const next = { xCm: Math.round((start.xCm + dx * typed) * 10) / 10, zCm: Math.round((start.zCm + dz * typed) * 10) / 10 };
    setPoints(points.length ? [...points, next] : [start, next]);
    setLen("");
    setError(null);
  };
  const finish = () => {
    if (area) return setError(finishArea(room, points));
    if (!finishDrawing(room.id, points)) setError(`The ${side}s cross or a ${side} is too short. Undo a corner and try again.`);
  };
  return (
    <div className="flex flex-col gap-2">
      {area ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <AreaKind room={room} />
            {path && <PathWidth />}
          </div>
          <p className="text-[12.5px] leading-snug text-ink-soft">
            {path ? "Tap along the middle of the path. Tap the last point again to finish." : "Tap each corner in turn, then tap the first corner to close it."} Corners catch on the garden&rsquo;s edge, the house and other areas. You can curve the sides afterwards.
          </p>
        </>
      ) : (
      <p className="text-[12.5px] leading-snug text-ink-soft">
        <span className="font-semibold text-ink">Draw the {garden ? "fences" : "walls"}.</span> Tap each corner of the {garden ? "garden" : "room"} in turn, then tap the first corner to close it. Tap a
        measurement to change it, or type each {side}&rsquo;s length here and pick which way it goes.
        <span className="hidden pointer-fine:inline"> With a mouse, point the way the next {side} goes and type its length.</span> {garden ? "Gates" : "Doors and windows"} move to the nearest new {side}.
      </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
          Next {side}
          <input
            inputMode="decimal"
            aria-label={`Next ${side} length`}
            value={len}
            onChange={(e) => setLen(e.target.value)}
            className="h-8 w-20 rounded-lg border border-line bg-white px-2 text-[13px] text-ink"
            placeholder="cm"
          />
          cm
        </label>
        {DIRS.map((d) => (
          <Button key={d.label} size="sm" aria-label={`Add a ${side} going ${d.label.toLowerCase()}`} onClick={() => add(d.dx, d.dz)}>
            <d.icon className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{d.label}</span>
          </Button>
        ))}
      </div>
      {error && <p className="text-[12px] text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cx("text-[12px]", points.length ? "text-ink-soft" : "text-ink-faint")}>
          {points.length === 0 ? "No corners yet" : `${points.length} corner${points.length === 1 ? "" : "s"}`}
        </span>
        <Button size="sm" variant="ghost" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>
          <Undo2 className="h-3.5 w-3.5" /> Undo corner
        </Button>
        <Button size="sm" variant="ghost" onClick={() => area ? (area.id ? useUIStore.getState().editArea({ id: area.id }, "shape") : setTool("select")) : setTool(room.shape || useUIStore.getState().setup ? "shape" : "select")}>
          <X className="h-3.5 w-3.5" /> Cancel
        </Button>
        <Button size="sm" variant="primary" className="ml-auto" disabled={!valid} onClick={finish}>
          <Check className="h-3.5 w-3.5" /> {area ? "Finish the shape" : garden ? "Finish the garden" : "Finish the room"}
        </Button>
      </div>
    </div>
  );
}
