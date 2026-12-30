"use client";

import { useUIStore } from "@/lib/store/uiStore";

/**
 * The sign itself, also used by the placeholder shown while the 3D code downloads.
 * On a phone it sits under the toolbar: panels open over the bottom of the view.
 */
export function LoadingSign({ pct, label, visible = true, centred = false }: { /** In the middle of the view, clear of what is along its top. */ centred?: boolean; pct: number; label: string; visible?: boolean }) {
  const controls = useUIStore((s) => s.controlsHidden);
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      data-testid="view-progress"
      className={
        "pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 " + (centred ? "top-1/2 " : "top-16 sm:left-3 sm:top-auto sm:translate-x-0 ") + "flex items-center gap-2 rounded-full border border-line bg-surface/95 py-1.5 pl-1.5 pr-3 text-[12px] font-medium text-ink shadow-soft transition-opacity duration-300 " +
        // above the room's switches, which are there while the buttons are hidden
        (centred ? "" : controls ? "sm:bottom-20 " : "sm:bottom-3 ") +
        (visible ? "opacity-100" : "opacity-0")
      }
    >
      <Ring pct={pct} />
      <span>{label}</span>
      <span className="tabular-nums text-muted">{pct}%</span>
    </div>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="-rotate-90" aria-hidden>
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.5" />
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="text-accent transition-[stroke-dashoffset] duration-300" />
    </svg>
  );
}
