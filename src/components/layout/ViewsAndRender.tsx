"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bookmark, Download, Sparkles, Trash2 } from "lucide-react";
import { Button, Dialog, Segmented, Tooltip, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

const MODE_LABEL = { orbit: "3D", dollhouse: "Dollhouse", top: "Top", walk: "Eye level" } as const;

/** Saved camera positions for the room: save the current view, jump back to one. */
export function SavedViewsMenu() {
  const room = useActiveRoom()!;
  const viewMode = useUIStore((s) => s.viewMode);
  const projection = useUIStore((s) => s.projection);
  const goToView = useUIStore((s) => s.goToView);
  const addView = useProjectStore((s) => s.addView);
  const deleteView = useProjectStore((s) => s.deleteView);
  const save = async () => {
    if (viewMode === "plan" || viewMode === "house") return;
    const { currentCamera } = await import("../viewport/Viewport3D");
    const cam = currentCamera();
    if (!cam) return;
    const n = room.views.length + 1;
    addView(room.id, { name: `${MODE_LABEL[viewMode]} view ${n}`, mode: viewMode, projection, ...cam });
  };
  return (
    <DropdownMenu.Root>
      <Tooltip content="Saved views">
        <DropdownMenu.Trigger asChild>
          <button aria-label="Saved views" className={cx("inline-flex h-8 items-center gap-1 rounded-lg px-2 text-ink-soft hover:bg-panel hover:text-ink", room.views.length > 0 && "text-ink")}>
            <Bookmark className="h-4 w-4" />
            <span className="text-[12px] font-medium">Saved views</span>
            {room.views.length > 0 && <span className="text-[11.5px] font-medium tabular-nums">({room.views.length})</span>}
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 w-64 rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Item
            disabled={viewMode === "plan"}
            onSelect={save}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] font-medium outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-panel"
          >
            <Bookmark className="h-3.5 w-3.5" /> Save this view
          </DropdownMenu.Item>
          {room.views.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
          {room.views.map((v) => (
            <DropdownMenu.Item key={v.id} onSelect={() => goToView(v)} className="group flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel">
              <span className="flex-1 truncate">{v.name}</span>
              <button
                aria-label={`Delete ${v.name}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  deleteView(room.id, v.id);
                }}
                className="rounded p-1 text-muted hover:bg-line hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </DropdownMenu.Item>
          ))}
          {room.views.length === 0 && <p className="px-2 py-1.5 text-[11.5px] text-muted">Move the camera where you like it, then save the view to come back to it or compare it later.</p>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Opens the render dialog. */
export function RenderButton({ compact }: { compact?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const viewMode = useUIStore((s) => s.viewMode);
  return (
    <>
      <Tooltip content="High-quality render of this view">
        <button aria-label="Render" disabled={viewMode === "plan"} onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink disabled:opacity-40">
          <Sparkles className="h-4 w-4" />
          <span className={compact ? "hidden sm:inline" : undefined}>{compact ? "Picture" : "High-quality render"}</span>
        </button>
      </Tooltip>
      <RenderDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function RenderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const room = useActiveRoom();
  const render = useUIStore((s) => s.render);
  const startRender = useUIStore((s) => s.startRender);
  const closeRender = useUIStore((s) => s.closeRender);
  const [scale, setScale] = React.useState(String(render.scale));
  const close = (v: boolean) => {
    if (!v && render.status === "rendering") return;
    if (!v) closeRender();
    onOpenChange(v);
  };
  const download = () => {
    if (!render.url) return;
    const a = document.createElement("a");
    a.href = render.url;
    a.download = `${(room?.name ?? "room").replace(/[^\w-]+/g, "-").toLowerCase()}-render.png`;
    a.click();
  };
  return (
    <Dialog open={open} onOpenChange={close} title="Render this view" description="Renders the current camera view with ambient occlusion, softer shadows and shadows from your brightest lights. It takes a few seconds." width="max-w-2xl">
      {render.status === "done" && render.url ? (
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={render.url} alt="Rendered view of the room" className="w-full rounded-lg border border-line" />
          <p className="text-[12px] text-muted">
            {render.width} × {render.height} px
          </p>
          <div className="flex gap-2">
            <Button variant="primary" onClick={download}>
              <Download className="h-4 w-4" /> Download PNG
            </Button>
            <Button onClick={() => startRender(Number(scale))}>Render again</Button>
            <Button variant="ghost" onClick={() => close(false)}>
              Close
            </Button>
          </div>
        </div>
      ) : render.status === "rendering" ? (
        <div className="flex items-center gap-3 py-6 text-[13px] text-ink-soft" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" /> Rendering…
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-[12px] font-medium text-ink">Resolution</p>
            <Segmented<string>
              ariaLabel="Render resolution"
              value={scale}
              onChange={setScale}
              options={[
                { value: "1", label: "Screen" },
                { value: "2", label: "2× sharper" },
                { value: "3", label: "3× (large)" },
              ]}
            />
            <p className="mt-1.5 text-[11.5px] text-muted">Same framing as the viewport. Very large renders are limited by your device&apos;s graphics memory.</p>
          </div>
          <Button variant="primary" onClick={() => startRender(Number(scale))}>
            <Sparkles className="h-4 w-4" /> Render
          </Button>
        </div>
      )}
    </Dialog>
  );
}
