"use client";

import { startCloudSync } from "@/lib/cloud/sync";
import * as React from "react";
import { TooltipProvider } from "@/components/ui";
import { useProjectStore, undo, redo } from "@/lib/store/projectStore";
import { useUIStore, type ViewMode } from "@/lib/store/uiStore";
import { TopBar } from "./TopBar";
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { Workspace } from "./Workspace";
import { AddProductDialog } from "../products/AddProductDialog";
import { HomePage } from "../home/HomePage";
import { ProductsPage } from "../products/ProductsPage";
import { activeLockedForMe } from "@/lib/designs";
import { whenLockRefused } from "@/lib/store/projectStore";
import { ProfileDialog } from "../household/Profile";

export function AppShell() {
  const leftOpen = useUIStore((s) => s.sidebarOpen);
  const setLeftOpen = useUIStore((s) => s.setSidebarOpen);
  const [rightOpen, setRightOpen] = React.useState(false);

  React.useEffect(() => {
    useProjectStore.getState().ensureProject();
    startCloudSync();
    // Loading saved work should not be undoable.
    useProjectStore.temporal.getState().clear();
    whenLockRefused(() => useUIStore.getState().nudgeLock());
    return () => whenLockRefused(null);
  }, []);

  useKeyboardShortcuts();

  // The home page shows when the home has rooms; opening or creating a room goes to the editor.
  const page = useUIStore((s) => s.page);
  const hasRooms = useProjectStore((s) => s.rooms.some((r) => r.projectId === s.activeProjectId));
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  // Before the first room there is nothing for the menu or the properties panel to show.
  const firstRun = useProjectStore((s) => s.rooms.length === 0);
  const viewMode = useUIStore((s) => s.viewMode);
  // The properties panel is about the room on screen, so it shows only in the room editor.
  const showRight = !firstRun && page === "editor" && viewMode !== "house";
  const lastRoom = React.useRef(activeRoomId);
  React.useEffect(() => {
    if (lastRoom.current !== activeRoomId && activeRoomId) useUIStore.getState().setPage("editor");
    lastRoom.current = activeRoomId;
  }, [activeRoomId]);

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col bg-canvas text-ink">
        <TopBar bare={firstRun} showRight={showRight} onToggleLeft={() => setLeftOpen(!leftOpen)} onToggleRight={() => setRightOpen((v) => !v)} />
        <div className="relative flex min-h-0 flex-1">
          {!firstRun && <LeftSidebar open={leftOpen} onClose={() => setLeftOpen(false)} />}
          <main className="relative min-w-0 flex-1">
            <Workspace />
            {page === "home" && hasRooms && <HomePage />}
            {page === "products" && <ProductsPage />}
          </main>
          {showRight && <RightPanel open={rightOpen} onClose={() => setRightOpen(false)} />}
        </div>
        <AddProductDialog />
        <ProfileDialog />
      </div>
    </TooltipProvider>
  );
}

const VIEW_KEYS: Record<string, ViewMode> = { "1": "orbit", "2": "dollhouse", "3": "top", "4": "walk", "5": "plan", "6": "house" };

function useKeyboardShortcuts() {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || el.getAttribute("role") === "combobox");
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        if (typing) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        if (typing) return;
        e.preventDefault();
        redo();
        return;
      }
      if (typing) return;
      const ui = useUIStore.getState();
      if (furnitureShortcut(e, ui)) return;
      if (mod || e.altKey) return;
      if (e.key === "Escape") {
        ui.setPreview(null);
        ui.setGuides([]);
        ui.select(null);
      }
      else if ((e.key === "Delete" || e.key === "Backspace") && ui.selection?.kind === "feature" && ui.viewMode !== "house") {
        const { activeRoomId, rooms, deleteFeature } = useProjectStore.getState();
        const sel = ui.selection;
        const feature = rooms.find((r) => r.id === activeRoomId)?.features.find((f) => f.id === sel.id);
        if (activeRoomId && feature && !feature.locked) {
          e.preventDefault();
          deleteFeature(activeRoomId, feature.id);
          ui.select(null);
        }
      } else if (VIEW_KEYS[e.key] && ui.viewMode !== "walk") {
        ui.setViewMode(VIEW_KEYS[e.key]);
      } else if (VIEW_KEYS[e.key] && ui.viewMode === "walk" && e.key !== "4") {
        ui.setViewMode(VIEW_KEYS[e.key]);
      } else if (e.key.toLowerCase() === "f" && ui.viewMode !== "walk") {
        ui.requestFrame();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Shortcuts that act on the selected piece of furniture. Returns true when handled. */
function furnitureShortcut(e: KeyboardEvent, ui: ReturnType<typeof useUIStore.getState>): boolean {
  if (ui.selection?.kind !== "furniture" || ui.viewMode === "walk" || ui.viewMode === "house") return false;
  const { activeRoomId, rooms, updateFurniture, duplicateFurniture, deleteFurniture } = useProjectStore.getState();
  const id = ui.selection.id;
  const room = rooms.find((r) => r.id === activeRoomId);
  const item = room?.furniture.find((f) => f.id === id);
  if (!activeRoomId || !room || !item) return false;
  // someone else locked this design: nothing to move, copy or delete
  if (activeLockedForMe(room)) return false;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === "d") {
    e.preventDefault();
    const copy = duplicateFurniture(activeRoomId, id);
    if (copy) ui.select({ kind: "furniture", id: copy });
    return true;
  }
  if (mod || e.altKey) return false;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    if (!item.locked) {
      deleteFurniture(activeRoomId, id);
      ui.select(null);
    }
    return true;
  }
  if (item.locked) return false;
  const arrow = ARROWS[e.key];
  if (arrow) {
    e.preventDefault();
    // Arrows move in plan directions: up is north, right is east.
    const step = e.shiftKey ? 10 : 1;
    updateFurniture(activeRoomId, id, { xCm: Math.round((item.xCm + arrow[0] * step) * 10) / 10, zCm: Math.round((item.zCm + arrow[1] * step) * 10) / 10 });
    return true;
  }
  const k = e.key.toLowerCase();
  if (k === "r") {
    const d = item.rotationDeg + (e.shiftKey ? -90 : 90);
    updateFurniture(activeRoomId, id, { rotationDeg: ((d % 360) + 360) % 360 });
    return true;
  }
  if (k === "g") return ui.setGizmo("move"), true;
  if (k === "s") return ui.setGizmo("resize"), true;
  return false;
}
