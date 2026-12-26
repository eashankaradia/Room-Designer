"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDownToLine, Layers } from "lucide-react";
import { Select, Tooltip } from "@/components/ui";
import { cupboardsFor, placeOn, shelfChoices, sitsOnThings, standingOn, surfacesFor } from "@/lib/furniture/placeOn";
import { withSills } from "@/lib/windowAlcove";
import { canOpen } from "@/lib/furniture/storage";
import { onAShelf } from "@/lib/geometry/shelves";
import { isShelving } from "@/lib/furniture/shelving";
import { useProjectStore } from "@/lib/store/projectStore";
import { typeName } from "@/lib/furniture/catalog";
import type { FurniturePlacement, Room } from "@/lib/types";
import { FurnitureIcon } from "./FurnitureIcon";

const label = (o: FurniturePlacement) => (o.name ? o.name : typeName(o.category));
const insideLabel = (o: FurniturePlacement) => `Inside the ${label(o).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`;

/** Behind the doors of a cupboard, not on top of it. */
const isIn = (item: FurniturePlacement, on: FurniturePlacement | null) => !!on && !isShelving(on) && onAShelf(item, on);

/** Put it on a free shelf inside, with the doors open so it can be seen going in. */
function putInside(room: Room, item: FurniturePlacement, t: FurniturePlacement, onPlace: (patch: Partial<FurniturePlacement>) => void) {
  if (canOpen(t) && !t.params.doorsOpen) useProjectStore.getState().updateFurniture(room.id, t.id, { params: { ...t.params, doorsOpen: true } });
  onPlace(placeOn(item, t, room, "inside"));
}

/** Inspector: "Put it on…" any piece in the room with a top, for cushions, lamps, plants and the like. */
export function PutOnSelect({ room: bare, item, disabled, onPlace }: { room: Room; item: FurniturePlacement; disabled?: boolean; onPlace: (patch: Partial<FurniturePlacement>) => void }) {
  if (!sitsOnThings(item)) return null;
  // windowsills count as somewhere to put things
  const room = { ...bare, furniture: withSills(bare) };
  const targets = surfacesFor(item, room);
  const cupboards = cupboardsFor(item, room);
  const on = standingOn(item, room);
  const inside = isIn(item, on);
  const shelves = shelfChoices(item, on);
  return (
    <div className="mt-3" data-testid="put-on">
      <Select<string>
        label="Put it on"
        value={on ? (inside ? `in:${on.id}` : on.id) : (item.elevationCm <= 0.5 ? "floor" : "")}
        placeholder="Put it on another piece…"
        disabled={disabled}
        onChange={(id) => {
          if (id === "floor") return onPlace({ elevationCm: 0 });
          const within = id.startsWith("in:");
          const t = room.furniture.find((o) => o.id === (within ? id.slice(3) : id));
          if (t && within) putInside(room, item, t, onPlace);
          else if (t) onPlace(placeOn(item, t, room));
        }}
        options={[{ value: "floor", label: "The floor" }, ...targets.map((o) => ({ value: o.id, label: label(o) })), ...cupboards.map((o) => ({ value: `in:${o.id}`, label: insideLabel(o) }))]}
      />
      {on && shelves && (
        <div className="mt-2">
          <Select<string>
            label="Which shelf"
            value={String(shelves.row)}
            disabled={disabled}
            onChange={(row) => onPlace(placeOn(item, on, room, Number(row)))}
            options={[...shelves.options].reverse().map((o) => ({ value: String(o.row), label: o.name }))}
          />
        </div>
      )}
      {targets.length + cupboards.length === 0 && <p className="mt-1 text-[11px] text-muted">Add a table, sideboard, sofa or shelf to put it on.</p>}
    </div>
  );
}

/** Floating toolbar button: the same, as a menu, for phones. */
export function PutOnMenu({ room: bare, item, onPlace }: { room: Room; item: FurniturePlacement; onPlace: (patch: Partial<FurniturePlacement>) => void }) {
  if (!sitsOnThings(item)) return null;
  // windowsills count as somewhere to put things
  const room = { ...bare, furniture: withSills(bare) };
  const targets = surfacesFor(item, room);
  const cupboards = cupboardsFor(item, room);
  const on = standingOn(item, room);
  const inside = isIn(item, on);
  const shelves = shelfChoices(item, on);
  const row = "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <Tooltip content="Put it on a table, shelf, sofa or bed, or in a cupboard">
        <DropdownMenu.Trigger asChild>
          <button aria-label="Put it on another piece" disabled={!!item.locked} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink disabled:opacity-40">
            <Layers className="h-4 w-4" />
            <span className="hidden sm:inline">Put on</span>
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          {on && shelves && (
            <DropdownMenu.Group>
              <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">Which shelf</DropdownMenu.Label>
              {[...shelves.options].reverse().map((o) => (
                <DropdownMenu.Item key={o.row} className={row} onSelect={() => onPlace(placeOn(item, on, room, o.row))}>
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  {shelves.row === o.row && <span className="text-[11px] text-muted">here now</span>}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          )}
          <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">Put it on</DropdownMenu.Label>
          {targets.map((o) => (
            <DropdownMenu.Item key={o.id} className={row} onSelect={() => onPlace(placeOn(item, o, room))}>
              <FurnitureIcon category={o.category} params={o.params} className="h-3.5 w-3.5 text-ink-soft" />
              <span className="min-w-0 flex-1 truncate">{label(o)}</span>
              {on?.id === o.id && !inside && <span className="text-[11px] text-muted">here now</span>}
            </DropdownMenu.Item>
          ))}
          {cupboards.length > 0 && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">Put it inside</DropdownMenu.Label>}
          {cupboards.map((o) => (
            <DropdownMenu.Item key={`in-${o.id}`} className={row} onSelect={() => putInside(room, item, o, onPlace)}>
              <FurnitureIcon category={o.category} params={o.params} className="h-3.5 w-3.5 text-ink-soft" />
              <span className="min-w-0 flex-1 truncate">{label(o)}</span>
              {on?.id === o.id && inside && <span className="text-[11px] text-muted">here now</span>}
            </DropdownMenu.Item>
          ))}
          {targets.length + cupboards.length === 0 && <p className="px-2 py-1.5 text-[12px] text-muted">Nothing to put it on yet: add a table, sideboard, sofa or shelf.</p>}
          {item.elevationCm > 0.5 && (
            <DropdownMenu.Item className={row} onSelect={() => onPlace({ elevationCm: 0 })}>
              <ArrowDownToLine className="h-3.5 w-3.5 text-ink-soft" />
              <span>Back on the floor</span>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
