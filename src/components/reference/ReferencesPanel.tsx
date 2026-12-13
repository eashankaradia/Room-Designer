"use client";

import * as React from "react";
import { Eye, EyeOff, ImagePlus, Map as MapIcon, Trash2 } from "lucide-react";
import { Button, IconButton, NumberField, Section, Slider, Switch, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { deleteImage, getImageUrl, saveImage } from "@/lib/images";

export function useImageUrl(key: string | undefined) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    if (!key) return setUrl(null);
    getImageUrl(key).then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [key]);
  return url;
}

function Thumb({ imageKey, name, active, onToggle, onDelete }: { imageKey: string; name: string; active: boolean; onToggle: () => void; onDelete: () => void }) {
  const url = useImageUrl(imageKey);
  return (
    <div className={cx("group relative overflow-hidden rounded-lg border", active ? "border-accent ring-2 ring-accent/25" : "border-line")}>
      <button onClick={onToggle} className="block w-full" aria-label={active ? `Hide ${name}` : `Show ${name}`}>
        <div className="aspect-[4/3] w-full bg-panel bg-cover bg-center" style={{ backgroundImage: url ? `url(${url})` : undefined }} />
      </button>
      <div className="flex items-center gap-1 px-1.5 py-1">
        {active ? <Eye className="h-3 w-3 text-accent" /> : <EyeOff className="h-3 w-3 text-muted" />}
        <span className="flex-1 truncate text-[11px] text-ink-soft">{name}</span>
        <IconButton size="sm" label="Delete photo" onClick={onDelete} className="h-5 w-5">
          <Trash2 className="h-3 w-3" />
        </IconButton>
      </div>
    </div>
  );
}

export function ReferencesPanel() {
  const room = useActiveRoom();
  const { addPhoto, removePhoto, setFloorPlan, updateFloorPlan } = useProjectStore.getState();
  const activePhotoId = useUIStore((s) => s.activePhotoId);
  const setActivePhoto = useUIStore((s) => s.setActivePhoto);
  const setViewMode = useUIStore((s) => s.setViewMode);
  const photoInput = React.useRef<HTMLInputElement>(null);
  const planInput = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  if (!room) return <p className="p-4 text-[12.5px] text-muted">Create or open a room to add reference images.</p>;

  const onPhotos = async (files: FileList | null) => {
    setError(null);
    for (const file of Array.from(files ?? [])) {
      try {
        const imageKey = await saveImage(file);
        addPhoto(room.id, { imageKey, name: file.name.replace(/\.[^.]+$/, "") });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed");
      }
    }
  };

  const onPlan = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const imageKey = await saveImage(file);
      if (room.floorPlan) await deleteImage(room.floorPlan.imageKey);
      // Start with the image spanning the room's outer width; the user calibrates the scale.
      setFloorPlan(room.id, {
        imageKey,
        name: file.name,
        widthCm: room.lengthCm + 2 * room.wallThicknessCm,
        offsetXCm: -room.wallThicknessCm,
        offsetZCm: -room.wallThicknessCm,
        opacity: 0.6,
        showIn3D: true,
      });
      setViewMode("plan");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    }
  };

  const plan = room.floorPlan;
  return (
    <div>
      <Section
        title="Room photos"
        action={
          <Button size="sm" onClick={() => photoInput.current?.click()}>
            <ImagePlus className="h-3.5 w-3.5" /> Add
          </Button>
        }
      >
        <input ref={photoInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { onPhotos(e.target.files); e.target.value = ""; }} />
        {room.photos.length === 0 ? (
          <p className="text-[12px] text-muted">
            Upload photos of the real room. Show one beside the 3D view, or overlay it in walk mode to line up doors and windows.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {room.photos.map((p) => (
              <Thumb
                key={p.id}
                imageKey={p.imageKey}
                name={p.name}
                active={activePhotoId === p.id}
                onToggle={() => setActivePhoto(activePhotoId === p.id ? null : p.id)}
                onDelete={async () => {
                  if (activePhotoId === p.id) setActivePhoto(null);
                  removePhoto(room.id, p.id);
                  await deleteImage(p.imageKey);
                }}
              />
            ))}
          </div>
        )}
      </Section>

      <Section
        title="Floor plan"
        action={
          <Button size="sm" onClick={() => planInput.current?.click()}>
            <MapIcon className="h-3.5 w-3.5" /> {plan ? "Replace" : "Upload"}
          </Button>
        }
      >
        <input ref={planInput} type="file" accept="image/*" className="hidden" onChange={(e) => { onPlan(e.target.files?.[0]); e.target.value = ""; }} />
        {!plan ? (
          <p className="text-[12px] text-muted">
            Upload a floor plan image (an estate agent plan or a sketch). It appears under the 2D plan and on the 3D floor, scaled to real centimetres.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="truncate text-[12px] text-ink-soft">{plan.name}</p>
            <NumberField label="Image width in real life" hint="sets the scale" value={plan.widthCm} min={10} max={10000} onCommit={(v) => updateFloorPlan(room.id, { widthCm: v })} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Offset east" value={plan.offsetXCm} min={-10000} max={10000} onCommit={(v) => updateFloorPlan(room.id, { offsetXCm: v })} />
              <NumberField label="Offset south" value={plan.offsetZCm} min={-10000} max={10000} onCommit={(v) => updateFloorPlan(room.id, { offsetZCm: v })} />
            </div>
            <Slider label="Opacity" value={plan.opacity} min={0.05} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateFloorPlan(room.id, { opacity: v })} />
            <Switch label="Show on the 3D floor" checked={plan.showIn3D} onChange={(v) => updateFloorPlan(room.id, { showIn3D: v })} />
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                setFloorPlan(room.id, undefined);
                await deleteImage(plan.imageKey);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove floor plan
            </Button>
            <p className="text-[11.5px] text-muted">Tip: measure a wall on the plan image and adjust the width until it matches the room outline in the 2D plan.</p>
          </div>
        )}
      </Section>
      {error && <p className="px-4 pb-4 text-[12px] text-danger">{error}</p>}
    </div>
  );
}
