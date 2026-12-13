"use client";

import * as React from "react";
import { TooltipProvider } from "@/components/ui";
import { useProjectStore, undo, redo } from "@/lib/store/projectStore";
import { useUIStore, type ViewMode } from "@/lib/store/uiStore";
import { TopBar } from "./TopBar";
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { Workspace } from "./Workspace";

export function AppShell() {
  const [leftOpen, setLeftOpen] = React.useState(false);
  const [rightOpen, setRightOpen] = React.useState(false);

  React.useEffect(() => {
    useProjectStore.getState().ensureProject();
    // Loading saved work should not be undoable.
    useProjectStore.temporal.getState().clear();
  }, []);

  useKeyboardShortcuts();

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col bg-canvas text-ink">
        <TopBar onToggleLeft={() => setLeftOpen((v) => !v)} onToggleRight={() => setRightOpen((v) => !v)} />
        <div className="relative flex min-h-0 flex-1">
          <LeftSidebar open={leftOpen} onClose={() => setLeftOpen(false)} />
          <main className="relative min-w-0 flex-1">
            <Workspace />
          </main>
          <RightPanel open={rightOpen} onClose={() => setRightOpen(false)} />
        </div>
      </div>
    </TooltipProvider>
  );
}

const VIEW_KEYS: Record<string, ViewMode> = { "1": "orbit", "2": "dollhouse", "3": "top", "4": "walk", "5": "plan" };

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
      if (typing || mod || e.altKey) return;
      const ui = useUIStore.getState();
      if (e.key === "Escape") ui.select(null);
      else if ((e.key === "Delete" || e.key === "Backspace") && ui.selection?.kind === "feature") {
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
