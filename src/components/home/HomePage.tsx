"use client";

import * as React from "react";
import { ArrowRight, BookMarked, Building2, FolderOpen, Plus } from "lucide-react";
import { Badge, Button, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type SidebarSection } from "@/lib/store/uiStore";
import { activeDesign, designContent } from "@/lib/designs";
import { floorAreaM2 } from "@/lib/geometry/room";
import { formatArea } from "@/lib/units";
import { DesignThumb, designSummary, money } from "../designs/DesignsPanel";
import { ProductThumb } from "../products/ProductImage";
import { CreateRoomDialog } from "../room/RoomForm";
import type { Room } from "@/lib/types";
import { HouseholdInviteBanner } from "../household/HouseholdSection";
import { OwnerTag, WhoseToggle, useHousehold } from "../household/Whose";

/**
 * The home page: what's in this home at a glance, with a way into each part
 * of the app. Everything shown is worked out from your own rooms, designs,
 * products and saved inspiration.
 */
export function HomePage() {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const allRooms = useProjectStore((s) => s.rooms);
  const products = useProjectStore((s) => s.products);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const ui = useUIStore.getState();
  const [creating, setCreating] = React.useState(false);
  const household = useHousehold();
  if (!project) return null;

  // Every room from every home, the open home's first.
  const projects = useProjectStore.getState().projects;
  const homeOrder = (id: string) => (id === project.id ? -1 : projects.findIndex((p) => p.id === id));
  const rooms = allRooms.filter((r) => household.show(household.ownerOf(r.id))).sort((a, b) => homeOrder(a.projectId) - homeOrder(b.projectId));
  const homes = new Set(rooms.map((r) => r.projectId));
  const homeName = (id: string) => (homes.size > 1 ? projects.find((p) => p.id === id)?.name : undefined);
  const lastRoom = rooms.find((r) => r.id === activeRoomId) ?? [...rooms].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const summaries = rooms.map((r) => designSummary(designContent(r, r.activeDesignId)!, products));
  const recentProducts = products.filter((p) => household.show(household.ownerOf(p.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  const openRoom = (id: string) => {
    const store = useProjectStore.getState();
    const room = store.rooms.find((r) => r.id === id);
    if (room && room.projectId !== store.activeProjectId) store.setActiveProject(room.projectId);
    useProjectStore.getState().setActiveRoom(id);
    ui.setPage("editor");
  };
  const goTo = (section: SidebarSection, opts?: { house?: boolean }) => {
    if (opts?.house) {
      ui.setViewMode("house");
      ui.setPage("editor");
    } else ui.openSection(section);
  };

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overflow-x-hidden bg-canvas" data-testid="home-page">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-5 sm:py-8 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="label-caps mb-2">Home</p>
            <h1 className="break-words font-display text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-[34px]">{homes.size > 1 ? "All your rooms" : project.name}</h1>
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
            <Button onClick={() => ui.openSection("projects")}>
              <FolderOpen className="h-4 w-4" /> Homes
            </Button>
          </div>
        </header>
        <HouseholdInviteBanner className="mt-5" />
        <WhoseToggle className="mt-5" />

        <section className="mt-8">
          <SectionHead title="Rooms" action={rooms.length > 1 ? { label: "See them all in the house view", icon: Building2, onClick: () => goTo("rooms", { house: true }) } : undefined} />
          {rooms.length === 0 ? (
            <p className="text-[13px] text-muted">No rooms yet. Add one with its real measurements to start.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r, i) => (
                <li key={r.id}>
                  <RoomCard room={r} summary={summaries[i]} onOpen={() => openRoom(r.id)} owner={household.ownerOf(r.id)} home={homeName(r.projectId)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 min-w-0">
          <SectionHead title="Your products" action={{ label: products.length ? "See them all" : "Open", icon: BookMarked, onClick: () => { ui.setSidebarSection("products"); ui.setPage(products.length ? "products" : "editor"); } }} />
          {products.length === 0 ? (
            <p className="text-[13px] text-muted">Paste a link from a shop to save a real product with its size, price and photos.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {recentProducts.map((p) => (
                <li key={p.id} className="min-w-0">
                  <button
                    onClick={() => { ui.setSidebarSection("products"); ui.setPage("products"); }}
                    aria-label={`Open ${p.name} in the library`}
                    className="flex w-full min-w-0 items-center gap-3 rounded-lg border border-line bg-surface p-2 text-left hover:border-accent"
                  >
                    <ProductThumb product={p} className="h-10 w-10 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{p.name}</span>
                    {p.price && <span className="shrink-0 text-[12px] tabular-nums text-ink-soft">{money(p.price.amount, p.price.currency)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <CreateRoomDialog open={creating} onOpenChange={(v) => { setCreating(v); }} />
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

function RoomCard({ room, summary, onOpen, owner, home }: { room: Room; summary: ReturnType<typeof designSummary>; onOpen: () => void; owner?: string; home?: string }) {
  const design = activeDesign(room);
  return (
    <button onClick={onOpen} aria-label={`Open ${room.name}`} data-testid="home-room" className="block w-full overflow-hidden rounded-xl border border-line bg-surface text-left transition-colors hover:border-accent">
      <DesignThumb room={room} content={designContent(room, room.activeDesignId)!} />
      <div className="p-3">
        <div className="flex items-center gap-2">
          <span className="flex-1 truncate text-[14px] font-medium text-ink">{room.name}</span>
          <OwnerTag owner={owner} />
          <Badge>{room.designs.length === 1 ? "1 design" : `${room.designs.length} designs`}</Badge>
        </div>
        <p className="mt-0.5 text-[12px] text-muted">
          {home && <span className="text-ink-soft">{home} · </span>}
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



