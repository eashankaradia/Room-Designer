"use client";

import { create } from "zustand";
import { supabase } from "../cloud/client";
import { isViewOnly, shareToken } from "./viewOnly";

/** What a comment is about: a piece, a door or window, a wall, or the whole room. */
export interface CommentTarget {
  kind: "room" | "wall" | "feature" | "furniture";
  id: string | null;
}

/** Something a visitor said about a room on a view-only link. */
export interface RoomComment {
  id: string;
  roomId: string;
  designId: string | null;
  target: CommentTarget;
  author: string;
  body: string;
  at: string;
  /** This visitor wrote it, so they can take it back. */
  mine: boolean;
}

export const MAX_COMMENT = 500;
export const MAX_NAME = 40;

interface CommentState {
  /** Comments are set up in the database and, on a link, switched on for it. */
  available: boolean;
  comments: RoomComment[];
  /** The comments window over the room is open. */
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const useCommentStore = create<CommentState>((set) => ({
  available: false,
  comments: [],
  open: false,
  setOpen: (open) => set({ open }),
}));

type Row = { id: string; room_id: string; design_id: string | null; target_kind: CommentTarget["kind"]; target_id: string | null; author_name: string; body: string; created_at: string; mine?: boolean };
export const commentFromRow = (r: Row): RoomComment => ({
  id: r.id,
  roomId: r.room_id,
  designId: r.design_id,
  target: { kind: r.target_kind, id: r.target_id },
  author: r.author_name,
  body: r.body,
  at: r.created_at,
  mine: !!r.mine,
});

/* ------------------------------ This visit ------------------------------ */

// A visitor's name and the secret that lets them delete their own comments last as long as
// the browser tab: a view-only link saves nothing on the visitor's device for later.
const VISIT = "room-designer:visit";
interface Visit {
  key: string;
  name: string;
}
let visit: Visit | null = null;
function thisVisit(): Visit {
  if (visit) return visit;
  try {
    const saved = JSON.parse(sessionStorage.getItem(VISIT) ?? "null") as Visit | null;
    if (saved?.key) visit = saved;
  } catch {
    // storage is off: remember it until the page closes
  }
  return (visit ??= { key: crypto.randomUUID(), name: "" });
}
function saveVisit(name: string): Visit {
  visit = { ...thisVisit(), name };
  try {
    sessionStorage.setItem(VISIT, JSON.stringify(visit));
  } catch {
    // as above
  }
  return visit;
}
export const visitorName = () => thisVisit().name;

/* ------------------------------ Reading and writing ------------------------------ */

let latest = 0;
/** Read the comments: a link's own, or everything people have said about your rooms. Quietly off if that can't be done. */
export async function loadComments(): Promise<void> {
  const mine = ++latest;
  const put = (s: Partial<CommentState>) => {
    if (mine === latest) useCommentStore.setState(s);
  };
  if (isViewOnly()) {
    const { data, error } = await supabase().rpc("rd_share_comments", { p_token: shareToken(), p_key: thisVisit().key });
    // a dropped connection keeps what was already showing
    if (error) return;
    const d = data as { on: boolean; comments: Row[] } | null;
    put({ available: !!d?.on, comments: (d?.on ? d.comments : []).map(commentFromRow) });
    return;
  }
  const { data, error } = await supabase()
    .from("rd_comments")
    .select("id,room_id,design_id,target_kind,target_id,author_name,body,created_at")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) return;
  put({ available: true, comments: (data as Row[]).map(commentFromRow).reverse() });
}

/** Signed out: nobody's comments to show. */
export function clearComments() {
  latest++;
  useCommentStore.setState({ available: false, comments: [], open: false });
}

/** The functions' own refusals are written for people; anything else is a connection or server problem. */
const reason = (e: { code?: string; message?: string }) => (e.code === "P0001" && e.message ? e.message : "Couldn't reach the server. Check your connection and try again.");

/** Leave a comment through this link. Throws with a reason to show. */
export async function addComment(roomId: string, designId: string, target: CommentTarget, name: string, body: string): Promise<void> {
  const v = saveVisit(name.trim());
  const { error } = await supabase().rpc("rd_add_comment", {
    p_token: shareToken(),
    p_key: v.key,
    p_room: roomId,
    p_design: designId,
    p_kind: target.kind,
    p_target: target.id,
    p_name: v.name,
    p_body: body,
  });
  if (error) throw new Error(reason(error));
  await loadComments();
}

/** Delete a comment: any on your own rooms, or your own on a link. Throws with a reason to show. */
export async function removeComment(id: string): Promise<void> {
  const db = supabase();
  const { error } = isViewOnly() ? await db.rpc("rd_remove_comment", { p_token: shareToken(), p_key: thisVisit().key, p_id: id }) : await db.from("rd_comments").delete().eq("id", id);
  if (error) throw new Error(reason(error));
  latest++;
  useCommentStore.setState((s) => ({ comments: s.comments.filter((c) => c.id !== id) }));
}
