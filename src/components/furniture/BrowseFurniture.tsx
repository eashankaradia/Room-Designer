"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowLeft, Link2, Plus, Rotate3d, Search, X } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { SafeBoundary } from "@/components/ui/SafeBoundary";
import { addMenuSections, isGarageRoom, searchAddMenu, sectionItems, type AddGroup, type AddSection } from "@/lib/furniture/addMenu";
import { CATEGORY_META, presetsFor, type FurniturePreset } from "@/lib/furniture/catalog";
import { pieceChanges, pieceFacts, pieceNote, sizeLine, tooBigFor } from "@/lib/furniture/pieceInfo";
import { isGarden } from "@/lib/garden/boundaries";
import { productMatches } from "@/lib/products/library";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type Browsing } from "@/lib/store/uiStore";
import type { Product, Room } from "@/lib/types";
import { useHousehold } from "../household/Whose";
import { RoomPlanFit } from "../house/HouseView";
import { ProductThumb } from "../products/ProductImage";
import { placeProduct } from "../products/ProductLibraryPanel";
import { FurnitureIcon } from "./FurnitureIcon";
import { PiecePicture } from "./PiecePicture";
import { startingPlace, useAddFurniture } from "./useAddFurniture";
import { useBackSteps } from "./useBackSteps";

const PieceSpin = dynamic(() => import("./PieceSpin"), { ssr: false });

const KINDS: Array<[AddSection["kind"], string]> = [
  ["room", "By room"],
  ["any", "For any room"],
  ["garden", "Garden"],
];
const PRODUCTS = "products";
const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

/** One step out: from a piece to the list it was in, from a list to every section, then closed. */
function stepBack(b: Browsing): Partial<Browsing> | null {
  if (b.piece) return { piece: null };
  if (b.section || b.query) return { section: null, query: "" };
  return null;
}

/**
 * Everything that can be added, on a page of its own: sections as pictures, the
 * pieces in each, and one piece looked at closely before adding it. The Add menu
 * is the quick way to the same pieces.
 */
export function BrowseFurniture({ room, allowed }: { room: Room; allowed: boolean }) {
  const wanted = useUIStore((s) => s.browse);
  const setBrowse = useUIStore((s) => s.setBrowse);
  const browse = allowed ? wanted : null;
  React.useEffect(() => {
    if (wanted && !allowed) setBrowse(null);
  }, [wanted, allowed, setBrowse]);
  const back = React.useCallback(() => {
    const now = useUIStore.getState().browse;
    if (now) setBrowse(stepBack(now));
  }, [setBrowse]);
  useBackSteps(browse ? 1 + (browse.section || browse.query ? 1 : 0) + (browse.piece ? 1 : 0) : 0, back);

  return (
    <DialogPrimitive.Root open={!!browse} onOpenChange={(open) => !open && setBrowse(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-40 bg-canvas outline-none"
          data-testid="browse-page"
          // a keyboard would cover half the page on a phone: the search box waits to be tapped
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            // and what is selected in the room stays selected
            e.stopPropagation();
            back();
          }}
        >
          {browse && <BrowsePage room={room} browse={browse} back={back} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function BrowsePage({ room, browse, back }: { room: Room; browse: Browsing; back: () => void }) {
  const setBrowse = useUIStore((s) => s.setBrowse);
  const addPiece = useAddFurniture();
  const garden = isGarden(room);
  const garage = isGarageRoom(room);
  const sections = React.useMemo(() => addMenuSections(garden, garage), [garden, garage]);
  const products = useProjectStore((s) => s.products);
  const household = useHousehold();
  const mine = products.filter((p) => household.show(household.ownerOf(p.id)));

  const query = browse.query.trim();
  const section = sections.find((s) => s.id === browse.section);
  const inProducts = browse.section === PRODUCTS;
  const piece = React.useMemo(() => presetsFor(garden).find((p) => p.id === browse.piece), [garden, browse.piece]);
  const listing = !!(query || section || inProducts);

  const add = (p: FurniturePreset) => {
    addPiece(p);
    setBrowse(null);
  };
  const place = (p: Product) => {
    placeProduct(p, room);
    setBrowse(null);
  };
  const open = (p: FurniturePreset) => setBrowse({ piece: p.id });
  const title = query ? "Search" : inProducts ? "Your products" : section?.title ?? `Add to ${room.name}`;

  return (
    <>
      {/* what is underneath stays there, so going back finds it where it was left */}
      <div className={cx("absolute inset-0 flex flex-col", piece && "invisible")} aria-hidden={!!piece}>
        <header className="shrink-0 border-b border-line bg-surface px-3 pb-2.5 pt-2 sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center gap-1">
            <button type="button" onClick={back} aria-label={listing ? "Back to all sections" : "Close"} className={ROUND}>
              {listing ? <ArrowLeft className="h-5 w-5" /> : <X className="h-5 w-5" />}
            </button>
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-display text-[20px] font-medium text-ink">{title}</DialogPrimitive.Title>
            {listing && (
              <button type="button" onClick={() => setBrowse(null)} aria-label="Close" className={ROUND}>
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="relative mx-auto mt-1 max-w-6xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              aria-label="Search everything you can add"
              placeholder="Search everything"
              value={browse.query}
              onChange={(e) => setBrowse({ query: e.target.value })}
              className="h-[44px] w-full rounded-xl border border-line bg-canvas pl-9 pr-3 text-[16px] text-ink outline-none [&::-webkit-search-cancel-button]:grayscale placeholder:text-muted focus:border-accent"
            />
          </div>
        </header>
        <div className="relative min-h-0 flex-1">
          <Scroller hidden={listing}>
            <Sections room={room} sections={sections} products={mine} garden={garden} />
          </Scroller>
          {query ? (
            <Scroller key="search">
              <Results query={query} sections={sections} products={mine} onOpen={open} onAdd={add} onPlace={place} />
            </Scroller>
          ) : inProducts ? (
            <Scroller key={PRODUCTS}>
              <ProductGrid products={mine} onPlace={place} />
            </Scroller>
          ) : section ? (
            <SectionPieces key={section.id} section={section} onOpen={open} onAdd={add} />
          ) : null}
        </div>
      </div>
      {piece && <PieceDetails key={piece.id} piece={piece} room={room} garden={garden} sections={sections} from={section} back={back} onOpen={open} onAdd={() => add(piece)} />}
    </>
  );
}

const ROUND = "flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-panel hover:text-ink";

const Scroller = React.forwardRef<HTMLDivElement, { hidden?: boolean; children: React.ReactNode }>(function Scroller({ hidden, children }, ref) {
  return (
    <div ref={ref} aria-hidden={hidden} className={cx("absolute inset-0 overflow-y-auto overscroll-contain px-3 pb-8 pt-4 sm:px-6", hidden && "invisible")}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </div>
  );
});

/* -------------------------------- Sections -------------------------------- */

function Sections({ room, sections, products, garden }: { room: Room; sections: AddSection[]; products: Product[]; garden: boolean }) {
  const setBrowse = useUIStore((s) => s.setBrowse);
  const leaveFor = (go: () => void) => {
    setBrowse(null);
    go();
  };
  const ui = useUIStore.getState();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-[44px]" onClick={() => leaveFor(() => ui.setProductDialog({ mode: "new" }))}>
          <Link2 className="h-4 w-4" /> Import a product from a link
        </Button>
        {!garden && (
          <Button className="min-h-[44px]" onClick={() => leaveFor(() => ui.setKitchenDialog(true))}>
            <FurnitureIcon category="kitchenBase" className="h-4 w-4" /> Fit a kitchen
          </Button>
        )}
      </div>
      {products.length > 0 && (
        <section className="mt-6" aria-label="Yours">
          <h2 className="label-caps mb-2.5">Yours</h2>
          <ul className={GRID}>
            <SectionTile title="Your products" count={products.length} onClick={() => setBrowse({ section: PRODUCTS })} testId={PRODUCTS}>
              {products.slice(0, 4).map((p) => (
                <ProductThumb key={p.id} product={p} className="!rounded-none" />
              ))}
            </SectionTile>
          </ul>
        </section>
      )}
      {KINDS.map(([kind, label]) => {
        const list = sections.filter((s) => s.kind === kind);
        if (!list.length) return null;
        return (
          <section key={kind} className="mt-6" aria-label={label}>
            <h2 className="label-caps mb-2.5">{label}</h2>
            <ul className={GRID}>
              {list.map((s) => (
                <SectionTile key={s.id} title={s.title} count={sectionItems(s).length} onClick={() => setBrowse({ section: s.id })} testId={s.id}>
                  {faces(s).map((p) => (
                    <PiecePicture key={p.id} piece={p} />
                  ))}
                </SectionTile>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="mt-6 text-[12px] text-muted">These are approximate models. Any size can be changed once a piece is in {room.name}.</p>
    </>
  );
}

/** Four pieces that say what a section holds: the first of each heading, then more of the first ones. One picture if it is a small section. */
function faces(s: AddSection): FurniturePreset[] {
  const firsts = s.groups.map((g) => g.items[0]);
  const all = [...firsts, ...sectionItems(s).filter((p) => !firsts.includes(p))];
  return all.length < 4 ? all.slice(0, 1) : all.slice(0, 4);
}

function SectionTile({ title, count, onClick, testId, children }: { title: string; count: number; onClick: () => void; testId: string; children: React.ReactNode[] }) {
  return (
    <li className="min-w-0">
      <button type="button" onClick={onClick} data-testid={`browse-${testId}`} className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-line-strong">
        <span className={cx("grid aspect-square w-full gap-px bg-surface", children.length > 1 ? "grid-cols-2 grid-rows-2" : "grid-cols-1")} aria-hidden>
          {children}
        </span>
        <span className="block px-3 py-2.5">
          <span className="block text-[14px] font-medium leading-snug text-ink">{title}</span>
          <span className="block text-[12px] text-muted">
            {count} {count === 1 ? "piece" : "pieces"}
          </span>
        </span>
      </button>
    </li>
  );
}

/* --------------------------------- Pieces --------------------------------- */

function SectionPieces({ section, onOpen, onAdd }: { section: AddSection; onOpen: (p: FurniturePreset) => void; onAdd: (p: FurniturePreset) => void }) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const jump = (i: number) => {
    const to = scroller.current?.querySelector<HTMLElement>(`[data-group="${i}"]`);
    const bar = scroller.current?.querySelector<HTMLElement>("[data-jumps]");
    if (to) scroller.current?.scrollBy({ top: to.getBoundingClientRect().top - (bar?.getBoundingClientRect().bottom ?? 0) - 8 });
  };
  return (
    <Scroller ref={scroller}>
      {section.groups.length > 1 && (
        <div data-jumps className="no-scrollbar sticky -top-4 z-10 -mx-3 -mt-4 mb-4 flex gap-1.5 overflow-x-auto border-b border-line bg-canvas px-3 py-2 sm:-mx-6 sm:px-6" role="group" aria-label="Jump to">
          {section.groups.map((g, i) => (
            <button key={g.title} type="button" onClick={() => jump(i)} className="h-[36px] shrink-0 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-[13px] text-ink-soft hover:border-line-strong hover:text-ink">
              {g.title}
            </button>
          ))}
        </div>
      )}
      {section.note && <p className="mb-4 text-[13px] text-muted">{section.note}</p>}
      {section.groups.map((g, i) => (
        <PieceGroup key={g.title} index={i} title={section.groups.length > 1 ? g.title : undefined} group={g} onOpen={onOpen} onAdd={onAdd} />
      ))}
    </Scroller>
  );
}

function PieceGroup({ index, title, group, onOpen, onAdd }: { index?: number; title?: string; group: AddGroup; onOpen: (p: FurniturePreset) => void; onAdd: (p: FurniturePreset) => void }) {
  return (
    <section data-group={index} className="mb-7" aria-label={title}>
      {title && <h2 className="mb-2.5 text-[15px] font-semibold text-ink">{title}</h2>}
      <ul className={GRID}>
        {group.items.map((p) => (
          <PieceCard key={p.id} piece={p} onOpen={() => onOpen(p)} onAdd={() => onAdd(p)} />
        ))}
      </ul>
    </section>
  );
}

function PieceCard({ piece: p, onOpen, onAdd }: { piece: FurniturePreset; onOpen: () => void; onAdd?: () => void }) {
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-line-strong" data-testid="piece-card">
      <button type="button" onClick={onOpen} className="flex w-full flex-1 flex-col text-left">
        <PiecePicture piece={p} className="aspect-square w-full" />
        <span className={cx("block px-3 py-2.5", onAdd && "pr-[52px]")}>
          <span className="block text-[13.5px] font-medium leading-snug text-ink">{p.name}</span>
          <span className="mt-0.5 block text-[12px] tabular-nums text-muted">{sizeLine(p)}</span>
        </span>
      </button>
      {onAdd && (
        <button type="button" onClick={onAdd} aria-label={`Add ${p.name}`} className="absolute bottom-0.5 right-0.5 flex h-[48px] w-[48px] items-center justify-center">
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-ink text-canvas">
            <Plus className="h-4 w-4" />
          </span>
        </button>
      )}
    </li>
  );
}

function ProductGrid({ products, onPlace }: { products: Product[]; onPlace: (p: Product) => void }) {
  return (
    <ul className={GRID}>
      {products.map((p) => (
        <li key={p.id} className="min-w-0">
          <button type="button" onClick={() => onPlace(p)} aria-label={`Add ${p.name}`} className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-line-strong">
            <ProductThumb product={p} className="aspect-square w-full !rounded-none" />
            <span className="block px-3 py-2.5">
              <span className="block text-[13.5px] font-medium leading-snug text-ink">{p.name}</span>
              <span className="mt-0.5 block text-[12px] tabular-nums text-muted">
                {p.widthCm} × {p.depthCm} × {p.heightCm} cm
              </span>
              {p.retailer && <span className="block truncate text-[12px] text-muted">{p.retailer}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Results({ query, sections, products, onOpen, onAdd, onPlace }: { query: string; sections: AddSection[]; products: Product[]; onOpen: (p: FurniturePreset) => void; onAdd: (p: FurniturePreset) => void; onPlace: (p: Product) => void }) {
  const found = React.useMemo(() => searchAddMenu(sections, query), [sections, query]);
  const mine = products.filter((p) => productMatches(p, query));
  if (!found.hits.length && !found.sections.length && !mine.length) return <p className="py-10 text-center text-[14px] text-muted">Nothing matches “{query}”.</p>;
  return (
    <>
      {mine.length > 0 && (
        <section className="mb-7" aria-label="Your products">
          <h2 className="mb-2.5 text-[15px] font-semibold text-ink">Your products</h2>
          <ProductGrid products={mine} onPlace={onPlace} />
        </section>
      )}
      {/* a search that names a section shows all of it */}
      {found.sections.flatMap((s) => s.groups.map((g) => <PieceGroup key={`${s.id}/${g.title}`} title={g.title === s.title ? s.title : `${s.title} · ${g.title}`} group={g} onOpen={onOpen} onAdd={onAdd} />))}
      {found.hits.map((h) => (
        <PieceGroup key={`${h.section}/${h.group}`} title={h.group === h.section ? h.group : `${h.section} · ${h.group}`} group={{ title: h.group, items: h.items }} onOpen={onOpen} onAdd={onAdd} />
      ))}
    </>
  );
}

/* -------------------------------- One piece ------------------------------- */

function PieceDetails({ piece: p, room, garden, sections, from, back, onOpen, onAdd }: { piece: FurniturePreset; room: Room; garden: boolean; sections: AddSection[]; from?: AddSection; back: () => void; onOpen: (p: FurniturePreset) => void; onAdd: () => void }) {
  const setBrowse = useUIStore((s) => s.setBrowse);
  const [spin, setSpin] = React.useState(false);
  const title = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => title.current?.focus(), []);
  const start = React.useMemo(() => startingPlace(p, room), [p, room]);
  const note = pieceNote(p);
  const tooBig = tooBigFor(start, room, garden);
  const alike = React.useMemo(() => {
    const groups = [...(from ? [from] : []), ...sections].flatMap((s) => s.groups);
    return (groups.find((g) => g.items.includes(p))?.items ?? []).filter((x) => x !== p).slice(0, 12);
  }, [from, sections, p]);

  return (
    <div className="absolute inset-0 flex flex-col bg-canvas" data-testid="piece-details-page">
      <header className="shrink-0 border-b border-line bg-surface px-3 py-2 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center gap-1">
          <button type="button" onClick={back} aria-label="Back to the list" className={ROUND}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <span className="min-w-0 flex-1 truncate text-[14px] text-muted">{CATEGORY_META[p.category].label}</span>
          <button type="button" onClick={() => setBrowse(null)} aria-label="Close" className={ROUND}>
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-4 sm:px-6">
        <div className="mx-auto max-w-6xl md:grid md:grid-cols-2 md:gap-8">
          <div className="relative mx-auto aspect-square w-full max-w-[min(100%,56vh)] self-start overflow-hidden rounded-2xl border border-line bg-[#e5ded3] md:max-w-none">
            <PiecePicture piece={p} eager className="absolute inset-0" />
            {spin ? (
              <div className="absolute inset-0">
                <SafeBoundary name="Piece in 3D" fallback={() => null}>
                  <PieceSpin piece={p} />
                </SafeBoundary>
              </div>
            ) : (
              <Button className="absolute bottom-3 right-3 min-h-[44px]" onClick={() => setSpin(true)}>
                <Rotate3d className="h-4 w-4" /> Turn it in 3D
              </Button>
            )}
          </div>
          <div className="mt-4 min-w-0 md:mt-0">
            <h2 ref={title} tabIndex={-1} className="font-display text-[24px] font-medium leading-tight text-ink outline-none">
              {p.name}
            </h2>
            {note && <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{note}</p>}
            <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-3 rounded-2xl border border-line bg-surface p-3.5" data-testid="piece-facts">
              {pieceFacts(p).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11.5px] text-muted">{label}</dt>
                  <dd className="text-[14px] font-medium tabular-nums text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] text-muted">{pieceChanges(p)}</p>

            <h3 className="mb-2 mt-6 text-[15px] font-semibold text-ink">In {room.name}</h3>
            <div className="rounded-2xl border border-line bg-surface p-3">
              <RoomPlanFit room={room} marked={start} className="mx-auto block h-[220px] w-full" />
            </div>
            <p className={cx("mt-2 text-[13px]", tooBig ? "text-danger" : "text-muted")} data-testid="piece-fit">
              {tooBig ?? "Shown to scale where it will start. You can move it anywhere after adding it."}
            </p>
          </div>
        </div>
        {alike.length > 0 && (
          <section className="mx-auto mt-7 max-w-6xl" aria-label="More like this">
            <h3 className="mb-2.5 text-[15px] font-semibold text-ink">More like this</h3>
            <ul className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 [&>li]:w-[150px] [&>li]:shrink-0">
              {alike.map((x) => (
                <PieceCard key={x.id} piece={x} onOpen={() => onOpen(x)} />
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="shrink-0 border-t border-line bg-surface px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <div className="mx-auto max-w-6xl md:flex md:justify-end">
          <Button variant="primary" onClick={onAdd} className="min-h-[48px] w-full text-[15px] md:w-auto md:px-8">
            <Plus className="h-4 w-4" /> Add to {room.name}
          </Button>
        </div>
      </div>
    </div>
  );
}
