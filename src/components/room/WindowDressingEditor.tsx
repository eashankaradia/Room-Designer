"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Select, Slider, Segmented } from "@/components/ui";
import type { WindowDressing, WindowDressingKind } from "@/lib/types";
import { defaultDressing } from "@/lib/defaults";

export const DRESSING_OPTIONS: Array<{ value: WindowDressingKind; label: string }> = [
  { value: "none", label: "None" },
  { value: "curtains", label: "Curtains" },
  { value: "sheers", label: "Sheer curtains" },
  { value: "roman", label: "Roman blind" },
  { value: "roller", label: "Roller blind" },
  { value: "venetian", label: "Venetian blind" },
];

/** Curtains and blinds for one window or bay. They hang on the wall face across the opening. */
export function WindowDressingEditor({ dressing, onChange }: { dressing: WindowDressing | undefined; onChange: (d: WindowDressing | undefined) => void }) {
  const kind = dressing?.kind ?? "none";
  const isCurtain = kind === "curtains" || kind === "sheers";
  return (
    <div className="space-y-3.5">
      <Select<WindowDressingKind>
        label="Dressing"
        value={kind}
        options={DRESSING_OPTIONS}
        onChange={(k) => onChange(k === "none" ? undefined : defaultDressing(k, dressing))}
      />
      {dressing && kind !== "none" && (
        <>
          <ColorField label={isCurtain ? "Fabric" : kind === "venetian" ? "Slats" : "Blind"} value={dressing.color} onChange={(color) => onChange({ ...dressing, color })} />
          {isCurtain && (
            <div>
              <FieldLabel>Length</FieldLabel>
              <Segmented<WindowDressing["length"]>
                ariaLabel="Curtain length"
                value={dressing.length}
                onChange={(length) => onChange({ ...dressing, length })}
                options={[
                  { value: "sill", label: "Sill" },
                  { value: "belowSill", label: "Below sill" },
                  { value: "floor", label: "Floor" },
                ]}
              />
            </div>
          )}
          <Slider
            label={isCurtain ? "Drawn" : "Lowered"}
            value={dressing.closedPct}
            min={0}
            max={100}
            step={5}
            format={(v) => (isCurtain ? (v === 0 ? "Open" : v === 100 ? "Closed" : `${v}%`) : v === 0 ? "Raised" : v === 100 ? "Down" : `${v}%`)}
            onChange={(closedPct) => onChange({ ...dressing, closedPct })}
          />
          {isCurtain && (
            <NumberField label="Pole overhang" hint="each side" value={dressing.extendCm} min={0} max={80} onCommit={(extendCm) => onChange({ ...dressing, extendCm })} />
          )}
          <ColorField label={isCurtain ? "Pole" : kind === "venetian" ? "Ladder tape and rail" : "Rail"} value={dressing.hardwareColor} onChange={(hardwareColor) => onChange({ ...dressing, hardwareColor })} />
        </>
      )}
    </div>
  );
}
