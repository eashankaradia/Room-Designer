"use client";

import * as React from "react";
import { Button, Dialog, FieldLabel, NumberField, Segmented, Select, Switch, TextInput } from "@/components/ui";
import { DEFAULT_DRIVEWAY, DEFAULT_FRONT_GARDEN, DEFAULT_GARDEN, GARDEN_LIMITS, frontSide, likelySide, type GardenInput } from "@/lib/garden/garden";
import { isOutside } from "@/lib/house";
import { floorsFor } from "@/lib/materials/floors";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FloorMaterialId, WallSide } from "@/lib/types";
import { BoundaryPicker } from "./BoundaryPicker";
import { DrawInstead } from "./DrawInstead";

export const groundOptions = floorsFor(true).map((m) => ({ value: m.id, label: m.name, swatch: m.swatch, group: m.group === "Garden" ? "Ground" : m.group }));

export const SIDES: Array<{ value: WallSide; label: string }> = [
  { value: "north", label: "Top" },
  { value: "south", label: "Bottom" },
  { value: "west", label: "Left" },
  { value: "east", label: "Right" },
];

const STARTS = { garden: DEFAULT_GARDEN, frontGarden: DEFAULT_FRONT_GARDEN, driveway: DEFAULT_DRIVEWAY };
type What = keyof typeof STARTS;
const NOUN: Record<What, string> = { garden: "garden", frontGarden: "front garden", driveway: "driveway" };

/** A new garden, front garden or driveway: its size, where it is, what's round it and what's on the ground. */
function GardenForm({ what, onCreated }: { what: What; onCreated: () => void }) {
  const all = useProjectStore((s) => s.rooms);
  const projectId = useProjectStore((s) => s.activeProjectId);
  const rooms = React.useMemo(() => all.filter((r) => r.projectId === projectId), [all, projectId]);
  const hasHouse = rooms.some((r) => !isOutside(r) && r.house.level === 0);
  const [input, setInput] = React.useState<GardenInput>(() => ({ ...STARTS[what], side: what === "garden" ? likelySide(rooms) : frontSide(rooms) }));
  const set = (patch: Partial<GardenInput>) => setInput((v) => ({ ...v, ...patch }));
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    useProjectStore.getState().addGarden(input);
    const ui = useUIStore.getState();
    ui.select({ kind: "room" });
    ui.setPage("editor");
    ui.setViewMode("orbit");
    ui.requestFrame();
    onCreated();
  };
  return (
    <form onSubmit={create} className="space-y-4" data-testid="garden-form">
      <div>
        <FieldLabel htmlFor="garden-name">Name</FieldLabel>
        <TextInput id="garden-name" value={input.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Width across" value={input.lengthCm} {...GARDEN_LIMITS.lengthCm} onCommit={(lengthCm) => set({ lengthCm })} />
        <NumberField label="Depth down" value={input.widthCm} {...GARDEN_LIMITS.widthCm} onCommit={(widthCm) => set({ widthCm })} />
      </div>
      <p className="-mt-2 text-[11.5px] text-muted">As you look at the plan. You can draw any other shape after.</p>
      {hasHouse && (
        <>
          <div>
            <p className="mb-1.5 text-[12px] text-ink-soft">Side of the house, on your house plan</p>
            <Segmented<WallSide> ariaLabel="Side of the house" value={input.side} onChange={(side) => set({ side })} options={SIDES} />
          </div>
          <Switch
            label="Joined to the house"
            description={input.againstHouse ? `One side is the ${what === "garden" ? "back" : "front"} of your house, with its doors and windows` : "A little away from the house"}
            checked={input.againstHouse}
            onChange={(againstHouse) => set({ againstHouse })}
          />
        </>
      )}
      {what !== "garden" && (
        <Switch label="Road and pavement" description="Past the side away from the house. You can set how wide they are after." checked={!!input.street} onChange={(street) => set({ street })} />
      )}
      <BoundaryPicker value={input.boundary} onChange={(boundary) => set({ boundary })} compact />
      <Select<FloorMaterialId> label="Ground" value={input.ground} onChange={(ground) => set({ ground })} options={groundOptions} />
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary">
          Create {NOUN[what]}
        </Button>
      </div>
    </form>
  );
}

export function CreateGardenDialog({ what = "garden", open, onOpenChange }: { what?: What; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`New ${NOUN[what]}`} description="Set the size and what's round it. You can change all of this later." width="max-w-md">
      {what === "driveway" && <DrawInstead kind="driveway" onDraw={() => onOpenChange(false)} />}
      <GardenForm what={what} onCreated={() => onOpenChange(false)} />
    </Dialog>
  );
}
