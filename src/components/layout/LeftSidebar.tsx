"use client";

import * as React from "react";
import {
  Armchair,
  ChevronDown,
  Copy,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Palette,
  Lightbulb,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button, Dialog, IconButton, TextInput, Tooltip, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type SidebarSection } from "@/lib/store/uiStore";
import { floorAreaM2 } from "@/lib/geometry/room";
import { DesignCycler } from "../designs/DesignCycler";
import { DesignsPanel } from "../designs/DesignsPanel";
import { CreateRoomDialog } from "../room/RoomForm";
import { CreateGardenDialog } from "../garden/GardenForm";
import { Trees } from "lucide-react";
import { LightingPanel } from "../room/LightingPanel";
import { MaterialsPanel } from "../room/MaterialsPanel";
import { ReferencesPanel } from "../reference/ReferencesPanel";
import { InspirationPanel } from "../inspiration/InspirationPanel";
import { SettingsPanel } from "../room/SettingsPanel";
import { ProductLibraryPanel } from "../products/ProductLibraryPanel";
import { OwnerTag, WhoseToggle, useHousehold } from "../household/Whose";
import { useFold } from "@/lib/store/foldStore";
import { FloorMenu } from "../house/FloorPicker";
import { levelName } from "@/lib/house";
import { openHome } from "../home/HomePage";

type NavItem =
  | { id: SidebarSection; label: string; icon: React.ElementType }
  | { id: string; label: string; icon: React.ElementType; phase: string; note: string };

// Only the places you go to on purpose. The other panels open from the button that needs them
// (designs from the room name, finishes from the room panel, lighting from the bulb, photos from
// More tools, homes and rooms from Home), with a way back.
const NAV: NavItem[] = [
  { id: "rooms", label: "Rooms", icon: LayoutGrid },
  { id: "products", label: "Your products", icon: Armchair },
  { id: "inspiration", label: "Inspiration", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
];

const PANEL_TITLE: Partial<Record<SidebarSection, { title: string; icon: React.ElementType }>> = {
  projects: { title: "Homes", icon: FolderOpen },
  designs: { title: "Designs", icon: Layers },
  materials: { title: "Materials and finishes", icon: Palette },
  lighting: { title: "Lighting", icon: Lightbulb },
  references: { title: "Room photos", icon: ImageIcon },
};

export function LeftSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const section = useUIStore((s) => s.sidebarSection);

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-ink/20 lg:hidden" onClick={onClose} />}
      <aside
        aria-label="Navigation"
        className={cx(
          "z-40 flex w-[280px] shrink-0 flex-col border-r border-line bg-surface",
          "fixed inset-y-0 left-0 transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0 shadow-float" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-4 pt-3 lg:hidden">
          <span className="label-caps">Menu</span>
          <IconButton label="Close menu" onClick={onClose} size="sm">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <MainMenu onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {PANEL_TITLE[section] && <PanelBack section={section} />}
          {section === "projects" && <ProjectsPanel />}
          {section === "rooms" && <RoomsPanel />}
          {section === "designs" && <DesignsPanel />}
          {(section === "furniture" || section === "products") && (
            <>
              <ProductLibraryPanel />
            </>
          )}
          {section === "materials" && <MaterialsPanel />}
          {section === "lighting" && <LightingPanel />}
          {section === "references" && <ReferencesPanel />}
          {section === "inspiration" && <InspirationPanel />}
          {section === "settings" && <SettingsPanel />}
        </div>
      </aside>
    </>
  );
}

/**
 * The places you go to on purpose. It folds to a row of icons, so the panel
 * underneath gets the room; the fold is remembered on this device.
 */
function MainMenu({ onClose }: { onClose: () => void }) {
  const section = useUIStore((s) => s.sidebarSection);
  const setSection = useUIStore((s) => s.setSidebarSection);
  const page = useUIStore((s) => s.page);
  const setPage = useUIStore((s) => s.setPage);
  const { folded, toggle } = useFold("menu:main");
  const items = [
    { id: "home" as const, label: "Home", icon: Home, active: page === "home", go: () => setPage("home") },
    ...NAV.filter((n): n is Extract<NavItem, { id: SidebarSection }> => !("phase" in n)).map((item) => ({
      id: item.id,
      label: item.label,
      icon: item.icon,
      active: page !== "home" && (section === item.id || (item.id === "products" && section === "furniture")),
      go: () => {
        setSection(item.id);
        setPage("editor");
      },
    })),
  ];
  const fold = (
    <IconButton size="sm" label={folded ? "Open the menu" : "Fold the menu"} onClick={toggle} data-testid="menu-fold">
      <ChevronDown className={cx("h-4 w-4 transition-transform", folded && "-rotate-90")} />
    </IconButton>
  );
  if (folded)
    return (
      <nav className="flex items-center gap-0.5 border-b border-line p-2" data-folded>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Tooltip key={item.id} content={item.label}>
              <button
                onClick={() => {
                  item.go();
                  onClose();
                }}
                aria-label={item.label}
                aria-current={item.active ? "page" : undefined}
                className={cx("flex h-9 w-9 items-center justify-center rounded-lg transition-colors", item.active ? "bg-panel text-accent" : "text-ink-soft hover:bg-panel/70 hover:text-ink")}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </Tooltip>
          );
        })}
        <span className="ml-auto">{fold}</span>
      </nav>
    );
  return (
    <nav className="space-y-0.5 border-b border-line p-2">
      <div className="flex items-center justify-between pb-0.5 pl-2.5">
        <span className="label-caps">Menu</span>
        {fold}
      </div>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={() => {
              item.go();
              if (item.id === "home") onClose();
            }}
            aria-current={item.active ? "page" : undefined}
            className={cx(
              "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors",
              item.active ? "bg-panel font-medium text-ink" : "text-ink-soft hover:bg-panel/70 hover:text-ink",
            )}
          >
            <Icon className={cx("h-4 w-4", item.active ? "text-accent" : "")} strokeWidth={1.75} />
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

/** The header of a panel opened from elsewhere: what it is, and a way back to the rooms list. */
function PanelBack({ section }: { section: SidebarSection }) {
  const meta = PANEL_TITLE[section]!;
  const Icon = meta.icon;
  const setSection = useUIStore((s) => s.setSidebarSection);
  const setOpen = useUIStore((s) => s.setSidebarOpen);
  return (
    <div className="flex items-center gap-2 border-b border-line bg-panel/50 px-3 py-2" data-testid="panel-back">
      <Icon className="h-4 w-4 text-accent" strokeWidth={1.75} />
      <span className="flex-1 text-[13px] font-medium text-ink">{meta.title}</span>
      <IconButton
        size="sm"
        label="Close this panel"
        onClick={() => {
          setSection("rooms");
          setOpen(false);
        }}
      >
        <X className="h-4 w-4" />
      </IconButton>
    </div>
  );
}

/* --------------------------------- Projects -------------------------------- */

function ProjectsPanel() {
  const projects = useProjectStore((s) => s.projects);
  const rooms = useProjectStore((s) => s.rooms);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const { addProject, renameProject, deleteProject } = useProjectStore.getState();
  const setSection = useUIStore((s) => s.setSidebarSection);
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState("");
  const [editing, setEditing] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<string | null>(null);
  const household = useHousehold();

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">{household.shared ? "Homes" : "My homes"}</h2>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-3.5 w-3.5" /> New
        </Button>
      </div>
      <WhoseToggle className="mb-2" />
      <ul className="space-y-1.5">
        {projects.filter((p) => p.id === activeProjectId || household.show(household.ownerOf(p.id))).map((p) => {
          const count = rooms.filter((r) => r.projectId === p.id).length;
          const active = p.id === activeProjectId;
          return (
            <li key={p.id}>
              <div className={cx("group flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors", active ? "border-line-strong bg-panel" : "border-transparent hover:bg-panel/60")}>
                {editing === p.id ? (
                  <TextInput
                    autoFocus
                    defaultValue={p.name}
                    aria-label="Project name"
                    onBlur={(e) => {
                      if (e.target.value.trim()) renameProject(p.id, e.target.value.trim());
                      setEditing(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      if (e.key === "Escape") setEditing(null);
                    }}
                  />
                ) : (
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      // a home opens on its home view: the house in 3D and on a plan, and its rooms
                      openHome(p.id);
                      setSection("rooms");
                      useUIStore.getState().setSidebarOpen(false);
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-ink">{p.name}</span>
                      <OwnerTag owner={household.ownerOf(p.id)} />
                    </span>
                    <span className="text-[11.5px] text-muted">
                      {count} {count === 1 ? "room" : "rooms"}
                    </span>
                  </button>
                )}
                <div className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                  <IconButton size="sm" label="Rename project" onClick={() => setEditing(p.id)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton size="sm" label="Delete project" onClick={() => setConfirmDelete(p.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={creating} onOpenChange={setCreating} title="New home" description="A home holds all of its rooms, which you can see together in the house view." width="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addProject(name || "Untitled project");
            setName("");
            setCreating(false);
            setSection("rooms");
          }}
          className="space-y-4"
        >
          <TextInput autoFocus placeholder="e.g. Our flat" value={name} onChange={(e) => setName(e.target.value)} aria-label="Home name" />
          <div className="flex justify-end">
            <Button type="submit" variant="primary">
              Create home
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(v) => !v && setConfirmDelete(null)}
        title="Delete home?"
        body="This deletes the home and all of its rooms from this device. You can undo straight after with Ctrl+Z."
        confirmLabel="Delete home"
        onConfirm={() => {
          if (confirmDelete) deleteProject(confirmDelete);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}

/* ----------------------------------- Rooms --------------------------------- */

function RoomsPanel() {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const allRooms = useProjectStore((s) => s.rooms);
  const rooms = allRooms.filter((r) => r.projectId === activeProjectId);
  // listed floor by floor, top floor first, once the home has more than one
  const floors = [...new Set(rooms.map((r) => r.house.level))].sort((a, b) => b - a);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const { setActiveRoom, duplicateRoom, deleteRoom } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const requestFrame = useUIStore((s) => s.requestFrame);
  const [creatingGarden, setCreatingGarden] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState<string | null>(null);

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">Rooms</h2>
        <div className="flex gap-1.5">
          <Button size="sm" onClick={() => setCreatingGarden(true)}>
            <Trees className="h-3.5 w-3.5" /> Garden
          </Button>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="h-3.5 w-3.5" /> New room
          </Button>
        </div>
      </div>
      {rooms.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-[12.5px] text-muted">
          No rooms yet. Create one from its real measurements.
        </p>
      ) : (
        <div className="space-y-4">
          {floors.map((level) => {
            const onFloor = rooms.filter((r) => r.house.level === level);
            return (
              <section key={level} aria-label={levelName(level)}>
                {floors.length > 1 && <h3 className="mb-1 px-3 text-[11.5px] font-medium text-muted">{levelName(level)}</h3>}
                <ul className="space-y-1.5">
                  {onFloor.map((r) => {
                    const active = r.id === activeRoomId;
                    return (
                      <li key={r.id}>
                        <div className={cx("group rounded-xl border px-3 py-2.5 transition-colors", active ? "border-line-strong bg-panel" : "border-transparent hover:bg-panel/60")}>
                          <div className="flex items-center gap-3">
                            <RoomThumb length={r.lengthCm} width={r.widthCm} active={active} />
                            <button
                              className="min-w-0 flex-1 text-left"
                              onClick={() => {
                                setActiveRoom(r.id);
                                select(null);
                                requestFrame();
                              }}
                            >
                              <span className="block truncate text-[13px] font-medium text-ink">{r.name}</span>
                              <span className="flex flex-wrap gap-x-2 text-[11.5px] tabular-nums text-muted">
                                <span>{r.lengthCm} × {r.widthCm} cm</span>
                                <span>{floorAreaM2(r).toFixed(1)} m²</span>
                              </span>
                            </button>
                            <div className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                              <FloorMenu room={r} />
                              <IconButton size="sm" label="Duplicate room" onClick={() => duplicateRoom(r.id)}>
                                <Copy className="h-3.5 w-3.5" />
                              </IconButton>
                              <IconButton size="sm" label="Delete room" onClick={() => setConfirmDelete(r.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </IconButton>
                            </div>
                          </div>
                          <DesignCycler room={r} className="mt-1.5" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <CreateRoomDialog open={creating} onOpenChange={setCreating} />
      <CreateGardenDialog open={creatingGarden} onOpenChange={setCreatingGarden} />
      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(v) => !v && setConfirmDelete(null)}
        title="Delete room?"
        body="This removes the room and its architecture. You can undo straight after with Ctrl+Z."
        confirmLabel="Delete room"
        onConfirm={() => {
          if (confirmDelete) deleteRoom(confirmDelete);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}

function RoomThumb({ length, width, active }: { length: number; width: number; active: boolean }) {
  const max = Math.max(length, width);
  const w = (length / max) * 26;
  const h = (width / max) * 26;
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill={active ? "#efe5d7" : "#f3efe8"} />
      <rect x={16 - w / 2} y={16 - h / 2} width={w} height={h} fill="none" stroke={active ? "#9c7653" : "#8f8173"} strokeWidth="1.6" rx="1" />
    </svg>
  );
}

export function ConfirmDialog({ open, onOpenChange, title, body, confirmLabel, onConfirm }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; body: string; confirmLabel: string; onConfirm: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} width="max-w-sm">
      <p className="text-[13px] text-ink-soft">{body}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
