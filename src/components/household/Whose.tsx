"use client";

import * as React from "react";
import { isViewOnly } from "@/lib/share/viewOnly";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, UserPlus } from "lucide-react";
import { Segmented, cx } from "@/components/ui";
import { useCloudStore } from "@/lib/cloud/sync";
import { designOwners, isMine, nameFromEmail } from "@/lib/cloud/household";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { activeDesign, lockedForMe } from "@/lib/designs";
import type { Room, RoomDesign } from "@/lib/types";

/**
 * Household sharing as the screens need it: whether there's anyone else in
 * the household, whose something is, and the "Everyone / Mine" filter.
 */
export function useHousehold() {
  const me = useCloudStore((s) => s.userId);
  const email = useCloudStore((s) => s.email);
  const household = useCloudStore((s) => s.household);
  const owners = useCloudStore((s) => s.owners);
  const whose = useUIStore((s) => s.whose);
  const shared = !!household && household.members.length > 1;
  const names = React.useMemo(() => new Map((household?.members ?? []).map((m) => [m.userId, nameFromEmail(m.email)])), [household]);
  /** Everyone a design can belong to: the household, or just you until someone joins. */
  const people = React.useMemo(
    () => (household?.members.length ? household.members.map((m) => ({ id: m.userId, name: nameFromEmail(m.email) })) : me ? [{ id: me, name: nameFromEmail(email ?? "") || "You" }] : []),
    [household, me, email],
  );
  const onlyMine = shared && whose === "mine";
  return {
    me,
    shared,
    people,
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

/** The person whose designs to show, or null for everyone's. Someone who has left the household filters nothing. */
export function useDesignOwnerFilter(): string | null {
  const { people, shared } = useHousehold();
  const id = useUIStore((s) => s.designOwner);
  return shared && people.some((p) => p.id === id) ? id : null;
}

/** "Everyone / Eashan / Neelam" over designs, shown once there's more than one person to choose from. */
export function DesignOwnerFilter({ className }: { className?: string }) {
  const { people, shared } = useHousehold();
  const id = useDesignOwnerFilter();
  if (!shared) return null;
  return (
    <div className={cx("flex flex-wrap gap-1.5", className)} role="radiogroup" aria-label="Whose designs to show" data-testid="design-owner-filter">
      <FilterChip on={id === null} onClick={() => useUIStore.getState().setDesignOwner(null)}>
        Everyone
      </FilterChip>
      {people.map((p) => (
        <FilterChip key={p.id} on={id === p.id} onClick={() => useUIStore.getState().setDesignOwner(p.id)}>
          <PersonDot id={p.id} /> {p.name}
        </FilterChip>
      ))}
    </div>
  );
}

export function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cx("inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium transition-colors", on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink")}
    >
      {children}
    </button>
  );
}

/** One colour each, in the order people joined, so whose is whose shows at a glance. */
const PERSON_COLOURS = ["#7d8f69", "#b5654a", "#5f7f9c", "#96709b", "#b08a2e", "#4f8a83"];
function PersonDot({ id }: { id: string }) {
  const { people } = useHousehold();
  const i = people.findIndex((p) => p.id === id);
  return <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: i < 0 ? "#8a8279" : PERSON_COLOURS[i % PERSON_COLOURS.length] }} />;
}

const TAG = "inline-flex min-w-0 items-center gap-1 rounded-full bg-panel px-2 py-0.5 text-[11px] font-medium text-ink-soft";
function PersonTag({ id }: { id: string }) {
  const { people, nameOf } = useHousehold();
  return (
    <span className={TAG} data-testid="design-owner">
      <PersonDot id={id} />
      <span className="truncate">{people.find((p) => p.id === id)?.name ?? nameOf(id)}</span>
    </span>
  );
}

/** Whose design it is, only to read, beside its name in menus and on the design arrows. Nothing until someone shares the household. */
export function DesignOwnerTags({ room, design, className }: { room: Room; design: RoomDesign; className?: string }) {
  const { shared, ownerOf } = useHousehold();
  if (!shared || isViewOnly()) return null;
  const owners = designOwners(design, ownerOf(room.id));
  if (!owners.length) return null;
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-1", className)}>
      {owners.map((id) => (
        <PersonTag key={id} id={id} />
      ))}
    </span>
  );
}

/**
 * Whose design it is, as name tags. Tap them to choose the people; a design
 * someone else locked only shows them.
 */
export function DesignOwners({ room, design, className }: { room: Room; design: RoomDesign; className?: string }) {
  const { people, me, nameOf, ownerOf } = useHousehold();
  // only an account has a household; a visitor on a link isn't told who made what
  if (!me || isViewOnly()) return null;
  const owners = designOwners(design, ownerOf(room.id));
  const tags = owners.map((id) => <PersonTag key={id} id={id} />);
  if (lockedForMe(design, me)) return tags.length ? <span className={cx("inline-flex min-w-0 max-w-full flex-wrap items-center gap-1", className)}>{tags}</span> : null;
  const item = "flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          aria-label={owners.length ? `Owners of ${design.name}: ${owners.map((id) => people.find((p) => p.id === id)?.name ?? nameOf(id)).join(", ")}. Change` : `Add an owner to ${design.name}`}
          data-testid="design-owners"
          className={cx("inline-flex min-h-7 min-w-0 max-w-full flex-wrap items-center gap-1 rounded-lg text-left", className)}
        >
          {tags}
          {/* beside a name there's only room for the tags, which open the choice themselves */}
          {owners.length === 0 && (
            <span className="flex h-6 w-6 items-center justify-center text-muted" title="Add an owner">
              <UserPlus className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={4} align="start" className="z-50 min-w-[200px] rounded-lg border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Label className="label-caps px-2 py-1.5">Whose design is it?</DropdownMenu.Label>
          {people.map((p) => (
            <DropdownMenu.CheckboxItem
              key={p.id}
              checked={owners.includes(p.id)}
              // stays open, to tick more than one person
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => useProjectStore.getState().setDesignOwners(room.id, design.id, on ? [...owners, p.id] : owners.filter((x) => x !== p.id))}
              className={item}
            >
              <span className="w-4">
                <DropdownMenu.ItemIndicator>
                  <Check className="h-3.5 w-3.5 text-accent" />
                </DropdownMenu.ItemIndicator>
              </span>
              <PersonDot id={p.id} />
              <span className="flex-1 truncate">{p.name}</span>
            </DropdownMenu.CheckboxItem>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item onSelect={() => useUIStore.getState().setProfileOpen(true)} className={item}>
            <UserPlus className="h-3.5 w-3.5" /> Household…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
