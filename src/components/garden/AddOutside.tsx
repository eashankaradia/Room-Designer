"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CarFront, ChevronDown, Flower2, Trees, Warehouse } from "lucide-react";
import { Button } from "@/components/ui";
import { CreateGarageDialog } from "./GarageForm";
import { CreateGardenDialog } from "./GardenForm";

type Place = "garden" | "frontGarden" | "driveway" | "garage";
const PLACES: Array<{ id: Place; label: string; hint: string; icon: React.ElementType }> = [
  { id: "garden", label: "Garden", hint: "Behind the house", icon: Trees },
  { id: "frontGarden", label: "Front garden", hint: "With the road and pavement", icon: Flower2 },
  { id: "driveway", label: "Driveway", hint: "To park the cars", icon: CarFront },
  { id: "garage", label: "Garage", hint: "With a door that opens up", icon: Warehouse },
];

/** Add a place outside the house: a garden, front garden, driveway or garage. */
export function AddOutside({ size }: { size?: "sm" }) {
  const [adding, setAdding] = React.useState<Place | null>(null);
  const close = (open: boolean) => !open && setAdding(null);
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button size={size} aria-label="Add outside">
            <Trees className={size ? "h-3.5 w-3.5" : "h-4 w-4"} /> Outside <ChevronDown className="h-3.5 w-3.5 text-muted" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content sideOffset={6} align="end" collisionPadding={8} className="z-50 w-60 rounded-xl border border-line bg-surface p-1 shadow-float">
            {PLACES.map(({ id, label, hint, icon: Icon }) => (
              <DropdownMenu.Item key={id} onSelect={() => setAdding(id)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[13px] font-medium text-ink">{label}</span>
                  <span className="block text-[11.5px] text-muted">{hint}</span>
                </span>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <CreateGardenDialog open={adding === "garden"} onOpenChange={close} />
      <CreateGardenDialog what="frontGarden" open={adding === "frontGarden"} onOpenChange={close} />
      <CreateGardenDialog what="driveway" open={adding === "driveway"} onOpenChange={close} />
      <CreateGarageDialog open={adding === "garage"} onOpenChange={close} />
    </>
  );
}
