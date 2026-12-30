"use client";

import { FieldLabel, Segmented, Select } from "@/components/ui";
import { FITTINGS, FRAME_MATERIALS, FRAME_WEIGHTS, GLASS_KINDS, TIMBERS, WINDOW_STYLES, windowStyleOf, type FrameMaterial, type WindowStyle } from "@/lib/joineryChoices";
import { surfaceFinish } from "@/lib/materials/surfaces";
import type { BayWindowFeature, DoorFeature, FittingFinish, GlassKind, WindowFeature } from "@/lib/types";

/* Choices for a window or door, the same from inside the room and from outside the house. */

type Glazed = WindowFeature | BayWindowFeature | DoorFeature;
interface Props<F> {
  f: F;
  locked?: boolean;
  set: (patch: Record<string, unknown>) => void;
}

/** Painted, a wood, or aluminium for window frames. A new material starts in its own colour. */
export function MaterialField({ f, locked, set }: Props<Glazed>) {
  const colorKey = f.type === "door" ? "color" : "frameColor";
  const now: FrameMaterial = f.type !== "door" && f.metal ? "aluminium" : f.finish && f.finish !== "plain" ? f.finish : "painted";
  return (
    <Select<FrameMaterial>
      label="Material"
      value={now}
      disabled={locked}
      options={f.type === "door" ? TIMBERS : FRAME_MATERIALS}
      onChange={(v) => {
        const wasWood = now !== "painted" && now !== "aluminium";
        if (v === "painted") set({ finish: undefined, metal: undefined, ...(wasWood ? { [colorKey]: "#f6f4ef" } : {}) });
        else if (v === "aluminium") set({ finish: undefined, metal: true, ...(wasWood ? { [colorKey]: "#383e42" } : {}) });
        else set({ finish: v, metal: undefined, [colorKey]: surfaceFinish(v).swatch });
      }}
    />
  );
}

export function FittingsField({ f, locked, set }: Props<Glazed>) {
  return <Select<FittingFinish> label="Handles and hinges" value={f.handleFinish ?? "nickel"} disabled={locked} options={FITTINGS} onChange={(handleFinish) => set({ handleFinish })} />;
}

export function FrameWidthField({ f, locked, set }: Props<WindowFeature | BayWindowFeature>) {
  return (
    <div>
      <FieldLabel>Frame thickness</FieldLabel>
      <Segmented ariaLabel="Frame thickness" value={f.frame ?? "usual"} onChange={(v) => !locked && set({ frame: v === "usual" ? undefined : v })} options={FRAME_WEIGHTS} />
    </div>
  );
}

export function GlassField({ f, locked, set }: Props<Glazed>) {
  return (
    <div>
      <FieldLabel>Glass</FieldLabel>
      <Segmented<GlassKind | "clear"> ariaLabel="Kind of glass" value={f.glass ?? "clear"} onChange={(v) => !locked && set({ glass: v === "clear" ? undefined : v })} options={GLASS_KINDS} />
    </div>
  );
}

/** How a plain window opens and is divided, in one choice. */
export function WindowStyleField({ f, locked, set }: Props<WindowFeature>) {
  const style = windowStyleOf(f);
  return (
    <Select<WindowStyle | "custom">
      label="Style"
      value={style ?? "custom"}
      disabled={locked}
      onChange={(v) => {
        if (v === "custom") return;
        const { opens, paneColumns, paneRows } = WINDOW_STYLES[v];
        set({ opens, paneColumns, paneRows });
      }}
      options={[...Object.entries(WINDOW_STYLES).map(([value, o]) => ({ value: value as WindowStyle, label: o.label })), ...(style ? [] : [{ value: "custom" as const, label: "Your own panes" }])]}
    />
  );
}
