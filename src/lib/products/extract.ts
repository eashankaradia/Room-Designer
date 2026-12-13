import * as cheerio from "cheerio";
import type { FurnitureCategory } from "../types";
import { parseDimensions, quantityToCm, type DimensionResult } from "./dimensions";
import { guessCategory, hostOf, retailerFromUrl } from "./retailers";

export type ExtractionStatus = "ok" | "partial" | "blocked" | "notProduct" | "failed";
export type FieldSource = "structured data" | "Open Graph" | "microdata" | "page text" | "page title" | "web address";
export type ExtractedField = "name" | "price" | "description" | "images" | "dimensions" | "colours" | "materials" | "category" | "brand" | "model";

export interface ExtractionResult {
  status: ExtractionStatus;
  /** Final URL after redirects (canonical when the page gives one). */
  url: string;
  requestedUrl: string;
  retailer: string;
  name?: string;
  brand?: string;
  sku?: string;
  price?: { amount: number; currency: string };
  description?: string;
  images: string[];
  dimensions: DimensionResult;
  colours: string[];
  materials: string[];
  category?: FurnitureCategory;
  /** A GLB/glTF model the page links to, if any. */
  modelUrl?: string;
  sources: Partial<Record<ExtractedField, FieldSource>>;
  missing: ExtractedField[];
  /** Plain-language notes for the user (why something is missing, what was assumed). */
  notes: string[];
  httpStatus?: number;
}

type Json = Record<string, unknown>;
const asArray = <T,>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown): string | undefined => {
  if (typeof v === "string") return v.trim() || undefined;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "name" in v) return str((v as Json).name);
  if (v && typeof v === "object" && "@value" in v) return str((v as Json)["@value"]);
  return undefined;
};
const decode = (s: string) => cheerio.load(`<p>${s}</p>`)("p").text();
const clean = (s?: string) => (s ? decode(s).replace(/\s+/g, " ").trim() : undefined);
const typeIs = (o: Json, ...types: string[]) => asArray(o["@type"] as string | string[]).some((t) => types.includes(String(t).replace(/^.*[/#]/, "")));

/** Every JSON-LD object on the page, flattened out of @graph and nested arrays. */
function jsonLdObjects($: cheerio.CheerioAPI): Json[] {
  const out: Json[] = [];
  const walk = (v: unknown, depth = 0) => {
    if (depth > 6 || !v) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    if (typeof v !== "object") return;
    const o = v as Json;
    out.push(o);
    if (o["@graph"]) walk(o["@graph"], depth + 1);
    if (o.mainEntity) walk(o.mainEntity, depth + 1);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try {
      walk(JSON.parse(raw));
    } catch {
      // Some sites put several objects or trailing commas in one block; try a lenient pass.
      try {
        walk(JSON.parse(raw.replace(/,\s*([}\]])/g, "$1")));
      } catch {
        /* ignore unparseable blocks */
      }
    }
  });
  return out;
}

function absolute(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u.trim(), base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function imageUrls(v: unknown): string[] {
  return asArray(v as unknown[]).flatMap((x) => {
    if (typeof x === "string") return [x];
    if (x && typeof x === "object") {
      const o = x as Json;
      return [str(o.contentUrl) ?? str(o.url) ?? ""].filter(Boolean);
    }
    return [];
  });
}

const BLOCK_MARKERS = [
  /captcha/i,
  /cf-chl|challenge-platform|cf_chl_opt|Just a moment\.\.\./i,
  /px-captcha|perimeterx/i,
  /_Incapsula_Resource|Incapsula incident/i,
  /datadome/i,
  /Access Denied|You don't have permission to access/i,
  /Pardon Our Interruption/i,
  /Robot Check|Type the characters you see|api-services-support@amazon/i,
  /Request unsuccessful/i,
  /are you a robot|verify you are (a )?human|unusual traffic/i,
];

/** Does this look like a bot-protection page rather than the product? */
export function looksBlocked(html: string, status?: number): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  const head = html.slice(0, 60000);
  return BLOCK_MARKERS.some((re) => re.test(head)) && html.length < 400000;
}

/** Text lines likely to hold specifications: table rows, definition lists, list items, short blocks. */
function specLines($: cheerio.CheerioAPI): string[] {
  const lines: string[] = [];
  const add = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t && t.length <= 400 && /\d/.test(t)) lines.push(t);
  };
  $("tr").each((_, el) => add($(el).find("th,td").map((__, c) => $(c).text()).get().join(": ")));
  $("dt").each((_, el) => add(`${$(el).text()}: ${$(el).next("dd").text()}`));
  $("li,p,dd,h2,h3,h4,span,div,td").each((_, el) => {
    const $el = $(el);
    if ($el.children("div,p,ul,ol,table,section,li").length) return;
    add($el.text());
  });
  // adjacent label/value pairs rendered as siblings ("Width" then "120cm")
  $("div,li,span").each((_, el) => {
    const kids = $(el).children();
    if (kids.length !== 2) return;
    const a = $(kids[0]).text().trim();
    const b = $(kids[1]).text().trim();
    if (/^(overall )?(width|depth|height|length|diameter|dimensions?)\b/i.test(a) && /\d/.test(b) && a.length < 40) add(`${a}: ${b}`);
  });
  return Array.from(new Set(lines)).slice(0, 6000);
}

/**
 * Pull product details out of a page's HTML. Pure function, so it can be
 * tested against saved pages. Sources, in order of trust: schema.org JSON-LD,
 * microdata, Open Graph / meta tags, then the visible page text.
 */
export function extractFromHtml(html: string, pageUrl: string, opts: { requestedUrl?: string; httpStatus?: number } = {}): ExtractionResult {
  const $ = cheerio.load(html);
  const sources: ExtractionResult["sources"] = {};
  const notes: string[] = [];
  const meta = (key: string) => clean($(`meta[property="${key}"]`).attr("content") ?? $(`meta[name="${key}"]`).attr("content") ?? $(`meta[itemprop="${key}"]`).attr("content"));
  const canonical = absolute($('link[rel="canonical"]').attr("href"), pageUrl);
  const url = canonical && hostOf(canonical) === hostOf(pageUrl) ? canonical : pageUrl;

  const objects = jsonLdObjects($);
  const groups = objects.filter((o) => typeIs(o, "ProductGroup"));
  const products = objects.filter((o) => typeIs(o, "Product", "IndividualProduct", "ProductModel"));
  const product: Json | undefined = products.find((p) => str(p.name)) ?? groups[0] ?? products[0];
  const variants = [...groups.flatMap((g) => asArray(g.hasVariant as Json[])), ...(product ? asArray(product.hasVariant as Json[]) : [])].filter((v) => v && typeof v === "object");

  const r: ExtractionResult = {
    status: "ok",
    url,
    requestedUrl: opts.requestedUrl ?? pageUrl,
    retailer: retailerFromUrl(url) ?? meta("og:site_name") ?? hostOf(url),
    images: [],
    dimensions: {},
    colours: [],
    materials: [],
    sources,
    missing: [],
    notes,
    httpStatus: opts.httpStatus,
  };

  // ---- name
  const microName = clean($('[itemtype*="schema.org/Product"] [itemprop="name"]').first().attr("content") ?? $('[itemtype*="schema.org/Product"] [itemprop="name"]').first().text());
  const ogType = meta("og:type");
  if (product && str(product.name)) {
    r.name = clean(str(product.name));
    sources.name = "structured data";
  } else if (microName) {
    r.name = microName;
    sources.name = "microdata";
  } else if (meta("og:title")) {
    r.name = meta("og:title");
    sources.name = "Open Graph";
  } else {
    const h1 = clean($("h1").first().text());
    const title = clean($("title").text());
    if (h1 && h1.length < 200) {
      r.name = h1;
      sources.name = "page title";
    } else if (title) {
      r.name = title.split(/\s[|–-]\s/)[0];
      sources.name = "page title";
    }
  }

  // ---- brand / sku
  r.brand = clean(str(product?.brand) ?? str(product?.manufacturer) ?? $('[itemprop="brand"]').first().text() ?? undefined) || undefined;
  if (r.brand) sources.brand = product?.brand ? "structured data" : "microdata";
  r.sku = clean(str(product?.sku) ?? str(product?.mpn) ?? str(product?.productID));

  // ---- price
  const offerList = [...asArray(product?.offers as Json[]), ...variants.flatMap((v) => asArray(v.offers as Json[]))].flatMap((o) =>
    o && typeof o === "object" && typeIs(o, "AggregateOffer") ? [o, ...asArray(o.offers as Json[])] : [o],
  );
  for (const o of offerList) {
    if (!o || typeof o !== "object") continue;
    const spec = asArray(o.priceSpecification as Json[])[0];
    const amount = Number(str(o.price) ?? str(o.lowPrice) ?? str(spec?.price));
    const currency = str(o.priceCurrency) ?? str(spec?.priceCurrency) ?? "GBP";
    if (Number.isFinite(amount) && amount > 0) {
      r.price = { amount, currency };
      sources.price = "structured data";
      break;
    }
  }
  if (!r.price) {
    const micro = $('[itemprop="price"]').first();
    const amount = Number((micro.attr("content") ?? micro.text()).replace(/[^\d.]/g, ""));
    const currency = $('[itemprop="priceCurrency"]').first().attr("content") ?? "GBP";
    if (micro.length && Number.isFinite(amount) && amount > 0) {
      r.price = { amount, currency };
      sources.price = "microdata";
    }
  }
  if (!r.price) {
    const amount = Number(meta("product:price:amount") ?? meta("og:price:amount"));
    if (Number.isFinite(amount) && amount > 0) {
      r.price = { amount, currency: meta("product:price:currency") ?? meta("og:price:currency") ?? "GBP" };
      sources.price = "Open Graph";
    }
  }

  // ---- description
  const desc = clean(str(product?.description)) ?? clean($('[itemprop="description"]').first().text()) ?? meta("og:description") ?? meta("description");
  if (desc) {
    r.description = desc.length > 1500 ? `${desc.slice(0, 1500)}…` : desc;
    sources.description = product?.description ? "structured data" : meta("og:description") === desc ? "Open Graph" : "microdata";
  }

  // ---- images
  const imgs: string[] = [];
  const addImgs = (list: string[], source: FieldSource) => {
    const before = imgs.length;
    for (const u of list) {
      const a = absolute(u, url);
      if (a && !/\.svg(\?|$)/i.test(a) && !imgs.includes(a)) imgs.push(a);
    }
    if (imgs.length > before && !sources.images) sources.images = source;
  };
  addImgs(imageUrls(product?.image), "structured data");
  addImgs(variants.flatMap((v) => imageUrls(v.image)).slice(0, 8), "structured data");
  addImgs($('[itemtype*="schema.org/Product"] [itemprop="image"]').map((_, el) => $(el).attr("content") ?? $(el).attr("src") ?? $(el).attr("href") ?? "").get().filter(Boolean), "microdata");
  addImgs($('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]').map((_, el) => $(el).attr("content") ?? "").get().filter(Boolean), "Open Graph");
  r.images = imgs.slice(0, 12);

  // ---- category (needed to read rug sizes the right way round)
  const breadcrumbs = objects
    .filter((o) => typeIs(o, "BreadcrumbList"))
    .flatMap((b) => asArray(b.itemListElement as Json[]).map((i) => str(i?.name) ?? str((i?.item as Json | undefined)?.name)))
    .filter(Boolean)
    .join(" > ");
  const category = guessCategory(r.name, str(product?.category), breadcrumbs, meta("og:title"));
  if (category) {
    r.category = category;
    sources.category = r.name && guessCategory(r.name) ? sources.name : "structured data";
  }

  // ---- dimensions: structured first
  const dims: DimensionResult = {};
  const props = [...asArray(product?.additionalProperty as Json[]), ...variants.flatMap((v) => asArray(v.additionalProperty as Json[]))];
  const fromProp = (re: RegExp) => {
    const p = props.find((x) => x && re.test(str(x.name) ?? "") && !/(seat|pack|box|arm|leg|internal)/i.test(str(x.name) ?? ""));
    return p ? quantityToCm(p.value !== undefined && p.unitCode ? p : (p.value ?? str(p.value))) : undefined;
  };
  dims.widthCm = quantityToCm(product?.width) ?? fromProp(/width/i);
  dims.depthCm = quantityToCm(product?.depth) ?? fromProp(/depth/i);
  dims.heightCm = quantityToCm(product?.height) ?? fromProp(/height/i);
  const structured = dims.widthCm !== undefined || dims.depthCm !== undefined || dims.heightCm !== undefined;
  // then free text: specification rows, property values, description
  const textLines = [
    ...props.map((p) => `${str(p?.name) ?? ""}: ${str(p?.value) ?? ""}`),
    ...specLines($),
    ...(r.description ? r.description.split(/(?<=[.;])\s+|\n/) : []),
  ];
  const parsed = parseDimensions(textLines, { category: r.category });
  // When the page labels a long side "length" and gives no depth, its "width" is front to back (IKEA style).
  // IKEA's structured data even calls that long side "depth", so an explicit length on the page wins.
  const L = parsed.lengthCm;
  const lengthStyle = L !== undefined && r.category !== "rug" && (dims.depthCm === undefined || dims.depthCm === L || dims.widthCm === L);
  const otherSide = [dims.widthCm, dims.depthCm, parsed.depthCm, parsed.widthCm].find((v) => v !== undefined && v !== L);
  const merged: DimensionResult = {
    ...parsed,
    widthCm: lengthStyle ? L : (dims.widthCm ?? parsed.widthCm),
    depthCm: lengthStyle ? otherSide : (dims.depthCm ?? parsed.depthCm),
    heightCm: dims.heightCm ?? parsed.heightCm,
  };
  if (merged.widthCm !== undefined || merged.depthCm !== undefined || merged.heightCm !== undefined) {
    r.dimensions = merged;
    sources.dimensions = structured ? "structured data" : "page text";
    if (!structured && parsed.orderAssumed) notes.push(`Dimensions were written without labels ("${parsed.snippet}"), so width × depth × height order was assumed. Please check them.`);
    if (parsed.unitAssumed && !structured) notes.push("No unit was given for the dimensions, so centimetres were assumed.");
  }

  // ---- colours and materials
  const colours = new Set<string>();
  for (const c of [product?.color, ...variants.map((v) => v.color)]) for (const x of asArray(c as string[])) if (str(x)) colours.add(clean(str(x))!);
  for (const p of props) if (/colou?r/i.test(str(p?.name) ?? "") && str(p?.value)) colours.add(clean(str(p.value))!);
  if (!colours.size && meta("product:color")) colours.add(meta("product:color")!);
  r.colours = Array.from(colours).slice(0, 20);
  if (r.colours.length) sources.colours = "structured data";
  const materials = new Set<string>();
  for (const m of asArray(product?.material as string[])) if (str(m)) materials.add(clean(str(m))!);
  for (const p of props) if (/material|fabric|finish/i.test(str(p?.name) ?? "") && str(p?.value)) materials.add(clean(str(p.value))!);
  r.materials = Array.from(materials).slice(0, 10);
  if (r.materials.length) sources.materials = "structured data";

  // ---- 3D model
  const models = objects.filter((o) => typeIs(o, "3DModel"));
  const modelFromLd = models.flatMap((m) => asArray(m.encoding as Json[]).map((e) => str(e?.contentUrl))).find((u) => u && /\.(glb|gltf)(\?|$)/i.test(u));
  const modelViewer = $("model-viewer[src]").attr("src");
  const inHtml = html.match(/https?:\/\/[^"'\s<>]+?\.glb(?:\?[^"'\s<>]*)?/i)?.[0];
  const model = absolute(modelFromLd ?? modelViewer ?? inHtml, url);
  if (model) {
    r.modelUrl = model;
    sources.model = modelFromLd ? "structured data" : "page text";
  }

  // ---- status
  const essentials: ExtractedField[] = ["name", "price", "images", "dimensions"];
  r.missing = essentials.filter((f) => (f === "images" ? !r.images.length : f === "dimensions" ? !sources.dimensions : !r[f as "name" | "price"]));
  if (r.dimensions.widthCm === undefined || r.dimensions.depthCm === undefined || r.dimensions.heightCm === undefined) {
    if (sources.dimensions) notes.push("Only some dimensions were found. Fill in the rest from the product page.");
  }
  const blocked = looksBlocked(html, opts.httpStatus);
  const hasProductSignals = !!product || ogType === "product" || ogType === "og:product" || !!sources.price || $('[itemtype*="schema.org/Product"]').length > 0;
  if (blocked && !hasProductSignals) {
    r.status = "blocked";
    // the title of a challenge page ("Just a moment...") is not the product's name
    delete r.name;
    delete r.description;
    delete sources.name;
    delete sources.description;
    r.images = [];
    delete sources.images;
  } else if (!hasProductSignals && !sources.dimensions) {
    r.status = "notProduct";
    const scripts = $("script").length;
    const textLen = $("body").text().replace(/\s+/g, " ").length;
    if (scripts > 10 && textLen < 3000) notes.push("This page builds its content with JavaScript, so most details aren't in the page the server receives.");
  } else if (r.missing.length) r.status = "partial";
  return r;
}
