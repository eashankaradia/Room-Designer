"use client";

import * as React from "react";
import { useStore } from "zustand";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, CheckCircle2, ChevronDown, Cloud, CloudOff, Eye, Home, Share2, RefreshCw, Layers, ShoppingBasket, Lock, PanelLeft, PanelRight, Redo2, Undo2 } from "lucide-react";
import { IconButton, cx } from "@/components/ui";
import { useCloudStore } from "@/lib/cloud/sync";
import { useUIStore } from "@/lib/store/uiStore";
import { redo, undo, useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { nameFromEmail } from "@/lib/cloud/household";
import { roomsByFloor } from "@/lib/house";
import { DesignOwnerTags } from "../household/Whose";
import { LIMIT_BYTES, useDeviceStorage } from "@/lib/store/deviceStorage";
import { useShareStore } from "@/lib/share/shares";
import { CommentsButton } from "../share/Comments";
import { isViewOnly, viewerMay } from "@/lib/share/viewOnly";

export function TopBar({ onToggleLeft, onToggleRight, bare, showRight, viewOnly }: { onToggleLeft: () => void; onToggleRight: () => void; bare?: boolean; showRight?: boolean; viewOnly?: boolean }) {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const room = useActiveRoom();
  const onHome = useUIStore((s) => s.page === "home");
  const canUndo = useStore(useProjectStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useProjectStore.temporal, (s) => s.futureStates.length > 0);
  const updatedAt = room?.updatedAt ?? project?.updatedAt;

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-3 backdrop-blur lg:px-4">
      {!bare && (
        <IconButton label="Toggle sidebar" className="lg:hidden" onClick={onToggleLeft}>
          <PanelLeft className="h-4 w-4" />
        </IconButton>
      )}
      <button className="flex items-center gap-2.5 rounded-lg" onClick={() => useUIStore.getState().setPage("home")} aria-label={viewOnly ? "The whole home" : "Home page"}>
        <Logo />
        <span className="hidden font-display text-[17px] font-medium tracking-tight text-ink sm:inline">Room Designer</span>
      </button>
      <div className="mx-2 hidden h-5 w-px bg-line sm:block" />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {/* just the room and the design on screen */}
        {room && (
          <>
            <RoomSwitcher />
            {room.designs.length > 1 && (
              <>
                <span className="text-line-strong">/</span>
                <DesignSwitcher />
              </>
            )}
          </>
        )}
      </nav>
      {viewOnly ? (
        <div className="ml-auto flex items-center gap-2">
          <CommentsButton />
          <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 text-[12px] font-medium text-ink-soft" data-testid="view-only-badge">
            <Eye className="h-3.5 w-3.5" /> View only
          </span>
        </div>
      ) : (
      <div className="ml-auto flex items-center gap-1">
        <CommentsButton />
        {(room || onHome) && (
          <IconButton label="Share a view-only link" onClick={() => useShareStore.getState().openDialog(onHome ? "home" : "room")} data-testid="share-button">
            <Share2 className="h-4 w-4" />
          </IconButton>
        )}
        <SaveStatus updatedAt={updatedAt} />
        <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 className="h-4 w-4" />
        </IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 className="h-4 w-4" />
        </IconButton>
        {showRight && (
          <IconButton label="Toggle properties" className="lg:hidden" onClick={onToggleRight}>
            <PanelRight className="h-4 w-4" />
          </IconButton>
        )}
      </div>
      )}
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

/** The room on screen, with a quick switch to the other rooms of this home. */
function RoomSwitcher() {
  const room = useActiveRoom()!;
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const allRooms = useProjectStore((s) => s.rooms);
  const floors = roomsByFloor(allRooms.filter((r) => r.projectId === project?.id));
  const ui = useUIStore.getState();
  const item = "flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Switch room" title={project?.name} className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-ink hover:bg-panel">
          <span className="max-w-[12rem] truncate">{room.name}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={6} align="start" className="z-50 max-h-[70vh] min-w-[220px] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-float">
          {floors.map((f) => (
            <DropdownMenu.Group key={f.storey} aria-label={f.name}>
              {floors.length > 1 && <DropdownMenu.Label className="label-caps px-2 pb-1 pt-2">{f.name}</DropdownMenu.Label>}
              {f.rooms.map((r) => (
                <DropdownMenu.Item
                  key={r.id}
                  onSelect={() => {
                    ui.select(null);
                    useProjectStore.getState().setActiveRoom(r.id);
                    ui.setPage("editor");
                  }}
                  className={item}
                >
                  <span className="w-4">{r.id === room.id && <Check className="h-3.5 w-3.5 text-accent" />}</span>
                  <span className="flex-1 truncate">{r.name}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          {!isViewOnly() && (
            <DropdownMenu.Item onSelect={() => ui.openSection("designs")} className={item}>
              <Layers className="h-3.5 w-3.5" /> Designs of {room.name}…
            </DropdownMenu.Item>
          )}
          {!isViewOnly() && (
            <DropdownMenu.Item onSelect={() => ui.setShoppingList({ roomId: room.id, designId: room.activeDesignId })} className={item}>
              <ShoppingBasket className="h-3.5 w-3.5" /> Shopping list
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item onSelect={() => ui.setPage("home")} className={item}>
            <Home className="h-3.5 w-3.5" /> {isViewOnly() ? "The whole home" : "All rooms and homes"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Which design of the room is on screen, with a quick switch. */
function DesignSwitcher() {
  const room = useActiveRoom()!;
  const switchDesign = useProjectStore((s) => s.switchDesign);
  const select = useUIStore((s) => s.select);
  const setSection = useUIStore((s) => s.openSection);
  const current = room.designs.find((d) => d.id === room.activeDesignId);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Switch design" className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-ink-soft hover:bg-panel hover:text-ink">
          <span className="max-w-[10rem] truncate">{current?.name ?? "Design"}</span>
          {/* no space beside it on a phone: the list it opens has the tags */}
          {current && <DesignOwnerTags room={room} design={current} className="shrink-0 max-sm:hidden" />}
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={6} align="start" className="z-50 min-w-[220px] max-w-[calc(100vw-1rem)] rounded-lg border border-line bg-surface p-1 shadow-float">
          {room.designs.map((d) => (
            <DropdownMenu.Item
              key={d.id}
              onSelect={() => {
                select(null);
                viewerMay(() => switchDesign(room.id, d.id));
              }}
              className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel"
            >
              <span className="w-4">{d.id === room.activeDesignId && <Check className="h-3.5 w-3.5 text-accent" />}</span>
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate">{d.name}</span>
                <DesignOwnerTags room={room} design={d} className="shrink-0" />
              </span>
              {d.lockedBy && <Lock className="h-3 w-3 text-muted" aria-label="Locked" />}
              {d.isBase && <span className="text-[11px] text-muted">Starter</span>}
            </DropdownMenu.Item>
          ))}
          {!isViewOnly() && (
            <>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item onSelect={() => setSection("designs")} className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel">
                <Layers className="h-3.5 w-3.5" /> Manage designs…
              </DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function SaveStatus({ updatedAt }: { updatedAt?: string | number | null }) {
  const { email, status } = useCloudStore();
  const invites = useCloudStore((s) => s.invites.length);
  const openProfile = useUIStore((s) => s.setProfileOpen);
  const device = useDeviceStorage();
  const nearlyFull = device.bytes > LIMIT_BYTES * 0.8;
  const text = !email
    ? device.full
      ? "Not saved: this device is full. Sign in to save"
      : nearlyFull
        ? "Saved on this device (nearly full)"
        : "Saved on this device"
    : status === "syncing"
      ? "Saving…"
      : status === "saved"
        ? "Saved to your account"
        : status === "offline"
          ? device.full
            ? "Offline and this device is full: not saved"
            : "Offline, saved on this device"
          : "Not saved to your account";
  const danger = (!email && device.full) || (email && status === "offline" && device.full);
  const Icon = danger ? CloudOff : !email ? CheckCircle2 : status === "saved" ? Cloud : status === "syncing" ? RefreshCw : CloudOff;
  return (
    <button
      onClick={() => openProfile(true)}
      className="relative mr-1 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] text-muted hover:bg-panel hover:text-ink"
      title={updatedAt ? new Date(updatedAt).toLocaleString() : undefined}
      aria-label={`${text}. ${email ? `Your account (${nameFromEmail(email)})` : "Sign in"}${invites ? ", household invite waiting" : ""}`}
      data-testid="profile-button"
    >
      <Icon className={cx("h-3.5 w-3.5", danger ? "text-danger" : status === "saved" && email ? "text-accent" : status === "error" && email ? "text-danger" : "text-taupe", status === "syncing" && email && "animate-spin")} />
      <span className={cx(danger ? "inline text-danger" : "hidden md:inline")}>{text}</span>
      {invites > 0 && <span className="absolute right-0 top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />}
    </button>
  );
}
