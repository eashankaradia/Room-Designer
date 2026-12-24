"use client";

import * as React from "react";
import { Check, Copy, Home, LayoutGrid, Link2, MessageSquare, MessageSquareOff, Share2, Trash2 } from "lucide-react";
import { Button, Dialog, IconButton, Segmented } from "@/components/ui";
import { useCloudStore } from "@/lib/cloud/sync";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { createShare, listShares, revokeShare, setShareComments, useShareStore, type Share } from "@/lib/share/shares";
import { shareUrl } from "@/lib/share/viewOnly";

/**
 * Send someone a view-only link to this room or the whole home. They can look
 * round (views, walk-through, designs, the house) and comment, but can't change
 * anything. Links always show the latest saved version until turned off.
 */
export function ShareDialog() {
  const dialog = useShareStore((s) => s.dialog);
  const close = useShareStore((s) => s.close);
  const email = useCloudStore((s) => s.email);
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const room = useProjectStore((s) => s.rooms.find((r) => r.id === s.activeRoomId && r.projectId === s.activeProjectId));
  const [kind, setKind] = React.useState<"home" | "room">("room");
  const [shares, setShares] = React.useState<Share[] | null>(null);
  const [made, setMade] = React.useState<Share | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!dialog) return;
    setKind(dialog === "room" && room ? "room" : "home");
    setMade(null);
    setError(null);
    if (!email) return;
    listShares().then(setShares, (e: Error) => setError(e.message));
  }, [dialog, email]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = kind === "home" ? project : room;
  const make = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const s = await createShare(kind, target.id, target.name);
      setMade(s);
      setShares((list) => [s, ...(list ?? [])]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async (s: Share) => {
    try {
      await revokeShare(s.token);
      setShares((list) => (list ?? []).filter((x) => x.token !== s.token));
      if (made?.token === s.token) setMade(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const switchComments = async (s: Share) => {
    const on = !s.commentsOn;
    setError(null);
    try {
      await setShareComments(s.token, on);
      setShares((list) => (list ?? []).map((x) => (x.token === s.token ? { ...x, commentsOn: on } : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const canComment = shares?.some((s) => s.commentsOn !== undefined);

  return (
    <Dialog open={!!dialog} onOpenChange={(v) => !v && close()} title="Share a view-only link" description="They can look round, switch views and designs, and walk through, but can't change anything." width="max-w-md">
      {!email ? (
        <div className="space-y-3" data-testid="share-sign-in">
          <p className="text-[13px] text-ink-soft">Links show what&apos;s saved to your account, so sign in first. Anyone you send one to doesn&apos;t need an account.</p>
          <Button
            variant="primary"
            onClick={() => {
              close();
              useUIStore.getState().setProfileOpen(true);
            }}
          >
            Sign in
          </Button>
        </div>
      ) : (
        <div className="space-y-4" data-testid="share-dialog">
          {room && (
            <Segmented<"home" | "room">
              ariaLabel="What to share"
              value={kind}
              onChange={(k) => {
                setKind(k);
                setMade(null);
              }}
              options={[
                { value: "room", label: `This room: ${room.name}` },
                { value: "home", label: `The whole home` },
              ]}
            />
          )}
          {made ? (
            <LinkRow share={made} highlight />
          ) : (
            <Button variant="primary" className="w-full" disabled={busy || !target} onClick={make} data-testid="make-link">
              <Link2 className="h-4 w-4" /> {busy ? "Making the link…" : `Make a link to ${kind === "home" ? (project?.name ?? "this home") : (room?.name ?? "this room")}`}
            </Button>
          )}
          {error && <p className="text-[12.5px] text-danger">{error}</p>}
          {shares && shares.length > 0 && (
            <div>
              <p className="label-caps mb-2">Your links</p>
              <ul className="space-y-1.5" data-testid="share-list">
                {shares.map((s) => (
                  <li key={s.token} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                    {s.kind === "home" ? <Home className="h-3.5 w-3.5 shrink-0 text-muted" /> : <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-muted" />}
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{s.name || (s.kind === "home" ? "Home" : "Room")}</span>
                    <CopyButton url={shareUrl(s.token)} />
                    {s.commentsOn !== undefined && (
                      <IconButton size="sm" label={s.commentsOn ? "Comments are on. Switch them off" : "Comments are off. Switch them on"} onClick={() => switchComments(s)}>
                        {s.commentsOn ? <MessageSquare className="h-3.5 w-3.5 text-accent" /> : <MessageSquareOff className="h-3.5 w-3.5" />}
                      </IconButton>
                    )}
                    <IconButton size="sm" label="Turn this link off" onClick={() => turnOff(s)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11.5px] text-muted">Links always show the latest saved version. Turn one off and it stops working straight away.{canComment && " Anyone with a link can comment on the room unless you switch that off with the speech bubble."}</p>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

function LinkRow({ share, highlight }: { share: Share; highlight?: boolean }) {
  const url = shareUrl(share.token);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <div className={highlight ? "rounded-xl border border-accent/40 bg-accent-soft/40 p-2.5" : undefined}>
      <div className="flex items-center gap-1.5">
        <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="View-only link" data-testid="share-url" className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-[12.5px] text-ink" />
        <CopyButton url={url} big />
        {canShare && (
          <IconButton label="Send" onClick={() => navigator.share({ title: share.name, url }).catch(() => {})}>
            <Share2 className="h-4 w-4" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

function CopyButton({ url, big }: { url: string; big?: boolean }) {
  const [done, setDone] = React.useState(false);
  return (
    <IconButton
      size={big ? "md" : "sm"}
      label={done ? "Copied" : "Copy the link"}
      onClick={() => {
        navigator.clipboard?.writeText(url).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }, () => {});
      }}
    >
      {done ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
    </IconButton>
  );
}
