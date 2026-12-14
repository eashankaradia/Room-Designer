"use client";

import * as React from "react";
import { AlertTriangle, Box, CheckCircle2, ExternalLink, ImagePlus, Link2, Loader2, Palette, RefreshCw, Upload, X } from "lucide-react";
import { Badge, Button, ColorField, FieldLabel, Section, Segmented, Select, Switch, TextInput, cx, inputBase } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META, CATEGORY_ORDER, FURNITURE_LIMITS } from "@/lib/furniture/catalog";
import { checkDimensions } from "@/lib/products/dimensions";
import type { ExtractionResult, ExtractedField } from "@/lib/products/extract";
import { categoryDefaults, draftFromExtraction, emptyDraft, formatPrice, placementFromProduct, productFromDraft, type ProductDraft } from "@/lib/products/library";
import { sampleColours } from "@/lib/products/colours";
import { hostOf } from "@/lib/products/retailers";
import { saveImage } from "@/lib/images";
import { saveModelFile } from "@/lib/modelFiles";
import type { FurnitureCategory, Product } from "@/lib/types";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ShapeOptions, accentLabel, mainLabel } from "../furniture/FurnitureInspector";
import { ProductThumb, imageRefs, mainImageRef, useImageRefUrl } from "./ProductImage";

type Step = { kind: "url"; error?: string } | { kind: "loading"; url: string } | { kind: "review"; result?: ExtractionResult };

const FIELD_LABEL: Record<ExtractedField, string> = {
  name: "name",
  price: "price",
  description: "description",
  images: "images",
  dimensions: "dimensions",
  colours: "colours",
  materials: "materials",
  category: "category",
  brand: "brand",
  model: "3D model",
};

/** "Add Product": paste a retailer link, review what was found, correct it, save to the library. */
export function AddProductDialog() {
  const state = useUIStore((s) => s.productDialog);
  const close = () => useUIStore.getState().setProductDialog(null);
  const editing = useProjectStore((s) => (state?.mode === "edit" ? s.products.find((p) => p.id === state.id) : undefined));
  return (
    <DialogPrimitive.Root open={!!state} onOpenChange={(v) => !v && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-float"
        >
          {state && <DialogBody key={state.mode === "edit" ? state.id : "new"} editing={editing} placeAfter={state.mode === "new" && !!state.placeAfter} onDone={close} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function DialogBody({ editing, placeAfter, onDone }: { editing?: Product; placeAfter: boolean; onDone: () => void }) {
  const [step, setStep] = React.useState<Step>(editing ? { kind: "review" } : { kind: "url" });
  const [url, setUrl] = React.useState(editing?.url ?? "");
  const [draft, setDraft] = React.useState<ProductDraft>(() => (editing ? { ...editing } : emptyDraft()));
  const abort = React.useRef<AbortController | null>(null);

  const fetchDetails = async (raw: string) => {
    const link = raw.trim();
    if (!link) return setStep({ kind: "url", error: "Paste a product link first." });
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStep({ kind: "loading", url: link });
    try {
      const res = await fetch("/api/products/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link }), signal: ctrl.signal });
      const data = (await res.json()) as ExtractionResult | { error: string };
      if ("error" in data) return setStep({ kind: "url", error: data.error });
      setDraft(draftFromExtraction(data));
      setUrl(data.url);
      setStep({ kind: "review", result: data });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setStep({ kind: "url", error: e instanceof Error ? `Couldn't reach the import service (${e.message}). Check your connection, or enter the details manually.` : "Import failed." });
    }
  };

  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
        <div>
          <DialogPrimitive.Title className="font-display text-[22px] font-medium text-ink">{editing ? "Edit product" : "Add product"}</DialogPrimitive.Title>
          <p className="mt-1 text-[13px] text-muted">
            {editing ? "Changes apply to the library. Pieces already placed keep their own size unless you choose to update them." : "Import a product from a retailer's page, check its dimensions, and add it to your library."}
          </p>
        </div>
        <DialogPrimitive.Close className="rounded-md p-1 text-muted hover:bg-panel hover:text-ink" aria-label="Close">
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </div>
      {step.kind === "url" && (
        <UrlStep
          url={url}
          setUrl={setUrl}
          error={step.error}
          onSubmit={() => fetchDetails(url)}
          onManual={() => {
            setDraft({ ...emptyDraft(), url: url.trim() || undefined, retailer: url.trim() ? hostOf(url.trim()) : "" });
            setStep({ kind: "review" });
          }}
        />
      )}
      {step.kind === "loading" && (
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-taupe" />
          <p className="text-[13.5px] text-ink">Reading {hostOf(step.url)}…</p>
          <p className="max-w-sm text-[12px] text-muted">Looking for the product&apos;s name, price, photos and dimensions in the page&apos;s product data.</p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              abort.current?.abort();
              setStep({ kind: "url" });
            }}
          >
            Cancel
          </Button>
        </div>
      )}
      {step.kind === "review" && (
        <ReviewStep
          draft={draft}
          setDraft={setDraft}
          result={step.result}
          editing={editing}
          placeAfter={placeAfter}
          onRetry={step.result ? () => fetchDetails(step.result!.requestedUrl) : undefined}
          onBack={editing ? undefined : () => setStep({ kind: "url" })}
          onDone={onDone}
        />
      )}
    </>
  );
}

function UrlStep({ url, setUrl, error, onSubmit, onManual }: { url: string; setUrl: (v: string) => void; error?: string; onSubmit: () => void; onManual: () => void }) {
  return (
    <form
      className="px-6 py-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <FieldLabel htmlFor="product-url">Product link</FieldLabel>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <TextInput id="product-url" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.johnlewis.com/…" className="h-10 pl-8 text-[13.5px]" inputMode="url" autoComplete="off" />
        </div>
        <Button type="submit" variant="primary" className="min-h-10">
          Fetch details
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-[12.5px] text-danger">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}
      <div className="mt-5 grid gap-4 text-[12.5px] leading-relaxed text-ink-soft sm:grid-cols-2">
        <div className="rounded-xl bg-panel px-4 py-3">
          <p className="mb-1 font-medium text-ink">What gets read</p>
          Name, retailer, price, description, photos, dimensions, colours, materials and category, from the page&apos;s structured product data, social tags and specification tables.
        </div>
        <div className="rounded-xl bg-panel px-4 py-3">
          <p className="mb-1 font-medium text-ink">When a retailer blocks it</p>
          Some sites (often Amazon, Wayfair and others with bot protection) refuse automated requests. You&apos;ll be told, and you can type the details in instead. The link is kept either way.
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <span className="text-[12px] text-muted">No link, or a shop in person?</span>
        <Button type="button" variant="ghost" size="sm" onClick={onManual}>
          Enter details manually
        </Button>
      </div>
    </form>
  );
}

function StatusBanner({ result, onRetry }: { result: ExtractionResult; onRetry?: () => void }) {
  const found = (Object.keys(result.sources) as ExtractedField[]).map((f) => FIELD_LABEL[f]);
  const missing = result.missing.map((f) => FIELD_LABEL[f]);
  const good = result.status === "ok";
  const bad = result.status === "blocked" || result.status === "failed" || result.status === "notProduct";
  return (
    <div className={cx("mb-4 rounded-xl px-4 py-3 text-[12.5px]", good ? "bg-[#eef4ec] text-[#3d5a37]" : bad ? "bg-warn/10 text-[#7d5a22]" : "bg-[#f4efe6] text-ink-soft")}>
      <div className="flex items-start gap-2">
        {good ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium">
            {result.status === "ok" && `Found the product on ${result.retailer}.`}
            {result.status === "partial" && `Found some details on ${result.retailer}. Missing: ${missing.join(", ")}.`}
            {result.status === "blocked" && `${result.retailer} didn't let the page be read automatically.`}
            {result.status === "failed" && "The page couldn't be read."}
            {result.status === "notProduct" && "No product details were found on that page."}
          </p>
          {found.length > 0 && <p>From the page: {found.join(", ")}. Check everything below before saving.</p>}
          {result.notes.map((n, i) => (
            <p key={i}>{n}</p>
          ))}
          {bad && <p>Fill in the details from the product page yourself. The link will be saved with the product.</p>}
        </div>
        {onRetry && (
          <button onClick={onRetry} className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium hover:bg-black/5">
            <RefreshCw className="h-3 w-3" /> Try again
          </button>
        )}
      </div>
    </div>
  );
}

function OptionalNumber({ id, label, value, onChange, min, max, error, placeholder }: { id: string; label: string; value: number | null; onChange: (v: number | null) => void; min: number; max: number; error?: string | null; placeholder?: string }) {
  const [text, setText] = React.useState(value === null ? "" : String(value));
  React.useEffect(() => setText(value === null ? "" : String(value)), [value]);
  const parsed = text.trim() === "" ? null : Number(text.replace(",", "."));
  const invalid = parsed !== null && (!Number.isFinite(parsed) || parsed < min || parsed > max);
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          placeholder={placeholder ?? "—"}
          onChange={(e) => {
            setText(e.target.value);
            const v = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
            if (v === null || (Number.isFinite(v) && v >= min && v <= max)) onChange(v);
          }}
          aria-invalid={invalid || !!error}
          className={cx(inputBase, "pr-9 tabular-nums", (invalid || error) && "border-danger/60")}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted">cm</span>
      </div>
      {invalid && <p className="mt-1 text-[11px] text-danger">Between {min} and {max} cm</p>}
      {!invalid && error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
    </div>
  );
}

const CURRENCIES = ["GBP", "EUR", "USD"] as const;
const listText = (v: string[]) => v.join(", ");
const textList = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function ReviewStep({
  draft,
  setDraft,
  result,
  editing,
  placeAfter,
  onRetry,
  onBack,
  onDone,
}: {
  draft: ProductDraft;
  setDraft: React.Dispatch<React.SetStateAction<ProductDraft>>;
  result?: ExtractionResult;
  editing?: Product;
  placeAfter: boolean;
  onRetry?: () => void;
  onBack?: () => void;
  onDone: () => void;
}) {
  const room = useActiveRoom();
  const set = (patch: Partial<ProductDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const [triedSave, setTriedSave] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [applyToPlaced, setApplyToPlaced] = React.useState(false);
  const [coloursTouched, setColoursTouched] = React.useState(!!editing);
  const placedCount = useProjectStore((s) => (editing ? s.rooms.reduce((n, r) => n + r.furniture.filter((f) => f.productId === editing.id).length, 0) : 0));
  const photoInput = React.useRef<HTMLInputElement>(null);
  const modelInput = React.useRef<HTMLInputElement>(null);

  const refs = imageRefs(draft);
  const main = mainImageRef(draft);
  const mainUrl = useImageRefUrl(main);

  // Colour the generated model from the main photo, unless the user already chose colours.
  React.useEffect(() => {
    if (!mainUrl || coloursTouched) return;
    let live = true;
    sampleColours(mainUrl).then((c) => live && c && setDraft((d) => ({ ...d, color: c.main, accentColor: d.category === "rug" || d.category === "plant" ? c.main : c.accent })));
    return () => {
      live = false;
    };
  }, [mainUrl, coloursTouched, setDraft]);

  const w = draft.widthCm;
  const d = draft.depthCm;
  const h = draft.heightCm;
  const missingDim = (v: number | null) => (triedSave && v === null ? "Required" : null);
  const dimWarnings = w && d && h ? checkDimensions({ widthCm: w, depthCm: d, heightCm: h }, draft.category) : [];
  const valid = draft.name.trim() && w && d && h;

  const save = (place: boolean) => {
    setTriedSave(true);
    if (!valid) return;
    const product = productFromDraft({ ...draft, name: draft.name.trim(), retailer: draft.retailer.trim() || (draft.url ? hostOf(draft.url) : "Unknown retailer") }, editing);
    const store = useProjectStore.getState();
    if (editing) {
      store.updateProduct(editing.id, product);
      if (applyToPlaced)
        for (const r of store.rooms)
          for (const f of r.furniture)
            if (f.productId === editing.id)
              store.updateFurniture(r.id, f.id, {
                name: product.name,
                category: product.category,
                widthCm: product.widthCm,
                depthCm: product.depthCm,
                heightCm: product.heightCm,
                color: product.color,
                accentColor: product.accentColor,
                params: { ...product.params },
                modelKind: placementFromProduct(product, r).modelKind,
              });
    } else store.addProduct(product);
    if (place && room) {
      const item = placementFromProduct(product, room);
      store.addFurniture(room.id, item);
      const ui = useUIStore.getState();
      ui.setShowFurniture(true);
      ui.setGizmo("move");
      ui.select({ kind: "furniture", id: item.id });
    } else if (!editing) {
      useUIStore.getState().setSidebarSection("products");
    }
    onDone();
  };

  const onCategory = (category: FurnitureCategory) => {
    const defaults = categoryDefaults(category);
    setDraft((dr) => ({ ...dr, category, params: { ...defaults.params, ...pick(dr.params, ["seatHeightCm", "seatDepthCm"]) }, usePhotoTexture: category === "rug" || (category === "decoration" && dr.usePhotoTexture) }));
  };

  const photoTextureMeaningful = draft.category === "rug" || draft.category === "decoration";

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {result && <StatusBanner result={result} onRetry={onRetry} />}
        <div className="grid gap-6 md:grid-cols-[260px_1fr]">
          {/* images */}
          <div>
            <ProductThumb imageRef={main} className="aspect-square w-full border border-line" />
            {refs.length > 1 && (
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {refs.map((r) => (
                  <div key={r.ref} className="group relative">
                    <button onClick={() => set({ mainImage: r.ref })} aria-label="Use as main image" className={cx("block w-full rounded-md border-2", r.ref === main?.ref ? "border-accent" : "border-transparent hover:border-line-strong")}>
                      <ProductThumb imageRef={r} className="aspect-square w-full" />
                    </button>
                    <button
                      aria-label="Remove image"
                      onClick={() => {
                        const [kind, idx] = r.ref.split(":");
                        const i = Number(idx);
                        setDraft((dr) => ({
                          ...dr,
                          mainImage: dr.mainImage === r.ref ? undefined : dr.mainImage,
                          images: kind === "url" ? dr.images.filter((_, j) => j !== i) : dr.images,
                          imageKeys: kind === "key" ? dr.imageKeys.filter((_, j) => j !== i) : dr.imageKeys,
                        }));
                      }}
                      className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-ink text-canvas group-hover:flex"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => photoInput.current?.click()} disabled={busy === "photo"}>
                {busy === "photo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} Upload photo
              </Button>
              {mainUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const c = await sampleColours(mainUrl);
                    if (c) set({ color: c.main, accentColor: c.accent });
                  }}
                >
                  <Palette className="h-3.5 w-3.5" /> Colours from photo
                </Button>
              )}
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setBusy("photo");
                setFileError(null);
                try {
                  const key = await saveImage(file);
                  setDraft((dr) => ({ ...dr, imageKeys: [...dr.imageKeys, key], mainImage: dr.images.length || dr.imageKeys.length ? dr.mainImage : `key:${dr.imageKeys.length}` }));
                } catch (err) {
                  setFileError(err instanceof Error ? err.message : "Upload failed");
                } finally {
                  setBusy(null);
                }
              }}
            />
            {fileError && <p className="mt-1.5 text-[11.5px] text-danger">{fileError}</p>}
            {!refs.length && <p className="mt-2 text-[11.5px] text-muted">No photos yet. Upload one, or save without.</p>}
            {draft.url && (
              <a href={draft.url} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-1.5 text-[12px] text-accent hover:underline">
                <ExternalLink className="h-3.5 w-3.5" /> Open on {draft.retailer || hostOf(draft.url)}
              </a>
            )}
          </div>

          {/* fields */}
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="p-name">Product name</FieldLabel>
                <TextInput id="p-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={triedSave && !draft.name.trim()} className={cx(triedSave && !draft.name.trim() && "border-danger/60")} />
                {triedSave && !draft.name.trim() && <p className="mt-1 text-[11px] text-danger">Required</p>}
              </div>
              <div>
                <FieldLabel htmlFor="p-retailer">Retailer</FieldLabel>
                <TextInput id="p-retailer" value={draft.retailer} onChange={(e) => set({ retailer: e.target.value })} />
              </div>
              <Select<FurnitureCategory> label="Category" value={draft.category} onChange={onCategory} options={CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_META[c].label }))} />
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="p-url">Product link</FieldLabel>
                <TextInput id="p-url" value={draft.url ?? ""} onChange={(e) => set({ url: e.target.value.trim() || undefined })} placeholder="https://" inputMode="url" />
              </div>
              <div>
                <FieldLabel htmlFor="p-price">Price</FieldLabel>
                <div className="flex gap-1.5">
                  <TextInput
                    id="p-price"
                    inputMode="decimal"
                    value={draft.price ? String(draft.price.amount) : ""}
                    placeholder="—"
                    onChange={(e) => {
                      const v = Number(e.target.value.replace(/[^\d.]/g, ""));
                      set({ price: e.target.value.trim() && Number.isFinite(v) ? { amount: v, currency: draft.price?.currency ?? "GBP" } : undefined });
                    }}
                  />
                  <select
                    aria-label="Currency"
                    value={draft.price?.currency ?? "GBP"}
                    onChange={(e) => draft.price && set({ price: { ...draft.price, currency: e.target.value } })}
                    className={cx(inputBase, "w-20 px-1.5")}
                  >
                    {Array.from(new Set([...CURRENCIES, draft.price?.currency ?? "GBP"])).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="p-brand">Brand</FieldLabel>
                <TextInput id="p-brand" value={draft.brand ?? ""} onChange={(e) => set({ brand: e.target.value || undefined })} />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="label-caps">Dimensions</h3>
                {result?.sources.dimensions && <Badge tone="accent">From the page</Badge>}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <OptionalNumber id="p-w" label="Width" value={w} onChange={(widthCm) => set({ widthCm })} {...FURNITURE_LIMITS.widthCm} error={missingDim(w)} />
                <OptionalNumber id="p-d" label="Depth" value={d} onChange={(depthCm) => set({ depthCm })} {...FURNITURE_LIMITS.depthCm} error={missingDim(d)} />
                <OptionalNumber id="p-h" label="Height" value={h} onChange={(heightCm) => set({ heightCm })} {...FURNITURE_LIMITS.heightCm} error={missingDim(h)} placeholder={draft.category === "rug" ? "about 1" : undefined} />
              </div>
              {result?.dimensions.snippet && (
                <p className="mt-2 text-[11.5px] text-muted">
                  Read from: <q className="text-ink-soft">{result.dimensions.snippet.length > 140 ? `${result.dimensions.snippet.slice(0, 140)}…` : result.dimensions.snippet}</q>
                </p>
              )}
              {!result?.sources.dimensions && !editing && <p className="mt-2 text-[11.5px] text-muted">Copy the overall width, depth and height from the product page. Width is side to side as you face the front.</p>}
              {dimWarnings.map((wn, i) => (
                <p key={i} className="mt-1.5 flex items-start gap-1.5 text-[11.5px] text-[#8a6223]">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {wn.message}
                </p>
              ))}
              <ShapeOptions f={{ category: draft.category, params: draft.params, depthCm: d ?? 1000, heightCm: h ?? 500, widthCm: w ?? 1000 }} setParams={(p) => set({ params: { ...draft.params, ...p } })} locked={false} />
            </div>

            <div>
              <h3 className="label-caps mb-2">3D representation</h3>
              <Segmented
                ariaLabel="3D representation"
                value={draft.model.kind}
                onChange={(kind) => set({ model: kind === "procedural" ? { kind } : { kind: "manufacturer", url: result?.modelUrl } })}
                options={[
                  { value: "procedural", label: "Generated from dimensions" },
                  { value: "manufacturer", label: "Manufacturer 3D file" },
                ]}
              />
              {draft.model.kind === "procedural" ? (
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  An approximate model is built to the exact dimensions above, in the colours below. It&apos;s labelled as approximate wherever it appears.
                  {result && !result.modelUrl && " No 3D file was found on the product page."}
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  <TextInput
                    aria-label="3D model link"
                    placeholder="https://…/model.glb"
                    value={draft.model.url ?? ""}
                    onChange={(e) => set({ model: { kind: "manufacturer", url: e.target.value.trim() || undefined, fileKey: undefined, fileName: undefined } })}
                  />
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => modelInput.current?.click()} disabled={busy === "model"}>
                      {busy === "model" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload .glb
                    </Button>
                    {draft.model.fileName && (
                      <span className="flex items-center gap-1 text-[12px] text-ink-soft">
                        <Box className="h-3.5 w-3.5" /> {draft.model.fileName}
                      </span>
                    )}
                  </div>
                  <input
                    ref={modelInput}
                    type="file"
                    accept=".glb,model/gltf-binary"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setBusy("model");
                      setFileError(null);
                      try {
                        const key = await saveModelFile(file);
                        set({ model: { kind: "manufacturer", fileKey: key, fileName: file.name } });
                      } catch (err) {
                        setFileError(err instanceof Error ? err.message : "Upload failed");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  />
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    {result?.modelUrl ? "A 3D file was linked from the product page. " : ""}The file is scaled to the dimensions above. If it can&apos;t be loaded, the generated model is shown instead and you&apos;re told why.
                  </p>
                  {draft.model.kind === "manufacturer" && !draft.model.url && !draft.model.fileKey && triedSave && <p className="text-[11px] text-danger">Add a link or upload a file, or switch back to a generated model.</p>}
                </div>
              )}
              {photoTextureMeaningful && refs.length > 0 && draft.model.kind === "procedural" && (
                <div className="mt-3">
                  <Switch label="Use the product photo on the model" description={draft.category === "rug" ? "The photo is laid across the rug's top. Works best with a flat, top-down product photo." : "The photo is shown on the front face, for prints and wall art."} checked={draft.usePhotoTexture} onChange={(usePhotoTexture) => set({ usePhotoTexture })} />
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ColorField
                label={mainLabel(draft.category)}
                value={draft.color}
                palette="items"
                onChange={(color) => {
                  setColoursTouched(true);
                  set({ color });
                }}
              />
              <ColorField
                label={accentLabel(draft.category)}
                value={draft.accentColor}
                palette="items"
                onChange={(accentColor) => {
                  setColoursTouched(true);
                  set({ accentColor });
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="p-colours" hint="comma separated">
                  Available colours
                </FieldLabel>
                <TextInput id="p-colours" defaultValue={listText(draft.colours)} onBlur={(e) => set({ colours: textList(e.target.value) })} />
              </div>
              <div>
                <FieldLabel htmlFor="p-materials" hint="comma separated">
                  Materials
                </FieldLabel>
                <TextInput id="p-materials" defaultValue={listText(draft.materials)} onBlur={(e) => set({ materials: textList(e.target.value) })} />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="p-desc">Description</FieldLabel>
              <textarea id="p-desc" rows={3} value={draft.description ?? ""} onChange={(e) => set({ description: e.target.value || undefined })} className={cx(inputBase, "h-auto py-1.5 leading-relaxed")} />
            </div>
            <div>
              <FieldLabel htmlFor="p-notes">Notes</FieldLabel>
              <textarea id="p-notes" rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Delivery times, fabric codes, alternatives…" className={cx(inputBase, "h-auto py-1.5 leading-relaxed")} />
            </div>
            {editing && placedCount > 0 && (
              <Section className="!border-0 !p-0">
                <Switch label={`Also update the ${placedCount} placed ${placedCount === 1 ? "piece" : "pieces"}`} description="Copies the size, shape and colours to every placed copy. Their positions stay where they are." checked={applyToPlaced} onChange={setApplyToPlaced} />
              </Section>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas/50 px-6 py-3">
        <div className="flex items-center gap-2 text-[12px] text-muted">
          {onBack && (
            <Button size="sm" variant="ghost" onClick={onBack}>
              Back
            </Button>
          )}
          {draft.price && <span className="tabular-nums">{formatPrice(draft.price)}</span>}
          {triedSave && !valid && <span className="text-danger">Add a name and all three dimensions to save.</span>}
        </div>
        <div className="flex gap-2">
          <Button onClick={() => save(false)} variant={room && !editing ? "secondary" : "primary"}>
            {editing ? "Save changes" : "Save to library"}
          </Button>
          {!editing && room && (
            <Button variant="primary" onClick={() => save(true)} autoFocus={placeAfter}>
              Save and place in {room.name}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
