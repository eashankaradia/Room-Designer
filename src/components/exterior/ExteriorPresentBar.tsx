"use client";

import * as React from "react";
import { Camera, Rotate3d, X } from "lucide-react";
import { cx, IconButton, Segmented } from "@/components/ui";
import { PRESENT_MOMENTS, type PresentMoment } from "@/lib/garden/present";
import { useUIStore } from "@/lib/store/uiStore";
import { PRESENT_SHOTS, type ExteriorShot, type Shutter } from "./ExteriorView";

const floating = "pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur";

/** The house shown off: where to stand, the time of day, a picture to keep, and the way back. Nothing about the house changes. */
export function ExteriorPresentBar({ moment, name, hasDoor, turning, onTurn, onShot, onSave }: { moment: PresentMoment; name: string; hasDoor: boolean; turning: boolean; onTurn: (on: boolean) => void; onShot: (s: ExteriorShot) => void; onSave: Shutter }) {
  const present = useUIStore((s) => s.present);
  const save = async () => {
    const blob = await onSave();
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${name.replace(/[^\w-]+/g, "-").toLowerCase() || "house"}-outside.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3" data-testid="house-present-bar">
      <div className={cx(floating, "flex max-w-full overflow-x-auto")} role="group" aria-label="Stand">
        {PRESENT_SHOTS.filter((s) => s.id !== "entrance" || hasDoor).map((s) => (
          <button key={s.id} type="button" onClick={() => (onTurn(false), onShot({ from: s.id }))} className="h-7 whitespace-nowrap rounded-md px-2 text-[12.5px] font-medium text-ink-soft hover:bg-panel hover:text-ink">
            {s.label}
          </button>
        ))}
      </div>
      <section className={cx(floating, "flex max-w-full items-center gap-1")} aria-label="Presenting the house">
        <Segmented<PresentMoment> ariaLabel="Time of day" value={moment} onChange={(m) => present(m, true)} options={PRESENT_MOMENTS.map((m) => ({ value: m.id, label: m.label }))} />
        <IconButton label={turning ? "Stop turning" : "Turn slowly round the house"} active={turning} onClick={() => onTurn(!turning)}>
          <Rotate3d className="h-4 w-4" />
        </IconButton>
        <IconButton label="Save a picture" onClick={() => void save()}>
          <Camera className="h-4 w-4" />
        </IconButton>
        <IconButton label="Stop presenting" onClick={() => present(null)}>
          <X className="h-4 w-4" />
        </IconButton>
      </section>
    </div>
  );
}
