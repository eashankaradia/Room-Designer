"use client";

/** The sign itself, also used by the placeholder shown while the 3D code downloads. */
export function LoadingSign({ pct, label, visible = true }: { pct: number; label: string; visible?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      data-testid="view-progress"
      className={
        "pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-full border border-line bg-surface/95 py-1.5 pl-1.5 pr-3 text-[12px] font-medium text-ink shadow-soft transition-opacity duration-300 " +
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
