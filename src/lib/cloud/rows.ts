import { DEFAULT_PROJECT_NAME } from "../defaults";
import { stable } from "./merge";
import type { InspirationPin, MaterialScheme, Product, Project, Room } from "@/lib/types";

/** The saved document: the same slices the browser keeps in localStorage. */
export interface Doc {
  projects: Project[];
  rooms: Room[];
  products: Product[];
  schemes: MaterialScheme[];
  inspiration: InspirationPin[];
}

export type Table = "rd_homes" | "rd_rooms" | "rd_products" | "rd_schemes" | "rd_inspiration";
export const TABLES: Table[] = ["rd_homes", "rd_rooms", "rd_products", "rd_schemes", "rd_inspiration"];

export interface Row {
  id: string;
  data: unknown;
  name?: string;
  home_id?: string | null;
}

/** One JSON string per object, keyed by table then id, so changes can be found by comparing strings. */
export type Snapshot = Record<Table, Map<string, string>>;

export function toRows(doc: Doc): Record<Table, Row[]> {
  return {
    rd_homes: doc.projects.map((p) => ({ id: p.id, name: p.name, data: p })),
    rd_rooms: doc.rooms.map((r) => ({ id: r.id, name: r.name, home_id: r.projectId, data: r })),
    rd_products: doc.products.map((p) => ({ id: p.id, name: p.name, data: p })),
    rd_schemes: doc.schemes.map((s) => ({ id: s.id, data: s })),
    rd_inspiration: doc.inspiration.map((i) => ({ id: i.id, home_id: i.projectId ?? null, data: i })),
  };
}

export function snapshot(doc: Doc): Snapshot {
  const rows = toRows(doc);
  const out = {} as Snapshot;
  for (const t of TABLES) out[t] = new Map(rows[t].map((r) => [r.id, JSON.stringify(r.data)]));
  return out;
}

export function emptySnapshot(): Snapshot {
  const out = {} as Snapshot;
  for (const t of TABLES) out[t] = new Map();
  return out;
}

/** What to upsert and delete to turn `before` into `doc`. */
export function diff(before: Snapshot, doc: Doc): { upserts: Record<Table, Row[]>; deletes: Record<Table, string[]>; count: number } {
  const rows = toRows(doc);
  const upserts = {} as Record<Table, Row[]>;
  const deletes = {} as Record<Table, string[]>;
  let count = 0;
  for (const t of TABLES) {
    const seen = new Set<string>();
    upserts[t] = rows[t].filter((r) => {
      seen.add(r.id);
      return before[t].get(r.id) !== JSON.stringify(r.data);
    });
    deletes[t] = [...before[t].keys()].filter((id) => !seen.has(id));
    count += upserts[t].length + deletes[t].length;
  }
  return { upserts, deletes, count };
}

export function fromRows(rows: Record<Table, { id: string; data: unknown }[]>): Doc {
  return {
    projects: rows.rd_homes.map((r) => r.data as Project),
    rooms: rows.rd_rooms.map((r) => r.data as Room),
    products: rows.rd_products.map((r) => r.data as Product),
    schemes: rows.rd_schemes.map((r) => r.data as MaterialScheme),
    inspiration: rows.rd_inspiration.map((r) => r.data as InspirationPin),
  };
}

/**
 * `incoming`, holding on to this device's own object wherever the two say the
 * same. The account hands objects back with their fields in another order, so
 * taking its copies as they come looked like every room had changed: the whole
 * 3D view was built again just after opening the app and on coming back to it.
 */
export function keepSame(local: Doc, incoming: Doc): Doc {
  const list = <T extends { id: string }>(mine: T[], theirs: T[]): T[] => {
    const by = new Map(mine.map((x) => [x.id, x]));
    const out = theirs.map((x) => {
      const m = by.get(x.id);
      return m && (m === x || stable(m) === stable(x)) ? m : x;
    });
    return out.length === mine.length && out.every((x, i) => x === mine[i]) ? mine : out;
  };
  return {
    projects: list(local.projects, incoming.projects),
    rooms: list(local.rooms, incoming.rooms),
    products: list(local.products, incoming.products),
    schemes: list(local.schemes, incoming.schemes),
    inspiration: list(local.inspiration, incoming.inspiration),
  };
}

/**
 * First sign-in on a device: what is already in the account wins, and anything
 * only on this device is added to it, so nothing made before signing in is lost.
 */
export function mergeFirst(local: Doc, cloud: Doc): Doc {
  const union = <T extends { id: string }>(c: T[], l: T[]) => {
    const ids = new Set(c.map((x) => x.id));
    return [...c, ...l.filter((x) => !ids.has(x.id))];
  };
  // The empty home the app starts a new device with isn't work to keep: the account has homes already.
  const homes = cloud.projects.length ? local.projects.filter((p) => !isBlankHome(p, local)) : local.projects;
  return {
    projects: union(cloud.projects, homes),
    rooms: union(cloud.rooms, local.rooms),
    products: union(cloud.products, local.products),
    schemes: union(cloud.schemes, local.schemes),
    inspiration: union(cloud.inspiration, local.inspiration),
  };
}

/** A home nobody has touched: still called what the app called it, with no rooms or pins in it. */
export const isBlankHome = (p: Project, doc: Doc): boolean =>
  p.name === DEFAULT_PROJECT_NAME && !doc.rooms.some((r) => r.projectId === p.id) && !doc.inspiration.some((i) => i.projectId === p.id);

/**
 * The home to open once the account has loaded: the one that was open, unless that is
 * a blank home and another has rooms, which is the one the person came for.
 */
export function homeToOpen(doc: Doc, activeProjectId: string | null): string | null {
  const active = doc.projects.find((p) => p.id === activeProjectId);
  if (active && !isBlankHome(active, doc)) return active.id;
  return doc.projects.find((p) => doc.rooms.some((r) => r.projectId === p.id))?.id ?? active?.id ?? doc.projects[0]?.id ?? null;
}

export function isEmpty(doc: Doc): boolean {
  return !doc.projects.length && !doc.rooms.length && !doc.products.length && !doc.schemes.length && !doc.inspiration.length;
}
