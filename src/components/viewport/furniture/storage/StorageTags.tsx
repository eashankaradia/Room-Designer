"use client";

import { useHouseRoom } from "../../houseContext";
import * as React from "react";
import { useThree } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { WHOLE, contentsOf, filledForThem, labelFor, storageSpaces, type StorageSpace } from "@/lib/furniture/storage";
import { runToPiece } from "@/lib/furniture/wardrobe";
import { useUIStore } from "@/lib/store/uiStore";
import { SceneLabel } from "../../SceneLabel";

interface TagAt {
  key: string;
  text: string;
  at: [number, number, number];
  /** Being filled now. */
  on?: boolean;
  /** Stands for the whole piece. */
  whole?: boolean;
}

/** The middle of a space, at its front. */
function frontOf(s: StorageSpace): [number, number, number] {
  const x = (s.x0 + s.x1) / 2;
  const y = s.y + (s.kind === "rail" ? s.clear * 0.6 : Math.min(s.clear, 30) / 2);
  const at = s.run ? runToPiece(s.run, x, s.z1) : { x, z: s.z1 };
  return [at.x, y, at.z];
}

/** What to say on a piece: every labelled part when it is selected, one tag for all of it otherwise. */
function tagsFor(p: FurniturePlacement, selected: boolean, at: string | null): TagAt[] {
  const spaces = storageSpaces(p);
  const whole = contentsOf(p, WHOLE).label?.trim() ?? "";
  const top: [number, number, number] = [0, p.heightCm + 6, 0];
  if (selected) {
    const parts = spaces.filter((s) => s.key === at || (labelFor(p, s.key) && !filledForThem(p, s.key))).map((s): TagAt => ({ key: s.key, text: labelFor(p, s.key) || s.name, at: frontOf(s), on: s.key === at }));
    return whole ? [{ key: WHOLE, text: whole, at: top, whole: true }, ...parts] : parts;
  }
  const text = whole || [...new Set(spaces.filter((s) => !filledForThem(p, s.key)).map((s) => labelFor(p, s.key)).filter(Boolean))].join(", ");
  return text ? [{ key: WHOLE, text, at: [0, p.heightCm * 0.55, p.depthCm / 2], whole: true }] : [];
}

/** Tags in the 3D view saying what is kept where. Only when asked for: the room is left clear otherwise. */
export function StorageTags({ p, selected }: { p: FurniturePlacement; selected: boolean }) {
  const on = useUIStore((s) => s.settings.storageLabelsOn);
  const at = useUIStore((s) => (selected ? s.storageSpace : null));
  const viewMode = useUIStore((s) => s.viewMode);
  const still = !!useHouseRoom()?.still;
  const show = !still && on && (selected || !!p.params.contents) && viewMode !== "plan";
  const tags = show ? tagsFor(p, selected, at) : [];
  // the view rests when nothing changes: draw once more so a new tag goes straight to its place
  const invalidate = useThree((s) => s.invalidate);
  const id = tags.map((t) => t.key + t.text).join("|");
  React.useEffect(() => invalidate(), [id, invalidate]);
  return (
    <>
      {tags.map((t) => (
        <SceneLabel key={t.key} position={t.at} zIndex={t.on ? 19 : 18} style={{ pointerEvents: "none" }}>
          <div
            data-testid="storage-tag"
            className={`w-max rounded-md border px-1.5 py-0.5 text-center text-[11px] font-medium leading-tight shadow-soft ${t.whole ? "line-clamp-2 max-w-[150px]" : "max-w-[130px] truncate"} ${t.on ? "border-accent bg-accent text-white" : "border-line bg-surface/95 text-ink"}`}
          >
            {t.text}
          </div>
        </SceneLabel>
      ))}
    </>
  );
}
