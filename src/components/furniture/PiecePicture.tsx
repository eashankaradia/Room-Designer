"use client";

import * as React from "react";
import { cx } from "@/components/ui";
import type { FurniturePreset } from "@/lib/furniture/catalog";
import { previewUrl } from "@/lib/furniture/previews";
import { FurnitureIcon } from "./FurnitureIcon";

/** The picture of a library piece (public/previews), fetched only once it is near the screen. Its icon if there is none. */
export function PiecePicture({ piece, className, eager }: { piece: FurniturePreset; className?: string; eager?: boolean }) {
  const [failed, setFailed] = React.useState(false);
  return (
    <span className={cx("flex shrink-0 items-center justify-center overflow-hidden bg-[#e5ded3] text-ink-soft", className)}>
      {failed ? (
        <FurnitureIcon category={piece.category} params={piece.params} className="h-1/2 max-h-10 w-1/2 max-w-10" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl(piece)} alt="" width={440} height={440} loading={eager ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover" onError={() => setFailed(true)} data-testid="piece-picture" />
      )}
    </span>
  );
}
