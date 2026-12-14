"use client";

import * as React from "react";
import { ArrowRight, BookMarked, Building2, Layers, Link2, Plus, Sparkles, Armchair } from "lucide-react";
import { Badge, Button, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type SidebarSection } from "@/lib/store/uiStore";
import { activeDesign, designContent } from "@/lib/designs";
import { floorAreaM2 } from "@/lib/geometry/room";
import { formatArea } from "@/lib/units";
import { DesignThumb, designSummary, money } from "../designs/DesignsPanel";
import { usePinImage } from "../inspiration/InspirationPanel";
import { ProductThumb } from "../products/ProductImage";
import { CreateRoomDialog } from "../room/RoomForm";
import type { InspirationPin, Room } from "@/lib/types";

/**
 * The home page: what's in this home at a glance, with a way into each part
 * of the app. Everything shown is worked out from your own rooms, designs,
 * products and saved inspiration.
 */
export function HomePage() {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const allRooms = useProjectStore((s) => s.rooms);
  const products = useProjectStore((s) => s.products);
  const allPins = useProjectStore((s) => s.inspiration);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const ui = useUIStore.getState();
  const [creating, setCreating] = React.useState(false);
  if (!project) return null;

  const rooms = allRooms.filter((r) => r.projectId === project.id);
  const pins = allPins.filter((p) => p.projectId === project.id);
  const lastRoom = rooms.find((r) => r.id === activeRoomId) ?? [...rooms].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const designs = rooms.reduce((n, r) => n + r.designs.length, 0);
  const area = rooms.reduce((n, r) => n + floorAreaM2(r), 0);
  // Pieces you own come from each room's starter; new pieces and cost from the design on screen in each room.
  const summaries = rooms.map((r) => designSummary(designContent(r, r.activeDesignId)!, products));
  const owned = rooms.reduce((n, r) => n + (r.designs.find((d) => d.isBase)?.id === r.activeDesignId ? r.furniture : r.designs.find((d) => d.isBase)?.furniture ?? []).filter((f) => f.owned).length, 0);
  const currencies = new Set(summaries.filter((s) => s.currency).map((s) => s.currency!));
  const currency = currencies.size === 1 ? [...currencies][0] : null;
  const newCost = currency ? summaries.reduce((n, s) => n + s.total, 0) : 0;
  const unpriced = summaries.reduce((n, s) => n + (s.fresh - s.priced), 0);
  const recentProducts = [...products].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);

  const openRoom = (id: string) => {
    useProjectStore.getState().setActiveRoom(id);
    ui.setPage("editor");
  };
  const goTo = (section: SidebarSection, opts?: { house?: boolean }) => {
    ui.setSidebarSection(section);
    if (opts?.house) ui.setViewMode("house");
    ui.setPage("editor");
  };

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overflow-x-hidden bg-canvas" data-testid="home-page">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-5 sm:py-8 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="label-caps mb-2">Home</p>
            <h1 className="break-words font-display text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-[34px]">{project.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {lastRoom && (
              <Button variant="primary" onClick={() => openRoom(lastRoom.id)}>
                Continue with {lastRoom.name} <ArrowRight className="h-4 w-4" />
              </Button>
            )}
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Add a room
            </Button>
          </div>
        </header>

        <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Summary">
          <Stat label="Rooms" value={rooms.length} />
          <Stat label="Floor area" value={formatArea(area)} />
          <Stat label="Room designs" value={designs} />
          <Stat label="Pieces you own" value={owned} />
          <Stat
            label="New pieces to buy"
            value={currency ? money(newCost, currency) : summaries.reduce((n, s) => n + s.fresh, 0)}
            hint={currency ? (unpriced > 0 ? `${unpriced} without a price` : "in the designs on screen") : "in the designs on screen"}
          />
          <Stat label="Inspiration" value={pins.length} />
        </dl>

        <section className="mt-8">
          <SectionHead title="Rooms" action={rooms.length > 1 ? { label: "See them all in the house view", icon: Building2, onClick: () => goTo("rooms", { house: true }) } : undefined} />
          {rooms.length === 0 ? (
            <p className="text-[13px] text-muted">No rooms yet. Add one with its real measurements to start.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r, i) => (
                <li key={r.id}>
                  <RoomCard room={r} summary={summaries[i]} onOpen={() => openRoom(r.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="min-w-0">
            <SectionHead title="Saved inspiration" action={{ label: pins.length ? "Open inspiration" : "Save a post", icon: Sparkles, onClick: () => goTo("inspiration") }} />
            {pins.length === 0 ? (
              <p className="text-[13px] text-muted">Save Pinterest and Instagram posts, or screenshots, and tag them to rooms.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {pins.slice(0, 8).map((p) => (
                  <PinTile key={p.id} pin={p} onOpen={() => goTo("inspiration")} />
                ))}
              </div>
            )}
          </section>
          <section className="min-w-0">
            <SectionHead title="Product collections" action={{ label: "Open the product library", icon: BookMarked, onClick: () => { ui.setSidebarSection("products"); ui.setPage(products.length ? "products" : "editor"); } }} />
            {products.length === 0 ? (
              <p className="text-[13px] text-muted">Paste a link from a shop to save a real product with its size, price and photos.</p>
            ) : (
              <ul className="space-y-1.5">
                {recentProducts.map((p) => (
                  <li key={p.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-surface p-2">
                    <ProductThumb product={p} className="h-10 w-10 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{p.name}</span>
                    {p.price && <span className="shrink-0 text-[12px] tabular-nums text-ink-soft">{money(p.price.amount, p.price.currency)}</span>}
                  </li>
                ))}
                {products.length > recentProducts.length && <li className="text-[12px] text-muted">and {products.length - recentProducts.length} more</li>}
              </ul>
            )}
          </section>
        </div>

        <section className="mt-8">
          <SectionHead title="Jump to" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <QuickLink icon={Layers} label="Room designs" note="Starter room and alternatives" onClick={() => goTo("designs")} />
            <QuickLink icon={Armchair} label="Furniture library" note="Sofas, tables, lights, people" onClick={() => goTo("furniture")} />
            <QuickLink icon={Link2} label="Add a product" note="From a shop link" onClick={() => { ui.setPage("editor"); ui.setProductDialog({ mode: "new" }); }} />
            <QuickLink icon={Building2} label="House view" note="Every room on one plan" onClick={() => goTo("rooms", { house: true })} />
          </div>
        </section>
      </div>
      <CreateRoomDialog open={creating} onOpenChange={(v) => { setCreating(v); }} />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5">
      <dt className="text-[11.5px] text-muted">{label}</dt>
      <dd className="mt-0.5 break-words font-display text-[20px] font-medium tabular-nums text-ink">{value}</dd>
      {hint && <dd className="text-[11px] text-muted">{hint}</dd>}
    </div>
  );
}

function SectionHead({ title, action }: { title: string; action?: { label: string; icon: React.ElementType; onClick: () => void } }) {
  const Icon = action?.icon;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="label-caps">{title}</h2>
      {action && Icon && (
        <Button size="sm" variant="ghost" onClick={action.onClick}>
          <Icon className="h-3.5 w-3.5" /> {action.label}
        </Button>
      )}
    </div>
  );
}

function RoomCard({ room, summary, onOpen }: { room: Room; summary: ReturnType<typeof designSummary>; onOpen: () => void }) {
  const design = activeDesign(room);
  return (
    <button onClick={onOpen} aria-label={`Open ${room.name}`} data-testid="home-room" className="block w-full overflow-hidden rounded-xl border border-line bg-surface text-left transition-colors hover:border-accent">
      <DesignThumb room={room} content={designContent(room, room.activeDesignId)!} />
      <div className="p-3">
        <div className="flex items-center gap-2">
          <span className="flex-1 truncate text-[14px] font-medium text-ink">{room.name}</span>
          <Badge>{room.designs.length === 1 ? "1 design" : `${room.designs.length} designs`}</Badge>
        </div>
        <p className="mt-0.5 text-[12px] text-muted">
          {room.lengthCm} × {room.widthCm} cm · {formatArea(floorAreaM2(room))}
        </p>
        <p className="mt-1 text-[12px] text-ink-soft">
          {design?.name}: {summary.pieces} {summary.pieces === 1 ? "piece" : "pieces"}
          {summary.fresh > 0 && `, ${summary.fresh} new`}
          {summary.currency && summary.total > 0 && ` (${money(summary.total, summary.currency)})`}
        </p>
        {design?.description && <p className={cx("mt-1 line-clamp-2 text-[12px] italic text-muted")}>{design.description}</p>}
      </div>
    </button>
  );
}

function PinTile({ pin, onOpen }: { pin: InspirationPin; onOpen: () => void }) {
  const img = usePinImage(pin);
  return (
    <button onClick={onOpen} aria-label={pin.title ?? "Saved inspiration"} className="aspect-square overflow-hidden rounded-lg border border-line bg-panel">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="flex h-full items-center justify-center overflow-hidden p-1 text-center text-[10.5px] text-muted"><span className="line-clamp-4 break-words">{pin.title ?? "No picture"}</span></span>
      )}
    </button>
  );
}

function QuickLink({ icon: Icon, label, note, onClick }: { icon: React.ElementType; label: string; note: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-accent">
      <Icon className="h-4 w-4 text-accent" />
      <span className="mt-2 block break-words text-[13px] font-medium text-ink">{label}</span>
      <span className="block text-[11.5px] text-muted">{note}</span>
    </button>
  );
}

