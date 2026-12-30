"use client";

import * as React from "react";
import { ColorField, NumberField, Select, Subsection, cx } from "@/components/ui";
import { BOUNDARIES, BOUNDARY_LIMITS, boundaryDef, boundaryIn, boundaryThickness, finishesFor, thicknessLimits } from "@/lib/garden/boundaries";
import type { Boundary, BoundaryFinish, BoundaryStyle } from "@/lib/types";

/** What its finish is called: what a fence is made of, or how a wall is topped. */
export const finishLabel = (style: BoundaryStyle) => (boundaryDef(style).group === "Walls" ? "Top of the wall" : "Made of");

/** Choose what stands along a side: the kind of fence, wall or hedge, its height and its colour. */
export function BoundaryPicker({ value, onChange, withHouse, compact }: { value: Boundary; onChange: (b: Boundary) => void; withHouse?: boolean; compact?: boolean }) {
  const def = boundaryDef(value.style);
  const finishes = finishesFor(value.style);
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
          {!compact && finishes.length > 0 && <Select<BoundaryFinish> label={finishLabel(value.style)} value={value.finish ?? finishes[0].id} onChange={(finish) => onChange({ ...value, finish })} options={finishes.map((f) => ({ value: f.id, label: f.name }))} />}
          {!compact && (
            <Subsection title="Thickness and height changes" fold="boundary-more">
              <div className="grid grid-cols-2 gap-3 pt-1">
                <NumberField label="Thickness" value={boundaryThickness(value)} {...thicknessLimits(value.style)} step={0.5} onCommit={(thicknessCm) => onChange({ ...value, thicknessCm })} />
                <NumberField label="Height at far end" value={value.endHeightCm ?? value.heightCm} {...BOUNDARY_LIMITS} onCommit={(h) => onChange({ ...value, endHeightCm: h === value.heightCm ? undefined : h })} />
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">Set another height for the far end and it steps up or down to it. The far end is on your right, looking at it from the garden.</p>
            </Subsection>
          )}
        </>
      )}
    </div>
  );
}

/** The colours it's usually sold in, one tap each. */
export function ColourChips({ colours, names, label = "Usual colours", value, onChange, disabled }: { colours: string[]; names?: string[]; label?: string; value: string; onChange: (c: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {colours.map((c, i) => {
        const on = c.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={names?.[i] ?? `Colour ${c}`}
            title={names?.[i]}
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
