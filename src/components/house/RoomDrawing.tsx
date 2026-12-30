"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { Check, DoorOpen, FlipVertical2, Plus, RotateCw, Trash2, TriangleAlert, Undo2, Unlock, X } from "lucide-react";
import { Button, FieldLabel, NumberField, Segmented, Switch, TextInput } from "@/components/ui";
import { bestNeighbour, doorBetween, floorConnections, linksBetween, sharedWalls } from "@/lib/connections";
import { boxCorners, freeName, likeRoom, namesFor, OUTDOORS, roomFromCorners, settleOutline, snapBox, snapNextCorner, stopsFor, wallRound, type Corner, type Guide } from "@/lib/drawRoom";
import { addCorner, boundsOf, DRAW_SHAPES, fitAround, inOrder, isBox, isRoomOutline, minSizeOf, mirrored, pullCorner, pullSide, setSide, shapeInBox, slideRoom, turned, type DrawShape } from "@/lib/drawShapes";
import { lockedForMe } from "@/lib/designs";
import { currentUserId } from "@/lib/cloud/me";
import { keepWalls, leftOutside, outlineInHouse, reshapeRoom, wellInside } from "@/lib/reshapeRoom";
import { featuresOffWalls } from "@/lib/geometry/shapeEdit";
import { DEFAULT_ROOM_INPUT, ROOM_LIMITS } from "@/lib/defaults";
import { boundaryOf, boundaryThickness, isGarden, placeNoun } from "@/lib/garden/boundaries";
import { canCombine, combineLocked } from "@/lib/garden/combine";
import { hasDrive } from "@/lib/garden/drives";
import { GARAGE_WALL_CM, makeRoomIn, MIN_OUTSIDE_CM, OUTSIDE_NAMES, outsideFromCorners, reshapeOutside, sidesOf, wallFor, type OutsideChoices, type OutsideKind } from "@/lib/garden/drawOutside";
import { PLAN_BEYOND_CM } from "@/lib/garden/street";
import { floorMaterial } from "@/lib/materials/floors";
import { areaCm2, isValidOutline, outerCorners, outline, setDrawnLength, wallsOf } from "@/lib/geometry/shape";
import { levelName, overlappingRooms, storeyOf, svgTransform, type Storey } from "@/lib/house";
import { reconcileSharedDoors } from "@/lib/sharedDoors";
import { useProjectStore } from "@/lib/store/projectStore";
import type { PlanFrame } from "@/lib/planView";
import type { Room, WallSide } from "@/lib/types";
import { SIDES } from "../garden/GardenForm";
import { drawnSpot } from "../plan/ShapeEditor";
import { StreetPlan } from "../plan/StreetPlan";
import { MAX_WALL_CM, MeasurePill, MIN_WALL_CM, WallLengthInput } from "../plan/WallMeasure";

/** Walls catch from this far away on screen, but never from further than this on the plan. */
const CATCH_PX = 14;
const CATCH_CM = 40;
/** How close to the first corner (px) a tap closes the room. */
const CLOSE_PX = 22;

const apart = (a: Corner, b: Corner) => Math.hypot(a.xCm - b.xCm, a.zCm - b.zCm);
const CROSSED = "Those walls cross or are too close together. Undo a corner and try again.";

/** What the finger or mouse is saying: a point on the plan, the plan's scale, and whether to leave walls exactly where drawn. */
interface Pointer {
  at: Corner;
  pxPerCm: number;
  free: boolean;
}

const STILL: Corner = { xCm: 0, zCm: 0 };

/** The part of the drawing under the finger, as written in data-draw-part: "side:2", "corner:0", "length:1" or "room". */
export type DrawPart = string;
const partOf = (part: DrawPart) => {
  const [kind, i] = part.split(":");
  return { kind, i: Number(i) };
};

/** A length being typed: which side of the finished outline, and its corners as they were. */
interface Typing {
  i: number;
  from: Corner[];
}

const NO_CHOICES: OutsideChoices = { street: true };

/** Everything about the room being drawn on one floor of the plan, or the driveway or garage drawn outside. */
export function useRoomDrawing(all: Room[], storey: Storey, locked: boolean) {
  const outdoors = storey === "outside";
  const level = outdoors ? 0 : storey;
  /** What is being drawn, outside. */
  const [kind, setKind] = React.useState<OutsideKind>("driveway");
  const [choices, setChoices] = React.useState<OutsideChoices>(NO_CHOICES);
  /** Gardens it may be cut out of, where it's drawn over them. */
  const [goRound, setGoRound] = React.useState<string[]>([]);
  /** A driveway by the front garden becomes part of it, unless it's to be a place of its own. */
  const [apartFrom, setApart] = React.useState(false);
  /** A room already on the plan that's being changed, rather than a new one drawn. */
  const [editing, setEditing] = React.useState<string | null>(null);
  const target = all.find((r) => r.id === editing);
  /** The rooms around the one being drawn or changed. */
  const rooms = React.useMemo(() => (editing ? all.filter((r) => r.id !== editing) : all), [all, editing]);
  const projectId = useProjectStore((s) => s.activeProjectId);
  const saveReshaped = useProjectStore((s) => s.saveReshaped);
  const addDrawnRoom = useProjectStore((s) => s.addDrawnRoom);
  const combineOutside = useProjectStore((s) => s.combineOutside);
  /** Corners tapped so far, going round. */
  const [points, setPoints] = React.useState<Corner[]>([]);
  /** Where the wall or room being drawn has got to. */
  const [live, setLive] = React.useState<{ corners: Corner[]; guides: Guide[]; closed?: boolean } | null>(null);
  /** The finished outline, waiting to be added. */
  const [kept, setKept] = React.useState<Corner[] | null>(null);
  /** The outline as it's being pulled about or a length is typed, before letting go. */
  const [pulled, setPulled] = React.useState<{ corners: Corner[]; guides: Guide[]; carried?: Corner } | null>(null);
  /** How far a room already there has been moved as a whole, with everything in it. */
  const [carried, setCarried] = React.useState<Corner>(STILL);
  const corners = (kept && pulled?.corners) ?? kept;
  /** The finished outline before each change, to step back through. */
  const [past, setPast] = React.useState<{ corners: Corner[]; carried: Corner }[]>([]);
  const [shape, setShape] = React.useState<DrawShape>("box");
  const [typing, setTyping] = React.useState<Typing | null>(null);
  const [name, setName] = React.useState("");
  /** Doors switched on or off by hand, by the room they open into. */
  const [doors, setDoors] = React.useState<Record<string, boolean>>({});
  const [note, setNote] = React.useState<{ text: string; bad?: boolean } | null>(null);

  const indoorThick = target?.wallThicknessCm ?? likeRoom(rooms, level)?.wallThicknessCm ?? DEFAULT_ROOM_INPUT.wallThicknessCm;
  const thick = !outdoors ? indoorThick : target ? wallRound(target) : wallFor(kind);
  const page = outdoors ? OUTDOORS : level;
  const stops = React.useMemo(() => stopsFor(rooms, page, thick), [rooms, page, thick]);
  const tol = (p: Pointer) => (p.free ? 0 : Math.min(CATCH_CM, Math.max(10, CATCH_PX / p.pxPerCm)));

  const clear = () => {
    setPoints([]);
    setLive(null);
    setKept(null);
    setPulled(null);
    setPast([]);
    setTyping(null);
    setDoors({});
    setCarried(STILL);
    setChoices(NO_CHOICES);
    setGoRound([]);
    if (editing) setName("");
    setEditing(null);
  };
  const finish = (outlineDrawn: Corner[]) => {
    setPoints([]);
    setLive(null);
    setDoors({});
    setKept(inOrder(outlineDrawn));
    setPulled(null);
    setPast([]);
    setNote(null);
  };
  /** Can the finished outline go like this? A room that already has a very short wall may keep it. */
  const sound = (c: Corner[]) => isRoomOutline(c) || (!!target && !isRoomOutline(outlineInHouse(target)) && isValidOutline(c));
  /** Change the finished outline, as one step to undo. */
  const change = (next: Corner[], to = carried) => {
    setPulled(null);
    if (!kept) return;
    if (!sound(next)) return setNote({ text: "The walls would cross or be too close together like that.", bad: true });
    setNote(null);
    setPast([...past, { corners: kept, carried }]);
    setCarried(to);
    setKept(inOrder(next));
  };
  /** The finished outline with one part of it pulled from one place to another. */
  const pull = (part: DrawPart, from: Corner, p: Pointer) => {
    const { kind, i } = partOf(part);
    const by = { x: p.at.xCm - from.xCm, z: p.at.zCm - from.zCm };
    if (kind === "corner") return pullCorner(kept!, i, by, stops, tol(p));
    if (kind === "side") return pullSide(kept!, i, by, stops, tol(p));
    const slid = slideRoom(kept!, by, stops, tol(p));
    return { ...slid, carried: { xCm: carried.xCm + slid.corners[0].xCm - kept![0].xCm, zCm: carried.zCm + slid.corners[0].zCm - kept![0].zCm } };
  };
  /** Take up a room already on the plan, to change it. */
  const edit = (room: Room) => {
    clear();
    if (locked) return setNote({ text: "Rooms are locked in place. Unlock them to change one.", bad: true });
    if (room.designs.some((d) => lockedForMe(d, currentUserId()))) return setNote({ text: `Someone has locked a design of ${room.name}, so its walls can't be changed.`, bad: true });
    setNote(null);
    setEditing(room.id);
    setName(room.name);
    setKept(outlineInHouse(room));
  };
  /** The shape dragged out from one corner to the other. */
  const dragged = (from: Corner, p: Pointer) => {
    if (shape === "corners") {
      const a = snapNextCorner([], from, stops, tol(p));
      const b = snapNextCorner([a.corner], p.at, stops, tol(p));
      return { corners: [a.corner, b.corner], guides: [...a.guides, ...b.guides], box: null };
    }
    const { box, guides } = snapBox(from, p.at, stops, tol(p));
    return { corners: shapeInBox(shape, box), guides, box };
  };
  const nextCorner = (p: Pointer) => {
    const first = points[0];
    if (points.length >= 3 && apart(p.at, first) * p.pxPerCm < CLOSE_PX) return { corner: first, guides: [], closes: true };
    return { ...snapNextCorner(points, p.at, stops, tol(p)), closes: false };
  };
  const close = () => {
    if (!isValidOutline(points, 10)) return setNote({ text: CROSSED, bad: true });
    const settled = settleOutline(points, stops, outdoors ? GARAGE_WALL_CM : thick);
    if (!isRoomOutline(settled)) return setNote({ text: CROSSED, bad: true });
    finish(settled);
  };

  /** The outline as a room, with its doors, and the rooms next to it. */
  const draft = React.useMemo(() => {
    if (!corners || !projectId) return null;
    const by = pulled?.carried ?? carried;
    const from = target && { ...target, house: { ...target.house, xCm: target.house.xCm + by.xCm, zCm: target.house.zCm + by.zCm } };
    const made = outdoors && !from ? outsideFromCorners(kind, projectId, corners, rooms, choices) : null;
    const bare = made?.room ?? (from ? (outdoors ? reshapeOutside(from, corners, rooms) : reshapeRoom(from, corners)) : roomFromCorners(projectId, "", corners, level, rooms));
    // gardens it's drawn over, as they would be going round it
    const ground = rooms.filter((r) => r.house.level === level && (outdoors || !isGarden(r)));
    // a front garden it can be part of
    const host = made && kind === "driveway" && !locked ? ground.find((g) => canCombine(g, bare) && !combineLocked([g], currentUserId())) : undefined;
    const partOf = apartFrom ? undefined : host;
    const over = overlappingRooms([...ground, bare]).filter((pair) => pair.includes(bare)).map(([a, b]) => (a === bare ? b : a)).filter((r) => r !== partOf);
    const giveWay = !outdoors || locked ? [] : over.flatMap((g) => (g.designs.some((d) => lockedForMe(d, currentUserId())) ? [] : (makeRoomIn(g, bare, rooms) ?? [])));
    const cut = giveWay.filter((g) => goRound.includes(g.id));
    const floor = ground.map((r) => cut.find((g) => g.id === r.id) ?? r);
    // a door already in the wall it's drawn against becomes its door too
    const joinedTo = (room: Room) =>
      new Set(linksBetween(reconcileSharedDoors([...floor, room], projectId, { movedRoomId: target?.id })).filter((l) => l.a === room.id || l.b === room.id).map((l) => (l.a === room.id ? l.b : l.a)));
    const already = joinedTo(bare);
    const before = target && joinedTo(target);
    const beside = isGarden(bare) ? [] : floor.filter((r) => !isGarden(r) && sharedWalls(bare, r).some((s) => s.to - s.from > 20));
    const possible = beside.filter((r) => !already.has(r.id) && doorBetween(bare, r));
    const suggested = target || outdoors || already.size ? undefined : bestNeighbour(bare, possible)?.id;
    let room = bare;
    const neighbours = beside.map((other) => {
      const on = doors[other.id] ?? other.id === suggested;
      const door = on && possible.includes(other) ? doorBetween(room, other) : null;
      if (door) room = { ...room, features: [...room.features, door] };
      return { room: other, joined: already.has(other.id), possible: possible.includes(other), door: !!door };
    });
    const overlaps = over.filter((r) => !cut.some((g) => g.id === r.id));
    // rooms it nearly touches, if it touches none
    const near = outdoors || beside.length || !floor.length ? undefined : floorConnections([...floor, bare], level).cutOff.find((c) => c.gap && [c.gap.room.id, c.gap.other.id].includes(bare.id))?.gap;
    // what changing a room's walls has upset
    const upset = target && before && {
      doors: floor.filter((r) => before.has(r.id) && !already.has(r.id)).map((r) => r.name),
      tooWide: featuresOffWalls(bare).length,
      outside: leftOutside(target, bare),
    };
    // does the garage's big door come out on a driveway?
    const drives = floor.filter(hasDrive);
    const opensOnto = bare.outside !== "garage" || !drives.length ? undefined : (drives.find((r) => already.has(r.id))?.name ?? null);
    const items = cut.reduce((n, g) => n + leftOutside(rooms.find((r) => r.id === g.id)!, g), 0);
    return { room, neighbours, overlaps, near, upset, side: made?.side, giveWay, cut, items, opensOnto, host, partOf };
  }, [corners, projectId, level, rooms, doors, target, carried, pulled, outdoors, kind, choices, goRound, apartFrom, locked]);
  /** The outline cut back to go round the rooms it runs over. */
  const fitted = React.useMemo(() => {
    const round = kept && draft?.overlaps.length ? fitAround(kept, rooms.map((r) => draft.cut.find((g) => g.id === r.id) ?? r), page, thick) : null;
    return round && keepWalls(kept!, round);
  }, [kept, draft, rooms, page, thick]);

  return {
    level,
    outdoors,
    kind,
    setKind,
    /** What it's called in a sentence. */
    noun: target ? placeNoun(target) : outdoors ? kind : "room",
    choices,
    choose: (patch: Partial<OutsideChoices>) => setChoices({ ...choices, ...patch }),
    /** Cut a garden back to go round it, or put it back as it was. */
    setGoRound: (id: string, on: boolean) => setGoRound(on ? [...goRound, id] : goRound.filter((x) => x !== id)),
    setPartOf: (on: boolean) => setApart(!on),
    /** The room being changed, as it was. */
    target,
    /** Everything round it. */
    around: rooms,
    /** Rooms on this floor that can be changed. */
    editable: rooms.filter((r) => storeyOf(r) === storey),
    locked,
    edit,
    points,
    live,
    draft,
    corners,
    /** The finished outline, leaving out any change still under the finger. */
    kept,
    /** Lines the outline being pulled has caught on. */
    pulling: pulled?.guides ?? null,
    shape,
    setShape,
    fitted,
    canStepBack: past.length > 0,
    typing,
    name,
    setName,
    note,
    clear,
    /** One corner back, or start the outline again. */
    undo: () => {
      setLive(null);
      setNote(null);
      setPulled(null);
      if (kept && past.length) {
        setKept(past[past.length - 1].corners);
        setCarried(past[past.length - 1].carried);
        setPast(past.slice(0, -1));
      } else if (kept) clear();
      else setPoints(points.slice(0, -1));
    },
    close,
    /** Dragging: a shape from corner to corner, the next wall when going corner by corner, or part of the finished outline. */
    drag: (from: Corner, p: Pointer, part?: DrawPart) => {
      if (kept) {
        if (!part) return;
        const next = pull(part, from, p);
        // stops where the walls would meet, rather than letting go of the outline
        if (sound(next.corners)) setPulled(next);
        return;
      }
      if (points.length) {
        const n = nextCorner(p);
        return setLive({ corners: [n.corner], guides: n.guides });
      }
      const d = dragged(from, p);
      setLive({ corners: d.corners, guides: d.guides, closed: !!d.box });
    },
    drop: (from: Corner, p: Pointer) => {
      if (kept) {
        if (pulled) change(pulled.corners, pulled.carried);
        return;
      }
      if (points.length) return place(p);
      const d = dragged(from, p);
      setLive(null);
      if (!d.box) {
        setNote(null);
        return apart(d.corners[0], d.corners[1]) < 10 ? undefined : setPoints(d.corners);
      }
      const least = Math.max(minSizeOf(shape), outdoors ? MIN_OUTSIDE_CM[kind] : 0);
      if (d.box.x1 - d.box.x0 < least || d.box.z1 - d.box.z0 < least) return setNote({ text: `That's too small for ${shape !== "box" ? "this shape" : outdoors ? `a ${kind}` : "a room"}. Drag out at least ${least} × ${least} cm.`, bad: true });
      finish(d.corners);
    },
    /** A tap puts a corner down, or acts on what it lands on: a measurement to type, or a + to add a corner. */
    tap: (p: Pointer, part?: DrawPart) => {
      const { kind, i } = partOf(part ?? "");
      if (!kept) {
        // well inside a room already there means that room; nearer its walls is a corner of a new one
        const on = points.length ? undefined : rooms.find((r) => storeyOf(r) === storey && wellInside(r, p.at, CATCH_PX / p.pxPerCm));
        return on ? edit(on) : place(p);
      }
      // straight away, inside the tap, or an iPhone doesn't bring up its keyboard
      if (kind === "length") return flushSync(() => setTyping({ i, from: kept }));
      if (kind === "add") change(addCorner(kept, i));
    },
    /** Show a side at the length typed so far; false when that wouldn't make a room. */
    tryLength: (cmLong: number) => {
      if (!typing) return false;
      const next = setSide(typing.from, typing.i, cmLong, stops);
      if (!sound(next)) return false;
      setPulled({ corners: next, guides: [] });
      return true;
    },
    keepLength: (cmLong: number) => {
      setTyping(null);
      if (typing) change(setSide(typing.from, typing.i, cmLong, stops));
    },
    cancelLength: () => {
      setTyping(null);
      setPulled(null);
    },
    /** While going corner by corner: give the wall just drawn an exact length. */
    setLastWall: (cmLong: number) => setPoints(setDrawnLength(points, points.length - 2, cmLong)),
    turn: () => kept && change(turned(kept)),
    mirror: () => kept && change(mirrored(kept)),
    fitRound: () => fitted && change(fitted),
    /** A mouse passing over, between corners. */
    hover: (p: Pointer) => {
      if (!points.length) return;
      const n = nextCorner(p);
      setLive({ corners: [n.corner], guides: n.guides });
    },
    letGo: () => {
      setLive(null);
      setPulled(null);
    },
    /** Give a box an exact size. The side against another room stays where it is. */
    resize: (axis: "xCm" | "zCm", size: number) => {
      if (!corners) return;
      const lo = Math.min(...corners.map((c) => c[axis]));
      const hi = Math.max(...corners.map((c) => c[axis]));
      const caught = (at: number, out: 1 | -1) => stops.some((s) => s.kind === "back" && s.axis === axis[0] && s.out === out && Math.abs(s.at - at) < 0.5);
      const keepFar = caught(hi, 1) && !caught(lo, -1);
      change(corners.map((c) => ({ ...c, [axis]: keepFar ? (c[axis] === lo ? hi - size : hi) : c[axis] === hi ? lo + size : lo })));
    },
    setDoor: (roomId: string, on: boolean) => setDoors({ ...doors, [roomId]: on }),
    add: () => {
      if (!draft) return;
      if (target) {
        const { room } = draft;
        const called = name.trim() || target.name;
        if (room !== target || called !== target.name || draft.cut.length) saveReshaped({ ...room, name: called }, draft.cut);
        clear();
        return setNote({ text: `${called} saved.` });
      }
      const called = name.trim() || freeName(outdoors ? OUTSIDE_NAMES[kind] : "New room", rooms);
      if (draft.partOf && combineOutside(draft.partOf.id, { ...draft.room, name: called })) {
        clear();
        setName("");
        return setNote({ text: `${called} added to ${draft.partOf.name}.` });
      }
      addDrawnRoom({ ...draft.room, name: called }, draft.cut);
      const joined = draft.neighbours.filter((n) => n.joined || n.door).map((n) => n.room.name);
      clear();
      setName("");
      if (outdoors) return setNote({ text: `${called} added${draft.opensOnto ? `, with its door onto ${draft.opensOnto}` : ""}.` });
      setNote({ text: `${called} added${joined.length ? `, with a door to ${joined.join(" and ")}` : ""}.` });
    },
  };

  function place(p: Pointer) {
    const n = nextCorner(p);
    setLive(null);
    if (n.closes) return close();
    setNote(null);
    const last = points[points.length - 1];
    if (last && apart(last, n.corner) < 10) return;
    setPoints([...points, n.corner]);
  }
}

export type RoomDrawing = ReturnType<typeof useRoomDrawing>;

interface Pill {
  key: number;
  at: ReturnType<typeof drawnSpot>;
  label: string;
  tone: "light" | "dark";
}

/** The measurements that fit without covering each other; the first ones win. */
function pillsThatFit(pills: Pill[], px: (n: number) => number): Pill[] {
  const half = (p: Pill) => {
    const [w, h] = [px(p.label.length * 7 + 20) / 2, px(26) / 2];
    const [c, s] = [Math.abs(Math.cos((p.at.angle * Math.PI) / 180)), Math.abs(Math.sin((p.at.angle * Math.PI) / 180))];
    return { x: w * c + h * s, z: w * s + h * c };
  };
  return pills.reduce<Pill[]>((kept, p) => {
    const a = half(p);
    const hidden = kept.some((k) => Math.abs(k.at.x - p.at.x) < a.x + half(k).x && Math.abs(k.at.z - p.at.z) < a.z + half(k).z);
    return hidden ? kept : [...kept, p];
  }, []);
}

const cm = (n: number) => `${Math.round(n * 10) / 10} cm`;

/** The room being drawn, on the plan. */
export function DrawnRoom({ drawing, pxPerCm, shown }: { drawing: RoomDrawing; pxPerCm: number; shown: PlanFrame }) {
  const px = (n: number) => n / pxPerCm;
  const { points, live, draft, corners, typing } = drawing;
  const line = points.length ? [...points, ...(live?.corners ?? [])] : (live?.corners ?? []);
  const path = line.map((p) => `${p.xCm},${p.zCm}`).join(" ");
  const closed = !points.length && !!live?.closed;
  // while a shape is dragged out, what matters is its size overall
  const measured = closed ? boxCorners(boundsOf(line)).slice(0, 3) : line;
  const pills = measured
    .slice(1)
    .map((b, i): Pill => ({ key: i, at: drawnSpot(closed ? boxCorners(boundsOf(line)) : line, measured[i], b, px), label: cm(apart(measured[i], b)), tone: live && (closed || i === measured.length - 2) ? "dark" : "light" }))
    .filter((p) => apart(measured[p.key], measured[p.key + 1]) > 1)
    // the wall being drawn matters most
    .reverse();
  return (
    <g pointerEvents="none" data-testid="drawn-room">
      {[...(live?.guides ?? []), ...(drawing.pulling ?? [])].map((g, i) => (
        <line key={i} x1={g.x ?? shown.x} x2={g.x ?? shown.x + shown.w} y1={g.z ?? shown.z} y2={g.z ?? shown.z + shown.h} stroke="#b07a3e" strokeWidth={px(1.2)} strokeDasharray={`${px(6)} ${px(5)}`} />
      ))}
      {line.length > 2 && <polygon points={path} fill="#b07a3e" fillOpacity={0.14} stroke={closed ? "#b07a3e" : "none"} strokeWidth={px(3)} />}
      {!closed && line.length > 1 && <polyline points={path} fill="none" stroke="#b07a3e" strokeWidth={px(3)} strokeLinejoin="round" />}
      {points.map((p, i) => (
        <circle key={i} cx={p.xCm} cy={p.zCm} r={px(i === 0 ? 8 : 5)} fill={i === 0 ? "#b07a3e" : "#fff"} stroke="#b07a3e" strokeWidth={px(2)} />
      ))}
      {pillsThatFit(pills, px).map(({ key, ...pill }) => <MeasurePill key={key} {...pill} px={px} />)}
      {draft && !drawing.target && (isGarden(draft.room) ? <DraftGround room={draft.room} rooms={drawing.around} px={px} clash={draft.overlaps.length > 0} /> : <DraftRoom room={draft.room} px={px} clash={draft.overlaps.length > 0} />)}
      {corners && <DraftHandles corners={corners} px={px} typing={typing?.i} />}
    </g>
  );
}

/** What can be taken hold of on the finished outline: the room, its walls, its corners, a + on each wall and the measurements. */
function DraftHandles({ corners, px, typing }: { corners: Corner[]; px: (n: number) => number; typing?: number }) {
  const n = corners.length;
  const sides = corners.map((a, i) => {
    const b = corners[(i + 1) % n];
    return { i, a, b, len: apart(a, b) };
  });
  // in a small or narrow room the walls leave some floor to take hold of
  const grip = Math.max(px(14), Math.min(px(24), Math.min(...sides.map((s) => s.len)) * 0.4));
  const inside = [...corners].reverse();
  const pills = [...sides]
    .sort((p, q) => q.len - p.len)
    // written just inside the walls, clear of the rooms around
    .map(({ i, a, b, len }): Pill => ({ key: i, at: drawnSpot(inside, a, b, px), label: cm(len), tone: "light" }))
    .filter((p) => p.key !== typing && sides[p.key].len > px((p.label.length * 7 + 16) * 0.7));
  return (
    <g pointerEvents="all" data-testid="draft-handles">
      <polygon data-draw-part="room" className="cursor-move" points={corners.map((c) => `${c.xCm},${c.zCm}`).join(" ")} fill="transparent" />
      {sides.map(({ i, a, b }) => (
        <line key={i} data-draw-part={`side:${i}`} className={Math.abs(a.xCm - b.xCm) > Math.abs(a.zCm - b.zCm) ? "cursor-ns-resize" : "cursor-ew-resize"} x1={a.xCm} y1={a.zCm} x2={b.xCm} y2={b.zCm} stroke="transparent" strokeWidth={grip} />
      ))}
      {pillsThatFit(pills, px).map(({ key, ...pill }) => (
        <g key={key} data-draw-part={`length:${key}`}>
          <MeasurePill {...pill} px={px} measure={String(key)} />
        </g>
      ))}
      {sides.map(({ i, a, b, len }) => {
        if (len < px(56)) return null;
        const [x, z] = [(a.xCm + b.xCm) / 2, (a.zCm + b.zCm) / 2];
        return (
          <g key={i} data-draw-part={`add:${i}`} className="cursor-pointer" aria-label="Add a corner here">
            <circle cx={x} cy={z} r={px(12)} fill="transparent" />
            <circle cx={x} cy={z} r={px(8)} fill="#fff" stroke="#b07a3e" strokeWidth={px(1.5)} />
            <path d={`M ${x - px(4)} ${z} h ${px(8)} M ${x} ${z - px(4)} v ${px(8)}`} stroke="#b07a3e" strokeWidth={px(1.7)} strokeLinecap="round" />
          </g>
        );
      })}
      {corners.map((c, i) => {
        // on a short wall the corners leave some of it to take hold of
        const reach = Math.max(px(8), Math.min(px(17), sides[i].len * 0.35, sides[(i - 1 + n) % n].len * 0.35));
        return (
          <g key={i} data-draw-part={`corner:${i}`} className="cursor-move">
            <circle cx={c.xCm} cy={c.zCm} r={reach} fill="transparent" />
            <circle cx={c.xCm} cy={c.zCm} r={px(6)} fill="#b07a3e" stroke="#fff" strokeWidth={px(2)} />
          </g>
        );
      })}
    </g>
  );
}

/** The box to type a wall's exact length in, over the plan where the length is written. */
export function DrawnLength({ drawing, pxPerCm, shown }: { drawing: RoomDrawing; pxPerCm: number; shown: PlanFrame }) {
  const { typing, corners: now } = drawing;
  if (!typing || !now) return null;
  const px = (n: number) => n / pxPerCm;
  const [a, b] = [now[typing.i], now[(typing.i + 1) % now.length]];
  const at = drawnSpot([...now].reverse(), a, b, px);
  const was = apart(typing.from[typing.i], typing.from[(typing.i + 1) % typing.from.length]);
  return (
    <WallLengthInput
      key={typing.i}
      left={(at.x - shown.x) * pxPerCm}
      top={(at.z - shown.z) * pxPerCm}
      initial={String(Math.round(was * 10) / 10)}
      selectAll
      name="wall"
      onLive={drawing.tryLength}
      onKeep={drawing.keepLength}
      onCancel={drawing.cancelLength}
    />
  );
}

/** The finished outline before it's added: walls, doors and measurements. */
function DraftRoom({ room, px, clash }: { room: Room; px: (n: number) => number; clash: boolean }) {
  const t = room.wallThicknessCm;
  const colour = clash ? "#b4532a" : "#b07a3e";
  const at = (ps: { x: number; z: number }[]) => ps.map((p) => `${p.x},${p.z}`).join(" ");
  const walls = wallsOf(room);
  return (
    <g transform={svgTransform(room)} data-testid="room-draft">
      <polygon points={at(outerCorners(room, t))} fill={colour} />
      <polygon points={at(outline(room))} fill="#fbf3e6" />
      {room.features.map((f) => {
        const w = walls.find((x) => x.id === f.wall)!;
        const p = (u: number) => ({ x: w.a.x + w.dir.x * u - (w.normal.x * t) / 2, z: w.a.z + w.dir.z * u - (w.normal.z * t) / 2 });
        const [a, b] = [p(f.offsetCm), p(f.offsetCm + f.widthCm)];
        return <line key={f.id} x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke="#4f8a5b" strokeWidth={Math.max(t, px(6))} />;
      })}
    </g>
  );
}

/** A drawn driveway before it's added: its ground, the house wall along it and the road past it. */
function DraftGround({ room, rooms, px, clash }: { room: Room; rooms: Room[]; px: (n: number) => number; clash: boolean }) {
  return (
    <g transform={svgTransform(room)} data-testid="room-draft">
      {room.street && <StreetPlan room={room} rooms={[...rooms, room]} beyond={PLAN_BEYOND_CM} />}
      <polygon points={outline(room).map((p) => `${p.x},${p.z}`).join(" ")} fill={floorMaterial(room.floorMaterial).swatch} stroke={clash ? "#b4532a" : "#b07a3e"} strokeWidth={px(3)} />
      {wallsOf(room).map((w) => {
        const b = boundaryOf(room, w.id);
        return b.style === "house" && <line key={w.id} x1={w.a.x} y1={w.a.z} x2={w.b.x} y2={w.b.z} stroke="#5b524a" strokeWidth={Math.max(boundaryThickness(b) / 2, px(5))} />;
      })}
    </g>
  );
}

/** The shapes to drag out, each with a small outline of itself. */
function ShapePicker({ drawing }: { drawing: RoomDrawing }) {
  return (
    <div className="mb-2 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={`Shape of the ${drawing.noun}`} data-testid="draw-shapes">
      {DRAW_SHAPES.filter((s) => !drawing.outdoors || s.id !== "bay").map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={drawing.shape === id}
          onClick={() => drawing.setShape(id)}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border border-line px-1 py-1.5 text-center text-[11.5px] leading-tight text-ink-soft hover:border-line-strong aria-checked:border-ink aria-checked:text-ink aria-checked:ring-1 aria-checked:ring-ink"
        >
          <svg viewBox="-8 -8 116 86" className="h-6 w-8" aria-hidden>
            {id === "corners" ? (
              <>
                <polyline points="8,62 8,22 50,6 92,30 70,62" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeDasharray="11 8" />
                <circle cx="8" cy="62" r="8" fill="currentColor" />
              </>
            ) : (
              <polygon points={shapeInBox(id, { x0: 0, z0: 0, x1: 100, z1: 70 }).map((c) => `${c.xCm},${c.zCm}`).join(" ")} fill="currentColor" fillOpacity={0.12} stroke="currentColor" strokeWidth="6" strokeLinejoin="round" />
            )}
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Beside the plan (under it on a phone): what to do next, then the drawn room's name, size and doors. */
export function DrawPanel({ drawing, rooms, onDone }: { drawing: RoomDrawing; rooms: Room[]; onDone: () => void }) {
  const { points, draft, corners, level, note } = drawing;
  const { clear, undo } = drawing;
  const busy = !!corners || points.length > 0;
  // on a phone the plan gets what the panel leaves, so a warning coming up mid-drag would move the plan under the finger
  const box = React.useRef<HTMLDivElement>(null);
  const height = React.useRef(0);
  React.useLayoutEffect(() => {
    const el = box.current!;
    el.style.height = drawing.pulling ? `${height.current}px` : "";
    if (!drawing.pulling) height.current = el.getBoundingClientRect().height;
  });
  // Escape backs out a step at a time; other keys here would switch the view and lose the drawing
  const onKey = React.useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el?.tagName === "INPUT") return;
    if (busy && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.stopPropagation();
      if (points.length || drawing.canStepBack) undo();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      if (busy) clear();
      else onDone();
    } else if (points.length && (e.key === "Backspace" || e.key === "Delete")) {
      e.stopPropagation();
      undo();
    } else if (/^[0-9f]$/i.test(e.key)) e.stopPropagation();
  });
  React.useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, []);

  return (
    <div ref={box} className="z-10 max-h-[55%] w-full shrink-0 overflow-y-auto border-t border-line bg-surface p-3 sm:max-h-none sm:w-[300px] sm:border-r sm:border-t-0 sm:p-4" data-testid="draw-panel">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">{draft ? (drawing.target ? `Change ${drawing.target.name}` : `New ${drawing.noun}`) : drawing.outdoors ? "Draw outside" : `Draw on the ${levelName(level).toLowerCase()}`}</h2>
        {!draft && (
          <Button size="sm" variant={busy ? "secondary" : "primary"} onClick={onDone}>
            <Check className="h-3.5 w-3.5" /> Done
          </Button>
        )}
      </div>
      {note && (
        <p role="status" className={note.bad ? "mb-2 text-[12.5px] text-danger" : "mb-2 text-[12.5px] font-medium text-[#3f7a4b]"}>
          {note.text}
        </p>
      )}
      {draft && corners ? (
        <DraftForm key={drawing.target?.id ?? "new"} drawing={drawing} draft={draft} corners={corners} rooms={rooms} />
      ) : points.length ? (
        <>
          <p className="text-[12.5px] leading-snug text-ink-soft">Tap each corner in turn, then tap the first one to close the {drawing.noun}.</p>
          {points.length > 1 && (
            <div className="mt-2 max-w-40">
              <NumberField label="Last wall" value={Math.round(apart(points[points.length - 2], points[points.length - 1]) * 10) / 10} min={MIN_WALL_CM} max={MAX_WALL_CM} onCommit={drawing.setLastWall} />
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Button size="sm" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" /> Undo corner
            </Button>
            <Button size="sm" variant="primary" className="ml-auto" disabled={points.length < 3} onClick={drawing.close}>
              <Check className="h-3.5 w-3.5" /> Close the {drawing.noun}
            </Button>
          </div>
        </>
      ) : (
        <>
          {drawing.outdoors && (
            <div className="mb-2">
              <Segmented<OutsideKind> ariaLabel="What to draw" value={drawing.kind} onChange={drawing.setKind} options={[{ value: "driveway", label: "Driveway" }, { value: "garage", label: "Garage" }]} />
            </div>
          )}
          <ShapePicker drawing={drawing} />
          <p className="text-[12.5px] leading-snug text-ink-soft">
            {drawing.shape === "corners" ? (
              <>
                <b className="font-semibold text-ink">Tap</b> each corner of the {drawing.noun} in turn. Sides can go at any angle.
              </>
            ) : (
              <>
                <b className="font-semibold text-ink">Drag</b> from one corner of the {drawing.noun} to the opposite one. You can pull its sides about before you add it.
              </>
            )}{" "}
            {drawing.outdoors ? "Its sides catch on the house and what's round it." : "Walls catch on the rooms next to them."}
            <span className="pointer-fine:hidden"> Use two fingers to zoom and move around.</span>
          </p>
          <EditPicker drawing={drawing} projectId={rooms[0]?.projectId} />
        </>
      )}
    </div>
  );
}

/** The rooms already on this floor, to change one. */
function EditPicker({ drawing, projectId }: { drawing: RoomDrawing; projectId?: string }) {
  const setHouseLocked = useProjectStore((s) => s.setHouseLocked);
  if (!drawing.editable.length) return null;
  return (
    <div className="mt-3 border-t border-line pt-2.5" data-testid="edit-rooms">
      <p className="text-[12.5px] font-semibold text-ink">{drawing.outdoors ? "Change what's there" : "Change a room"}</p>
      {drawing.locked ? (
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-[12px] text-ink-soft">{drawing.outdoors ? "Everything is" : "Rooms are"} locked in place.</p>
          <Button size="sm" onClick={() => projectId && setHouseLocked(projectId, false)}>
            <Unlock className="h-3.5 w-3.5" /> Unlock
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-1.5 text-[12px] text-ink-soft">Tap it on the plan, or here.</p>
          <div className="flex gap-1 overflow-x-auto pb-0.5 sm:flex-wrap">
            {drawing.editable.map((r) => (
              <button key={r.id} type="button" onClick={() => drawing.edit(r)} className="min-h-7 shrink-0 rounded-full border border-line px-2.5 text-[12px] text-ink-soft hover:border-line-strong">
                {r.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** What changing a room has upset, so nothing is lost without a word. */
function Upset({ upset, name }: { upset: { doors: string[]; tooWide: number; outside: number }; name: string }) {
  const lines = [
    upset.doors.length > 0 && `The door to ${upset.doors.join(" and ")} no longer lines up, so the rooms won't be joined there.`,
    upset.tooWide > 0 && `${upset.tooWide === 1 ? "A door, window or fitting is" : `${upset.tooWide} doors, windows or fittings are`} too wide for the wall now.`,
    upset.outside > 0 && `${upset.outside === 1 ? "1 piece of furniture is" : `${upset.outside} pieces of furniture are`} outside ${name} now.`,
  ].filter((l) => l !== false);
  if (!lines.length) return null;
  return (
    <ul className="space-y-1" data-testid="reshape-upset">
      {lines.map((l) => (
        <li key={l} className="flex gap-1.5 text-[12.5px] text-[#8a5a1f]">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {l}
        </li>
      ))}
    </ul>
  );
}

/** Which way a drawn garage's door faces or where a driveway's road is, and what gives way to it. */
function OutsideFields({ drawing, draft }: { drawing: RoomDrawing; draft: NonNullable<RoomDrawing["draft"]> }) {
  const { room, side, cut, items, opensOnto, host, partOf } = draft;
  const garage = room.outside === "garage";
  const sides = sidesOf(room);
  return (
    <div className="space-y-2.5" data-testid="outside-fields">
      {host && <Switch label={`Part of ${host.name}`} description={partOf ? "One place, with the driveway laid in it" : "A place of its own"} checked={!!partOf} onChange={drawing.setPartOf} />}
      {!drawing.target && !garage && <Switch label="Road and pavement" checked={drawing.choices.street} onChange={(street) => drawing.choose({ street })} />}
      {side && (garage || drawing.choices.street) && (
        <div>
          <p className="mb-1.5 text-[12px] text-ink-soft">{garage ? "Side its door is on" : "Side the road is on"}</p>
          <Segmented<WallSide> ariaLabel={garage ? "Side its door is on" : "Side the road is on"} value={side} onChange={(s) => drawing.choose({ side: s })} options={SIDES.filter((s) => sides.includes(s.value))} />
        </div>
      )}
      {opensOnto !== undefined && (
        <p className={opensOnto ? "text-[12.5px] text-[#3f7a4b]" : "text-[12.5px] text-ink-soft"} data-testid="opens-onto">
          {opensOnto ? `Its door opens onto ${opensOnto}.` : "Its door doesn't open onto the driveway."}
        </p>
      )}
      {cut.map((g) => (
        <div key={g.id} className="flex items-center justify-between gap-2" data-testid="goes-round">
          <p className="text-[12.5px] text-ink-soft">{g.name} goes round it.</p>
          <Button type="button" size="sm" onClick={() => drawing.setGoRound(g.id, false)}>
            Put it back
          </Button>
        </div>
      ))}
      {items > 0 && (
        <p className="flex gap-1.5 text-[12.5px] text-[#8a5a1f]">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {items === 1 ? "1 thing" : `${items} things`} in {cut.map((g) => g.name).join(" and ")} will be outside its edge.
        </p>
      )}
    </div>
  );
}

function DraftForm({ drawing, draft, corners, rooms }: { drawing: RoomDrawing; draft: NonNullable<RoomDrawing["draft"]>; corners: Corner[]; rooms: Room[] }) {
  const { room, neighbours, overlaps, near, upset, giveWay } = draft;
  const { target } = drawing;
  const size = boundsOf(corners);
  const names = drawing.outdoors ? [] : namesFor(drawing.level).map((n) => freeName(n, rooms));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        drawing.add();
      }}
    >
      <div>
        <FieldLabel htmlFor="drawn-name">{drawing.outdoors ? "Name" : "Room name"}</FieldLabel>
        {/* 16px on a phone, or an iPhone zooms the page in on the box */}
        <TextInput id="drawn-name" value={drawing.name} onChange={(e) => drawing.setName(e.target.value)} placeholder={drawing.outdoors ? freeName(OUTSIDE_NAMES[drawing.kind], rooms) : "e.g. Bedroom"} autoComplete="off" className="text-[16px] sm:text-[13px]" />
        {names.length > 0 && !target && <div className="mt-1.5 flex gap-1 overflow-x-auto pb-0.5 sm:flex-wrap" role="group" aria-label="Common names">
          {names.map((n) => (
            <button key={n} type="button" aria-pressed={drawing.name === n} onClick={() => drawing.setName(n)} className="min-h-7 shrink-0 rounded-full border border-line px-2.5 text-[12px] text-ink-soft hover:border-line-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas">
              {n}
            </button>
          ))}
        </div>}
      </div>
      {isBox(corners) ? (
        // Enter in a size keeps that size; it doesn't add the room yet
        <div className="grid grid-cols-2 gap-2" onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}>
          <NumberField label="Across" value={Math.round((size.x1 - size.x0) * 10) / 10} {...ROOM_LIMITS.lengthCm} onCommit={(v) => drawing.resize("xCm", v)} />
          <NumberField label="Down" value={Math.round((size.z1 - size.z0) * 10) / 10} {...ROOM_LIMITS.widthCm} onCommit={(v) => drawing.resize("zCm", v)} />
        </div>
      ) : (
        <p className="text-[12px] text-muted" data-testid="draft-size">
          {Math.round(size.x1 - size.x0)} × {Math.round(size.z1 - size.z0)} cm overall, {Math.round(areaCm2(room) / 1000) / 10} m²
        </p>
      )}
      <div className="space-y-1.5">
        <p className="text-[12px] leading-snug text-ink-soft">
          Drag a {drawing.outdoors ? "side" : "wall"}, a corner or the whole {drawing.noun} to move it. Tap <b className="font-semibold text-ink">+</b> to add a corner, or a measurement to type it.
          <span className="pointer-fine:hidden"> Zoom in to see them all.</span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {!isBox(corners) && !target && (
            <>
              <Button type="button" size="sm" onClick={drawing.turn}>
                <RotateCw className="h-3.5 w-3.5" /> Turn
              </Button>
              <Button type="button" size="sm" onClick={drawing.mirror}>
                <FlipVertical2 className="h-3.5 w-3.5" /> Mirror
              </Button>
            </>
          )}
          {drawing.canStepBack && (
            <Button type="button" size="sm" onClick={drawing.undo}>
              <Undo2 className="h-3.5 w-3.5" /> Undo
            </Button>
          )}
        </div>
      </div>
      {drawing.outdoors && <OutsideFields drawing={drawing} draft={draft} />}
      {upset && <Upset upset={upset} name={room.name} />}
      {overlaps.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex gap-1.5 text-[12.5px] text-danger">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Overlaps {overlaps.map((r) => r.name).join(" and ")}.{drawing.fitted ? "" : target ? " Pull its sides clear." : " Pull its sides clear, or draw it again."}
          </p>
          {giveWay.filter((g) => overlaps.some((r) => r.id === g.id)).map((g) => (
            <Button key={g.id} type="button" size="sm" variant="primary" onClick={() => drawing.setGoRound(g.id, true)}>
              Cut it out of {g.name}
            </Button>
          ))}
          {drawing.fitted && (
            <Button type="button" size="sm" variant={giveWay.length ? "secondary" : "primary"} onClick={drawing.fitRound}>
              Fit it round {overlaps.map((r) => r.name).join(" and ")}
            </Button>
          )}
        </div>
      )}
      {neighbours.length > 0 ? (
        <div className="space-y-1.5" data-testid="draft-doors">
          <p className="text-[11.5px] font-medium text-ink-soft">Next to</p>
          {neighbours.map((n) => (
            n.possible && !n.joined ? (
              <Switch key={n.room.id} checked={n.door} onChange={(on) => drawing.setDoor(n.room.id, on)} label={`Door to ${n.room.name}`} />
            ) : (
              <div key={n.room.id} className="flex min-h-7 items-center justify-between gap-2 text-[13px] text-ink">
                <span className="min-w-0 truncate">{n.room.name}</span>
                {n.joined ? (
                  <span className="flex shrink-0 items-center gap-1 text-[12px] text-[#3f7a4b]">
                    <DoorOpen className="h-3.5 w-3.5" /> {target ? "Joined by a door" : "Uses its door"}
                  </span>
                ) : (
                  <span className="shrink-0 text-[12px] text-muted">No space for a door</span>
                )}
              </div>
            )
          ))}
        </div>
      ) : (
        !drawing.outdoors && !overlaps.length && rooms.some((r) => !isGarden(r) && r.house.level === drawing.level) && (
          <p className="text-[12.5px] text-ink-soft" data-testid="draft-apart">
            {near ? `Not touching another room. ${near.room.id === room.id ? near.other.name : near.room.name} is ${near.cm} cm away.` : "Not touching another room yet."}
          </p>
        )
      )}
      <div className="flex items-center gap-1.5">
        <Button type="button" size="sm" variant="ghost" onClick={drawing.clear}>
          {target ? <X className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />} {target ? "Cancel" : "Draw again"}
        </Button>
        <Button type="submit" size="sm" variant="primary" className="ml-auto">
          {target ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} {target ? "Save changes" : `Add this ${drawing.noun}`}
        </Button>
      </div>
    </form>
  );
}
