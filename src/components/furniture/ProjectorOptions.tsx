"use client";

import * as React from "react";
import { Button, NumberField, Select } from "@/components/ui";
import type { FurniturePlacement, ProceduralParams, Room, WallId } from "@/lib/types";
import { MIN_INCHES, aimAt, inTheWay, isProjector, projectionOf, wallsInReach } from "@/lib/furniture/projection";
import { wallName } from "@/lib/geometry/shape";

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Where a projector's picture goes and how big it is, and what is in its way. */
export function ProjectorOptions({ f, room, setParams, set, locked }: { f: FurniturePlacement; room: Room; setParams: (p: Partial<ProceduralParams>) => void; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  if (!isProjector(f)) return null;
  const t = projectionOf(room, f);
  if (!t) return <p className="text-[11px] text-muted">There is no wall in front of it to show a picture on.</p>;
  const walls = wallsInReach(room, f);
  const own = f.params.pictureInches !== undefined;
  const blocked = inTheWay(room, f, t).slice(0, 3);
  const size = `${Math.round(t.rect.x1 - t.rect.x0)} × ${Math.round(t.rect.y1 - t.rect.y0)} cm`;
  return (
    <div className="mt-3 space-y-2" data-testid="projector-options">
      <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
        Shines on
        <Select<WallId>
          ariaLabel="Wall it shines on"
          value={t.wall.id}
          disabled={locked}
          onChange={(id) => {
            const rotationDeg = aimAt(room, f, id);
            if (rotationDeg !== null) set({ rotationDeg });
          }}
          options={[...new Set([t.wall.id, ...walls])].map((id) => ({ value: id, label: wallName(room, id) }))}
        />
      </div>
      <NumberField label="Picture size, corner to corner" unit="in" value={Math.round(t.inches)} min={Math.min(MIN_INCHES, t.maxInches)} max={t.maxInches} disabled={locked} onCommit={(pictureInches) => setParams({ pictureInches })} />
      <NumberField label="Middle of the picture, from the floor" value={Math.round(t.midCm)} min={Math.ceil(t.midRange[0])} max={Math.max(Math.ceil(t.midRange[0]), Math.floor(t.midRange[1]))} disabled={locked} onCommit={(pictureMidCm) => setParams({ pictureMidCm })} />
      <p className="text-[11px] text-muted">
        {size}, from {(t.distanceCm / 100).toFixed(1)} m away.
        {t.inches > t.reachInches * 1.05 ? ` Most portable projectors make about ${t.reachInches}" from here: move it further back for this size.` : ""}
      </p>
      {blocked.length > 0 && (
        <p className="text-[11px] text-ink-soft" data-testid="picture-blocked">
          {upper(list(blocked))} {blocked.length > 1 ? "are" : "is"} in the way of part of the picture.
        </p>
      )}
      {own && !locked && (
        <Button size="sm" variant="ghost" onClick={() => setParams({ pictureInches: undefined })}>
          Let the distance set the size
        </Button>
      )}
    </div>
  );
}
