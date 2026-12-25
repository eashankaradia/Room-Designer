import type { Doing, Task } from "../live/cast";
import { APART, Crowd, dist, eyesOf, part, towards, wrap, type Act, type Mind, type Script } from "./life";
import type { FloorRoom } from "./floor";
import type { LyingPlace, Point, SeatPlace, ThingPlace } from "./places";

/**
 * People with a day to live: each is given one thing to do at a time (see
 * lib/live/cast.ts) and does it, in this room, until they are given another.
 * Someone whose next thing is elsewhere leaves by the door, and comes in by
 * the door of the room it is in.
 */

/** Time for whoever is changing rooms to be out of the first before they come into the second. */
const LEAVE_BY = 4.5;
/** Their back is this far above their heels' line when they lie down (share of height). */
const BACK = 0.062;

/** Which room everybody is in, by person, among those in one picture: nobody is seen in two at once. */
export type Whereabouts = Map<string, string>;
/** Come in anyway after waiting this long for them to be gone from where they were. */
const PATIENCE = 9;

export class DayCrowd extends Crowd {
  private tasks: ReadonlyMap<string, Task> = new Map();
  /** The room this is about. */
  readonly roomId: string;
  /** Already there when the room comes into view, instead of walking in. */
  private already = false;

  constructor(room: FloorRoom & { id: string }, random?: () => number, private readonly whereabouts: Whereabouts = new Map()) {
    super(room, random);
    this.roomId = room.id;
    for (const p of this.people) p.gone = true;
  }

  /**
   * What everybody in the home is doing now. `jump`: go straight to them doing
   * it, as after moving the clock or opening the room.
   */
  setTasks(tasks: ReadonlyMap<string, Task>, jump: boolean) {
    this.tasks = tasks;
    if (!jump) return;
    this.dispose();
    this.doors.clear();
    this.slides.clear();
    for (const a of this.people) this.reset(a);
    // the clock jumped for every room at once
    for (const [id, t] of tasks) if (t.roomId === this.roomId) this.whereabouts.set(id, this.roomId);
    this.already = true;
    if (this.people.some((a) => this.task(a))) for (let i = 0; i < 260; i++) this.step(1 / 14);
    this.already = false;
  }

  /** The room is no longer on screen. */
  dispose() {
    for (const [id, r] of this.whereabouts) if (r === this.roomId) this.whereabouts.delete(id);
  }

  private reset(a: Mind) {
    Object.assign(a, { gone: true, lie: 0, y: 0, knees: 0, covered: false, sit: 0, pace: 0, seat: null, moved: [], look: null, hand: null, open: false, act: "stand", actFor: 0, script: this.live(a) });
  }

  override setRoom(room: FloorRoom, still?: ReadonlySet<string>) {
    super.setRoom(room, still);
    // the room itself changed under them: start again
    for (const a of this.people) this.reset(a);
  }

  private task(a: Mind): Task | null {
    const t = this.tasks.get(a.id);
    return t && t.roomId === this.roomId ? t : null;
  }

  protected override *live(a: Mind): Script {
    for (;;) {
      a.look = a.hand = null;
      a.open = false;
      const t = this.task(a);
      if (!t) {
        if (!a.gone) yield* this.leave(a);
        else yield;
        continue;
      }
      if (a.gone) yield* this.arrive(a, t);
      if (a.gone) continue;
      yield* this.act(a, t);
      yield;
    }
  }

  /* ------------------------------ Coming and going ------------------------------ */

  private *leave(a: Mind): Script {
    const until = this.time + LEAVE_BY;
    const area = this.floor.areaBy(a);
    const d = this.places.doors.filter((x) => x.area === area).sort((x, y) => dist(a, x.stand) - dist(a, y.stand))[0];
    if (d) {
      const way = this.walkTo(a, d.stand, false);
      let opened = false;
      while (this.time < until && !way.next().done) {
        if (!opened && dist(a, d.stand) < 90) {
          opened = true;
          this.swing(d.id, 1);
        }
        yield;
      }
      if (!opened) this.swing(d.id, 1);
      yield* this.wait(0.3);
      this.swing(d.id, d.open ? 1 : 0);
    }
    a.gone = true;
    a.pace = 0;
    if (this.whereabouts.get(a.id) === this.roomId) this.whereabouts.delete(a.id);
  }

  /** Something small to be getting on with. Short, because the next hour may take them elsewhere. */
  protected override *potter(a: Mind): Script {
    const n = this.random();
    if (n < 0.45 && this.places.things.length) yield* this.useThing(a);
    else if (n < 0.75) yield* this.stroll(a);
    else {
      a.look = null;
      this.do(a, this.pick<Act>(["phone", "drink", "stretch", "ponder"])!);
      yield* this.wait(this.between(3, 6));
    }
    a.look = a.hand = null;
    this.do(a, "stand");
    yield* this.wait(this.between(0.4, 1.2));
  }

  private *arrive(a: Mind, t: Task): Script {
    if (!this.already) {
      yield* this.wait(LEAVE_BY + 0.5 + this.people.indexOf(a) * 0.9);
      const until = this.time + PATIENCE;
      while ((this.whereabouts.get(a.id) ?? this.roomId) !== this.roomId && this.time < until && this.same(a, t)) yield;
      if (!this.same(a, t)) return;
    }
    this.whereabouts.set(a.id, this.roomId);
    const area = this.areaFor(t);
    const d = this.pick(this.places.doors.filter((x) => x.area === area));
    let at = d?.stand ?? this.floor.anywhere(area, this.random);
    for (let i = 0; i < 12 && at && this.others(a).some((b) => dist(b, at!) < APART); i++) at = this.floor.anywhere(area, this.random);
    if (!at) {
      // nowhere at all to stand
      yield* this.wait(5);
      return;
    }
    Object.assign(a, { x: at.x, z: at.z, heading: d ? towards(d.handle, d.stand) : a.heading, gone: false, satAt: this.time });
    if (d && !this.already) {
      this.swing(d.id, 1);
      yield* this.wait(0.6);
      this.swing(d.id, d.open ? 1 : 0);
    }
  }

  /** The part of the floor that has what they need. */
  private areaFor(t: Task): number {
    const p = this.places;
    const first = (l: Array<{ area: number }>) => l[0]?.area;
    const by: Partial<Record<Doing, number | undefined>> = {
      sleep: first(p.lying), bedRead: first(p.lying), bedPhone: first(p.lying),
      cook: first(p.things.filter((x) => x.doing === "cook")), wash: first(p.things.filter((x) => x.doing === "cook")), brush: first(p.things.filter((x) => x.category === "bathroomSink")),
    };
    return by[t.doing] ?? first(p.seats) ?? first(p.things) ?? first(p.doors) ?? this.biggest();
  }
  private biggest() {
    const n = new Map<number, number>();
    for (let i = 0; i < 40; i++) {
      const at = this.floor.nearest({ x: this.random() * this.room.lengthCm, z: this.random() * this.room.widthCm });
      const area = at ? this.floor.areaAt(at) : 0;
      n.set(area, (n.get(area) ?? 0) + 1);
    }
    return [...n].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
  }

  /* --------------------------------- Time --------------------------------- */

  private same(a: Mind, t: Task) {
    return this.task(a) === t;
  }

  /** Keep at something for so long, or until it's time for the next thing. */
  private *keep(a: Mind, t: Task, seconds: number, act?: Act, each?: (s: number) => void): Script {
    if (act) this.do(a, act);
    for (let s = 0; s < seconds && this.same(a, t); s += this.dt) {
      each?.(s);
      yield;
    }
  }

  /** Anything that goes on by itself for a while, over and over. */
  private *over(a: Mind, t: Task, one: () => Script<unknown>): Script {
    while (this.same(a, t)) {
      const at = this.time;
      yield* one();
      a.look = a.hand = null;
      this.do(a, "stand");
      // nothing to do after all: don't spin
      if (this.time === at) yield* this.keep(a, t, 1.5, "ponder");
      yield;
    }
  }

  /* -------------------------------- What to do -------------------------------- */

  private *act(a: Mind, t: Task): Script {
    const things = (f: (x: ThingPlace) => boolean) => this.places.things.filter(f);
    switch (t.doing) {
      case "sleep":
        return yield* this.lieDown(a, t, "bed", () => this.asleep(a, t));
      case "nap":
        return yield* this.lieDown(a, t, "sofa", () => this.asleep(a, t));
      case "bedRead":
        return yield* this.lieDown(a, t, "bed", () => this.keep(a, t, 1e9, "read"));
      case "bedPhone":
        return yield* this.lieDown(a, t, "bed", () => this.keep(a, t, 1e9, "phone"));
      case "lieRead":
        return yield* this.lieDown(a, t, "sofa", () => this.keep(a, t, 1e9, "read"));
      case "liePhone":
        return yield* this.lieDown(a, t, "sofa", () => this.scroll(a, t));
      case "lieTv":
        return yield* this.lieDown(a, t, "sofa", () => this.watch(a, t));
      case "reclineTv":
        return yield* this.sit(a, t, (s) => (s.soft ? this.view(s) : -1), () => this.watch(a, t));
      case "gaming":
        return yield* this.sit(a, t, (s) => (s.soft ? this.view(s) : -1), () => this.play(a, t));
      case "phone":
        return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0.2), () => this.scroll(a, t));
      case "read":
        return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0.2), () => this.keep(a, t, 1e9, "read"));
      case "laptop":
        return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0.2), () => this.keep(a, t, 1e9, "laptop"));
      case "tea":
        return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0.5), () => this.sips(a, t));
      case "snack":
        return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0.6), () => this.keep(a, t, 1e9, "snack"));
      case "chat":
        return yield* this.sit(a, t, (s) => 1 - Math.min(0.9, this.gapToOthers(a, s) / 400), () => this.converse(a, t));
      case "eat":
      case "draw":
        return yield* this.sit(a, t, (s) => (s.chair?.table && !s.chair.table.desk ? 2 - Math.min(0.9, this.gapToOthers(a, s) / 400) : s.soft ? 0 : 0.5), (s) => this.atTable(a, t, s));
      case "work":
        return yield* this.sit(a, t, (s) => (s.chair?.table?.desk ? 2 : s.chair?.table ? 1 : 0), (s) => this.atDesk(a, t, s));
      case "cook":
      case "wash":
        return yield* this.over(a, t, () => this.kitchen(a, t));
      case "brush":
        return yield* this.over(a, t, () => this.brush(a, t));
      case "dress":
        return yield* this.over(a, t, () => this.dress(a));
      case "mirror":
        return yield* this.over(a, t, () => this.dress(a, true));
      case "plants":
        return yield* this.over(a, t, () => this.goUse(a, t, things((x) => x.doing === "tend"), "tend", [4, 7]));
      case "books":
        return yield* this.over(a, t, () => this.goUse(a, t, things((x) => x.doing === "read"), "read", [6, 10]));
      case "window":
        return yield* this.over(a, t, () => this.goUse(a, t, things((x) => x.doing === "look" && !x.category), this.chance(0.5) ? "drink" : "ponder", [6, 12]));
      case "tidy":
        return yield* this.over(a, t, () => this.goUse(a, t, things((x) => x.doing === "use" || x.doing === "tend"), "cook", [1.5, 3]));
      case "sweep":
        return yield* this.over(a, t, () => this.about(a, t, "sweep", [3.5, 6]));
      case "call":
        return yield* this.over(a, t, () => this.about(a, t, "call", [4, 8]));
      case "stretch":
      case "yoga":
      case "exercise":
      case "dance":
        return yield* this.inTheMiddle(a, t, t.doing);
      case "party":
        return yield* this.party(a, t);
      default:
        return yield* this.over(a, t, () => this.potter(a));
    }
  }

  /** Something else for a moment, when what they came for can't be got to just now. Then they try again. */
  private *instead(a: Mind, t: Task): Script {
    if (this.same(a, t)) yield* this.potter(a);
  }

  /** When the clock has jumped they are there straight away, rather than still on their way. */
  protected override *walkTo(a: Mind, to: { x: number; z: number }, glance = false): Script<boolean> {
    if (!this.already || this.others(a).some((b) => !b.lie && !b.sit && dist(b, to) < 40)) return yield* super.walkTo(a, to, glance);
    Object.assign(a, { x: to.x, z: to.z });
    yield;
    return true;
  }

  /* --------------------------------- Sitting --------------------------------- */

  /** Take the best free seat, and stay in it. */
  private *sit(a: Mind, t: Task, suits: (s: SeatPlace) => number, during: (s: SeatPlace) => Script): Script {
    const no = new Set<string>();
    for (let tries = 0; tries < 4 && this.same(a, t); tries++) {
      const area = this.floor.areaBy(a);
      const sofa = this.keptFor(a);
      const free = this.places.seats.some((s) => s.area === area && s.pieceId !== sofa && !no.has(s.id) && !this.taken(s, a) && suits(s) > -0.5);
      const best = this.places.seats
        .filter((s) => (!free || s.pieceId !== sofa) && s.area === area && !no.has(s.id) && !this.taken(s, a) && !this.lainOn(s.pieceId, a))
        .map((s) => ({ s, n: suits(s) + this.random() * 0.2 }))
        .filter((x) => x.n > -0.5)
        .sort((x, y) => y.n - x.n)[0]?.s;
      if (!best) break;
      if (yield* this.sitOn(a, best)) {
        a.open = false;
        yield* during(best);
        a.look = a.hand = null;
        yield* this.getUp(a, best);
        return;
      }
      no.add(best.id);
    }
    yield* this.instead(a, t);
  }

  /** The sofa that somebody else here is going to lie on, if anyone is. */
  private keptFor(a: Mind): string | null {
    const lies: ReadonlySet<Doing> = new Set(["nap", "lieTv", "liePhone", "lieRead"]);
    if (!this.people.some((b) => b !== a && lies.has(this.task(b)?.doing ?? "potter"))) return null;
    return this.places.lying.find((l) => l.on === "sofa")?.pieceId ?? null;
  }

  private lainOn(pieceId: string, a: Mind) {
    return this.others(a).some((b) => b.seat?.startsWith(`lie:${pieceId}:`));
  }

  private gapToOthers(a: Mind, s: SeatPlace) {
    const with_ = this.others(a).filter((b) => b.seat);
    return with_.length ? Math.min(...with_.map((b) => Math.hypot(b.x - s.xCm, b.z - s.zCm))) : 0;
  }

  /** The middle of the TV's screen. */
  private get screen(): (Point & { facing: number }) | null {
    const tv = this.room.furniture.find((f) => f.category === "tv");
    return tv ? { x: tv.xCm, z: tv.zCm, y: tv.elevationCm + tv.heightCm / 2, facing: (-tv.rotationDeg * Math.PI) / 180 } : null;
  }

  /** How well the TV can be seen from a seat, 0 to 1. */
  private view(s: SeatPlace): number {
    const tv = this.screen;
    if (!tv) return 0;
    const at = { x: s.xCm, z: s.zCm };
    const toTv = Math.cos(wrap(towards(at, tv) + (s.rotationDeg * Math.PI) / 180));
    const onto = Math.cos(wrap(towards(tv, at) - tv.facing));
    return Math.max(0, 0.5 * toTv + 0.5 * onto) * (dist(at, tv) > 90 ? 1 : 0.4);
  }

  private neighbour(a: Mind) {
    return this.others(a).filter((b) => this.task(b)?.doing && b.act !== "sleep" && (b.sit === 1 || b.lie === 1 || b.pace < 0.05) && dist(a, b) < 330).sort((x, y) => dist(a, x) - dist(a, y))[0];
  }

  /** In front of the TV, sitting or lying: mostly watching, with the odd laugh, drink, or word to whoever is there. */
  private *watch(a: Mind, t: Task): Script {
    const tv = this.screen;
    const still: Act = a.lie ? "sit" : "recline";
    a.look = tv;
    if (tv && !a.lie && this.chance(0.5)) yield* this.keep(a, t, 1.8, "remote");
    while (this.same(a, t)) {
      a.look = tv;
      yield* this.keep(a, t, this.between(6, 13), still);
      const n = this.random();
      if (n < 0.25) yield* this.keep(a, t, 2.4, "laugh");
      else if (n < 0.5 && !a.lie) yield* this.keep(a, t, this.between(4, 7), this.chance(0.5) ? "drink" : "snack");
      else if (n < 0.65) yield* this.keep(a, t, this.between(4, 8), "phone");
      else {
        const b = this.neighbour(a);
        if (b && !a.lie) {
          a.look = eyesOf(b);
          yield* this.keep(a, t, this.between(2, 4), "talk");
        }
      }
    }
  }

  private *play(a: Mind, t: Task): Script {
    a.look = this.screen;
    while (this.same(a, t)) {
      yield* this.keep(a, t, this.between(8, 14), "game");
      yield* this.keep(a, t, 1.6, this.chance(0.5) ? "laugh" : "stretch");
    }
  }

  private *scroll(a: Mind, t: Task): Script {
    while (this.same(a, t)) {
      yield* this.keep(a, t, this.between(9, 16), "phone");
      if (this.chance(0.4)) yield* this.keep(a, t, 1.8, "laugh");
    }
  }

  private *sips(a: Mind, t: Task): Script {
    while (this.same(a, t)) {
      yield* this.keep(a, t, this.between(8, 14), "drink");
      const b = this.neighbour(a);
      a.look = b ? eyesOf(b) : null;
      if (b) yield* this.keep(a, t, this.between(3, 5), "talk");
      a.look = null;
    }
  }

  private *atTable(a: Mind, t: Task, s: SeatPlace): Script {
    const table = s.chair?.table ?? null;
    while (this.same(a, t)) {
      a.hand = table;
      a.look = table;
      if (t.doing === "draw" && table) yield* this.keep(a, t, this.between(7, 12), "work");
      else yield* this.keep(a, t, this.between(7, 12), table ? "eat" : "snack");
      a.hand = null;
      const b = this.neighbour(a);
      a.look = b ? eyesOf(b) : null;
      if (b) yield* this.keep(a, t, this.between(2.5, 4.5), "talk");
      else yield* this.keep(a, t, this.between(3, 5), "drink");
    }
  }

  private *atDesk(a: Mind, t: Task, s: SeatPlace): Script {
    const table = s.chair?.table ?? null;
    while (this.same(a, t)) {
      a.look = a.hand = table;
      yield* this.keep(a, t, this.between(8, 14), table ? "work" : "laptop");
      a.look = a.hand = null;
      yield* this.keep(a, t, this.between(2.5, 4.5), this.pick<Act>(["drink", "stretch", "call", "phone"])!);
    }
  }

  /** Whoever is talking to whom: everyone here takes a turn, and the rest look at them. */
  private *converse(a: Mind, t: Task): Script {
    while (this.same(a, t)) {
      const all = this.people.filter((b) => !b.gone && this.task(b) && b.act !== "sleep" && dist(a, b) < 420 && (b === a || b.sit === 1 || b.pace < 0.05));
      if (all.length < 2) {
        yield* this.keep(a, t, 3, "phone");
        continue;
      }
      const now = all[Math.floor(this.time / 3.2) % all.length];
      const to = now === a ? all[(all.indexOf(a) + 1) % all.length] : now;
      a.look = eyesOf(to);
      const joke = now !== a && Math.floor(this.time / 3.2) % 3 === 0;
      yield* this.keep(a, t, 0.4, now === a ? "talk" : joke ? "laugh" : "listen");
    }
  }

  /* --------------------------------- Lying down --------------------------------- */

  private *asleep(a: Mind, t: Task): Script {
    a.look = null;
    yield* this.keep(a, t, 1e9, "sleep");
  }

  private *lieDown(a: Mind, t: Task, on: "bed" | "sofa", during: () => Script): Script {
    const area = this.floor.areaBy(a);
    // your own side of the bed, every night
    const mine = this.places.lying.filter((l) => l.on === on && l.area === area && !this.others(a).some((b) => b.seat === l.id || (on === "sofa" && b.seat?.startsWith(`${l.pieceId}:`))));
    const l = mine[0];
    if (!l) {
      if (this.places.seats.length) return yield* this.sit(a, t, (s) => (s.soft ? 1 : 0), () => this.keep(a, t, 1e9, t.doing === "sleep" || t.doing === "nap" ? "sleep" : t.doing === "lieTv" ? "recline" : t.doing === "bedRead" || t.doing === "lieRead" ? "read" : "phone"));
      return yield* this.instead(a, t);
    }
    a.seat = l.id;
    if (!(yield* this.walkTo(a, l.stand)) || !this.same(a, t)) {
      a.seat = null;
      if (this.same(a, t)) yield* this.instead(a, t);
      return;
    }
    yield* this.down(a, l);
    yield* during();
    a.look = a.hand = null;
    a.covered = false;
    yield* this.up(a, l);
  }

  /** Sit on the edge, then swing the legs up and lie back. */
  private *down(a: Mind, l: LyingPlace): Script {
    a.look = null;
    a.covered = l.on === "bed";
    Object.assign(a, { seatCm: l.topCm, frontCm: 22, soft: false });
    this.do(a, "sit");
    yield* this.between2(a, { x: l.edge.x, z: l.edge.z, heading: l.facing, sit: 1, lie: 0, y: 0, knees: 0 }, 1.5);
    const H = a.heightCm;
    // shorter than they are: knees up, as far as it takes
    const short = Math.max(0, H - l.lengthCm) / (0.27 * H);
    const knees = l.on === "bed" ? Math.min(1, short) : Math.min(1, Math.max(0.35, short));
    yield* this.between2(a, { x: l.head.x + Math.sin(l.heading) * H, z: l.head.z + Math.cos(l.heading) * H, heading: l.heading, sit: 0, lie: 1, y: l.topCm + BACK * H, knees }, 2);
  }

  private *up(a: Mind, l: LyingPlace): Script {
    this.do(a, "sit");
    yield* this.between2(a, { x: l.edge.x, z: l.edge.z, heading: l.facing, sit: 1, lie: 0, y: 0, knees: 0 }, 1.6);
    yield* this.between2(a, { x: l.stand.x, z: l.stand.z, heading: l.facing, sit: 0, lie: 0, y: 0, knees: 0 }, 1.1);
    a.seat = null;
    a.satAt = this.time;
    this.do(a, "stand");
  }

  /** Move smoothly from how they are to how they'll be. */
  private *between2(a: Mind, to: Pick<Mind, "x" | "z" | "heading" | "sit" | "lie" | "y" | "knees">, seconds: number): Script {
    const from = { ...to, x: a.x, z: a.z, heading: a.heading, sit: a.sit, lie: a.lie, y: a.y, knees: a.knees };
    const by = wrap(to.heading - from.heading);
    const at = (k: number) => {
      for (const p of ["x", "z", "sit", "lie", "y", "knees"] as const) a[p] = from[p] + (to[p] - from[p]) * k;
      a.heading = wrap(from.heading + by * k);
    };
    yield* this.wait(seconds, (t) => at(part(t, 0, seconds)));
    at(1);
  }

  /* --------------------------------- On their feet --------------------------------- */

  private *goUse(a: Mind, t: Task, from: ThingPlace[], act: Act, [least, most]: [number, number]): Script {
    const x = this.fresh(a, from);
    if (!x) {
      yield* this.potter(a);
      return;
    }
    if (!(yield* this.walkTo(a, x.stand))) return;
    yield* this.face(a, towards(a, x.at));
    a.look = x.at;
    if (act === "read") {
      yield* this.reachFor(a, { ...x.at, y: 0.8 * a.heightCm }, 1.2);
      a.look = a.hand = null;
    } else if (act !== "drink" && act !== "ponder") a.hand = x.at;
    yield* this.keep(a, t, this.between(least, most), act);
  }

  private *kitchen(a: Mind, t: Task): Script {
    const all = this.places.things;
    const tops = all.filter((x) => x.doing === "cook" && x.category !== "bathroomSink");
    const stores = all.filter((x) => x.category === "kitchenTall" || x.category === "appliance");
    if (stores.length && this.chance(0.3)) yield* this.goUse(a, t, stores, "reach", [1.5, 2.5]);
    else yield* this.goUse(a, t, tops.length ? tops : stores, "cook", [6, 11]);
    if (t.doing === "cook" && this.same(a, t) && this.chance(0.35)) yield* this.keep(a, t, 3, "snack");
  }

  private *brush(a: Mind, t: Task): Script {
    const basins = this.places.things.filter((x) => x.category === "bathroomSink");
    yield* this.goUse(a, t, basins, "brush", [9, 14]);
    if (!basins.length) return;
    yield* this.keep(a, t, 2.5, "cook");
  }

  private *dress(a: Mind, mirrorFirst = false): Script {
    const area = this.floor.areaBy(a);
    const doors = this.places.things.filter((x) => x.doing === "open" && x.area === area);
    const mirrors = this.places.mirrors.filter((m) => m.area === area);
    const full = mirrors.filter((m) => m.full);
    const m = this.pick(full.length && !mirrorFirst ? full : mirrors);
    if (!mirrorFirst && doors.length) {
      const d = this.fresh(a, doors);
      if (d && (yield* this.walkTo(a, d.stand))) {
        yield* this.face(a, towards(a, d.at));
        yield* this.openCupboard(a, d);
      }
    }
    if (m) yield* this.lookInMirror(a, m);
    if (!m && !doors.length) yield* this.potter(a);
  }

  /** A few steps, then a while of it, here and there about the room. */
  private *about(a: Mind, t: Task, act: Act, [least, most]: [number, number]): Script {
    const to = this.floor.anywhere(this.floor.areaBy(a), this.random);
    if (to) yield* this.walkTo(a, to, false);
    a.look = null;
    const h = a.heading;
    yield* this.keep(a, t, this.between(least, most), act, (s) => {
      if (act === "sweep") this.turn(a, h + 0.6 * Math.sin(s * 0.8), 0.8);
    });
  }

  /** Where there is most room round them. */
  private roomiest(a: Mind): Point | null {
    const area = this.floor.areaBy(a);
    let best: Point | null = null;
    let most = -1;
    for (let i = 0; i < 24; i++) {
      const p = this.floor.anywhere(area, this.random);
      if (!p || this.others(a).some((b) => dist(b, p) < 85)) continue;
      let clear = 0;
      for (const r of [35, 60, 85]) for (let k = 0; k < 8; k++) if (this.floor.free({ x: p.x + r * Math.cos((k * Math.PI) / 4), z: p.z + r * Math.sin((k * Math.PI) / 4) })) clear += 1;
      if (clear > most) [best, most] = [{ ...p, y: 0 }, clear];
    }
    return best;
  }

  private *inTheMiddle(a: Mind, t: Task, act: Act): Script {
    const at = this.roomiest(a);
    if (at) yield* this.walkTo(a, at, false);
    a.look = null;
    while (this.same(a, t)) {
      const h = a.heading;
      yield* this.keep(a, t, this.between(9, 14), act, act === "dance" ? (s) => this.turn(a, h + 1.4 * Math.sin(s * 0.7), 1.6) : undefined);
      yield* this.keep(a, t, this.between(2, 3.5), act === "dance" ? "laugh" : "drink");
    }
  }

  /** Standing in a loose ring, talking, drinking and dancing. */
  private *party(a: Mind, t: Task): Script {
    const area = this.floor.areaBy(a);
    const ring = this.people.filter((b) => this.task(b)?.doing === "party");
    const first = ring.find((b) => b !== a && !b.gone && b.pace < 0.05 && !b.seat);
    let to: Point | null = null;
    if (first) {
      for (let i = 0; i < 24 && !to; i++) {
        const h = first.heading + (this.random() - 0.5) * 2.6;
        const p = { x: first.x + Math.sin(h) * 95, z: first.z + Math.cos(h) * 95, y: 0 };
        if (this.floor.areaAt(p) === area && !this.others(a).some((b) => dist(b, p) < 70)) to = p;
      }
    }
    to ??= this.roomiest(a);
    if (to) yield* this.walkTo(a, to, false);
    while (this.same(a, t)) {
      const others = this.others(a).filter((b) => this.task(b)?.doing === "party" && dist(a, b) < 380);
      if (others.length) {
        const mid = { x: others.reduce((n, b) => n + b.x, 0) / others.length, z: others.reduce((n, b) => n + b.z, 0) / others.length };
        yield* this.face(a, towards(a, mid));
      }
      if (this.chance(0.35)) {
        const h = a.heading;
        yield* this.keep(a, t, this.between(6, 10), "dance", (s) => this.turn(a, h + 0.7 * Math.sin(s * 0.9), 1.4));
      } else if (this.chance(0.3)) yield* this.keep(a, t, this.between(3, 5), "drink");
      else {
        const until = this.time + this.between(6, 10);
        const mine: Task = t;
        while (this.same(a, mine) && this.time < until) {
          const all = [a, ...others].sort((x, y) => this.people.indexOf(x) - this.people.indexOf(y));
          const now = all[Math.floor(this.time / 3) % all.length];
          const other = now === a ? others[0] : now;
          a.look = other ? eyesOf(other) : null;
          yield* this.keep(a, mine, 0.4, now === a ? "talk" : Math.floor(this.time / 3) % 3 === 0 ? "laugh" : "listen");
        }
      }
      a.look = null;
    }
  }
}

