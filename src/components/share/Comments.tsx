"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import { MessageSquare, MessageSquarePlus, Trash2, X } from "lucide-react";
import { Button, IconButton, TextInput, cx, inputBase } from "@/components/ui";
import { SceneLabel } from "../viewport/SceneLabel";
import { useCloudStore } from "@/lib/cloud/sync";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { MAX_COMMENT, MAX_NAME, addComment, clearComments, loadComments, removeComment, useCommentStore, visitorName, type RoomComment } from "@/lib/share/comments";
import { commentPins, selectionOf, targetName, targetOf, whenSaid } from "@/lib/share/commentTarget";
import { isViewOnly, viewerMay } from "@/lib/share/viewOnly";
import type { Room } from "@/lib/types";

/** Keep the comments fresh: when the page opens or you sign in, and when you come back to it. */
export function useCommentSync(ready: boolean) {
  const userId = useCloudStore((s) => s.userId);
  const on = ready && (isViewOnly() || !!userId);
  React.useEffect(() => {
    if (!on) return;
    void loadComments();
    const back = () => document.visibilityState === "visible" && void loadComments();
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      clearComments();
    };
  }, [on, userId]);
}

/** How many comments a room has. */
export const useCommentCount = (roomId: string | undefined) => useCommentStore((s) => s.comments.reduce((n, c) => n + (c.roomId === roomId ? 1 : 0), 0));

/** Opens the comments on this room. A visitor always has it; on your own rooms it shows once someone has said something. */
export function CommentsButton() {
  const room = useActiveRoom();
  const count = useCommentCount(room?.id);
  const available = useCommentStore((s) => s.available);
  const open = useCommentStore((s) => s.open);
  const inRoom = useUIStore((s) => s.page === "editor" && s.viewMode !== "house");
  if (!room || !available || !inRoom || (!isViewOnly() && !count && !open)) return null;
  return (
    <IconButton
      label={count ? `Comments (${count})` : "Comments"}
      active={open}
      data-testid="comments-button"
      className="relative"
      onClick={() => {
        useCommentStore.getState().setOpen(!open);
        if (open) return;
        useUIStore.getState().setControlsHidden(false);
        void loadComments();
      }}
    >
      <MessageSquare className="h-4 w-4" />
      {count > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-white">{count}</span>}
    </IconButton>
  );
}

/** A visitor has tapped something: offer to say something about it. */
export function CommentOnThis({ room }: { room: Room }) {
  const available = useCommentStore((s) => s.available);
  const open = useCommentStore((s) => s.open);
  const selection = useUIStore((s) => s.selection);
  const target = targetOf(selection);
  const name = targetName(room, target);
  if (!isViewOnly() || !available || open || target.kind === "room" || !name) return null;
  return (
    <Button className="pointer-events-auto max-w-full shadow-soft" size="sm" onClick={() => useCommentStore.getState().setOpen(true)} data-testid="comment-on-this">
      <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Comment on {name}</span>
    </Button>
  );
}

/** What people have said about this room, and, on a view-only link, a place to say something. */
export function CommentsPanel({ room }: { room: Room }) {
  const open = useCommentStore((s) => s.open && s.available);
  const all = useCommentStore((s) => s.comments);
  if (!open) return null;
  const comments = all.filter((c) => c.roomId === room.id);
  const viewOnly = isViewOnly();
  return (
    <section
      aria-label="Comments"
      data-testid="comments-panel"
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-10 flex max-h-[55%] flex-col overflow-y-auto rounded-xl border border-line bg-surface shadow-float sm:inset-x-auto sm:bottom-16 sm:right-3 sm:max-h-[65%] sm:w-80"
    >
      <header className="flex items-center justify-between border-b border-line py-1.5 pl-3 pr-1.5">
        <h2 className="text-[13px] font-semibold text-ink">Comments</h2>
        <IconButton size="sm" label="Close comments" onClick={() => useCommentStore.getState().setOpen(false)}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </header>
      {comments.length > 0 ? (
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto" data-testid="comment-list">
          {comments.map((c) => (
            <CommentRow key={c.id} room={room} c={c} canDelete={!viewOnly || c.mine} />
          ))}
        </ul>
      ) : (
        <p className="px-3 py-2.5 text-[12.5px] text-muted">{viewOnly ? "Nothing here yet. Tap a piece, a wall or a window to comment on it." : "No comments left on this room."}</p>
      )}
      {viewOnly && <Composer room={room} />}
    </section>
  );
}

function CommentRow({ room, c, canDelete }: { room: Room; c: RoomComment; canDelete: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = targetName(room, c.target, c.designId);
  const design = room.designs.length > 1 && c.designId !== room.activeDesignId ? room.designs.find((d) => d.id === c.designId) : undefined;
  const show = () => {
    if (design) viewerMay(() => useProjectStore.getState().switchDesign(room.id, design.id));
    useUIStore.getState().select(selectionOf(c.target));
  };
  return (
    <li className="flex items-start gap-1 py-2 pl-3 pr-1.5" data-testid="comment">
      <button onClick={show} disabled={!name} className="min-w-0 flex-1 text-left">
        <span className="block break-words text-[11.5px] text-muted">
          <b className="font-semibold text-ink">{c.author}</b> on {name ?? "something that's gone"}
          {design && ` in ${design.name}`} · {whenSaid(c.at)}
        </span>
        <span className="mt-0.5 block whitespace-pre-wrap break-words text-[13px] text-ink">{c.body}</span>
        {error && <span className="mt-1 block text-[12px] text-danger">{error}</span>}
      </button>
      {canDelete && (
        <IconButton
          size="sm"
          label="Delete this comment"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            removeComment(c.id).catch((e: Error) => {
              setError(e.message);
              setBusy(false);
            });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </IconButton>
      )}
    </li>
  );
}

function Composer({ room }: { room: Room }) {
  const selection = useUIStore((s) => s.selection);
  const [name, setName] = React.useState(visitorName);
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // something selected in another design isn't here
  const picked = targetOf(selection);
  const target = targetName(room, picked) ? picked : targetOf(null);
  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await addComment(room.id, room.activeDesignId, target, name, body);
      setBody("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={post} className="space-y-1.5 border-t border-line p-2.5" data-testid="comment-form">
      <div className="flex items-center gap-1 text-[12px] text-ink-soft">
        <span className="min-w-0 truncate">
          Commenting on <b className="font-semibold text-ink">{targetName(room, target)}</b>
        </span>
        {target.kind !== "room" && (
          <IconButton size="sm" type="button" label="Comment on the whole room instead" onClick={() => useUIStore.getState().select(null)}>
            <X className="h-3 w-3" />
          </IconButton>
        )}
      </div>
      <TextInput aria-label="Your name" placeholder="Your name" autoComplete="given-name" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} className="max-sm:text-[16px]" />
      <textarea
        aria-label="Your comment"
        placeholder="What do you think?"
        rows={2}
        maxLength={MAX_COMMENT}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={cx(inputBase, "h-auto resize-none py-1.5 leading-relaxed max-sm:text-[16px]")}
      />
      {error && (
        <p role="alert" className="text-[12px] text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">Anyone with this link can read it.</span>
        <Button type="submit" size="sm" variant="primary" disabled={busy || !name.trim() || !body.trim()}>
          {busy ? "Posting…" : "Post"}
        </Button>
      </div>
    </form>
  );
}

/** While the comments are open: a pin on each thing someone commented on. Tap one to select it. */
export function CommentPins({ room }: { room: Room }) {
  const open = useCommentStore((s) => s.open && s.available);
  const comments = useCommentStore((s) => s.comments);
  const pins = React.useMemo(() => (open ? commentPins(room, comments) : []), [open, room, comments]);
  // the view rests when nothing changes: draw once more so new pins go straight to their place
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => invalidate(), [pins, invalidate]);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <>
      {pins.map((p) => (
        <SceneLabel key={p.key} position={p.at} zIndex={21} style={{ pointerEvents: "auto" }}>
          <button
            data-testid="comment-pin"
            aria-label={`${p.count === 1 ? "1 comment" : `${p.count} comments`} on ${targetName(room, p.target) ?? "this"}`}
            // a tap on the pin isn't also a tap on the room behind it
            onPointerDown={stop}
            onPointerUp={stop}
            onClick={(e) => {
              stop(e);
              useUIStore.getState().select(selectionOf(p.target));
            }}
            className="flex h-7 min-w-7 items-center justify-center rounded-full rounded-bl-sm border-2 border-surface bg-accent px-1.5 text-[12px] font-semibold text-white shadow-float"
          >
            {p.count}
          </button>
        </SceneLabel>
      ))}
    </>
  );
}
