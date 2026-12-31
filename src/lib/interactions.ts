import type { ArchitecturalFeature, FurniturePlacement, LightSettings, Room, WindowDressing } from "./types";
import { OPEN_VALUE, doorsOf, isOpen, type DoorLike } from "./doorways";
import { WINDOW_OPEN, roomToOpen, windowOpens } from "./doorSwing";
import { isOn, powerOf, switched } from "./furniture/switches";
import { canOpen, opens } from "./furniture/storage";
import { LAMP_META, isLight, isShining, lampOf, lightOf } from "./lighting";
import { isCandle } from "./roomControls";
import { isGarden } from "./garden/boundaries";
import { useProjectStore } from "./store/projectStore";
import { walker } from "./store/walkStore";
import { useUIStore } from "./store/uiStore";
import { switchAt, switchedLights } from "./tapSwitch";
import { canSitOn, viewThrough } from "./walk";

/*
 * What you can do with the things in a room while walking round it. Everything
 * works the same design the editor does, through the same store.
 *
 * To make something else work: write a function that says what can be done with
 * a piece (or with something built into a wall) and add it to PIECES or BUILT_IN.
 * Highlighting, the words by the pointer and the panel all follow from that.
 */

/** Part of a thing: the light bar on a monitor, the blind behind the curtains, a doorway standing open. */
export type Part = "light" | "power" | "curtains" | "blind" | "window" | "doorway";
export interface Target {
  on: "piece" | "feature";
  id: string;
  part?: Part;
}
export const targetKey = (t: Target | null) => (t ? `${t.on}:${t.id}:${t.part ?? ""}` : "");

export type Control =
  | { kind: "choice"; label: string; value: string; options: Array<{ value: string; label: string; swatch?: string }>; set: (v: string) => void }
  | { kind: "slider"; label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; set: (v: number) => void }
  | { kind: "button"; label: string; press: () => void };

/** One thing that can be done with something: a lamp's switch, a window's curtains. */
export interface Ability {
  part?: Part;
  /** What it is called where a thing has several ("Blind"). */
  name: string;
  /** How it is now: "On", "Half closed". */
  state: string;
  /** What a tap does: "Switch off". */
  verb: string;
  /** Null when a tap only opens the panel. */
  act: (() => void) | null;
  controls: Control[];
  /** Why it won't go all the way. */
  note?: string;
}

export interface Interaction {
  target: Target;
  name: string;
  /** What a tap does comes first. */
  abilities: Ability[];
}

interface Around {
  room: Room;
  rooms: Room[];
}

const OPTIONS = (...o: Array<[string, string]>) => o.map(([value, label]) => ({ value, label }));

/* --------------------------------- Pieces --------------------------------- */

const setParams = (room: Room, p: FurniturePlacement, params: FurniturePlacement["params"]) => useProjectStore.getState().updateFurniture(room.id, p.id, { params });

/** Bulb colours to choose from, as they are sold. */
export const BULBS: Array<{ kelvin: number; label: string; swatch: string }> = [
  { kelvin: 2200, label: "Candle", swatch: "#ffb469" },
  { kelvin: 2700, label: "Warm", swatch: "#ffd0a0" },
  { kelvin: 4000, label: "Neutral", swatch: "#ffeedd" },
  { kelvin: 5500, label: "Cool", swatch: "#e9f0ff" },
];
const DIMMEST = 10;
const BRIGHTEST = 150;
/** Real flames keep their own colour. */
const FLAMES = new Set(["firePit", "lantern"]);

function light({ room }: Around, p: FurniturePlacement): Ability | null {
  if (!isLight(p)) return null;
  const on = isShining(p, room.lighting);
  const now = lightOf(p);
  const lamp = lampOf(p);
  const rated = LAMP_META[lamp].lumens;
  const set = (patch: Partial<LightSettings>) => useProjectStore.getState().updateFurniture(room.id, p.id, { light: { ...now, ...patch } });
  const turn = (to: boolean) => useProjectStore.getState().switchLights(room.id, p.id, to, true);
  const controls: Control[] = [{ kind: "choice", label: "Power", value: on ? "on" : "off", options: OPTIONS(["off", "Off"], ["on", "On"]), set: (v) => turn(v === "on") }];
  if (on) {
    const percent = Math.round((now.lumens / rated) * 100);
    controls.push({ kind: "slider", label: "Brightness", value: Math.max(DIMMEST, Math.min(Math.max(BRIGHTEST, percent), percent)), min: DIMMEST, max: Math.max(BRIGHTEST, percent), step: 5, format: (v) => `${v}%`, set: (v) => set({ lumens: Math.round((rated * v) / 100) }) });
    if (!FLAMES.has(lamp)) {
      const nearest = BULBS.reduce((a, b) => (Math.abs(b.kelvin - now.kelvin) < Math.abs(a.kelvin - now.kelvin) ? b : a));
      controls.push({ kind: "choice", label: "Colour", value: String(nearest.kelvin), options: BULBS.map((b) => ({ value: String(b.kelvin), label: b.label, swatch: b.swatch })), set: (v) => set({ kelvin: Number(v) }) });
    }
  }
  return { part: "light", name: "Light", state: on ? "On" : "Off", verb: on ? "Switch off" : "Switch on", act: () => turn(!on), controls };
}

/** A light switch on the wall works every light in the room. */
function wallSwitch({ room }: Around, p: FurniturePlacement): Ability | null {
  const on = switchedLights(p, room);
  if (on === null) return null;
  const turn = (to: boolean) => useProjectStore.getState().switchLights(room.id, null, to);
  return { part: "light", name: "Lights", state: on ? "On" : "Off", verb: on ? "Switch off" : "Switch on", act: () => turn(!on), controls: [{ kind: "choice", label: "Lights", value: on ? "on" : "off", options: OPTIONS(["off", "Off"], ["on", "On"]), set: (v) => turn(v === "on") }] };
}

function candle({ room }: Around, p: FurniturePlacement): Ability | null {
  if (!isCandle(p)) return null;
  const lit = isOn(p);
  const turn = (to: boolean) => setParams(room, p, switched(p, to));
  return { part: "power", name: "Flame", state: lit ? "Lit" : "Out", verb: lit ? "Put out" : "Light", act: () => turn(!lit), controls: [{ kind: "choice", label: "Flame", value: lit ? "lit" : "out", options: OPTIONS(["out", "Out"], ["lit", "Lit"]), set: (v) => turn(v === "lit") }] };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function power({ room }: Around, p: FurniturePlacement): Ability | null {
  const what = powerOf(p);
  if (!what || isCandle(p)) return null;
  const on = isOn(p);
  const turn = (to: boolean) => setParams(room, p, switched(p, to));
  return { part: "power", name: capital(what.noun), state: on ? "On" : "Off", verb: on ? "Switch off" : "Switch on", act: () => turn(!on), controls: [{ kind: "choice", label: capital(what.noun), value: on ? "on" : "off", options: OPTIONS(["off", "Off"], ["on", "On"]), set: (v) => turn(v === "on") }] };
}

/** Cupboards, wardrobes and chests. */
function storage({ room }: Around, p: FurniturePlacement): Ability | null {
  if (!canOpen(p)) return null;
  const open = !!p.params.doorsOpen;
  const what = opens(p);
  const turn = (doorsOpen: boolean) => setParams(room, p, { ...p.params, doorsOpen });
  return { name: capital(what), state: open ? "Open" : "Closed", verb: open ? `Close the ${what}` : `Open the ${what}`, act: () => turn(!open), controls: [{ kind: "choice", label: capital(what), value: open ? "open" : "closed", options: OPTIONS(["closed", "Closed"], ["open", "Open"]), set: (v) => turn(v === "open") }] };
}

/** A pair of curtains hung as a piece of its own. */
function hungCurtains({ room }: Around, p: FurniturePlacement): Ability | null {
  if (p.category !== "curtains") return null;
  const open = p.params.drawn !== "closed";
  const turn = (to: boolean) => setParams(room, p, { ...p.params, drawn: to ? "open" : "closed" });
  return { part: "curtains", name: "Curtains", state: open ? "Open" : "Closed", verb: open ? "Close" : "Open", act: () => turn(!open), controls: [{ kind: "choice", label: "Curtains", value: open ? "open" : "closed", options: OPTIONS(["open", "Open"], ["closed", "Closed"]), set: (v) => turn(v === "open") }] };
}

/** Sitting down moves you, so a tap asks first. */
function seat(_: Around, p: FurniturePlacement): Ability | null {
  if (!canSitOn(p)) return null;
  return { name: "Seat", state: "", verb: "Sit here", act: null, controls: [{ kind: "button", label: "Sit here", press: () => walker.sit(p.id) }] };
}

const PIECES: Array<(around: Around, p: FurniturePlacement) => Ability | null> = [hungCurtains, storage, wallSwitch, candle, light, power, seat];

/* ------------------------------ Built into walls ------------------------------ */

type Glazed = Extract<ArchitecturalFeature, { type: "window" | "bayWindow" }>;

const BLINDS = new Set<WindowDressing["kind"]>(["roman", "roller", "venetian", "pleated"]);
const coverName = (d: WindowDressing) => (d.kind === "curtains" || d.kind === "sheers" ? "Curtains" : d.kind === "shutters" ? "Shutters" : "Blind");

/** Curtains, a blind or shutters at a window, drawn all the way, part of the way or not at all. */
function cover(part: Part, d: WindowDressing, set: (closedPct: number) => void): Ability {
  const up = BLINDS.has(d.kind);
  const pct = Math.round(d.closedPct);
  const words = up ? { open: "Up", closed: "Down", opening: "Raise", closing: "Lower" } : { open: "Open", closed: "Closed", opening: "Open", closing: "Close" };
  const closed = pct >= 50;
  const name = coverName(d);
  return {
    part,
    name,
    state: pct <= 0 ? words.open : pct >= 100 ? words.closed : up ? `${pct}% down` : `${pct}% closed`,
    verb: closed ? words.opening : words.closing,
    act: () => set(closed ? 0 : 100),
    controls: [
      { kind: "choice", label: name, value: pct <= 0 ? "0" : pct >= 100 ? "100" : pct === 50 ? "50" : "", options: OPTIONS(["0", words.open], ["50", "Half"], ["100", words.closed]), set: (v) => set(Number(v)) },
      { kind: "slider", label: up ? "How far down" : "How far closed", value: pct, min: 0, max: 100, step: 5, format: (v) => `${v}%`, set },
    ],
  };
}

const dressingOf = (f: ArchitecturalFeature) => ((f as Glazed).dressing && (f as Glazed).dressing!.kind !== "none" ? (f as Glazed).dressing! : null);
const update = (room: Room, f: ArchitecturalFeature, patch: Partial<Glazed>) => useProjectStore.getState().updateFeature(room.id, f.id, patch as Partial<ArchitecturalFeature>);

function curtains({ room }: Around, f: ArchitecturalFeature): Ability | null {
  const d = dressingOf(f);
  return d && cover("curtains", d, (closedPct) => update(room, f, { dressing: { ...d, closedPct } }));
}

/** A blind behind the curtains, worked on its own. */
function innerBlind({ room }: Around, f: ArchitecturalFeature): Ability | null {
  const d = dressingOf(f);
  const blind = d?.blind;
  if (!d || !blind || blind.kind === "none" || (d.kind !== "curtains" && d.kind !== "sheers")) return null;
  return cover("blind", blind, (closedPct) => update(room, f, { dressing: { ...d, blind: { ...blind, closedPct } } }));
}

function pane({ room }: Around, f: ArchitecturalFeature): Ability | null {
  const how = windowOpens(f);
  if (!how) return null;
  const full = WINDOW_OPEN[how];
  const now = (f as Glazed).openAngleDeg ?? 0;
  const set = (openAngleDeg: number) => update(room, f, { openAngleDeg });
  return {
    part: "window",
    name: "Window",
    state: now <= 0 ? "Shut" : now >= full * 0.9 ? "Open" : "Ajar",
    verb: now > 0 ? "Shut" : "Open",
    act: () => set(now > 0 ? 0 : full),
    controls: [{ kind: "choice", label: "Window", value: now <= 0 ? "shut" : now < full * 0.6 ? "ajar" : "open", options: OPTIONS(["shut", "Shut"], ["ajar", "Ajar"], ["open", "Open"]), set: (v) => set(v === "shut" ? 0 : v === "ajar" ? full / 3 : full) }],
  };
}

/** The room on the other side of a door, with the door as that room has it. */
export function beyond({ room, rooms }: Around, f: ArchitecturalFeature): { room: Room; twin: DoorLike } | null {
  if (!f.sharedId) return null;
  const next = rooms.find((r) => r.id !== room.id && r.projectId === room.projectId && r.features.some((x) => x.sharedId === f.sharedId));
  const twin = next?.features.find((x) => x.sharedId === f.sharedId);
  return next && twin ? { room: next, twin: twin as DoorLike } : null;
}

function door(around: Around, f: ArchitecturalFeature): Ability | null {
  const { room } = around;
  if (!doorsOf(room).includes(f as DoorLike)) return null;
  const d = f as DoorLike;
  const next = beyond(around, f);
  const { value: full, by } = roomToOpen(room, d, next);
  const open = isOpen(d);
  const now = d.openAngleDeg ?? 0;
  const ajar = Math.min(full, OPEN_VALUE(d) / 3);
  const set = (openAngleDeg: number) => update(room, f, { openAngleDeg });
  const controls: Control[] = [{ kind: "choice", label: "Door", value: !open ? "closed" : now <= OPEN_VALUE(d) / 2 && full > ajar ? "ajar" : "open", options: OPTIONS(["closed", "Closed"], ["ajar", "Ajar"], ["open", "Open"]), set: (v) => set(v === "closed" ? 0 : v === "ajar" ? ajar : full) }];
  if (next)
    controls.push({
      kind: "button",
      label: `Go to the ${next.room.name}`,
      press: () => {
        if (!open) set(full);
        const ui = useUIStore.getState();
        const into = useProjectStore.getState().rooms.find((r) => r.id === next.room.id) ?? next.room;
        ui.select(null);
        useProjectStore.getState().setActiveRoom(next.room.id);
        ui.goToView(viewThrough(into, next.twin, ui.settings.eyeHeightCm));
      },
    });
  return {
    name: "Door",
    state: !open ? "Closed" : now <= OPEN_VALUE(d) / 2 ? "Ajar" : "Open",
    verb: open ? "Close" : "Open",
    act: () => set(open ? 0 : full),
    controls,
    note: by ? `${by} stops it opening all the way.` : undefined,
  };
}

/** Looking through a door that stands open: a tap asks whether to go through, and doesn't shut it. */
const doorway = (a: Ability): Ability => ({ ...a, part: "doorway", verb: a.controls.some((c) => c.kind === "button") ? "Go through or close" : a.verb, act: null });

const BUILT_IN: Array<(around: Around, f: ArchitecturalFeature) => Ability | null> = [door, curtains, innerBlind, pane];

/* --------------------------------- Asking --------------------------------- */

const some = (all: Array<Ability | null>) => all.filter((a): a is Ability => !!a);

/** What can be done with this now, or null when nothing can. */
export function interactionOf(around: Around, target: Target): Interaction | null {
  const { room } = around;
  let name: string;
  let abilities: Ability[];
  if (target.on === "piece") {
    const p = room.furniture.find((f) => f.id === target.id);
    if (!p) return null;
    name = p.name;
    abilities = some(PIECES.map((of) => of(around, p)));
  } else {
    const f = room.features.find((x) => x.id === target.id);
    if (!f) return null;
    name = f.label;
    abilities = some(BUILT_IN.map((of) => of(around, f)));
    if (target.part === "doorway") abilities = abilities.map((a) => (a.name === "Door" ? doorway(a) : a));
  }
  // the part under the finger does its own thing; the others stay in the panel
  const first = abilities.find((a) => a.part && a.part === target.part);
  if (first) abilities = [first, ...abilities.filter((a) => a !== first)];
  return abilities.length ? { target, name, abilities } : null;
}

/** The target for a hit on this object, by the names the scene gives things, `upCm` above the foot of a piece. */
export function targetNamed(room: Room, name: string, upCm?: number): Target | null {
  const m = /^(furniture|feature|pane|dressing|blind|doorway)-(.+)$/.exec(name);
  if (!m) return null;
  const id = m[2];
  if (m[1] === "furniture") {
    const p = room.furniture.find((f) => f.id === id);
    if (!p) return null;
    const part = p.category === "monitor" ? (switchAt(p, upCm) ?? undefined) : undefined;
    return { on: "piece", id, ...(part ? { part } : {}) };
  }
  const part = ({ pane: "window", dressing: "curtains", blind: "blind", doorway: "doorway" } as Record<string, Part>)[m[1]];
  return { on: "feature", id, ...(part ? { part } : {}) };
}

/** Is there a garden or a room out there to feel a draught from: a window or an outside door standing open? */
export const airy = (room: Room) => isGarden(room) || room.features.some((f) => (windowOpens(f) && ((f as Glazed).openAngleDeg ?? 0) > 0) || (doorsOf({ features: [f] }).length > 0 && isOpen(f as DoorLike)));
