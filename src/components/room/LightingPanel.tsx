"use client";

import { RoomContextBar } from "./RoomContextBar";
import { DoorSwitches } from "../lighting/DoorSwitches";
import { CompassSection, CurtainControls, RealisticLightingSection, SunTimeSection, WeatherSwitch } from "../lighting/Daylight";

import * as React from "react";
import { Lightbulb, LightbulbOff, Plus } from "lucide-react";
import { Badge, Button, FieldLabel, IconButton, Section, Slider, Switch, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { LAMP_META, LIGHTING_PRESETS, PRESET_ORDER, applyPreset, describeKelvin, editLighting, effectiveLevel, isLight, kelvinToHex, lampOf, lightOf } from "@/lib/lighting";
import type { RoomLighting } from "@/lib/types";
import { useAddFurniture } from "../furniture/useAddFurniture";
import { presetsFor } from "@/lib/furniture/catalog";
import { lightGroups, lightLabel } from "@/lib/furniture/lights";
import { isGarden } from "@/lib/garden/boundaries";

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Scene lighting for the room, and every light fitting in it. */
export function LightingPanel() {
  const room = useActiveRoom();
  const setLighting = useProjectStore((s) => s.setLighting);
  const select = useUIStore((s) => s.select);
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const add = useAddFurniture();
  if (!room) return <p className="p-4 text-[12.5px] text-muted">Create or open a room to light it.</p>;
  const L = room.lighting;
  const garden = isGarden(room);
  const edit = (patch: Partial<Omit<RoomLighting, "preset">>) => setLighting(room.id, editLighting(L, patch));
  const lights = room.furniture.filter(isLight);
  const groups = lightGroups(presetsFor(garden));

  return (
    <div>
      <RoomContextBar what="Lighting" />
      <Section title={garden ? "Weather" : "How it looks"}>{garden ? <WeatherSwitch /> : <RealisticLightingSection room={room} />}</Section>
      <Section title="Sunlight">
        <SunTimeSection room={room} compact />
        <details className="mt-3 rounded-lg border border-line px-3 py-2">
          <summary className="cursor-pointer text-[12px] font-medium text-ink-soft">Fine-tune the sun</summary>
          <div className="mt-3 space-y-3">
          <Slider label="Daylight" value={L.daylight} min={0} max={1.5} step={0.05} format={(v) => (v === 0 ? "Night" : `${Math.round(v * 100)}%`)} onChange={(daylight) => edit({ daylight, sunTime: undefined })} />
          <Slider label="Sun comes from" value={L.sunAzimuthDeg} min={0} max={359} step={5} format={(v) => `${compass(v)} · ${v}°`} onChange={(sunAzimuthDeg) => edit({ sunAzimuthDeg, sunTime: undefined })} />
          <Slider label="Sun height" value={L.sunElevationDeg} min={2} max={75} step={1} format={(v) => `${v}°`} onChange={(sunElevationDeg) => edit({ sunElevationDeg, sunTime: undefined })} />
          <KelvinSlider label="Sunlight colour" value={L.sunKelvin} min={2000} max={7500} onChange={(sunKelvin) => edit({ sunKelvin, sunTime: undefined })} />
        </div>
        </details>
      </Section>

      <Section title={garden ? "Which way the garden faces" : "Which way the room faces"}>
        <CompassSection room={room} />
      </Section>

      {!garden && (
        <>
      <Section title="Curtains and blinds">
        <CurtainControls room={room} />
      </Section>

      <Section title="Doors">
        <DoorSwitches room={room} />
      </Section>

      <Section title="Mood presets">
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Lighting preset">
          {PRESET_ORDER.map((id) => {
            const meta = LIGHTING_PRESETS[id];
            const active = L.preset === id;
            return (
              <button
                key={id}
                role="radio"
                aria-checked={active}
                onClick={() => setLighting(room.id, applyPreset(id))}
                className={cx("rounded-lg border px-2.5 py-2 text-left", active ? "border-accent bg-accent-soft/60 ring-2 ring-accent/20" : "border-line hover:border-line-strong")}
              >
                <span className="block text-[12.5px] font-medium text-ink">{meta.label}</span>
                <span className="block text-[11px] leading-snug text-muted">{meta.description}</span>
              </button>
            );
          })}
        </div>
        {L.preset === "custom" && <p className="mt-2 text-[11.5px] text-muted">Custom: adjusted from a preset.</p>}
      </Section>

      <Section title="Room">
        <div className="space-y-3">
          {!realistic && <Slider label="Fill light" value={L.ambient} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(ambient) => edit({ ambient })} />}
          <Slider label="Light fittings" value={L.fixtures} min={0} max={1.5} step={0.05} format={(v) => (v === 0 ? "All off" : `${Math.round(v * 100)}%`)} onChange={(fixtures) => edit({ fixtures })} />
          <Switch label="Overhead lights" description="Ceiling lights, pendants and spotlights" checked={L.overhead} onChange={(overhead) => edit({ overhead })} />
          {realistic ? (
            <p className="text-[11px] text-muted">Fill light and exposure are fixed in realistic lighting, so a dark room stays dark.</p>
          ) : (
            <Slider label="Exposure" value={L.exposure} min={0.5} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(exposure) => edit({ exposure })} />
          )}
        </div>
      </Section>
        </>
      )}

      <Section title="Light fittings" action={<Badge>{lights.length}</Badge>}>
        {lights.length === 0 ? (
          <p className="mb-3 text-[12px] text-muted">No lights yet. Add one below; each has its own switch, brightness and colour.</p>
        ) : (
          <ul className="mb-3 space-y-1.5" data-testid="light-list">
            {lights.map((f) => {
              const light = lightOf(f);
              const level = effectiveLevel(f, L);
              const meta = LAMP_META[lampOf(f)];
              return (
                <li key={f.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5">
                  <IconButton size="sm" label={light.on ? `Turn ${f.name} off` : `Turn ${f.name} on`} active={light.on} onClick={() => useProjectStore.getState().switchLights(room.id, f.id, !light.on)}>
                    {light.on ? <Lightbulb className="h-3.5 w-3.5 text-accent" /> : <LightbulbOff className="h-3.5 w-3.5" />}
                  </IconButton>
                  <button onClick={() => select({ kind: "furniture", id: f.id })} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[12.5px] text-ink">{f.name}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {lightLabel(f, meta.label)} · {light.lumens} lm · {light.kelvin} K
                      {light.on && level === 0 ? (meta.overhead && !L.overhead ? " · overhead lights off" : " · fittings dimmed to 0") : ""}
                    </span>
                  </button>
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ background: kelvinToHex(light.kelvin), opacity: level > 0 ? 1 : 0.3 }} />
                </li>
              );
            })}
          </ul>
        )}
        <FieldLabel>Add a light</FieldLabel>
        <div className="space-y-2.5">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 text-[11px] text-muted">{g.label}</p>
              <div className={cx("grid gap-1.5", g.label === "Pictures" ? "grid-cols-1" : "grid-cols-2")}>
                {g.items.map((p) => (
                  <Button key={p.id} size="sm" onClick={() => add(p)} className="h-auto min-h-8 justify-start whitespace-normal py-1 text-left">
                    <Plus className="h-3.5 w-3.5 shrink-0" /> {p.name}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

export function KelvinSlider({ label, value, onChange, min = 1800, max = 6500 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <Slider label={label} value={value} min={min} max={max} step={100} format={(v) => `${v} K · ${describeKelvin(v)}`} onChange={onChange} />
      <div className="mt-1 h-1.5 rounded-full" style={{ background: `linear-gradient(to right, ${kelvinToHex(min)}, ${kelvinToHex((min + max) / 2)}, ${kelvinToHex(max)})` }} />
    </div>
  );
}
