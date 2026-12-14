"use client";

import { create } from "zustand";
import { get as idbGet, keys as idbKeys, set as idbSet } from "idb-keyval";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./client";
import { TABLES, diff, emptySnapshot, fromRows, isEmpty, mergeFirst, snapshot, type Doc, type Snapshot, type Table } from "./rows";
import { useProjectStore } from "@/lib/store/projectStore";

export type CloudStatus = "signedOut" | "syncing" | "saved" | "offline" | "error";

interface CloudState {
  email: string | null;
  status: CloudStatus;
  message: string | null;
  lastSavedAt: number | null;
}

export const useCloudStore = create<CloudState>(() => ({ email: null, status: "signedOut", message: null, lastSavedAt: null }));
const setCloud = (p: Partial<CloudState>) => useCloudStore.setState(p);

let userId: string | null = null;
let pushed: Snapshot = emptySnapshot();
let ready = false; // true once the first pull has been merged
let timer: ReturnType<typeof setTimeout> | null = null;
let busy: Promise<void> | null = null;
let applying = false;
let started = false;

const docOf = (): Doc => {
  const s = useProjectStore.getState();
  return { projects: s.projects, rooms: s.rooms, products: s.products, schemes: s.schemes, inspiration: s.inspiration };
};

async function pullAll(): Promise<Doc> {
  const db = supabase();
  const rows = {} as Record<Table, { id: string; data: unknown }[]>;
  await Promise.all(
    TABLES.map(async (t) => {
      const out: { id: string; data: unknown }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from(t).select("id,data").order("id").range(from, from + 999);
        if (error) throw error;
        out.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      rows[t] = out;
    }),
  );
  return fromRows(rows);
}

/** Put a document into the editor without making an undo step or echoing it back up. */
function apply(doc: Doc) {
  applying = true;
  const temporal = useProjectStore.temporal.getState();
  temporal.pause();
  useProjectStore.setState((s) => {
    const activeProjectId = doc.projects.some((p) => p.id === s.activeProjectId) ? s.activeProjectId : (doc.projects[0]?.id ?? null);
    const activeRoomId = doc.rooms.some((r) => r.id === s.activeRoomId) ? s.activeRoomId : null;
    return { ...doc, activeProjectId, activeRoomId };
  });
  temporal.resume();
  applying = false;
}

async function pushNow(): Promise<void> {
  if (!userId || !ready) return;
  const doc = docOf();
  const { upserts, deletes, count } = diff(pushed, doc);
  if (!count) {
    setCloud({ status: "saved" });
    return;
  }
  setCloud({ status: "syncing" });
  const db = supabase();
  const now = new Date().toISOString();
  for (const t of TABLES) {
    for (let i = 0; i < upserts[t].length; i += 200) {
      const chunk = upserts[t].slice(i, i + 200).map((r) => ({ ...r, owner_id: userId, updated_at: now }));
      const { error } = await db.from(t).upsert(chunk, { onConflict: "owner_id,id" });
      if (error) throw error;
    }
    if (deletes[t].length) {
      const { error } = await db.from(t).delete().in("id", deletes[t]);
      if (error) throw error;
    }
  }
  pushed = snapshot(doc);
  setCloud({ status: "saved", lastSavedAt: Date.now(), message: null });
  void syncFiles();
}

function run(task: () => Promise<void>) {
  const next = (busy ?? Promise.resolve()).then(task).catch((e: unknown) => {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    setCloud({ status: offline ? "offline" : "error", message: offline ? "Offline. Changes are kept on this device and saved when you're back online." : errorText(e) });
  });
  busy = next.finally(() => {
    if (busy === next) busy = null;
  });
  return busy;
}

function errorText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Couldn't reach your account.";
}

function schedule() {
  if (!userId || !ready || applying) return;
  if (timer) clearTimeout(timer);
  setCloud({ status: "syncing" });
  timer = setTimeout(() => {
    timer = null;
    void run(pushNow);
  }, 1200);
}

/** First pull after signing in: keep what's in the account and add what's only here. */
async function firstSync() {
  ready = false;
  setCloud({ status: "syncing", message: null });
  const cloud = await pullAll();
  const local = docOf();
  const merged = isEmpty(cloud) ? local : mergeFirst(local, cloud);
  pushed = snapshot(cloud);
  apply(merged);
  ready = true;
  await pushNow();
  await syncFiles(true);
}

/** Back on this tab: take the account's latest, unless there are changes here still waiting to go up. */
async function refresh() {
  if (!userId || !ready || timer) return;
  if (diff(pushed, docOf()).count) return pushNow();
  setCloud({ status: "syncing" });
  const cloud = await pullAll();
  pushed = snapshot(cloud);
  if (diff(snapshot(docOf()), cloud).count) apply(cloud);
  setCloud({ status: "saved", lastSavedAt: Date.now(), message: null });
  await syncFiles(true);
}

/* ------------------------------ Photos and 3D files ------------------------------ */

const FILE_PREFIXES = [
  { local: "img:", remote: "img" },
  { local: "model:", remote: "model" },
];
const MAX_UPLOAD = 50 * 1024 * 1024;
let filesBusy = false;

/** Copy photos and 3D files between this browser and the account, both ways. */
async function syncFiles(download = false) {
  if (!userId || filesBusy) return;
  filesBusy = true;
  try {
    const db = supabase().storage.from("rd-images");
    const local = new Set((await idbKeys()).map(String));
    for (const p of FILE_PREFIXES) {
      const remote = new Set<string>();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db.list(`${userId}/${p.remote}`, { limit: 1000, offset });
        if (error) throw error;
        for (const o of data ?? []) remote.add(o.name);
        if (!data || data.length < 1000) break;
      }
      for (const k of local) {
        if (!k.startsWith(p.local)) continue;
        const key = k.slice(p.local.length);
        if (remote.has(key)) continue;
        const blob = await idbGet<Blob>(k);
        if (!blob || blob.size > MAX_UPLOAD) continue;
        await db.upload(`${userId}/${p.remote}/${key}`, blob, { upsert: true, contentType: blob.type || undefined });
      }
      if (download)
        for (const key of remote) {
          if (local.has(p.local + key)) continue;
          const { data } = await db.download(`${userId}/${p.remote}/${key}`);
          if (data) await idbSet(p.local + key, data);
        }
    }
  } catch {
    // files retry on the next save; the rooms themselves are already saved
  } finally {
    filesBusy = false;
  }
}

/* ------------------------------ Sign in and out ------------------------------ */

function onSession(session: Session | null) {
  const id = session?.user.id ?? null;
  if (id === userId) return;
  userId = id;
  if (!id) {
    ready = false;
    pushed = emptySnapshot();
    setCloud({ email: null, status: "signedOut", message: null });
    return;
  }
  setCloud({ email: session?.user.email ?? null });
  void run(firstSync);
}

/** Start once, in the browser. Safe to call again. */
export function startCloudSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  const auth = supabase().auth;
  void auth.getSession().then(({ data }) => onSession(data.session));
  auth.onAuthStateChange((_event, session) => {
    // run outside the auth callback, as supabase-js asks
    setTimeout(() => onSession(session), 0);
  });
  useProjectStore.subscribe((s, prev) => {
    if (s.projects !== prev.projects || s.rooms !== prev.rooms || s.products !== prev.products || s.schemes !== prev.schemes || s.inspiration !== prev.inspiration) schedule();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void run(refresh);
    else if (timer) {
      clearTimeout(timer);
      timer = null;
      void run(pushNow);
    }
  });
  window.addEventListener("online", () => schedule());
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  return error ? (error.message === "Invalid login credentials" ? "That email and password don't match an account." : error.message) : null;
}

export async function signOut() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
    await run(pushNow);
  }
  await supabase().auth.signOut();
}

export const syncNow = () => run(refresh);
