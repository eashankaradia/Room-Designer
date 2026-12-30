"use client";

import { createStore, del, get, keys, set } from "idb-keyval";
import { create } from "zustand";
import { stable } from "./cloud/merge";
import { getImageUrl } from "./images";
import { savesNothing } from "./testRoom/isTestRoom";
import type { Product, Room } from "./types";

/**
 * Small pictures of designs. One is drawn once and kept on this device until
 * something in that design (or the room's walls, doors and windows) changes.
 */

/** Goes up when the pictures should all be drawn again (a new angle, other light). */
const VERSION = 1;

/** A short fingerprint of text (cyrb53). */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Everything the picture shows, and nothing else: renaming a room or opening another design keeps it. */
export function snapshotKey(shown: Room, products: Product[]): string {
  const { designs: _d, activeDesignId: _a, name: _n, updatedAt: _u, createdAt: _c, views: _v, lighting, house: _h, ...rest } = shown;
  void [_d, _a, _n, _u, _c, _v, _h];
  const used = new Set(rest.furniture.map((f) => f.productId));
  const lib = products.filter((p) => used.has(p.id)).map((p) => [p.id, p.updatedAt]);
  return hash(stable([VERSION, rest, lighting.fixtures, lighting.overhead, lib]));
}

type Snapshot = { url: string } | "missing" | "failed";
/** By snapshotKey: the picture, or that it still has to be drawn, or that it couldn't be. Absent: not looked for yet. */
export const useSnapshots = create<{ shots: Record<string, Snapshot> }>(() => ({ shots: {} }));
const put = (key: string, shot: Snapshot) => useSnapshots.setState((s) => ({ shots: { ...s.shots, [key]: shot } }));

// a place of its own, so clearing out old pictures can't touch the person's photos
let saved: ReturnType<typeof createStore> | null = null;
const shelf = () => (saved ??= createStore("room-designer-snapshots", "designs"));
/** Where a design's picture is kept (a copied room's designs can share ids with the first's). */
export const placeOf = (roomId: string, designId: string) => `${roomId}:${designId}`;
/** One per design: a changed design's picture replaces the old one. */
interface Kept {
  key: string;
  blob: Blob;
}

const looking = new Set<string>();
/** Find a design's picture among those kept on this device, or say it has to be drawn. */
export async function lookForSnapshot(place: string, key: string) {
  if (looking.has(key) || useSnapshots.getState().shots[key]) return;
  looking.add(key);
  const kept = savesNothing() ? undefined : await get<Kept>(place, shelf()).catch(() => undefined);
  looking.delete(key);
  put(key, kept?.key === key ? { url: URL.createObjectURL(kept.blob) } : "missing");
}

/** Photos and pictures used in the room that haven't reached this device yet. */
async function lacksImages(shown: Room, products: Product[]) {
  const wanted = shown.furniture.flatMap((f) => (f.params.artImageKey ? [f.params.artImageKey] : []));
  for (const p of products) if (shown.furniture.some((f) => f.productId === p.id)) wanted.push(...p.imageKeys);
  const urls = await Promise.all(wanted.map((k) => getImageUrl(k).catch(() => null)));
  return urls.some((u) => !u);
}

export async function keepSnapshot(place: string, key: string, blob: Blob, shown: Room, products: Product[]) {
  put(key, { url: URL.createObjectURL(blob) });
  // nothing is saved from a read-only link, nor a picture drawn before its photos had arrived
  if (savesNothing() || (await lacksImages(shown, products))) return;
  await set(place, { key, blob } satisfies Kept, shelf()).catch(() => {});
}

export const snapshotFailed = (key: string) => put(key, "failed");

/** Drop the pictures of designs that are gone. */
export async function tidySnapshots(rooms: Room[]) {
  if (savesNothing()) return;
  const live = new Set(rooms.flatMap((r) => r.designs.map((d) => placeOf(r.id, d.id))));
  try {
    for (const k of await keys<string>(shelf())) if (!live.has(k)) await del(k, shelf());
  } catch {
    // no storage here: the pictures last as long as the page
  }
}
