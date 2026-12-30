"use client";

import * as React from "react";
import { isViewOnly } from "@/lib/share/viewOnly";
import { Button, NumberField, Segmented, Select, Slider, Switch, cx } from "@/components/ui";
import { Lightbulb, LightbulbOff } from "lucide-react";
import { useUIStore } from "@/lib/store/uiStore";
import { daylightField } from "@/lib/realisticLight";
import { bandOf } from "@/lib/lightMap";
import { pointInRoom } from "@/lib/geometry/shape";
import { isLight, lightOf } from "@/lib/lighting";
import { useProjectStore } from "@/lib/store/projectStore";
import { DAY_MOMENTS, SEASON_LABEL, compassPoint, daylightLux, glazing, momentHour, planUpBearing, seasonalSun, wallBearing, windowOpenness } from "@/lib/daylight";
import { editLighting } from "@/lib/lighting";
import type { ArchitecturalFeature, Room, Season, WallId, WindowDressing } from "@/lib/types";
import { wallName, wallsOf } from "@/lib/geometry/shape";
import { isGarden } from "@/lib/garden/boundaries";
import { dressedOf, isDrawn } from "@/lib/roomControls";

type Glazed = Extract<ArchitecturalFeature, { type: "window" | "bayWindow" }>;
export const glazedOf = (room: Room) => room.features.filter((f): f is Glazed => f.type === "window" || f.type === "bayWindow");

/** Pick a wall (the one with the main window by default) and the compass bearing it faces. */
export function CompassSection({ room }: { room: Room }) {
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const windows = glazedOf(room);
  const mainWall = room.compass?.wall ?? [...windows].sort((a, b) => b.widthCm * b.heightCm - a.widthCm * a.heightCm)[0]?.wall ?? wallsOf(room)[0].id;
  const bearing = room.compass?.bearingDeg ?? wallBearing(undefined, mainWall, room);
  const walls = wallsOf(room);
  const set = (wall: WallId, bearingDeg: number) => updateRoom(room.id, { compass: { wall, bearingDeg: Math.round(((bearingDeg % 360) + 360) % 360) } });
  const windowWalls = new Set(windows.map((w) => w.wall));
  return (
    <div className="space-y-2.5" data-testid="compass">
      <Select<WallId>
        label={isGarden(room) ? "Side to set" : "Wall to set"}
        value={mainWall}
        onChange={(w) => set(w, wallBearing(room.compass, w, room))}
        options={walls.map((w) => ({ value: w.id, label: `${wallName(room, w.id)}${windowWalls.has(w.id) ? " · has a window" : ""}` }))}
      />
      <NumberField label="It faces (compass bearing)" hint="0 = north, 90 = east" unit="°" value={bearing} min={0} max={359} onCommit={(v) => set(mainWall, v)} />
      <p className="text-[11.5px] text-ink-soft">
        {walls.map((w) => `${wallName(room, w.id)} ${compassPoint(wallBearing(room.compass, w.id, room))}`).join(" · ")}
      </p>
      {!room.compass && <p className="text-[11px] text-muted">Not set yet, so the top of the plan is taken as north. Check the bearing with your phone&apos;s compass, {isGarden(room) ? "standing in the garden facing that side." : "standing at the window looking out."}</p>}
      {room.compass && <p className="text-[11px] text-muted">Plan top faces {Math.round(planUpBearing(room.compass, room))}° ({compassPoint(planUpBearing(room.compass, room))}). The sun now {isGarden(room) ? "is where it should be." : "comes in from the right side."}</p>}
    </div>
  );
}

/** Pick a season and a time of day; the sun, the sky's brightness and its colour follow (UK). */
export const TIMES = [
  { hour: 8, label: "Morning" },
  { hour: 12, label: "Midday" },
  { hour: 16, label: "Afternoon" },
  { hour: 19, label: "Evening" },
  { hour: 22, label: "Night" },
];

/** The time shown when none was picked. */
const USUAL_HOUR = 15;
/** Which of TIMES the room is nearest to. */
export function timeNow(room: Pick<Room, "lighting">): number {
  const hour = room.lighting.sunTime?.hour ?? USUAL_HOUR;
  return TIMES.reduce((best, t, i) => (Math.abs(t.hour - hour) < Math.abs(TIMES[best].hour - hour) ? i : best), 0);
}

/** The room's lighting with the sun where it is then. */
export function lightAt(room: Pick<Room, "lighting">, season: Season, hour: number) {
  const { up, ...sun } = seasonalSun(season, hour);
  void up;
  return editLighting(room.lighting, { ...sun, sunTime: { season, hour } });
}

export function SunTimeSection({ room, compact }: { room: Room; compact?: boolean }) {
  const setLighting = useProjectStore((s) => s.setLighting);
  const current = room.lighting.sunTime ?? { season: "summer" as Season, hour: USUAL_HOUR };
  const apply = (season: Season, hour: number) => setLighting(room.id, lightAt(room, season, hour));
  const garden = isGarden(room);
  const sun = seasonalSun(current.season, current.hour);
  const facing = room.compass ? glazedOf(room).map((w) => wallBearing(room.compass, w.wall, room)) : [];
  const sunIn = room.lighting.sunTime && sun.up && facing.some((b) => Math.abs(((sun.sunAzimuthDeg - b + 540) % 360) - 180) < 75);
  return (
    <div className="space-y-2.5" data-testid="sun-time">
      <Segmented<Season>
        ariaLabel="Season"
        value={current.season}
        onChange={(season) => apply(season, current.hour)}
        options={(["spring", "summer", "autumn", "winter"] as Season[]).map((v) => ({ value: v, label: SEASON_LABEL[v] }))}
      />
      {garden && (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Time of day" data-testid="day-moments">
          {DAY_MOMENTS.map((m) => {
            const hour = momentHour(current.season, m.id);
            const on = !!room.lighting.sunTime && Math.abs(current.hour - hour) < 0.2;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => apply(current.season, hour)} className={cx("flex-auto rounded-md border px-1.5 py-1.5 text-[11.5px]", on ? "border-ink bg-panel font-medium text-ink" : "border-line text-ink-soft")}>
                {m.label}
              </button>
            );
          })}
        </div>
      )}
      {compact && !garden ? (
        <div className="flex gap-1" role="radiogroup" aria-label="Time of day">
          {TIMES.map((t) => {
            const on = !!room.lighting.sunTime && Math.abs(current.hour - t.hour) < 1.5;
            return (
              <button
                key={t.hour}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => apply(current.season, t.hour)}
                className={cx("flex-auto rounded-md border px-1 py-1.5 text-[11.5px]", on ? "border-ink bg-panel font-medium text-ink" : "border-line text-ink-soft")}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      ) : (
      <Slider
        label="Time of day"
        value={current.hour}
        min={5}
        max={garden ? 23.5 : 22}
        step={0.5}
        format={(v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}`}
        onChange={(h) => apply(current.season, h)}
      />
      )}
      {room.lighting.sunTime ? (
        <p className="text-[11.5px] text-ink-soft">
          {sun.up ? `Sun in the ${compassPoint(sun.sunAzimuthDeg)}, ${sun.sunElevationDeg}° up.` : "The sun has set."}
          {garden ? (room.compass ? "" : " Set which way the garden faces to put the sun and shadows in the right place.") : room.compass ? (sunIn ? " It shines in through your windows now." : sun.up ? " It isn't shining straight in through your windows now." : "") : compact ? " Set which way the room faces under More lighting settings for the sun to come in on the right side." : " Set which way the room faces below for the sun to come in on the right side."}
        </p>
      ) : (
        <p className="text-[11.5px] text-muted">Pick a season or a time to light the {garden ? "garden" : "room"} as it would be then.</p>
      )}
    </div>
  );
}

/** Open and close the curtains and blinds on every window, and see the daylight that gets in. */
export function CurtainControls({ room, quick }: { room: Room; quick?: boolean }) {
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const windows = dressedOf(room);
  const day = daylightLux(room, room.lighting.daylight);
  const { glassM2, openness } = glazing(room);
  const setClosed = (w: Glazed, closedPct: number, layer: "main" | "blind" | "both" = "both") => {
    const d = w.dressing as WindowDressing;
    updateFeature(room.id, w.id, {
      dressing: {
        ...d,
        ...(layer !== "blind" ? { closedPct } : {}),
        ...(d.blind && layer !== "main" ? { blind: { ...d.blind, closedPct } } : {}),
      },
    });
  };
  if (glassM2 === 0) return <p className="text-[12px] text-muted">No windows yet, so no daylight comes in.</p>;
  return (
    <div className="space-y-2" data-testid="curtains">
      <p className="text-[12px] text-ink-soft">
        Daylight in: about <strong className="font-semibold text-ink">{Math.round(day.lux)} lux</strong> on average
        {room.lighting.daylight === 0 ? " (it's night in this room)" : ""}, {Math.round(openness * 100)}% of the glass uncovered.
      </p>
      {windows.length === 0 ? (
        <p className="text-[11.5px] text-muted">{isViewOnly() ? "No curtains or blinds in this room." : "No curtains or blinds yet. Select a window to add some."}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <Button size="sm" onClick={() => windows.forEach((w) => setClosed(w, 0))}>Open all</Button>
            <Button size="sm" onClick={() => windows.forEach((w) => setClosed(w, 100))}>Close all</Button>
          </div>
          {quick && windows.map((w) => {
            const d = w.dressing!;
            const closed = isDrawn(d);
            const what = d.kind === "curtains" || d.kind === "sheers" ? "curtains" : d.kind === "shutters" ? "shutters" : "blind";
            return (
              <Switch
                key={w.id}
                label={`${w.label} ${what}`}
                description={closed ? "Closed" : "Open"}
                checked={!closed}
                onChange={(open) => setClosed(w, open ? 0 : 100)}
              />
            );
          })}
          {!quick && windows.map((w) => (
            <React.Fragment key={w.id}>
              <Slider
                label={`${w.label} · ${w.dressing!.kind === "curtains" || w.dressing!.kind === "sheers" ? "curtains" : w.dressing!.kind === "shutters" ? "shutters" : "blind"}`}
                value={w.dressing!.closedPct}
                min={0}
                max={100}
                step={5}
                format={(v) => (v === 0 ? "Open" : v === 100 ? "Closed" : `${v}% closed`)}
                onChange={(v) => setClosed(w, v, "main")}
              />
              {w.dressing!.blind && w.dressing!.blind.kind !== "none" && (
                <Slider
                  label={`${w.label} · blind`}
                  value={w.dressing!.blind.closedPct}
                  min={0}
                  max={100}
                  step={5}
                  format={(v) => (v === 0 ? "Open" : v === 100 ? "Closed" : `${v}% closed`)}
                  onChange={(v) => setClosed(w, v, "blind")}
                />
              )}
            </React.Fragment>
          ))}
          <p className="text-[10.5px] text-muted">Shadows from the sun follow the fabric. Letting in {Math.round(windows.reduce((n, w) => n + windowOpenness(w), 0) / windows.length * 100)}% through the dressed windows.</p>
        </>
      )}
    </div>
  );
}

/** How bright the daylight alone makes most of the room at table height, and its darkest spot, lux. */
export function daylightOnly(room: Room, sky: "sunny" | "overcast") {
  const field = daylightField(room, sky);
  const step = Math.max(20, Math.max(room.lengthCm, room.widthCm) / 24);
  const all: number[] = [];
  for (let z = step / 2; z < room.widthCm; z += step)
    for (let x = step / 2; x < room.lengthCm; x += step) {
      if (room.shape && !pointInRoom(room, { x, z }, 0)) continue;
      all.push(field.at(x, z, 75));
    }
  all.sort((a, b) => a - b);
  // the middle value, so a few blazing sun patches don't make the whole room sound bright
  return { typical: all.length ? all[Math.floor(all.length / 2)] : 0, darkest: all.length ? all[0] : 0 };
}

/** Sunny or cloudy. */
export function WeatherSwitch() {
  const sky = useUIStore((s) => s.settings.sky);
  const updateSettings = useUIStore((s) => s.updateSettings);
  return (
    <Segmented<"sunny" | "overcast">
      ariaLabel="Weather"
      value={sky}
      onChange={(v) => updateSettings({ sky: v })}
      options={[
        { value: "sunny", label: "Sunny" },
        { value: "overcast", label: "Cloudy" },
      ]}
    />
  );
}

/**
 * Realistic lighting on or off. On, the room is only as bright as its
 * daylight and the lights that are on, so you can see how dark it would be.
 */
export function RealisticLightingSection({ room }: { room: Room }) {
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const sky = useUIStore((s) => s.settings.sky);
  const updateSettings = useUIStore((s) => s.updateSettings);
  const setLightMap = useUIStore((s) => s.setLightMap);
  const switchLights = useProjectStore((s) => s.switchLights);
  const lights = room.furniture.filter(isLight);
  const onCount = lights.filter((f) => lightOf(f).on).length;
  const day = React.useMemo(() => (realistic ? daylightOnly(room, sky) : null), [realistic, room, sky]);
  return (
    <div className="space-y-2" data-testid="realistic-lighting">
      <Switch
        label="Realistic lighting"
        description={realistic ? "Only daylight through the glass and the lights that are on" : "Off: the whole room is lit so you can see everything"}
        checked={realistic}
        onChange={(realisticLighting) => updateSettings({ realisticLighting })}
      />
      {realistic && (
        <>
          <WeatherSwitch />
          {lights.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="sm" onClick={() => switchLights(room.id, null, false)} className={cx(onCount === 0 && "border-ink")}>
                <LightbulbOff className="h-3.5 w-3.5" /> Lights off
              </Button>
              <Button size="sm" onClick={() => switchLights(room.id, null, true)} className={cx(onCount > 0 && "border-ink")}>
                <Lightbulb className="h-3.5 w-3.5" /> Lights on
              </Button>
            </div>
          )}
          {day && (
            <p className="text-[11.5px] text-ink-soft" data-testid="daylight-verdict">
              {room.lighting.daylight <= 0
                ? "It's dark outside at this time, so only your lights light the room."
                : `With the lights off, most of the room gets about ${Math.round(day.typical)} lux at table height (${bandOf(day.typical).label.toLowerCase()}) and the darkest spot ${Math.round(day.darkest)} lux (${bandOf(day.darkest).label.toLowerCase()}).`}{" "}
              <button type="button" className="underline underline-offset-2" onClick={() => setLightMap({ show: true, heightCm: 75 })}>
                Show where
              </button>
            </p>
          )}
          {!room.compass && <p className="text-[11px] text-muted">Set which way the room faces under Lighting so the sun comes in through the right windows.</p>}
        </>
      )}
    </div>
  );
}
