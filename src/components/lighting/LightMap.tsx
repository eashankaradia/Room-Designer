"use client";

import * as React from "react";
import { isViewOnly } from "@/lib/share/viewOnly";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Lightbulb, LightbulbOff, SlidersHorizontal, Sun, X } from "lucide-react";
import { Button, IconButton, MinimiseButton, MinimisedChip, Segmented, Switch, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { LUX_BANDS, bandOf, lightMap, luxColor, type LightMap } from "@/lib/lightMap";
import { LAMP_META, effectiveLevel, isLight, lampOf, lightOf } from "@/lib/lighting";
import { lightLabel } from "@/lib/furniture/lights";
import { isOn, lightsRoom, powerOf, switched } from "@/lib/furniture/switches";
import { shutIn } from "@/lib/geometry/shelves";
import type { FurniturePlacement, Room } from "@/lib/types";
import { daylightLux } from "@/lib/daylight";
import { daylightField } from "@/lib/realisticLight";
import { DoorSwitches } from "./DoorSwitches";
import { useDoorwayGlow } from "../viewport/useDoorways";
import { isGarden } from "@/lib/garden/boundaries";
import { CurtainControls, RealisticLightingSection, SunTimeSection, WeatherSwitch } from "./Daylight";

/** The light map for the room as it is now, recomputed only when lights or the room's size change. */
export function useLightMap(room: Room, heightCm: number): LightMap {
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const sky = useUIStore((s) => s.settings.sky);
  const lights = room.furniture.filter((f) => isLight(f) || lightsRoom(f));
  // light through open doors from the next rooms
  const glow = useDoorwayGlow(room);
  const key = JSON.stringify([
    room.lengthCm, room.widthCm, room.ceilingHeightCm, room.lighting.fixtures, room.lighting.overhead, heightCm,
    lights.map((f) => [f.xCm, f.zCm, f.elevationCm, f.heightCm, f.widthCm, f.rotationDeg, f.params, f.light, lightsRoom(f) && shutIn(f, room.furniture)]),
    // realistic lighting adds the daylight through the glass
    realistic && [sky, room.lighting.daylight, room.lighting.sunAzimuthDeg, room.lighting.sunElevationDeg, room.compass, room.shape, room.features],
    realistic && glow.key,
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useMemo(() => lightMap(room, heightCm, undefined, realistic ? daylightField(room, sky, glow.glows, glow.bounce).at : undefined), [key]);
}

/** Draw the map into a small canvas, one pixel per cell; it is smoothed when scaled up. */
export function useLightMapCanvas(map: LightMap): HTMLCanvasElement | null {
  return React.useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = map.cols;
    c.height = map.rows;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const img = ctx.createImageData(map.cols, map.rows);
    for (let i = 0; i < map.lux.length; i++) {
      if (Number.isNaN(map.lux[i])) continue; // outside a shaped room: leave clear
      const [r, g, b] = luxColor(map.lux[i]);
      img.data.set([r, g, b, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }, [map]);
}

/** The light map drawn on the 2D plan, with lux figures every metre. */
export function LightMapPlan({ room, px }: { room: Room; px: (n: number) => number }) {
  const heightCm = useUIStore((s) => s.lightMap.heightCm);
  const map = useLightMap(room, heightCm);
  const canvas = useLightMapCanvas(map);
  const url = React.useMemo(() => canvas?.toDataURL() ?? null, [canvas]);
  if (!url) return null;
  const step = room.lengthCm > 900 || room.widthCm > 900 ? 200 : 100;
  const labels: Array<{ x: number; z: number; v: number }> = [];
  for (let z = step / 2; z < room.widthCm; z += step)
    for (let x = step / 2; x < room.lengthCm; x += step) {
      const c = Math.min(map.cols - 1, Math.floor((x / room.lengthCm) * map.cols));
      const r = Math.min(map.rows - 1, Math.floor((z / room.widthCm) * map.rows));
      const v = map.lux[r * map.cols + c];
      if (!Number.isNaN(v)) labels.push({ x, z, v });
    }
  return (
    <g pointerEvents="none" data-testid="light-map-plan">
      <image href={url} x={0} y={0} width={room.lengthCm} height={room.widthCm} preserveAspectRatio="none" opacity={0.82} />
      {labels.map((l) => (
        <text key={`${l.x}-${l.z}`} x={l.x} y={l.z} textAnchor="middle" dominantBaseline="middle" fontSize={px(11)} fontWeight={600} fill={l.v > 300 ? "#2a2724" : "#fff"} style={{ paintOrder: "stroke" }} stroke={l.v > 300 ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.35)"} strokeWidth={px(2)}>
          {Math.round(l.v)}
        </text>
      ))}
    </g>
  );
}

/** The light map laid on the 3D floor (or at table height), in room centimetres. */
export function LightMap3D({ room }: { room: Room }) {
  const lm = useUIStore((s) => s.lightMap);
  const map = useLightMap(room, lm.heightCm);
  const canvas = useLightMapCanvas(map);
  const texture = React.useMemo(() => {
    if (!canvas) return null;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    return t;
  }, [canvas]);
  React.useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[room.lengthCm / 2, lm.heightCm + 0.6, room.widthCm / 2]} renderOrder={2} raycast={() => null}>
      <planeGeometry args={[room.lengthCm, room.widthCm]} />
      <meshBasicMaterial map={texture} transparent opacity={lm.heightCm ? 0.55 : 0.72} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Legend and figures for the light map. */
export function LightMapLegend({ room }: { room: Room }) {
  const lm = useUIStore((s) => s.lightMap);
  const setLightMap = useUIStore((s) => s.setLightMap);
  const map = useLightMap(room, lm.heightCm);
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const lightsOn = room.furniture.filter((f) => (isLight(f) && effectiveLevel(f, room.lighting) > 0 && lightOf(f).lumens > 0) || (lightsRoom(f) && isOn(f))).length;
  if (lm.minimised)
    return (
      <MinimisedChip
        title="Light map"
        icon={<Sun className="h-3.5 w-3.5 text-accent" />}
        onExpand={() => setLightMap({ minimised: false })}
        onClose={() => setLightMap({ show: false })}
        closeLabel="Hide light map"
        testId="light-map-legend-minimised"
      />
    );
  return (
    <div className="pointer-events-auto max-h-[calc(100dvh-9rem)] w-[260px] overflow-y-auto max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-surface/95 p-3 shadow-float backdrop-blur" data-testid="light-map-legend">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] font-semibold text-ink">Light map</span>
        <div className="flex items-center gap-0.5">
          <MinimiseButton label="Minimise" onClick={() => setLightMap({ minimised: true })} />
          <IconButton size="sm" label="Hide light map" onClick={() => setLightMap({ show: false })}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      <Segmented
        ariaLabel="Measure light on"
        value={String(lm.heightCm) as "0" | "75"}
        onChange={(v) => setLightMap({ heightCm: v === "75" ? 75 : 0 })}
        options={[
          { value: "0", label: "Floor" },
          { value: "75", label: "Table height" },
        ]}
      />
      {lightsOn === 0 && !realistic ? (
        <p className="mt-2 text-[12px] text-ink-soft">No lights are on. Switch some on to see what they give you.</p>
      ) : (
        <dl className="mt-2 grid grid-cols-3 gap-1 text-center">
          <Figure label="Average" lux={map.average} />
          <Figure label="Darkest" lux={map.min} />
          <Figure label="Brightest" lux={map.max} />
        </dl>
      )}
      {(lightsOn > 0 || realistic) && <p className="mt-1.5 text-[11.5px] text-ink-soft">On average: {bandOf(map.average).label.toLowerCase()}.</p>}
      <ul className="mt-2 space-y-0.5">
        {LUX_BANDS.map((b, i) => (
          <li key={b.label} className="flex items-center gap-2 text-[11px] text-ink-soft">
            <span className="h-2.5 w-5 shrink-0 rounded-sm" style={{ background: `rgb(${b.color.join(",")})` }} />
            <span className="w-[74px] shrink-0 whitespace-nowrap tabular-nums">{i === 0 ? `under ${b.upTo}` : b.upTo === Infinity ? `${LUX_BANDS[i - 1].upTo}+` : `${LUX_BANDS[i - 1].upTo}–${b.upTo}`} lx</span>
            <span className="truncate">{b.label}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10.5px] leading-snug text-muted">
        {realistic
          ? "Includes the daylight through your windows and door glass at this time of day, with the curtains as they are. "
          : `Daylight adds about ${Math.round(daylightLux(room, room.lighting.daylight).lux)} lx on average on top of this, with the curtains as they are. `}
        Estimated from each bulb&apos;s lumens and distance{realistic ? " and the sky and sun through each pane" : ""}, plus light bounced off pale walls{realistic ? "" : ` (${Math.round(map.bounce)} lx)`}. Shades and furniture shadows aren&apos;t counted.
      </p>
    </div>
  );
}

function Figure({ label, lux }: { label: string; lux: number }) {
  return (
    <div className="rounded-lg bg-panel/70 px-1 py-1">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className="text-[14px] font-semibold tabular-nums text-ink">{Math.round(lux)} lx</dd>
    </div>
  );
}

/** One place to switch every light in the room, with what each one adds. `above`: its button is at the bottom of the screen, among the room's controls. */
export function LightSwitches({ room, above }: { room: Room; above?: boolean }) {
  const garden = isGarden(room);
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const toggle = () => {
    if (open) return setOpen(false);
    // Placed against the screen (not the toolbar) so it always fits: under the button on a
    // wide screen. On a phone it sits along the bottom and leaves the room in sight, so you can
    // watch it change as you switch the lights.
    if (window.innerWidth < 640) {
      setPos({ left: 12, bottom: 12, width: window.innerWidth - 24, maxHeight: Math.max(240, window.innerHeight * 0.42) });
      return setOpen(true);
    }
    const r = ref.current!.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.right - width), window.innerWidth - width - 12);
    if (above) {
      const bottom = window.innerHeight - r.top + 8;
      setPos({ left, bottom, width, maxHeight: Math.max(200, window.innerHeight - bottom - 12) });
      return setOpen(true);
    }
    const top = r.bottom + 8;
    setPos({ left, top, width, maxHeight: Math.max(200, window.innerHeight - top - 12) });
    setOpen(true);
  };
  const lm = useUIStore((s) => s.lightMap);
  const setLightMap = useUIStore((s) => s.setLightMap);
  const realisticOn = useUIStore((s) => s.settings.realisticLighting);
  const switchLights = useProjectStore((s) => s.switchLights);
  const lights = room.furniture.filter(isLight);
  const onCount = lights.filter((f) => lightOf(f).on).length;
  const screens = room.furniture.filter(lightsRoom);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !panelRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {above ? (
        <IconButton label="Each light, curtain and door" active={open} onClick={toggle} className="h-full">
          <SlidersHorizontal className="h-4 w-4" />
        </IconButton>
      ) : (
        <IconButton label={garden ? "Sun and lights" : "Lights and curtains"} active={open || lm.show} onClick={toggle}>
          <Lightbulb className={cx("h-4 w-4", onCount > 0 && "text-accent")} />
        </IconButton>
      )}
      {open && pos && createPortal(
        <div ref={panelRef} style={pos} className="fixed z-50 overflow-y-auto overflow-x-hidden rounded-xl border border-line bg-surface p-3 text-left shadow-float" role="dialog" aria-label="Lights and curtains">
          <div className="mb-3 border-b border-line pb-3">
            {garden ? <WeatherSwitch /> : <RealisticLightingSection room={room} />}
          </div>
          <div className="mb-3 border-b border-line pb-3">
            <p className="mb-2 text-[12.5px] font-semibold text-ink">Season and time of day</p>
            <SunTimeSection room={room} compact />
          </div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-ink">Lights in {room.name}</span>
            <span className="shrink-0 whitespace-nowrap text-[11.5px] text-muted">{onCount} of {lights.length} on</span>
          </div>
          {lights.length === 0 ? (
            <p className="text-[12px] text-muted">{isViewOnly() ? "No lights in this room." : "No lights yet. Add ceiling lights, lamps or spotlights with the Add button."}</p>
          ) : (
            <>
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                <Button size="sm" onClick={() => switchLights(room.id, null, true)}>
                  <Lightbulb className="h-3.5 w-3.5" /> All on
                </Button>
                <Button size="sm" onClick={() => switchLights(room.id, null, false)}>
                  <LightbulbOff className="h-3.5 w-3.5" /> All off
                </Button>
              </div>
              <ul className="max-h-[40vh] space-y-0.5 overflow-y-auto">
                {lights.map((f) => {
                  const name = (x: FurniturePlacement) => lightLabel(x, LAMP_META[lampOf(x)].label);
                  const same = lights.filter((x) => name(x) === name(f));
                  const n = same.length > 1 ? ` ${same.indexOf(f) + 1}` : "";
                  return (
                    <li key={f.id}>
                      <LightRow room={room} id={f.id} label={`${name(f)}${n}`} />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {screens.length > 0 && (
            <ul className="mt-1 space-y-0.5 border-t border-line pt-1">
              {screens.map((t) => {
                const noun = (x: FurniturePlacement) => powerOf(x)!.noun;
                const same = screens.filter((x) => noun(x) === noun(t));
                return (
                  <li key={t.id}>
                    <Switch
                      label={`${noun(t)[0].toUpperCase()}${noun(t).slice(1)}${same.length > 1 ? ` ${same.indexOf(t) + 1}` : ""}`}
                      description={isOn(t) ? "On: it lights the room" : "Off"}
                      checked={isOn(t)}
                      onChange={(on) => useProjectStore.getState().updateFurniture(room.id, t.id, { params: switched(t, on) })}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {!garden && (
          <div className="mt-2 border-t border-line pt-2">
            <p className="mb-1 text-[12px] font-semibold text-ink">Curtains and blinds</p>
            <CurtainControls room={room} quick />
          </div>
          )}
          <div className="mt-2 border-t border-line pt-2">
            <p className="mb-1 text-[12px] font-semibold text-ink">Doors</p>
            <DoorSwitches room={room} />
          </div>
          {!isViewOnly() && (
            <div className="mt-2 border-t border-line pt-2">
              <Button
                size="sm"
                className="w-full"
                onClick={() => {
                  setOpen(false);
                  useUIStore.getState().openSection("lighting");
                }}
              >
                More lighting settings
              </Button>
            </div>
          )}
          {!garden && (
          <div className="mt-2 border-t border-line pt-2">
            <Switch label="Light map" description="Colour the room by how much light lands where" checked={lm.show} onChange={(show) => setLightMap({ show })} />
          </div>
          )}
          {room.lighting.daylight > 0.3 && onCount > 0 && !realisticOn && !garden && <p className="mt-1 text-[11px] text-muted">It&apos;s daytime in this room. Pick Evening or Night above to see your lights on their own.</p>}
        </div>,
        document.body,
      )}
    </div>
  );
}

function LightRow({ room, id, label }: { room: Room; id: string; label: string }) {
  const f = room.furniture.find((x) => x.id === id)!;
  const light = lightOf(f);
  // what this light adds on average to the floor on its own
  const own = React.useMemo(() => (light.on ? lightMap({ ...room, lighting: { ...room.lighting, fixtures: room.lighting.fixtures || 1, overhead: true } }, 0, f.id).average : 0), [room, f.id, light.on]);
  return (
    <Switch
      label={label}
      description={light.on ? `${light.lumens} lm · adds about ${Math.round(own)} lux to the floor` : `${light.lumens} lm · off`}
      checked={light.on}
      onChange={(on) => useProjectStore.getState().switchLights(room.id, f.id, on)}
    />
  );
}
