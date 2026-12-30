"use client";

import * as React from "react";
import { FieldLabel, NumberField, Section, Segmented, Select, Switch, cx } from "@/components/ui";
import { HEAD_SIZES, WALK_IN_DESIGNS, WALK_IN_OPTIONS, applyWalkInDesign, currentWalkInDesign, panelCm, panelRange, walkInOf, type WalkInChoices } from "@/lib/furniture/walkIn";
import type { FurniturePlacement, WalkIn } from "@/lib/types";
import { Row } from "../layout/RightPanel";

/** The panel's sections for a walk-in shower: ready-made ones, then each thing about it that can be chosen. */
export function WalkInSection({ f, set, locked }: { f: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const c = walkInOf(f);
  const now = currentWalkInDesign(f);
  const change = (patch: WalkIn) => !locked && set({ params: { ...f.params, walkIn: { ...f.params.walkIn, ...patch } } });
  const pick = <K extends keyof typeof WALK_IN_OPTIONS>(key: K, label: string, options: ReadonlyArray<{ value: WalkInChoices[K]; label: string }> = WALK_IN_OPTIONS[key] as never, onPick: (v: WalkInChoices[K]) => void = (v) => change({ [key]: v })) => (
    <Row label={label}>
      {options.length > 3 ? (
        <Select<string> ariaLabel={label} value={c[key] as string} disabled={locked} options={options as never} onChange={(v) => onPick(v as WalkInChoices[K])} />
      ) : (
        <Segmented<string> ariaLabel={label} value={c[key] as string} options={options as never} onChange={(v) => !locked && onPick(v as WalkInChoices[K])} />
      )}
    </Row>
  );
  const glazed = c.layout !== "open";
  const [lo, hi] = panelRange(f);
  const group = (title: string, children: React.ReactNode) => (
    <div role="group" aria-label={title} className="space-y-3 border-t border-line pt-3">
      <FieldLabel>{title}</FieldLabel>
      {children}
    </div>
  );
  return (
    <Section title="Shower design">
      <div className="space-y-3" data-testid="walk-in-section">
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Ready-made showers">
          {WALK_IN_DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              disabled={locked}
              aria-pressed={now === d.id}
              onClick={() => set(applyWalkInDesign(f, d))}
              className={cx("flex h-9 items-center gap-2 rounded-lg border px-2 text-left text-[12px] font-medium disabled:opacity-40", now === d.id ? "border-accent bg-accent-soft/50 text-ink" : "border-line text-ink-soft hover:border-line-strong")}
            >
              <span className="flex shrink-0" aria-hidden>
                {[d.parts?.lining?.color ?? d.color, d.accentColor].map((colour, i) => (
                  <span key={i} className={cx("h-4 w-4 rounded-full border border-black/15", i > 0 && "-ml-1.5")} style={{ background: colour }} />
                ))}
              </span>
              {d.label}
            </button>
          ))}
        </div>
        {group("Glass", (
          <>
            {pick("layout", "Where the glass is")}
            {glazed && (
              <>
                {pick("glass", "Kind of glass")}
                {pick("frame", "Frame")}
                {pick("brace", "Support bar")}
                <NumberField label={c.layout === "pair" ? "Length of each panel" : "Length of the front glass"} value={Math.round(panelCm(f))} min={Math.round(lo)} max={Math.floor(hi)} disabled={locked} onCommit={(v) => change({ panelCm: v })} />
                <Switch label="Towel rail on the glass" checked={c.towelRail} disabled={locked} onChange={(towelRail) => change({ towelRail })} />
              </>
            )}
          </>
        ))}
        {group("Shower", (
          <>
            {pick("set", "Kind of shower")}
            {c.set !== "hand" && (
              <>
                {pick("head", "Shower head")}
                <Row label="Head size, cm">
                  <Segmented<string> ariaLabel="Head size, cm" value={String(c.headCm)} options={HEAD_SIZES.map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => change({ headCm: Number(v) })} />
                </Row>
              </>
            )}
            {c.layout !== "corner" && pick("at", "On the")}
          </>
        ))}
        {group("Floor", (
          <>
            {pick("tray", "Tray")}
            {pick("drain", "Drain")}
            <Switch label="Timber slats to stand on" checked={c.slats} disabled={locked} onChange={(slats) => change({ slats })} />
          </>
        ))}
        {group("Walls and storage", (
          <>
            {pick("lining", "Lined walls", c.layout === "corner" ? WALK_IN_OPTIONS.lining.filter((o) => o.value !== "both") : WALK_IN_OPTIONS.lining, (lining) => change({ lining, ...(lining === "none" && c.store === "niche" && { store: "none" as const }) }))}
            {c.lining !== "none" && pick("tiles", "Tiles")}
            {pick("store", "Shelves")}
            {c.store !== "none" && <Switch label="Bottles on them" checked={c.bottles} disabled={locked} onChange={(bottles) => change({ bottles })} />}
            {pick("seat", "Seat")}
          </>
        ))}
        <p className="text-[11px] text-muted">Colours and materials for the tray, metalwork, tiles, grout and seat are under Materials &amp; colours.</p>
      </div>
    </Section>
  );
}
