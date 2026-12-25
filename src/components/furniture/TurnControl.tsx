"use client";

import * as React from "react";
import { RotateCcw, RotateCw } from "lucide-react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { swivels, turnTo } from "@/lib/furniture/swivel";
import { commitTurn, previewTurn } from "@/lib/furniture/turning";
import { useUIStore } from "@/lib/store/uiStore";
import { Tooltip, cx } from "@/components/ui";

/** How far each tap of an arrow turns it. */
const TAP_DEG = 15;

/**
 * Turn a swivel seat on its base: drag the middle left or right to spin it, or
 * tap (or hold) the arrows. It is saved once, on release.
 */
export function TurnControl({ room, item }: { room: Room; item: FurniturePlacement }) {
  const live = useUIStore((s) => (s.preview?.id === item.id ? s.preview.rotationDeg : null));
  const [dragging, setDragging] = React.useState(false);
  const drag = React.useRef<{ x: number; id: number } | null>(null);
  const hold = React.useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval>; by: number } | null>(null);

  const stopHold = React.useCallback(() => {
    const h = hold.current;
    if (!h) return;
    clearTimeout(h.t);
    clearInterval(h.i);
    hold.current = null;
  }, []);
  React.useEffect(() => stopHold, [stopHold]);
  if (!swivels(item) || item.locked) return null;

  const shown = Math.round(live ?? item.rotationDeg) % 360;
  const show = (by: number) => previewTurn(item, turnTo(item.rotationDeg + by, false));
  const save = () => commitTurn(room.id, item.id);

  const startHold = (dir: 1 | -1) => {
    stopHold();
    const h: NonNullable<typeof hold.current> = { by: dir * TAP_DEG };
    hold.current = h;
    show(h.by);
    h.t = setTimeout(() => {
      h.i = setInterval(() => {
        h.by += dir * 3;
        show(h.by);
      }, 40);
    }, 400);
  };
  const endHold = () => {
    if (!hold.current) return;
    stopHold();
    save();
  };
  const step = (by: number) => {
    show(by);
    save();
  };

  const arrow = (dir: 1 | -1) => (
    <button
      type="button"
      aria-label={dir < 0 ? "Turn it anticlockwise" : "Turn it clockwise"}
      className="inline-flex h-8 w-8 touch-none select-none items-center justify-center rounded-lg text-ink-soft hover:bg-panel hover:text-ink"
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
        step(dir * TAP_DEG);
      }}
    >
      {dir < 0 ? <RotateCcw className="h-4 w-4" /> : <RotateCw className="h-4 w-4" />}
    </button>
  );

  return (
    <span className="flex items-center rounded-lg bg-panel/70" data-testid="turn-control">
      {arrow(-1)}
      <Tooltip content="Drag left or right to spin it, or drag the ring round it">
        <span
          role="slider"
          tabIndex={0}
          aria-label="Turn on its base"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={shown}
          aria-valuetext={`${shown} degrees`}
          className={cx("inline-flex h-8 min-w-14 cursor-ew-resize touch-none select-none items-center justify-center rounded-md px-1.5 text-[11.5px] tabular-nums text-ink-soft", dragging && "bg-surface text-ink")}
          onPointerDown={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, id: e.pointerId };
            setDragging(true);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            previewTurn(item, turnTo(item.rotationDeg + (e.clientX - d.x), useUIStore.getState().settings.snapping));
          }}
          onPointerUp={(e) => {
            if (drag.current?.id !== e.pointerId) return;
            drag.current = null;
            setDragging(false);
            save();
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            useUIStore.getState().setPreview(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            e.stopPropagation();
            step(e.key === "ArrowLeft" ? -5 : 5);
          }}
        >
          Turn {shown}°
        </span>
      </Tooltip>
      {arrow(1)}
    </span>
  );
}
