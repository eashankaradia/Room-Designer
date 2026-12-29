"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { ArrowLeft, Lock } from "lucide-react";
import { Badge, IconButton, cx } from "@/components/ui";
import { designOwners } from "@/lib/cloud/household";
import { lookForSnapshot, placeOf, snapshotKey, tidySnapshots, useSnapshots } from "@/lib/designSnapshots";
import { roomInDesign } from "@/lib/designs";
import { isViewOnly, viewerMay } from "@/lib/share/viewOnly";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { Room, RoomDesign } from "@/lib/types";
import { DesignOwnerFilter, DesignOwners, FilterChip, useDesignOwnerFilter, useHousehold } from "../household/Whose";
import { RoomPlanFit } from "../house/HouseView";
import { designSummary, moneyAll } from "./DesignsPanel";

const SnapshotMaker = dynamic(() => import("./SnapshotMaker"), { ssr: false });

interface Card {
  room: Room;
  design: RoomDesign;
  /** The room as it looks in this design. */
  shown: Room;
  /** Which picture it needs. */
  key: string;
}

/** Every design together as pictures: one room's, or the whole home's, everyone's or one person's. */
export function DesignsPage() {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const allRooms = useProjectStore((s) => s.rooms);
  const products = useProjectStore((s) => s.products);
  const picked = useUIStore((s) => s.designsRoom);
  const back = useUIStore((s) => s.designsBack);
  const household = useHousehold();
  const owner = useDesignOwnerFilter();
  const rooms = React.useMemo(() => allRooms.filter((r) => r.projectId === projectId), [allRooms, projectId]);
  const only = rooms.find((r) => r.id === picked) ?? null;
  const cards = React.useMemo<Card[]>(
    () =>
      (only ? [only] : rooms).flatMap((room) =>
        room.designs.map((design) => {
          const shown = roomInDesign(room, design.id);
          return { room, design, shown, key: snapshotKey(shown, products) };
        }),
      ),
    [only, rooms, products],
  );
  const listed = cards.filter((c) => owner === null || designOwners(c.design, household.ownerOf(c.room.id)).includes(owner));

  const shots = useSnapshots((s) => s.shots);
  React.useEffect(() => void tidySnapshots(useProjectStore.getState().rooms), []);
  React.useEffect(() => cards.forEach((c) => void lookForSnapshot(placeOf(c.room.id, c.design.id), c.key)), [cards]);
  const next = listed.find((c) => shots[c.key] === "missing");
  const job = React.useMemo(() => (next ? { key: next.key, place: placeOf(next.room.id, next.design.id), room: next.shown } : null), [next?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const ui = useUIStore.getState();
  const open = (c: Card) => {
    const store = useProjectStore.getState();
    ui.select(null);
    viewerMay(() => store.switchDesign(c.room.id, c.design.id));
    store.setActiveRoom(c.room.id);
    if (ui.viewMode === "house" || ui.viewMode === "plan") ui.setViewMode("dollhouse");
    ui.setPage("editor");
  };
  const groups = rooms.map((room) => ({ room, cards: listed.filter((c) => c.room.id === room.id) })).filter((g) => g.cards.length);
  const who = household.people.find((p) => p.id === owner)?.name;

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overflow-x-hidden bg-canvas" data-testid="designs-page">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-5 sm:px-5 sm:py-7 lg:px-10">
        <header className="flex items-center gap-2">
          <IconButton label="Back" onClick={() => ui.setPage(back === "designs" ? "home" : back)}>
            <ArrowLeft className="h-4 w-4" />
          </IconButton>
          <h1 className="min-w-0 truncate font-display text-[24px] font-medium leading-tight tracking-tight text-ink sm:text-[30px]">{only ? `${only.name} designs` : "All designs"}</h1>
        </header>
        {rooms.length > 1 && (
          <div className="no-scrollbar -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="Which room's designs to show" data-testid="design-room-filter">
            <FilterChip on={!only} onClick={() => ui.setDesignsRoom(null)}>
              All rooms
            </FilterChip>
            {rooms.map((r) => (
              <FilterChip key={r.id} on={only?.id === r.id} onClick={() => ui.setDesignsRoom(r.id)}>
                {r.name}
              </FilterChip>
            ))}
          </div>
        )}
        {!isViewOnly() && <DesignOwnerFilter className="mt-2.5" />}

        {groups.length === 0 && (
          <p className="mt-8 text-[13px] text-muted" data-testid="no-designs">
            {who} has no designs {only ? `in ${only.name}` : "here"} yet. Tap the names, or the person icon, beside a design to make it {who}&apos;s.
          </p>
        )}
        {groups.map(({ room, cards: own }) => (
          <section key={room.id} className="mt-6" aria-label={`Designs of ${room.name}`}>
            {!only && <h2 className="label-caps mb-3">{room.name}</h2>}
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {own.map((c) => {
                const shot = shots[c.key];
                const summary = designSummary(room, c.design.id, products);
                const active = c.design.id === room.activeDesignId;
                return (
                  <li key={c.design.id} className={cx("flex min-w-0 flex-col overflow-hidden rounded-xl border bg-surface transition-colors", active ? "border-accent" : "border-line hover:border-line-strong")} data-testid="design-card">
                    <button onClick={() => open(c)} aria-label={`Open ${c.design.name} of ${room.name}`} className="block w-full text-left">
                      <span className="relative block aspect-[4/3] w-full bg-[#ece7df]">
                        {typeof shot === "object" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={shot.url} alt={`${room.name} in the design ${c.design.name}`} className="absolute inset-0 h-full w-full object-cover" data-testid="design-snapshot" />
                        ) : (
                          <>
                            <RoomPlanFit room={c.shown} className="absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] opacity-60" />
                            {shot !== "failed" && <span className="absolute bottom-2 left-2 animate-pulse rounded-full bg-surface/92 px-2 py-0.5 text-[11px] text-ink-soft">Drawing…</span>}
                          </>
                        )}
                      </span>
                    </button>
                    {/* the picture is the button; this is the same tap for a finger */}
                    <div className="flex-1 cursor-pointer px-2.5 pb-2 pt-1.5" onClick={() => open(c)}>
                      <span className="flex min-h-7 items-center gap-1.5">
                        <span className="line-clamp-2 min-w-0 break-words leading-snug text-[13.5px] font-medium text-ink">{c.design.name}</span>
                        <span className="flex max-w-[55%] shrink-0" onClick={(e) => e.stopPropagation()}>
                          <DesignOwners room={room} design={c.design} />
                        </span>
                        {c.design.lockedBy && <Lock className="h-3 w-3 shrink-0 text-muted" aria-label="Locked" />}
                        {c.design.isBase && c.design.name !== "Starter room" && <Badge tone="accent">Starter</Badge>}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                        {active && <span className="font-medium text-accent">Current · </span>}
                        {summary.pieces} {summary.pieces === 1 ? "piece" : "pieces"}
                        {!c.design.isBase && summary.totals.length > 0 && ` · ${moneyAll(summary.totals)} new`}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {job && <SnapshotMaker job={job} />}
    </div>
  );
}
