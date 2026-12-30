"use client";

import { Plus } from "lucide-react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { Button, NumberField, Section, Select } from "@/components/ui";
import { MAX_RISE_CM, MIN_GOING_CM, MOST_STEPS, STAIR_SHAPES, fewestSteps, isTurning, shapeOf, stairLayout, withGoing, withShape, type StairShape } from "@/lib/furniture/stairs";
import { landingOver } from "@/lib/stairwells";
import { levelName } from "@/lib/house";
import { useProjectStore } from "@/lib/store/projectStore";

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Where a staircase goes and the shape and size of its steps. Its height is the house's, so it is only shown. */
export function StairSection({ room, stairs, set, locked }: { room: Room; stairs: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const p = stairs.params;
  const lay = stairLayout(stairs);
  const shape = shapeOf(stairs);
  const well = room.wells?.down.find((w) => w.stair.id === stairs.id);
  const rooms = useProjectStore((s) => s.rooms);
  const top = rooms.find((r) => r.id === well?.arrivesIn);
  const fewest = fewestSteps(shape);
  const setSteps = (stairSteps: number | undefined) => set({ params: { ...p, stairSteps } });
  const addLanding = () => {
    const landing = landingOver(rooms.filter((r) => r.projectId === room.projectId), room.id);
    if (landing) useProjectStore.getState().addDrawnRoom(landing);
  };
  const canAdd = !!well?.uncovered && !well.arrivesIn && !locked && !!landingOver(rooms.filter((r) => r.projectId === room.projectId), room.id);
  return (
    <Section title="Stairs">
      <div className="space-y-3">
        <p className="text-[12px] text-ink-soft" data-testid="stairs-arrive">
          {!well
            ? `Nothing is above this floor yet, so the stairs go up to the ceiling, ${r1(stairs.heightCm)} cm.`
            : top
              ? `Goes up ${r1(well.riseCm)} cm to the ${levelName(room.house.level + 1).toLowerCase()} and arrives in ${top.name}.`
              : `Goes up ${r1(well.riseCm)} cm to the ${levelName(room.house.level + 1).toLowerCase()}, but there is no floor to step onto there.`}
        </p>
        {canAdd && (
          <Button size="sm" onClick={addLanding}>
            <Plus className="h-3.5 w-3.5" /> Add a landing upstairs
          </Button>
        )}
        <Select<StairShape> label="Shape" value={shape} disabled={locked} onChange={(to) => set(withShape(stairs, to))} options={STAIR_SHAPES} />
        {isTurning(shape) && <NumberField label="Width of each flight" value={r1(lay.stairWidth)} min={60} max={150} disabled={locked} onCommit={(stairWidthCm) => set({ params: { ...p, stairWidthCm } })} />}
        <div className="grid grid-cols-3 gap-2.5">
          <NumberField label="Steps" unit="" value={lay.risers} min={fewest} max={MOST_STEPS} disabled={locked} onCommit={(n) => setSteps(Math.round(n))} />
          <NumberField label="Step height" value={r1(lay.riseCm)} min={10} max={40} step={0.5} disabled={locked} onCommit={(h) => setSteps(Math.max(fewest, Math.round(stairs.heightCm / h)))} />
          <NumberField label="Tread depth" value={r1(lay.goingCm)} min={15} max={45} step={0.5} disabled={locked} onCommit={(g) => set(withGoing(stairs, g))} />
        </div>
        {p.stairSteps !== undefined && (
          <Button size="sm" disabled={locked} onClick={() => setSteps(undefined)}>
            Work out the steps for me
          </Button>
        )}
        <p className="text-[11px] text-muted">
          Steps are all the same height, so the nearest whole number of them is used. A deeper tread makes the stairs longer from the bottom step.
          {lay.riseCm > MAX_RISE_CM + 0.05 ? ` These steps are steep: UK rules allow up to ${MAX_RISE_CM} cm.` : ""}
          {lay.goingCm < MIN_GOING_CM - 0.05 ? ` The treads are shallow: UK rules ask for at least ${MIN_GOING_CM} cm.` : ""}
        </p>
      </div>
    </Section>
  );
}
