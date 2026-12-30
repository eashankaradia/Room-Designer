"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, LayoutGrid, Link2, Package, PenLine, Plus, Search, X } from "lucide-react";
import { cx } from "@/components/ui";
import { addMenuSections, isGarageRoom, foldsGroups, searchAddMenu, searchWords, sectionItems, type AddSection } from "@/lib/furniture/addMenu";
import type { FurniturePreset } from "@/lib/furniture/catalog";
import { sizeLine } from "@/lib/furniture/pieceInfo";
import { isGarden } from "@/lib/garden/boundaries";
import { productMatches } from "@/lib/products/library";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { Product } from "@/lib/types";
import { FurnitureIcon } from "../furniture/FurnitureIcon";
import { PiecePicture } from "../furniture/PiecePicture";
import { useAddFurniture } from "../furniture/useAddFurniture";
import { useHousehold } from "../household/Whose";
import { ProductThumb } from "../products/ProductImage";
import { drawNew } from "../plan/ShapeDetails";
import { placeProduct } from "../products/ProductLibraryPanel";

const ROW_BASE = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
const ROW = `min-h-[40px] ${ROW_BASE}`;
const TILE_BASE = "flex shrink-0 items-center justify-center rounded-md";
const TILE = `h-7 w-7 bg-panel text-ink-soft ${TILE_BASE}`;
const KINDS: Array<[AddSection["kind"], string]> = [
  ["room", "By room"],
  ["any", "For any room"],
  ["garden", "Garden"],
];
const PRODUCTS = "products";
/** Height of the search bar that stays at the top of the menu (h-[56px] below). */
const SEARCH_PX = 56;

/** The Add button and its menu: search, or open one of the folded sections. The same pieces have a page of their own (BrowseFurniture). */
export function AddFurnitureMenu() {
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Add furniture or a product" className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:h-10 bg-ink text-[13px] font-medium text-canvas shadow-soft sm:px-3.5 hover:bg-ink-soft">
          <Plus className="h-4 w-4" /> <span className="hidden @min-[346px]:inline">Add</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        {/* mounted afresh each time it opens, so every section starts folded */}
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-h-[min(80vh,var(--radix-dropdown-menu-content-available-height))] w-[min(340px,calc(100vw-16px))] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface px-1 pb-1 shadow-float"
        >
          <AddMenuBody />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function AddMenuBody() {
  const add = useAddFurniture();
  const room = useActiveRoom();
  const garden = isGarden(room);
  const garage = !!room && isGarageRoom(room);
  const products = useProjectStore((s) => s.products);
  const household = useHousehold();
  const mine = products.filter((p) => household.show(household.ownerOf(p.id)));
  const [query, setQuery] = React.useState("");
  // the one open section; null until the person opens or folds one
  const [opened, setOpened] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);

  const sections = React.useMemo(() => addMenuSections(garden, garage), [garden, garage]);
  const words = searchWords(query);
  const searching = words.length > 0;
  const found = React.useMemo(() => searchAddMenu(sections, query), [sections, query]);
  const says = (text: string) => words.every((w) => text.includes(w));
  const myHits = searching ? (says("your products") ? mine : mine.filter((p) => productMatches(p, query))) : [];
  const fitKitchen = !garden && (!searching || says("fit a kitchen units"));
  const nothing = searching && !found.sections.length && !found.hits.length && !myHits.length && !fitKitchen;
  // a search that only names a section ("living room") opens it straight away
  const current = opened ?? (searching && !found.hits.length && !myHits.length && found.sections.length === 1 ? found.sections[0].id : "");
  const toggle = (id: string) => setOpened(current === id ? "" : id);
  const type = (q: string) => {
    setQuery(q);
    setOpened(null);
  };

  // carries on from what the menu was showing
  const browseRow = (
    <DropdownMenu.Item onSelect={() => useUIStore.getState().setBrowse({ query: query.trim(), section: searching ? null : current || null })} data-testid="open-browse" className={cx(ROW, "bg-accent-soft/60")}>
      <span className={cx(TILE_BASE, "h-7 w-7 bg-ink text-canvas")}>
        <LayoutGrid className="h-4 w-4" />
      </span>
      <span className="text-[13px] font-medium text-ink">{searching ? "See these on a full page" : "See everything on a full page"}</span>
    </DropdownMenu.Item>
  );
  const importRow = (
    <DropdownMenu.Item onSelect={() => useUIStore.getState().setProductDialog({ mode: "new" })} className={ROW}>
      <span className={cx(TILE_BASE, "h-7 w-7 bg-accent-soft text-accent")}>
        <Link2 className="h-4 w-4" />
      </span>
      <span className="text-[13px] font-medium text-ink">{searching ? "Not here? Import a product from a link…" : "Import a product from a link…"}</span>
    </DropdownMenu.Item>
  );
  const kitchenRow = fitKitchen && (
    <DropdownMenu.Item onSelect={() => useUIStore.getState().setKitchenDialog(true)} className={ROW}>
      <span className={TILE}>
        <FurnitureIcon category="kitchenBase" className="h-4 w-4" />
      </span>
      <span className="text-[13px] font-medium text-ink">Fit a kitchen…</span>
    </DropdownMenu.Item>
  );
  const section = (s: AddSection) => <SectionFold key={s.id} section={s} open={current === s.id} onToggle={() => toggle(s.id)} onAdd={add} />;

  return (
    <>
      <div className="sticky top-0 z-20 -mx-1 h-[56px] bg-surface p-[6px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            aria-label="Search products and furniture"
            placeholder={garden ? "Search, or type a section's name" : "Search, or type a room or section"}
            value={query}
            autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches}
            onChange={(e) => type(e.target.value)}
            // keep typing in the box: the menu would otherwise jump to items by letter
            onKeyDown={(e) => {
              if (e.key !== "Escape" && e.key !== "ArrowDown" && e.key !== "Tab") e.stopPropagation();
            }}
            className="h-[44px] w-full rounded-lg border border-line bg-panel/50 pl-8 pr-9 text-[13px] text-ink outline-none placeholder:text-muted focus:border-accent"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                type("");
                input.current?.focus();
              }}
              className="absolute right-0 top-0 flex h-[44px] w-[40px] items-center justify-center rounded-lg text-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {searching ? (
        <>
          {found.sections.map(section)}
          {kitchenRow}
          {myHits.length > 0 && (
            <DropdownMenu.Group>
              <Heading>Your products</Heading>
              {myHits.map((p) => (
                <ProductRow key={p.id} product={p} withShop onSelect={() => room && placeProduct(p, room)} />
              ))}
            </DropdownMenu.Group>
          )}
          {found.hits.map((h) => (
            <DropdownMenu.Group key={`${h.section}/${h.group}`}>
              <Heading>{h.group === h.section ? h.group : `${h.section} · ${h.group}`}</Heading>
              {h.items.map((p) => (
                <PieceRow key={p.id} piece={p} onAdd={add} />
              ))}
            </DropdownMenu.Group>
          ))}
          {nothing && <p className="px-2 py-2 text-[12.5px] text-muted">Nothing matches “{query.trim()}”.</p>}
          {!nothing && browseRow}
          {importRow}
        </>
      ) : (
        <>
          {browseRow}
          {importRow}
          {kitchenRow}
          {mine.length > 0 && room && (
            <Fold id={PRODUCTS} title="Your products" hint={mine.map((p) => p.name).join(", ")} count={mine.length} icon={<Package className="h-4 w-4" />} open={current === PRODUCTS} onToggle={() => toggle(PRODUCTS)}>
              {mine.map((p) => (
                <ProductRow key={p.id} product={p} onSelect={() => placeProduct(p, room)} />
              ))}
            </Fold>
          )}
          {KINDS.map(([kind, label]) => {
            const list = sections.filter((s) => s.kind === kind);
            return list.length ? (
              <DropdownMenu.Group key={kind}>
                <Heading>{label}</Heading>
                {list.map(section)}
              </DropdownMenu.Group>
            ) : null;
          })}
          <p className="px-2 pb-1 pt-2 text-[11px] text-muted">These are approximate models. Edit any size after placing.</p>
        </>
      )}
    </>
  );
}

function SectionFold({ section, open, onToggle, onAdd }: { section: AddSection; open: boolean; onToggle: () => void; onAdd: (p: FurniturePreset) => void }) {
  const items = sectionItems(section);
  const titles = section.groups.map((g) => g.title);
  const hint = titles.length > 1 ? titles.join(", ") : items.map((p) => p.name).join(", ");
  const folds = foldsGroups(section);
  return (
    <Fold id={section.id} title={section.title} hint={hint} count={items.length} icon={<PiecePicture piece={items[0]} className="h-full w-full" />} open={open} onToggle={onToggle}>
      {section.id === "garden-areas" && (
        <DropdownMenu.Item onSelect={() => drawNew("garden-area-patio")} className={ROW} data-testid="draw-own-area">
          <span className={TILE}>
            <PenLine className="h-4 w-4" />
          </span>
          <span className="text-[13px] font-medium text-ink">Draw your own shape…</span>
        </DropdownMenu.Item>
      )}
      {section.note && <p className="px-2 pb-1 pt-1 text-[11.5px] text-muted">{section.note}</p>}
      {section.groups.map((g) =>
        folds ? (
          <GroupFold key={g.title} title={g.title} items={g.items} onAdd={onAdd} />
        ) : (
          <DropdownMenu.Group key={g.title}>
            {titles.length > 1 && <Heading>{g.title}</Heading>}
            {g.items.map((p) => (
              <PieceRow key={p.id} piece={p} onAdd={onAdd} />
            ))}
          </DropdownMenu.Group>
        ),
      )}
    </Fold>
  );
}

/** A section of the menu. Its title stays in reach under the search bar while its list scrolls. */
function Fold({ id, title, hint, count, icon, open, onToggle, children }: { id: string; title: string; hint: string; count: number; icon: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  // opening one section folds the last, which can push this one out of sight: bring it back up
  React.useLayoutEffect(() => {
    const menu = box.current?.closest<HTMLElement>('[role="menu"]');
    if (!open || !box.current || !menu) return;
    const m = menu.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    if (b.top < m.top + SEARCH_PX || b.bottom > m.bottom) menu.scrollTop += b.top - m.top - SEARCH_PX;
  }, [open]);
  return (
    <div ref={box} role="group" aria-label={title}>
      <DropdownMenu.Item
        aria-expanded={open}
        textValue={title}
        data-testid={`add-${id}`}
        onSelect={(e) => {
          e.preventDefault();
          onToggle();
        }}
        className={cx(ROW_BASE, "min-h-[48px]", open && "sticky z-10 bg-surface")}
        style={open ? { top: SEARCH_PX } : undefined}
      >
        <span className={cx(TILE_BASE, "h-9 w-9 overflow-hidden bg-panel text-ink-soft")}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{title}</span>
          {!open && (
            <span className="block truncate text-[11px] text-muted" aria-hidden>
              {hint}
            </span>
          )}
        </span>
        <span className="text-[11px] tabular-nums text-muted">{count}</span>
        <ChevronDown className={cx("h-4 w-4 shrink-0 text-muted transition-transform", !open && "-rotate-90")} />
      </DropdownMenu.Item>
      {open && <div className="mb-1 ml-3 border-l border-line pl-1.5">{children}</div>}
    </div>
  );
}

/** A heading inside a long section, folded until tapped. */
function GroupFold({ title, items, onAdd }: { title: string; items: FurniturePreset[]; onAdd: (p: FurniturePreset) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div role="group" aria-label={title}>
      <DropdownMenu.Item
        aria-expanded={open}
        textValue={title}
        data-testid="add-group"
        onSelect={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
        className={cx(ROW_BASE, "min-h-[44px]")}
      >
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink">{title}</span>
        <span className="text-[11px] tabular-nums text-muted">{items.length}</span>
        <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform", !open && "-rotate-90")} />
      </DropdownMenu.Item>
      {open && items.map((p) => <PieceRow key={p.id} piece={p} onAdd={onAdd} />)}
    </div>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2.5">{children}</DropdownMenu.Label>;

function PieceRow({ piece: p, onAdd }: { piece: FurniturePreset; onAdd: (p: FurniturePreset) => void }) {
  return (
    <DropdownMenu.Item onSelect={() => onAdd(p)} className={ROW}>
      <PiecePicture piece={p} className="h-[52px] w-[52px] rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[12.5px] leading-snug text-ink">{p.name}</span>
        <span className="block text-[11px] tabular-nums text-muted">{sizeLine(p)}</span>
      </span>
    </DropdownMenu.Item>
  );
}

function ProductRow({ product: p, withShop, onSelect }: { product: Product; withShop?: boolean; onSelect: () => void }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={ROW}>
      <ProductThumb product={p} className="h-7 w-7 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] text-ink">{p.name}</span>
        {withShop && p.retailer && <span className="block truncate text-[10.5px] text-muted">{p.retailer}</span>}
      </span>
      <span className="text-[11px] tabular-nums text-muted">
        {p.widthCm}×{p.depthCm}
      </span>
    </DropdownMenu.Item>
  );
}
