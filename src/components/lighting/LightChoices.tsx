"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Flame, LampFloor, Lightbulb, LightbulbOff, ListChecks } from "lucide-react";
import { Button, cx } from "@/components/ui";
import type { LightChoice } from "@/lib/lighting";
import { lightChoices, namedLights, roomControls } from "@/lib/roomControls";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";

const CHOICES: Record<LightChoice, { label: string; short: string; icon: React.ElementType }> = {
  all: { label: "All lights", short: "All on", icon: Lightbulb },
  lamps: { label: "Only lamps", short: "Lamps", icon: LampFloor },
  none: { label: "Lights off", short: "All off", icon: LightbulbOff },
};

function useLightChoices(room: Room) {
  const controlRoom = useProjectStore((s) => s.controlRoom);
  const { choices, now } = React.useMemo(() => lightChoices(room), [room]);
  const { candles } = React.useMemo(() => roomControls(room), [room]);
  return { choices, now, candles, choose: (lights: LightChoice) => controlRoom(room.id, { lights }), light: (candlesOn: boolean) => controlRoom(room.id, { candlesOn }) };
}

/** Opens from the button inside it: all the lights, only the lamps or none, the candles, and a fold with each light to pick from. */
export function LightsMenu({ room, children }: { room: Room; children: React.ReactElement }) {
  const { choices, now, candles, choose, light } = useLightChoices(room);
  const switchLights = useProjectStore((s) => s.switchLights);
  const [picking, setPicking] = React.useState(false);
  const lights = React.useMemo(() => namedLights(room), [room]);
  const groups = [
    { label: "Lamps", lights: lights.filter((l) => !l.overhead) },
    { label: "Ceiling lights", lights: lights.filter((l) => l.overhead) },
  ].filter((g) => g.lights.length > 0);
  // the menu stays open, so you can go on picking
  const stay = (e: Event) => e.preventDefault();
  const item = "flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink outline-none data-[highlighted]:bg-panel data-[disabled]:cursor-default data-[disabled]:text-muted sm:h-9";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} aria-label="Choose the lights" className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.RadioGroup value={now ?? ""} onValueChange={(v) => choose(v as LightChoice)}>
            {choices.map((id) => {
              const { label, icon: Icon } = CHOICES[id];
              return (
                <DropdownMenu.RadioItem key={id} value={id} className={item}>
                  <Icon className="h-4 w-4 shrink-0 text-ink-soft" /> <span className="flex-1">{label}</span>
                  <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-accent" /></DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>
          {lights.length > 1 && (
            <DropdownMenu.Item className={item} aria-expanded={picking} onSelect={(e) => (stay(e), setPicking(!picking))}>
              <ListChecks className="h-4 w-4 shrink-0 text-ink-soft" /> <span className="flex-1">Pick lights</span>
              <span className="text-[11.5px] tabular-nums text-muted">{lights.filter((l) => l.on).length} of {lights.length} on</span>
              <ChevronDown className={cx("h-4 w-4 shrink-0 text-ink-soft transition-transform", picking && "rotate-180")} />
            </DropdownMenu.Item>
          )}
          {picking && lights.length > 1 && (
            <div className="max-h-[32vh] overflow-y-auto" data-testid="pick-lights">
              {groups.map((g) => (
                <DropdownMenu.Group key={g.label} aria-label={g.label}>
                  {groups.length > 1 && <DropdownMenu.Label className="px-2.5 pb-0.5 pt-1.5 text-[11px] text-muted">{g.label}</DropdownMenu.Label>}
                  {g.lights.map((l) => (
                    <DropdownMenu.CheckboxItem key={l.id} checked={l.on} onSelect={stay} onCheckedChange={(on) => switchLights(room.id, l.id, on, true)} className={item}>
                      {l.on ? <Lightbulb className="h-4 w-4 shrink-0 text-accent" /> : <LightbulbOff className="h-4 w-4 shrink-0 text-muted" />}
                      <span className="min-w-0 flex-1 truncate">{l.name}</span>
                      <span aria-hidden className={cx("flex h-[18px] w-8 shrink-0 items-center rounded-full p-0.5 transition-colors", l.on ? "justify-end bg-ink" : "bg-line")}>
                        <span className="h-3.5 w-3.5 rounded-full bg-surface" />
                      </span>
                    </DropdownMenu.CheckboxItem>
                  ))}
                </DropdownMenu.Group>
              ))}
            </div>
          )}
          {choices.length > 0 && <DropdownMenu.Separator className="mx-2 my-1 h-px bg-line" />}
          <DropdownMenu.CheckboxItem checked={candles.on > 0} disabled={!candles.count} onCheckedChange={light} className={item}>
            <Flame className={cx("h-4 w-4 shrink-0", candles.on ? "text-accent" : "text-ink-soft")} />
            <span className="flex-1">{candles.count ? "Candles" : "No candles here"}</span>
            <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-accent" /></DropdownMenu.ItemIndicator>
          </DropdownMenu.CheckboxItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The same choices as a row of buttons, for the list of every light. */
export function LightButtons({ room }: { room: Room }) {
  const { choices, now, candles, choose, light } = useLightChoices(room);
  if (!choices.length && !candles.count) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Choose the lights">
      {choices.map((id) => {
        const { short, icon: Icon } = CHOICES[id];
        return (
          <Button key={id} size="sm" aria-pressed={now === id} onClick={() => choose(id)} className={cx("flex-1 whitespace-nowrap", now === id && "border-ink")}>
            <Icon className="h-3.5 w-3.5" /> {short}
          </Button>
        );
      })}
      {candles.count > 0 && (
        <Button size="sm" aria-pressed={candles.on > 0} onClick={() => light(!candles.on)} className={cx("flex-1 whitespace-nowrap", candles.on > 0 && "border-ink")}>
          <Flame className={cx("h-3.5 w-3.5", candles.on > 0 && "text-accent")} /> Candles
        </Button>
      )}
    </div>
  );
}
