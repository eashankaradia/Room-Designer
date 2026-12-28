import { nanoid } from "nanoid";
import type { FurnitureCategory, FurniturePlacement, Product, Room } from "../types";
import { CATEGORY_META, PRESETS, placementFromPreset } from "../furniture/catalog";
import type { ExtractionResult } from "./extract";
import { guessAppliance } from "../furniture/kitchenware";
import { guessDecor } from "../furniture/decor";
import { DRESSING_BY_KIND, guessDressing } from "../furniture/dressing";
import { TABLE_DESIGNS, guessTableDesign } from "../furniture/dressingTable";
import { garagePresetFor, guessGarage } from "../furniture/garage";
import { HOUSEHOLD_BY_KIND, guessHousehold, pieceTraits } from "../furniture/household";
import { nearestPlantSize, plantPatch, plantSpeciesFromName } from "../furniture/plants";

export const proxiedImage = (url: string) => `/api/proxy/image?url=${encodeURIComponent(url)}`;
export const proxiedModel = (url: string) => `/api/proxy/model?url=${encodeURIComponent(url)}`;

/** Does a product match what was typed? Every word must appear in its name, shop, brand, type, colours, materials or notes. */
export function productMatches(p: Product, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const meta = CATEGORY_META[p.category];
  const hay = [p.name, p.retailer, p.brand, meta.label, meta.plural, ...p.colours, ...p.materials, p.notes].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Generic starting shape and colours for a category (from the first matching preset). */
export function categoryDefaults(category: FurnitureCategory) {
  const preset = PRESETS.find((p) => p.category === category) ?? PRESETS[PRESETS.length - 1];
  return { color: preset.color, accentColor: preset.accentColor, params: { ...preset.params }, size: { widthCm: preset.widthCm, depthCm: preset.depthCm, heightCm: preset.heightCm } };
}

export type ProductDraft = Omit<Product, "id" | "createdAt" | "updatedAt" | "widthCm" | "depthCm" | "heightCm"> & {
  widthCm: number | null;
  depthCm: number | null;
  heightCm: number | null;
};

export function emptyDraft(category: FurnitureCategory = "other"): ProductDraft {
  const d = categoryDefaults(category);
  return {
    name: "",
    retailer: "",
    images: [],
    imageKeys: [],
    widthCm: null,
    depthCm: null,
    heightCm: null,
    category,
    colours: [],
    materials: [],
    notes: "",
    color: d.color,
    accentColor: d.accentColor,
    params: d.params,
    model: { kind: "procedural" },
    usePhotoTexture: category === "rug",
    source: { kind: "manual" },
  };
}

/** Turn what the extractor found into an editable draft. Missing values stay empty, never guessed. */
export function draftFromExtraction(r: ExtractionResult): ProductDraft {
  const category = r.category ?? "other";
  const d = emptyDraft(category);
  const params = { ...d.params };
  if (r.dimensions.seatHeightCm && (category === "sofa" || category === "armchair")) params.seatHeightCm = r.dimensions.seatHeightCm;
  if (r.dimensions.diameterCm && (category === "coffeeTable" || category === "diningTable" || category === "rug" || category === "mirror" || category === "bedsideTable" || category === "sideTable")) params.shape = "round";
  if (category === "mirror" && /\barch(ed)?\b/i.test(r.name ?? "")) params.shape = "arch";
  if (category === "sofa" && /chaise|corner/i.test(r.name ?? "")) params.chaise = /left/i.test(r.name ?? "") ? "left" : "right";
  // a named plant ("Faux Fiddle Leaf Fig") gets that plant's model, at the size nearest its height
  const species = category === "plant" ? plantSpeciesFromName(r.name) : null;
  if (species) Object.assign(params, plantPatch(species, nearestPlantSize(species, r.dimensions.heightCm ?? 100)).params);
  if (category === "dressingTable") {
    const design = guessTableDesign(r.name ?? "");
    if (design !== "classic") Object.assign(params, { tableDesign: design, legs: TABLE_DESIGNS[design].legs ?? params.legs });
  }
  // a named home item ("Pro-Ject turntable") gets that item's model
  const decor = category === "decoration" ? guessDecor(r.name ?? "") : undefined;
  if (decor) params.decor = decor;
  // a named appliance ("Belfast sink") gets that appliance's model
  if (category === "appliance") Object.assign(params, guessAppliance(r.name ?? ""));
  // a named dressing room piece ("Valet stand") gets that piece's model
  const dressing = category === "dressingRoom" ? guessDressing(r.name ?? "") : undefined;
  if (dressing) {
    const def = DRESSING_BY_KIND[dressing];
    params.dressing = dressing;
    params.mount = def.wallAtCm ? "wall" : undefined;
    params.shape = def.round ? "round" : undefined;
  }
  if (category === "garageStorage") {
    const { garage, mount, hanging } = garagePresetFor(guessGarage(r.name ?? "")).params;
    Object.assign(params, { garage, mount, hanging });
  }
  const household = category === "household" ? guessHousehold(r.name ?? "") : undefined;
  if (household) {
    const def = HOUSEHOLD_BY_KIND[household];
    params.household = household;
    params.mount = def.wallAtCm ? "wall" : undefined;
    params.shape = def.round ? "round" : undefined;
  }
  return {
    ...d,
    ...(species ? { color: plantPatch(species, "medium").color } : {}),
    name: r.name ?? "",
    retailer: r.retailer,
    brand: r.brand,
    url: r.url,
    price: r.price,
    description: r.description,
    images: r.images,
    widthCm: r.dimensions.widthCm ?? null,
    depthCm: r.dimensions.depthCm ?? null,
    heightCm: r.dimensions.heightCm ?? null,
    colours: r.colours,
    materials: r.materials,
    params,
    model: r.modelUrl ? { kind: "manufacturer", url: r.modelUrl } : { kind: "procedural" },
    source: {
      kind: "imported",
      status: r.status,
      fetchedAt: new Date().toISOString(),
      fieldsFromPage: Object.keys(r.sources),
    },
  };
}

export function productFromDraft(draft: ProductDraft, existing?: Product): Product {
  const now = new Date().toISOString();
  return {
    ...draft,
    widthCm: draft.widthCm ?? 0,
    depthCm: draft.depthCm ?? 0,
    heightCm: draft.heightCm ?? 0,
    id: existing?.id ?? nanoid(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export const modelKindOf = (p: Product): FurniturePlacement["modelKind"] =>
  p.model.kind === "manufacturer"
    ? "manufacturer"
    : p.usePhotoTexture && (p.category === "rug" || p.category === "decoration") && (p.images.length || p.imageKeys.length)
      ? "image"
      : "procedural";

/** Place a library product in a room at its real size. */
export function placementFromProduct(product: Product, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture">): FurniturePlacement {
  const base = placementFromPreset(
    {
      id: product.id,
      name: product.name,
      category: product.category,
      widthCm: product.widthCm,
      depthCm: product.depthCm,
      heightCm: product.heightCm,
      elevationCm: product.category === "mirrorCabinet" ? 120 : product.category === "shelf" || (product.category === "cabinet" && product.params.mount === "wall") ? 130 : CATEGORY_META[product.category].wallMounted && product.category === "mirror" && product.params.mount !== "leaning" ? 100 : pieceTraits(product)?.wallAtCm ?? 0,
      color: product.color,
      accentColor: product.accentColor,
      params: product.params,
    },
    room,
  );
  return { ...base, productId: product.id, modelKind: modelKindOf(product) };
}

export function formatPrice(price?: { amount: number; currency: string }) {
  if (!price) return null;
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: price.currency || "GBP", maximumFractionDigits: price.amount % 1 ? 2 : 0 }).format(price.amount);
  } catch {
    return `${price.amount} ${price.currency}`;
  }
}
