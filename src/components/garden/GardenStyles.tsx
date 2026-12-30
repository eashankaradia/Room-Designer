"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { Button, Dialog, Segmented } from "@/components/ui";
import { GARDEN_STYLES, layOut, restyle, type GardenStyleId } from "@/lib/garden/styles";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { Room } from "@/lib/types";
import { RoomPlanFit } from "../house/HouseView";

type Layout = "mine" | "new";

export function GardenStylesButton({ room, className }: { room: Room; className?: string }) {
  const [open, setOpen] = React.useState(false);
  if (isViewOnly()) return null;
  return (
    <>
      <Button size="sm" className={className} onClick={() => setOpen(true)}>
        <Sparkles className="h-3.5 w-3.5" /> Try a garden style
      </Button>
      {open && <StylesDialog room={room} onClose={() => setOpen(false)} />}
    </>
  );
}

function StylesDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const rooms = useProjectStore((s) => s.rooms);
  // a garden with nothing laid in it has no layout to keep
  const laidOut = room.furniture.some((f) => f.category === "gardenArea");
  const [layout, setLayout] = React.useState<Layout>(laidOut ? "mine" : "new");
  const looks = React.useMemo(() => {
    const home = rooms.filter((r) => r.projectId === room.projectId);
    let n = 0;
    return GARDEN_STYLES.map((s) => ({ s, shown: { ...room, ...(layout === "mine" ? restyle(room, s.id) : layOut(room, home, s.id, () => `look${n++}`)) } }));
  }, [room, rooms, layout]);
  const use = (id: GardenStyleId) => {
    useUIStore.getState().select(null);
    useProjectStore.getState().addStyledDesign(room.id, id, layout);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title="Garden styles" description="Each opens as a new design, so the one you have now stays as it is." width="max-w-4xl">
      <div data-testid="garden-styles">
        <Segmented<Layout>
          ariaLabel="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "mine", label: "Keep my layout" },
            { value: "new", label: "Lay it out for me" },
          ]}
        />
        <p className="mb-3 mt-2 text-[12px] text-muted">
          {layout === "mine" ? "The same places, sizes and plants, in the style's paving, fences and furniture colours." : "A new layout to fit your garden's shape, with planting, seating and lights."} Anything you own or have locked stays put.
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {looks.map(({ s, shown }) => (
            <li key={s.id}>
              <button onClick={() => use(s.id)} className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-line text-left transition-colors hover:border-accent focus-visible:border-accent" data-style={s.id}>
                <span className="block w-full bg-panel p-2">
                  <RoomPlanFit room={shown} className="h-40 w-full" />
                </span>
                <span className="px-3 pb-3 pt-2">
                  <span className="block text-[13.5px] font-medium text-ink">{s.name}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{s.words}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
