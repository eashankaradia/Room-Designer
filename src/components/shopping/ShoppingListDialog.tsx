"use client";

import * as React from "react";
import { Eye, ExternalLink, Lock, Pencil } from "lucide-react";
import { Button, Dialog, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { FurnitureIcon } from "../furniture/FurnitureIcon";
import { ProductThumb } from "../products/ProductImage";
import { baseDesign, lockedForMe } from "@/lib/designs";
import { formatPrice } from "@/lib/products/library";
import { beforeBought, byShop, shoppingList, shoppingTotal, type BeforeBought, type ShoppingLine } from "@/lib/shopping";
import { useHousehold } from "../household/Whose";
import type { Room, RoomDesign } from "@/lib/types";

/** Everything in a design you don't own yet, with prices and shop links, to tick off as you buy it. */
export function ShoppingListDialog() {
  const open = useUIStore((s) => s.shoppingList);
  const room = useProjectStore((s) => s.rooms.find((r) => r.id === open?.roomId));
  const design = room?.designs.find((d) => d.id === open?.designId);
  if (!room || !design) return null;
  return <ShoppingList key={`${room.id}:${design.id}`} room={room} design={design} />;
}

function ShoppingList({ room, design }: { room: Room; design: RoomDesign }) {
  const products = useProjectStore((s) => s.products);
  const household = useHousehold();
  const close = () => useUIStore.getState().setShoppingList(null);
  // ticked since the list was opened: they stay in sight, so a mistaken tick can be taken back
  const [bought, setBought] = React.useState<Array<{ line: ShoppingLine; before: BeforeBought }>>([]);

  const lines = shoppingList(room, design.id, products);
  const { shops, generic } = byShop(lines);
  const { totals, unpriced } = shoppingTotal(lines);
  // ticking changes the design and the starter room, so someone else's lock on either stops it
  const locked = [design, baseDesign(room)].find((d) => lockedForMe(d, household.me));

  const tick = (line: ShoppingLine) => {
    const before = beforeBought(room, design.id, line.ids);
    useProjectStore.getState().markBought(room.id, design.id, line.ids);
    setBought((b) => [...b, { line, before }]);
  };
  const untick = (entry: (typeof bought)[number]) => {
    useProjectStore.getState().unmarkBought(room.id, design.id, entry.before);
    setBought((b) => b.filter((x) => x !== entry));
  };
  const show = (line: ShoppingLine) => {
    const ui = useUIStore.getState();
    if (design.id !== room.activeDesignId) useProjectStore.getState().switchDesign(room.id, design.id);
    useProjectStore.getState().setActiveRoom(room.id);
    if (ui.viewMode === "house" || ui.viewMode === "walk") ui.setViewMode("dollhouse");
    ui.setShowFurniture(true);
    ui.select({ kind: "furniture", id: line.ids[0] });
    ui.setPage("editor");
    ui.setSidebarOpen(false);
    close();
  };
  const row = (line: ShoppingLine) => <Line key={line.key} line={line} checked={false} disabled={!!locked} onToggle={() => tick(line)} onShow={() => show(line)} />;

  return (
    <Dialog open onOpenChange={(v) => !v && close()} title="Shopping list" description={`What you don't own yet in ${room.name}, ${design.name}.`} width="max-w-xl">
      <div data-testid="shopping-list">
        {locked && (
          <p className="mb-3 flex gap-2 rounded-lg bg-panel px-3 py-2 text-[12.5px] text-ink-soft">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {household.nameOf(locked.lockedBy!)} locked {locked.id === design.id ? "this design" : "the starter room"}, so only they can tick things off.
          </p>
        )}
        {lines.length === 0 && (
          <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-muted">
            {bought.length ? "That's everything bought." : "Nothing to buy. You own everything in this design."}
          </p>
        )}
        {shops.map(({ shop, lines }) => (
          <section key={shop} className="mb-4">
            <h3 className="label-caps mb-1">{shop || "No shop named"}</h3>
            <ul>{lines.map(row)}</ul>
          </section>
        ))}
        {generic.length > 0 && (
          <section className="mb-4">
            <h3 className="label-caps mb-1">Nothing picked yet</h3>
            <p className="mb-1 text-[12px] text-muted">These are generic pieces. Show one in the room and choose one of your products under Options to compare to get its price and link here.</p>
            <ul>{generic.map(row)}</ul>
          </section>
        )}
        {bought.length > 0 && (
          <section className="mb-4" data-testid="shopping-bought">
            <h3 className="label-caps mb-1">Just bought</h3>
            <p className="mb-1 text-[12px] text-muted">Now in your starter room. Untick to put one back.</p>
            <ul>
              {bought.map((b) => (
                <Line key={b.line.key} line={b.line} checked disabled={!!locked} onToggle={() => untick(b)} />
              ))}
            </ul>
          </section>
        )}
        {totals.length > 0 && (
          <div className="border-t border-line pt-3" data-testid="shopping-total">
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] text-ink-soft">{unpriced ? "Total so far" : "Total"}</span>
              <span className="font-display text-[22px] font-medium tabular-nums text-ink">{totals.map((t) => formatPrice(t)).join(" + ")}</span>
            </p>
            <p className="mt-0.5 text-[12px] text-muted">
              {unpriced > 0 && `${unpriced} ${unpriced === 1 ? "piece has" : "pieces have"} no price yet. `}
              Prices are from when you added each product, so check them at the shop.
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function Line({ line, checked, disabled, onToggle, onShow }: { line: ShoppingLine; checked: boolean; disabled: boolean; onToggle: () => void; onShow?: () => void }) {
  const { product: p } = line;
  const n = line.ids.length;
  const link = "inline-flex min-h-7 items-center gap-1 text-[12px] font-medium";
  return (
    <li className="flex items-start gap-3 border-b border-line/60 py-2.5 last:border-0" data-testid="shopping-line">
      <label className={cx("flex min-w-0 flex-1 items-start gap-3", !disabled && "cursor-pointer")}>
        <input type="checkbox" className="mt-3.5 h-5 w-5 shrink-0 accent-[var(--color-accent,#8a6a4c)]" checked={checked} disabled={disabled} onChange={onToggle} aria-label={`Bought ${line.name}`} />
        {p ? (
          <ProductThumb product={p} className="h-12 w-12 shrink-0 border border-line" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-panel text-ink-soft">
            <FurnitureIcon category={line.category} className="h-5 w-5" />
          </span>
        )}
        <span className={cx("min-w-0 flex-1", checked && "opacity-60")}>
          <span className={cx("line-clamp-2 break-words text-[13.5px] font-medium leading-snug text-ink", checked && "line-through")}>
            {n > 1 && `${n} × `}
            {line.name}
          </span>
          <span className="block text-[12px] tabular-nums text-muted">
            {CATEGORY_META[line.category].label} · {Math.round(line.widthCm)} × {Math.round(line.depthCm)} × {Math.round(line.heightCm)} cm
          </span>
        </span>
      </label>
      <div className="flex shrink-0 flex-col items-end">
        {p?.price && (
          <span className="text-[13.5px] font-medium tabular-nums text-ink">
            {formatPrice({ ...p.price, amount: p.price.amount * n })}
          </span>
        )}
        {p?.price && n > 1 && <span className="text-[11.5px] tabular-nums text-muted">{formatPrice(p.price)} each</span>}
        {!checked && p && !p.price && (
          <button onClick={() => useUIStore.getState().setProductDialog({ mode: "edit", id: p.id })} className={cx(link, "text-ink-soft hover:text-ink")}>
            <Pencil className="h-3 w-3" /> Add price
          </button>
        )}
        {!checked && (
          <span className="flex gap-3">
            {onShow && (
              <button onClick={onShow} aria-label={`Show ${line.name} in the room`} className={cx(link, "text-ink-soft hover:text-ink")}>
                <Eye className="h-3 w-3" /> Show
              </button>
            )}
            {p?.url && (
              <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${line.name} at ${p.retailer || "the shop"}`} className={cx(link, "text-accent hover:underline")}>
                <ExternalLink className="h-3 w-3" /> Shop
              </a>
            )}
          </span>
        )}
      </div>
    </li>
  );
}

/** Opens the list for one design. */
export function ShoppingListButton({ roomId, designId }: { roomId: string; designId: string }) {
  return (
    <Button size="sm" className="mt-1.5" onClick={() => useUIStore.getState().setShoppingList({ roomId, designId })} data-testid="open-shopping-list">
      Shopping list
    </Button>
  );
}
