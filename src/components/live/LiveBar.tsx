"use client";

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Bed, Clapperboard, Flame, Moon, Pause, PartyPopper, Play, Sun, X } from "lucide-react";
import { Button, IconButton, MinimiseButton, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { SPEEDS, useLive } from "@/lib/live/liveStore";
import { DOINGS } from "@/lib/live/cast";
import { VIBES, VIBE_ORDER, hourLabel, isDark, partOfDay, type Vibe } from "@/lib/live/day";

const VIBE_ICONS: Record<Vibe, React.ElementType> = { everyday: Sun, cosy: Flame, film: Clapperboard, friends: PartyPopper, bedtime: Bed };
const floating = "pointer-events-auto rounded-xl border border-line bg-surface/92 shadow-soft backdrop-blur";

/** Starts playing the house through its day. */
export function PlayButton({ compact }: { compact?: boolean }) {
  const start = useLive((s) => s.start);
  if (!compact)
    return (
      <Button variant="primary" onClick={start} data-testid="play-house">
        <Play className="h-4 w-4" /> Play
      </Button>
    );
  return (
    <div className={cx(floating, "p-1")}>
      <IconButton label="Play: see the house live through the day" onClick={start} data-testid="play-house">
        <Play className="h-4 w-4" />
      </IconButton>
    </div>
  );
}

/** The player: the time, the vibe, and who is doing what. Only for looking: nothing in the home changes. */
export function LiveBar() {
  const { playing, speed, minimised, hour, vibe, season, household, plan, setPlaying, setSpeed, setMinimised, goTo, setVibe, stop } = useLive();
  const Sky = isDark({ hour, season }) ? Moon : Sun;
  const play = (
    <IconButton label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)} data-testid="live-play" className="shrink-0">
      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
    </IconButton>
  );
  const time = (
    <>
      <Sky className="h-3.5 w-3.5 shrink-0 text-accent" />
      <b className="shrink-0 font-semibold tabular-nums text-ink" data-testid="live-time">
        {hourLabel(hour)}
      </b>
    </>
  );
  const leave = (
    <IconButton label="Stop and go back to editing" onClick={stop} data-testid="live-stop" className="shrink-0">
      <X className="h-4 w-4" />
    </IconButton>
  );
  if (minimised)
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3">
        <div className={cx(floating, "flex items-center gap-1 p-1 text-[13px]")} data-testid="live-bar-minimised">
          {play}
          <button className="flex h-8 items-center gap-1.5 rounded-lg px-2 hover:bg-panel" onClick={() => setMinimised(false)} aria-label="Show the player">
            {time}
          </button>
          {leave}
        </div>
      </div>
    );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3">
      <section className={cx(floating, "w-full max-w-[600px] p-2")} aria-label="The house through the day" data-testid="live-bar">
        <div className="flex items-center gap-1 text-[13px]">
          {play}
          <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1">
            {time}
            <span className="truncate text-[12.5px] text-muted">{partOfDay(hour)}</span>
          </div>
          <button
            className="h-8 shrink-0 rounded-lg px-2 text-[12.5px] font-medium tabular-nums text-ink-soft hover:bg-panel hover:text-ink"
            onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length])}
            aria-label={`Speed: ${speed} times. Change it`}
          >
            {speed}×
          </button>
          <MinimiseButton label="Minimise the player" onClick={() => setMinimised(true)} />
          {leave}
        </div>
        <Hours hour={hour} season={season} onHour={goTo} />
        <div className="-mx-2 mt-1.5 flex gap-1.5 overflow-x-auto px-2 [scrollbar-width:none]" role="radiogroup" aria-label="Vibe">
          {VIBE_ORDER.map((v) => {
            const Icon = VIBE_ICONS[v];
            return (
              <button
                key={v}
                role="radio"
                aria-checked={vibe === v}
                title={VIBES[v].hint}
                onClick={() => setVibe(v)}
                className={cx("flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium", vibe === v ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink-soft hover:text-ink")}
              >
                <Icon className="h-3.5 w-3.5" /> {VIBES[v].label}
              </button>
            );
          })}
        </div>
        <Who rooms={household?.rooms ?? []} members={household?.members ?? []} plan={plan} standIns={!!household?.standIns} />
      </section>
    </div>
  );
}

/** The day from midnight to midnight, dark where it's dark outside. */
function Hours({ hour, season, onHour }: { hour: number; season: Parameters<typeof isDark>[0]["season"]; onHour: (h: number) => void }) {
  return (
    <SliderPrimitive.Root value={[hour]} min={0} max={23} step={1} onValueChange={([h]) => onHour(h)} className="relative mx-2 mt-1 flex h-7 touch-none select-none items-center" aria-label="Time of day">
      <SliderPrimitive.Track className="relative flex h-2 grow overflow-hidden rounded-full">
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="h-full flex-1" style={{ background: isDark({ hour: h, season }) ? "#39415a" : "#ecc678" }} />
        ))}
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label="Time of day" aria-valuetext={hourLabel(hour)} className="block h-5 w-5 rounded-full border border-line-strong bg-white shadow focus-visible:outline-2 focus-visible:outline-accent" />
    </SliderPrimitive.Root>
  );
}

function Who({ rooms, members, plan, standIns }: { rooms: ReturnType<typeof useLive.getState>["rooms"]; members: NonNullable<ReturnType<typeof useLive.getState>["household"]>["members"]; plan: ReturnType<typeof useLive.getState>["plan"]; standIns: boolean }) {
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const viewMode = useUIStore((s) => s.viewMode);
  const go = (roomId: string) => {
    useProjectStore.getState().setActiveRoom(roomId);
    if (useUIStore.getState().viewMode === "house") useUIStore.getState().setViewMode("dollhouse");
  };
  if (!members.length) return null;
  return (
    <div className="-mx-2 mt-1.5 flex gap-1.5 overflow-x-auto px-2 [scrollbar-width:none]" data-testid="live-who">
      {members.map(({ person }) => {
        const t = plan.get(person.id);
        const room = t && rooms.find((r) => r.id === t.roomId);
        if (!t || !room) return null;
        const here = room.id === activeRoomId && viewMode !== "house";
        return (
          <button key={person.id} onClick={() => go(room.id)} title={`Go to ${room.name}`} className={cx("shrink-0 rounded-lg border px-2.5 py-1 text-left text-[12px] leading-snug hover:border-line-strong", here ? "border-line-strong bg-panel" : "border-line bg-surface")}>
            <span className="block text-ink">
              <b className="font-semibold">{person.name}</b> {DOINGS[t.doing].label}
            </span>
            <span className="block text-muted">{room.name}</span>
          </button>
        );
      })}
      {standIns && <span className="shrink-0 self-center px-1 text-[11.5px] text-muted">Add your own people from the Add menu to see them here.</span>}
    </div>
  );
}
