"use client";

import * as React from "react";
import { ImageOff } from "lucide-react";
import { cx } from "@/components/ui";
import { getImageUrl } from "@/lib/images";
import { proxiedImage } from "@/lib/products/library";
import type { Product } from "@/lib/types";

type ImageSource = Pick<Product, "images" | "imageKeys" | "mainImage">;

export interface ImageRef {
  ref: string; // "url:<i>" | "key:<i>"
  kind: "url" | "key";
  value: string;
}

export function imageRefs(p: ImageSource): ImageRef[] {
  return [
    ...p.images.map((value, i) => ({ ref: `url:${i}`, kind: "url" as const, value })),
    ...p.imageKeys.map((value, i) => ({ ref: `key:${i}`, kind: "key" as const, value })),
  ];
}

export function mainImageRef(p: ImageSource): ImageRef | undefined {
  const all = imageRefs(p);
  return all.find((r) => r.ref === p.mainImage) ?? all[0];
}

/** Resolve an image reference to a URL that can be shown and drawn into canvases (same origin). */
export function useImageRefUrl(ref: ImageRef | undefined): string | null {
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    if (ref?.kind === "key") getImageUrl(ref.value).then((u) => live && setBlobUrl(u));
    else setBlobUrl(null);
    return () => {
      live = false;
    };
  }, [ref?.kind, ref?.value]);
  if (!ref) return null;
  return ref.kind === "url" ? proxiedImage(ref.value) : blobUrl;
}

export function useProductImage(p: ImageSource | undefined | null) {
  return useImageRefUrl(p ? mainImageRef(p) : undefined);
}

export function ProductThumb({ product, className, imageRef }: { product?: ImageSource | null; className?: string; imageRef?: ImageRef }) {
  const fromProduct = useProductImage(imageRef ? null : product);
  const fromRef = useImageRefUrl(imageRef);
  const url = imageRef ? fromRef : fromProduct;
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [url]);
  return (
    <div className={cx("flex items-center justify-center overflow-hidden rounded-lg bg-white", className)}>
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-contain" onError={() => setFailed(true)} loading="lazy" />
      ) : (
        <ImageOff className="h-5 w-5 text-muted/60" />
      )}
    </div>
  );
}
