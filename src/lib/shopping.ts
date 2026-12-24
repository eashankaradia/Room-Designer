import { addOption, baseDesign, designContent, onStarter, optionOf } from "./designs";
import type { FurnitureCategory, FurniturePlacement, Product, Room } from "./types";

/**
 * The shopping list of a design: everything in it that you don't own yet.
 * Pure functions over a Room, like lib/designs.
 */

/** Figures and the building itself are never bought from the list. */
const NEVER_BOUGHT = new Set<FurnitureCategory>(["person", "staircase"]);
export const isBuyable = (f: Pick<FurniturePlacement, "category">) => !NEVER_BOUGHT.has(f.category);

const starterFurniture = (room: Room) => (onStarter(room) ? room.furniture : baseDesign(room)?.furniture ?? []);

/**
 * Is a piece still the one with the same id in the starter room? Trying another
 * option in a spot keeps the id but makes it a different thing. Renaming or
 * resizing a generic piece doesn't.
 */
function sameThing(a: FurniturePlacement, b: FurniturePlacement): boolean {
  if (a.productId || b.productId) return a.productId === b.productId;
  return a.category === b.category && (a.name === b.name || (a.widthCm === b.widthCm && a.depthCm === b.depthCm && a.heightCm === b.heightCm));
}

/** Tells whether you own a piece of any of the room's designs. */
export function ownership(room: Room, products: Product[]): (f: FurniturePlacement) => boolean {
  const starter = new Map(starterFurniture(room).map((f) => [f.id, f]));
  const owned = new Set(products.filter((p) => p.owned).map((p) => p.id));
  return (f) => {
    if (f.productId && owned.has(f.productId)) return true;
    const s = starter.get(f.id);
    if (!s) return !!f.owned;
    return sameThing(s, f) && !!(s.owned || f.owned);
  };
}

/** One thing to buy, and how many of it. */
export interface ShoppingLine {
  key: string;
  name: string;
  category: FurnitureCategory;
  /** The pieces in the design this line stands for. */
  ids: string[];
  /** The library product, when the piece came from one. */
  product?: Product;
  widthCm: number;
  depthCm: number;
  heightCm: number;
}

export function shoppingList(room: Room, designId: string, products: Product[]): ShoppingLine[] {
  const isOwned = ownership(room, products);
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = new Map<string, ShoppingLine>();
  for (const f of designContent(room, designId)?.furniture ?? []) {
    if (!isBuyable(f) || isOwned(f)) continue;
    const product = f.productId ? byId.get(f.productId) : undefined;
    const key = product ? `product:${product.id}` : ["piece", f.category, f.name, f.widthCm, f.depthCm, f.heightCm].join("|");
    const line = lines.get(key);
    if (line) line.ids.push(f.id);
    else lines.set(key, { key, name: product?.name ?? f.name, category: f.category, ids: [f.id], product, widthCm: f.widthCm, depthCm: f.depthCm, heightCm: f.heightCm });
  }
  return [...lines.values()];
}

/** What the priced lines come to, one total per currency, and how many pieces have no price. */
export function shoppingTotal(lines: ShoppingLine[]) {
  const totals = new Map<string, number>();
  let priced = 0;
  let unpriced = 0;
  for (const l of lines) {
    const price = l.product?.price;
    if (!price) {
      unpriced += l.ids.length;
      continue;
    }
    priced += l.ids.length;
    totals.set(price.currency, (totals.get(price.currency) ?? 0) + price.amount * l.ids.length);
  }
  return { totals: [...totals].map(([currency, amount]) => ({ currency, amount })), priced, unpriced };
}

/** Lines that came from a product, by shop, then the generic pieces nothing has been picked for. */
export function byShop(lines: ShoppingLine[]): { shops: Array<{ shop: string; lines: ShoppingLine[] }>; generic: ShoppingLine[] } {
  const shops = new Map<string, ShoppingLine[]>();
  for (const l of lines) if (l.product) shops.set(l.product.retailer, [...(shops.get(l.product.retailer) ?? []), l]);
  return {
    // products with no shop named go last
    shops: [...shops].map(([shop, ls]) => ({ shop, lines: ls })).sort((a, b) => Number(!a.shop) - Number(!b.shop) || a.shop.localeCompare(b.shop)),
    generic: lines.filter((l) => !l.product),
  };
}

/* ------------------------------ Ticking things off ------------------------------ */

function mapDesign(room: Room, designId: string | undefined, fn: (fs: FurniturePlacement[]) => FurniturePlacement[]): Room {
  if (designId === room.activeDesignId) return { ...room, furniture: fn(room.furniture) };
  return { ...room, designs: room.designs.map((d) => (d.id === designId ? { ...d, furniture: fn(d.furniture), updatedAt: new Date().toISOString() } : d)) };
}

/**
 * Bought: the pieces count as owned, and the starter room (what you own) gets
 * them too. Where the starter has something else in that spot, the new piece
 * is shown there and the old one stays as an option, so nothing is lost.
 */
export function markBought(room: Room, designId: string, ids: string[]): Room {
  const bought = (designContent(room, designId)?.furniture ?? []).filter((f) => ids.includes(f.id));
  const next = mapDesign(room, designId, (fs) => fs.map((f) => (ids.includes(f.id) ? { ...f, owned: true } : f)));
  const base = baseDesign(room);
  if (!base || base.id === designId) return next;
  return mapDesign(next, base.id, (fs) => {
    const have = new Map(fs.map((f) => [f.id, f]));
    for (const piece of bought) {
      const s = have.get(piece.id);
      if (!s) have.set(piece.id, { ...structuredClone(piece), owned: true, options: undefined, optionIndex: undefined });
      else if (sameThing(s, piece)) have.set(piece.id, { ...s, owned: true });
      else have.set(piece.id, { ...addOption(s, optionOf(piece)), owned: true });
    }
    return [...have.values()];
  });
}

/** How things stood before a tick, so unticking puts them back exactly. */
export interface BeforeBought {
  design: Array<{ id: string; owned: boolean | undefined }>;
  starter: FurniturePlacement[];
}

export function beforeBought(room: Room, designId: string, ids: string[]): BeforeBought {
  return {
    design: (designContent(room, designId)?.furniture ?? []).filter((f) => ids.includes(f.id)).map((f) => ({ id: f.id, owned: f.owned })),
    starter: structuredClone(starterFurniture(room).filter((f) => ids.includes(f.id))),
  };
}

export function unmarkBought(room: Room, designId: string, before: BeforeBought): Room {
  const was = new Map(before.design.map((d) => [d.id, d.owned]));
  const next = mapDesign(room, designId, (fs) => fs.map((f) => (was.has(f.id) ? { ...f, owned: was.get(f.id) } : f)));
  const base = baseDesign(room);
  if (!base || base.id === designId) return next;
  const old = new Map(before.starter.map((f) => [f.id, f]));
  return mapDesign(next, base.id, (fs) => fs.flatMap((f) => (!was.has(f.id) ? [f] : old.has(f.id) ? [old.get(f.id)!] : [])));
}
