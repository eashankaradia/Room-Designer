"use client";

import * as React from "react";
import { ArrowLeft, Box, Check, ChevronDown, ExternalLink, Home, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Badge, Button, Dialog, IconButton, Select, Switch, TextInput, cx } from "@/components/ui";
import { inStarter } from "@/lib/designs";
import { placementFromProduct } from "@/lib/products/library";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/furniture/catalog";
import { formatPrice, modelKindOf, productMatches } from "@/lib/products/library";
import { OwnerTag, WhoseToggle, useHousehold } from "../household/Whose";
import type { FurnitureCategory, Product, Room } from "@/lib/types";
import { ProductThumb, imageRefs } from "./ProductImage";
import { DeleteProductDialog, ModelBadge, placeProduct } from "./ProductLibraryPanel";

type Sort = "newest" | "priceUp" | "priceDown" | "name" | "widthUp";
type Group = "type" | "retailer" | "room" | "none";
type PlacedFilter = "any" | "placed" | "unplaced";
type ModelFilter = "any" | "manufacturer" | "approx";
type OwnedFilter = "any" | "owned" | "notOwned";

const SORTS: Record<Sort, (a: Product, b: Product) => number> = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  priceUp: (a, b) => (a.price?.amount ?? Infinity) - (b.price?.amount ?? Infinity),
  priceDown: (a, b) => (b.price?.amount ?? -Infinity) - (a.price?.amount ?? -Infinity),
  name: (a, b) => a.name.localeCompare(b.name),
  widthUp: (a, b) => a.widthCm - b.widthCm,
};

/** Rooms (in any home) where each product is placed, in the design on screen or any saved design. */
function placements(rooms: Room[]) {
  const m = new Map<string, Set<string>>();
  for (const r of rooms) {
    const lists = [r.furniture, ...r.designs.filter((d) => d.id !== r.activeDesignId).map((d) => d.furniture)];
    for (const list of lists) for (const f of list) if (f.productId) m.set(f.productId, (m.get(f.productId) ?? new Set()).add(r.id));
  }
  return m;
}

/** The product library as a full page: bigger pictures, every detail, filters, sorting and grouping. */
export function ProductsPage() {
  const products = useProjectStore((s) => s.products);
  const rooms = useProjectStore((s) => s.rooms);
  const room = useActiveRoom();
  const ui = useUIStore.getState();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<FurnitureCategory | "all">("all");
  const [retailer, setRetailer] = React.useState("all");
  const [placed, setPlaced] = React.useState<PlacedFilter>("any");
  const [model, setModel] = React.useState<ModelFilter>("any");
  const [owned, setOwnedFilter] = React.useState<OwnedFilter>("any");
  const [maxPrice, setMaxPrice] = React.useState("");
  const [sort, setSort] = React.useState<Sort>("newest");
  const [group, setGroup] = React.useState<Group>("type");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<Product | null>(null);

  const where = React.useMemo(() => placements(rooms), [rooms]);
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? "Room";
  const retailers = [...new Set(products.map((p) => p.retailer).filter(Boolean))].sort();
  const usedTypes = CATEGORY_ORDER.filter((c) => products.some((p) => p.category === c));
  const limit = Number(maxPrice);
  const q = query.trim().toLowerCase();
  const household = useHousehold();
  const filtered = products
    .filter(
      (p) =>
        (category === "all" || p.category === category) &&
        (retailer === "all" || p.retailer === retailer) &&
        (placed === "any" || (placed === "placed") === where.has(p.id)) &&
        (owned === "any" || (owned === "owned") === !!p.owned) &&
        (model === "any" || (model === "manufacturer") === (modelKindOf(p) === "manufacturer")) &&
        (!maxPrice || !(limit > 0) || (p.price && p.price.amount <= limit)) &&
        household.show(household.ownerOf(p.id)) &&
        (productMatches(p, query) || (!!q && !!p.description?.toLowerCase().includes(q))),
    )
    .sort(SORTS[sort]);

  const groups = new Map<string, Product[]>();
  for (const p of filtered) {
    const keys =
      group === "type" ? [CATEGORY_META[p.category].plural]
      : group === "retailer" ? [p.retailer || "No shop"]
      : group === "room" ? (where.has(p.id) ? [...where.get(p.id)!].map(roomName) : ["Not placed yet"])
      : [""];
    for (const k of keys) groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const groupOrder = [...groups.keys()].sort((a, b) => (a === "Not placed yet" ? 1 : b === "Not placed yet" ? -1 : a.localeCompare(b)));
  const filtersOn = category !== "all" || retailer !== "all" || placed !== "any" || owned !== "any" || model !== "any" || !!maxPrice || !!q;
  const total = filtered.reduce((n, p) => n + (p.price?.amount ?? 0), 0);
  const currencies = new Set(filtered.filter((p) => p.price).map((p) => p.price!.currency));
  const open = products.find((p) => p.id === openId) ?? null;

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overflow-x-hidden bg-canvas" data-testid="products-page">
      <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-5 lg:px-10">
        <header className="flex flex-wrap items-center gap-3">
          <IconButton label="Back to the room" onClick={() => ui.setPage("editor")}>
            <ArrowLeft className="h-4 w-4" />
          </IconButton>
          <h1 className="min-w-0 flex-1 font-display text-[28px] font-medium tracking-tight text-ink">Your products</h1>
          <Button variant="primary" onClick={() => ui.setProductDialog({ mode: "new" })}>
            <Plus className="h-4 w-4" /> Add product
          </Button>
        </header>
        <p className="mt-1 text-[13px] text-muted">
          {filtered.length} of {products.length} products
          {currencies.size === 1 && total > 0 && ` · ${formatPrice({ amount: total, currency: [...currencies][0] })} together`}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-3 xl:grid-cols-7">
          <div className="relative col-span-2 sm:col-span-3 xl:col-span-7">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <TextInput aria-label="Search the library" placeholder="Name, shop, colour, material…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8" />
          </div>
          <Select<FurnitureCategory | "all"> ariaLabel="Type" value={category} onChange={setCategory} options={[{ value: "all", label: "All types" }, ...usedTypes.map((c) => ({ value: c, label: CATEGORY_META[c].plural }))]} />
          <Select ariaLabel="Shop" value={retailer} onChange={setRetailer} options={[{ value: "all", label: "All shops" }, ...retailers.map((r) => ({ value: r, label: r }))]} />
          <Select<PlacedFilter> ariaLabel="Placed" value={placed} onChange={setPlaced} options={[{ value: "any", label: "Placed or not" }, { value: "placed", label: "In a room" }, { value: "unplaced", label: "Not placed yet" }]} />
          <Select<OwnedFilter> ariaLabel="Owned" value={owned} onChange={setOwnedFilter} options={[{ value: "any", label: "Owned or not" }, { value: "owned", label: "I own it" }, { value: "notOwned", label: "Not bought yet" }]} />
          <Select<ModelFilter> ariaLabel="3D model" value={model} onChange={setModel} options={[{ value: "any", label: "Any 3D model" }, { value: "manufacturer", label: "Manufacturer 3D file" }, { value: "approx", label: "Approximate model" }]} />
          <TextInput aria-label="Maximum price" placeholder="Max price" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value.replace(/[^\d.]/g, ""))} />
          <Select<Sort> ariaLabel="Sort" value={sort} onChange={setSort} options={[{ value: "newest", label: "Newest first" }, { value: "priceUp", label: "Price, low to high" }, { value: "priceDown", label: "Price, high to low" }, { value: "name", label: "Name" }, { value: "widthUp", label: "Narrowest first" }]} />
        </div>
        {products.length > 0 && <OwnedPicker products={products} room={room} />}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <WhoseToggle className="mr-2" />
          <span className="text-[12px] text-muted">Group by</span>
          {(["type", "retailer", "room", "none"] as Group[]).map((g) => (
            <button key={g} onClick={() => setGroup(g)} aria-pressed={group === g} className={cx("h-7 rounded-full border px-3 text-[12px] font-medium", group === g ? "border-ink bg-ink text-canvas" : "border-line text-ink-soft hover:border-line-strong")}>
              {{ type: "Type", retailer: "Shop", room: "Room", none: "Nothing" }[g]}
            </button>
          ))}
          {filtersOn && (
            <Button size="sm" variant="ghost" onClick={() => { setQuery(""); setCategory("all"); setRetailer("all"); setPlaced("any"); setOwnedFilter("any"); setModel("any"); setMaxPrice(""); }}>
              Clear filters
            </Button>
          )}
        </div>

        {products.length === 0 ? (
          <p className="mt-10 text-center text-[13px] text-muted">No products yet. Add one from a shop link, or enter its details by hand.</p>
        ) : filtered.length === 0 ? (
          <p className="mt-10 text-center text-[13px] text-muted">Nothing matches these filters.</p>
        ) : (
          groupOrder.map((g) => (
            <section key={g} className="mt-6">
              {g && (
                <h2 className="label-caps mb-2">
                  {g} <span className="text-muted">({groups.get(g)!.length})</span>
                </h2>
              )}
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {groups.get(g)!.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <button onClick={() => setOpenId(p.id)} aria-label={`Details of ${p.name}`} data-testid="product-tile" className="block w-full overflow-hidden rounded-xl border border-line bg-surface text-left transition-colors hover:border-accent">
                      <ProductThumb product={p} className="aspect-square w-full rounded-none" />
                      <div className="space-y-0.5 p-2.5">
                        <p className="line-clamp-2 break-words text-[13px] font-medium leading-snug text-ink">{p.name}</p>
                        <p className="truncate text-[12px] text-muted">
                          {p.retailer}
                          {p.price && <span className="text-ink-soft"> · {formatPrice(p.price)}</span>}
                        </p>
                        <p className="text-[11.5px] tabular-nums text-muted">
                          {p.widthCm} × {p.depthCm} × {p.heightCm} cm
                        </p>
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          {p.owned && <Badge tone="accent">Owned</Badge>}
                          <ModelBadge product={p} />
                          <OwnerTag owner={household.ownerOf(p.id)} />
                          {where.has(p.id) && <span className="max-w-full truncate"><Badge>{[...where.get(p.id)!].map(roomName).join(", ")}</Badge></span>}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {open && (
        <ProductDetail
          product={open}
          rooms={[...(where.get(open.id) ?? [])].map(roomName)}
          room={room}
          onClose={() => setOpenId(null)}
          onDelete={() => setConfirm(open)}
        />
      )}
      <DeleteProductDialog product={confirm} uses={confirm ? where.get(confirm.id)?.size ?? 0 : 0} onClose={() => { if (confirm?.id === openId) setOpenId(null); setConfirm(null); }} />
    </div>
  );
}

function ProductDetail({ product: p, rooms, room, onClose, onDelete }: { product: Product; rooms: string[]; room: Room | null; onClose: () => void; onDelete: () => void }) {
  const refs = imageRefs(p);
  const [shown, setShown] = React.useState(0);
  const ui = useUIStore.getState();
  const fromPage = p.source.kind === "imported" ? p.source.fieldsFromPage : [];
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title={p.name} description={[p.brand, p.retailer].filter(Boolean).join(" · ")} width="max-w-3xl">
      <div className="grid gap-5 md:grid-cols-[1.1fr_1fr]">
        <div>
          <ProductThumb product={p} imageRef={refs[shown]} className="aspect-square w-full border border-line" />
          {refs.length > 1 && (
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {refs.slice(0, 10).map((r, i) => (
                <button key={r.ref} onClick={() => setShown(i)} aria-label={`Picture ${i + 1}`} className={cx("rounded-md border-2", i === shown ? "border-accent" : "border-transparent")}>
                  <ProductThumb product={p} imageRef={r} className="aspect-square w-full" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-3 text-[13px]">
          {p.price && <p className="font-display text-[24px] font-medium text-ink">{formatPrice(p.price)}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Type</dt>
            <dd>{CATEGORY_META[p.category].label}</dd>
            <dt className="text-muted">Size</dt>
            <dd className="tabular-nums">W {p.widthCm} × D {p.depthCm} × H {p.heightCm} cm</dd>
            {p.colours.length > 0 && (<><dt className="text-muted">Colours</dt><dd>{p.colours.join(", ")}</dd></>)}
            {p.materials.length > 0 && (<><dt className="text-muted">Materials</dt><dd>{p.materials.join(", ")}</dd></>)}
            <dt className="text-muted">3D model</dt>
            <dd>{modelKindOf(p) === "manufacturer" ? "Manufacturer's 3D file" : "Approximate model from its dimensions"}</dd>
            <dt className="text-muted">In rooms</dt>
            <dd>{rooms.length ? rooms.join(", ") : "Not placed yet"}</dd>
            <dt className="text-muted">Details from</dt>
            <dd>{p.source.kind === "manual" ? "Entered by you" : fromPage.length ? `The shop's page (${fromPage.join(", ")})` : "Entered by you"}</dd>
          </dl>
          <Switch label="I own this" description="Kept in your starter room wherever you place it" checked={!!p.owned} onChange={(v) => useProjectStore.getState().setProductOwned(p.id, v)} />
          {p.description && <p className="max-h-32 overflow-y-auto whitespace-pre-line text-[12.5px] text-ink-soft">{p.description}</p>}
          {p.notes && <p className="rounded-lg bg-panel px-3 py-2 text-[12.5px] text-ink-soft">{p.notes}</p>}
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <Button
              variant="primary"
              size="sm"
              disabled={!room}
              onClick={() => {
                if (!room) return;
                placeProduct(p, room);
                onClose();
                ui.setPage("editor");
              }}
            >
              <Box className="h-3.5 w-3.5" /> {room ? `Place in ${room.name}` : "Open a room to place it"}
            </Button>
            <Button size="sm" onClick={() => ui.setProductDialog({ mode: "edit", id: p.id })}>
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
            {p.url && (
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[12.5px] font-medium text-ink hover:bg-panel">
                <ExternalLink className="h-3.5 w-3.5" /> Open on {p.retailer || "the shop"}
              </a>
            )}
            <Button size="sm" variant="danger" onClick={onDelete}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** Tick what you've bought. Owned products are kept in the starter room of every room they're in. */
function OwnedPicker({ products, room }: { products: Product[]; room: Room | null }) {
  const setProductOwned = useProjectStore((s) => s.setProductOwned);
  const addToStarter = useProjectStore((s) => s.addToStarter);
  const [open, setOpen] = React.useState(() => !products.some((p) => p.owned));
  const count = products.filter((p) => p.owned).length;
  const sorted = [...products].sort((a, b) => Number(!!b.owned) - Number(!!a.owned) || CATEGORY_META[a.category].label.localeCompare(CATEGORY_META[b.category].label) || a.name.localeCompare(b.name));
  return (
    <section className="mt-3 rounded-xl border border-line bg-surface" data-testid="owned-picker">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
        <Home className="h-4 w-4 shrink-0 text-ink-soft" />
        <span className="min-w-0 flex-1 text-[13.5px] font-medium text-ink">What I own</span>
        <span className="text-[12px] text-muted">{count} of {products.length} ticked</span>
        <ChevronDown className={cx("h-4 w-4 shrink-0 text-muted transition-transform", !open && "-rotate-90")} />
      </button>
      {open && (
        <div className="border-t border-line px-3 pb-3 pt-2">
          <p className="mb-2 text-[12px] text-muted">
            Tick the things you&apos;ve bought. They&apos;re kept in the starter room of each room they&apos;re placed in{room ? `, and you can put one straight into ${room.name}'s starter room here` : ""}.
          </p>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((p) => {
              const missing = !!(p.owned && room && !inStarter(room, p.id));
              return (
                <li key={p.id} className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-panel">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--color-accent,#8a6a4c)]" checked={!!p.owned} onChange={(e) => setProductOwned(p.id, e.target.checked)} aria-label={`I own ${p.name}`} />
                    <ProductThumb product={p} className="h-8 w-8 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-ink">{p.name}</span>
                      <span className="block truncate text-[11px] text-muted">{CATEGORY_META[p.category].label}{p.retailer ? ` · ${p.retailer}` : ""}</span>
                    </span>
                  </label>
                  {missing && room && (
                    <Button size="sm" onClick={() => addToStarter(room.id, placementFromProduct(p, room))} title={`Put it in ${room.name}'s starter room`}>
                      <Plus className="h-3.5 w-3.5" /> {room.name}
                    </Button>
                  )}
                  {p.owned && room && !missing && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-label={`In ${room.name}'s starter room`} />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
