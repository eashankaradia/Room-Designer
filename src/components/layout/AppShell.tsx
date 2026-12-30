"use client";

import { startCloudSync } from "@/lib/cloud/sync";
import * as React from "react";
import { TooltipProvider } from "@/components/ui";
import { useProjectStore, undo, redo } from "@/lib/store/projectStore";
import { deleteTogether, duplicateTogether } from "../furniture/together";
import { useUIStore, type ViewMode } from "@/lib/store/uiStore";
import { useLive, useLiveClock } from "@/lib/live/liveStore";
import { TopBar } from "./TopBar";
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { Workspace } from "./Workspace";
import { AddProductDialog } from "../products/AddProductDialog";
import { HomePage } from "../home/HomePage";
import { DesignsPage } from "../designs/DesignsPage";
import { ProductsPage } from "../products/ProductsPage";
import { activeLockedForMe } from "@/lib/designs";
import { whenLockRefused } from "@/lib/store/projectStore";
import { ProfileDialog } from "../household/Profile";
import { useCommentSync } from "../share/Comments";
import { ShoppingListDialog } from "../shopping/ShoppingListDialog";
import { ShareDialog } from "../share/ShareDialog";
import { isViewOnly } from "@/lib/share/viewOnly";
import { openShare } from "@/lib/share/shares";
import { brightRoom, startVisitorView } from "@/lib/share/visitorStart";
import { isTestRoom } from "@/lib/testRoom/isTestRoom";
import type { Project } from "@/lib/types";

export function AppShell() {
  const leftOpen = useUIStore((s) => s.sidebarOpen);
  const setLeftOpen = useUIStore((s) => s.setSidebarOpen);
  const [rightOpen, setRightOpen] = React.useState(false);

  // on a phone the properties cover the plan: drawing on it needs them out of the way
  React.useEffect(
    () =>
      useUIStore.subscribe((s, was) => {
        if (s.planTool !== "select" && (s.planTool !== was.planTool || s.areaEdit !== was.areaEdit)) setRightOpen(false);
      }),
    [],
  );

  const viewOnly = isViewOnly();
  const shared = useSharedLink(viewOnly);

  React.useEffect(() => {
    // a read-only link shows only what was shared, and saves nothing
    if (viewOnly) return;
    if (isTestRoom()) return void import("@/lib/testRoom/open").then((m) => m.openTestRoom());
    useProjectStore.getState().ensureProject();
    startCloudSync();
    // Loading saved work should not be undoable.
    useProjectStore.temporal.getState().clear();
    whenLockRefused(() => useUIStore.getState().nudgeLock());
    return () => whenLockRefused(null);
  }, [viewOnly]);

  useCommentSync(shared === "ready");
  useKeyboardShortcuts();
  useLiveClock();

  // The home page shows when the home has rooms; opening or creating a room goes to the editor.
  const page = useUIStore((s) => s.page);
  const hasRooms = useProjectStore((s) => s.rooms.some((r) => r.projectId === s.activeProjectId));
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  // Before the first room there is nothing for the menu or the properties panel to show.
  const firstRun = useProjectStore((s) => s.rooms.length === 0);
  const viewMode = useUIStore((s) => s.viewMode);
  // the day plays in 3D: going to the plan, the home page or anywhere else ends it
  const live = useUIStore((s) => s.live);
  const presenting = useUIStore((s) => !!s.presenting);
  const presentingHouse = useUIStore((s) => s.presentingHouse);
  // nothing but the view, while the day plays or a garden is being shown off
  const bare = live || presenting;
  React.useEffect(() => {
    if (live && (page !== "editor" || viewMode === "plan")) useLive.getState().stop();
  }, [live, page, viewMode]);
  React.useEffect(() => () => useLive.getState().stop(), []);
  React.useEffect(() => {
    if (presenting && (page !== "editor" || viewMode === "plan" || (viewMode === "house") !== presentingHouse)) useUIStore.getState().present(null);
  }, [presenting, presentingHouse, page, viewMode]);
  // The properties panel is about the room on screen, so it shows only in the room editor.
  const showRight = !bare && !firstRun && page === "editor" && viewMode !== "house";
  // opening a room goes to the editor; switching homes (which changes the room too) stays on the home view
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const lastRoom = React.useRef({ room: activeRoomId, project: activeProjectId });
  React.useEffect(() => {
    const last = lastRoom.current;
    if (last.room !== activeRoomId && activeRoomId && last.project === activeProjectId) useUIStore.getState().setPage("editor");
    lastRoom.current = { room: activeRoomId, project: activeProjectId };
  }, [activeRoomId, activeProjectId]);

  if (viewOnly && shared !== "ready") return <SharedLinkState state={shared} />;
  if (viewOnly)
    return (
      <TooltipProvider>
        <div className="flex h-dvh flex-col bg-canvas text-ink" data-testid="view-only">
          {!bare && <TopBar bare viewOnly onToggleLeft={() => {}} onToggleRight={() => {}} />}
          <div className="relative flex min-h-0 flex-1">
            <main className="relative min-w-0 flex-1">
              <Workspace />
              {page === "home" && hasRooms && <HomePage />}
              {page === "designs" && hasRooms && <DesignsPage />}
            </main>
          </div>
        </div>
      </TooltipProvider>
    );

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col bg-canvas text-ink">
        {!bare && <TopBar bare={firstRun} showRight={showRight} onToggleLeft={() => setLeftOpen(!leftOpen)} onToggleRight={() => setRightOpen((v) => !v)} />}
        <div className="relative flex min-h-0 flex-1">
          {!firstRun && !bare && <LeftSidebar open={leftOpen} onClose={() => setLeftOpen(false)} />}
          <main className="relative min-w-0 flex-1">
            <Workspace />
            {page === "home" && hasRooms && <HomePage />}
            {page === "designs" && hasRooms && <DesignsPage />}
            {page === "products" && <ProductsPage />}
          </main>
          {showRight && <RightPanel open={rightOpen} onClose={() => setRightOpen(false)} />}
        </div>
        <ShoppingListDialog />
        <AddProductDialog />
        <ProfileDialog />
        <ShareDialog />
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
      // the page of pieces to add covers the room: keys there mustn't change it
      if (useUIStore.getState().browse) return;
      if (useUIStore.getState().presenting) {
        // walking has its own keys; nothing here may change the garden
        if (typing || mod || e.altKey || document.querySelector("[role=dialog]")) return;
        if (e.key === "Escape") useUIStore.getState().present(null);
        else if (VIEW_KEYS[e.key]) useUIStore.getState().setViewMode(VIEW_KEYS[e.key]);
        return;
      }
      const day = useLive.getState();
      if (day.on) {
        // only for looking at: play, pause, leave and change the view, and nothing else
        if (typing || mod || e.altKey) return;
        if (e.key === "Escape") day.stop();
        else if (e.key === " " && el?.tagName !== "BUTTON") {
          e.preventDefault();
          day.setPlaying(!day.playing);
        } else if (VIEW_KEYS[e.key]) useUIStore.getState().setViewMode(VIEW_KEYS[e.key]);
        return;
      }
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
  const { activeRoomId, rooms, updateFurniture } = useProjectStore.getState();
  const id = ui.selection.id;
  const room = rooms.find((r) => r.id === activeRoomId);
  const item = room?.furniture.find((f) => f.id === id);
  if (!activeRoomId || !room || !item) return false;
  // someone else locked this design: nothing to move, copy or delete
  if (activeLockedForMe(room)) return false;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === "d") {
    e.preventDefault();
    duplicateTogether(activeRoomId, id);
    return true;
  }
  if (mod || e.altKey) return false;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    if (!item.locked) {
      deleteTogether(activeRoomId, id);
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

type SharedState = "loading" | "missing" | "error" | "ready";

/** On a read-only link: load what was shared into this page (and nowhere else). */
function useSharedLink(viewOnly: boolean): SharedState {
  const [state, setState] = React.useState<SharedState>("loading");
  React.useEffect(() => {
    if (!viewOnly) return;
    let live = true;
    let stop = () => {};
    openShare()
      .then((c) => {
        if (!live) return;
        if (!c || !c.rooms.length) return setState("missing");
        const room = c.kind === "room" ? (c.rooms.find((r) => r.id === c.target) ?? c.rooms[0]) : c.rooms[0];
        const now = new Date().toISOString();
        const projects: Project[] = c.homes.length ? c.homes : [{ id: room.projectId, name: c.name || "Home", createdAt: now, updatedAt: now }];
        // straight into the store, past the read-only guard; nothing here is saved
        useProjectStore.setState({ projects, rooms: c.rooms.map(brightRoom), products: c.products, schemes: [], inspiration: [], activeProjectId: room.projectId, activeRoomId: room.id });
        useProjectStore.temporal.getState().clear();
        stop = startVisitorView();
        const ui = useUIStore.getState();
        ui.setViewMode("dollhouse");
        ui.setPage(c.kind === "home" ? "home" : "editor");
        document.title = `${c.kind === "home" ? projects[0].name : room.name} · Room Designer`;
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
      stop();
    };
  }, [viewOnly]);
  return viewOnly ? state : "ready";
}

function SharedLinkState({ state }: { state: SharedState }) {
  return (
    <div className="flex h-dvh items-center justify-center bg-canvas px-6 text-center" data-testid="shared-link-state">
      <div className="max-w-sm">
        <p className="font-display text-xl text-ink">
          {state === "loading" ? "Opening the shared home…" : state === "missing" ? "This link isn't shared any more" : "Couldn't open this link"}
        </p>
        <p className="mt-2 text-[13px] text-muted">
          {state === "loading"
            ? "Just a moment."
            : state === "missing"
              ? "Whoever sent it has turned it off, or it was typed wrong. Ask them for a new one."
              : "Check your connection and try again."}
        </p>
      </div>
    </div>
  );
}
