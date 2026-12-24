"use client";

import { create } from "zustand";
import { get as idbGet, keys as idbKeys, set as idbSet } from "idb-keyval";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./client";
import { mergeRow, stable } from "./merge";
import { TABLES, diff, emptySnapshot, fromRows, homeToOpen, isEmpty, keepSame, mergeFirst, snapshot, type Doc, type Snapshot, type Table } from "./rows";
import { useProjectStore } from "@/lib/store/projectStore";
import { setCurrentUserId } from "./me";
import { switchDesign } from "@/lib/designs";
import type { Household, HouseholdInvite, HouseholdMember } from "./household";

export type CloudStatus = "signedOut" | "syncing" | "saved" | "offline" | "error";

interface CloudState {
  email: string | null;
  userId: string | null;
  status: CloudStatus;
  message: string | null;
  lastSavedAt: number | null;
  /** Who saved each home, room and product (by id), so a household can tell whose is whose. */
  owners: Record<string, string>;
  /** The household you're in, if any. */
  household: Household | null;
  /** Households that have invited you. */
  invites: HouseholdInvite[];
  /** False until households are set up in the account's database. */
  householdsAvailable: boolean;
}

export const useCloudStore = create<CloudState>(() => ({
  email: null,
  userId: null,
  status: "signedOut",
  message: null,
  lastSavedAt: null,
  owners: {},
  household: null,
  invites: [],
  householdsAvailable: false,
}));
const setCloud = (p: Partial<CloudState>) => useCloudStore.setState(p);

let userId: string | null = null;
let pushed: Snapshot = emptySnapshot();
let ready = false; // true once the first pull has been merged
let timer: ReturnType<typeof setTimeout> | null = null;
let busy: Promise<void> | null = null;
let applying = false;
let started = false;
/** Owner of each saved row, keyed "<table>:<id>". */
let rowOwners = new Map<string, string>();

const docOf = (): Doc => {
  const s = useProjectStore.getState();
  return { projects: s.projects, rooms: s.rooms, products: s.products, schemes: s.schemes, inspiration: s.inspiration };
};

async function pullAll(): Promise<Doc> {
  const db = supabase();
  const rows = {} as Record<Table, { id: string; data: unknown; owner_id: string }[]>;
  await Promise.all(
    TABLES.map(async (t) => {
      const out: { id: string; data: unknown; owner_id: string }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from(t).select("id,data,owner_id").order("id").range(from, from + 999);
        if (error) throw error;
        out.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      rows[t] = out;
    }),
  );
  rowOwners = new Map();
  for (const t of TABLES) for (const r of rows[t]) rowOwners.set(`${t}:${r.id}`, r.owner_id);
  publishOwners();
  return fromRows(rows);
}

function publishOwners() {
  const owners: Record<string, string> = {};
  for (const [k, v] of rowOwners) owners[k.slice(k.indexOf(":") + 1)] = v;
  setCloud({ owners });
}

/** Row-level security said no: usually you've just left or been taken out of a household. */
const isDenied = (e: unknown) => !!e && typeof e === "object" && "code" in e && (e as { code: unknown }).code === "42501";

/**
 * Which design is open is kept on the room itself, so without this, opening a
 * design on one person's phone would switch everyone else's screen to it.
 * Keep each device on the design it had open.
 */
function keepOpenDesigns(doc: Doc): Doc {
  const local = new Map(useProjectStore.getState().rooms.map((r) => [r.id, r.activeDesignId]));
  return {
    ...doc,
    rooms: doc.rooms.map((r) => {
      const open = local.get(r.id);
      return open && open !== r.activeDesignId && r.designs.some((d) => d.id === open) ? switchDesign(r, open) : r;
    }),
  };
}

/** Put a document into the editor without making an undo step or echoing it back up. */
function apply(doc: Doc) {
  applying = true;
  const temporal = useProjectStore.temporal.getState();
  temporal.pause();
  useProjectStore.setState((s) => {
    // If what was open has gone (say you left a household), open one of your own instead.
    const roomKept = doc.rooms.some((r) => r.id === s.activeRoomId);
    const projectKept = doc.projects.some((p) => p.id === s.activeProjectId);
    const activeProjectId = projectKept ? s.activeProjectId : (doc.projects.find((p) => doc.rooms.some((r) => r.projectId === p.id))?.id ?? doc.projects[0]?.id ?? null);
    const activeRoomId = roomKept ? s.activeRoomId : (doc.rooms.find((r) => r.projectId === activeProjectId)?.id ?? null);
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
  // Someone else (or another of your devices) may have changed the same things since this
  // device last looked: merge their changes in rather than saving over them.
  let doc2 = doc;
  for (const t of TABLES) {
    const ids = upserts[t].filter((r) => pushed[t].has(r.id)).map((r) => r.id);
    if (!ids.length) continue;
    const theirs = new Map<string, unknown>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await db.from(t).select("id,data").in("id", ids.slice(i, i + 200));
      if (error) throw error;
      for (const r of data ?? []) theirs.set(r.id, r.data);
    }
    upserts[t] = upserts[t].map((r) => {
      const remote = theirs.get(r.id);
      const base = JSON.parse(pushed[t].get(r.id)!);
      if (remote === undefined || stable(remote) === stable(base)) return r;
      const data = mergeRow(t, base, r.data, remote);
      doc2 = replaceIn(doc2, t, data as { id: string });
      return { ...r, data };
    });
  }
  if (doc2 !== doc) applyMerged(doc, doc2);
  for (const t of TABLES) {
    for (let i = 0; i < upserts[t].length; i += 200) {
      // Someone else's room keeps its owner when you change it; new things are yours.
      const chunk = upserts[t].slice(i, i + 200).map((r) => ({ ...r, owner_id: rowOwners.get(`${t}:${r.id}`) ?? userId, updated_at: now }));
      const { error } = await db.from(t).upsert(chunk, { onConflict: "owner_id,id" });
      if (error) {
        if (isDenied(error)) return reloadAfterDenied();
        throw error;
      }
      for (const r of chunk) rowOwners.set(`${t}:${r.id}`, r.owner_id!);
    }
    if (deletes[t].length) {
      const { error } = await db.from(t).delete().in("id", deletes[t]);
      if (error) throw error;
      for (const id of deletes[t]) rowOwners.delete(`${t}:${id}`);
    }
  }
  publishOwners();
  pushed = snapshot(doc2);
  setCloud({ status: "saved", lastSavedAt: Date.now(), message: null });
  void syncFiles();
}

const SLICE: Record<Table, keyof Doc> = { rd_homes: "projects", rd_rooms: "rooms", rd_products: "products", rd_schemes: "schemes", rd_inspiration: "inspiration" };

/**
 * Show merged objects in the editor, without an undo step or an echo back up. Anything
 * edited again while the merge was in flight is left as it is and goes up on the next save.
 */
function applyMerged(before: Doc, after: Doc) {
  applying = true;
  const temporal = useProjectStore.temporal.getState();
  temporal.pause();
  useProjectStore.setState((s) => {
    const out: Partial<Doc> = {};
    for (const key of Object.values(SLICE)) {
      if (before[key] === after[key]) continue;
      const was = new Map((before[key] as Array<{ id: string }>).map((x) => [x.id, x]));
      const now = new Map((after[key] as Array<{ id: string }>).map((x) => [x.id, x]));
      (out as Record<string, unknown>)[key] = (s[key] as Array<{ id: string }>).map((x) => (was.get(x.id) === x && now.get(x.id) !== x ? now.get(x.id)! : x));
    }
    return out;
  });
  temporal.resume();
  applying = false;
}

/** The document with one saved object swapped for its merged version. */
function replaceIn(doc: Doc, t: Table, item: { id: string }): Doc {
  const key = SLICE[t];
  return { ...doc, [key]: (doc[key] as Array<{ id: string }>).map((x) => (x.id === item.id ? item : x)) };
}

/** Lost access to something mid-save: take what the account holds now. */
async function reloadAfterDenied() {
  const cloud = keepOpenDesigns(await pullAll());
  pushed = snapshot(cloud);
  apply(cloud);
  await loadHousehold();
  setCloud({ status: "saved", lastSavedAt: Date.now(), message: "Some changes weren't saved because you're no longer in that household." });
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
  const pulled = await pullAll();
  const local = docOf();
  const cloud = keepSame(local, pulled);
  const merged = isEmpty(cloud) ? local : mergeFirst(local, cloud);
  pushed = snapshot(cloud);
  apply(merged);
  // don't leave someone signing in on a new device in the empty home it started with
  const store = useProjectStore.getState();
  const open = homeToOpen(merged, store.activeProjectId);
  if (open && open !== store.activeProjectId) store.setActiveProject(open);
  ready = true;
  await pushNow();
  await loadHousehold();
  await syncFiles(true);
}

/** Back on this tab: take the account's latest, unless there are changes here still waiting to go up. */
async function refresh() {
  if (!userId || !ready || timer) return;
  if (diff(pushed, docOf()).count) return pushNow();
  setCloud({ status: "syncing" });
  const pulled = keepOpenDesigns(await pullAll());
  const cloud = keepSame(docOf(), pulled);
  pushed = snapshot(cloud);
  if (diff(snapshot(docOf()), cloud).count) apply(cloud);
  setCloud({ status: "saved", lastSavedAt: Date.now(), message: null });
  await loadHousehold();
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
    // Your own folder first, then everyone else's in the household (read only).
    const others = (useCloudStore.getState().household?.members ?? []).map((m) => m.userId).filter((id) => id !== userId);
    const list = async (folder: string) => {
      const names = new Set<string>();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db.list(folder, { limit: 1000, offset });
        if (error) throw error;
        for (const o of data ?? []) names.add(o.name);
        if (!data || data.length < 1000) break;
      }
      return names;
    };
    for (const p of FILE_PREFIXES) {
      const remote = await list(`${userId}/${p.remote}`);
      const theirs = new Map<string, string>();
      if (download) for (const other of others) for (const key of await list(`${other}/${p.remote}`)) if (!remote.has(key)) theirs.set(key, other);
      for (const k of local) {
        if (!k.startsWith(p.local)) continue;
        const key = k.slice(p.local.length);
        if (remote.has(key) || theirs.has(key)) continue;
        const blob = await idbGet<Blob>(k);
        if (!blob || blob.size > MAX_UPLOAD) continue;
        await db.upload(`${userId}/${p.remote}/${key}`, blob, { upsert: true, contentType: blob.type || undefined });
      }
      if (download)
        for (const [key, owner] of [...[...remote].map((k) => [k, userId!] as const), ...theirs]) {
          if (local.has(p.local + key)) continue;
          const { data } = await db.download(`${owner}/${p.remote}/${key}`);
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
  setCurrentUserId(id);
  if (!id) {
    ready = false;
    pushed = emptySnapshot();
    rowOwners = new Map();
    setCloud({ email: null, userId: null, status: "signedOut", message: null, owners: {}, household: null, invites: [] });
    return;
  }
  setCloud({ email: session?.user.email ?? null, userId: id });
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
  // With other people in the household, pick up their changes every minute while the app is open.
  setInterval(() => {
    const others = (useCloudStore.getState().household?.members.length ?? 0) > 1;
    if (others && document.visibilityState === "visible") void run(refresh);
  }, 60_000);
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

export async function signUp(email: string, password: string): Promise<string | null> {
  const { data, error } = await supabase().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
  if (error) return error.message;
  return data.session ? null : "Check your email for a link to confirm your account, then sign in here.";
}

/* ------------------------------ Households ------------------------------ */

/** Read the household you're in and any invites to you. Quietly off if households aren't set up yet. */
export async function loadHousehold(): Promise<void> {
  if (!userId) return;
  const db = supabase();
  const [mem, hh, inv] = await Promise.all([
    db.from("rd_household_members").select("household_id,user_id,email,role"),
    db.from("rd_households").select("id,name,owner_id"),
    db.from("rd_household_invites").select("household_id,email,invited_by_email"),
  ]);
  if (mem.error || hh.error || inv.error) {
    setCloud({ householdsAvailable: false, household: null, invites: [] });
    return;
  }
  const mine = mem.data.find((m) => m.user_id === userId);
  const home = mine ? hh.data.find((h) => h.id === mine.household_id) : undefined;
  const members: HouseholdMember[] = mem.data
    .filter((m) => m.household_id === mine?.household_id)
    .map((m) => ({ userId: m.user_id, email: m.email, role: m.role }))
    .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === "owner" ? -1 : 1));
  const household: Household | null = home
    ? { id: home.id, name: home.name, ownerId: home.owner_id, members, invites: inv.data.filter((i) => i.household_id === home.id).map((i) => i.email) }
    : null;
  const me = (useCloudStore.getState().email ?? "").toLowerCase();
  const invites: HouseholdInvite[] = inv.data
    .filter((i) => i.email === me && i.household_id !== home?.id)
    .map((i) => ({ householdId: i.household_id, fromEmail: i.invited_by_email, householdName: hh.data.find((h) => h.id === i.household_id)?.name ?? "A household" }));
  const before = useCloudStore.getState().household;
  setCloud({ householdsAvailable: true, household, invites });
  // Joined, left or someone new: fetch what you can see now.
  const sig = (h: Household | null) => (h ? h.members.map((m) => m.userId).sort().join() : "");
  if (sig(before) !== sig(household) && before !== null) void run(refresh);
}

async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<string | null> {
  const { error } = await supabase().rpc(fn, args);
  if (error) return error.message;
  await loadHousehold();
  return null;
}

export const inviteToHousehold = (email: string) => rpc("rd_household_invite", { p_email: email });
export const cancelInvite = (email: string) => rpc("rd_household_cancel_invite", { p_email: email });
export const removeFromHousehold = (memberId: string) => rpc("rd_household_remove", { p_user: memberId });
export const renameHousehold = (name: string) => rpc("rd_household_rename", { p_name: name });
export const declineInvite = (householdId: string) => rpc("rd_household_decline", { p_household: householdId });

/** Join, then pull everything the household shares. */
export async function acceptInvite(householdId: string): Promise<string | null> {
  const err = await rpc("rd_household_accept", { p_household: householdId });
  if (!err) await run(refresh);
  return err;
}

/** Leave (or, for the owner, close) the household; you keep your own work. */
export async function leaveHousehold(): Promise<string | null> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
    await run(pushNow);
  }
  const err = await rpc("rd_household_leave");
  if (!err) await run(refresh);
  return err;
}
