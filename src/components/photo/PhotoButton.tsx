"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Camera } from "lucide-react";
import { IconButton } from "@/components/ui";
import type { Room } from "@/lib/types";
import { useUIStore } from "@/lib/store/uiStore";
import { SafeBoundary } from "../ui/SafeBoundary";

// everything a photo needs is fetched the first time someone takes one
const PhotoMode = dynamic(() => import("./PhotoMode"), { ssr: false });

/** Switches from editing to photo mode. */
export function PhotoButton() {
  const open = useUIStore((s) => s.setPhotoOpen);
  return (
    <IconButton label="Photo: see the room as it would really look" onClick={() => open(true)} data-testid="photo-button">
      <Camera className="h-4 w-4" />
    </IconButton>
  );
}

/** Photo mode itself, while it is open. */
export function PhotoLayer({ room }: { room: Room }) {
  const open = useUIStore((s) => s.photoOpen);
  // the piece selected when photo mode opens is the one a close-up is of
  const chosen = useUIStore((s) => (s.selection?.kind === "furniture" ? s.selection.id : null));
  if (!open) return null;
  return (
    <SafeBoundary name="Photo mode">
      <PhotoMode room={room} chosenId={chosen} />
    </SafeBoundary>
  );
}
