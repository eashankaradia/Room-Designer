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
  { value: "venetian", label: "Venetian blind" },
  { value: "roller", label: "Roller blind" },
  { value: "vertical", label: "Vertical blind" },
  { value: "pleated", label: "Pleated blind" },
  { value: "shutters", label: "Shutters" },
];

const BLIND_OPTIONS = DRESSING_OPTIONS.filter((o) => o.value !== "curtains" && o.value !== "sheers" && o.value !== "shutters").map((o) =>
  o.value === "none" ? { ...o, label: "No blind" } : o,
);

const isCurtainKind = (k: WindowDressingKind) => k === "curtains" || k === "sheers";

/** Curtains and blinds for one window or bay. They hang on the wall face across the opening. */
export function WindowDressingEditor({ dressing, onChange }: { dressing: WindowDressing | undefined; onChange: (d: WindowDressing | undefined) => void }) {
  const kind = dressing?.kind ?? "none";
  const isCurtain = isCurtainKind(kind);
  return (
    <div className="space-y-3.5">
      <Select<WindowDressingKind>
        label="Curtains or blind"
        value={kind}
        options={DRESSING_OPTIONS}
        onChange={(k) => onChange(k === "none" ? undefined : defaultDressing(k, dressing))}
      />
      {dressing && kind !== "none" && (
        <>
          <DressingFields d={dressing} onChange={onChange} />
          {isCurtain && (
            <div className="space-y-3.5 rounded-lg border border-line p-2.5">
              <Select<WindowDressingKind>
                label="Blind behind the curtains"
                value={dressing.blind?.kind ?? "none"}
                options={BLIND_OPTIONS}
                onChange={(k) => onChange({ ...dressing, blind: k === "none" ? undefined : defaultDressing(k, dressing.blind) })}
              />
              {dressing.blind && <DressingFields d={dressing.blind} onChange={(b) => onChange({ ...dressing, blind: b })} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DressingFields({ d, onChange }: { d: WindowDressing; onChange: (d: WindowDressing) => void }) {
  const kind = d.kind;
  const isCurtain = isCurtainKind(kind);
  const slatted = kind === "venetian" || kind === "vertical";
  const material = isCurtain ? "Fabric" : slatted ? "Slats" : kind === "shutters" ? "Shutters" : "Blind";
  const amount = isCurtain ? "Drawn" : kind === "shutters" ? "Louvres closed" : kind === "vertical" ? "Drawn across" : "Lowered";
  const fmt = (v: number) =>
    isCurtain || kind === "vertical" ? (v === 0 ? "Open" : v === 100 ? "Closed" : `${v}%`) : kind === "shutters" ? (v === 0 ? "Open" : v === 100 ? "Shut" : `${v}%`) : v === 0 ? "Raised" : v === 100 ? "Down" : `${v}%`;
  return (
    <>
      <ColorField label={material} value={d.color} onChange={(color) => onChange({ ...d, color })} />
      {isCurtain && (
        <div>
          <FieldLabel>Length</FieldLabel>
          <Segmented<WindowDressing["length"]>
            ariaLabel="Curtain length"
            value={d.length}
            onChange={(length) => onChange({ ...d, length })}
            options={[
              { value: "sill", label: "Sill" },
              { value: "belowSill", label: "Below sill" },
              { value: "floor", label: "Floor" },
            ]}
          />
        </div>
      )}
      <Slider label={amount} value={d.closedPct} min={0} max={100} step={5} format={fmt} onChange={(closedPct) => onChange({ ...d, closedPct })} />
      {isCurtain && <NumberField label="Pole overhang" hint="each side" value={d.extendCm} min={0} max={80} onCommit={(extendCm) => onChange({ ...d, extendCm })} />}
      {kind !== "shutters" && (
        <ColorField label={isCurtain ? "Pole" : kind === "venetian" ? "Ladder tape and rail" : "Rail"} value={d.hardwareColor} onChange={(hardwareColor) => onChange({ ...d, hardwareColor })} />
      )}
    </>
  );
}
