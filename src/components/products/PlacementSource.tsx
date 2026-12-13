"use client";

import * as React from "react";
import { AlertTriangle, Box, ExternalLink, Info, Pencil } from "lucide-react";
import { Button, Segmented, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { formatPrice } from "@/lib/products/library";
import type { FurniturePlacement, ProceduralParams } from "@/lib/types";
import { ProductThumb } from "./ProductImage";

/**
 * What a placed piece is: a generic approximation, or a library product (with
 * its retailer, price and link) drawn either from the manufacturer's 3D file or
 * as an approximation. Always says which.
 */
export function PlacementSource({ f, onChange, locked }: { f: FurniturePlacement; onChange: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const product = useProjectStore((s) => (f.productId ? s.products.find((p) => p.id === f.productId) : undefined));
  const modelError = useUIStore((s) => s.modelErrors[f.id]);
  const openDialog = useUIStore((s) => s.setProductDialog);
  const manufacturer = f.modelKind === "manufacturer" && product?.model.kind === "manufacturer";
  const showingFallback = manufacturer && !!modelError;

  const note = manufacturer && !showingFallback ? (
    <>
      <b className="font-semibold text-ink">Manufacturer 3D model,</b> scaled to the dimensions below.
    </>
  ) : f.modelKind === "image" ? (
    <>
      <b className="font-semibold text-ink">Approximate model</b> built from the dimensions below, with the product photo applied. Not the manufacturer&apos;s 3D model.
    </>
  ) : (
    <>
      <b className="font-semibold text-ink">Approximate model.</b> Generated from the dimensions below; it is not the manufacturer&apos;s 3D model.
    </>
  );
  const sizeDiffers = product && (product.widthCm !== f.widthCm || product.depthCm !== f.depthCm || product.heightCm !== f.heightCm);

  return (
    <div className="mx-4 mt-4 space-y-2">
      {product && (
        <div className="flex gap-3 rounded-lg border border-line p-2">
          <ProductThumb product={product} className="h-16 w-16 shrink-0 border border-line" />
          <div className="min-w-0 flex-1 text-[11.5px]">
            <p className="line-clamp-2 font-medium leading-snug text-ink">{product.name}</p>
            <p className="text-muted">
              {product.retailer}
              {product.price && <span className="text-ink-soft"> · {formatPrice(product.price)}</span>}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {product.url && (
                <a href={product.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                  <ExternalLink className="h-3 w-3" /> View on {product.retailer}
                </a>
              )}
              <button onClick={() => openDialog({ mode: "edit", id: product.id })} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink">
                <Pencil className="h-3 w-3" /> Edit product
              </button>
            </div>
          </div>
        </div>
      )}
      {f.productId && !product && <p className="rounded-lg bg-panel px-3 py-2 text-[11.5px] text-muted">This piece came from a product that has since been removed from the library.</p>}
      <div className="flex gap-2 rounded-lg bg-panel px-3 py-2 text-[11.5px] text-ink-soft">
        {manufacturer && !showingFallback ? <Box className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-taupe" />}
        <span>{note}</span>
      </div>
      {modelError && (
        <div className="flex gap-2 rounded-lg bg-warn/10 px-3 py-2 text-[11.5px] text-[#8a6223]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {modelError} {manufacturer && "Showing an approximate generated model instead."}
          </span>
        </div>
      )}
      {manufacturer && !showingFallback && (
        <div className="flex items-center justify-between gap-2 text-[11.5px] text-ink-soft">
          <span>Model faces</span>
          <Segmented<string>
            ariaLabel="Turn the 3D file within its footprint"
            value={String(f.params.modelYawDeg ?? 0)}
            onChange={(v) => !locked && onChange({ params: { ...f.params, modelYawDeg: Number(v) as ProceduralParams["modelYawDeg"] } })}
            options={[
              { value: "0", label: "Front", title: "As supplied" },
              { value: "90", label: "90°" },
              { value: "180", label: "180°" },
              { value: "270", label: "270°" },
            ]}
          />
        </div>
      )}
      {sizeDiffers && (
        <div className={cx("flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-[11.5px] text-ink-soft")}>
          <span>
            Product size is {product.widthCm} × {product.depthCm} × {product.heightCm} cm
          </span>
          <Button size="sm" variant="ghost" disabled={locked} onClick={() => onChange({ widthCm: product.widthCm, depthCm: product.depthCm, heightCm: product.heightCm })}>
            Match
          </Button>
        </div>
      )}
    </div>
  );
}
