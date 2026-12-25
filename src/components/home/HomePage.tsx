"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowRight, BookMarked, Box, Check, ChevronDown, FolderOpen, Map as MapIcon, Maximize2, MessageSquare, Plus, Share2 } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { floorAreaM2 } from "@/lib/geometry/room";
import { formatArea } from "@/lib/units";
import { floorsInUse, isOutside, type Storey } from "@/lib/house";
import { DesignCycler } from "../designs/DesignCycler";
import { designSummary, money, moneyAll } from "../designs/DesignsPanel";
import { ProductThumb } from "../products/ProductImage";
import { CreateRoomDialog } from "../room/RoomForm";
import { CreateGardenDialog } from "../garden/GardenForm";
import { Trees } from "lucide-react";
import type { Room } from "@/lib/types";
import { HouseholdInviteBanner } from "../household/HouseholdSection";
import { OwnerTag, WhoseToggle, useHousehold } from "../household/Whose";
import { House3D, HousePlan, RoomPlanFit, useShownFloor } from "../house/HouseView";
import { useCommentCount } from "../share/Comments";
import { SafeBoundary } from "../ui/SafeBoundary";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useShareStore } from "@/lib/share/shares";

/**
 * The home view: the house in 3D and on a plan, then every room of this home
 * as a tile of the same size with its floor plan, then your products.
 */
export function HomePage() {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const allRooms = useProjectStore((s) => s.rooms);
  const products = useProjectStore((s) => s.products);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const ui = useUIStore.getState();
  const [creating, setCreating] = React.useState(false);
  const [creatingGarden, setCreatingGarden] = React.useState(false);
  const household = useHousehold();
  const viewOnly = isViewOnly();
  if (!project) return null;

  const rooms = allRooms.filter((r) => r.projectId === project.id && (viewOnly || household.show(household.ownerOf(r.id))));
  const lastRoom = rooms.find((r) => r.id === activeRoomId) ?? [...rooms].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const summaries = rooms.map((r) => designSummary(r, r.activeDesignId, products));
  const recentProducts = products.filter((p) => household.show(household.ownerOf(p.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  const openRoom = (id: string) => {
    useProjectStore.getState().setActiveRoom(id);
    ui.select(null);
    if (ui.viewMode === "house" || ui.viewMode === "plan") ui.setViewMode("dollhouse");
    ui.setPage("editor");
  };
  const openHouse = () => {
    if (!activeRoomId || !rooms.some((r) => r.id === activeRoomId)) useProjectStore.getState().setActiveRoom(rooms[0]?.id ?? null);
    ui.setViewMode("house");
    ui.setPage("editor");
  };

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overflow-x-hidden bg-canvas" data-testid="home-page">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-5 sm:py-8 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="label-caps mb-2">{viewOnly ? "Shared with you · view only" : "Home"}</p>
            {viewOnly ? (
              <h1 className="break-words font-display text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-[34px]">{project.name}</h1>
            ) : (
              <HomeSwitcher name={project.name} />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {lastRoom && (
              <Button variant="primary" onClick={() => openRoom(lastRoom.id)}>
                {viewOnly ? "Look inside" : "Continue with"} {lastRoom.name} <ArrowRight className="h-4 w-4" />
              </Button>
            )}
            {!viewOnly && (
              <>
                <Button onClick={() => setCreatingGarden(true)}>
                  <Trees className="h-4 w-4" /> Add a garden
                </Button>
                <Button onClick={() => setCreating(true)}>
                  <Plus className="h-4 w-4" /> Add a room
                </Button>
                <Button onClick={() => useShareStore.getState().openDialog("home")} data-testid="share-home">
                  <Share2 className="h-4 w-4" /> Share
                </Button>
              </>
            )}
          </div>
        </header>
        {!viewOnly && <HouseholdInviteBanner className="mt-5" />}
        {!viewOnly && <WhoseToggle className="mt-5" />}

        {rooms.length > 0 && (
          <section className="mt-8" data-testid="home-house">
            <SectionHead title="Your house" action={{ label: "Open the house view", icon: Maximize2, onClick: openHouse }} />
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <HousePane title="3D" icon={Box} testId="home-house-3d">
                <SafeBoundary name="House in 3D">
                  <House3DPane rooms={rooms} onOpen={openRoom} />
                </SafeBoundary>
              </HousePane>
              <HousePane title="Floor plan" icon={MapIcon} testId="home-house-plan">
                <HousePlanPane rooms={rooms} onOpen={openRoom} />
              </HousePane>
            </div>
          </section>
        )}

        <section className="mt-8">
          <SectionHead title="Rooms" />
          {rooms.length === 0 ? (
            <p className="text-[13px] text-muted">No rooms yet. Add one with its real measurements to start.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {rooms.map((r, i) => (
                <li key={r.id} className="min-w-0">
                  <RoomTile room={r} summary={summaries[i]} onOpen={() => openRoom(r.id)} owner={viewOnly ? undefined : household.ownerOf(r.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {!viewOnly && (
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
        )}
      </div>
      {!viewOnly && <CreateGardenDialog open={creatingGarden} onOpenChange={setCreatingGarden} />}
      {!viewOnly && <CreateRoomDialog open={creating} onOpenChange={(v) => { setCreating(v); }} />}
    </div>
  );
}

/** The home's name, with a switch to your other homes and a way to manage them. */
function HomeSwitcher({ name }: { name: string }) {
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const household = useHousehold();
  const homes = projects.filter((p) => p.id === activeProjectId || household.show(household.ownerOf(p.id)));
  const item = "flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Switch home" className="-ml-1 flex min-w-0 items-center gap-1.5 rounded-lg px-1 text-left hover:bg-panel">
          <h1 className="break-words font-display text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-[34px]">{name}</h1>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={6} align="start" className="z-50 max-h-[70vh] min-w-[240px] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-float">
          {homes.map((p) => (
            <DropdownMenu.Item key={p.id} onSelect={() => openHome(p.id)} className={item}>
              <span className="w-4">{p.id === activeProjectId && <Check className="h-3.5 w-3.5 text-accent" />}</span>
              <span className="flex-1 truncate">{p.name}</span>
              <OwnerTag owner={household.ownerOf(p.id)} />
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item onSelect={() => useUIStore.getState().openSection("projects")} className={item}>
            <FolderOpen className="h-3.5 w-3.5" /> Add or rename homes…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Go to a home's home view. */
export function openHome(projectId: string) {
  const store = useProjectStore.getState();
  if (store.activeProjectId !== projectId) store.setActiveProject(projectId);
  const ui = useUIStore.getState();
  ui.select(null);
  ui.setPage("home");
}

function HousePane({ title, icon: Icon, testId, children }: { title: string; icon: React.ElementType; testId: string; children: React.ReactNode }) {
  return (
    <div className="relative h-[280px] overflow-hidden rounded-xl border border-line bg-[#f2eee7] sm:h-[360px]" data-testid={testId}>
      {children}
      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/92 px-2.5 py-1 text-[11.5px] font-medium text-ink-soft shadow-soft">
        <Icon className="h-3.5 w-3.5" /> {title}
      </span>
    </div>
  );
}

/** Small floor buttons in the corner of a pane, when there is more than one floor. */
function FloorPills<T extends Storey | null>({ label, levels, value, onChange }: { label: string; levels: T[]; value: T; onChange: (l: T) => void }) {
  if (levels.filter((l) => l !== null).length < 2) return null;
  return (
    <div role="radiogroup" aria-label={label} className="absolute right-2 top-2 flex max-w-[calc(100%-6.5rem)] gap-1 overflow-x-auto rounded-full border border-line bg-surface/92 p-0.5 shadow-soft">
      {levels.map((l) => (
        <button key={String(l)} role="radio" aria-checked={l === value} onClick={() => onChange(l)} className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px]", l === value ? "bg-ink text-canvas" : "text-ink-soft hover:bg-panel")}>
          {l === null ? "All" : l === "outside" ? "Outside" : l === 0 ? "Ground" : Number(l) < 0 ? "Basement" : `Floor ${l}`}
        </button>
      ))}
    </div>
  );
}

/** The house in 3D: all of it, or one floor at a time. */
function House3DPane({ rooms, onOpen }: { rooms: Room[]; onOpen: (id: string) => void }) {
  const { floors, floor, setFloor } = useShownFloor(rooms);
  return (
    <>
      <House3D rooms={rooms} floor={floor} onOpen={onOpen} />
      <FloorPills<number | null> label="Floor shown" levels={[null, ...floors]} value={floor} onChange={setFloor} />
    </>
  );
}

/** The plan of every room, one storey at a time; tap a room to open it. Nothing moves here. */
function HousePlanPane({ rooms, onOpen }: { rooms: Room[]; onOpen: (id: string) => void }) {
  const levels: Storey[] = floorsInUse(rooms.filter((r) => !isOutside(r)));
  if (rooms.some(isOutside)) levels.push("outside");
  const [level, setLevel] = React.useState<Storey>(levels.includes(0) ? 0 : levels[0]);
  return (
    <>
      <HousePlan rooms={rooms} level={level} locked activeRoomId={null} onPick={onOpen} onOpen={onOpen} padding={0.04} inPage />
      <FloorPills label="Storey" levels={levels} value={level} onChange={setLevel} />
    </>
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

/** One room: the same size as every other, with its floor plan fitted inside. */
function RoomTile({ room, summary, onOpen, owner }: { room: Room; summary: ReturnType<typeof designSummary>; onOpen: () => void; owner?: string }) {
  const comments = useCommentCount(room.id);
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-accent">
      <button onClick={onOpen} aria-label={`Open ${room.name}`} data-testid="home-room" className="flex w-full flex-1 flex-col text-left">
        <div className="relative aspect-[4/3] w-full bg-[#f2eee7]">
          <RoomPlanFit room={room} className="absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)]" />
        </div>
        <div className="w-full flex-1 border-t border-line p-2.5">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{room.name}</span>
            <OwnerTag owner={owner} />
            {comments > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-accent" aria-label={comments === 1 ? "1 comment" : `${comments} comments`} data-testid="tile-comments">
                <MessageSquare className="h-3 w-3" /> {comments}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-muted">
            {room.lengthCm} × {room.widthCm} cm · {formatArea(floorAreaM2(room))}
          </p>
          <p className="mt-0.5 truncate text-[11.5px] text-ink-soft">
            {summary.pieces} {summary.pieces === 1 ? "piece" : "pieces"}
            {summary.fresh > 0 && `, ${summary.fresh} new`}
            {summary.totals.length > 0 && ` (${moneyAll(summary.totals)})`}
          </p>
        </div>
      </button>
      <DesignCycler room={room} className="mx-1.5 mb-1.5" />
    </div>
  );
}
