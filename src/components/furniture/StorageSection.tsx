"use client";

import * as React from "react";
import { ChevronDown, DoorClosed, DoorOpen, Plus, Search, Tv, X } from "lucide-react";
import { Button, FieldLabel, IconButton, Section, Switch, TextInput, cx } from "@/components/ui";
import { USE_NAMES, fillChoices, filledWith, hasAutoThings, isTop, spacesToFill, withoutAuto, type FillTheme } from "@/lib/furniture/autofill";
import { WHOLE, canOpen, contentsOf, hasThings, labelFor, opens, storageSpaces, strays, thingsIn, withContents, type StorageSpace } from "@/lib/furniture/storage";
import { hiddenOnTop, piecesOn, standOn, takesPieces, techFor, thingsFor, type NewPiece } from "@/lib/furniture/onTop";
import { FURNITURE_PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { putInside } from "@/lib/furniture/placeOn";
import { tvInside } from "@/lib/furniture/tvPlaces";
import { hasInside, onAShelf } from "@/lib/geometry/shelves";
import { STUFF_BY_KIND, stuffFor } from "@/lib/furniture/stuff";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FurniturePlacement, Room, SpaceContents, StoredThing } from "@/lib/types";
import { useDesignLock } from "../household/Whose";

/** The most kinds of thing in one shelf, rail or drawer: more would be too thin to see. */
const MOST = 6;

/** Saves a label when you leave the field or press Enter. Empty is allowed. */
function LabelInput({ id, value, placeholder, disabled, onCommit }: { id: string; value: string; placeholder: string; disabled: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  return (
    <TextInput
      id={id}
      value={draft}
      maxLength={60}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== value && onCommit(draft.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

/** Choose something to put in: a search box over the things that suit the place. */
function Picker({ room, f, space, onPick, onPickMine, onPickNew, onClose }: { room: Room; f: FurniturePlacement; space: StorageSpace; onPickNew: (n: NewPiece) => void; onPick: (kind: string) => void; onPickMine: (o: FurniturePlacement) => void; onClose: () => void }) {
  const [search, setSearch] = React.useState("");
  const groups = stuffFor(space.kind, search);
  const chip = "min-h-[34px] rounded-full border border-line px-3 text-[12.5px] text-ink hover:border-line-strong hover:bg-panel";
  const q = search.trim().toLowerCase();
  const mine = React.useMemo(() => (takesPieces(space) ? thingsFor(f, space, room) : []), [f, space, room]);
  const fresh = React.useMemo(() => techFor(f, space, room), [f, space, room]);
  const own = mine.filter((o) => o.name.toLowerCase().includes(q));
  const tech = fresh.map((g) => ({ ...g, items: g.items.filter((n) => !q || g.group.toLowerCase().includes(q) || n.label.toLowerCase().includes(q)) })).filter((g) => g.items.length > 0);
  const techGroup = (group: string) =>
    tech.filter((g) => g.group === group).map((g) => (
      <div key={g.group} role="group" aria-label={g.group} className="mb-2">
        <p className="label-caps mb-1">{g.group}</p>
        <div className="flex flex-wrap gap-1.5">
          {g.items.map((n) => (
            <button key={n.id} type="button" onClick={() => onPickNew(n)} className={chip}>
              {n.label}
            </button>
          ))}
        </div>
      </div>
    ));
  return (
    <div className="rounded-lg border border-line bg-surface" data-testid="stuff-picker">
      <div className="flex items-center gap-1 border-b border-line pl-2.5 pr-1">
        <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
        <input
          aria-label="Search things to put in"
          placeholder="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-[38px] min-w-0 flex-1 bg-transparent px-1 text-[13px] text-ink outline-none placeholder:text-muted"
        />
        <IconButton size="sm" label="Close the list" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </div>
      <div className="max-h-[240px] overflow-y-auto p-2">
        {own.length > 0 && (
          <div role="group" aria-label="Already in this room" className="mb-2">
            <p className="label-caps mb-1">Already in this room</p>
            <div className="flex flex-wrap gap-1.5">
              {own.map((o) => (
                <button key={o.id} type="button" onClick={() => onPickMine(o)} className={chip}>
                  {o.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {techGroup("Tech")}
        {groups.map((g) => (
          <div key={g.group} role="group" aria-label={g.group} className="mb-2 last:mb-0">
            <p className="label-caps mb-1">{g.group}</p>
            <div className="flex flex-wrap gap-1.5">
              {g.items.map((s) => (
                <button key={s.kind} type="button" onClick={() => onPick(s.kind)} className={chip}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        {techGroup("Kitchen gadgets")}
        {!groups.length && !own.length && !tech.length && <p className="px-1 py-2 text-[12px] text-muted">Nothing by that name. You can still type it as the label.</p>}
      </div>
    </div>
  );
}

/** One thing in a space: its colour, and a cross to take it out. */
function Thing({ thing, disabled, onChange, onRemove }: { thing: StoredThing; disabled: boolean; onChange: (t: StoredThing) => void; onRemove: () => void }) {
  const [open, setOpen] = React.useState(false);
  const s = STUFF_BY_KIND[thing.kind];
  const mixed = `linear-gradient(135deg, ${s.colors[0]} 50%, ${s.colors[1] ?? s.colors[0]} 50%)`;
  const dot = "h-[30px] w-[30px] shrink-0 rounded-full border border-line";
  return (
    <li className="rounded-lg border border-line bg-surface" data-testid="stored-thing">
      <div className="flex items-center gap-1 pl-1.5 pr-1">
        <button type="button" disabled={disabled} aria-expanded={open} aria-label={`Colour of the ${s.label.toLowerCase()}`} onClick={() => setOpen(!open)} className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2 text-left text-[12.5px] text-ink">
          <span className="h-[18px] w-[18px] shrink-0 rounded-full border border-line" style={{ background: thing.color ?? mixed }} />
          <span className="min-w-0 truncate">{s.label}</span>
        </button>
        {!disabled && (
          <IconButton size="sm" label={`Take out the ${s.label.toLowerCase()}`} onClick={onRemove}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>
      {open && !disabled && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line p-2" role="group" aria-label="Colour">
          <button type="button" aria-label="Mixed colours" aria-pressed={!thing.color} onClick={() => onChange({ kind: thing.kind })} className={cx(dot, !thing.color && "ring-2 ring-ink ring-offset-1 ring-offset-surface")} style={{ background: mixed }} />
          {s.colors.map((c) => (
            <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={thing.color === c} onClick={() => onChange({ kind: thing.kind, color: c })} className={cx(dot, thing.color === c && "ring-2 ring-ink ring-offset-1 ring-offset-surface")} style={{ background: c }} />
          ))}
          <label className="relative flex h-[30px] cursor-pointer items-center rounded-full border border-line px-2.5 text-[12px] text-ink-soft">
            Any colour
            <input type="color" aria-label="Any colour" value={thing.color ?? s.colors[0]} onChange={(e) => onChange({ kind: thing.kind, color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
        </div>
      )}
    </li>
  );
}

function SpaceRow({ room, f, space, open, disabled, onToggle, onChange }: { room: Room; f: FurniturePlacement; space: StorageSpace; open: boolean; disabled: boolean; onToggle: () => void; onChange: (patch: Partial<SpaceContents>) => void }) {
  const [picking, setPicking] = React.useState(false);
  const things = thingsIn(f, space.key);
  const said = labelFor(f, space.key);
  const top = isTop(space);
  // whole pieces standing there: a lamp, the TV
  const standing = takesPieces(space) ? piecesOn(f, space, room) : [];
  /** The doors open to show what went behind them. */
  const opened = canOpen(f) && !space.visible ? { id: f.id, patch: { params: { ...f.params, doorsOpen: true } } } : null;
  const hidden = top && open && things.length > 0 ? hiddenOnTop(f, space, room) : null;
  const names = [said, ...standing.map((o) => o.name)].filter(Boolean).join(", ");
  const id = `label-${f.id}-${space.key}`;
  return (
    <li data-testid="storage-space" data-space={space.key}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[44px] w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-panel/60">
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-ink">{space.name}</span>
          <span className={cx("block truncate text-[12px]", names ? "text-ink-soft" : "text-muted")}>{names || (top ? "Nothing yet" : "Empty")}</span>
        </span>
        <ChevronDown className={cx("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-2.5 bg-panel/50 px-2.5 pb-3 pt-1">
          <div>
            <FieldLabel htmlFor={id}>Label</FieldLabel>
            <LabelInput id={id} value={contentsOf(f, space.key).label ?? ""} placeholder={things.length ? said : "e.g. Winter jumpers"} disabled={disabled} onCommit={(label) => onChange({ label })} />
          </div>
          {things.length > 0 && (
            <ul className="space-y-1.5">
              {things.map((t, i) => (
                <Thing key={`${t.kind}-${i}`} thing={t} disabled={disabled} onChange={(n) => onChange({ things: things.map((o, j) => (j === i ? n : o)) })} onRemove={() => onChange({ things: things.filter((_, j) => j !== i) })} />
              ))}
            </ul>
          )}
          {standing.length > 0 && (
            <ul className="space-y-1.5">
              {standing.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => useUIStore.getState().select({ kind: "furniture", id: o.id })} className="flex min-h-[38px] w-full items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-left text-[12.5px] text-ink hover:border-line-strong">
                    <span className="min-w-0 flex-1 truncate">{o.name}</span>
                    <span className="text-[11.5px] text-muted">Select</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {disabled ? null : picking ? (
            <Picker
              room={room}
              f={f}
              space={space}
              onPickNew={(n) => {
                useProjectStore.getState().addFurniture(room.id, n.item, opened);
                setPicking(false);
              }}
              onPickMine={(o) => {
                const put = standOn(o, f, space, room);
                if (put) useProjectStore.getState().updateFurniture(room.id, o.id, put, opened);
                setPicking(false);
              }}
              onClose={() => setPicking(false)}
              onPick={(kind) => {
                onChange({ things: [...things, { kind }] });
                setPicking(false);
              }}
            />
          ) : things.length < MOST ? (
            <Button size="sm" onClick={() => setPicking(true)} data-testid="put-in">
              <Plus className="h-3.5 w-3.5" /> {top ? (names ? "Put something else on" : "Put something on top") : things.length ? "Put something else in" : "Put something in"}
            </Button>
          ) : (
            <p className="text-[11.5px] text-muted">That&apos;s as much as shows in one place. Take something out to swap it.</p>
          )}
          {hidden && <p className="text-[11.5px] text-muted">{hidden === "ceiling" ? "It's too close to the ceiling for things to show on top, so they are only listed here." : "What stands there takes up the whole top, so the rest is only listed here."}</p>}
          {!space.drawn && things.length > 0 && <p className="text-[11.5px] text-muted">This part doesn&apos;t open in 3D, so what&apos;s in it is only listed here.</p>}
        </div>
      )}
    </li>
  );
}

/** Fills the whole piece in one tap, with things that suit the room it is in. */
function FillForMe({ room, item: f }: { room: Room; item: FurniturePlacement }) {
  const update = useProjectStore((s) => s.updateFurniture);
  const [more, setMore] = React.useState(false);
  const [last, setLast] = React.useState<{ id: string; label: string } | null>(null);
  const { use, best, more: others } = fillChoices(room, f);
  const free = spacesToFill(f, room.furniture).length;
  const total = storageSpaces(f).length;
  const filled = hasAutoThings(f);
  const chip = (t: FillTheme, main: boolean) => (
    <button
      key={t.id}
      type="button"
      data-fill={t.id}
      disabled={!free}
      onClick={() => {
        setLast(t);
        update(room.id, f.id, { params: filledWith(f, room.furniture, t, Math.floor(Math.random() * 1e9)) });
      }}
      className={cx("min-h-[38px] rounded-full border px-3.5 text-[12.5px] disabled:opacity-50", main ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink hover:border-line-strong")}
    >
      {t.label}
    </button>
  );
  return (
    <div className="space-y-2 rounded-lg bg-panel p-3" data-testid="fill-for-me">
      <div>
        <p className="text-[13px] font-medium text-ink">Fill it for me</p>
        <p className="text-[11.5px] text-muted">
          {!free ? "Every part has your own things or labels in it already." : filled && last ? `Tap ${last.label} again for another arrangement.` : use ? `Things that suit your ${USE_NAMES[use]}.` : "Pick what to put in it."}
          {free > 0 && free < total && " What you put in yourself stays."}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {best.map((t, i) => chip(t, i === 0))}
        {more && others.map((t) => chip(t, false))}
      </div>
      <div className="flex flex-wrap gap-x-4">
        {others.length > 0 && (
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="min-h-[34px] text-[12.5px] text-ink underline underline-offset-2">
            {more ? "Fewer ideas" : "More ideas"}
          </button>
        )}
        {filled && (
          <button type="button" onClick={() => update(room.id, f.id, { params: withoutAuto(f) })} className="min-h-[34px] text-[12.5px] text-ink underline underline-offset-2">
            Empty it again
          </button>
        )}
      </div>
    </div>
  );
}

/** A TV in this cupboard: the one in the room, or a new one that fits. Nothing when there is a TV in it, or none would go in. */
function TvInHere({ room, item: f }: { room: Room; item: FurniturePlacement }) {
  const inside = room.furniture.some((o) => o.category === "tv" && onAShelf(o, f) && hasInside(f));
  if (inside) return null;
  const mine = room.furniture.find((o) => o.category === "tv" && !o.locked);
  const fresh = () => ({ ...placementFromPreset(FURNITURE_PRESETS.find((p) => p.id === "tv-55-stand")!, room) });
  const tv = mine ?? fresh();
  const fit = tvInside(tv, f, room.furniture);
  if (!fit) return null;
  const inches = fit.tv.params.screenInches;
  const put = () => {
    const { patch, cupboard } = putInside(tv, f, room);
    const also = cupboard && { id: f.id, patch: cupboard };
    const store = useProjectStore.getState();
    if (mine) store.updateFurniture(room.id, mine.id, patch, also);
    else store.addFurniture(room.id, { ...tv, ...patch, name: `${inches}" TV` }, also);
  };
  const notes = [mine && fit.smaller && `It becomes a ${inches}" one, the biggest that fits.`, fit.cupboard !== f && "The shelves in its way come out, and go back when it does."].filter(Boolean);
  return (
    <div data-testid="tv-in-here">
      <Button size="sm" onClick={put}>
        <Tv className="h-3.5 w-3.5" /> {mine ? "Put the TV in here" : `Add a ${inches}" TV in here`}
      </Button>
      {notes.length > 0 && <p className="mt-1 text-[11.5px] text-muted">{notes.join(" ")}</p>}
    </div>
  );
}

/** What is kept in a storage piece: a label for the whole of it, then each rail, shelf and drawer. */
export function StorageEditor({ room, item: f }: { room: Room; item: FurniturePlacement }) {
  // a piece locked in place can still be filled; a design someone else locked can't be changed
  const disabled = useDesignLock(room).locked;
  const at = useUIStore((s) => s.storageSpace);
  const setAt = useUIStore((s) => s.setStorageSpace);
  const update = useProjectStore((s) => s.updateFurniture);
  const spaces = storageSpaces(f);
  const left = strays(f);
  const open = !!f.params.doorsOpen;
  const opening = opens(f);
  const change = (space: StorageSpace | undefined, key: string, patch: Partial<SpaceContents>) => {
    const params = withContents(f, key, patch);
    // putting something behind a shut door opens it, so you see it go in
    const show = !!space?.drawn && !!patch.things?.length && canOpen(f) && !storageSpaces({ ...f, params }).find((s) => s.key === key)?.visible;
    update(room.id, f.id, { params: show ? { ...params, doorsOpen: true } : params });
  };
  return (
    <div className="space-y-3" data-testid="storage-editor">
      {!disabled && f.modelKind !== "manufacturer" && spaces.length > 0 && <FillForMe key={f.id} room={room} item={f} />}
      {canOpen(f) && (
        <Button size="sm" onClick={() => update(room.id, f.id, { params: { ...f.params, doorsOpen: !open } })}>
          {open ? <DoorClosed className="h-3.5 w-3.5" /> : <DoorOpen className="h-3.5 w-3.5" />} {open ? `Close the ${opening}` : `Open the ${opening}`}
        </Button>
      )}
      {!disabled && <TvInHere room={room} item={f} />}
      <div>
        <FieldLabel htmlFor={`label-${f.id}`}>Label for all of it</FieldLabel>
        <LabelInput id={`label-${f.id}`} value={contentsOf(f, WHOLE).label ?? ""} placeholder="e.g. Guest bedding" disabled={disabled} onCommit={(label) => change(undefined, WHOLE, { label })} />
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
        {spaces.map((s) => (
          <SpaceRow key={s.key} room={room} f={f} space={s} open={at === s.key} disabled={disabled} onToggle={() => setAt(at === s.key ? null : s.key)} onChange={(patch) => change(s, s.key, patch)} />
        ))}
      </ul>
      {left.length > 0 && (
        <div className="rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft" data-testid="storage-strays">
          <p className="mb-1">From parts this piece no longer has:</p>
          <ul className="space-y-1">
            {left.map((key) => (
              <li key={key} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-ink">{labelFor(f, key)}</span>
                {!disabled && (
                  <IconButton size="sm" label={`Remove ${labelFor(f, key)}`} onClick={() => change(undefined, key, { label: "", things: [] })}>
                    <X className="h-3.5 w-3.5" />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {f.category === "wardrobe" && f.modelKind !== "manufacturer" && !hasThings(f) && (
        <Switch label="Show example clothes" description="They make way as soon as you put something in." checked={f.params.filled !== false} disabled={disabled} onChange={(filled) => update(room.id, f.id, { params: { ...f.params, filled } })} />
      )}
    </div>
  );
}

/** Storage with a top to put things on says so. */
export const hasTop = (f: FurniturePlacement) => storageSpaces(f).some(isTop);
const insideTitle = (f: FurniturePlacement) => (hasTop(f) ? "What's in it and on top" : "What's inside");

/** Inspector section, for anything that things are kept in. */
export function StorageSection({ room, item }: { room: Room; item: FurniturePlacement }) {
  if (!storageSpaces(item).length) return null;
  return (
    <Section title={insideTitle(item)}>
      <StorageEditor room={room} item={item} />
    </Section>
  );
}

/** The "What's inside" panel is up for the selected piece: the measurements make way, so you can see things go in. */
export function useFillingStorage(room: Room): boolean {
  const id = useUIStore((s) => (s.storageOpen && s.selection?.kind === "furniture" ? s.selection.id : null));
  return React.useMemo(() => {
    const item = id ? room.furniture.find((f) => f.id === id) : undefined;
    return !!item && storageSpaces(item).length > 0;
  }, [id, room.furniture]);
}

/** The same as a panel over the 3D view, so on a phone you can watch things go in. */
export function StoragePanel({ room }: { room: Room }) {
  const open = useFillingStorage(room);
  const setOpen = useUIStore((s) => s.setStorageOpen);
  const selection = useUIStore((s) => s.selection);
  const item = selection?.kind === "furniture" ? room.furniture.find((f) => f.id === selection.id) : undefined;
  if (!open || !item) return null;
  return (
    <section
      aria-label={insideTitle(item)}
      data-testid="storage-panel"
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-30 flex max-h-[48%] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-float sm:inset-x-auto sm:bottom-16 sm:right-3 sm:max-h-[65%] sm:w-80"
    >
      <header className="flex items-center justify-between border-b border-line py-1.5 pl-3 pr-1.5">
        <h2 className="min-w-0 truncate text-[13px] font-semibold text-ink">{hasTop(item) ? "In and on" : "Inside"}: {item.name}</h2>
        <IconButton size="sm" label="Close what's inside" onClick={() => setOpen(false)}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <StorageEditor room={room} item={item} />
      </div>
    </section>
  );
}
