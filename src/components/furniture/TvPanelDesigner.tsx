"use client";

import * as React from "react";
import { Button, FieldLabel, Section, Segmented, cx } from "@/components/ui";
import type { FurniturePlacement, PanelStyle, ProceduralParams, Room } from "@/lib/types";
import { FURNITURE_PRESETS, typeName } from "@/lib/furniture/catalog";
import { PANEL_LOOKS, PANEL_STYLES, fitPanel, isTvPanel, panelBehind, panelStyleOf, tvOnPanel, unitOnWall, type PanelFit } from "@/lib/furniture/tvPanel";
import { mediaWallBehind } from "@/lib/furniture/mediaWallTv";
import { mountTvOnWall } from "@/lib/furniture/tvMount";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useAddFurniture } from "./useAddFurniture";
import { Row } from "../layout/RightPanel";

/** A small drawing of a panel style. */
function StyleSketch({ id }: { id: PanelStyle }) {
  const bars = (n: number, width: number, rx = 0) => Array.from({ length: n }, (_, i) => <rect key={i} x={2 + (i * 44) / n + (44 / n - width) / 2} y={2} width={width} height={26} rx={rx} />);
  return (
    <svg viewBox="0 0 48 30" className="h-8 w-full" aria-hidden fill="currentColor" stroke="none">
      <rect x={2} y={2} width={44} height={26} opacity={0.18} />
      {id === "slats" && bars(9, 3)}
      {id === "fluted" && <g opacity={0.75}>{bars(7, 5.8, 2.8)}</g>}
      {id === "slabs" && <g opacity={0.6}>{[2, 24.5].map((x) => [2, 15.5].map((y) => <rect key={`${x}${y}`} x={x} y={y} width={21.5} height={12.5} />))}</g>}
      {id === "shaker" && <g fill="none" stroke="currentColor" strokeWidth={1.6}>{[5, 19, 33].map((x) => <rect key={x} x={x} y={5} width={10} height={20} />)}</g>}
      {id === "padded" && <g opacity={0.55}>{bars(4, 10.2, 4)}</g>}
      {id === "plain" && <rect x={2} y={2} width={44} height={26} opacity={0.6} />}
    </svg>
  );
}

const FITS: Array<{ fit: PanelFit; label: string }> = [
  { fit: "tv", label: "Around the TV" },
  { fit: "unit", label: "Unit to ceiling" },
  { fit: "full", label: "Floor to ceiling" },
  { fit: "wall", label: "Whole wall" },
];

/** Design a TV panel: style, material, which way it runs, glow, size, and the TV on it. */
export function TvPanelSection({ room, panel, set, locked }: { room: Room; panel: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const style = panelStyleOf(panel.params);
  const setParams = (patch: Partial<ProceduralParams>) => set({ params: { ...panel.params, ...patch } });
  const on = tvOnPanel(panel, room.furniture);
  const loose = on ? null : (room.furniture.find((o) => o.category === "tv" && !panelBehind(o, room.furniture) && !mediaWallBehind(o, room.furniture)) ?? null);
  const unit = unitOnWall(panel, room);
  const mountHere = () => {
    if (!loose) return;
    // only this panel counts, so the TV goes on the one being designed
    const only = { ...room, furniture: room.furniture.filter((o) => o.category !== "mediaWall" && (!isTvPanel(o) || o.id === panel.id)) };
    useProjectStore.getState().updateFurniture(room.id, loose.id, mountTvOnWall(loose, only).patch);
  };
  const chip = "rounded-lg border text-[11.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <Section title="Design the panel">
      <div className="space-y-4" data-testid="tv-panel-design">
        {loose && (
          <Button size="sm" disabled={locked || !!loose.locked} onClick={mountHere}>
            Put the TV on it
          </Button>
        )}
        <div>
          <FieldLabel>Style</FieldLabel>
          <div className="grid grid-cols-3 gap-1.5">
            {PANEL_STYLES.map((s) => (
              <button key={s.id} aria-pressed={style === s.id} disabled={locked} title={s.hint} onClick={() => setParams({ panelStyle: s.id })} className={cx(chip, "px-1.5 pb-1.5 pt-2", style === s.id ? "border-ink bg-panel text-ink" : "border-line text-ink-soft hover:border-line-strong")}>
                <StyleSketch id={s.id} />
                <span className="mt-1 block">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Material</FieldLabel>
          <div className="grid grid-cols-3 gap-1.5">
            {PANEL_LOOKS.map((l) => {
              const active = panel.color.toLowerCase() === l.color && (panel.finish?.main ?? "plain") === l.main;
              return (
                <button key={l.id} aria-pressed={active} disabled={locked} onClick={() => set({ color: l.color, accentColor: l.accentColor, finish: { ...panel.finish, main: l.main } })} className={cx(chip, "flex min-h-9 items-center gap-1.5 px-1.5 py-1 text-left leading-tight", active ? "border-ink bg-panel text-ink" : "border-line text-ink-soft hover:border-line-strong")}>
                  <span className="h-5 w-5 shrink-0 rounded border border-black/10" style={{ background: l.color }} />
                  <span className="min-w-0">{l.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">Any other colour or finish is under Colours &amp; finishes.</p>
        </div>
        {style !== "plain" && (
          <>
            <Row label="Runs">
              <Segmented ariaLabel="Panel direction" value={panel.params.panelAcross ? "across" : "up"} onChange={(v: "up" | "across") => !locked && setParams({ panelAcross: v === "across" })} options={[{ value: "up", label: "Up and down" }, { value: "across", label: "Side to side" }]} />
            </Row>
            <Row label="Pattern">
              <Segmented ariaLabel="Pattern size" value={panel.params.panelWide ? "wide" : "fine"} onChange={(v: "fine" | "wide") => !locked && setParams({ panelWide: v === "wide" })} options={[{ value: "fine", label: "Narrow" }, { value: "wide", label: "Wide" }]} />
            </Row>
          </>
        )}
        <Row label="Glow behind">
          <Segmented ariaLabel="Glow behind" value={panel.params.panelGlow ?? "off"} onChange={(panelGlow: "off" | "warm" | "cool") => !locked && setParams({ panelGlow })} options={[{ value: "off", label: "Off" }, { value: "warm", label: "Warm" }, { value: "cool", label: "Cool" }]} />
        </Row>
        <div>
          <FieldLabel>Size</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {FITS.filter((x) => (x.fit !== "tv" || on) && (x.fit !== "unit" || unit)).map((x) => (
              <Button
                key={x.fit}
                size="sm"
                disabled={locked}
                onClick={() => {
                  const patch = fitPanel(panel, room, x.fit, on);
                  if (patch) set(patch);
                }}
              >
                {x.label}
              </Button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            {on ? "Move the panel and the TV goes with it." : "A TV dragged over the panel hangs on it."} Anything standing against the wall there{unit ? `, like the ${typeName(unit.category)},` : ""} sits in front of the panel.
          </p>
        </div>
      </div>
    </Section>
  );
}

/** On a TV: add a backboard panel behind it, or go to the one it hangs on. */
export function TvBackboardSection({ room, tv, locked }: { room: Room; tv: FurniturePlacement; locked: boolean }) {
  const add = useAddFurniture();
  const select = useUIStore((s) => s.select);
  const media = mediaWallBehind(tv, room.furniture);
  const panel = panelBehind(tv, room.furniture);
  const addBehind = () => {
    if (tv.params.tvMount !== "wall") useProjectStore.getState().updateFurniture(room.id, tv.id, mountTvOnWall(tv, room, { over: "unit" }).patch);
    select({ kind: "furniture", id: tv.id });
    add(FURNITURE_PRESETS.find((p) => p.id === "tv-panel-slats")!);
  };
  if (media)
    return (
      <Section title="Media wall">
        <Button size="sm" onClick={() => select({ kind: "furniture", id: media.wall.id })}>
          Design the media wall
        </Button>
        <p className="mt-1.5 text-[11px] text-muted">{media.hollow ? "The TV is in its alcove, and goes with it when it moves." : "The TV hangs on the front: it isn't over the alcove, or is too big for it."}</p>
      </Section>
    );
  return (
    <Section title="Backboard panel">
      {panel ? (
        <Button size="sm" onClick={() => select({ kind: "furniture", id: panel.id })}>
          Design the panel
        </Button>
      ) : (
        <>
          <Button size="sm" disabled={locked} onClick={addBehind}>
            Add a panel behind it
          </Button>
          <p className="mt-1.5 text-[11px] text-muted">Slats, stone, panelling or fabric on the wall behind the TV{tv.params.tvMount !== "wall" ? ". This also puts the TV on the wall" : ""}.</p>
        </>
      )}
    </Section>
  );
}
