"use client";

import * as React from "react";
import { cx, FieldLabel, Segmented, Select, Subsection, Switch, TextInput } from "@/components/ui";
import { BELLS, bellSideOf, cleanNumber, clearOf, DOOR_GLAZINGS, DOOR_HANDLES, DOOR_LOCKS, DOORBELLS, facesOutdoors, HANDLE_CM, KEYPAD, KICK_CM, KNOCKERS, leafHoles, LETTERS, numberOf, onLeaf, onWall, POST_BOX, POSTS, READY_DOORS, type FittingName, type LeafOf } from "@/lib/doorFittings";
import { FITTINGS } from "@/lib/joineryChoices";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { muntinCm } from "@/lib/realisticLight";
import type { DoorFeature, DoorFittings, DoorHandleKind, Room } from "@/lib/types";

/* Choices for a door's glass, handle and what is on and beside it, the same from inside the room and from outside the house. */

interface Props {
  f: DoorFeature;
  locked?: boolean;
  set: (patch: Partial<DoorFeature>) => void;
}

const [W, H] = [82, 202];

/** A door drawn small, as seen from outdoors, with its handle on the right. */
function DoorPicture({ look, color, metal, fittings = {}, className }: { look: Pick<LeafOf, "design" | "glazing" | "handle">; color: string; metal?: string; fittings?: DoorFittings; className?: string }) {
  const { wide, holes } = leafHoles(look.design, look.glazing, W, H);
  const { at } = onLeaf({ ...look, width: W, height: H }, fittings);
  const bar = muntinCm(wide);
  const made = metal ?? "#c6c2ba";
  const [cx0, edge] = [W / 2, W - 6];
  const line = "rgba(0,0,0,0.35)";
  return (
    <svg aria-hidden viewBox={fittings.bell || fittings.post === "box" ? `-34 -3 ${W + 54} ${H + 5}` : `-3 -3 ${W + 6} ${H + 5}`} className={className}>
      <rect x={0} y={0} width={W} height={H} fill={color} stroke={line} strokeWidth={2} />
      {look.design === "boarded" && [1, 2, 3, 4, 5, 6].map((i) => <line key={i} x1={(W * i) / 7} x2={(W * i) / 7} y1={0} y2={H} stroke={line} strokeWidth={1.2} />)}
      {holes.flatMap((h, n) => {
        const across = h.across ?? 1;
        const w = (wide - bar * (across - 1)) / across;
        return Array.from({ length: across }, (_, i) => <rect key={`${n}/${i}`} x={(W - wide) / 2 + i * (w + bar)} y={H - h.y1} width={w} height={h.y1 - h.y0} fill={h.glass ? "#dfe9ec" : "rgba(255,255,255,0.08)"} stroke={line} strokeWidth={2} />);
      })}
      {at.kickPlate !== undefined && <rect x={3} y={H - at.kickPlate - KICK_CM} width={W - 6} height={KICK_CM} fill={made} />}
      {at.post && (at.post.upright ? <rect x={edge - 3.5} y={H - at.post.y - LETTERS.long / 2} width={7} height={LETTERS.long} fill={made} stroke={line} /> : <rect x={cx0 - LETTERS.long / 2} y={H - at.post.y - LETTERS.high / 2} width={LETTERS.long} height={LETTERS.high} fill={made} stroke={line} />)}
      {at.peephole !== undefined && <circle cx={cx0} cy={H - at.peephole} r={2.4} fill="#191b1e" stroke={made} strokeWidth={1.4} />}
      {at.knocker !== undefined && <ellipse cx={cx0} cy={H - at.knocker} rx={3.4} ry={6.5} fill="none" stroke={made} strokeWidth={2.4} />}
      {at.lock !== undefined && (fittings.lock === "keypad" ? <rect x={edge - 3.2} y={H - at.lock - KEYPAD.high / 2} width={KEYPAD.wide} height={KEYPAD.high} rx={1.5} fill="#191b1e" stroke={made} /> : <circle cx={edge + 2} cy={H - at.lock} r={2.4} fill={made} />)}
      {look.handle === "longBar" ? <rect x={W - 10} y={H - at.bar[1]} width={3} height={at.bar[1] - at.bar[0]} fill={made} /> : look.handle === "knob" ? <circle cx={edge} cy={H - HANDLE_CM} r={3.6} fill={made} /> : look.handle === "pull" ? <rect x={edge - 1.5} y={H - HANDLE_CM - 17} width={3} height={34} fill={made} /> : <path d={`M${edge} ${H - HANDLE_CM}h-13`} stroke={made} strokeWidth={3.4} strokeLinecap="round" />}
      {fittings.bell && <rect x={W + 9} y={H - 121 - BELLS[fittings.bell].high / 2} width={BELLS[fittings.bell].wide} height={BELLS[fittings.bell].high} rx={fittings.bell === "push" ? 4 : 1.5} fill={fittings.bell === "push" ? made : "#191b1e"} />}
      {fittings.post === "box" && <rect x={-9 - POST_BOX.wide * 0.9} y={H - 94 - POST_BOX.high / 2} width={POST_BOX.wide * 0.9} height={POST_BOX.high} fill="#191b1e" />}
    </svg>
  );
}

const tile = (on: boolean) => cx("flex flex-col items-center gap-1 rounded-lg border px-0.5 pb-1 pt-1.5 text-ink-soft", on ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong");

/** Whole front doors to start from. */
export function ReadyDoorsField({ f, locked, set }: Props) {
  return (
    <div>
      <FieldLabel>Ready-made front doors</FieldLabel>
      <div role="group" aria-label="Ready-made front doors" className="grid grid-cols-3 gap-1.5">
        {READY_DOORS.map(({ name, look }) => (
          <button
            key={name}
            type="button"
            disabled={locked}
            className={tile(false)}
            onClick={() => {
              const { number, numberAt, bellSide } = f.fittings ?? {};
              set({ ...look, finish: look.finish, fittings: { ...look.fittings, ...(number && { number, numberAt }), ...(bellSide && { bellSide }) } });
            }}
          >
            <DoorPicture look={look} color={look.color} metal={surfaceFinish(look.handleFinish === "nickel" ? "chrome" : look.handleFinish).swatch} fittings={look.fittings} className="h-20 w-auto max-w-full" />
            <span className="text-center text-[10.5px] leading-tight text-ink">{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DoorGlassField({ f, locked, set }: Props) {
  const now = f.glazing ?? "none";
  return (
    <div>
      <FieldLabel>Glass in the door</FieldLabel>
      <div role="radiogroup" aria-label="Glass in the door" className="grid grid-cols-5 gap-1.5">
        {DOOR_GLAZINGS.map(({ value, label }) => (
          <button key={value} type="button" role="radio" aria-checked={now === value} disabled={locked} onClick={() => set({ glazing: value })} className={tile(now === value)}>
            <DoorPicture look={{ design: f.design ?? "two", glazing: value, handle: "knob" }} color="#a9a59c" metal="#4a4742" className="h-14 w-auto" />
            <span className="text-center text-[10.5px] leading-tight text-ink">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DoorHandleField({ f, locked, set }: Props) {
  return <Select<DoorHandleKind> label="Handle" ariaLabel="Door handle" value={f.handle ?? "lever"} disabled={locked} options={DOOR_HANDLES} onChange={(handle) => set({ handle })} />;
}

const MISSED: Record<FittingName, string> = {
  post: "There's no room for that letter box here. Try another place for it.",
  bell: "There's no room for a bell beside this door: it needs about 16 cm of clear wall.",
  knocker: "There's no room for a knocker with this glass.",
  peephole: "There's no place for a peephole with this glass. \"Two tall\" leaves one between the panes.",
  number: "There's no room for the number there. Try another place for it.",
  kickPlate: "There's no room for a plate along the foot of this door.",
};

/** Letter box, bell, knocker and so on, for a door that leads outdoors. */
export function FrontDoorFields({ f, locked, set, room }: Props & { room: Room }) {
  const w = f.fittings ?? {};
  const [typed, setTyped] = React.useState<string | null>(null);
  if (!facesOutdoors(f)) return null;
  const put = (patch: Partial<DoorFittings>) => {
    if (locked) return;
    const next = Object.fromEntries(Object.entries({ ...w, ...patch }).filter(([, v]) => v !== undefined && v !== false && v !== "none" && v !== "")) as DoorFittings;
    set({ fittings: Object.keys(next).length ? next : undefined });
  };
  const leaves = Math.max(1, f.leaves);
  const leaf: LeafOf = { design: f.design ?? "two", glazing: f.glazing ?? "none", handle: f.handle ?? "lever", width: (f.widthCm - 4) / leaves, height: f.heightCm - 3 };
  // one that opens from a garden is measured by the wall it is in, whichever side it was chosen from
  const misses = new Set([...onLeaf(leaf, w).misses, ...onWall(f, clearOf(room, f)).misses]);
  const note = (name: FittingName) => misses.has(name) && <p role="status" className="mt-1 text-[11.5px] text-muted">{MISSED[name]}</p>;
  return (
    <Subsection title="On and beside the door" fold="front-door">
      <div className="space-y-3" data-testid="front-door">
        <div>
          <Select label="Letter box" value={w.post ?? "none"} disabled={locked} options={POSTS} onChange={(v) => put({ post: v === "none" ? undefined : v })} />
          {note("post")}
        </div>
        <div>
          <Select label="Doorbell" value={w.bell ?? "none"} disabled={locked} options={DOORBELLS} onChange={(v) => put({ bell: v === "none" ? undefined : v })} />
          {note("bell")}
        </div>
        {w.bell && !misses.has("bell") && (
          <div>
            <FieldLabel>Side of the door, seen from outside</FieldLabel>
            <Segmented ariaLabel="Doorbell side" value={bellSideOf(f)} onChange={(bellSide) => put({ bellSide })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
          </div>
        )}
        <div>
          <Switch label="Peephole" checked={!!w.peephole} disabled={locked} onChange={(peephole) => put({ peephole })} />
          {note("peephole")}
        </div>
        <div>
          <Select label="Knocker" value={w.knocker ?? "none"} disabled={locked} options={KNOCKERS} onChange={(v) => put({ knocker: v === "none" ? undefined : v })} />
          {note("knocker")}
        </div>
        <Select label="Lock" value={w.lock ?? "none"} disabled={locked} options={DOOR_LOCKS} onChange={(v) => put({ lock: v === "none" ? undefined : v })} />
        <div>
          <FieldLabel htmlFor={`number-${f.id}`}>House number</FieldLabel>
          <TextInput
            id={`number-${f.id}`}
            value={typed ?? numberOf(w)}
            placeholder="Such as 12A"
            disabled={locked}
            onChange={(e) => setTyped(cleanNumber(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={() => {
              if (typed !== null && typed !== numberOf(w)) put({ number: typed });
              setTyped(null);
            }}
          />
        </div>
        {numberOf(w) && (
          <div>
            <Segmented ariaLabel="Where the number is" value={w.numberAt ?? "door"} onChange={(numberAt) => put({ numberAt })} options={[{ value: "door", label: "On the door" }, { value: "wall", label: "On the wall" }, { value: "plaque", label: "Plaque" }]} />
            {note("number")}
          </div>
        )}
        <div>
          <Switch label="Metal plate along the foot" checked={!!w.kickPlate} disabled={locked} onChange={(kickPlate) => put({ kickPlate })} />
          {note("kickPlate")}
        </div>
        <p className="text-[11.5px] text-muted">In the same metal as the handle: {FITTINGS.find((x) => x.value === (f.handleFinish ?? "nickel"))!.label.toLowerCase()}.</p>
      </div>
    </Subsection>
  );
}
