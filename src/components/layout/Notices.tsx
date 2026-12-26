"use client";

import * as React from "react";
import { AlertTriangle, ChevronDown, ChevronUp, X } from "lucide-react";
import { Badge, cx, IconButton } from "@/components/ui";
import { roomNotices, withDismissed, type Notice } from "@/lib/geometry/notices";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { Room } from "@/lib/types";

const dismiss = (room: Room, notices: Notice[]) => useProjectStore.getState().updateRoom(room.id, { dismissedChecks: withDismissed(room, notices) });

/** Notices, each opening what it's about when tapped, with its own X. */
export function NoticeList({ room, notices, onPick }: { room: Room; notices: Notice[]; onPick?: () => void }) {
  const select = useUIStore((s) => s.select);
  return (
    <ul className="space-y-1.5">
      {notices.map((n) => (
        <li
          key={n.key}
          className={cx(
            "flex items-stretch rounded-lg text-[12px]",
            n.severity === "error" ? "bg-danger/8 text-danger" : n.severity === "warning" ? "bg-warn/10 text-[#8a6223]" : "bg-[#eef4f6] text-[#3f6878]",
          )}
        >
          <button
            onClick={() => {
              select(n.target);
              onPick?.();
            }}
            className="flex min-w-0 flex-1 gap-2 py-2.5 pl-3 text-left"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">{n.message}</span>
          </button>
          <button onClick={() => dismiss(room, [n])} aria-label="Dismiss this suggestion" title="Dismiss" className="flex w-10 shrink-0 items-center justify-center rounded-lg opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DismissAll({ room, notices }: { room: Room; notices: Notice[] }) {
  if (notices.length < 2) return null;
  return (
    <button onClick={() => dismiss(room, notices)} className="shrink-0 rounded-md px-2 py-1.5 text-[12px] font-medium text-accent hover:bg-panel">
      Dismiss all
    </button>
  );
}

/** "3 things to look at" at the foot of the room: opens into the list, and folds away again. Gone once everything is dismissed. */
export function NoticesChip({ room }: { room: Room }) {
  const [open, setOpen] = React.useState(false);
  const notices = React.useMemo(() => roomNotices(room).showing.filter((n) => n.severity !== "info"), [room]);
  // folded again by the time the next one turns up
  if (!notices.length && open) setOpen(false);
  if (!notices.length) return null;
  const title = notices.length === 1 ? "thing to look at" : "things to look at";
  return (
    <>
      {open && (
        <div
          id="room-notices"
          role="region"
          aria-label="Things to look at"
          data-testid="notices"
          className="pointer-events-auto absolute bottom-16 left-3 right-3 z-20 flex max-h-[50vh] flex-col rounded-xl border border-line bg-surface shadow-float sm:left-auto sm:w-88"
        >
          <div className="flex items-center gap-1 py-1.5 pl-3 pr-1.5">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">Things to look at</span>
            <DismissAll room={room} notices={notices} />
            <IconButton size="sm" label="Fold the list" onClick={() => setOpen(false)}>
              <ChevronDown className="h-4 w-4" />
            </IconButton>
          </div>
          <div className="min-h-0 overflow-y-auto px-2">
            {/* on a small screen the list would cover the piece it points to */}
            <NoticeList room={room} notices={notices} onPick={() => !window.matchMedia("(min-width: 1024px)").matches && setOpen(false)} />
          </div>
          <p className="px-3 py-2 text-[11px] text-muted">Suggestions only. Dismissed ones stay at the bottom of the room&apos;s details.</p>
        </div>
      )}
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? "room-notices" : undefined}
        data-testid="notices-chip"
        className="pointer-events-auto flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface/92 px-3 py-2 text-[12px] shadow-soft backdrop-blur hover:border-line-strong"
      >
        <Badge tone={notices.some((n) => n.severity === "error") ? "danger" : "warn"}>{notices.length}</Badge>
        {title}
        {open ? <ChevronDown className="h-3.5 w-3.5 text-muted" /> : <ChevronUp className="h-3.5 w-3.5 text-muted" />}
      </button>
    </>
  );
}
