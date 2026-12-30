"use client";

import { Clapperboard, X } from "lucide-react";
import { Button, IconButton, Segmented } from "@/components/ui";
import { PRESENT_MOMENTS, type PresentMoment } from "@/lib/garden/present";
import { useUIStore } from "@/lib/store/uiStore";
import { RenderButton } from "../layout/ViewsAndRender";

const floating = "pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur";

/** Shows the garden off: from eye level, with everything but the garden out of the way. */
export function PresentButton({ compact }: { compact?: boolean }) {
  const present = useUIStore((s) => s.present);
  if (!compact)
    return (
      <Button size="sm" className="w-full" onClick={() => present("midday")}>
        <Clapperboard className="h-3.5 w-3.5" /> See it by day and by night
      </Button>
    );
  return (
    <div className={floating}>
      <IconButton label="Present: just the garden, by day and by night" onClick={() => present("midday")} data-testid="present-garden">
        <Clapperboard className="h-4 w-4" />
      </IconButton>
    </div>
  );
}

/** The time of day, a picture of the view, and the way back. Nothing in the garden changes. */
export function PresentBar({ moment }: { moment: PresentMoment }) {
  const present = useUIStore((s) => s.present);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3">
      <section className={`${floating} flex max-w-full items-center gap-1`} aria-label="Presenting the garden" data-testid="present-bar">
        <Segmented<PresentMoment> ariaLabel="Time of day" value={moment} onChange={present} options={PRESENT_MOMENTS.map((m) => ({ value: m.id, label: m.label }))} />
        <RenderButton compact />
        <IconButton label="Stop presenting" onClick={() => present(null)} data-testid="present-stop">
          <X className="h-4 w-4" />
        </IconButton>
      </section>
    </div>
  );
}
