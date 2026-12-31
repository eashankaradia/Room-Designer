"use client";

import { Check } from "lucide-react";
import { Button, ColorField, cx, FieldLabel, Segmented, Select, Slider } from "@/components/ui";
import { glassSize, isStrips, LEAD_COLOR, LINE_COUNTS, LINE_PATTERNS, lineCounts, linesOf, linesOn, shownLines, withLines } from "@/lib/glassLines";
import { useProjectStore } from "@/lib/store/projectStore";
import { FITTINGS, FRAME_MATERIALS, FRAME_WEIGHTS, GLASS_KINDS, TIMBERS, WINDOW_STYLES, windowStyleOf, type FrameMaterial, type WindowStyle } from "@/lib/joineryChoices";
import { surfaceFinish } from "@/lib/materials/surfaces";
import type { BayWindowFeature, DoorFeature, FittingFinish, GlassKind, GlassLines, WindowFeature } from "@/lib/types";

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
      <Segmented<GlassKind | "clear"> ariaLabel="Kind of glass" value={!f.glass || f.glass === "leaded" ? "clear" : f.glass} onChange={(v) => !locked && set({ glass: v === "clear" ? undefined : v, ...(f.glass === "leaded" && { lines: linesOf(f) }) })} options={GLASS_KINDS} />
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
        // a style with bars of its own takes the place of other lines
        set({ ...(/georgian/i.test(v) && withLines(f, undefined)), opens, paneColumns, paneRows });
      }}
      options={[...Object.entries(WINDOW_STYLES).map(([value, o]) => ({ value: value as WindowStyle, label: o.label })), ...(style ? [] : [{ value: "custom" as const, label: "Your own panes" }])]}
    />
  );
}

/** A pattern of lines, drawn small. */
function LinesPicture({ lines }: { lines?: GlassLines }) {
  const [w, h] = [48, 60];
  return (
    <svg aria-hidden viewBox={`-3 -3 ${w + 6} ${h + 6}`} className="h-11 w-auto">
      <rect x={-1.5} y={-1.5} width={w + 3} height={h + 3} fill="#dfe7ea" stroke="currentColor" strokeWidth={3} />
      {lines && linesOn(lines, w, h).map(([x0, y0, x1, y1], i) => <line key={i} x1={x0} x2={x1} y1={h - y0} y2={h - y1} stroke="currentColor" strokeWidth={isStrips(lines) ? 1.2 : 2.2} />)}
    </svg>
  );
}

const STRIPS = [{ name: "Lead", hex: LEAD_COLOR }, { name: "Black", hex: "#232527" }, { name: "White", hex: "#f4f3ef" }, { name: "Brass", hex: "#b08d57" }];

/** Lines on the glass: which pattern, how many, and what they are. */
export function LinesField({ f, locked, set, projectId }: Props<Glazed> & { projectId: string }) {
  const lines = shownLines(f);
  const pick = (next: GlassLines | undefined) => !locked && set(withLines(f, next));
  const setAll = useProjectStore((s) => s.setLines);
  const size = glassSize(f);
  const counts = lines && LINE_COUNTS[lines.pattern];
  const n = lines && lineCounts(lines, size.w, size.h);
  const strips = !!lines && isStrips(lines);
  return (
    <div className="space-y-3" data-testid="glass-lines">
      <div>
        <FieldLabel>Lines on the glass</FieldLabel>
        <div role="group" aria-label="Lines on the glass" className="grid grid-cols-4 gap-1.5">
          {[{ value: undefined, label: "None" }, ...LINE_PATTERNS].map(({ value, label }) => {
            const on = lines?.pattern === value;
            return (
              <button key={label} type="button" aria-pressed={on} disabled={locked} onClick={() => !on && pick(value && { ...(lines?.weight && { weight: lines.weight }), pattern: value })} className={cx("flex flex-col items-center gap-1 rounded-lg border px-0.5 pb-1 pt-1.5 text-ink-soft", on ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong")}>
                <LinesPicture lines={value && { pattern: value }} />
                <span className="text-center text-[10.5px] leading-tight text-ink">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {lines && counts && n && (
        <>
          {counts.across && <Slider label={counts.across} value={n.across} min={1} max={Math.max(counts.most, n.across)} onChange={(across) => pick({ ...lines, across })} />}
          {counts.down && <Slider label={counts.down} value={n.down} min={1} max={Math.max(counts.most, n.down)} onChange={(down) => pick({ ...lines, down })} />}
          <Segmented ariaLabel="What the lines are" value={strips ? "strips" : "bars"} onChange={(made) => pick({ ...lines, made })} options={[{ value: "bars", label: "Bars like the frame" }, { value: "strips", label: "Thin strips" }]} />
          <Segmented ariaLabel="Line thickness" value={lines.weight ?? "usual"} onChange={(v) => pick({ ...lines, weight: v === "usual" ? undefined : v })} options={[{ value: "thin", label: "Thin" }, { value: "usual", label: "Usual" }, { value: "thick", label: "Thick" }]} />
          {strips && (
            <div className="space-y-2">
              <FieldLabel>Line colour</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {STRIPS.map((c) => {
                  const own = c.hex === LEAD_COLOR ? undefined : c.hex;
                  return <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={lines.color === own} disabled={locked} onClick={() => pick({ ...lines, color: own })} className={cx("h-7 w-7 rounded-md border border-black/10", lines.color === own && "ring-2 ring-accent ring-offset-1")} style={{ background: c.hex }} />;
                })}
              </div>
              <ColorField value={lines.color ?? LEAD_COLOR} disabled={locked} onChange={(color) => pick({ ...lines, color })} palette="none" />
            </div>
          )}
        </>
      )}
      {f.type !== "door" && (
        <Button size="sm" onClick={() => setAll(projectId, lines)}>
          <Check className="h-3.5 w-3.5" /> {lines ? "Use these lines on every window" : "No lines on any window"}
        </Button>
      )}
    </div>
  );
}
