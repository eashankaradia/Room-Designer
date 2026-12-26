"use client";

import * as React from "react";
import { Check, DoorOpen, Plus, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { Button, FieldLabel, NumberField, Switch, TextInput } from "@/components/ui";
import { bestNeighbour, doorBetween, floorConnections, linksBetween, sharedWalls } from "@/lib/connections";
import { boxCorners, freeName, likeRoom, MIN_ROOM_CM, namesFor, roomFromCorners, settleOutline, snapBox, snapNextCorner, stopsFor, type Corner, type Guide } from "@/lib/drawRoom";
import { DEFAULT_ROOM_INPUT, ROOM_LIMITS } from "@/lib/defaults";
import { isGarden } from "@/lib/garden/boundaries";
import { areaCm2, isValidOutline, outerCorners, outline, wallsOf } from "@/lib/geometry/shape";
import { levelName, overlappingRooms, svgTransform } from "@/lib/house";
import { reconcileSharedDoors } from "@/lib/sharedDoors";
import { useProjectStore } from "@/lib/store/projectStore";
import type { PlanFrame } from "@/lib/planView";
import type { Room } from "@/lib/types";
import { drawnSpot } from "../plan/ShapeEditor";
import { MeasurePill } from "../plan/WallMeasure";

/** Walls catch from this far away on screen, but never from further than this on the plan. */
const CATCH_PX = 14;
const CATCH_CM = 40;
/** How close to the first corner (px) a tap closes the room. */
const CLOSE_PX = 22;

const apart = (a: Corner, b: Corner) => Math.hypot(a.xCm - b.xCm, a.zCm - b.zCm);
const isBox = (c: Corner[]) => c.length === 4 && new Set(c.map((p) => p.xCm)).size === 2 && new Set(c.map((p) => p.zCm)).size === 2;

/** What the finger or mouse is saying: a point on the plan, the plan's scale, and whether to leave walls exactly where drawn. */
interface Pointer {
  at: Corner;
  pxPerCm: number;
  free: boolean;
}

/** Everything about the room being drawn on one floor of the plan. */
export function useRoomDrawing(rooms: Room[], level: number) {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const addDrawnRoom = useProjectStore((s) => s.addDrawnRoom);
  /** Corners tapped so far, going round. */
  const [points, setPoints] = React.useState<Corner[]>([]);
  /** Where the wall or box being drawn has got to. */
  const [live, setLive] = React.useState<{ corners: Corner[]; guides: Guide[] } | null>(null);
  /** The finished outline, waiting to be added. */
  const [corners, setCorners] = React.useState<Corner[] | null>(null);
  const [name, setName] = React.useState("");
  /** Doors switched on or off by hand, by the room they open into. */
  const [doors, setDoors] = React.useState<Record<string, boolean>>({});
  const [note, setNote] = React.useState<{ text: string; bad?: boolean } | null>(null);

  const thick = likeRoom(rooms, level)?.wallThicknessCm ?? DEFAULT_ROOM_INPUT.wallThicknessCm;
  const stops = React.useMemo(() => stopsFor(rooms, level, thick), [rooms, level, thick]);
  const tol = (p: Pointer) => (p.free ? 0 : Math.min(CATCH_CM, Math.max(10, CATCH_PX / p.pxPerCm)));

  const clear = () => {
    setPoints([]);
    setLive(null);
    setCorners(null);
    setDoors({});
  };
  const finish = (outlineDrawn: Corner[]) => {
    setPoints([]);
    setLive(null);
    setDoors({});
    setCorners(outlineDrawn);
    setNote(null);
  };
  const nextCorner = (p: Pointer) => {
    const first = points[0];
    if (points.length >= 3 && apart(p.at, first) * p.pxPerCm < CLOSE_PX) return { corner: first, guides: [], closes: true };
    return { ...snapNextCorner(points, p.at, stops, tol(p)), closes: false };
  };
  const close = () => {
    if (!isValidOutline(points, 10)) return setNote({ text: "Those walls cross or are too short. Undo a corner and try again.", bad: true });
    finish(settleOutline(points, stops, thick));
  };

  /** The outline as a room, with its doors, and the rooms next to it. */
  const draft = React.useMemo(() => {
    if (!corners || !projectId) return null;
    const bare = roomFromCorners(projectId, "", corners, level, rooms);
    const floor = rooms.filter((r) => !isGarden(r) && r.house.level === level);
    // a door already in the wall it's drawn against becomes its door too
    const already = new Set(linksBetween(reconcileSharedDoors([...floor, bare], projectId)).filter((l) => l.a === bare.id || l.b === bare.id).map((l) => (l.a === bare.id ? l.b : l.a)));
    const beside = floor.filter((r) => sharedWalls(bare, r).some((s) => s.to - s.from > 20));
    const possible = beside.filter((r) => !already.has(r.id) && doorBetween(bare, r));
    const suggested = already.size ? undefined : bestNeighbour(bare, possible)?.id;
    let room = bare;
    const neighbours = beside.map((other) => {
      const on = doors[other.id] ?? other.id === suggested;
      const door = on && possible.includes(other) ? doorBetween(room, other) : null;
      if (door) room = { ...room, features: [...room.features, door] };
      return { room: other, joined: already.has(other.id), possible: possible.includes(other), door: !!door };
    });
    const overlaps = overlappingRooms([...floor, bare]).filter((pair) => pair.includes(bare)).map(([a, b]) => (a === bare ? b : a));
    // rooms it nearly touches, if it touches none
    const near = beside.length || !floor.length ? undefined : floorConnections([...floor, bare], level).cutOff.find((c) => c.gap && [c.gap.room.id, c.gap.other.id].includes(bare.id))?.gap;
    return { room, neighbours, overlaps, near };
  }, [corners, projectId, level, rooms, doors]);

  return {
    level,
    points,
    live,
    draft,
    corners,
    name,
    setName,
    note,
    clear,
    /** One corner back, or start the outline again. */
    undo: () => {
      setLive(null);
      setNote(null);
      if (corners) clear();
      else setPoints(points.slice(0, -1));
    },
    close,
    /** Dragging: a box from corner to corner, or the next wall when going corner by corner. */
    drag: (from: Corner, p: Pointer) => {
      if (points.length) {
        const n = nextCorner(p);
        return setLive({ corners: [n.corner], guides: n.guides });
      }
      if (corners) clear();
      const { box, guides } = snapBox(from, p.at, stops, tol(p));
      setLive({ corners: boxCorners(box), guides });
    },
    drop: (from: Corner, p: Pointer) => {
      if (points.length) return place(p);
      const { box } = snapBox(from, p.at, stops, tol(p));
      if (box.x1 - box.x0 < MIN_ROOM_CM || box.z1 - box.z0 < MIN_ROOM_CM) {
        setLive(null);
        return setNote({ text: `That's too small for a room. Drag out at least ${MIN_ROOM_CM} × ${MIN_ROOM_CM} cm.`, bad: true });
      }
      finish(boxCorners(box));
    },
    /** A tap puts a corner down; a finished outline is left alone, so a stray tap can't lose it. */
    tap: (p: Pointer) => void (corners || place(p)),
    /** A mouse passing over, between corners. */
    hover: (p: Pointer) => {
      if (!points.length) return;
      const n = nextCorner(p);
      setLive({ corners: [n.corner], guides: n.guides });
    },
    letGo: () => setLive(null),
    /** Give a box an exact size. The side against another room stays where it is. */
    resize: (axis: "xCm" | "zCm", size: number) => {
      if (!corners) return;
      const lo = Math.min(...corners.map((c) => c[axis]));
      const hi = Math.max(...corners.map((c) => c[axis]));
      const caught = (at: number, out: 1 | -1) => stops.some((s) => s.kind === "back" && s.axis === axis[0] && s.out === out && Math.abs(s.at - at) < 0.5);
      const keepFar = caught(hi, 1) && !caught(lo, -1);
      setCorners(corners.map((c) => ({ ...c, [axis]: keepFar ? (c[axis] === lo ? hi - size : hi) : c[axis] === hi ? lo + size : lo })));
    },
    setDoor: (roomId: string, on: boolean) => setDoors({ ...doors, [roomId]: on }),
    add: () => {
      if (!draft) return;
      const called = name.trim() || freeName("New room", rooms);
      addDrawnRoom({ ...draft.room, name: called });
      const joined = draft.neighbours.filter((n) => n.joined || n.door).map((n) => n.room.name);
      clear();
      setName("");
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
  const { points, live, draft } = drawing;
  const line = points.length ? [...points, ...(live?.corners ?? [])] : (live?.corners ?? []);
  const path = line.map((p) => `${p.xCm},${p.zCm}`).join(" ");
  const box = !points.length && line.length === 4;
  const walls = line.slice(1, box ? 3 : undefined);
  const pills = walls
    .map((b, i): Pill => ({ key: i, at: drawnSpot(line, line[i], b, px), label: cm(apart(line[i], b)), tone: live && (box || i === walls.length - 1) ? "dark" : "light" }))
    .filter((_, i) => apart(line[i], line[i + 1]) > 1)
    // the wall being drawn matters most
    .reverse();
  return (
    <g pointerEvents="none" data-testid="drawn-room">
      {live?.guides.map((g, i) => (
        <line key={i} x1={g.x ?? shown.x} x2={g.x ?? shown.x + shown.w} y1={g.z ?? shown.z} y2={g.z ?? shown.z + shown.h} stroke="#b07a3e" strokeWidth={px(1.2)} strokeDasharray={`${px(6)} ${px(5)}`} />
      ))}
      {line.length > 2 && <polygon points={path} fill="#b07a3e" fillOpacity={0.14} stroke={box ? "#b07a3e" : "none"} strokeWidth={px(3)} />}
      {!box && line.length > 1 && <polyline points={path} fill="none" stroke="#b07a3e" strokeWidth={px(3)} strokeLinejoin="round" />}
      {points.map((p, i) => (
        <circle key={i} cx={p.xCm} cy={p.zCm} r={px(i === 0 ? 8 : 5)} fill={i === 0 ? "#b07a3e" : "#fff"} stroke="#b07a3e" strokeWidth={px(2)} />
      ))}
      {pillsThatFit(pills, px).map(({ key, ...pill }) => <MeasurePill key={key} {...pill} px={px} />)}
      {draft && <DraftRoom room={draft.room} px={px} clash={draft.overlaps.length > 0} />}
    </g>
  );
}

/** The finished outline before it's added: walls, doors and measurements. */
function DraftRoom({ room, px, clash }: { room: Room; px: (n: number) => number; clash: boolean }) {
  const t = room.wallThicknessCm;
  const colour = clash ? "#b4532a" : "#b07a3e";
  const at = (ps: { x: number; z: number }[]) => ps.map((p) => `${p.x},${p.z}`).join(" ");
  const walls = wallsOf(room);
  const measured = room.shape ? walls : walls.slice(0, 2);
  const here = outline(room).map((p) => ({ xCm: p.x, zCm: p.z }));
  // written just inside the walls, clear of the rooms around
  const pills = measured
    .map((w): Pill => ({ key: w.index, at: drawnSpot([...here].reverse(), here[w.index], here[(w.index + 1) % here.length], px), label: cm(w.length), tone: "light" }))
    .filter((p) => walls[p.key].length > px(p.label.length * 7 + 20));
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
      {pillsThatFit(pills, px).map(({ key, ...pill }) => <MeasurePill key={key} {...pill} px={px} />)}
    </g>
  );
}

/** Beside the plan (under it on a phone): what to do next, then the drawn room's name, size and doors. */
export function DrawPanel({ drawing, rooms, onDone }: { drawing: RoomDrawing; rooms: Room[]; onDone: () => void }) {
  const { points, draft, corners, level, note } = drawing;
  const { clear, undo } = drawing;
  const busy = !!corners || points.length > 0;
  // Escape backs out a step at a time; other keys here would switch the view and lose the drawing
  const onKey = React.useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el?.tagName === "INPUT" || e.metaKey || e.ctrlKey || e.altKey) return;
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
    <div className="z-10 max-h-[55%] w-full shrink-0 overflow-y-auto border-t border-line bg-surface p-3 sm:max-h-none sm:w-[300px] sm:border-r sm:border-t-0 sm:p-4" data-testid="draw-panel">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">{draft ? "New room" : `Draw on the ${levelName(level).toLowerCase()}`}</h2>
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
        <DraftForm key={draft.room.house.level} drawing={drawing} draft={draft} corners={corners} rooms={rooms} />
      ) : points.length ? (
        <>
          <p className="text-[12.5px] leading-snug text-ink-soft">Tap each corner in turn, then tap the first one to close the room.</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Button size="sm" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" /> Undo corner
            </Button>
            <Button size="sm" variant="primary" className="ml-auto" disabled={points.length < 3} onClick={drawing.close}>
              <Check className="h-3.5 w-3.5" /> Close the room
            </Button>
          </div>
        </>
      ) : (
        <p className="text-[12.5px] leading-snug text-ink-soft">
          <b className="font-semibold text-ink">Drag</b> from one corner of the room to the opposite one. For an L-shape or anything else, <b className="font-semibold text-ink">tap</b> each corner instead. Walls catch on the rooms next to them.
          <span className="pointer-fine:hidden"> Use two fingers to zoom and move around.</span>
        </p>
      )}
    </div>
  );
}

function DraftForm({ drawing, draft, corners, rooms }: { drawing: RoomDrawing; draft: NonNullable<RoomDrawing["draft"]>; corners: Corner[]; rooms: Room[] }) {
  const { room, neighbours, overlaps, near } = draft;
  const names = namesFor(drawing.level).map((n) => freeName(n, rooms));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        drawing.add();
      }}
    >
      <div>
        <FieldLabel htmlFor="drawn-name">Room name</FieldLabel>
        {/* 16px on a phone, or an iPhone zooms the page in on the box */}
        <TextInput id="drawn-name" value={drawing.name} onChange={(e) => drawing.setName(e.target.value)} placeholder="e.g. Bedroom" autoComplete="off" className="text-[16px] sm:text-[13px]" />
        <div className="mt-1.5 flex gap-1 overflow-x-auto pb-0.5 sm:flex-wrap" role="group" aria-label="Common names">
          {names.map((n) => (
            <button key={n} type="button" aria-pressed={drawing.name === n} onClick={() => drawing.setName(n)} className="min-h-7 shrink-0 rounded-full border border-line px-2.5 text-[12px] text-ink-soft hover:border-line-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas">
              {n}
            </button>
          ))}
        </div>
      </div>
      {isBox(corners) ? (
        // Enter in a size keeps that size; it doesn't add the room yet
        <div className="grid grid-cols-2 gap-2" onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}>
          <NumberField label="Across" value={room.lengthCm} {...ROOM_LIMITS.lengthCm} onCommit={(v) => drawing.resize("xCm", v)} />
          <NumberField label="Down" value={room.widthCm} {...ROOM_LIMITS.widthCm} onCommit={(v) => drawing.resize("zCm", v)} />
        </div>
      ) : (
        <p className="text-[12px] text-muted">{Math.round(areaCm2(room) / 1000) / 10} m². Once it&rsquo;s added, open it to change the exact length of any wall.</p>
      )}
      {overlaps.length > 0 && (
        <p className="flex gap-1.5 text-[12.5px] text-danger">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Overlaps {overlaps.map((r) => r.name).join(" and ")}. Change its size, or draw it again.
        </p>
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
                    <DoorOpen className="h-3.5 w-3.5" /> Uses its door
                  </span>
                ) : (
                  <span className="shrink-0 text-[12px] text-muted">No space for a door</span>
                )}
              </div>
            )
          ))}
        </div>
      ) : (
        rooms.some((r) => !isGarden(r) && r.house.level === drawing.level) && (
          <p className="text-[12.5px] text-ink-soft" data-testid="draft-apart">
            {near ? `Not touching another room. ${near.room.id === room.id ? near.other.name : near.room.name} is ${near.cm} cm away.` : "Not touching another room yet."}
          </p>
        )
      )}
      <div className="flex items-center gap-1.5">
        <Button type="button" size="sm" variant="ghost" onClick={drawing.clear}>
          <Trash2 className="h-3.5 w-3.5" /> Draw again
        </Button>
        <Button type="submit" size="sm" variant="primary" className="ml-auto">
          <Plus className="h-3.5 w-3.5" /> Add this room
        </Button>
      </div>
    </form>
  );
}
