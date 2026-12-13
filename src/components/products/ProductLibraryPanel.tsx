"use client";

import * as React from "react";
import { Box, ExternalLink, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Badge, Button, Dialog, IconButton, TextInput, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/furniture/catalog";
import { formatPrice, modelKindOf, placementFromProduct } from "@/lib/products/library";
import type { FurnitureCategory, Product } from "@/lib/types";
import { ProductThumb } from "./ProductImage";

export function ModelBadge({ product }: { product: Product }) {
  const kind = modelKindOf(product);
  if (kind === "manufacturer") return <Badge tone="accent"><span className="whitespace-nowrap">3D file</span></Badge>;
  return <Badge><span className="whitespace-nowrap">{kind === "image" ? "Approx. + photo" : "Approximate"}</span></Badge>;
}

/** The product library: every imported or manually added product, usable in any room. */
export function ProductLibraryPanel() {
  const products = useProjectStore((s) => s.products);
  const rooms = useProjectStore((s) => s.rooms);
  const room = useActiveRoom();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<FurnitureCategory | "all">("all");
  const [confirm, setConfirm] = React.useState<Product | null>(null);
  const open = useUIStore((s) => s.setProductDialog);

  const uses = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rooms) for (const f of r.furniture) if (f.productId) m.set(f.productId, (m.get(f.productId) ?? 0) + 1);
    return m;
  }, [rooms]);
  const q = query.trim().toLowerCase();
  const filtered = products.filter(
    (p) =>
      (category === "all" || p.category === category) &&
      (!q || [p.name, p.retailer, p.brand, CATEGORY_META[p.category].label, ...p.colours, ...p.materials, p.notes].some((t) => t?.toLowerCase().includes(q))),
  );
  const used = CATEGORY_ORDER.filter((c) => products.some((p) => p.category === c));

  const place = (p: Product) => {
    if (!room) return;
    const item = placementFromProduct(p, room);
    useProjectStore.getState().addFurniture(room.id, item);
    const ui = useUIStore.getState();
    ui.setShowFurniture(true);
    ui.setGizmo("move");
    ui.select({ kind: "furniture", id: item.id });
  };

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">Product library</h2>
        <Badge>{products.length}</Badge>
      </div>
      <Button variant="primary" className="mb-3 w-full" onClick={() => open({ mode: "new" })}>
        <Plus className="h-4 w-4" /> Add product
      </Button>
      {products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">
          <p className="mb-1 font-medium text-ink-soft">No products yet</p>
          Paste a link from John Lewis, IKEA, Dunelm or any other shop. Products you add here can be placed in any room.
        </div>
      ) : (
        <>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <TextInput aria-label="Search products" placeholder="Search name, retailer, colour…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8" />
          </div>
          {used.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1">
              {(["all", ...used] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  aria-pressed={category === c}
                  className={cx("h-6 rounded-full border px-2 text-[11px] font-medium transition-colors", category === c ? "border-ink bg-ink text-canvas" : "border-line text-ink-soft hover:border-line-strong")}
                >
                  {c === "all" ? "All" : CATEGORY_META[c].plural}
                </button>
              ))}
            </div>
          )}
          {filtered.length === 0 && <p className="py-6 text-center text-[12.5px] text-muted">Nothing matches.</p>}
          <ul className="space-y-2">
            {filtered.map((p) => (
              <li key={p.id} className="rounded-xl border border-line bg-surface p-2" data-testid="product-card">
                <div className="flex gap-2.5">
                  <ProductThumb product={p} className="h-16 w-16 shrink-0 border border-line" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[12.5px] font-medium leading-snug text-ink">{p.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {p.retailer}
                      {p.price && <span className="text-ink-soft"> · {formatPrice(p.price)}</span>}
                    </p>
                    <p className="text-[11px] tabular-nums text-muted">
                      {p.widthCm} × {p.depthCm} × {p.heightCm} cm
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <ModelBadge product={p} />
                      {uses.get(p.id) ? <span className="whitespace-nowrap text-[10.5px] text-muted">Placed {uses.get(p.id)}×</span> : null}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-end gap-1 border-t border-line pt-2">
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open on ${p.retailer}`} title={`Open on ${p.retailer}`} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-soft hover:bg-panel hover:text-ink">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <IconButton size="sm" label="Edit product" onClick={() => open({ mode: "edit", id: p.id })}>
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton size="sm" label="Delete product" onClick={() => setConfirm(p)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                  <Button size="sm" disabled={!room} onClick={() => place(p)} title={room ? `Place in ${room.name}` : "Create a room first"}>
                    <Box className="h-3.5 w-3.5" /> Place
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <Dialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)} title="Delete product?" description={confirm ? `“${confirm.name}” will be removed from the library.` : undefined}>
        {confirm && (
          <>
            <p className="text-[13px] text-ink-soft">
              {uses.get(confirm.id) ? `It's placed ${uses.get(confirm.id)} time${uses.get(confirm.id) === 1 ? "" : "s"}; those pieces stay in their rooms with their current size and colours.` : "It isn't placed in any room."} You can undo this.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button onClick={() => setConfirm(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  useProjectStore.getState().deleteProduct(confirm.id);
                  setConfirm(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
