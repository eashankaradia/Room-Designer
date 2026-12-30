"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Segmented, Select, Subsection } from "@/components/ui";
import { EDGES, EDGINGS, FINISHES, LAID, LAY_LIMITS, LOOSE_COLORS, PATTERNS, borderColorOf, edgingDef, layingOf } from "@/lib/garden/laying";
import { floorMaterial } from "@/lib/materials/floors";
import type { AreaEdge, BedEdge, FloorMaterialId, Laying, LayFinish, LayPattern } from "@/lib/types";
import { ColourChips } from "./BoundaryPicker";

/**
 * How a patio, deck, lawn or gravel is laid. Only what applies to the material
 * shows: slabs have joints and a pattern, boards have gaps, gravel has a colour.
 */
export function LayingFields({ ground, value, onChange, disabled, edges, colourOnly }: { ground: FloorMaterialId; value?: Laying; onChange: (l: Laying) => void; disabled?: boolean; /** Has an edge to finish: not the garden's own ground. */ edges?: boolean; colourOnly?: boolean }) {
  const l = layingOf(ground, value);
  const def = LAID[ground];
  const set = (patch: Laying) => !disabled && onChange({ ...value, ...patch });
  const colours = def?.colors ?? LOOSE_COLORS[ground];
  const color = value?.color ?? l?.color ?? floorMaterial(ground).swatch;
  const [own, setOwn] = React.useState(false);
  const colour = colours && (
    <div className="space-y-2">
      <FieldLabel>Colour</FieldLabel>
      <ColourChips label="Colour of the ground" colours={colours.map((c) => c[1])} names={colours.map((c) => c[0])} value={color} disabled={disabled} onChange={(c) => set({ color: c })} />
      <ColorField label="Any colour" value={color} disabled={disabled} onChange={(c) => set({ color: c })} />
    </div>
  );
  if (!l || !def || colourOnly) return colour ? <div data-testid="laying">{colour}</div> : null;
  const deck = l.kind === "deck";
  const unit = deck ? "Board" : "Slab";
  const lim = LAY_LIMITS[l.kind];
  const size = `${l.longCm}x${l.wideCm}`;
  const listed = def.sizes.some(([a, b]) => `${a}x${b}` === size);
  const mine = own || !listed;
  const usual = def.size.join("x");
  const sizes = def.sizes.some((s) => s.join("x") === usual) ? def.sizes : [def.size, ...def.sizes];
  const edge = value?.edge ?? "plain";
  return (
    <div className="space-y-3" data-testid="laying">
      {colour}
      <Select<string>
        label={`${unit} size`}
        value={mine && size !== usual ? "own" : own ? "own" : size}
        disabled={disabled}
        onChange={(v) => {
          setOwn(v === "own");
          if (v === "own") return;
          const [longCm, wideCm] = v.split("x").map(Number);
          set({ longCm, wideCm });
        }}
        options={[...sizes.map(([a, b]) => ({ value: `${a}x${b}`, label: deck ? `${b} cm wide, ${a / 100} m long` : `${a} × ${b} cm` })), { value: "own", label: "Your own size" }]}
      />
      {mine && (own || size !== usual) && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Length" value={l.longCm} {...lim.long} step={0.1} disabled={disabled} onCommit={(longCm) => set({ longCm })} />
          <NumberField label="Width" value={l.wideCm} {...lim.wide} step={0.1} disabled={disabled} onCommit={(wideCm) => set({ wideCm })} />
        </div>
      )}
      <Select<LayPattern> label="Pattern" value={l.pattern} disabled={disabled} onChange={(pattern) => set({ pattern })} options={PATTERNS.filter((p) => p.for.includes(l.kind)).map((p) => ({ value: p.id, label: p.name }))} />
      <div>
        <FieldLabel>Laid</FieldLabel>
        <Segmented
          ariaLabel="Direction it's laid"
          value={String(l.turnDeg)}
          onChange={(v) => set({ turnDeg: Number(v) })}
          options={[
            { value: "0", label: "Across" },
            { value: "45", label: "Diagonal" },
            { value: "90", label: "Along" },
          ]}
        />
      </div>
      <Subsection title="Finish, gaps and edge" fold="laying-more">
        <div className="space-y-3 pt-1">
          <Select<LayFinish> label="Surface" value={l.finish} disabled={disabled} onChange={(finish) => set({ finish })} options={FINISHES.filter((f) => f.for.includes(l.kind)).map((f) => ({ value: f.id, label: f.name }))} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label={deck ? "Gap" : "Joint"} value={l.jointCm} {...lim.joint} step={0.1} disabled={disabled} onCommit={(jointCm) => set({ jointCm })} />
            <NumberField label="Turned" unit="°" value={l.turnDeg} min={-180} max={180} disabled={disabled} onCommit={(turnDeg) => set({ turnDeg })} />
          </div>
          {!deck && <ColorField label="Joint colour" value={l.jointColor} disabled={disabled} onChange={(jointColor) => set({ jointColor })} />}
          {edges && (
            <>
              <NumberField label="Thickness" value={l.thicknessCm} min={1} max={30} step={0.1} disabled={disabled} onCommit={(thicknessCm) => set({ thicknessCm })} />
              <Select<AreaEdge> label="Edge" value={edge} disabled={disabled} onChange={(e) => set({ edge: e })} options={EDGES.filter((e) => e.for.includes(l.kind)).map((e) => ({ value: e.id, label: e.name }))} />
              {edge === "border" && (
                <>
                  <NumberField label="Border width" value={value?.borderCm ?? (deck ? l.wideCm : 20)} min={5} max={100} step={0.1} disabled={disabled} onCommit={(borderCm) => set({ borderCm })} />
                  <ColorField label="Border colour" value={borderColorOf(l.color, value?.borderColor)} disabled={disabled} onChange={(borderColor) => set({ borderColor })} />
                </>
              )}
            </>
          )}
        </div>
      </Subsection>
    </div>
  );
}

/** What holds in a bed, a lawn or gravel. */
export function EdgingFields({ value, color, onChange, disabled }: { value?: BedEdge; color?: string; onChange: (v: { bedEdge?: BedEdge; bedEdgeColor?: string }) => void; disabled?: boolean }) {
  return (
    <div className="space-y-3">
      <Select<BedEdge> label="Edging" value={value ?? "none"} disabled={disabled} onChange={(bedEdge) => onChange({ bedEdge, bedEdgeColor: undefined })} options={EDGINGS.map((e) => ({ value: e.id, label: e.name, swatch: e.id === "none" ? undefined : e.color }))} />
      {value && value !== "none" && <ColorField label="Edging colour" value={color ?? edgingDef(value).color} disabled={disabled} onChange={(bedEdgeColor) => onChange({ bedEdgeColor })} />}
    </div>
  );
}
