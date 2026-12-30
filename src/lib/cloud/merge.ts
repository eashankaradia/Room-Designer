import type { DesignContent, Room } from "@/lib/types";

/**
 * Three-way merge of saved objects, so two people (or two devices) changing
 * the same room at the same time both keep their changes.
 *
 * `base` is the version this device last saw in the account, `local` is this
 * device's version and `remote` is what is in the account now. Whatever only
 * one side changed is taken from that side. Lists of things with ids
 * (designs, furniture, doors...) are merged item by item. Only when both sides
 * changed the very same value does this device's version win.
 */

type Json = unknown;

const isObj = (v: Json): v is Record<string, Json> => !!v && typeof v === "object" && !Array.isArray(v);
const hasIds = (v: Json): v is Array<{ id: string }> => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === "string");

/** JSON with object keys sorted, so equal values compare equal whatever order their keys were written in. */
export function stable(v: Json): string {
  return JSON.stringify(v, (_k, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
}
const same = (a: Json, b: Json) => stable(a) === stable(b);

export function merge3<T>(base: T | undefined, local: T, remote: T): T {
  if (same(local, remote)) return local;
  if (base !== undefined && same(local, base)) return remote;
  if (base !== undefined && same(remote, base)) return local;
  // both changed it
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : undefined;
    const out: Record<string, Json> = {};
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    for (const k of keys) {
      const inL = k in local;
      const inR = k in remote;
      const inB = !!b && k in b;
      if (inL && inR) out[k] = merge3(b?.[k], local[k], remote[k]);
      else if (inL) {
        // gone from the account: removed there unless this device changed it since
        if (!(inB && same(local[k], b![k]))) out[k] = local[k];
      } else if (!(inB && same(remote[k], b![k]))) out[k] = remote[k];
    }
    return out as T;
  }
  if ((hasIds(local) || (Array.isArray(local) && local.length === 0)) && (hasIds(remote) || (Array.isArray(remote) && remote.length === 0)) && (hasIds(local) || hasIds(remote))) {
    return mergeById(Array.isArray(base) ? (base as Array<{ id: string }>) : undefined, local as Array<{ id: string }>, remote as Array<{ id: string }>) as T;
  }
  return local;
}

function mergeById(base: Array<{ id: string }> | undefined, local: Array<{ id: string }>, remote: Array<{ id: string }>) {
  const b = new Map((base ?? []).map((x) => [x.id, x]));
  const r = new Map(remote.map((x) => [x.id, x]));
  const l = new Map(local.map((x) => [x.id, x]));
  const out: Array<{ id: string }> = [];
  for (const item of local) {
    const theirs = r.get(item.id);
    if (theirs) out.push(merge3(b.get(item.id), item, theirs));
    // deleted in the account: gone, unless this device changed it since
    else if (!(b.has(item.id) && same(item, b.get(item.id)))) out.push(item);
  }
  for (const item of remote) {
    if (l.has(item.id)) continue;
    // deleted here: stays gone, unless someone changed it in the account since
    if (!(b.has(item.id) && same(item, b.get(item.id)))) out.push(item);
  }
  return out;
}

const CONTENT_KEYS: Array<keyof DesignContent> = ["furniture", "floorMaterial", "floorLaying", "wallFinish", "wallFinishes", "ceilingColor", "skirtingColor", "skirtingProfile", "lighting", "boundary", "boundaries"];

/**
 * A room with every design holding its own content and nothing about which
 * design is open: two devices with different designs open then only differ
 * where their content really differs.
 */
function canonical(room: Room): Record<string, Json> {
  const c: Record<string, Json> = { ...room };
  const open: Record<string, Json> = {};
  for (const k of CONTENT_KEYS) {
    // left out when there's none, so it doesn't read as something changed
    if (room[k] !== undefined) open[k] = room[k];
    delete c[k];
  }
  c.designs = room.designs.map((d) => {
    if (d.id !== room.activeDesignId) return d;
    const mine: Record<string, Json> = { ...d };
    for (const k of CONTENT_KEYS) delete mine[k];
    return { ...mine, ...open };
  });
  delete c.activeDesignId;
  delete c.updatedAt;
  return c;
}

/** Merge a room changed both here and in the account, keeping this device on the design it has open. */
export function mergeRoom(base: Room | undefined, local: Room, remote: Room): Room {
  const merged = merge3(base ? canonical(base) : undefined, canonical(local), canonical(remote)) as unknown as Room;
  const open = merged.designs.find((d) => d.id === local.activeDesignId) ?? merged.designs.find((d) => d.id === remote.activeDesignId) ?? merged.designs[0];
  const out = { ...merged, activeDesignId: open?.id ?? local.activeDesignId, updatedAt: local.updatedAt > remote.updatedAt ? local.updatedAt : remote.updatedAt } as Room;
  if (open) for (const k of CONTENT_KEYS) if (open[k] !== undefined) (out as unknown as Record<string, Json>)[k] = structuredClone(open[k]);
  return out;
}

/** Merge one saved row: rooms by design, everything else field by field. */
export function mergeRow(table: string, base: Json | undefined, local: Json, remote: Json): Json {
  if (table === "rd_rooms") return mergeRoom(base as Room | undefined, local as Room, remote as Room);
  return merge3(base, local, remote);
}
