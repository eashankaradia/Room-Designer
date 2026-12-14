"use client";

import * as React from "react";
import { Button, Dialog, NumberField, Segmented, Select, Switch, cx } from "@/components/ui";
import type { Room, WallId } from "@/lib/types";
import { wallIds, wallName, wallById } from "@/lib/geometry/shape";
import {
  buildPeninsula,
  buildRun,
  DEFAULT_KITCHEN_STYLE,
  KITCHEN_COLOURS,
  WORKTOP_COLOURS,
  type KitchenStyle,
  type RunOptions,
} from "@/lib/furniture/kitchen";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

type Tall = RunOptions["tallStart"];
const TALL_OPTIONS: Array<{ value: Tall; label: string }> = [
  { value: "none", label: "None" },
  { value: "larder", label: "Larder cupboard" },
  { value: "oven", label: "Built-in oven" },
  { value: "fridge", label: "Fridge freezer" },
];

function Swatches({ label, value, options, onChange }: { label: string; value: string; options: Array<{ name: string; value: string }>; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium text-ink">{label}</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            aria-label={o.name}
            title={o.name}
            onClick={() => onChange(o.value)}
            className={cx("flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px]", value === o.value ? "border-ink bg-panel text-ink" : "border-line text-ink-soft")}
          >
            <span className="h-4 w-4 rounded-full border border-line" style={{ background: o.value }} />
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Fit a run of kitchen units along a wall, or a peninsula with a breakfast bar, in one go. */
export function KitchenDialog({ room, open, onOpenChange }: { room: Room; open: boolean; onOpenChange: (v: boolean) => void }) {
  const ids = wallIds(room);
  const [mode, setMode] = React.useState<"run" | "peninsula">("run");
  const [wall, setWall] = React.useState<WallId>(ids[0]);
  const w = wallById(room, wall) ?? wallById(room, ids[0])!;
  const wallLen = Math.round(w.length * 10) / 10;
  const [from, setFrom] = React.useState(0);
  const [length, setLength] = React.useState<number | null>(null);
  const runLength = Math.max(0, Math.min(length ?? wallLen - from, wallLen - from));
  const [wallUnits, setWallUnits] = React.useState(true);
  const [sink, setSink] = React.useState(true);
  const [hob, setHob] = React.useState(true);
  const [tallStart, setTallStart] = React.useState<Tall>("none");
  const [tallEnd, setTallEnd] = React.useState<Tall>("none");
  const [penLength, setPenLength] = React.useState(180);
  const [face, setFace] = React.useState<"left" | "right">("left");
  const [overhang, setOverhang] = React.useState<"0" | "25" | "30">("30");
  const [stools, setStools] = React.useState<"0" | "2" | "3" | "4">("3");
  const [style, setStyle] = React.useState<KitchenStyle>(DEFAULT_KITCHEN_STYLE);

  const pieces = React.useMemo(
    () =>
      mode === "run"
        ? buildRun(room, { wall, fromCm: from, lengthCm: runLength, wallUnits, sink, hob, tallStart, tallEnd }, style)
        : buildPeninsula(room, { wall, fromCm: from, lengthCm: penLength, cupboardsFace: face, overhangCm: Number(overhang), stools: Number(stools) }, style),
    [mode, room, wall, from, runLength, wallUnits, sink, hob, tallStart, tallEnd, penLength, face, overhang, stools, style],
  );
  const counts = new Map<string, { n: number; one: string; many: string }>();
  for (const p of pieces) {
    const one = p.category === "appliance" ? p.name.replace(/ \(.*\)$/, "").toLowerCase() : CATEGORY_META[p.category].label.toLowerCase();
    const many = p.category === "appliance" ? one + "s" : CATEGORY_META[p.category].plural.toLowerCase();
    const c = counts.get(one) ?? { n: 0, one, many };
    c.n += 1;
    counts.set(one, c);
  }
  const summary = [...counts.values()].map((c) => `${c.n} ${c.n === 1 ? c.one : c.many}`).join(", ");

  const fit = () => {
    if (!pieces.length) return;
    useProjectStore.getState().addFurnitureMany(room.id, pieces);
    useUIStore.getState().select({ kind: "furniture", id: pieces[0].id });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Fit a kitchen" description="Units, worktops and appliances at real kitchen sizes. Every piece can be moved, resized or changed afterwards." width="max-w-xl">
      <div className="space-y-4" data-testid="kitchen-dialog">
        <Segmented
          ariaLabel="What to fit"
          value={mode}
          onChange={setMode}
          options={[
            { value: "run", label: "Units along a wall" },
            { value: "peninsula", label: "Peninsula and breakfast bar" },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Select<WallId> label="Wall" value={wall} onChange={(v) => (setWall(v), setLength(null))} options={ids.map((id) => ({ value: id, label: `${wallName(room, id)} · ${Math.round(wallById(room, id)!.length)} cm` }))} />
          </div>
          <NumberField label="Start from the left corner" value={from} min={0} max={wallLen} onCommit={setFrom} />
          {mode === "run" ? (
            <NumberField label="Length of the run" value={runLength} min={15} max={wallLen - from} onCommit={setLength} />
          ) : (
            <NumberField label="Length into the room" value={penLength} min={60} max={600} onCommit={setPenLength} />
          )}
        </div>
        {mode === "run" ? (
          <div className="space-y-2.5">
            <Switch label="Wall cupboards above" checked={wallUnits} onChange={setWallUnits} />
            <Switch label="Sink with a dishwasher beside it" checked={sink} onChange={setSink} />
            <Switch label="Hob with an oven under it and a hood above" checked={hob} onChange={setHob} />
            <div className="grid grid-cols-2 gap-3">
              <Select<Tall> label="Tall unit at the start" value={tallStart} onChange={setTallStart} options={TALL_OPTIONS} />
              <Select<Tall> label="Tall unit at the end" value={tallEnd} onChange={setTallEnd} options={TALL_OPTIONS} />
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12.5px] text-ink">Cupboards face (looking into the room)</span>
              <Segmented ariaLabel="Cupboards face" value={face} onChange={setFace} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12.5px] text-ink">Breakfast bar overhang</span>
              <Segmented ariaLabel="Breakfast bar overhang" value={overhang} onChange={setOverhang} options={[{ value: "0", label: "None" }, { value: "25", label: "25 cm" }, { value: "30", label: "30 cm" }]} />
            </div>
            {overhang !== "0" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] text-ink">Bar stools</span>
                <Segmented ariaLabel="Bar stools" value={stools} onChange={setStools} options={[{ value: "0", label: "None" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }]} />
              </div>
            )}
          </div>
        )}
        <Swatches label="Cupboard colour" value={style.unitColor} options={KITCHEN_COLOURS} onChange={(unitColor) => setStyle({ ...style, unitColor })} />
        <Swatches label="Worktop" value={style.worktopColor} options={WORKTOP_COLOURS} onChange={(worktopColor) => setStyle({ ...style, worktopColor })} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-medium text-ink">Handles</span>
          <Segmented ariaLabel="Handles" value={style.handle} onChange={(handle) => setStyle({ ...style, handle })} options={[{ value: "bar", label: "Bar" }, { value: "knob", label: "Knob" }, { value: "none", label: "Handleless" }]} />
        </div>
        <p className="rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft" data-testid="kitchen-summary">
          {pieces.length ? `Adds ${summary}.` : "Not enough room on this wall for a unit."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!pieces.length} onClick={fit}>
            Fit the kitchen
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
