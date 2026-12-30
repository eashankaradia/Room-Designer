"use client";

import * as React from "react";
import { X } from "lucide-react";
import type { Room } from "@/lib/types";
import { IconButton, Segmented, Slider, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useWalkStore, walker } from "@/lib/store/walkStore";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useDesignLock } from "../household/Whose";
import { interactionOf, targetKey, type Control, type Interaction, type Target } from "@/lib/interactions";
import { work } from "./WalkHands";

function useInteraction(room: Room, target: Target | null): Interaction | null {
  const rooms = useProjectStore((s) => s.rooms);
  return React.useMemo(() => target && interactionOf({ room, rooms }, target), [room, rooms, target]);
}

/** What the thing under the mouse, or in the middle of the view, is and what a tap does with it. */
export function WalkPrompt({ room }: { room: Room }) {
  const aimed = useWalkStore((s) => s.aimed);
  const picked = useWalkStore((s) => s.picked);
  const pointing = useWalkStore((s) => s.pointing);
  const it = useInteraction(room, targetKey(aimed) === targetKey(picked) ? null : aimed);
  const ref = React.useRef<HTMLDivElement>(null);
  const byMouse = pointing === "mouse";
  // follows the mouse without drawing the page again
  React.useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = ref.current;
      const box = el?.offsetParent?.getBoundingClientRect();
      if (!el || !box) return;
      const x = Math.min(e.clientX - box.left + 16, box.width - el.offsetWidth - 8);
      el.style.transform = `translate(${Math.max(8, x)}px, ${Math.min(e.clientY - box.top + 18, box.height - el.offsetHeight - 8)}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const words = it && (
    <>
      <b className="font-semibold text-ink">{it.name}</b>
      <span className="text-ink-soft">{it.abilities[0].verb}</span>
    </>
  );
  const chip = "flex max-w-[16rem] flex-wrap items-baseline justify-center gap-x-1.5 rounded-xl border border-line bg-surface/92 px-2.5 py-1 text-[12px] leading-snug shadow-soft backdrop-blur";
  return (
    <div className="pointer-events-none absolute inset-0 z-[9] overflow-hidden" data-testid="walk-prompt-layer">
      {/* always there, so it is already by the mouse when it shows */}
      <div ref={ref} className={cx(chip, "absolute left-0 top-0 transition-opacity duration-150", byMouse && it ? "opacity-100" : "opacity-0")} aria-hidden={!byMouse} data-testid={byMouse && it ? "walk-prompt" : undefined}>
        {byMouse && words}
      </div>
      {!byMouse && (
        <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 flex-col items-center">
          <span className={cx("-mt-[3px] block h-1.5 w-1.5 rounded-full border border-black/30 transition-transform duration-150", it ? "scale-150 bg-accent" : "bg-white/80")} />
          {it && (
            <button type="button" onClick={() => walker.use()} className={cx(chip, "pointer-events-auto mt-4 min-h-10 items-center px-3.5 text-[13px]")} data-testid="walk-prompt">
              {words}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Everything that can be done with the thing you tapped. */
export function WalkPanel({ room, className }: { room: Room; className?: string }) {
  const picked = useWalkStore((s) => s.picked);
  const close = () => useWalkStore.getState().setPicked(null);
  const it = useInteraction(room, picked);
  const locked = useDesignLock(room).locked;
  if (!it || !picked) return null;
  const several = it.abilities.length > 1;
  const canChange = isViewOnly() || !locked;
  return (
    <section
      key={targetKey(picked)}
      aria-label={it.name}
      data-testid="walk-panel"
      className={cx("walk-panel pointer-events-auto max-h-[42vh] w-full max-w-[21rem] overflow-y-auto rounded-2xl border border-line bg-surface/95 p-3 shadow-soft backdrop-blur", className)}
    >
      <header className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{it.name}</h2>
        {!several && it.abilities[0].state && <span className="shrink-0 text-[12px] text-muted">{it.abilities[0].state}</span>}
        <IconButton size="sm" label="Close" onClick={close} data-testid="walk-panel-close">
          <X className="h-4 w-4" />
        </IconButton>
      </header>
      <div className="mt-2 space-y-3">
        {it.abilities.map((a) => (
          <div key={`${a.name}-${a.part ?? ""}`} className="space-y-2.5">
            {a.controls.map((c) => (
              <ControlRow key={`${c.kind}-${c.label}`} control={c} />
            ))}
            {a.note && <p className="text-[11.5px] leading-snug text-muted">{a.note}</p>}
          </div>
        ))}
      </div>
      {canChange && (
        <button
          type="button"
          className="mt-3 text-[12px] font-medium text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
          onClick={() => {
            useUIStore.getState().select({ kind: picked.on === "piece" ? "furniture" : "feature", id: picked.id });
            close();
          }}
        >
          {isViewOnly() ? "Comment on it" : "Change how it looks"}
        </button>
      )}
    </section>
  );
}

function ControlRow({ control: c }: { control: Control }) {
  if (c.kind === "slider") return <Slider label={c.label} value={c.value} min={c.min} max={c.max} step={c.step} format={c.format} onChange={(v) => work(() => c.set(v))} />;
  if (c.kind === "button")
    return (
      <button type="button" onClick={() => (useWalkStore.getState().setPicked(null), work(c.press))} className="h-10 w-full rounded-xl bg-ink px-3 text-[13px] font-medium text-canvas hover:opacity-90">
        {c.label}
      </button>
    );
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-medium text-ink-soft">{c.label}</span>
      <div className="[&_button]:h-9 [&_button]:px-2.5">
        <Segmented
          ariaLabel={c.label}
          value={c.value}
          onChange={(v) => work(() => c.set(v))}
          options={c.options.map((o) => ({
            value: o.value,
            title: o.label,
            label: o.swatch ? (
              <span className="flex items-center" aria-label={o.label}>
                <span className="h-4 w-4 rounded-full border border-black/15" style={{ background: o.swatch }} />
              </span>
            ) : (
              o.label
            ),
          }))}
        />
      </div>
    </div>
  );
}
