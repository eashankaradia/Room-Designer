"use client";

import * as React from "react";
import { Armchair, Eye, Gamepad2, Gauge, LocateFixed, LogOut, Maximize2, Minimize2, Mouse, PersonStanding, X } from "lucide-react";
import type { Room } from "@/lib/types";
import { IconButton, MinimiseButton, MinimisedChip, Segmented, cx } from "@/components/ui";
import { useUIStore } from "@/lib/store/uiStore";
import { useLive } from "@/lib/live/liveStore";
import { useWalkStore, walker } from "@/lib/store/walkStore";
import { SIGHT, canSitOn } from "@/lib/walk";
import { LookPad, MovePad } from "./WalkPads";
import { WalkPanel, WalkPrompt } from "./WalkPanel";

const floating = "pointer-events-auto border border-line bg-surface/92 shadow-soft backdrop-blur";

/** The walk's buttons: your feet bottom left, your head bottom right, sitting down between them, and the walk's own few buttons underneath. */
export function WalkBar({ room }: { room: Room }) {
  const sittingOn = useWalkStore((s) => s.sittingOn);
  const panel = useWalkStore((s) => !!s.picked);
  const mouseLook = useWalkStore((s) => s.mouseLook);
  const selected = useUIStore((s) => (s.selection?.kind === "furniture" ? s.selection.id : null));
  const presenting = useUIStore((s) => (s.presenting ? "small" : null));
  const player = useLive((s) => (s.on ? (s.minimised ? "small" : "big") : null)) ?? presenting;
  // showing the garden off with a mouse and keyboard: nothing over the picture
  const pads = useUIStore((s) => s.settings.walkPads) && !(presenting && !window.matchMedia("(pointer: coarse)").matches);
  const hintDismissed = useUIStore((s) => s.hintDismissed);
  const setHintDismissed = useUIStore((s) => s.setHintDismissed);
  const picked = React.useMemo(() => {
    const p = room.furniture.find((f) => f.id === selected);
    return p && canSitOn(p) ? p.id : undefined;
  }, [room.furniture, selected]);
  const seats = React.useMemo(() => room.furniture.some(canSitOn), [room.furniture]);
  const sitHere = !!picked && picked !== sittingOn;
  const big = cx(floating, "flex h-14 min-w-14 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-2xl px-1.5 text-[11.5px] font-medium text-ink hover:bg-panel");
  return (
    <>
      {!player && <WalkPrompt room={room} />}
      <div className={cx("pointer-events-none absolute inset-x-0 z-10 px-3", player === "big" ? "bottom-56" : player ? "bottom-20" : "bottom-16")} data-testid="walk-bar">
        <div className="relative flex items-end justify-between">
          {pads ? <MovePad /> : <span />}
          <div className="flex gap-1.5">
            {seats && (!sittingOn || sitHere) && !panel && (
              <button type="button" className={big} onClick={() => walker.sit(picked)} data-testid="walk-sit">
                <Armchair className="h-5 w-5" /> {sitHere ? "Sit here" : "Sit"}
              </button>
            )}
            {sittingOn && !panel && (
              <button type="button" className={big} onClick={() => walker.stand()} data-testid="walk-stand">
                <PersonStanding className="h-5 w-5" /> Stand
              </button>
            )}
          </div>
          {pads ? <LookPad /> : <span />}
          {/* over the arrows on a phone, between them where there is room */}
          {!player && (
            <div className={cx("pointer-events-none absolute inset-x-0 flex justify-center", pads ? "bottom-[164px] md:bottom-0" : "bottom-0")}>
              <WalkPanel room={room} />
            </div>
          )}
        </div>
      </div>
      {!player && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2">
          <WalkMenu />
        </div>
      )}
      {!player && (mouseLook || !hintDismissed) && !panel && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 hidden justify-center px-52 pointer-fine:lg:flex">
          <span className={cx(floating, "flex items-center gap-2 rounded-xl py-1 pl-3 text-[12px] leading-tight text-ink-soft", mouseLook ? "pr-3" : "pr-1")} data-testid="walk-hint">
            {mouseLook ? (
              <span>
                The mouse turns your head. Press <b className="text-ink">Esc</b> to get it back.
              </span>
            ) : (
              <>
                <span>W A S D to walk · drag, Q E or R F to look · click things to use them</span>
                <IconButton size="sm" label="Hide this hint" onClick={() => setHintDismissed(true)}>
                  <X className="h-3.5 w-3.5" />
                </IconButton>
              </>
            )}
          </span>
        </div>
      )}
    </>
  );
}

const SPEEDS = [
  { value: "90", label: "Slow" },
  { value: "140", label: "Normal" },
  { value: "220", label: "Quick" },
];
const TURNS = [
  { value: "50", label: "Slow" },
  { value: "80", label: "Normal" },
  { value: "130", label: "Quick" },
];

/** Leaving the walk, starting again, how fast you go, and the arrows on or off. */
function WalkMenu() {
  const settings = useUIStore((s) => s.settings);
  const update = useUIStore((s) => s.updateSettings);
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", away);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", away);
    };
  }, [open]);
  const row = "flex items-center justify-between gap-3 text-[12px] font-medium text-ink-soft [&_[role=radio]]:h-9";
  return (
    <div ref={box} className={cx(floating, "relative flex rounded-xl p-1")} role="group" aria-label="Walk options">
      <button type="button" onClick={() => useUIStore.getState().setViewMode(useUIStore.getState().beforeWalk)} title="Stop walking" aria-label="Exit walk" className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink hover:bg-panel" data-testid="walk-exit">
        <LogOut className="h-4 w-4" /> Exit
      </button>
      <IconButton label="Back to where the walk starts" onClick={() => useUIStore.getState().requestFrame()} data-testid="walk-reset">
        <LocateFixed className="h-4 w-4" />
      </IconButton>
      <IconButton label={settings.walkPads ? "Hide the arrows" : "Show the arrows"} onClick={() => update({ walkPads: !settings.walkPads })} data-testid="walk-pads-toggle">
        {settings.walkPads ? <Gamepad2 className="h-4 w-4" /> : <Gamepad2 className="h-4 w-4 opacity-45" />}
      </IconButton>
      <IconButton label="Walking and turning speed" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="walk-speed">
        <Gauge className="h-4 w-4" />
      </IconButton>
      {open && (
        <div className="absolute bottom-full left-0 mb-2 w-[17.5rem] space-y-2.5 rounded-2xl border border-line bg-surface p-3 shadow-soft" data-testid="walk-speeds">
          <div className={row}>
            Walking
            <Segmented ariaLabel="Walking speed" value={String(settings.walkSpeedCmPerSec)} options={SPEEDS} onChange={(v) => update({ walkSpeedCmPerSec: Number(v) })} />
          </div>
          <div className={row}>
            Turning
            <Segmented ariaLabel="Turning speed" value={String(settings.walkTurnDegPerSec)} options={TURNS} onChange={(v) => update({ walkTurnDegPerSec: Number(v) })} />
          </div>
          <button
            type="button"
            className="hidden h-9 w-full items-center justify-center gap-2 rounded-lg border border-line text-[12.5px] font-medium text-ink hover:bg-panel pointer-fine:flex"
            data-testid="walk-mouse-look"
            onClick={() => {
              setOpen(false);
              walker.lookByMouse(true);
            }}
          >
            <Mouse className="h-4 w-4" /> Look with the mouse (M)
          </button>
        </div>
      )}
    </div>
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
