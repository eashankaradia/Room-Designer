"use client";

import { Segmented, Select, Switch } from "@/components/ui";
import { GARAGE_DOOR_LOOKS, GARAGE_DOOR_OPENINGS } from "@/lib/defaults";
import type { GarageDoor, GarageDoorLook, GarageDoorOpening } from "@/lib/types";

/** How a garage door opens and what it looks like. */
export function GarageDoorFields({ value, onChange, disabled }: { value: GarageDoor; onChange: (d: GarageDoor) => void; disabled?: boolean }) {
  const set = (patch: Partial<GarageDoor>) => !disabled && onChange({ ...value, ...patch });
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-[12px] text-ink-soft">How the door opens</p>
        <Segmented<GarageDoorOpening>
          ariaLabel="How the door opens"
          value={value.opens}
          onChange={(opens) => set({ opens })}
          options={(Object.keys(GARAGE_DOOR_OPENINGS) as GarageDoorOpening[]).map((v) => ({ value: v, label: GARAGE_DOOR_OPENINGS[v].label }))}
        />
        <p className="mt-1.5 text-[11.5px] text-muted">{GARAGE_DOOR_OPENINGS[value.opens].description}.</p>
      </div>
      {value.opens !== "roller" && (
        <>
          <Select<GarageDoorLook> label="Door design" value={value.look} disabled={disabled} onChange={(look) => set({ look })} options={(Object.keys(GARAGE_DOOR_LOOKS) as GarageDoorLook[]).map((v) => ({ value: v, label: GARAGE_DOOR_LOOKS[v] }))} />
          <Switch label="Row of windows" checked={!!value.windows} disabled={disabled} onChange={(windows) => set({ windows })} />
        </>
      )}
    </div>
  );
}
