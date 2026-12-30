"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Flame, LampFloor, Lightbulb, LightbulbOff } from "lucide-react";
import { Button, cx } from "@/components/ui";
import type { LightChoice } from "@/lib/lighting";
import { lightChoices, roomControls } from "@/lib/roomControls";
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

/** Opens from the button inside it: all the lights, only the lamps or none, and the candles. */
export function LightsMenu({ room, children }: { room: Room; children: React.ReactElement }) {
  const { choices, now, candles, choose, light } = useLightChoices(room);
  const item = "flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink outline-none data-[highlighted]:bg-panel data-[disabled]:cursor-default data-[disabled]:text-muted sm:h-9";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} aria-label="Choose the lights" className="z-50 w-48 rounded-xl border border-line bg-surface p-1 shadow-float">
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
