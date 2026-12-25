import type { FurniturePlacement, Room } from "../types";
import { isGarden } from "../garden/boundaries";
import { isChild } from "../people/figure";
import { seatsIn } from "../furniture/people";
import { bedSides, canLieOn } from "../people/lying";
import { seeded } from "../people/life";
import { isDark, isNight, vibeAt, type Moment, type Vibe } from "./day";

/**
 * Who does what, and where, in each hour. Every person in the home gets one
 * thing to do for the hour, in a room that has what it takes. Nothing here is
 * about movement: lib/people/day.ts acts it out.
 */

export type Doing =
  | "sleep" | "nap" | "bedRead" | "bedPhone"
  | "lieTv" | "liePhone" | "lieRead" | "reclineTv" | "gaming" | "phone" | "read" | "tea" | "laptop" | "chat" | "party"
  | "eat" | "snack" | "work" | "draw" | "cook" | "wash" | "brush" | "dress" | "mirror"
  | "plants" | "books" | "tidy" | "sweep" | "stretch" | "exercise" | "yoga" | "dance" | "call" | "window" | "potter";

/** What someone doing it takes up in a room. */
type Need = "bed" | "lie" | "seat" | "soft" | "tvSeat" | "tvLie" | "table" | "desk" | "stove" | "basin" | "wardrobe" | "mirror" | "plants" | "books" | "window" | "floor";

export const DOINGS: Record<Doing, { label: string; needs: Need }> = {
  sleep: { label: "asleep", needs: "bed" },
  nap: { label: "napping on the sofa", needs: "lie" },
  bedRead: { label: "reading in bed", needs: "bed" },
  bedPhone: { label: "scrolling in bed", needs: "bed" },
  lieTv: { label: "lying on the sofa, watching TV", needs: "tvLie" },
  liePhone: { label: "lying on the sofa with a phone", needs: "lie" },
  lieRead: { label: "lying on the sofa with a book", needs: "lie" },
  reclineTv: { label: "leaning back, watching TV", needs: "tvSeat" },
  gaming: { label: "playing a video game", needs: "tvSeat" },
  phone: { label: "scrolling on a phone", needs: "seat" },
  read: { label: "reading", needs: "soft" },
  tea: { label: "having a cup of tea", needs: "seat" },
  laptop: { label: "on a laptop on the sofa", needs: "soft" },
  chat: { label: "chatting", needs: "seat" },
  party: { label: "with friends", needs: "floor" },
  eat: { label: "eating at the table", needs: "table" },
  snack: { label: "having a snack", needs: "seat" },
  work: { label: "working at the desk", needs: "desk" },
  draw: { label: "drawing at the table", needs: "table" },
  cook: { label: "cooking", needs: "stove" },
  wash: { label: "washing up", needs: "stove" },
  brush: { label: "brushing teeth", needs: "basin" },
  dress: { label: "getting dressed", needs: "wardrobe" },
  mirror: { label: "getting ready at the mirror", needs: "mirror" },
  plants: { label: "looking after the plants", needs: "plants" },
  books: { label: "picking a book", needs: "books" },
  tidy: { label: "tidying up", needs: "floor" },
  sweep: { label: "sweeping the floor", needs: "floor" },
  stretch: { label: "having a stretch", needs: "floor" },
  exercise: { label: "exercising", needs: "floor" },
  yoga: { label: "doing yoga", needs: "floor" },
  dance: { label: "dancing", needs: "floor" },
  call: { label: "on the phone, pacing about", needs: "floor" },
  window: { label: "looking out of the window", needs: "window" },
  potter: { label: "pottering about", needs: "floor" },
};

/** One thing for one person to do. The same object for as long as they keep at it. */
export interface Task {
  roomId: string;
  doing: Doing;
}
export type Plan = Map<string, Task>;

export const TV_DOINGS: ReadonlySet<Doing> = new Set(["lieTv", "reclineTv", "gaming"]);
export const ASLEEP: ReadonlySet<Doing> = new Set(["sleep", "nap"]);
export const IN_BED: ReadonlySet<Doing> = new Set(["sleep", "bedRead", "bedPhone"]);

type Wish = [Doing, number];
/** What people fancy doing in each part of the day, and how much. */
const ADULT: Array<[from: number, wishes: Wish[]]> = [
  [0, [["sleep", 1]]],
  [6, [["sleep", 3], ["yoga", 1], ["stretch", 1], ["tea", 1]]],
  [7, [["brush", 3], ["dress", 3], ["stretch", 1], ["tea", 2], ["cook", 2]]],
  [8, [["eat", 4], ["cook", 2], ["mirror", 2], ["dress", 2], ["phone", 1]]],
  [9, [["work", 5], ["laptop", 3], ["tidy", 1], ["plants", 1], ["call", 1]]],
  [10, [["work", 4], ["sweep", 2], ["plants", 2], ["call", 2], ["books", 1], ["tidy", 1]]],
  [11, [["tea", 3], ["phone", 2], ["work", 2], ["window", 1], ["yoga", 1], ["tidy", 1]]],
  [12, [["cook", 4], ["call", 1], ["phone", 1], ["snack", 1]]],
  [13, [["eat", 5], ["snack", 2], ["wash", 1]]],
  [14, [["nap", 2], ["read", 2], ["lieRead", 2], ["work", 2], ["laptop", 2], ["wash", 1]]],
  [15, [["exercise", 2], ["dance", 1], ["plants", 2], ["work", 1], ["call", 1], ["liePhone", 2], ["read", 1]]],
  [16, [["tea", 3], ["chat", 3], ["phone", 2], ["window", 1], ["books", 1]]],
  [17, [["cook", 4], ["phone", 2], ["reclineTv", 1], ["tidy", 1], ["dance", 1]]],
  [18, [["eat", 6], ["cook", 1]]],
  [19, [["reclineTv", 4], ["lieTv", 3], ["wash", 2], ["chat", 1]]],
  [20, [["lieTv", 4], ["reclineTv", 4], ["gaming", 2], ["snack", 1]]],
  [21, [["phone", 2], ["liePhone", 3], ["reclineTv", 2], ["read", 2], ["tea", 1]]],
  [22, [["bedRead", 3], ["bedPhone", 3], ["brush", 2]]],
  [23, [["sleep", 1]]],
];
const CHILD: Array<[from: number, wishes: Wish[]]> = [
  [0, [["sleep", 1]]],
  [7, [["brush", 2], ["eat", 3], ["dance", 1], ["dress", 2]]],
  [9, [["draw", 4], ["read", 2], ["dance", 1], ["gaming", 1]]],
  [11, [["dance", 2], ["exercise", 1], ["snack", 2], ["window", 1]]],
  [12, [["draw", 2], ["reclineTv", 2], ["potter", 1]]],
  [13, [["eat", 5], ["snack", 1]]],
  [14, [["gaming", 2], ["read", 2], ["draw", 2], ["exercise", 1]]],
  [16, [["gaming", 3], ["reclineTv", 2], ["dance", 1], ["snack", 1]]],
  [18, [["eat", 6]]],
  [19, [["reclineTv", 3], ["draw", 1], ["brush", 1]]],
  [20, [["bedRead", 3], ["brush", 1]]],
  [21, [["sleep", 1]]],
];
const EVENINGS: Record<Exclude<Vibe, "everyday">, Wish[]> = {
  cosy: [["lieTv", 3], ["reclineTv", 3], ["read", 2], ["lieRead", 2], ["tea", 3], ["phone", 2], ["liePhone", 2], ["nap", 1], ["chat", 1]],
  film: [["reclineTv", 5], ["lieTv", 4]],
  friends: [["party", 6], ["chat", 3], ["dance", 1]],
  bedtime: [["bedRead", 4], ["bedPhone", 3], ["brush", 1]],
};

function wishesFor(m: Moment, child: boolean): Wish[] {
  const vibe = vibeAt(m);
  if (isNight(m.hour)) return [["sleep", 1]];
  if (vibe === "bedtime" && m.hour === 22) return [["bedRead", 3], ["bedPhone", 2]];
  if (vibe !== "everyday") return EVENINGS[vibe];
  const table = child ? CHILD : ADULT;
  let now = table[0][1];
  for (const [from, wishes] of table) if (m.hour >= from) now = wishes;
  return now;
}

/** What to settle for when there's no room for any of what they fancy. */
const INSTEAD: Record<"night" | "day", Doing[]> = {
  night: ["sleep", "nap", "phone"],
  day: ["phone", "potter"],
};

/** How many people a room has room for, by what they need. */
class Space {
  readonly garden: boolean;
  private readonly tv: boolean;
  private readonly beds: number;
  private readonly sofas: number;
  private readonly soft: number;
  private readonly hard: number;
  private readonly tables: number;
  private readonly count: Partial<Record<Need, number>>;
  private used: Partial<Record<Need, number>> = {};
  constructor(readonly room: Room) {
    const f = room.furniture;
    const n = (...c: FurniturePlacement["category"][]) => f.filter((x) => c.includes(x.category)).length;
    this.garden = isGarden(room);
    this.tv = n("tv") > 0;
    const beds = f.filter((x) => x.category === "bed");
    this.beds = beds.reduce((s, b) => s + bedSides(b), 0);
    this.sofas = f.filter(canLieOn).length;
    const seats = seatsIn(room);
    const of = (p: (c: FurniturePlacement["category"]) => boolean) => seats.filter((s) => p(f.find((x) => x.id === s.pieceId)!.category)).length;
    this.soft = of((c) => c === "sofa" || c === "armchair");
    this.hard = of((c) => c !== "sofa" && c !== "armchair" && c !== "bed" && c !== "officeChair");
    this.tables = n("diningTable") ? of((c) => c === "diningChair" || c === "barStool") : of((c) => c === "barStool");
    this.count = {
      desk: Math.min(n("desk"), of((c) => c === "officeChair" || c === "diningChair" || c === "dressingRoom")),
      stove: Math.min(2, n("kitchenBase", "worktop", "appliance")),
      basin: n("bathroomSink"),
      wardrobe: n("wardrobe"),
      mirror: n("mirror", "dressingTable", "mirrorCabinet"),
      plants: Math.min(2, n("plant") + (this.garden ? f.filter((x) => x.category === "garden").length : 0)),
      books: n("bookcase"),
      window: room.features.some((x) => x.type === "window") ? 1 : 0,
      floor: this.garden ? 2 : Math.max(1, Math.min(6, Math.floor((room.lengthCm * room.widthCm) / 30000))),
    };
  }
  private get(n: Need) {
    return this.used[n] ?? 0;
  }
  /** Places left for this. */
  left(n: Need): number {
    // lying down takes the whole sofa: about three seats
    const soft = this.soft - this.get("soft") - 3 * this.get("lie");
    switch (n) {
      case "bed":
        return this.beds - this.get("bed");
      case "lie":
        return soft >= 2 ? this.sofas - this.get("lie") : 0;
      case "soft":
        return soft;
      case "seat":
        return Math.max(0, soft) + this.hard - this.get("table");
      case "table":
        return Math.min(this.tables, this.hard) - this.get("table");
      case "tvSeat":
        return this.tv ? soft : 0;
      case "tvLie":
        return this.tv ? this.left("lie") : 0;
      default:
        return (this.count[n] ?? 0) - this.get(n);
    }
  }
  take(n: Need) {
    const as: Need = n === "tvSeat" ? "soft" : n === "tvLie" ? "lie" : n === "seat" ? (this.left("soft") > 0 ? "soft" : "table") : n;
    this.used[as] = this.get(as) + 1;
  }
}

export interface Member {
  person: FurniturePlacement;
  /** The room they were put in: where they'd rather be, other things being equal. */
  homeId: string | null;
}

/** Everyone in the home, in the order their rooms are listed. */
export function membersOf(rooms: Room[]): Member[] {
  return rooms.flatMap((r) => r.furniture.filter((f) => f.category === "person").map((person) => ({ person, homeId: r.id })));
}

const hash = (s: string) => [...s].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Whose bed is whose, for good: children in single beds first, grown-ups two to a double. */
function bedsFor(rooms: Room[], members: Member[]): Map<string, string> {
  const free = rooms.flatMap((r) => r.furniture.filter((f) => f.category === "bed").map((b) => ({ roomId: r.id, left: bedSides(b), double: bedSides(b) === 2 })));
  const out = new Map<string, string>();
  const order = [...members].sort((a, b) => Number(isChild(a.person)) - Number(isChild(b.person)));
  for (const { person, homeId } of order) {
    const child = isChild(person);
    const score = (b: (typeof free)[number]) => (b.double !== child ? 4 : 0) + (b.roomId === homeId ? 2 : 0) + (!child && b.double && b.left === 1 ? 3 : 0);
    const best = free.filter((b) => b.left > 0).sort((a, b) => score(b) - score(a))[0];
    if (!best) continue;
    best.left -= 1;
    out.set(person.id, best.roomId);
  }
  return out;
}

/** Things that aren't done outdoors, and things only a garden's visitors do in the light. */
const OUTSIDE: ReadonlySet<Doing> = new Set(["plants", "yoga", "stretch", "exercise", "tea", "phone", "chat", "call", "potter", "party", "eat", "cook", "read", "snack", "dance"]);
/** Better together: whoever does it goes where the others already are. */
const TOGETHER: ReadonlySet<Doing> = new Set(["lieTv", "reclineTv", "gaming", "eat", "chat", "party", "tea", "snack"]);

/** Who does what in this hour. Someone with nowhere at all to be is left out. */
export function planHour(rooms: Room[], members: Member[], m: Moment): Plan {
  const plan: Plan = new Map();
  const spaces = rooms.map((r) => new Space(r));
  const beds = bedsFor(rooms, members);
  const dark = isDark(m);
  const cold = m.season === "winter" || m.season === "autumn";
  const night = isNight(m.hour);
  for (const { person, homeId } of members) {
    const random = seeded(hash(`${person.id}/${m.day}/${m.hour}/${vibeAt(m)}`));
    const wishes = wishesFor(m, isChild(person))
      .map(([d, w]) => ({ d, rank: Math.pow(random(), 1 / w) }))
      .sort((a, b) => b.rank - a.rank)
      .map((x) => x.d);
    const together = new Map<string, number>();
    for (const t of plan.values()) if (TOGETHER.has(t.doing)) together.set(t.roomId, (together.get(t.roomId) ?? 0) + 1);
    let found: Task | null = null;
    for (const doing of [...wishes, ...INSTEAD[night ? "night" : "day"]]) {
      const needs = DOINGS[doing].needs;
      let best: Space | null = null;
      let most = -Infinity;
      for (const s of spaces) {
        if (s.left(needs) <= 0) continue;
        if (s.garden && (dark || !OUTSIDE.has(doing))) continue;
        if (needs === "bed" && beds.get(person.id) !== s.room.id) continue;
        const size = (s.room.lengthCm * s.room.widthCm) / 1e6;
        const score =
          (TOGETHER.has(doing) ? 6 * (together.get(s.room.id) ?? 0) + Math.min(6, s.left(needs)) : 0) +
          (s.room.id === homeId ? 1.5 : 0) +
          (s.garden ? (cold ? -4 : doing === "plants" ? 3 : 0) : 0) +
          // floor to move about on: the bigger the better, and not in a bathroom
          (needs === "floor" ? Math.min(2, size / 10) - (s.left("basin") > 0 ? 3 : 0) : 0) +
          random();
        if (score > most) [best, most] = [s, score];
      }
      if (!best) continue;
      best.take(needs);
      found = { roomId: best.room.id, doing };
      break;
    }
    if (found) plan.set(person.id, found);
  }
  return plan;
}
