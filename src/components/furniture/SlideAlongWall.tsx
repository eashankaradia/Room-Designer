"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { gapsOf, moveTo, wallContext } from "@/lib/geometry/wallNeighbours";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { Tooltip, cx } from "@/components/ui";

/** Screen pixels for each centimetre while dragging the slide handle. */
const PX_PER_CM = 6;

const fmt = (v: number) => `${Math.round(v * 10) / 10} cm`;

/**
 * Slide a piece along the wall it backs onto, one centimetre at a time: drag
 * the handle left or right, or tap (or hold) the arrows. The gaps to the
 * nearest things on each side update as it moves; the move is saved once, on
 * release.
 */
export function SlideAlongWall({ room, item }: { room: Room; item: FurniturePlacement }) {
  const flatWall = useUIStore((s) => s.wallFlat?.wall);
  const ctx = React.useMemo(() => wallContext(room, item, flatWall), [room, item, flatWall]);
  const [shift, setShift] = React.useState(0);
  const drag = React.useRef<{ x: number; id: number } | null>(null);
  const hold = React.useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval>; n: number } | null>(null);

  const [dragging, setDragging] = React.useState(false);
  const stopHold = React.useCallback(() => {
    const h = hold.current;
    if (!h) return;
    clearTimeout(h.t);
    clearInterval(h.i);
    hold.current = null;
  }, []);
  React.useEffect(() => stopHold, [stopHold]);
  if (!ctx || item.locked) return null;

  const at = (cm: number) => moveTo(ctx, item, ctx.self.x0 + cm);
  const gaps = gapsOf(ctx);
  // the gaps shown while sliding, kept within the wall like the move itself
  const lo = -ctx.self.x0;
  const hi = ctx.wall.length - ctx.self.x1;
  const clamp = (cm: number) => Math.max(Math.min(0, lo), Math.min(Math.max(0, hi), cm));
  const s = clamp(shift);
  const live = { left: gaps.left + s, right: gaps.right - s };

  const preview = (cm: number) => {
    const pos = at(cm);
    useUIStore.getState().setPreview({ id: item.id, ...pos, elevationCm: item.elevationCm, rotationDeg: item.rotationDeg });
  };
  const commit = (cm: number) => {
    useUIStore.getState().setPreview(null);
    setShift(0);
    if (Math.abs(cm) < 0.05) return;
    useProjectStore.getState().updateFurniture(room.id, item.id, at(cm));
  };

  const startHold = (dir: 1 | -1) => {
    stopHold();
    const h: NonNullable<typeof hold.current> = { n: dir };
    hold.current = h;
    setShift(dir);
    preview(clamp(dir));
    h.t = setTimeout(() => {
      h.i = setInterval(() => {
        h.n += dir;
        setShift(h.n);
        preview(clamp(h.n));
      }, 70);
    }, 400);
  };
  const endHold = () => {
    const h = hold.current;
    if (!h) return;
    stopHold();
    commit(clamp(h.n));
  };

  const arrow = (dir: 1 | -1) => (
    <button
      type="button"
      aria-label={dir < 0 ? "Slide 1 cm left" : "Slide 1 cm right"}
      className="inline-flex h-8 w-7 touch-none select-none items-center justify-center rounded-lg text-ink-soft hover:bg-panel hover:text-ink"
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        startHold(dir);
      }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        commit(clamp(dir));
      }}
    >
      {dir < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
    </button>
  );

  return (
    <span className="flex items-center rounded-lg bg-panel/70" data-testid="slide-along-wall">
      {arrow(-1)}
      <Tooltip content="Drag left or right to slide along the wall a centimetre at a time">
        <span
          role="slider"
          tabIndex={0}
          aria-label="Slide along the wall"
          aria-valuenow={Math.round(live.left * 10) / 10}
          aria-valuetext={`${fmt(live.left)} on the left, ${fmt(live.right)} on the right`}
          className={cx("inline-flex h-8 cursor-ew-resize touch-none select-none items-center gap-1 rounded-md px-1.5 text-[11.5px] tabular-nums text-ink-soft", dragging && "bg-surface text-ink")}
          onPointerDown={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, id: e.pointerId };
            setDragging(true);
            setShift(0);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const cm = clamp(Math.round((e.clientX - d.x) / PX_PER_CM));
            if (cm !== shift) {
              setShift(cm);
              preview(cm);
            }
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            drag.current = null;
            setDragging(false);
            commit(clamp(Math.round((e.clientX - d.x) / PX_PER_CM)));
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            useUIStore.getState().setPreview(null);
            setShift(0);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            e.stopPropagation();
            commit(clamp(e.key === "ArrowLeft" ? -1 : 1));
          }}
        >
          <span>{fmt(live.left)}</span>
          <MoveHorizontal className="h-3.5 w-3.5 shrink-0" />
          <span>{fmt(live.right)}</span>
        </span>
      </Tooltip>
      {arrow(1)}
    </span>
  );
}
