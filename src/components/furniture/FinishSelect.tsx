"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";
import { FieldLabel, cx } from "@/components/ui";
import { SURFACE_FINISHES, SURFACE_GROUPS, surfaceFinish } from "@/lib/materials/surfaces";
import { swatchStyle } from "@/lib/materials/swatches";
import type { SurfaceFinishId } from "@/lib/types";

const COMES = "comes";
const HEADINGS = { Fabric: "Fabric and leather", Wood: "Wood and paint", Metal: "Metal", Stone: "Stone", Other: "Cane, ceramic and glass" } as const;

/** What a finish is called; `comes` when nothing chosen isn't the same as a plain colour. */
export const finishName = (id: SurfaceFinishId | undefined, comes = false) => (comes && !id ? "As it comes" : !id || id === "plain" ? "Plain colour" : surfaceFinish(id).name);

const Ball = ({ id, className }: { id: SurfaceFinishId; className: string }) => <span aria-hidden className={cx("block shrink-0 rounded-full bg-panel", className)} style={swatchStyle(id)} />;

/**
 * Pick what something is made of from pictures, under headings: fabrics, woods, metals, stone.
 * `comes`: the piece shows a material of its own until one is picked, and can go back to it.
 */
export function FinishSelect({ label, value, onChange, disabled, comes = false }: { label: string; value: SurfaceFinishId | undefined; onChange: (id: SurfaceFinishId | undefined) => void; disabled?: boolean; comes?: boolean }) {
  const item = (id: string, name: string, ball: SurfaceFinishId) => (
    <SelectPrimitive.Item
      key={id}
      value={id}
      className="flex cursor-pointer select-none flex-col items-center gap-1 rounded-md px-0.5 py-1.5 text-center text-[11px] leading-tight text-ink-soft outline-none data-[highlighted]:bg-panel data-[state=checked]:bg-accent-soft/60 data-[state=checked]:font-medium data-[state=checked]:text-ink"
    >
      <Ball id={ball} className="h-11 w-11" />
      <SelectPrimitive.ItemText>{name}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <SelectPrimitive.Root value={value ?? (comes ? COMES : "plain")} onValueChange={(v) => onChange(v === COMES ? undefined : (v as SurfaceFinishId))} disabled={disabled}>
        <SelectPrimitive.Trigger
          aria-label={label}
          className="flex h-11 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2 text-left text-[13px] text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Ball id={value ?? "plain"} className="h-8 w-8" />
          <span className="min-w-0 flex-1 truncate">
            <SelectPrimitive.Value />
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content position="popper" sideOffset={4} collisionPadding={8} className="z-50 max-h-[min(26rem,var(--radix-select-content-available-height))] w-[max(17rem,var(--radix-select-trigger-width))] overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-float">
            <SelectPrimitive.Viewport>
              <div className="grid grid-cols-4 gap-0.5">
                {comes && item(COMES, "As it comes", "plain")}
                {item("plain", "Plain colour", "plain")}
              </div>
              {SURFACE_GROUPS.map((g) => (
                <SelectPrimitive.Group key={g}>
                  <SelectPrimitive.Label className="label-caps px-2 pb-1 pt-2">{HEADINGS[g]}</SelectPrimitive.Label>
                  <div className="grid grid-cols-4 gap-0.5">{SURFACE_FINISHES.filter((d) => d.group === g && d.id !== "plain").map((d) => item(d.id, d.name, d.id))}</div>
                </SelectPrimitive.Group>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}
