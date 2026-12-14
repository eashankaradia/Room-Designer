"use client";

import * as React from "react";
import { Cloud, CloudOff, LogOut, RefreshCw } from "lucide-react";
import { Button, FieldLabel, Section, TextInput } from "@/components/ui";
import { signIn, signOut, syncNow, useCloudStore } from "@/lib/cloud/sync";

/** Sign in with the same account as the house dashboard to keep rooms on every device. */
export function CloudSection() {
  const { email, status, message, lastSavedAt } = useCloudStore();
  const [form, setForm] = React.useState({ email: "", password: "" });
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  if (email)
    return (
      <Section title="Your account">
        <div className="space-y-2.5" data-testid="cloud-signed-in">
          <p className="flex items-center gap-1.5 text-[12.5px] text-ink">
            <Cloud className="h-4 w-4 text-accent" /> Signed in as <span className="truncate font-medium">{email}</span>
          </p>
          <p className="text-[12px] text-muted">
            {status === "syncing" && "Saving…"}
            {status === "saved" && `Rooms, products and photos are saved to your account${lastSavedAt ? ` (last at ${new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})` : ""}. Open the app on another device and sign in to carry on there.`}
            {(status === "offline" || status === "error") && (message ?? "Couldn't save to your account. Changes are kept on this device.")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void syncNow()}>
              <RefreshCw className="h-3.5 w-3.5" /> Get latest
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void signOut()}>
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
          <p className="text-[11px] text-muted">Signing out keeps a copy on this device.</p>
        </div>
      </Section>
    );

  return (
    <Section title="Your account">
      <form
        className="space-y-2.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setError(await signIn(form.email, form.password));
          setPending(false);
        }}
      >
        <p className="flex items-start gap-1.5 text-[12px] text-muted">
          <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Saved on this device only. Sign in with your house dashboard account to keep your rooms on your phone and computer.
        </p>
        <div>
          <FieldLabel htmlFor="cloud-email">Email</FieldLabel>
          <TextInput id="cloud-email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <FieldLabel htmlFor="cloud-password">Password</FieldLabel>
          <TextInput id="cloud-password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        {error && <p className="text-[12px] text-danger">{error}</p>}
        <Button size="sm" variant="primary" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-[11px] text-muted">Anything already on this device is added to your account. Nothing is deleted.</p>
      </form>
    </Section>
  );
}
