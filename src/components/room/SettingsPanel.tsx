"use client";

import * as React from "react";
import { Download, Maximize, Upload } from "lucide-react";
import { useActiveRoom } from "@/lib/store/projectStore";
import { RenderButton, SavedViewsMenu } from "../layout/ViewsAndRender";
import { Button, NumberField, Section, Segmented, Switch } from "@/components/ui";
import { useUIStore } from "@/lib/store/uiStore";
import { defaultHousePlacements, migrateRoomV5 } from "@/lib/designs";
import { migrateRoomV4, useProjectStore } from "@/lib/store/projectStore";
import type { Product, Project, Room } from "@/lib/types";
import { nanoid } from "nanoid";

export function SettingsPanel() {
  const settings = useUIStore((s) => s.settings);
  const update = useUIStore((s) => s.updateSettings);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  const exportData = () => {
    const { projects, rooms, products, activeProjectId } = useProjectStore.getState();
    const project = projects.find((p) => p.id === activeProjectId);
    if (!project) return;
    const projectRooms = rooms.filter((r) => r.projectId === project.id);
    const used = new Set(projectRooms.flatMap((r) => r.furniture.map((f) => f.productId).filter(Boolean)));
    // Uploaded photos and 3D files stay in this browser; product links and remote images are included.
    const data = { format: "room-designer/v1", exportedAt: new Date().toISOString(), project, rooms: projectRooms, products: products.filter((p) => used.has(p.id)).map((p) => ({ ...p, imageKeys: [] })) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^\w-]+/g, "-").toLowerCase() || "project"}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importData = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as { format?: string; project?: Project; rooms?: Room[]; products?: Product[] };
      if (data.format !== "room-designer/v1" || !data.project || !Array.isArray(data.rooms)) throw new Error("Not a Room Designer export");
      const projectId = nanoid();
      const project: Project = { ...data.project, id: projectId, name: `${data.project.name} (imported)` };
      // Reference images live in this browser's storage and are not part of the export.
      const v4 = data.rooms.map(migrateRoomV4).map((r) => ({ ...r, furniture: r.furniture ?? [] }));
      const places = defaultHousePlacements(v4);
      // furniture ids are kept: designs in the file refer to them; ids only need to be unique within a room
      const rooms: Room[] = v4.map((r) => ({ ...migrateRoomV5(r, places.get(r.id)), id: nanoid(), projectId, photos: [], floorPlan: undefined }));
      useProjectStore.setState((s) => {
        // products keep their ids so placements still point at them; ones already in the library are kept as they are
        const known = new Set(s.products.map((p) => p.id));
        const products = (Array.isArray(data.products) ? data.products : []).filter((p) => p && p.id && !known.has(p.id));
        return { projects: [...s.projects, project], rooms: [...s.rooms, ...rooms], products: [...products, ...s.products], activeProjectId: projectId, activeRoomId: rooms[0]?.id ?? null };
      });
      setMessage(`Imported ${rooms.length} room${rooms.length === 1 ? "" : "s"}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Import failed");
    }
  };

  return (
    <div>
      <ViewSection />
      <Section title="Walkthrough">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Eye height" value={settings.eyeHeightCm} min={50} max={250} onCommit={(v) => update({ eyeHeightCm: v })} />
          <NumberField label="Walk speed" unit="cm/s" value={settings.walkSpeedCmPerSec} min={20} max={600} onCommit={(v) => update({ walkSpeedCmPerSec: v })} />
          <NumberField label="Turning speed" unit="°/s" value={settings.walkTurnDegPerSec} min={20} max={240} onCommit={(v) => update({ walkTurnDegPerSec: v })} />
        </div>
      </Section>
      <Section title="Furniture">
        <Switch label="Snapping" description="Snap pieces to walls, the room centre and each other while dragging. Hold Alt to skip." checked={settings.snapping} onChange={(v) => update({ snapping: v })} />
        <Switch
          label="Let things float"
          description="Leave pieces in mid-air where you put them. When off, a moved piece always rests on the floor, on furniture or on the stairs, and things on top go with it."
          checked={settings.floating}
          onChange={(v) => update({ floating: v })}
        />
      </Section>
      <Section title="Display">
        <Switch label="Shadows" checked={settings.shadows} onChange={(v) => update({ shadows: v })} />
        <Switch label="Measurement grid" description="10 cm cells, 1 m sections" checked={settings.showGrid} onChange={(v) => update({ showGrid: v })} />
        <Switch label="Measurements" checked={settings.showDimensions} onChange={(v) => update({ showDimensions: v })} />
        <Switch label="Storage labels" description="Say in the 3D view what's inside each cupboard, wardrobe and chest. Off, it's only listed when you tap the piece." checked={settings.storageLabelsOn} onChange={(v) => update({ storageLabelsOn: v })} />
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[13px]">Render quality</span>
          <Segmented
            ariaLabel="Render quality"
            value={settings.quality}
            onChange={(v) => update({ quality: v })}
            options={[
              { value: "balanced", label: "Balanced" },
              { value: "high", label: "High" },
            ]}
          />
        </div>
      </Section>
      <Section title="Keyboard shortcuts">
        <Shortcuts />
      </Section>
      <Section title="Data">
        <p className="mb-3 text-[12px] text-muted">
          Work is saved automatically in this browser, and to your account when you sign in (tap your picture at the top right). Export a backup of the current project, or import one.
        </p>
        <div className="flex gap-2">
          <Button size="sm" onClick={exportData}>
            <Download className="h-3.5 w-3.5" /> Export project
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Import
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importData(f);
              e.target.value = "";
            }}
          />
        </div>
        {message && <p className="mt-2 text-[12px] text-ink-soft">{message}</p>}
      </Section>
    </div>
  );
}

/** Camera options that used to sit on the view: projection, ceiling, saved views, render and reset. */
function ViewSection() {
  const room = useActiveRoom();
  const projection = useUIStore((s) => s.projection);
  const setProjection = useUIStore((s) => s.setProjection);
  const showCeiling = useUIStore((s) => s.showCeiling);
  const setShowCeiling = useUIStore((s) => s.setShowCeiling);
  const requestFrame = useUIStore((s) => s.requestFrame);
  if (!room) return null;
  return (
    <Section title="View">
      <div className="space-y-3" data-testid="view-settings">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px]">3D projection</span>
          <Segmented
            ariaLabel="3D projection"
            value={projection}
            onChange={setProjection}
            options={[
              { value: "perspective", label: "Perspective" },
              { value: "orthographic", label: "Orthographic" },
            ]}
          />
        </div>
        <Switch label="Show the ceiling" description="In the 3D views (always on when walking round)" checked={showCeiling} onChange={setShowCeiling} />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" onClick={requestFrame}>
            <Maximize className="h-3.5 w-3.5" /> Reset view
          </Button>
          <span className="rounded-lg border border-line">
            <SavedViewsMenu />
          </span>
          <span className="rounded-lg border border-line">
            <RenderButton />
          </span>
        </div>
        <p className="text-[11px] text-muted">Press F to reset the view at any time.</p>
      </div>
    </Section>
  );
}

const SHORTCUTS: Array<[string, string]> = [
  ["1 to 6", "3D, overhead, straight down, walk, plan, house"],
  ["Arrows or W A S D", "Walk and step sideways, in the walk view (Shift to hurry)"],
  ["Q E, R F", "Turn your head left and right, up and down, when walking"],
  ["Enter, M", "Use what you point at, and look with the mouse, when walking"],
  ["F", "Fit the room back in view"],
  ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"],
  ["Esc", "Deselect"],
  ["Arrows", "Nudge the selected piece 1 cm (Shift: 10 cm)"],
  ["R / Shift+R", "Turn the selected piece 90°"],
  ["G / S", "Move / resize handles"],
  ["Ctrl+D", "Duplicate the selected piece"],
  ["Delete", "Delete what's selected"],
  ["Alt while dragging", "Don't snap"],
];

/** The keyboard shortcuts, for a laptop or a keyboard on a tablet. */
function Shortcuts() {
  return (
    <dl className="space-y-1.5 text-[12px]" data-testid="shortcuts">
      {SHORTCUTS.map(([keys, what]) => (
        <div key={keys} className="flex gap-3">
          <dt className="w-[8.5rem] shrink-0 font-medium text-ink">{keys}</dt>
          <dd className="text-ink-soft">{what}</dd>
        </div>
      ))}
    </dl>
  );
}
