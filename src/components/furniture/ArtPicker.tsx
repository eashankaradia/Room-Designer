"use client";

import * as React from "react";
import { ImagePlus } from "lucide-react";
import { ART_DESIGNS, drawArt } from "@/lib/art/designs";
import { getImageUrl, saveImage } from "@/lib/images";
import type { ArtDesign, ProceduralParams } from "@/lib/types";
import { cx } from "@/components/ui";

const thumbs = new Map<ArtDesign, string>();
function thumb(d: ArtDesign) {
  let t = thumbs.get(d);
  if (!t) {
    t = drawArt(d, 0.8).toDataURL("image/jpeg", 0.8);
    thumbs.set(d, t);
  }
  return t;
}

/**
 * Pick what a piece of wall art shows: one of the ready-made designs, or a
 * photo of your own (kept in the browser like room photos, and synced when
 * you're signed in).
 */
export function ArtPicker({ params, setParams, locked }: { params: ProceduralParams; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null);
  const key = params.artImageKey;
  React.useEffect(() => {
    let live = true;
    setPhotoUrl(null);
    if (key) getImageUrl(key).then((u) => live && setPhotoUrl(u));
    return () => {
      live = false;
    };
  }, [key]);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const artImageKey = await saveImage(file);
      setParams({ artImageKey });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That photo couldn't be used.");
    } finally {
      setBusy(false);
    }
  };
  const tile = "relative aspect-[4/5] overflow-hidden rounded-md border-2 transition-colors disabled:opacity-50";
  return (
    <div className="space-y-2" data-testid="art-picker">
      <div className="text-[12px] font-medium text-ink-soft">Picture</div>
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          disabled={locked || busy}
          onClick={() => input.current?.click()}
          aria-label={key ? "Choose a different photo" : "Choose a photo"}
          title={key ? "Choose a different photo" : "Choose a photo"}
          className={cx(tile, key ? "border-accent" : "border-dashed border-line-strong hover:border-accent", "flex items-center justify-center bg-panel")}
        >
          {photoUrl ? <img src={photoUrl} alt="Your photo" className="absolute inset-0 h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4 text-ink-soft" />}
        </button>
        {ART_DESIGNS.map((d) => {
          const active = !key && (params.artDesign ?? "abstract") === d.id;
          return (
            <button
              key={d.id}
              type="button"
              disabled={locked}
              aria-label={d.name}
              aria-pressed={active}
              title={d.name}
              onClick={() => setParams({ artDesign: d.id, artImageKey: undefined })}
              className={cx(tile, active ? "border-accent" : "border-transparent hover:border-line-strong")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumb(d.id)} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </button>
          );
        })}
      </div>
      <input ref={input} type="file" accept="image/*" className="hidden" data-testid="art-photo-input" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      <p className="text-[11px] text-muted">{busy ? "Adding your photo…" : key ? "Showing your photo, cropped to fill the frame. Pick a design to go back." : "Tap the first square to use a photo of your own."}</p>
      {error && <p className="text-[11px] text-danger">{error}</p>}
    </div>
  );
}
