"use client";

import * as React from "react";
import { CircleCheck, DoorOpen, MoveRight, TriangleAlert, X } from "lucide-react";
import { Button, IconButton, cx } from "@/components/ui";
import { doorBetween, floorConnections, type FloorConnections } from "@/lib/connections";
import { outerCorners } from "@/lib/geometry/shape";
import { isOutside, levelName, svgTransform } from "@/lib/house";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";

const GREEN = "#4f8a5b";
const AMBER = "#c9772b";

export const thingsToCheck = (c: FloorConnections) => c.cutOff.length + c.loose.length + (c.noStairs ? 1 : 0);

export function useConnections(rooms: Room[], level: number): FloorConnections {
  return React.useMemo(() => floorConnections(rooms, level), [rooms, level]);
}

/** On the plan: every door between two rooms in green, and rooms you can't get to outlined in amber. */
export function ConnectionMarks({ connections, pxPerCm }: { connections: FloorConnections; pxPerCm: number }) {
  const px = (n: number) => n / pxPerCm;
  return (
    <g pointerEvents="none" data-testid="connection-marks">
      {connections.cutOff.flatMap((c) => c.rooms).map((r) => (
        <polygon key={r.id} data-cut-off={r.name} transform={svgTransform(r)} points={outerCorners(r, r.wallThicknessCm).map((p) => `${p.x},${p.z}`).join(" ")} fill={AMBER} fillOpacity={0.14} stroke={AMBER} strokeWidth={px(3)} strokeDasharray={`${px(8)} ${px(5)}`} />
      ))}
      {connections.links.map((l) => {
        const [x, z] = [(l.from.x + l.to.x) / 2, (l.from.z + l.to.z) / 2];
        const turn = (Math.atan2(l.to.z - l.from.z, l.to.x - l.from.x) * 180) / Math.PI;
        // an arrow both ways through the door
        return (
          <g key={l.id} data-link={l.id}>
            <line x1={l.from.x} y1={l.from.z} x2={l.to.x} y2={l.to.z} stroke={GREEN} strokeWidth={px(5)} strokeLinecap="round" />
            <g transform={`translate(${x} ${z}) rotate(${turn}) scale(${px(1)})`}>
              <circle r={10} fill={GREEN} stroke="#fff" strokeWidth={1.5} />
              <path d="M0 -6V6M-3 -3L0 -6L3 -3M-3 3L0 6L3 3" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** One line on whether you can walk between all the rooms on this floor; tap it for the details. */
export function ConnectionsButton({ connections, open, onClick }: { connections: FloorConnections; open: boolean; onClick: () => void }) {
  const n = thingsToCheck(connections);
  const Icon = n ? TriangleAlert : CircleCheck;
  return (
    <button
      onClick={onClick}
      aria-expanded={open}
      data-testid="connections-button"
      className={cx("pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-xl border bg-surface/95 px-3 text-[12.5px] font-medium text-ink shadow-soft backdrop-blur hover:border-line-strong", n ? "border-warn/50" : "border-line")}
    >
      <Icon className="h-4 w-4 shrink-0" style={{ color: n ? AMBER : GREEN }} />
      {n ? `${n} ${n === 1 ? "thing" : "things"} to join up` : "All connected"}
    </button>
  );
}

const list = (rooms: Room[]) => rooms.map((r) => r.name).join(" and ");

/** What isn't joined up on this floor, each with a way to put it right. */
export function ConnectionsPanel({ rooms, level, connections, locked, onClose }: { rooms: Room[]; level: number; connections: FloorConnections; locked: boolean; onClose: () => void }) {
  const addFeature = useProjectStore((s) => s.addFeature);
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const setHousePlacement = useProjectStore((s) => s.setHousePlacement);
  const { cutOff, loose, noStairs, links } = connections;
  const count = rooms.filter((r) => !isOutside(r) && r.house.level === level).length;
  const addDoor = (room: Room, other: Room) => {
    const door = doorBetween(room, other);
    if (door) addFeature(room.id, door);
  };
  return (
    <div className="absolute bottom-3 left-3 max-h-[55%] sm:bottom-16 w-[300px] max-w-[calc(100vw-4.75rem)] overflow-y-auto rounded-xl border border-line bg-surface/95 p-3 shadow-soft backdrop-blur" data-testid="connections-panel">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 className="text-[13.5px] font-semibold text-ink">{levelName(level)} connections</h2>
        <IconButton size="sm" label="Close" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </div>
      <ul className="space-y-3 text-[12.5px] leading-snug text-ink-soft">
        {!cutOff.length && (
          <li className="flex gap-1.5">
            <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: GREEN }} />
            {count > 1 ? `You can walk between all ${count} rooms through ${links.length} ${links.length === 1 ? "door" : "doors"}.` : count === 1 ? "Only one room here so far." : "No rooms here yet."}
          </li>
        )}
        {cutOff.map((c) => (
          <li key={c.rooms[0].id} data-testid="cut-off">
            <p>
              <b className="font-semibold text-ink">{list(c.rooms)}</b> {c.rooms.length > 1 ? "have" : "has"} no door to the rest of this floor
              {c.gap ? `, and ${c.rooms.length > 1 ? "are" : "is"} ${c.gap.cm} cm from sharing a wall with ${c.gap.other.name}.` : c.doors.length ? "." : ". Move it next to another room first."}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {c.doors.slice(0, 4).map(({ room, other }) => (
                <Button key={`${room.id}-${other.id}`} size="sm" onClick={() => addDoor(room, other)}>
                  <DoorOpen className="h-3.5 w-3.5" /> {c.rooms.length > 1 ? `Door from ${room.name} to ${other.name}` : `Add a door to ${other.name}`}
                </Button>
              ))}
              {c.gap?.to && !locked && (
                <Button size="sm" onClick={() => setHousePlacement(c.gap!.room.id, c.gap!.to!)}>
                  <MoveRight className="h-3.5 w-3.5" /> Move it to touch
                </Button>
              )}
            </div>
          </li>
        ))}
        {loose.map(({ room, door }) => (
          <li key={door.id} data-testid="loose-door">
            <p>
              <b className="font-semibold text-ink">{door.label}</b> in {room.name} doesn&rsquo;t open into another room.
            </p>
            <Button size="sm" className="mt-1.5" onClick={() => updateFeature(room.id, door.id, { leadsOutside: true })}>
              It goes outside
            </Button>
          </li>
        ))}
        {noStairs && (
          <li data-testid="no-stairs">
            There are no stairs from the {noStairs.from.toLowerCase()} to the {noStairs.to.toLowerCase()} yet. Add them inside a room, under Architecture.
          </li>
        )}
      </ul>
    </div>
  );
}
