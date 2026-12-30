"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Select, Slider, Segmented } from "@/components/ui";
import type { CurtainHeading, SurfaceFinishId, WindowDressing, WindowDressingKind } from "@/lib/types";
import { defaultDressing } from "@/lib/defaults";
import { blackoutStops, canBlackOut, canSeal, choiceOf, isBlackout, isSealed, readChoice, type DressingChoice } from "@/lib/blackout";
import { CURTAIN_FABRICS, TIMBERS } from "@/lib/joineryChoices";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { ABOVE_CM, FULLNESS, MIN_CURTAIN_CM, maxAbove, headingOf, railOf, curtainSpan, extendForWidth, hangingColor, hangingOf, maxCurtainWidth, openCurtainWidth, type CurtainHanging, type WindowSpot } from "@/lib/curtains";

export const HANGING_OPTIONS: Array<{ value: CurtainHanging; label: string }> = [
  { value: "pole", label: "Pole" },
  { value: "track", label: "Track" },
];

export const HEADING_OPTIONS: Array<{ value: CurtainHeading; label: string }> = [
  { value: "pinch", label: "Pinch pleat" },
  { value: "pencil", label: "Pencil pleat" },
  { value: "eyelet", label: "Eyelet" },
  { value: "wave", label: "Wave" },
];

const WOODS = TIMBERS.filter((t): t is { value: SurfaceFinishId; label: string } => t.value !== "painted");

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

type Choice = { value: DressingChoice; label: string; group?: string };

/** These kinds, with the ones that come in blackout fabric listed under a heading of their own. */
const withBlackout = (kinds: typeof DRESSING_OPTIONS): Choice[] => [
  ...kinds.filter((o) => o.value === "none"),
  ...kinds.filter((o) => canBlackOut(o.value)).map((o): Choice => ({ value: `blackout:${o.value}`, label: `Blackout ${o.label.toLowerCase()}`, group: "Blackout" })),
  ...kinds.filter((o) => o.value !== "none").flatMap((o): Choice[] => [{ ...o, group: "Lets some light in" }, ...(o.value === "venetian" ? [{ value: "wooden:venetian" as const, label: "Wooden blind", group: "Lets some light in" }] : [])]),
];

const ALL_CHOICES = withBlackout(DRESSING_OPTIONS);
const BLIND_CHOICES = withBlackout(
  DRESSING_OPTIONS.filter((o) => o.value !== "curtains" && o.value !== "sheers" && o.value !== "shutters").map((o) => (o.value === "none" ? { ...o, label: "No blind" } : o)),
);

/** High enough to stay at the ceiling if the window or the room changes. */
const AT_CEILING = 1000;

/** The dressing after picking from the list. */
function chosen(c: DressingChoice, prev: WindowDressing | undefined): WindowDressing | undefined {
  const { kind, blackout, wooden } = readChoice(c);
  if (wooden) return { ...defaultDressing(kind, prev), color: surfaceFinish("oak").swatch!, finish: "oak", hardwareColor: "#e6dccb", wooden };
  return kind === "none" ? undefined : defaultDressing(kind, prev, blackout);
}

/** Where the window is on its wall, and how high. */
export interface DressedSpot extends WindowSpot {
  topCm: number;
  ceilingCm: number;
}

const isCurtainKind = (k: WindowDressingKind) => k === "curtains" || k === "sheers";

/** Curtains and blinds for one window or bay. They hang on the wall face across the opening. */
export function WindowDressingEditor({ dressing, spot, onChange }: { dressing: WindowDressing | undefined; spot: DressedSpot; onChange: (d: WindowDressing | undefined) => void }) {
  const kind = dressing?.kind ?? "none";
  const isCurtain = isCurtainKind(kind);
  return (
    <div className="space-y-3.5">
      <Select<DressingChoice>
        label="Curtains or blind"
        value={choiceOf(dressing)}
        options={ALL_CHOICES}
        onChange={(c) => onChange(chosen(c, dressing))}
      />
      {dressing && kind !== "none" && (
        <>
          <DressingFields d={dressing} spot={spot} onChange={onChange} />
          {isCurtain && (
            <div className="space-y-3.5 rounded-lg border border-line p-2.5">
              <Select<DressingChoice>
                label="Blind behind the curtains"
                value={choiceOf(dressing.blind)}
                options={BLIND_CHOICES}
                onChange={(c) => onChange({ ...dressing, blind: chosen(c, dressing.blind) })}
              />
              {dressing.blind && <DressingFields d={dressing.blind} spot={spot} onChange={(b) => onChange({ ...dressing, blind: b })} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DressingFields({ d, spot, onChange }: { d: WindowDressing; spot: DressedSpot; onChange: (d: WindowDressing) => void }) {
  const kind = d.kind;
  const isCurtain = isCurtainKind(kind);
  const highest = Math.max(1, Math.floor(maxAbove(d, spot.topCm, spot.ceilingCm)));
  const slatted = kind === "venetian" || kind === "vertical";
  const material = isCurtain ? "Fabric" : slatted ? "Slats" : kind === "shutters" ? "Shutters" : "Blind";
  const amount = isCurtain ? "Drawn" : kind === "shutters" ? "Louvres closed" : kind === "vertical" ? "Drawn across" : "Lowered";
  const fmt = (v: number) =>
    isCurtain || kind === "vertical" ? (v === 0 ? "Open" : v === 100 ? "Closed" : `${v}%`) : kind === "shutters" ? (v === 0 ? "Open" : v === 100 ? "Shut" : `${v}%`) : v === 0 ? "Raised" : v === 100 ? "Down" : `${v}%`;
  return (
    <>
      {isBlackout(d) && <BlackoutFields d={d} isCurtain={isCurtain} onChange={onChange} />}
      {isCurtain && <Select<CurtainHeading> label="Heading" value={headingOf(d)} options={HEADING_OPTIONS} onChange={(heading) => onChange({ ...d, heading })} />}
      {isCurtain && d.heading !== "eyelet" && (
        <div>
          <FieldLabel>Hang from</FieldLabel>
          <Segmented<CurtainHanging>
            ariaLabel="Hang curtains from"
            value={hangingOf(d)}
            onChange={(hanging) => onChange({ ...d, hanging, hardwareColor: hangingColor(d.hardwareColor, hanging) })}
            options={HANGING_OPTIONS}
          />
        </div>
      )}
      {isCurtain && <CurtainWidthFields d={d} spot={spot} onChange={onChange} />}
      {isCurtain && (
        <Slider label="Height above the window" value={Math.min(highest, Math.round(d.aboveCm ?? ABOVE_CM[railOf(d)]))} min={0} max={highest} format={(v) => (v === highest ? "At the ceiling" : `${v} cm`)} onChange={(aboveCm) => onChange({ ...d, aboveCm: aboveCm === highest ? AT_CEILING : aboveCm })} />
      )}
      {isCurtain && (
        <div>
          <FieldLabel>Fullness</FieldLabel>
          <Segmented<string>
            ariaLabel="Curtain fullness"
            value={String(d.fullness ?? FULLNESS)}
            onChange={(v) => onChange({ ...d, fullness: Number(v) })}
            options={[
              { value: "1.5", label: "Light", title: "One and a half times the width" },
              { value: "2", label: "Standard", title: "Twice the width" },
              { value: "2.5", label: "Full", title: "Two and a half times the width" },
            ]}
          />
        </div>
      )}
      {(kind === "curtains" || kind === "roman") && <Select<SurfaceFinishId> label="Fabric type" value={d.finish ?? "linen"} options={CURTAIN_FABRICS} onChange={(finish) => onChange({ ...d, finish })} />}
      {d.wooden && <Select<SurfaceFinishId> label="Wood" value={d.finish ?? "oak"} options={WOODS} onChange={(finish) => onChange({ ...d, finish, color: surfaceFinish(finish).swatch! })} />}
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
      {kind !== "shutters" && (
        <ColorField label={isCurtain ? (railOf(d) === "track" ? "Track" : "Pole") : kind === "venetian" ? "Ladder tape and rail" : "Rail"} value={d.hardwareColor} onChange={(hardwareColor) => onChange({ ...d, hardwareColor })} />
      )}
    </>
  );
}

/** Whether light gets round the edges, and how much is stopped altogether. */
function BlackoutFields({ d, isCurtain, onChange }: { d: WindowDressing; isCurtain: boolean; onChange: (d: WindowDressing) => void }) {
  return (
    <div>
      {canSeal(d.kind) && (
        <>
          <FieldLabel>Edges</FieldLabel>
          <Segmented<"open" | "sealed">
            ariaLabel={isCurtain ? "Curtain edges" : "Blind edges"}
            value={isSealed(d) ? "sealed" : "open"}
            onChange={(v) => onChange({ ...d, sealed: v === "sealed" })}
            options={[
              { value: "open", label: "Open" },
              { value: "sealed", label: isCurtain ? "Wrap to wall" : "Side channels" },
            ]}
          />
        </>
      )}
      <p className="mt-1.5 text-[11px] text-muted">Stops {Math.round(blackoutStops(d)! * 100)}% of the light when closed.</p>
    </div>
  );
}

/** How far past each side of the window "Wider" reaches (cm). */
const WIDER_CM = 20;

/** How wide the curtains are across the window, and how much of it each one covers when open. */
function CurtainWidthFields({ d, spot, onChange }: { d: WindowDressing; spot: WindowSpot; onChange: (d: WindowDressing) => void }) {
  const max = Math.floor(maxCurtainWidth(d, spot));
  const min = Math.min(max, Math.ceil(spot.widthCm));
  const span = curtainSpan(d, spot).widthCm;
  const width = Math.round(span);
  const setWidth = (cm: number) => onChange({ ...d, extendCm: extendForWidth(cm, spot) });
  const choices = [
    { value: "window", label: "Window", title: "As wide as the window", cm: min },
    { value: "wider", label: "Wider", title: `${WIDER_CM} cm past each side`, cm: Math.min(max, Math.round(spot.widthCm + 2 * WIDER_CM)) },
    { value: "wall", label: "Full wall", title: "The whole wall", cm: max },
  ];
  const chosen = choices.find((c) => c.cm === width)?.value ?? "";
  return (
    <div className="space-y-2.5">
      <div>
        <FieldLabel>Curtain width</FieldLabel>
        <Segmented<string> ariaLabel="Curtain width" value={chosen} onChange={(v) => setWidth(choices.find((c) => c.value === v)!.cm)} options={choices} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <NumberField label="Full width" value={width} min={min} max={max} onCommit={setWidth} />
        <NumberField
          label="Each, when open"
          value={Math.round(openCurtainWidth(d, span))}
          min={MIN_CURTAIN_CM}
          max={Math.floor(span / 2)}
          onCommit={(openWidthCm) => onChange({ ...d, openWidthCm })}
        />
      </div>
    </div>
  );
}
