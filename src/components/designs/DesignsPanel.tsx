"use client";

import * as React from "react";
import { ChevronDown, Copy, GitCompare, LayoutGrid, Lock, LockOpen, NotebookPen, PackageCheck, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Badge, Button, Dialog, IconButton, TextInput, Tooltip, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useFold } from "@/lib/store/foldStore";
import { baseDesign, designContent, lockedForMe, roomInDesign, unownedInStarter } from "@/lib/designs";
import { isGarden } from "@/lib/garden/boundaries";
import { SURFACE_NAMES, gardenCost } from "@/lib/garden/quantities";
import { costText, useGardenQuantities } from "../garden/SizesAndCosts";
import { GardenStylesButton } from "../garden/GardenStyles";
import { RoomPlanFit } from "../house/HouseView";
import { footprintParts } from "@/lib/geometry/furniture";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import type { DesignContent, Product, Room, RoomDesign } from "@/lib/types";
import { isBuyable, shoppingList, shoppingTotal } from "@/lib/shopping";
import { ShoppingListButton } from "../shopping/ShoppingListDialog";
import { designOwners } from "@/lib/cloud/household";
import { DesignOwnerFilter, DesignOwners, DesignOwnerTags, useDesignOwnerFilter, useHousehold } from "../household/Whose";

/** Pieces, how many are new, and what the new ones cost (where the product's price is known). New means on the shopping list. */
export function designSummary(room: Room, designId: string, products: Product[]) {
  const furniture = designContent(room, designId)?.furniture ?? [];
  const pieces = furniture.filter((f) => f.category !== "lighting" || f.params.lamp === "floor" || f.params.lamp === "table");
  const lines = shoppingList(room, designId, products);
  const { totals, priced } = shoppingTotal(lines);
  const fresh = lines.reduce((n, l) => n + l.ids.length, 0);
  return { pieces: pieces.length, owned: furniture.filter(isBuyable).length - fresh, fresh, totals, priced };
}

/** What new pieces cost, as text: "£1,240", or "£1,240 + €90". */
export const moneyAll = (totals: Array<{ amount: number; currency: string }>) => totals.map((t) => money(t.amount, t.currency)).join(" + ");

export const money = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount)}`;
  }
};

/** A small measured plan of one design: the room and every piece's real footprint. */
export function DesignThumb({ room, content, className }: { room: Room; content: DesignContent; className?: string }) {
  const t = room.wallThicknessCm;
  const items = [...content.furniture].sort((a, b) => Number(!CATEGORY_META[a.category].underlay) - Number(!CATEGORY_META[b.category].underlay));
  return (
    <svg viewBox={`${-t} ${-t} ${room.lengthCm + 2 * t} ${room.widthCm + 2 * t}`} className={cx("block w-full", className)} role="img" aria-label="Plan of this design">
      <rect x={-t} y={-t} width={room.lengthCm + 2 * t} height={room.widthCm + 2 * t} fill="#5b524a" />
      <rect x={0} y={0} width={room.lengthCm} height={room.widthCm} fill="#efe8dc" />
      {items.map((f) =>
        footprintParts(f).map((poly, i) => (
          <polygon
            key={`${f.id}-${i}`}
            points={poly.map((p) => `${p.x},${p.z}`).join(" ")}
            fill={f.color}
            fillOpacity={CATEGORY_META[f.category].underlay ? 0.45 : 0.9}
            stroke={f.owned ? "#2f2a25" : "#8c7a68"}
            strokeWidth={f.owned ? 3 : 1.5}
            strokeDasharray={f.owned ? undefined : "6 4"}
          />
        )),
      )}
    </svg>
  );
}

export function DesignsPanel() {
  const room = useActiveRoom();
  const products = useProjectStore((s) => s.products);
  const { addDesign, switchDesign, renameDesign, deleteDesign, setStarterDesign, addOwnedFromStarter, describeDesign, markStarterOwned, moveUnownedToNewDesign, setDesignLock } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [describing, setDescribing] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<RoomDesign | null>(null);
  const [comparing, setComparing] = React.useState(false);
  const household = useHousehold();
  const owner = useDesignOwnerFilter();
  const ownedFold = useFold("designs:owned");
  if (!room) return <p className="p-4 text-[12.5px] text-muted">Create a room first.</p>;

  const starter = baseDesign(room);
  const me = household.me;
  // someone else's lock on the starter keeps it the starter
  const starterLocked = lockedForMe(starter, me);
  const onStarter = starter?.id === room.activeDesignId;
  const have = new Set(room.furniture.map((f) => f.id));
  const unowned = unownedInStarter(room);
  const ownedItems = (onStarter ? room.furniture : starter?.furniture ?? []).filter((f) => f.owned);
  const missingOwned = onStarter ? 0 : (starter?.furniture ?? []).filter((f) => f.owned && !have.has(f.id)).length;
  const roomOwner = household.ownerOf(room.id);
  // The starter room and the design you're in always show; the filter hides other people's ideas.
  const listed = room.designs.filter((d) => d.isBase || d.id === room.activeDesignId || owner === null || designOwners(d, roomOwner).includes(owner));
  const hidden = room.designs.length - listed.length;
  const switchTo = (id: string) => {
    select(null);
    switchDesign(room.id, id);
  };

  return (
    <div className="p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="label-caps">Designs of {room.name}</h2>
        <span className="flex items-center gap-1">
          <Badge>{room.designs.length}</Badge>
          <IconButton size="sm" label="See them all together" onClick={() => useUIStore.getState().openDesigns(room.id)}>
            <LayoutGrid className="h-4 w-4" />
          </IconButton>
        </span>
      </div>
      <p className="mb-3 text-[12px] leading-relaxed text-muted">
        The <strong className="font-medium text-ink-soft">starter room</strong> is your room with the things you own. Every design shares its walls, doors and windows.
      </p>

      <div className="mb-4 grid grid-cols-2 gap-1.5">
        <Button size="sm" onClick={() => { select(null); addDesign(room.id, "", "starter"); }}>
          <Plus className="h-3.5 w-3.5" /> From starter
        </Button>
        <Button size="sm" onClick={() => { select(null); addDesign(room.id, `${room.designs.find((d) => d.id === room.activeDesignId)?.name ?? "Design"} copy`, "current"); }}>
          <Copy className="h-3.5 w-3.5" /> Copy this one
        </Button>
        {isGarden(room) && <GardenStylesButton room={room} className="col-span-2" />}
      </div>

      <div className="mb-3 rounded-xl border border-line bg-panel/50 p-3" data-testid="owned-list">
        <button type="button" onClick={ownedFold.toggle} aria-expanded={!ownedFold.folded} className="group -m-3 flex w-[calc(100%+1.5rem)] items-center gap-1.5 rounded-xl p-3 text-left">
          <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform group-hover:text-ink", ownedFold.folded && "-rotate-90")} />
          <span className="min-w-0 flex-1 text-[12px] font-semibold text-ink">You own</span>
          {ownedItems.length > 0 && <span className="text-[12px] tabular-nums text-muted">{ownedItems.length}</span>}
        </button>
        {ownedFold.folded ? null : ownedItems.length === 0 ? (
          <p className="mt-1 text-[12px] text-muted">Nothing yet.</p>
        ) : (
          <ul className="mt-1 space-y-0.5 text-[12px] text-ink-soft">
            {ownedItems.map((f) => (
              <li key={f.id} className="truncate">
                {CATEGORY_META[f.category].label}
                {f.productId && <span className="text-muted"> · {f.name}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {unowned.length > 0 && (
        <div className="mb-3 rounded-xl border border-warn/40 bg-warn/10 p-3" data-testid="starter-unowned">
          <p className="text-[12px] text-ink-soft">
            Not marked as owned: {unowned.slice(0, 4).map((f) => CATEGORY_META[f.category].label.toLowerCase()).join(", ")}
            {unowned.length > 4 && ` and ${unowned.length - 4} more`}.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => { select(null); moveUnownedToNewDesign(room.id, ""); }}>
              Move them to a new design
            </Button>
            <Button size="sm" onClick={() => markStarterOwned(room.id)}>
              I own them
            </Button>
          </div>
        </div>
      )}
      <DesignOwnerFilter className="mb-2" />
      <ul className="space-y-2">
        {listed.map((d) => {
          const active = d.id === room.activeDesignId;
          const theirs = lockedForMe(d, me);
          const content = designContent(room, d.id)!;
          const sum = designSummary(room, d.id, products);
          return (
            <li key={d.id}>
              <div className={cx("group rounded-xl border p-2 transition-colors", active ? "border-accent bg-accent-soft/40 ring-2 ring-accent/15" : "border-line hover:border-line-strong")}>
                <div className="flex gap-2.5">
                  <button className="w-[72px] shrink-0 overflow-hidden rounded-md" onClick={() => switchTo(d.id)} aria-label={`Open ${d.name}`}>
                    <DesignThumb room={room} content={content} />
                  </button>
                  <div className="min-w-0 flex-1">
                    {editing === d.id ? (
                      <TextInput
                        autoFocus
                        defaultValue={d.name}
                        aria-label="Design name"
                        onBlur={(e) => {
                          renameDesign(room.id, d.id, e.target.value);
                          setEditing(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          if (e.key === "Escape") setEditing(null);
                        }}
                      />
                    ) : (
                      // the picture beside it is the button; this is the same tap for a finger
                      <div className="cursor-pointer" onClick={() => switchTo(d.id)}>
                        <span className="flex min-h-7 items-center gap-1.5">
                          <span className="line-clamp-2 min-w-0 break-words leading-snug text-[13px] font-medium text-ink">{d.name}</span>
                          <span className="flex max-w-[55%] shrink-0" onClick={(e) => e.stopPropagation()}>
                            <DesignOwners room={room} design={d} />
                          </span>
                        </span>
                        {(d.isBase || d.lockedBy) && (
                          <span className="my-0.5 flex items-center gap-1.5">
                            {d.isBase && <Badge tone="accent">Starter</Badge>}
                            {d.lockedBy && (
                              <Tooltip content={theirs ? `${household.nameOf(d.lockedBy)} locked it. Copy it to make changes.` : "Locked: only you can change it"}>
                                <Lock className="h-3.5 w-3.5 shrink-0 text-accent" aria-label={theirs ? `Locked by ${household.nameOf(d.lockedBy)}` : "Locked by you"} data-testid="design-locked" />
                              </Tooltip>
                            )}
                          </span>
                        )}
                        <span className="block text-[11.5px] text-muted">
                          {sum.pieces} {sum.pieces === 1 ? "piece" : "pieces"}
                          {sum.owned > 0 && ` · ${sum.owned} owned`}
                          {!d.isBase && sum.fresh > 0 && ` · ${sum.fresh} new`}
                        </span>
                        {d.description && <span className="mt-0.5 line-clamp-2 block text-[11.5px] italic text-ink-soft">{d.description}</span>}
                        {!d.isBase && sum.totals.length > 0 && (
                          <span className="block text-[11.5px] text-ink-soft">
                            New pieces {moneyAll(sum.totals)}
                            {sum.priced < sum.fresh && <span className="text-muted"> ({sum.priced} of {sum.fresh} priced)</span>}
                          </span>
                        )}
                      </div>
                    )}
                    {sum.fresh > 0 && <ShoppingListButton roomId={room.id} designId={d.id} />}
                    <div className="mt-1 flex opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                      {theirs ? (
                        <Button
                          size="sm"
                          data-testid="copy-design"
                          onClick={() => {
                            select(null);
                            if (!active) switchDesign(room.id, d.id);
                            addDesign(room.id, `${d.name} copy`, "current");
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" /> Make my copy
                        </Button>
                      ) : (
                        <>
                          <IconButton size="sm" label="Rename design" onClick={() => setEditing(d.id)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton size="sm" label={d.description ? "Edit description" : "Add a description"} onClick={() => setDescribing(d.id)}>
                            <NotebookPen className="h-3.5 w-3.5" />
                          </IconButton>
                          {!d.isBase && !starterLocked && (
                            <IconButton size="sm" label="Make this the starter room" onClick={() => setStarterDesign(room.id, d.id)}>
                              <Star className="h-3.5 w-3.5" />
                            </IconButton>
                          )}
                          {me && (
                            <IconButton
                              size="sm"
                              label={d.lockedBy ? "Unlock, so others can change it" : "Lock, so only you can change it"}
                              active={!!d.lockedBy}
                              onClick={() => setDesignLock(room.id, d.id, !d.lockedBy)}
                              data-testid="lock-design"
                            >
                              {d.lockedBy ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                            </IconButton>
                          )}
                          {!d.isBase && !d.lockedBy && (
                            <IconButton size="sm" label="Delete design" onClick={() => setConfirmDelete(d)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </IconButton>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {describing === d.id && (
                  <textarea
                    autoFocus
                    aria-label="Design description"
                    defaultValue={d.description ?? ""}
                    rows={3}
                    placeholder="What is this design trying? e.g. Corner sofa facing the window, green walls, budget £2,000"
                    onBlur={(e) => {
                      describeDesign(room.id, d.id, e.target.value);
                      setDescribing(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setDescribing(null);
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.target as HTMLTextAreaElement).blur();
                    }}
                    className="mt-2 w-full rounded-lg border border-line bg-surface px-2.5 py-2 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && <p className="mt-2 text-[11.5px] text-muted">{hidden} {hidden === 1 ? "design" : "designs"} hidden. Switch to Everyone to see {hidden === 1 ? "it" : "them"}.</p>}

      {missingOwned > 0 && (
        <div className="mt-3 rounded-xl border border-line bg-panel/60 p-3">
          <p className="text-[12px] text-ink-soft">
            {missingOwned === 1 ? "1 thing you own isn't" : `${missingOwned} things you own aren't`} in this design.
          </p>
          <Button size="sm" className="mt-2" onClick={() => addOwnedFromStarter(room.id)}>
            <PackageCheck className="h-3.5 w-3.5" /> Bring them in
          </Button>
        </div>
      )}

      <div className="mt-4 space-y-2">
        <Button className="w-full" disabled={room.designs.length < 2} onClick={() => setComparing(true)}>
          <GitCompare className="h-4 w-4" /> Compare designs
        </Button>
        <p className="text-[11.5px] leading-relaxed text-muted">
          Bought something from another design? Tick <em>I already own this</em> on it.
        </p>
      </div>

      <Dialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)} title="Delete design?" width="max-w-sm">
        <p className="text-[13px] text-ink-soft">This deletes &ldquo;{confirmDelete?.name}&rdquo; and its furniture layout. The room&apos;s architecture and other designs aren&apos;t affected. You can undo straight after with Ctrl+Z.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirmDelete(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (confirmDelete) deleteDesign(room.id, confirmDelete.id);
              setConfirmDelete(null);
            }}
          >
            Delete design
          </Button>
        </div>
      </Dialog>
      <CompareDesignsDialog open={comparing} onOpenChange={setComparing} room={room} />
    </div>
  );
}

/** Two or three designs side by side: plan, what's in each, and what the new pieces cost. */
export function CompareDesignsDialog({ open, onOpenChange, room }: { open: boolean; onOpenChange: (v: boolean) => void; room: Room }) {
  const products = useProjectStore((s) => s.products);
  const switchDesign = useProjectStore((s) => s.switchDesign);
  const [picked, setPicked] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (open) setPicked(room.designs.slice(0, 3).map((d) => d.id));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-3)));
  const shown = room.designs.filter((d) => picked.includes(d.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Compare designs of ${room.name}`} description={isGarden(room) ? "Side by side: the ground by area, and what each would cost." : "Solid outlines are pieces you own; dashed ones are new."} width="max-w-5xl">
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Designs to compare">
        {room.designs.map((d) => (
          <button
            key={d.id}
            aria-pressed={picked.includes(d.id)}
            onClick={() => toggle(d.id)}
            className={cx("rounded-full border px-3 py-1 text-[12px]", picked.includes(d.id) ? "border-accent bg-accent-soft/60 text-ink" : "border-line text-ink-soft hover:border-line-strong")}
          >
            {d.name}
          </button>
        ))}
      </div>
      <div className={cx("grid gap-3", shown.length >= 3 ? "md:grid-cols-3" : shown.length === 2 ? "md:grid-cols-2" : "")}>
        {shown.map((d) => {
          const c = designContent(room, d.id)!;
          const sum = designSummary(room, d.id, products);
          const names = c.furniture.filter((f) => f.category !== "lighting").map((f) => f.name);
          return (
            <div key={d.id} className="rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center gap-1.5">
                <span className="truncate text-[13.5px] font-medium text-ink">{d.name}</span>
                <DesignOwnerTags room={room} design={d} className="shrink-0" />
                {d.isBase && <Badge tone="accent">Starter</Badge>}
              </div>
              {d.description && <p className="mb-2 text-[12px] italic text-ink-soft">{d.description}</p>}
              {isGarden(room) ? <RoomPlanFit room={roomInDesign(room, d.id)} className="aspect-[4/3] w-full rounded-md" /> : <DesignThumb room={room} content={c} className="rounded-md" />}
              {!isGarden(room) && <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[12px]">
                <dt className="text-muted">Pieces</dt>
                <dd className="text-right tabular-nums">{sum.pieces}</dd>
                <dt className="text-muted">Already owned</dt>
                <dd className="text-right tabular-nums">{sum.owned}</dd>
                <dt className="text-muted">New</dt>
                <dd className="text-right tabular-nums">{sum.fresh}</dd>
                {sum.totals.length > 0 && (
                  <>
                    <dt className="text-muted">New pieces cost</dt>
                    <dd className="text-right tabular-nums">
                      {moneyAll(sum.totals)}
                      {sum.priced < sum.fresh && <Tooltip content={`${sum.fresh - sum.priced} new pieces have no price`}><span className="text-muted"> *</span></Tooltip>}
                    </dd>
                  </>
                )}
              </dl>}
              {isGarden(room) && <GardenCompare room={room} designId={d.id} />}
              <p className="mt-2 line-clamp-3 text-[11.5px] text-muted">{names.join(" · ") || "No furniture yet"}</p>
              <Button
                size="sm"
                className="mt-2 w-full"
                disabled={d.id === room.activeDesignId}
                onClick={() => {
                  switchDesign(room.id, d.id);
                  onOpenChange(false);
                }}
              >
                {d.id === room.activeDesignId ? "On screen" : "Open this design"}
              </Button>
            </div>
          );
        })}
      </div>
      {shown.length === 0 && <p className="text-[12.5px] text-muted">Pick up to three designs above.</p>}
    </Dialog>
  );
}

/** A garden design's ground by area and its estimated cost, to read across. */
function GardenCompare({ room, designId }: { room: Room; designId: string }) {
  const { sizes, lines } = useGardenQuantities(room, designId);
  const cost = gardenCost(lines, room.prices);
  const total = costText(cost);
  return (
    <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 border-t border-line/60 pt-2 text-[12px]" data-testid="garden-compare">
      {sizes.byKind.map((k) => (
        <React.Fragment key={k.kind}>
          <dt className="text-muted">{SURFACE_NAMES[k.kind]}</dt>
          <dd className="text-right tabular-nums">{k.m2.toFixed(1)} m²</dd>
        </React.Fragment>
      ))}
      <dt className="text-muted">Estimated cost</dt>
      <dd className="text-right tabular-nums">{total ? `${total}${cost.unpriced ? " so far" : ""}` : "No prices yet"}</dd>
    </dl>
  );
}
