"use client";

import { create } from "zustand";
import { supabase } from "../cloud/client";
import type { Product, Project, Room } from "../types";
import { shareToken } from "./viewOnly";

/** A read-only link you made: to a whole home or one room. */
export interface Share {
  token: string;
  kind: "home" | "room";
  targetId: string;
  name: string;
  createdAt: string;
  /** People with the link can leave comments. Missing until comments are set up in the database. */
  commentsOn?: boolean;
}

/** What a read-only link shows. */
export interface SharedContent {
  kind: "home" | "room";
  target: string;
  name: string;
  owners: string[];
  homes: Project[];
  rooms: Room[];
  products: Product[];
}

interface ShareState {
  /** The share window: sharing this home or the room on screen. */
  dialog: "home" | "room" | null;
  openDialog: (kind: "home" | "room") => void;
  close: () => void;
  /** On a read-only link: the folders photos and 3D files can come from. */
  owners: string[];
}

export const useShareStore = create<ShareState>((set) => ({
  dialog: null,
  openDialog: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
  owners: [],
}));

type Row = { token: string; kind: "home" | "room"; target_id: string; name: string; created_at: string; comments_on?: boolean };
const fromRow = (r: Row): Share => ({ token: r.token, kind: r.kind, targetId: r.target_id, name: r.name, createdAt: r.created_at, commentsOn: r.comments_on });

const friendly = (e: { message?: string; code?: string } | null) =>
  !e ? "Something went wrong." : e.code === "42P01" || /rd_shares|rd_open_share/.test(e.message ?? "") ? "Links aren't set up in your account's database yet." : e.message ?? "Something went wrong.";

/** Your links, newest first. */
export async function listShares(): Promise<Share[]> {
  const { data, error } = await supabase().from("rd_shares").select("*").order("created_at", { ascending: false });
  if (error) throw new Error(friendly(error));
  return (data as Row[]).map(fromRow);
}

/** Make a new read-only link to a home or a room. */
export async function createShare(kind: "home" | "room", targetId: string, name: string): Promise<Share> {
  const { data, error } = await supabase().from("rd_shares").insert({ kind, target_id: targetId, name }).select("*").single();
  if (error) throw new Error(friendly(error));
  return fromRow(data as Row);
}

/** Turn a link off: anyone who opens it after this sees nothing. */
export async function revokeShare(token: string): Promise<void> {
  const { error } = await supabase().from("rd_shares").delete().eq("token", token);
  if (error) throw new Error(friendly(error));
}

/** Let people with the link comment, or stop them (which also hides the comments on that link). */
export async function setShareComments(token: string, on: boolean): Promise<void> {
  const { error } = await supabase().rpc("rd_share_set_comments", { p_token: token, p_on: on });
  if (error) throw new Error(friendly(error));
}

/** Read what this page's link shows. Null when the link was turned off or never existed. */
export async function openShare(): Promise<SharedContent | null> {
  const token = shareToken();
  if (!token) return null;
  const { data, error } = await supabase().rpc("rd_open_share", { p_token: token });
  if (error) throw new Error(friendly(error));
  if (!data) return null;
  const c = data as SharedContent;
  useShareStore.setState({ owners: c.owners ?? [] });
  return c;
}

const fileUrls = new Map<string, Promise<string | null>>();

/**
 * On a read-only link, photos and 3D files come from the sharer's account
 * (only those the shared rooms use), kept in memory, never on this device.
 */
export function sharedFileUrl(folder: "img" | "model", key: string): Promise<string | null> {
  const id = `${folder}/${key}`;
  let p = fileUrls.get(id);
  if (!p) {
    p = (async () => {
      const db = supabase().storage.from("rd-images");
      for (const owner of useShareStore.getState().owners) {
        const { data } = await db.download(`${owner}/${folder}/${key}`);
        if (data) return URL.createObjectURL(data);
      }
      return null;
    })();
    fileUrls.set(id, p);
  }
  return p;
}
