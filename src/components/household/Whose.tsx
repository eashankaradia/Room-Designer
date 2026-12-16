"use client";

import * as React from "react";
import { isViewOnly } from "@/lib/share/viewOnly";
import { Segmented } from "@/components/ui";
import { useCloudStore } from "@/lib/cloud/sync";
import { isMine, nameFromEmail } from "@/lib/cloud/household";
import { useUIStore } from "@/lib/store/uiStore";
import { activeDesign, lockedForMe } from "@/lib/designs";
import type { Room, RoomDesign } from "@/lib/types";

/**
 * Household sharing as the screens need it: whether there's anyone else in
 * the household, whose something is, and the "Everyone / Mine" filter.
 */
export function useHousehold() {
  const me = useCloudStore((s) => s.userId);
  const household = useCloudStore((s) => s.household);
  const owners = useCloudStore((s) => s.owners);
  const whose = useUIStore((s) => s.whose);
  const shared = !!household && household.members.length > 1;
  const names = React.useMemo(() => new Map((household?.members ?? []).map((m) => [m.userId, nameFromEmail(m.email)])), [household]);
  const onlyMine = shared && whose === "mine";
  return {
    me,
    shared,
    onlyMine,
    /** Owner of a saved home, room or product, by id. */
    ownerOf: (id: string): string | undefined => owners[id],
    /** Keep this under the current filter? */
    show: (owner: string | undefined) => !onlyMine || isMine(owner, me),
    /** "Neelam" for someone else's, null for yours. */
    otherName: (owner: string | undefined): string | null => (shared && owner && owner !== me ? (names.get(owner) ?? "Someone else") : null),
    /** "Neelam", or "Someone" for a person no longer in the household. */
    nameOf: (id: string | undefined): string => (id && names.get(id)) || "Someone",
  };
}

/**
 * Is a design (by default the one on screen) locked by someone else? Then it
 * can be looked at and copied, but not changed. `by` is who locked it.
 */
export function useDesignLock(room: Pick<Room, "designs" | "activeDesignId"> | null, design?: RoomDesign) {
  const me = useCloudStore((s) => s.userId);
  const { nameOf } = useHousehold();
  const d = design ?? (room ? activeDesign(room) : undefined);
  // a read-only link can't change anything, whoever locked what
  const locked = isViewOnly() || lockedForMe(d, me);
  return { locked, mine: !!d?.lockedBy && d.lockedBy === me, by: locked ? nameOf(d?.lockedBy) : null, signedIn: !!me };
}

/** "Everyone / Mine", shown only when someone else is in your household. */
export function WhoseToggle({ className }: { className?: string }) {
  const { shared } = useHousehold();
  const whose = useUIStore((s) => s.whose);
  const setWhose = useUIStore((s) => s.setWhose);
  if (!shared) return null;
  return (
    <div className={className}>
      <Segmented<"everyone" | "mine">
        ariaLabel="Whose to show"
        value={whose}
        onChange={setWhose}
        options={[
          { value: "everyone", label: "Everyone's" },
          { value: "mine", label: "Mine" },
        ]}
      />
    </div>
  );
}

/** A small "Neelam's" label on something another household member made. */
export function OwnerTag({ owner }: { owner: string | undefined }) {
  const { otherName } = useHousehold();
  const name = otherName(owner);
  if (!name) return null;
  return <span className="inline-flex shrink-0 items-center rounded-full bg-panel px-1.5 py-px text-[10.5px] font-medium text-ink-soft">{name}&apos;s</span>;
}
