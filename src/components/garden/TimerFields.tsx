"use client";

import { Button, NumberField, Select } from "@/components/ui";
import type { LightSettings } from "@/lib/types";

type Timer = LightSettings["timer"];
type Kind = "none" | "dusk" | "duskTo" | "hours";

const kindOf = (t: Timer): Kind => (!t ? "none" : t.from !== "dusk" ? "hours" : t.to === "dawn" ? "dusk" : "duskTo");
const START: Record<Kind, Timer> = { none: undefined, dusk: { from: "dusk", to: "dawn" }, duskTo: { from: "dusk", to: 23 }, hours: { from: 18, to: 23 } };

/** When a garden light comes on by itself. It follows the season and time of day chosen for the garden. */
export function TimerFields({ light, set, onAll }: { light: LightSettings; set: (p: Partial<LightSettings>) => void; onAll: () => void }) {
  const t = light.timer;
  return (
    <div className="space-y-2.5" data-testid="light-timer">
      <Select<Kind>
        label="Comes on"
        value={kindOf(t)}
        onChange={(k) => set({ timer: START[k] })}
        options={[
          { value: "none", label: "Whenever it is switched on" },
          { value: "dusk", label: "From dusk until dawn" },
          { value: "duskTo", label: "From dusk until a set time" },
          { value: "hours", label: "Between two times" },
        ]}
      />
      {t && kindOf(t) !== "dusk" && (
        <div className="grid grid-cols-2 gap-3">
          {t.from !== "dusk" && <NumberField label="From" hint="24-hour clock" unit="h" value={t.from} min={0} max={24} step={0.5} onCommit={(from) => set({ timer: { ...t, from } })} />}
          {t.to !== "dawn" && <NumberField label="Until" hint="24-hour clock" unit="h" value={t.to} min={0} max={24} step={0.5} onCommit={(to) => set({ timer: { ...t, to } })} />}
        </div>
      )}
      <Button size="sm" className="w-full" onClick={onAll}>
        Use this for every light in the garden
      </Button>
    </div>
  );
}
