"use client";

import * as React from "react";
import { Armchair, ArrowDown, ArrowUp, CornerUpLeft, CornerUpRight, Eye, Maximize2, Minimize2, PersonStanding } from "lucide-react";
import type { Room } from "@/lib/types";
import { IconButton, MinimiseButton, MinimisedChip, cx } from "@/components/ui";
import { useUIStore } from "@/lib/store/uiStore";
import { useLive } from "@/lib/live/liveStore";
import { press, release, releaseAll, useWalkStore, walker, type WalkMove } from "@/lib/store/walkStore";
import { SIGHT, canSitOn } from "@/lib/walk";

const floating = "pointer-events-auto border border-line bg-surface/92 shadow-soft backdrop-blur";

/** The walk's buttons along the bottom: arrows to walk and turn, and sitting down on the furniture and getting up again. */
export function WalkBar({ room }: { room: Room }) {
  const sittingOn = useWalkStore((s) => s.sittingOn);
  const selected = useUIStore((s) => (s.selection?.kind === "furniture" ? s.selection.id : null));
  const presenting = useUIStore((s) => (s.presenting ? "small" : null));
  const player = useLive((s) => (s.on ? (s.minimised ? "small" : "big") : null)) ?? presenting;
  const hintDismissed = useUIStore((s) => s.hintDismissed);
  const picked = React.useMemo(() => {
    const p = room.furniture.find((f) => f.id === selected);
    return p && canSitOn(p) ? p.id : undefined;
  }, [room.furniture, selected]);
  const seats = React.useMemo(() => room.furniture.some(canSitOn), [room.furniture]);
  const sitHere = !!picked && picked !== sittingOn;
  const big = cx(floating, "flex h-12 items-center gap-1.5 whitespace-nowrap rounded-2xl px-3 text-[13px] font-medium text-ink hover:bg-panel");
  return (
    <div className={cx("pointer-events-none absolute inset-x-0 z-10 px-3", player === "big" ? "bottom-56" : player ? "bottom-20" : "bottom-3")} data-testid="walk-bar">
      {!hintDismissed && !player && (
        <p className="mb-2 hidden text-center md:block">
          <span className={cx(floating, "inline-block rounded-xl px-3 py-1.5 text-[12px] text-ink-soft")}>Drag to look round · arrow keys or W A S D to walk · Shift to hurry · tap a seat to sit there</span>
        </p>
      )}
      <div className="relative flex justify-center">
        <div className="absolute bottom-0 left-0 flex flex-col items-start gap-2">
          {seats && (!sittingOn || sitHere) && (
            <button type="button" className={big} onClick={() => walker.sit(picked)} data-testid="walk-sit">
              <Armchair className="h-5 w-5" /> {sitHere ? "Sit here" : "Sit"}
            </button>
          )}
          {sittingOn && (
            <button type="button" className={big} onClick={() => walker.stand()} data-testid="walk-stand">
              <PersonStanding className="h-5 w-5" /> Stand
            </button>
          )}
        </div>
        <div className={cx("grid-cols-3 gap-1.5", presenting ? "hidden pointer-coarse:grid" : "grid")} role="group" aria-label="Walk">
          <Hold move="turnLeft" label="Turn left" icon={CornerUpLeft} />
          <Hold move="forward" label="Walk forward" icon={ArrowUp} />
          <Hold move="turnRight" label="Turn right" icon={CornerUpRight} />
          <Hold move="back" label="Walk back" icon={ArrowDown} className="col-start-2" />
        </div>
      </div>
    </div>
  );
}

/** Keeps going for as long as it is held down. */
function Hold({ move, label, icon: Icon, className }: { move: WalkMove; label: string; icon: React.ElementType; className?: string }) {
  // gone while a finger is on it: don't walk on for ever
  React.useEffect(() => releaseAll, []);
  const off = () => release(move);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={`walk-${move}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press(move);
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onLostPointerCapture={off}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        press(move);
      }}
      onKeyUp={off}
      onBlur={off}
      onContextMenu={(e) => e.preventDefault()}
      className={cx(floating, "flex h-12 w-12 touch-none select-none items-center justify-center rounded-2xl text-ink [-webkit-touch-callout:none] hover:bg-panel active:bg-accent-soft", className)}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

const SHAPE = (2 * SIGHT.side) / (SIGHT.up + SIGHT.down);

/** The box the 3D view draws everything you can see in (see sideVision), with its buttons. */
export function SideVisionBox() {
  const size = useWalkStore((s) => s.sideVision);
  const setSize = useWalkStore((s) => s.setSideVision);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    walker.sideBox = ref.current;
    walker.wake();
    return () => {
      walker.sideBox = null;
    };
  }, [size]);
  if (size === "folded") return <MinimisedChip title="Side vision" icon={<Eye className="h-3.5 w-3.5 text-muted" />} onExpand={() => setSize("small")} testId="side-vision-folded" />;
  const big = size === "big";
  return (
    <section
      aria-label="Side vision"
      data-testid="side-vision"
      className="pointer-events-auto relative shrink-0 self-center"
      style={{ width: big ? `min(100%, 56rem, ${Math.round(50 * SHAPE)}vh)` : "min(62%, 21rem)" }}
    >
      {/* see-through: the picture is drawn on the canvas behind it */}
      <div ref={ref} style={{ aspectRatio: SHAPE }} role="img" aria-label="Everything you can see from here without turning your head. The white outline is the main view." />
      <div className="pointer-events-none absolute -inset-px rounded-md border-2 border-surface" />
      <span className="pointer-events-none absolute bottom-1 left-2 text-[10.5px] font-medium text-white/80">Side vision</span>
      <div className="absolute right-0.5 top-0.5 flex rounded-lg bg-surface/85">
        <IconButton size="sm" label={big ? "Make it smaller" : "Make it bigger"} onClick={() => setSize(big ? "small" : "big")} data-testid="side-vision-size">
          {big ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </IconButton>
        <MinimiseButton label="Fold the side vision away" onClick={() => setSize("folded")} />
      </div>
    </section>
  );
}
