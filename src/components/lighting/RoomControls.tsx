"use client";

import * as React from "react";
import { Blinds, DoorClosed, DoorOpen, Flame, Lightbulb, LightbulbOff, Moon, Sun, Sunrise, Sunset, Tv } from "lucide-react";
import { cx } from "@/components/ui";
import type { Room } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { roomControls } from "@/lib/roomControls";
import { easeLights } from "../viewport/motion";
import { TIMES, lightAt, timeNow } from "./Daylight";
import { LightSwitches } from "./LightMap";
import { LightsMenu } from "./LightChoices";

const TIME_ICONS: React.ElementType[] = [Sunrise, Sun, Sun, Sunset, Moon];

/**
 * The room's own switches, left on screen when every other button is hidden:
 * one tap for all the screens, curtains or doors, and for the next time of
 * day; the lights offer all, only the lamps, or candles. The last button lists them one by one.
 */
export function RoomControls({ room }: { room: Room }) {
  const controlRoom = useProjectStore((s) => s.controlRoom);
  const setLighting = useProjectStore((s) => s.setLighting);
  const { lights, candles, screens, curtains, doors } = React.useMemo(() => roomControls(room), [room]);
  const time = timeNow(room);
  const next = TIMES[(time + 1) % TIMES.length];
  return (
    <div className="pointer-events-auto flex w-full min-w-0 items-stretch sm:w-auto gap-0.5 rounded-2xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur" role="group" aria-label="Room controls" data-testid="room-controls">
      {lights.count + candles.count > 0 && (
        <LightsMenu room={room}>
          <Control icon={lights.on ? Lightbulb : candles.on ? Flame : LightbulbOff} name="Lights" on={lights.on + candles.on > 0} does="Choose the lights" />
        </LightsMenu>
      )}
      {curtains.count > 0 && (
        <Control icon={Blinds} name="Curtains" on={curtains.on > 0} does={curtains.on ? "Close the curtains" : "Open the curtains"} onClick={() => controlRoom(room.id, { curtainsOpen: !curtains.on })} />
      )}
      {doors.count > 0 && (
        <Control icon={doors.on ? DoorOpen : DoorClosed} name="Doors" on={doors.on > 0} does={doors.on ? "Close the doors" : "Open the doors"} onClick={() => controlRoom(room.id, { doorsOpen: !doors.on })} />
      )}
      {screens.count > 0 && (
        <Control icon={Tv} name="Screens" on={screens.on > 0} does={screens.on ? "Screens off" : "Screens on"} onClick={() => controlRoom(room.id, { screensOn: !screens.on })} />
      )}
      <Control
        icon={TIME_ICONS[time] ?? Sun}
        name={room.lighting.sunTime ? TIMES[time].label : "Time"}
        does={`Change the time of day to ${next.label.toLowerCase()}`}
        onClick={() => {
          easeLights();
          setLighting(room.id, lightAt(room, room.lighting.sunTime?.season ?? "summer", next.hour));
        }}
      />
      <span className="my-1.5 w-px shrink-0 bg-line" aria-hidden />
      <LightSwitches room={room} above />
    </div>
  );
}

/** One switch: lit up while on or open. `does` is what a tap will do. */
function Control({ icon: Icon, name, does, on, ...rest }: { icon: React.ElementType; name: string; does: string; on?: boolean } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={does}
      title={does}
      className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent sm:min-w-[62px]"
    >
      <span className={cx("flex h-7 w-10 max-w-full items-center justify-center rounded-lg transition-colors", on ? "bg-ink text-canvas" : "bg-panel")}>
        <Icon className="h-4 w-4" strokeWidth={1.9} />
      </span>
      <span className="max-w-full truncate text-[10.5px] font-medium leading-tight">{name}</span>
    </button>
  );
}
