"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDownToLine, Layers, Plus } from "lucide-react";
import { Select, Tooltip } from "@/components/ui";
import { cupboardsFor, hangUp, putInside, putOn, shelfChoices, sitsOnThings, standingOn, surfacesFor, thingsFor } from "@/lib/furniture/placeOn";
import { mediaWallBehind, tvInMediaWall } from "@/lib/furniture/mediaWallTv";
import { FURNITURE_PRESETS, tvSize } from "@/lib/furniture/catalog";
import { useAddFurniture } from "./useAddFurniture";
import { withSills } from "@/lib/windowAlcove";
import { tvInside } from "@/lib/furniture/tvPlaces";
import { panelBehind } from "@/lib/furniture/tvPanel";
import { onAShelf } from "@/lib/geometry/shelves";
import { isWallPiece } from "@/lib/geometry/drag";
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
function putIn(room: Room, item: FurniturePlacement, t: FurniturePlacement) {
  const { patch, cupboard } = putInside(item, t, room);
  useProjectStore.getState().updateFurniture(room.id, item.id, patch, cupboard && { id: t.id, patch: cupboard });
}

/** What becomes of a TV in this cupboard, if it can't just go in: a smaller one, or some shelves out. */
function tvNote(item: FurniturePlacement, t: FurniturePlacement, room: Room): string | null {
  const fit = item.category === "tv" ? tvInside(item, t, room.furniture) : null;
  if (!fit) return null;
  return fit.smaller ? `as a ${fit.tv.params.screenInches}\" TV` : fit.cupboard !== t ? "shelves out" : null;
}

/** Inspector: "Put it on…" any piece in the room with a top, for cushions, lamps, plants and the like. */
export function PutOnSelect({ room: bare, item, disabled, onPlace }: { room: Room; item: FurniturePlacement; disabled?: boolean; onPlace: (patch: Partial<FurniturePlacement>) => void }) {
  // windowsills count as somewhere to put things
  const room = { ...bare, furniture: withSills(bare) };
  const targets = surfacesFor(item, room);
  const cupboards = cupboardsFor(item, room);
  const on = standingOn(item, room) ?? mediaWallBehind(item, room.furniture)?.wall ?? (item.category === "tv" ? panelBehind(item, room.furniture) : null);
  const hang = hangUp(item, bare);
  const inside = isIn(item, on);
  const hung = isWallPiece(item);
  const shelves = shelfChoices(item, on);
  // bigger things only have this when there is a shelf or cupboard they fit in
  if (!sitsOnThings(item) && !on && targets.length + cupboards.length === 0) return null;
  return (
    <div className="mt-3" data-testid="put-on">
      <Select<string>
        label="Put it on"
        value={on ? (inside ? `in:${on.id}` : on.id) : (item.elevationCm <= 0.5 ? "floor" : "")}
        placeholder="Put it on another piece…"
        disabled={disabled}
        onChange={(id) => {
          if (id === "floor") return onPlace({ elevationCm: 0 });
          if (id === "wall") return hang && onPlace(hang);
          const within = id.startsWith("in:");
          const t = room.furniture.find((o) => o.id === (within ? id.slice(3) : id));
          if (t && within) putIn(room, item, t);
          else if (t) onPlace(putOn(item, t, room));
        }}
        options={[...(hung ? [] : [{ value: "floor", label: "The floor" }]), ...(hang ? [{ value: "wall", label: "Back on the wall" }] : []), ...targets.map((o) => ({ value: o.id, label: label(o) })), ...cupboards.map((o) => ({ value: `in:${o.id}`, label: insideLabel(o) + (tvNote(item, o, room) ? ` (${tvNote(item, o, room)})` : "") }))]}
      />
      {on && shelves && (
        <div className="mt-2">
          <Select<string>
            label="Which shelf"
            value={String(shelves.row)}
            disabled={disabled}
            onChange={(row) => onPlace(putOn(item, on, room, Number(row)))}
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
  // windowsills count as somewhere to put things
  const room = { ...bare, furniture: withSills(bare) };
  const targets = surfacesFor(item, room);
  const cupboards = cupboardsFor(item, room);
  const on = standingOn(item, room) ?? mediaWallBehind(item, room.furniture)?.wall ?? (item.category === "tv" ? panelBehind(item, room.furniture) : null);
  const hang = hangUp(item, bare);
  const inside = isIn(item, on);
  const hung = isWallPiece(item);
  const shelves = shelfChoices(item, on);
  // bigger things only have this when there is a shelf or cupboard they fit in
  if (!sitsOnThings(item) && !on && targets.length + cupboards.length === 0) return null;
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
                <DropdownMenu.Item key={o.row} className={row} onSelect={() => onPlace(putOn(item, on, room, o.row))}>
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  {shelves.row === o.row && <span className="text-[11px] text-muted">here now</span>}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          )}
          <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">Put it on</DropdownMenu.Label>
          {targets.map((o) => (
            <DropdownMenu.Item key={o.id} className={row} onSelect={() => onPlace(putOn(item, o, room))}>
              <FurnitureIcon category={o.category} params={o.params} className="h-3.5 w-3.5 text-ink-soft" />
              <span className="min-w-0 flex-1 truncate">{label(o)}</span>
              {on?.id === o.id && !inside && <span className="text-[11px] text-muted">here now</span>}
            </DropdownMenu.Item>
          ))}
          {cupboards.length > 0 && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">Put it inside</DropdownMenu.Label>}
          {cupboards.map((o) => (
            <DropdownMenu.Item key={`in-${o.id}`} className={row} onSelect={() => putIn(room, item, o)}>
              <FurnitureIcon category={o.category} params={o.params} className="h-3.5 w-3.5 text-ink-soft" />
              <span className="min-w-0 flex-1 truncate">{label(o)}</span>
              {(on?.id === o.id && inside) ? <span className="text-[11px] text-muted">here now</span> : <span className="text-[11px] text-muted">{tvNote(item, o, room)}</span>}
            </DropdownMenu.Item>
          ))}
          {targets.length + cupboards.length === 0 && <p className="px-2 py-1.5 text-[12px] text-muted">Nothing to put it on yet: add a table, sideboard, sofa or shelf.</p>}
          {hang && (
            <DropdownMenu.Item className={row} onSelect={() => onPlace(hang)}>
              <ArrowDownToLine className="h-3.5 w-3.5 rotate-90 text-ink-soft" />
              <span>Back on the wall</span>
            </DropdownMenu.Item>
          )}
          {!hung && item.elevationCm > 0.5 && (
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

/** On a shelf, bookcase or media wall: put something that is already in the room on it, or a TV in the media wall. */
export function PutHereMenu({ room, target }: { room: Room; target: FurniturePlacement }) {
  const add = useAddFurniture();
  if (!isShelving(target) && target.category !== "mediaWall") return null;
  const things = thingsFor(target, room);
  const media = target.category === "mediaWall";
  const newTv = media && !tvInMediaWall(target, room.furniture) && !things.some((o) => o.category === "tv");
  const inches = target.params.recessInches || 65;
  const addTv = () => {
    const wallTv = FURNITURE_PRESETS.find((p) => p.id === "tv-65-wall")!;
    add({ ...wallTv, name: `${inches}" TV, wall-mounted`, ...tvSize(inches, "wall"), params: { ...wallTv.params, screenInches: inches } });
  };
  const row = "flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <Tooltip content={media ? "Put the TV or something else in it" : "Put something on it"}>
        <DropdownMenu.Trigger asChild>
          <button aria-label={media ? "Put something in it" : "Put something on it"} data-testid="put-here" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink">
            <Plus className="h-4 w-4" />
            {media ? "Put in" : "Put on"}
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-1.5">From this room</DropdownMenu.Label>
          {things.map((o) => (
            <DropdownMenu.Item key={o.id} className={row} onSelect={() => useProjectStore.getState().updateFurniture(room.id, o.id, putOn(o, target, room))}>
              <FurnitureIcon category={o.category} params={o.params} className="h-3.5 w-3.5 text-ink-soft" />
              <span className="min-w-0 flex-1 truncate">{label(o)}</span>
            </DropdownMenu.Item>
          ))}
          {things.length === 0 && <p className="px-2 py-1.5 text-[12px] text-muted">Nothing else in this room fits.</p>}
          {newTv && (
            <DropdownMenu.Item className={row} onSelect={addTv}>
              <Plus className="h-3.5 w-3.5 text-ink-soft" />
              <span>Add a {inches}&quot; TV</span>
            </DropdownMenu.Item>
          )}
          <p className="border-t border-line px-2 py-1.5 text-[11px] text-muted">For something new, keep this selected and tap Add. If it fits, it goes straight {media ? "in" : "on"}.</p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
