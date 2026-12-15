"use client";

import * as React from "react";
import { Check, Home, Mail, UserMinus, Users, X } from "lucide-react";
import { Button, FieldLabel, IconButton, Section, TextInput, cx } from "@/components/ui";
import { nameFromEmail } from "@/lib/cloud/household";
import { acceptInvite, cancelInvite, declineInvite, inviteToHousehold, leaveHousehold, removeFromHousehold, renameHousehold, useCloudStore } from "@/lib/cloud/sync";

/** A button that asks "Sure?" on the first press instead of opening a dialog. */
function ConfirmButton({ label, confirm, onConfirm, icon: Icon }: { label: string; confirm: string; onConfirm: () => void; icon?: React.ElementType }) {
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button size="sm" variant={armed ? "danger" : "ghost"} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {Icon && <Icon className="h-3.5 w-3.5" />} {armed ? confirm : label}
    </Button>
  );
}

/** Invites sent to you, with Join and No thanks. Shown in your profile and on the home page. */
export function HouseholdInviteBanner({ className }: { className?: string }) {
  const invites = useCloudStore((s) => s.invites);
  const household = useCloudStore((s) => s.household);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  if (!invites.length) return null;
  const leaving = household && household.members.length > 1;
  return (
    <div className={cx("space-y-2", className)} data-testid="household-invites">
      {invites.map((inv) => (
        <div key={inv.householdId} className="rounded-xl border border-accent/40 bg-accent-soft/40 p-3">
          <p className="flex items-start gap-2 text-[12.5px] text-ink">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              <b className="font-semibold">{nameFromEmail(inv.fromEmail)}</b> invited you to join <b className="font-semibold">{inv.householdName}</b>. You&apos;ll see and edit each other&apos;s homes, rooms, designs and products.
              {leaving && " You'll leave your current household."}
            </span>
          </p>
          {error && <p className="mt-1.5 text-[12px] text-danger">{error}</p>}
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                setError(await acceptInvite(inv.householdId));
                setPending(false);
              }}
            >
              <Check className="h-3.5 w-3.5" /> Join
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={async () => setError(await declineInvite(inv.householdId))}>
              No thanks
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Profile > Household: who shares your rooms, invites, and taking people out. */
export function HouseholdSection() {
  const { email, userId, household, householdsAvailable } = useCloudStore();
  const [invite, setInvite] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  if (!email || !householdsAvailable) return null;

  const isOwner = !household || household.ownerId === userId;
  const others = household ? household.members.filter((m) => m.userId !== userId) : [];
  const act = async (fn: () => Promise<string | null>, done?: string) => {
    setPending(true);
    setNote(null);
    const err = await fn();
    setError(err);
    if (!err && done) setNote(done);
    setPending(false);
  };

  return (
    <Section title="Household">
      <div className="space-y-3" data-testid="household">
        <HouseholdInviteBanner />
        {household ? (
          <div>
            <div className="flex items-center gap-1.5">
              <Home className="h-4 w-4 text-accent" />
              {renaming ? (
                <TextInput
                  autoFocus
                  aria-label="Household name"
                  defaultValue={household.name}
                  onBlur={(e) => {
                    setRenaming(false);
                    if (e.target.value.trim() !== household.name) void act(() => renameHousehold(e.target.value));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") setRenaming(false);
                  }}
                />
              ) : (
                <button className={cx("truncate text-[13px] font-medium text-ink", isOwner && "hover:underline")} disabled={!isOwner} onClick={() => setRenaming(true)} title={isOwner ? "Rename" : undefined}>
                  {household.name}
                </button>
              )}
            </div>
            <ul className="mt-2 space-y-1" data-testid="household-members">
              {household.members.map((m) => (
                <li key={m.userId} className="flex items-center gap-2 rounded-lg bg-panel/60 px-2.5 py-1.5 text-[12.5px]">
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {nameFromEmail(m.email)}
                    {m.userId === userId && <span className="text-muted"> (you)</span>}
                    <span className="block truncate text-[11px] text-muted">{m.email}</span>
                  </span>
                  {m.role === "owner" && <span className="text-[11px] text-muted">Owner</span>}
                  {isOwner && m.userId !== userId && (
                    <ConfirmButton label="Remove" confirm="Remove?" icon={UserMinus} onConfirm={() => void act(() => removeFromHousehold(m.userId), `${nameFromEmail(m.email)} is out of the household. Their own work stays with them.`)} />
                  )}
                </li>
              ))}
              {household.invites.map((e) => (
                <li key={e} className="flex items-center gap-2 rounded-lg border border-dashed border-line px-2.5 py-1.5 text-[12.5px]">
                  <span className="min-w-0 flex-1 truncate text-ink-soft">
                    {e} <span className="text-[11px] text-muted">· invited</span>
                  </span>
                  {isOwner && (
                    <IconButton size="sm" label={`Cancel the invite to ${e}`} onClick={() => void act(() => cancelInvite(e))}>
                      <X className="h-3.5 w-3.5" />
                    </IconButton>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-start gap-1.5 text-[12px] text-muted">
            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Share everything here with the people you live with. They&apos;ll see and edit your homes, rooms, designs and products, and you decide who&apos;s in.
          </p>
        )}

        {isOwner ? (
          <form
            className="space-y-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              const addr = invite.trim();
              await act(() => inviteToHousehold(addr), `Invited ${addr}. When they sign in to Room Designer with that email, they'll be asked to join.`);
              setInvite("");
            }}
          >
            <FieldLabel htmlFor="household-invite">Invite by email</FieldLabel>
            <div className="flex gap-2">
              <TextInput id="household-invite" type="email" required placeholder="name@example.com" value={invite} onChange={(e) => setInvite(e.target.value)} />
              <Button size="sm" variant="primary" type="submit" disabled={pending || !invite.trim()}>
                Invite
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-[11.5px] text-muted">Only {nameFromEmail(household!.members.find((m) => m.role === "owner")?.email ?? "the owner")} can invite or remove people.</p>
        )}
        {error && <p className="text-[12px] text-danger">{error}</p>}
        {note && <p className="text-[12px] text-ink-soft">{note}</p>}
        {household && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
            {isOwner ? (
              others.length > 0 || household.invites.length > 0 ? (
                <ConfirmButton label="Close the household" confirm="Close it? Everyone keeps their own work" onConfirm={() => void act(leaveHousehold)} />
              ) : null
            ) : (
              <ConfirmButton label="Leave the household" confirm="Leave? You keep your own work" onConfirm={() => void act(leaveHousehold)} />
            )}
          </div>
        )}
      </div>
    </Section>
  );
}
