"use client";

import * as React from "react";
import { UserRound } from "lucide-react";
import { Dialog, cx } from "@/components/ui";
import { useCloudStore } from "@/lib/cloud/sync";
import { nameFromEmail } from "@/lib/cloud/household";
import { useUIStore } from "@/lib/store/uiStore";
import { CloudSection } from "../room/CloudSection";
import { HouseholdSection } from "./HouseholdSection";

/**
 * Your picture at the right of the top bar: your initial when signed in, a
 * plain figure when not. A dot shows when someone has invited you to their
 * household. Opens your account and household.
 */
export function ProfileButton() {
  const email = useCloudStore((s) => s.email);
  const invites = useCloudStore((s) => s.invites.length);
  const status = useCloudStore((s) => s.status);
  const open = useUIStore((s) => s.setProfileOpen);
  const name = email ? nameFromEmail(email) : null;
  const trouble = !!email && (status === "error" || status === "offline");
  return (
    <button
      onClick={() => open(true)}
      aria-label={name ? `Your account (${name})${invites ? ", household invite waiting" : ""}` : "Sign in"}
      title={email ?? "Sign in"}
      data-testid="profile-button"
      className={cx(
        "relative ml-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold transition-colors",
        name ? "bg-ink text-canvas hover:bg-ink-soft" : "border border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink",
      )}
    >
      {name ? name.charAt(0).toUpperCase() : <UserRound className="h-4 w-4" />}
      {(invites > 0 || trouble) && <span className={cx("absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface", invites ? "bg-accent" : "bg-danger")} />}
    </button>
  );
}

/** Your account (sign in or out, saving) and your household, in one window. */
export function ProfileDialog() {
  const open = useUIStore((s) => s.profileOpen);
  const setOpen = useUIStore((s) => s.setProfileOpen);
  const email = useCloudStore((s) => s.email);
  return (
    <Dialog open={open} onOpenChange={setOpen} title={email ? nameFromEmail(email) : "Your account"} width="max-w-md">
      <div className="-mx-4 -mt-2" data-testid="profile">
        <CloudSection />
        <HouseholdSection />
      </div>
    </Dialog>
  );
}
