import type { FurniturePlacement } from "../types";
import { OPEN_VALUE, doorsOf } from "../doorways";
import type { Room } from "../types";
import type { Pt } from "../geometry/shape";
import { isChild } from "./figure";
import { seatsIn } from "../furniture/people";
import { chairAt, seatedChair, type ChairMove } from "./chairs";
import { Floor, type FloorRoom, type Round } from "./floor";
import { placesIn, type DoorPlace, type MirrorPlace, type Places, type Point, type SeatPlace, type ThingPlace } from "./places";

/**
 * What the people in a room get up to. Each one who walks follows a script of
 * their own: strolling about, sitting down on one seat and then another,
 * stopping at a mirror they pass, opening a door, using things, and talking or
 * sitting with whoever else is there. People set to stand or sit stay put, but
 * answer when someone comes over to talk.
 *
 * Nothing here draws or saves anything: `step` moves time on, and the 3D view
 * reads where everybody is. Lengths are cm in the room's plan, headings are
 * radians as three.js turns about Y (0 faces +Z).
 */

export type Act = "stand" | "walk" | "sit" | "phone" | "mirror" | "outfit" | "reach" | "read" | "tend" | "cook" | "talk" | "listen" | "wave" | "ponder" | "work" | "haul"
  // the longer day of the play mode (lib/people/day.ts)
  | "sleep" | "recline" | "remote" | "laugh" | "drink" | "snack" | "eat" | "laptop" | "game" | "brush" | "sweep" | "stretch" | "exercise" | "dance" | "yoga" | "call";

export interface Agent {
  id: string;
  heightCm: number;
  child: boolean;
  /** Stays where they were put. */
  still: boolean;
  x: number;
  z: number;
  heading: number;
  /** Walking speed as a share of their full pace, and how many strides they have taken. */
  pace: number;
  strides: number;
  /** 0 standing, 1 sitting, and the height of the seat. */
  sit: number;
  seatCm: number;
  /** Seats: from their middle to the front edge, and whether there's a soft back to lean on. */
  frontCm: number;
  soft: boolean;
  /** 0 upright, 1 lying on their back with their feet the way they are heading; how high their feet are off the floor; and how far their knees are drawn up, 0 to 1. */
  lie: number;
  y: number;
  knees: number;
  /** Under the covers. */
  covered: boolean;
  /** The seat, or place to lie, that they have. */
  seat?: string | null;
  /** Not in this room just now. */
  gone: boolean;
  act: Act;
  /** Seconds they have been at it. */
  actFor: number;
  /** What they look at, and what their right hand goes to. */
  look: Point | null;
  hand: Point | null;
}

export interface Mind extends Agent {
  script: Generator<void, void, void> | null;
  /** Free to be talked to. */
  open: boolean;
  seat: string | null;
  /** What they have moved out of its place: a chair, and what lies on it. */
  moved: string[];
  recent: string[];
  seen: Map<string, number>;
  satAt: number;
  metAt: number;
}

export type Script<T = void> = Generator<void, T, void>;

const PACE = 0.58; // of their height, each second
/** Distance covered in one full stride (left and right), as a share of height. Shared with the pose. */
export const STRIDE = 0.66;
const TURN = 3.4; // radians a second
/** Kept between two people (cm, centre to centre). */
export const APART = 46;
const MIRROR_AGAIN = 45;

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t: number) => t * t * (3 - 2 * t);
export const part = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
export const towards = (from: Pt, to: Pt) => Math.atan2(to.x - from.x, to.z - from.z);

/** Where someone's eyes are. */
export function eyesOf(a: Agent): Point {
  if (a.lie > 0.5) return { x: a.x - Math.sin(a.heading) * 0.93 * a.heightCm, z: a.z - Math.cos(a.heading) * 0.93 * a.heightCm, y: a.y + 0.08 * a.heightCm };
  const y = a.sit > 0.5 ? a.seatCm + 0.44 * a.heightCm : 0.935 * a.heightCm;
  return { x: a.x, z: a.z, y };
}

/** A small repeatable random number generator, so tests and pictures come out the same. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Crowd {
  readonly people: Mind[] = [];
  time = 0;
  floor!: Floor;
  places!: Places;
  /** How far open the doors people are using are, 0 to 1. The rest are as they were left. */
  readonly doors = new Map<string, { now: number; want: number; rest: number }>();
  /** How far chairs people are using are from their place, in the plan. Someone put on such a chair moves with it. */
  readonly slides = new Map<string, Pt>();
  protected room!: FloorRoom;
  protected dt = 0;
  private rest = new Map<string, number>();

  /** `still`: ids of people who aren't to move, whatever their pose (the one being edited). */
  constructor(room: FloorRoom, protected readonly random: () => number = Math.random, still: ReadonlySet<string> = new Set()) {
    this.setRoom(room, still);
  }

  /** Take in a change to the room or the people in it. Everybody carries on from where they are, if they still can. */
  setRoom(room: FloorRoom, still: ReadonlySet<string> = new Set()) {
    this.room = room;
    this.floor = new Floor(room);
    this.places = placesIn(room, this.floor);
    this.doors.clear();
    this.slides.clear();
    this.rest = new Map(doorsOf(room as Room).map((d) => [d.id, Math.min(1, Math.max(0, (d.openAngleDeg ?? 0) / OPEN_VALUE(d)))]));
    const before = new Map(this.people.map((p) => [p.id, p]));
    this.people.length = 0;
    for (const f of room.furniture) if (f.category === "person") this.people.push(this.enter(f, still.has(f.id), before.get(f.id)));
  }

  protected enter(f: FurniturePlacement, held: boolean, was?: Mind): Mind {
    const still = held || f.params.pose !== "walk";
    const sits = still && f.params.pose === "sit";
    const home = { x: f.xCm, z: f.zCm };
    // whoever was walking goes on from there; otherwise from where they were put, or the nearest floor to it
    const at = still ? home : (this.floor.nearest(was && !was.still ? was : home) ?? home);
    const a: Mind = {
      id: f.id,
      heightCm: f.heightCm,
      child: isChild(f),
      still,
      ...at,
      heading: was && !was.still && !still ? was.heading : (-f.rotationDeg * Math.PI) / 180,
      pace: 0,
      strides: was?.strides ?? 0,
      sit: sits ? 1 : 0,
      seatCm: f.params.sitCm ?? 45,
      frontCm: 25,
      soft: false,
      lie: 0,
      y: 0,
      knees: 0,
      covered: false,
      gone: false,
      act: sits ? "sit" : "stand",
      actFor: 0,
      look: null,
      hand: null,
      script: null,
      open: still,
      seat: null,
      moved: [],
      recent: was?.recent ?? [],
      seen: was?.seen ?? new Map(),
      satAt: was?.satAt ?? this.time,
      metAt: was?.metAt ?? this.time - 20,
    };
    if (sits) {
      const all = seatsIn(this.room);
      const i = all.findIndex((s) => Math.hypot(s.xCm - a.x, s.zCm - a.z) < 15);
      if (i >= 0) {
        const seat = all[i];
        a.frontCm = seat.frontCm;
        a.soft = seat.soft;
        a.seat = `${seat.pieceId}:${i}`;
        // sat down at a desk: the chair is as far out as they need it
        const c = seatedChair(this.room, seat);
        if (c?.seated) {
          this.slide(a, { ...c, ids: [...c.ids, a.id] }, c.seated);
          a.x -= c.forward.x * c.seated;
          a.z -= c.forward.z * c.seated;
        }
      }
    } else if (!still) {
      // sitting when the room changed: stay there, if the seat did
      const seat = was?.sit === 1 && !was.still && this.places.seats.find((s) => dist(chairAt(s, s.chair, s.chair?.seated ?? 0), was) < 5);
      if (seat) {
        if (seat.chair) this.slide(a, seat.chair, seat.chair.seated);
        Object.assign(a, { ...chairAt(seat, seat.chair, seat.chair?.seated ?? 0), heading: (-seat.rotationDeg * Math.PI) / 180, sit: 1, act: "sit", seat: seat.id });
        this.settle(a, seat);
        a.script = this.stay(a, seat);
      } else if (this.floor.free(a)) a.script = this.live(a);
    }
    return a;
  }

  private *stay(a: Mind, s: SeatPlace): Script {
    yield* this.wait(this.between(4, 10));
    yield* this.getUp(a, s);
  }

  /** Someone is picked up to be edited, or let go again: they stop where they were put, and start from there. */
  hold(f: FurniturePlacement, held: boolean) {
    const i = this.people.findIndex((p) => p.id === f.id);
    if (i < 0) return;
    for (const id of this.people[i].moved) this.slides.delete(id);
    this.people[i] = this.enter(f, held);
  }

  get(id: string): Agent | undefined {
    return this.people.find((p) => p.id === id);
  }

  /** Does anyone here move? */
  get lively() {
    return this.people.some((p) => p.script);
  }

  /** Nobody is on the move or doing anything with their hands: only breathing. */
  get calm() {
    return this.doors.size === 0 && this.people.every((p) => p.gone || p.pace < 0.02 && (p.sit === 0 || p.sit === 1) && (p.lie === 0 || p.lie === 1) && p.actFor > 1.5 && (p.act === "sit" || p.act === "phone" || p.act === "work" || p.act === "stand" || p.act === "ponder" || p.act === "listen" || p.act === "sleep" || p.act === "recline" || p.act === "read"));
  }

  step(dt: number) {
    this.dt = dt;
    this.time += dt;
    for (const a of this.people) {
      a.actFor += dt;
      const x = a.x;
      const z = a.z;
      const h = a.heading;
      if (a.script?.next().done) a.script = this.live(a);
      const went = Math.hypot(a.x - x, a.z - z);
      // turning on the spot takes small steps too
      const turned = Math.abs(wrap(a.heading - h)) * 0.07 * a.heightCm;
      const going = Math.max(went, turned);
      a.strides += going / (STRIDE * a.heightCm);
      const pace = dt > 0 ? Math.min(1, going / dt / (PACE * a.heightCm)) : 0;
      a.pace += (pace - a.pace) * Math.min(1, dt * 7);
      if (a.pace < 0.01) a.pace = 0;
    }
    for (const [id, d] of this.doors) {
      const by = Math.min(Math.abs(d.want - d.now), dt * 0.85);
      d.now += Math.sign(d.want - d.now) * by;
      if (d.now === d.want && d.want === d.rest) this.doors.delete(id);
    }
  }

  /* -------------------------------- Scripts -------------------------------- */

  protected do(a: Mind, act: Act) {
    if (a.act === act) return;
    a.act = act;
    a.actFor = 0;
  }

  protected *wait(seconds: number, each?: (t: number) => void): Script {
    for (let t = 0; t < seconds; t += this.dt) {
      each?.(t);
      yield;
    }
  }

  protected chance(p: number) {
    return this.random() < p;
  }
  protected between(a: number, b: number) {
    return a + this.random() * (b - a);
  }
  protected pick<T>(list: T[]): T | undefined {
    return list[Math.floor(this.random() * list.length)];
  }
  protected others(a: Mind) {
    return this.people.filter((b) => b !== a && !b.gone);
  }

  /** One of these that hasn't been done lately. */
  protected fresh<T extends { id: string; area: number }>(a: Mind, list: T[]): T | undefined {
    const area = this.floor.areaBy(a);
    const near = list.filter((p) => p.area === area);
    const not = near.filter((p) => !a.recent.includes(p.id));
    const chosen = this.pick(not.length ? not : near);
    if (chosen) a.recent = [...a.recent.filter((id) => id !== chosen.id), chosen.id].slice(-6);
    return chosen;
  }

  protected *live(a: Mind): Script {
    a.look = a.hand = null;
    a.sit = 0;
    a.seat = null;
    a.open = true;
    this.do(a, "stand");
    yield* this.wait(this.between(0.3, 1.2));
    for (;;) yield* this.potter(a);
  }

  /** One thing after another, as it takes them. */
  protected *potter(a: Mind): Script {
    const now = this.time;
    const area = this.floor.areaBy(a);
    const has = (l: Array<{ area: number }>) => l.some((p) => p.area === area);
    const company = this.others(a).length > 0 && now - a.metAt > 14;
    const mirrors = this.places.mirrors.filter((m) => m.area === area && now - (a.seen.get(m.id) ?? -999) > MIRROR_AGAIN);
    const could: Array<[number, () => Script<unknown>]> = [
      [0.16, () => this.stroll(a)],
      [has(this.places.things) ? 0.26 : 0, () => this.useThing(a)],
      [has(this.places.doors) ? 0.13 : 0, () => this.useDoor(a)],
      [mirrors.length ? 0.12 : 0, () => this.lookInMirror(a, this.pick(mirrors)!)],
      // sooner or later everybody sits down, and says hello
      [has(this.places.seats) && now - a.satAt > 9 ? (now - a.satAt > 40 ? 3 : 0.26) : 0, () => this.sitAWhile(a)],
      [company ? (now - a.metAt > 45 ? 3 : 0.3) : 0, () => this.meet(a)],
    ];
    let n = this.random() * could.reduce((s, [w]) => s + w, 0);
    const [, go] = could.find(([w]) => (n -= w) < 0) ?? could[0];
    yield* go();
    a.open = true;
    a.look = a.hand = null;
    this.do(a, "stand");
    yield* this.wait(this.between(0.4, 1.6));
  }

  protected turn(a: Mind, to: number, rate = TURN) {
    const off = wrap(to - a.heading);
    a.heading = wrap(a.heading + Math.sign(off) * Math.min(Math.abs(off), rate * this.dt * Math.min(1, 0.25 + Math.abs(off) * 1.6)));
    return Math.abs(off);
  }

  protected *face(a: Mind, to: number): Script {
    for (let t = 0; t < 2.5 && this.turn(a, to) > 0.04; t += this.dt) yield;
  }

  /** People to walk round: everyone who isn't walking themselves. */
  private round(a: Mind, all = false): Round[] {
    const people = this.others(a)
      .filter((b) => all || b.pace < 0.1)
      .map((b) => ({ x: b.x, z: b.z, r: APART }));
    // and chairs that have been pulled out
    const chairs = this.room.furniture.flatMap((f) => {
      const by = f.category !== "person" && !a.moved.includes(f.id) && this.slides.get(f.id);
      return by ? [{ x: f.xCm + by.x, z: f.zCm + by.z, r: Math.min(45, f.depthCm / 2 + 16) }] : [];
    });
    return [...people, ...chairs];
  }

  /** Walk there over the floor. False if there's no way, or someone is in it for good. */
  protected *walkTo(a: Mind, to: Pt, glance = true): Script<boolean> {
    let held = 0;
    for (let tries = 0; tries < 8; tries++) {
      if (this.others(a).some((b) => b.pace < 0.1 && dist(b, to) < APART - 8)) return false;
      const path = this.floor.path(a, to, this.round(a, tries > 0)) ?? this.floor.path(a, to);
      if (!path) return false;
      let again = false;
      while (path.length && !again) {
        const t = path[0];
        const d = dist(a, t);
        if (d < 0.5) {
          path.shift();
          continue;
        }
        const way = towards(a, t);
        const ahead = this.others(a).find((b) => dist(a, b) < APART + 12 && Math.cos(towards(a, b) - way) > 0.35 && dist(b, t) < dist(a, t) + APART);
        if (ahead) {
          // let them by; if they don't move on, find a way round
          held += this.dt;
          this.do(a, "stand");
          a.look = eyesOf(ahead);
          if (held > 0.5 + 0.5 * this.people.indexOf(a)) {
            held = 0;
            again = true;
          }
          yield;
          continue;
        }
        const off = this.turn(a, way);
        this.do(a, "walk");
        const slow = off > 1 ? 0.15 : off > 0.5 ? 0.55 : 1;
        // ease in and out
        const ends = path.length === 1 ? Math.min(1, 0.25 + d / 35) : 1;
        const by = Math.min(d, PACE * a.heightCm * this.dt * slow * ends * Math.min(1, 0.3 + a.pace));
        a.x += ((t.x - a.x) / d) * by;
        a.z += ((t.z - a.z) / d) * by;
        a.look = this.glance(a);
        if (glance) {
          const m = this.passing(a);
          if (m) {
            yield* this.lookInMirror(a, m);
            again = true;
          }
        }
        yield;
      }
      if (!again) return true;
    }
    return false;
  }

  /** Something worth a look on the way: someone nearby, or yourself in a mirror. */
  private glance(a: Mind): Point | null {
    const near = this.others(a).find((b) => dist(a, b) < 170 && Math.cos(towards(a, b) - a.heading) > 0.2);
    if (near) return eyesOf(near);
    const m = this.places.mirrors.find((m) => this.inFront(a, m));
    return m ? { ...m.at, y: Math.min(m.at.y + 40, 0.93 * a.heightCm) } : null;
  }

  /** Close enough in front of a mirror to see yourself in it. */
  private inFront(a: Pt, m: MirrorPlace) {
    const dx = a.x - m.at.x;
    const dz = a.z - m.at.z;
    const out = dx * m.normal.x + dz * m.normal.z;
    const along = Math.abs(dx * m.normal.z - dz * m.normal.x);
    return out > 25 && out < 210 && along < m.widthCm / 2 + 20;
  }

  /** The mirror they are walking past, unless they have just looked in it. */
  private passing(a: Mind): MirrorPlace | undefined {
    const area = this.floor.areaBy(a);
    return this.places.mirrors.find((m) => m.area === area && this.time - (a.seen.get(m.id) ?? -999) > MIRROR_AGAIN && this.inFront(a, m) && !this.others(a).some((b) => dist(b, m.stand) < APART));
  }

  protected *lookInMirror(a: Mind, m: MirrorPlace): Script {
    a.seen.set(m.id, this.time);
    if (dist(a, m.stand) > 12 && !(yield* this.walkTo(a, m.stand, false))) return;
    a.seen.set(m.id, this.time);
    a.open = false;
    const to = Math.atan2(-m.normal.x, -m.normal.z);
    const glass = (y: number): Point => {
      // straight ahead on the glass, where their own reflection is
      const along = (a.x - m.at.x) * m.normal.z - (a.z - m.at.z) * m.normal.x;
      return { x: m.at.x + along * m.normal.z, z: m.at.z - along * m.normal.x, y: y * a.heightCm };
    };
    a.look = glass(0.93);
    this.do(a, "stand");
    yield* this.face(a, to);
    this.do(a, m.full ? "outfit" : "mirror");
    if (m.full) {
      // up and down, then one side and the other, then once more from the front
      yield* this.wait(11.5, (t) => {
        this.turn(a, to + (t > 4 && t < 6.6 ? 0.95 : t >= 6.6 && t < 9.2 ? -0.95 : 0), 1.7);
        a.look = glass(t < 1.2 ? 0.93 : t < 3.6 ? 0.45 : t < 9.2 ? 0.7 : 0.93);
      });
    } else yield* this.wait(7.5, () => this.turn(a, to));
    a.look = null;
    a.seen.set(m.id, this.time);
  }

  protected *stroll(a: Mind): Script {
    const area = this.floor.areaBy(a);
    let to: Pt | null = null;
    for (let i = 0; i < 6 && (!to || dist(a, to) < 90); i++) to = this.floor.anywhere(area, this.random);
    if (to) yield* this.walkTo(a, to);
    a.look = null;
    this.do(a, this.chance(0.5) ? "ponder" : "stand");
    yield* this.wait(this.between(1, 3));
  }

  /* ------------------------------ Sitting down ------------------------------ */

  protected taken(s: SeatPlace, a: Mind) {
    return this.others(a).some((b) => b.seat === s.id || (b.sit > 0 && Math.hypot(b.x - s.xCm, b.z - s.zCm) < 30));
  }

  /** Take the shape of a seat. */
  protected settle(a: Mind, s: SeatPlace | undefined) {
    if (!s) return;
    a.seatCm = s.seatCm;
    a.frontCm = s.frontCm;
    a.soft = s.soft;
  }

  protected *sitOn(a: Mind, s: SeatPlace): Script<boolean> {
    a.seat = s.id;
    if (!(yield* this.walkTo(a, s.stand)) || this.taken(s, a)) {
      a.seat = null;
      return false;
    }
    a.look = null;
    // from here on they are not to be called away: the chair would be left standing out
    a.open = false;
    const c = s.chair;
    if (c?.out && !(yield* this.pullOut(a, s, c))) {
      a.seat = null;
      return false;
    }
    this.settle(a, s);
    const on = chairAt(s, c, c?.out ?? 0);
    const from = { x: a.x, z: a.z, h: a.heading };
    const to = (-s.rotationDeg * Math.PI) / 180;
    const by = wrap(to - from.h);
    this.do(a, "sit");
    yield* this.wait(1.7, (t) => {
      a.heading = wrap(from.h + by * part(t, 0, 0.85));
      a.x = from.x + (on.x - from.x) * part(t, 0.45, 1.5);
      a.z = from.z + (on.z - from.z) * part(t, 0.45, 1.5);
      a.sit = part(t, 0.6, 1.7);
    });
    a.x = on.x;
    a.z = on.z;
    a.heading = to;
    a.sit = 1;
    if (c) yield* this.shuffle(a, s, c, c.out, c.seated);
    return true;
  }

  /** Put a chair, and what lies on it, `back` cm from its place. */
  private slide(a: Mind, c: Pick<ChairMove, "ids" | "forward">, back: number) {
    a.moved = back ? c.ids : [];
    for (const id of c.ids)
      if (back) this.slides.set(id, { x: -c.forward.x * back, z: -c.forward.z * back });
      else this.slides.delete(id);
  }

  /** Sitting on a chair, move it along the floor. */
  private *shuffle(a: Mind, s: SeatPlace, c: ChairMove, from: number, to: number): Script {
    if (from === to) return;
    const long = 0.7 + Math.abs(to - from) / 45;
    const move = (back: number) => {
      this.slide(a, c, back);
      Object.assign(a, chairAt(s, c, back));
    };
    yield* this.wait(long, (t) => move(from + (to - from) * part(t, 0.1, long)));
    move(to);
  }

  /** A few steps in a straight line, too close to the furniture for the floor's own paths. */
  private *steps(a: Mind, way: Pt[]): Script {
    for (const to of way)
      for (let t = 0; t < 4 && dist(a, to) > 0.5; t += this.dt) {
        const d = dist(a, to);
        const off = this.turn(a, towards(a, to), 5);
        this.do(a, "walk");
        const by = Math.min(d, 0.36 * a.heightCm * this.dt * (off > 1.2 ? 0.3 : 1));
        a.x += ((to.x - a.x) / d) * by;
        a.z += ((to.z - a.z) / d) * by;
        yield;
      }
  }

  /** With both hands on its back, move a chair out of its place or into it again. */
  private *haul(a: Mind, s: SeatPlace, c: ChairMove, out: boolean): Script {
    const hands = (back: number): Point => ({ x: c.grip.x - c.forward.x * back, z: c.grip.z - c.forward.z * back, y: c.grip.y });
    const from = out ? s.stand : c.end;
    const to = out ? c.end : s.stand;
    a.look = null;
    this.do(a, "stand");
    yield* this.face(a, towards(a, hands(out ? 0 : c.out)));
    this.do(a, "haul");
    a.hand = a.look = hands(out ? 0 : c.out);
    yield* this.wait(0.5);
    const long = 0.6 + c.out / 45;
    const at = (k: number) => {
      const back = c.out * (out ? k : 1 - k);
      this.slide(a, c, back);
      a.hand = a.look = hands(back);
      a.x = from.x + (to.x - from.x) * k;
      a.z = from.z + (to.z - from.z) * k;
    };
    yield* this.wait(long, (t) => {
      at(part(t, 0, long));
      this.turn(a, towards(a, a.hand!));
    });
    at(1);
    a.hand = a.look = null;
    this.do(a, "stand");
  }

  /** Pull a chair out from a table and go round to the front of it. False if someone is in the way. */
  private *pullOut(a: Mind, s: SeatPlace, c: ChairMove): Script<boolean> {
    const blocked = () => this.others(a).some((b) => dist(b, c.end) < APART - 6 || c.way.some((p) => dist(b, p) < 24));
    for (let t = 0; t < 5 && blocked(); t += this.dt) yield;
    if (blocked()) return false;
    yield* this.haul(a, s, c, true);
    yield* this.steps(a, c.way);
    return true;
  }

  protected *getUp(a: Mind, s: SeatPlace): Script {
    const c = s.chair?.out ? s.chair : null;
    for (let t = 0; t < 6 && this.others(a).some((b) => dist(b, c ? c.end : s.stand) < APART); t += this.dt) yield;
    a.open = false;
    a.look = a.hand = null;
    this.do(a, "sit");
    if (s.chair) yield* this.shuffle(a, s, s.chair, s.chair.seated, s.chair.out);
    const from = { x: a.x, z: a.z };
    const to = c ? c.way[c.way.length - 1] : s.stand;
    yield* this.wait(1.3, (t) => {
      a.x = from.x + (to.x - from.x) * part(t, 0.2, 1.3);
      a.z = from.z + (to.z - from.z) * part(t, 0.2, 1.3);
      a.sit = 1 - part(t, 0.1, 1);
    });
    a.x = to.x;
    a.z = to.z;
    a.sit = 0;
    if (c) {
      // back round it, and tuck it in again
      yield* this.steps(a, [...c.way.slice(0, -1).reverse(), c.end]);
      yield* this.haul(a, s, c, false);
    }
    a.seat = null;
    a.satAt = this.time;
    this.do(a, "stand");
  }

  private *sitAWhile(a: Mind): Script {
    const free = this.places.seats.filter((s) => !this.taken(s, a));
    const s = this.fresh(a, free);
    if (!s || !(yield* this.sitOn(a, s))) return;
    // still company: someone may come and sit next to them
    const tv = this.places.things.find((t) => t.doing === "look" && t.at.y < 180 && Math.cos(towards(a, t.at) - a.heading) > 0.5 && dist(a, t.at) < 600);
    const long = this.between(12, 24);
    a.open = true;
    const table = s.chair?.table;
    if (table?.desk && this.chance(0.75)) {
      this.do(a, "work");
      a.look = a.hand = table;
    } else this.do(a, tv && this.chance(0.6) ? "sit" : "phone");
    if (a.act === "sit") a.look = tv!.at;
    yield* this.wait(long * 0.6);
    a.look = a.hand = null;
    this.do(a, "sit");
    yield* this.wait(long * 0.4);
    a.open = false;
    yield* this.getUp(a, s);
  }

  /* ------------------------------ Using things ------------------------------ */

  protected *reachFor(a: Mind, at: Point, seconds: number): Script {
    this.do(a, "reach");
    a.look = at;
    a.hand = at;
    yield* this.wait(seconds, () => this.turn(a, towards(a, at)));
  }

  protected *useThing(a: Mind): Script {
    const t = this.fresh(a, this.places.things);
    if (!t || !(yield* this.walkTo(a, t.stand))) return;
    yield* this.face(a, towards(a, t.at));
    if (t.doing === "open") return yield* this.openCupboard(a, t);
    a.look = t.at;
    if (t.doing === "look") {
      this.do(a, "ponder");
      yield* this.wait(this.between(3, 6));
    } else if (t.doing === "read") {
      yield* this.reachFor(a, { ...t.at, y: Math.min(150, 0.8 * a.heightCm) }, 1.4);
      a.hand = null;
      a.look = null;
      this.do(a, "read");
      yield* this.wait(this.between(5, 9));
      yield* this.reachFor(a, { ...t.at, y: Math.min(150, 0.8 * a.heightCm) }, 1.2);
    } else if (t.doing === "use") {
      yield* this.reachFor(a, t.at, this.between(1.6, 3));
    } else {
      a.hand = t.at;
      this.do(a, t.doing);
      yield* this.wait(this.between(4, 8));
    }
    a.hand = a.look = null;
  }

  protected swing(id: string, want: number) {
    const rest = this.rest.get(id) ?? 0;
    const d = this.doors.get(id);
    if (d) d.want = want;
    else this.doors.set(id, { now: rest, want, rest });
  }

  protected *openCupboard(a: Mind, t: ThingPlace): Script {
    a.open = false;
    yield* this.reachFor(a, t.at, 0.8);
    this.swing(t.opens!, 1);
    yield* this.wait(0.5);
    a.hand = null;
    this.do(a, "stand");
    yield* this.wait(1);
    // have a rummage
    this.do(a, "cook");
    a.hand = { x: t.at.x + (t.at.x - a.x) * 0.25, z: t.at.z + (t.at.z - a.z) * 0.25, y: 0.72 * a.heightCm };
    yield* this.wait(this.between(2.5, 4));
    yield* this.reachFor(a, t.at, 0.5);
    this.swing(t.opens!, 0);
    yield* this.wait(1);
    a.hand = a.look = null;
  }

  private *useDoor(a: Mind): Script {
    const d: DoorPlace | undefined = this.fresh(a, this.places.doors);
    if (!d || !(yield* this.walkTo(a, d.stand))) return;
    a.open = false;
    const rest = this.rest.get(d.id) ?? 0;
    yield* this.face(a, towards(a, d.handle));
    yield* this.reachFor(a, d.handle, 0.9);
    this.swing(d.id, d.open ? 0 : d.most);
    yield* this.wait(0.5);
    a.hand = null;
    // a look at what's on the other side
    a.look = d.through;
    this.do(a, "stand");
    yield* this.wait(this.between(2.5, 4.5));
    yield* this.reachFor(a, d.handle, 0.6);
    this.swing(d.id, rest);
    yield* this.wait(1.2);
    a.hand = a.look = null;
  }

  /* --------------------------------- Company -------------------------------- */

  protected *meet(a: Mind): Script {
    const area = this.floor.areaBy(a);
    const about = this.others(a).filter((b) => b.open && (b.still || b.sit === 1 || this.floor.areaBy(b) === area));
    const b = this.pick(about);
    if (!b) return;
    a.metAt = b.metAt = this.time;
    if (b.sit === 1) {
      const beside = this.pairs(a, (s) => Math.hypot(s.xCm - b.x, s.zCm - b.z) < 150);
      if (beside.length) return yield* this.joinOn(a, b, beside[0]);
    } else if (!b.still && this.chance(0.6)) {
      const two = this.twoSeats(a, b);
      if (two) return yield* this.sitTogether(a, b, two);
    }
    yield* this.chat(a, b);
  }

  /** Free seats that suit, best first. */
  private pairs(a: Mind, suits: (s: SeatPlace) => boolean) {
    const area = this.floor.areaBy(a);
    return this.places.seats.filter((s) => s.area === area && !this.taken(s, a) && suits(s));
  }

  /** Two free seats next to each other: on one sofa, or two chairs side by side or across a table. */
  private twoSeats(a: Mind, b: Mind): [SeatPlace, SeatPlace] | null {
    const free = this.pairs(a, (s) => !this.taken(s, b));
    const found: Array<[number, SeatPlace, SeatPlace]> = [];
    for (const s of free)
      for (const t of free) {
        const d = Math.hypot(s.xCm - t.xCm, s.zCm - t.zCm);
        if (s === t || d < 45 || d > 170) continue;
        found.push([(s.pieceId === t.pieceId ? 0 : 60) + d + this.random() * 60 + (a.recent.includes(s.id) ? 60 : 0), s, t]);
      }
    if (!found.length) return null;
    const [, s, t] = found.reduce((x, y) => (y[0] < x[0] ? y : x));
    // whoever is nearer takes the nearer one
    return dist(a, s.stand) + dist(b, t.stand) <= dist(a, t.stand) + dist(b, s.stand) ? [s, t] : [t, s];
  }

  /** Talk for a while, taking turns; `b` only answers. */
  private *talk(a: Mind, b: Mind, seconds: number): Script {
    const turn = this.between(2.2, 3.4);
    yield* this.wait(seconds, (t) => {
      const mine = Math.floor(t / turn) % 2 === 0;
      this.do(a, mine ? "talk" : "listen");
      this.do(b, mine ? "listen" : "talk");
      a.look = eyesOf(b);
      b.look = eyesOf(a);
    });
    for (const p of [a, b]) {
      p.look = null;
      this.do(p, p.sit === 1 ? "sit" : "stand");
    }
    a.metAt = b.metAt = this.time;
  }

  /** What someone does while another runs the conversation: turn to them and wait. */
  private *hosted(b: Mind, a: Mind, over: { yet: boolean }): Script {
    b.open = false;
    b.look = b.hand = null;
    this.do(b, "stand");
    for (let t = 0; t < 40 && !over.yet && this.people.includes(a); t += this.dt) {
      if (dist(a, b) < 400) {
        this.turn(b, towards(b, a), 2.2);
        b.look = eyesOf(a);
      }
      yield;
    }
    b.look = null;
    b.open = true;
  }

  private *chat(a: Mind, b: Mind): Script {
    const area = this.floor.areaBy(a);
    // a place an arm's length or so away, in front of them if they stay put
    const spots: Array<[number, Pt]> = [];
    for (let i = 0; i < 16; i++)
      for (const r of [88, 105]) {
        const h = (i / 16) * 2 * Math.PI;
        const p = { x: b.x + Math.sin(h) * r, z: b.z + Math.cos(h) * r };
        if (this.floor.areaAt(p) !== area || this.others(a).some((c) => c !== b && dist(c, p) < APART + 10)) continue;
        spots.push([dist(a, p) + (b.still ? 160 * (1 - Math.cos(wrap(h - b.heading))) : 0), p]);
      }
    if (!spots.length) return;
    const to = spots.reduce((x, y) => (y[0] < x[0] ? y : x))[1];
    const over = { yet: false };
    // someone in a seat stays in it, and goes on sitting afterwards
    const resume = b.sit === 1 ? this.pause(b, a, over) : null;
    if (!b.still && !resume) b.script = this.hosted(b, a, over);
    b.open = false;
    if (yield* this.walkTo(a, to, false)) {
      a.open = false;
      a.look = eyesOf(b);
      yield* this.face(a, towards(a, b));
      this.do(a, "wave");
      if (b.sit !== 1) this.do(b, "wave");
      b.look = eyesOf(a);
      yield* this.wait(1.5);
      yield* this.talk(a, b, this.between(9, 15));
    }
    over.yet = true;
    if (resume) b.script = resume;
    b.open = true;
    b.look = null;
  }

  /** Hold someone's own script while `host` talks to them. Returns it, to give back. */
  private pause(b: Mind, host: Mind, over: { yet: boolean }) {
    const own = b.script;
    const here = () => this.people.includes(host);
    if (own)
      b.script = (function* (): Script {
        while (!over.yet && here()) yield;
        // left in the lurch: carry on
        if (!over.yet) yield* own;
      })();
    return own;
  }

  /** Sit down next to someone who is sitting already. */
  private *joinOn(a: Mind, b: Mind, s: SeatPlace): Script {
    const over = { yet: false };
    // they stay in their seat until it's over
    const resume = this.pause(b, a, over);
    b.open = false;
    if (yield* this.sitOn(a, s)) {
      a.open = false;
      yield* this.talk(a, b, this.between(10, 18));
      over.yet = true;
      if (resume) b.script = resume;
      b.open = b.still;
      this.do(a, "phone");
      yield* this.wait(this.between(2, 6));
      // they have their own things to do by now
      return yield* this.getUp(a, s);
    }
    over.yet = true;
    if (resume) b.script = resume;
    b.open = true;
  }

  private *sitTogether(a: Mind, b: Mind, [sa, sb]: [SeatPlace, SeatPlace]): Script {
    const shared = { sat: 0, gone: false, over: false };
    b.open = a.open = false;
    b.seat = sb.id;
    b.script = this.follow(b, sb, a, shared);
    if (yield* this.sitOn(a, sa)) {
      for (let t = 0; t < 14 && !shared.sat && !shared.gone; t += this.dt) yield;
      if (shared.sat) yield* this.talk(a, b, this.between(12, 22));
      shared.over = true;
      yield* this.wait(this.between(0.5, 2));
      yield* this.getUp(a, sa);
    }
    shared.over = true;
  }

  /** The other half of sitting together: takes the seat, answers, and gets up a little later. */
  private *follow(b: Mind, s: SeatPlace, a: Mind, shared: { sat: number; gone: boolean; over: boolean }): Script {
    b.look = b.hand = null;
    if (!(yield* this.sitOn(b, s))) {
      shared.gone = true;
      return;
    }
    shared.sat += 1;
    for (let t = 0; t < 60 && !shared.over && this.people.includes(a); t += this.dt) yield;
    yield* this.wait(this.between(0.5, 3));
    yield* this.getUp(b, s);
  }
}
