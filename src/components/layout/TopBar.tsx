"use client";

import * as React from "react";
import { useStore } from "zustand";
import { CheckCircle2, PanelLeft, PanelRight, Redo2, Undo2 } from "lucide-react";
import { IconButton } from "@/components/ui";
import { redo, undo, useActiveRoom, useProjectStore } from "@/lib/store/projectStore";

export function TopBar({ onToggleLeft, onToggleRight }: { onToggleLeft: () => void; onToggleRight: () => void }) {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const room = useActiveRoom();
  const canUndo = useStore(useProjectStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useProjectStore.temporal, (s) => s.futureStates.length > 0);
  const updatedAt = room?.updatedAt ?? project?.updatedAt;

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-3 backdrop-blur lg:px-4">
      <IconButton label="Toggle sidebar" className="lg:hidden" onClick={onToggleLeft}>
        <PanelLeft className="h-4 w-4" />
      </IconButton>
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="hidden font-display text-[17px] font-medium tracking-tight text-ink sm:inline">Room Designer</span>
      </div>
      <div className="mx-2 hidden h-5 w-px bg-line sm:block" />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
        <span className="truncate text-muted">{project?.name ?? "No project"}</span>
        {room && (
          <>
            <span className="text-line-strong">/</span>
            <span className="truncate font-medium text-ink">{room.name}</span>
          </>
        )}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <span className="mr-2 hidden items-center gap-1.5 text-[12px] text-muted md:flex" title={updatedAt ? new Date(updatedAt).toLocaleString() : undefined}>
          <CheckCircle2 className="h-3.5 w-3.5 text-taupe" /> Saved on this device
        </span>
        <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 className="h-4 w-4" />
        </IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 className="h-4 w-4" />
        </IconButton>
        <IconButton label="Toggle properties" className="lg:hidden" onClick={onToggleRight}>
          <PanelRight className="h-4 w-4" />
        </IconButton>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <rect x="1" y="1" width="24" height="24" rx="7" fill="#2a2724" />
      <path d="M7 18V9.5L13 6l6 3.5V18" fill="none" stroke="#e4d8c5" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10.5 18v-4.5h5V18" fill="none" stroke="#e4d8c5" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
