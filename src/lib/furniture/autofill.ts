import type { FurniturePlacement, Room, StoredThing } from "../types";
import { standingAnywhere } from "../geometry/shelves";
import { HOUSEHOLD_BY_KIND } from "./household";
import { canOpen, contentsOf, isOnTop, storageSpaces, thingsIn, withContents, type StorageSpace } from "./storage";
import { STUFF_BY_KIND, type Stuff, type StuffPlace } from "./stuff";

/**
 * "Fill it for me": fills a piece's shelves, rails and drawers with things that
 * suit the room it is in. What is offered comes from the room's name and the
 * furniture around the piece; what goes on each shelf is what fits there.
 */

export type RoomUse = "living" | "kitchen" | "dining" | "bedroom" | "kids" | "bathroom" | "study" | "hall" | "utility" | "garage" | "dressing";

export interface FillTheme {
  id: string;
  label: string;
  shelf: string[];
  drawer?: string[];
  rail?: string[];
  /** What goes on top of a bookcase or cabinet. Left out, plants, vases and ornaments. */
  top?: string[];
}

const RAIL = ["shirts", "dresses", "coats", "hungTrousers", "suits"];
const DECOR = ["plants", "vases", "ornaments", "photoFrames"];
const BOXES = ["storageBoxes", "baskets"];

/** Each room's own mix has the room's id; the rest are one kind of thing. */
const THEMES: FillTheme[] = [
  { id: "living", label: "Living room mix", shelf: ["books", "ornaments", "plants", "photoFrames", "books", "vases", "candles", "records", "baskets"], drawer: ["films", "magazines", "gadgets", "boardGames", "photoAlbums", "candles"], rail: ["coats"] },
  { id: "kitchen", label: "Kitchen mix", shelf: ["plates", "mugs", "bowls", "jars", "glasses", "cookbooks", "pasta", "plants", "pans"], drawer: ["cutlery", "teaTowels", "foodTubs", "spices", "pans"], top: ["cookbooks", "plants", "jars", "baskets"] },
  { id: "dining", label: "Dining room mix", shelf: ["plates", "glasses", "bowls", "wine", "candles", "vases", "ornaments"], drawer: ["cutlery", "teaTowels", "candles"] },
  { id: "bedroom", label: "Bedroom mix", shelf: ["books", "photoFrames", "jumpers", "candles", "plants", "handbags", "jewellery", "baskets"], drawer: ["jumpers", "tshirts", "underwear", "socks", "pyjamas", "jewellery"], rail: RAIL },
  { id: "kids", label: "Children's room mix", shelf: ["toys", "books", "boardGames", "artSupplies", "toys", "baskets"], drawer: ["toys", "artSupplies", "tshirts", "pyjamas", "socks"], rail: ["shirts", "coats"], top: ["toys", "baskets"] },
  { id: "bathroom", label: "Bathroom mix", shelf: ["towels", "toiletries", "rolledTowels", "toiletRolls", "candles", "plants", "baskets"], drawer: ["makeup", "toiletries", "towels", "firstAid"], rail: ["pyjamas"], top: ["plants", "rolledTowels", "candles"] },
  { id: "study", label: "Study mix", shelf: ["books", "files", "plants", "storageBoxes", "photoFrames", "artSupplies", "books", "ornaments"], drawer: ["files", "artSupplies", "gadgets"], rail: ["coats"] },
  { id: "hall", label: "Hallway mix", shelf: ["baskets", "hats", "trainers", "plants", "photoFrames", "boots", "handbags"], drawer: ["scarves", "gadgets", "lightBulbs", "files"], rail: ["coats"], top: ["plants", "hats", "photoFrames", "vases"] },
  { id: "utility", label: "Utility room mix", shelf: ["cleaning", "laundry", "baskets", "towels", "storageBoxes", "lightBulbs", "tools"], drawer: ["teaTowels", "lightBulbs", "cleaning", "tools"], rail: ["shirts"], top: BOXES },
  { id: "garage", label: "Garage mix", shelf: ["tools", "paint", "storageBoxes", "powerTools", "screws", "carCare", "sportsBalls", "gardenBits"], drawer: ["screws", "tools", "sprayPaint"], rail: ["coats"], top: ["storageBoxes", "camping"] },
  { id: "dressing", label: "Dressing room mix", shelf: ["jumpers", "handbags", "heels", "jeans", "hats", "trainers", "shoeBoxes"], drawer: ["underwear", "socks", "jewellery", "belts", "scarves", "tshirts"], rail: RAIL, top: ["hats", "shoeBoxes", "suitcases"] },

  { id: "library", label: "Books", shelf: ["books", "books", "books", "ornaments", "photoFrames"], drawer: ["magazines", "photoAlbums", "books"], top: ["books", "plants"] },
  { id: "display", label: "Plants and ornaments", shelf: DECOR, drawer: ["candles", "photoAlbums"] },
  { id: "games", label: "Games, films and music", shelf: ["records", "boardGames", "films", "records"], drawer: ["films", "boardGames", "gadgets"] },
  { id: "drinks", label: "Drinks and glasses", shelf: ["glasses", "wine", "glasses", "bottles"], drawer: ["cutlery", "teaTowels"], top: ["wine", "vases", "plants"] },
  { id: "crockery", label: "Plates and glasses", shelf: ["plates", "glasses", "bowls", "mugs"], drawer: ["cutlery", "teaTowels"], top: ["vases", "plants"] },
  { id: "pantry", label: "Food", shelf: ["tins", "jars", "pasta", "cereal", "bottles", "spices", "snacks", "fruit"], drawer: ["spices", "snacks", "foodTubs", "tins"], top: BOXES },
  { id: "cooking", label: "Pots, pans and cookbooks", shelf: ["pans", "cookbooks", "appliances", "foodTubs"], drawer: ["pans", "teaTowels", "cutlery"], top: BOXES },
  { id: "clothes", label: "Folded clothes", shelf: ["jumpers", "tshirts", "jeans", "pyjamas"], drawer: ["tshirts", "jumpers", "underwear", "socks", "gymKit"], rail: RAIL, top: BOXES },
  { id: "shoes", label: "Shoes", shelf: ["trainers", "heels", "boots", "flats", "shoeBoxes"], drawer: ["flats", "socks"], rail: ["coats"], top: ["shoeBoxes", "hats"] },
  { id: "bags", label: "Bags and hats", shelf: ["handbags", "hats", "suitcases"], drawer: ["scarves", "belts", "jewellery"], rail: ["coats"], top: ["hats", "suitcases"] },
  { id: "linen", label: "Towels and bedding", shelf: ["towels", "bedding", "duvets", "pillows", "rolledTowels"], drawer: ["bedding", "towels"], top: BOXES },
  { id: "toiletries", label: "Toiletries", shelf: ["toiletries", "makeup", "toiletRolls", "firstAid"], drawer: ["makeup", "toiletries", "firstAid"], top: ["baskets", "toiletRolls"] },
  { id: "toys", label: "Toys and games", shelf: ["toys", "boardGames", "toys", "baskets"], drawer: ["toys", "boardGames"], top: ["toys"] },
  { id: "crafts", label: "Arts and crafts", shelf: ["artSupplies", "storageBoxes", "books", "artSupplies"], drawer: ["artSupplies"], top: BOXES },
  { id: "paperwork", label: "Files and paperwork", shelf: ["files", "storageBoxes", "files", "photoAlbums"], drawer: ["files", "magazines"], top: BOXES },
  { id: "cleaning", label: "Cleaning and laundry", shelf: ["cleaning", "laundry", "baskets", "toiletRolls"], drawer: ["cleaning", "teaTowels"], top: BOXES },
  { id: "diy", label: "Tools and paint", shelf: ["tools", "paint", "powerTools", "screws", "sprayPaint"], drawer: ["screws", "tools", "sprayPaint"], top: BOXES },
  { id: "outdoors", label: "Sports, camping and garden", shelf: ["sportsBalls", "camping", "gardenBits", "carCare"], drawer: ["gymKit", "sportsBalls"], top: ["camping", "storageBoxes"] },
  { id: "boxes", label: "Boxes and baskets", shelf: BOXES, drawer: ["storageBoxes", "lightBulbs"], top: BOXES },
  { id: "fridge", label: "A full fridge", shelf: ["milk", "fruit", "jars", "foodTubs", "bottles", "snacks"], drawer: ["fruit"], top: [] },
  { id: "wine", label: "Wine", shelf: ["wine"], drawer: ["wine"], top: ["wine"] },
];
const THEME = Object.fromEntries(THEMES.map((t) => [t.id, t]));

/** After each room's own mix, what else belongs in it. */
const SUITS: Record<RoomUse, string[]> = {
  living: ["library", "display", "games", "drinks"],
  kitchen: ["crockery", "pantry", "cooking", "drinks"],
  dining: ["crockery", "drinks", "display"],
  bedroom: ["clothes", "library", "linen", "display"],
  kids: ["toys", "library", "crafts", "clothes"],
  bathroom: ["linen", "toiletries", "cleaning", "display"],
  study: ["library", "paperwork", "crafts", "display"],
  hall: ["shoes", "bags", "library", "display"],
  utility: ["cleaning", "linen", "pantry", "boxes"],
  garage: ["diy", "outdoors", "boxes"],
  dressing: ["clothes", "shoes", "bags", "linen"],
};

export const USE_NAMES: Record<RoomUse, string> = { living: "living room", kitchen: "kitchen", dining: "dining room", bedroom: "bedroom", kids: "children's room", bathroom: "bathroom", study: "study", hall: "hallway", utility: "utility room", garage: "garage", dressing: "dressing room" };

/* ------------------------------ What room it is ----------------------------- */

const BY_NAME: Array<[RoomUse, RegExp]> = [
  ["kitchen", /kitchen|pantry|larder|scullery/],
  ["dining", /\bdin(ing|er)\b|breakfast/],
  ["living", /living|lounge|sitting|family|\bsnug\b|reception|front room|\btv\b|media|cinema|\bden\b/],
  ["kids", /nursery|\bkids?\b|child|play ?room|\bbaby|\bboys?\b|\bgirls?\b|\bsons?\b|daughter/],
  ["bedroom", /bed|guest|master|principal/],
  ["dressing", /dressing|wardrobe|closet/],
  ["bathroom", /bath|shower|\bwc\b|toilet|cloakroom|en.?suite|wash ?room|\bloo\b/],
  ["study", /study|office|library|work ?room|studio/],
  ["hall", /\bhall|landing|porch|entrance|corridor|stairs|boot room/],
  ["utility", /utility|laundry/],
  ["garage", /garage|shed|workshop/],
];

/** What a piece of furniture says about the part of the room it stands in. */
function sayingUse(f: FurniturePlacement): RoomUse | null {
  switch (f.category) {
    case "sofa":
    case "armchair":
    case "coffeeTable":
    case "tv":
    case "tvUnit":
    case "tvPanel":
    case "mediaWall":
      return "living";
    case "kitchenBase":
    case "kitchenWall":
    case "kitchenTall":
    case "worktop":
      return "kitchen";
    case "appliance":
      return ["washer", "dryer"].includes(f.params.appliance ?? "washer") ? "utility" : "kitchen";
    case "diningTable":
      return "dining";
    case "bed":
    case "bedsideTable":
      return "bedroom";
    case "dressingTable":
    case "dressingRoom":
      return "dressing";
    case "bath":
    case "shower":
    case "toilet":
    case "bathroomSink":
      return "bathroom";
    case "desk":
    case "officeChair":
      return "study";
    case "garageStorage":
    case "car":
      return "garage";
    case "household":
      return ({ living: "living", children: "kids", kitchen: "kitchen", bathroom: "bathroom", laundry: "utility", office: "study", hallway: "hall", garage: "garage" } as Record<string, RoomUse>)[HOUSEHOLD_BY_KIND[f.params.household!]?.group ?? ""] ?? null;
    default:
      return null;
  }
}

/** How much closer the named use counts as being: a desk beside the bookcase doesn't make a bedroom a study. */
const NAMED_CM = 300;
/** How far away a use counts as being when only the room's name speaks for it. */
const UNSEEN_CM = 350;

/**
 * What the room is used for where this piece stands, likeliest first. The name
 * counts most; in an open-plan room the furniture nearest the piece decides.
 */
export function roomUses(room: Pick<Room, "name" | "furniture" | "outside">, at: Pick<FurniturePlacement, "id" | "xCm" | "zCm">): RoomUse[] {
  const name = room.name.toLowerCase();
  let named = BY_NAME.filter(([, re]) => re.test(name)).map(([use]) => use);
  if (room.outside === "garage" && !named.includes("garage")) named = ["garage", ...named];
  // "Master bathroom", "Kids' bathroom": it is a bathroom
  if (named.includes("bathroom")) named = named.filter((u) => u !== "bedroom" && u !== "kids");
  if (named.includes("kids")) named = named.filter((u) => u !== "bedroom");
  const near = new Map<RoomUse, number>();
  for (const f of room.furniture) {
    if (f.id === at.id) continue;
    let use = sayingUse(f);
    // a bed in a child's room, a washing machine in a kitchen
    if (use === "bedroom" && named.includes("kids")) use = "kids";
    if (use === "utility" && named.includes("kitchen")) use = "kitchen";
    if (use) near.set(use, Math.min(near.get(use) ?? Infinity, Math.hypot(f.xCm - at.xCm, f.zCm - at.zCm)));
  }
  const far = (u: RoomUse) => (near.get(u) ?? UNSEEN_CM) - (named.includes(u) ? NAMED_CM : 0);
  // a bed settles what an unnamed room is, whatever else is in it
  if (!named.length && near.has("bedroom")) near.set("bedroom", Math.min(near.get("bedroom")!, 0));
  return [...new Set([...named, ...near.keys()])].sort((a, b) => far(a) - far(b));
}

/* ------------------------------- What to offer ------------------------------ */

/** Pieces that are for one thing whatever room they are in. */
function ownThemes(f: FurniturePlacement): { only?: string[]; use?: RoomUse; first?: string } {
  const p = f.params;
  if (f.category === "appliance") return { only: [p.appliance === "wineCooler" ? "wine" : "fridge"] };
  if (f.category === "household" && p.household === "wineRack") return { only: ["wine"] };
  if (f.category === "household" && p.household === "toyStorage") return { use: "kids", first: "toys" };
  if (f.category === "household" && p.household === "filingCabinet") return { first: "paperwork" };
  if (f.category === "cabinet" && p.cabinet === "shoe") return { first: "shoes" };
  if (f.category === "cabinet" && p.cabinet === "drawers") return { first: "paperwork" };
  if (["kitchenBase", "kitchenWall", "kitchenTall"].includes(f.category)) return { use: "kitchen" };
  if (f.category === "garageStorage") return { use: "garage" };
  if (["bathroomSink", "mirrorCabinet"].includes(f.category)) return { use: "bathroom", first: "toiletries" };
  if (f.category === "wardrobe" || f.category === "dressingRoom") return { use: "dressing" };
  if (f.category === "bed") return { use: "bedroom", first: "linen" };
  return {};
}

export interface FillChoices {
  /** What the room was taken to be. */
  use: RoomUse | null;
  /** The best few for this piece in this room, best first. */
  best: FillTheme[];
  /** Everything else. */
  more: FillTheme[];
}

/** What this piece can be filled with, the things that suit its room first. */
export function fillChoices(room: Pick<Room, "name" | "furniture" | "outside">, f: FurniturePlacement): FillChoices {
  const own = ownThemes(f);
  if (own.only) return { use: null, best: own.only.map((id) => THEME[id]), more: [] };
  const uses = own.use ? [own.use, ...roomUses(room, f).filter((u) => u !== own.use)] : roomUses(room, f);
  const [use = null, next] = uses;
  const main = use ?? "living";
  const ids = [own.first, main, ...SUITS[main].slice(0, 3), next, ...SUITS[main].slice(3)].filter((id): id is string => !!id);
  const best = [...new Set(ids)].slice(0, 5);
  const rest = THEMES.filter((t) => !best.includes(t.id) && t.id !== "fridge" && t.id !== "wine");
  return { use, best: best.map((id) => THEME[id]), more: rest };
}

/* ---------------------------------- Filling --------------------------------- */

/** Would it look right there: high, wide and deep enough? */
export function fitsIn(s: Stuff, at: Pick<StorageSpace, "kind" | "x0" | "x1" | "z0" | "z1" | "clear">): boolean {
  if (!s.places.includes(at.kind)) return false;
  const w = at.x1 - at.x0;
  const d = Math.abs(at.z1 - at.z0);
  const h = at.clear;
  const l = s.look;
  switch (l.as) {
    case "hang":
      return h >= { shirt: 70, dress: 105, coat: 95, trousers: 75 }[l.garment];
    case "fold":
      return w >= l.w * 0.8 && d >= l.d * 0.65 && h >= l.h * 1.3;
    case "roll":
      return w >= l.r * 2 && h >= l.r * 2;
    case "spines":
      return at.kind === "drawer" ? d >= l.d * 0.8 : h >= l.h[0] + 1 && d >= l.d * 0.75;
    case "box":
      return w >= l.w && h >= l.h && d >= l.d * 0.75;
    case "basket":
      return w >= l.w * 0.8 && h >= l.h * 0.8 && d >= l.d * 0.7;
    case "round":
      return w >= l.r * 2 && d >= l.r * 2 && (at.kind === "drawer" ? h >= l.r * 2 + 0.4 : h >= l.h + 0.4);
    case "plates":
      return w >= l.r * 1.7 && d >= l.r * 1.7 && h >= 6;
    case "pans":
      return w >= 22 && d >= 22 && h >= 9;
    case "cutlery":
      return w >= 18 && d >= 20;
    case "shoes":
      return w >= 20 && d >= 10 && h >= 11;
    case "bags":
      return w >= 22 && d >= 12 && h >= 22;
    case "hats":
      return w >= 24 && d >= 22 && h >= 11;
    case "suitcase":
      return w >= 50 && d >= 26 && h >= 20;
    case "cushions":
      return w >= 38 && d >= 28 && h >= 14;
    case "toys":
      return w >= 16 && d >= 12 && h >= (at.kind === "drawer" ? 8 : 15);
    case "tools":
      return w >= (at.kind === "drawer" ? 20 : 34) && d >= 16 && (at.kind === "drawer" || h >= 20);
    case "jewellery":
      return w >= 16 && d >= 14;
    case "pencils":
      return w >= 9 && d >= 12;
    case "plant":
      return w >= 10 && d >= 9 && h >= 16;
    case "frames":
      return w >= 13 && d >= 6 && h >= 17;
    case "ornaments":
      return w >= 11 && d >= 8 && h >= 14;
  }
}

/** The same numbers in the same order for the same seed. */
function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const isTop = (s: StorageSpace) => /on top$/i.test(s.name);
/** Too high up to put anything on. */
const OUT_OF_REACH_CM = 215;

/** Is what is in this space the person's own doing? Then it stays as it is. */
const theirs = (f: FurniturePlacement, key: string) => !!contentsOf(f, key).label?.trim() || thingsIn(f, key).some((t) => !t.auto);

/** The spaces there is something to do in: not ones the person filled, labelled or stands their own things on. */
export function spacesToFill(f: FurniturePlacement, others: FurniturePlacement[]): StorageSpace[] {
  const standing = JSON.parse(standingAnywhere(f, others) || "{}") as Record<string, unknown>;
  return storageSpaces(f).filter((s) => !theirs(f, s.key) && !standing[s.key]);
}

export const hasAutoThings = (f: Pick<FurniturePlacement, "params">): boolean => Object.values(f.params.contents ?? {}).some((c) => c.things?.some((t) => t.auto));

/** Takes out what was put in for the person, and leaves what they put in. */
export function withoutAuto(f: Pick<FurniturePlacement, "params">): FurniturePlacement["params"] {
  let params = f.params;
  for (const [key, c] of Object.entries(f.params.contents ?? {})) if (c.things?.some((t) => t.auto)) params = withContents({ params }, key, { things: c.things.filter((t) => !t.auto) });
  return params;
}

/** The piece filled with a theme's things. A different `seed` gives another arrangement. */
export function filledWith(f: FurniturePlacement, others: FurniturePlacement[], theme: FillTheme, seed: number): FurniturePlacement["params"] {
  const roll = dice(seed);
  const shuffled = (list: string[]) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(roll() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  // each list is dealt like a pack of cards, so everything turns up before anything comes round again
  const packs = new Map<string, string[]>();
  const deal = (from: string, list: string[], ok: (kind: string) => boolean): string | null => {
    let pack = packs.get(from) ?? shuffled(list);
    let i = pack.findIndex(ok);
    if (i < 0) {
      pack = [...pack, ...shuffled(list)];
      i = pack.findIndex(ok);
    }
    if (i < 0) return null;
    packs.set(from, pack.filter((_, j) => j !== i));
    return pack[i];
  };
  let params = withoutAuto(f);
  const free = spacesToFill(f, others);
  for (const s of free) {
    const top = isTop(s);
    // and a TV unit's top is for the TV
    if (top && (f.elevationCm + s.y > OUT_OF_REACH_CM || f.category === "tvUnit")) continue;
    const list = (top ? (theme.top ?? DECOR) : (theme[s.kind as StuffPlace] ?? [])).filter((k) => fitsIn(STUFF_BY_KIND[k], s));
    if (!list.length) continue;
    const w = s.x1 - s.x0;
    const most = s.kind === "rail" ? Math.min(3, Math.round(w / 35)) : top ? Math.round(w / 45) : s.kind === "drawer" ? Math.round(w / 38) : Math.round(w / 34);
    const n = Math.max(1, Math.min(4, most, new Set(list).size));
    const kinds: string[] = [];
    // side by side, each still needs room for itself
    const slot = { ...s, x1: s.x0 + w / n - 3 };
    for (let i = 0; i < n; i++) {
      const kind = deal(top ? "top" : s.kind, list, (k) => list.includes(k) && !kinds.includes(k) && (n === 1 || fitsIn(STUFF_BY_KIND[k], slot)));
      if (kind) kinds.push(kind);
    }
    if (kinds.length) params = withContents({ params }, s.key, { things: kinds.map((kind): StoredThing => ({ kind, auto: true })) });
  }
  // open the doors if that is the only way to see any of it
  const now = { ...f, params };
  const drawn = storageSpaces(now).filter((s) => s.drawn && !isOnTop(s.key) && thingsIn(now, s.key).some((t) => t.auto));
  return drawn.length && canOpen(now) && !drawn.some((s) => s.visible) ? { ...params, doorsOpen: true } : params;
}
