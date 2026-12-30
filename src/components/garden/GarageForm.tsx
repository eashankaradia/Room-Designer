"use client";

import * as React from "react";
import { Button, Dialog, FieldLabel, NumberField, Segmented, TextInput } from "@/components/ui";
import { DEFAULT_GARAGE, GARAGE_LIMITS, frontSide, type GarageInput } from "@/lib/garden/garden";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { WallSide } from "@/lib/types";
import { DrawInstead } from "./DrawInstead";
import { GarageDoorFields } from "./GarageDoorFields";
import { SIDES } from "./GardenForm";

/** A new garage: its size inside, the way it faces and its door. */
function GarageForm({ onCreated }: { onCreated: () => void }) {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const [input, setInput] = React.useState<GarageInput>(() => ({ ...DEFAULT_GARAGE, side: frontSide(useProjectStore.getState().rooms.filter((r) => r.projectId === projectId)) }));
  const set = (patch: Partial<GarageInput>) => setInput((v) => ({ ...v, ...patch }));
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    useProjectStore.getState().addGarage(input);
    const ui = useUIStore.getState();
    ui.select({ kind: "room" });
    ui.setPage("editor");
    ui.setViewMode("dollhouse");
    ui.requestFrame();
    onCreated();
  };
  return (
    <form onSubmit={create} className="space-y-4" data-testid="garage-form">
      <div>
        <FieldLabel htmlFor="garage-name">Name</FieldLabel>
        <TextInput id="garage-name" value={input.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <NumberField label="Width" value={input.acrossCm} {...GARAGE_LIMITS.acrossCm} onCommit={(acrossCm) => set({ acrossCm })} />
        <NumberField label="Length" value={input.deepCm} {...GARAGE_LIMITS.deepCm} onCommit={(deepCm) => set({ deepCm })} />
        <NumberField label="Height" value={input.heightCm} {...GARAGE_LIMITS.heightCm} onCommit={(heightCm) => set({ heightCm })} />
      </div>
      <p className="-mt-2 text-[11.5px] text-muted">Inside, in centimetres. The door is on one of the width sides.</p>
      <div>
        <p className="mb-1.5 text-[12px] text-ink-soft">Side its door faces, on your house plan</p>
        <Segmented<WallSide> ariaLabel="Side its door faces" value={input.side} onChange={(side) => set({ side })} options={SIDES} />
      </div>
      <GarageDoorFields value={input.door} onChange={(door) => set({ door })} />
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary">
          Create garage
        </Button>
      </div>
    </form>
  );
}

export function CreateGarageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New garage" description="It goes beside the house, and the driveway, if you have one, moves along to meet it. You can move both on the house plan." width="max-w-md">
      <DrawInstead kind="garage" onDraw={() => onOpenChange(false)} />
      <GarageForm onCreated={() => onOpenChange(false)} />
    </Dialog>
  );
}
