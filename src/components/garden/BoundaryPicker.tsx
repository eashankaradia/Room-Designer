"use client";

import * as React from "react";
import { ColorField, NumberField, Select, cx } from "@/components/ui";
import { BOUNDARIES, BOUNDARY_LIMITS, boundaryDef, boundaryIn } from "@/lib/garden/boundaries";
import type { Boundary, BoundaryStyle } from "@/lib/types";

/** Choose what stands along a side: the kind of fence, wall or hedge, its height and its colour. */
export function BoundaryPicker({ value, onChange, withHouse, compact }: { value: Boundary; onChange: (b: Boundary) => void; withHouse?: boolean; compact?: boolean }) {
  const def = boundaryDef(value.style);
  const plain = value.style === "open" || value.style === "house";
  return (
    <div className="space-y-3">
      <Select<BoundaryStyle>
        label="Fence, wall or hedge"
        value={value.style}
        onChange={(style) => onChange(boundaryIn(style, value))}
        options={BOUNDARIES.filter((b) => withHouse || b.id !== "house").map((b) => ({ value: b.id, label: b.name, group: b.group === "None" ? "Nothing" : b.group, swatch: b.group === "None" ? undefined : b.color }))}
      />
      {!plain && (
        <>
          <NumberField label="Height" value={value.heightCm} {...BOUNDARY_LIMITS} onCommit={(heightCm) => onChange({ ...value, heightCm })} />
          <ColourChips colours={def.colors} value={value.color} onChange={(color) => onChange({ ...value, color })} />
          {!compact && <ColorField label={value.style === "hedge" ? "Leaves" : "Any colour"} value={value.color} onChange={(color) => onChange({ ...value, color })} />}
        </>
      )}
    </div>
  );
}

/** The colours it's usually sold in, one tap each. */
export function ColourChips({ colours, value, onChange, disabled }: { colours: string[]; value: string; onChange: (c: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Usual colours">
      {colours.map((c) => {
        const on = c.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`Colour ${c}`}
            disabled={disabled}
            onClick={() => onChange(c)}
            className={cx("h-7 w-7 rounded-full border", on ? "border-ink ring-2 ring-accent/40" : "border-black/15")}
            style={{ background: c }}
          />
        );
      })}
    </div>
  );
}
