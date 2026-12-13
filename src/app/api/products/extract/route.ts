import { extractFromHtml, type ExtractionResult } from "@/lib/products/extract";
import { FetchError, safeFetch } from "@/lib/products/safeFetch";
import { hostOf, retailerFromUrl } from "@/lib/products/retailers";

/**
 * POST { url } -> ExtractionResult.
 * Fetches the product page server-side (avoiding browser CORS) and reads its
 * structured data. Failures come back as a result with status "failed" or
 * "blocked" and a message, so the client can fall back to manual entry.
 */
export async function POST(request: Request) {
  let url = "";
  try {
    const body = (await request.json()) as { url?: unknown };
    url = typeof body.url === "string" ? body.url.trim() : "";
  } catch {
    /* handled below */
  }
  return extract(url);
}

/** GET ?url= does the same, which makes the extractor easy to check from a browser. */
export async function GET(request: Request) {
  return extract(new URL(request.url).searchParams.get("url")?.trim() ?? "");
}

async function extract(url: string) {
  if (!url) return Response.json({ error: "Paste a product link to import." }, { status: 400 });
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

  try {
    const page = await safeFetch(url, {
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      maxBytes: 6 * 1024 * 1024,
      timeoutMs: 15000,
    });
    const html = new TextDecoder("utf-8", { fatal: false }).decode(page.body);
    if (!/html|xml/i.test(page.contentType) && !/^\s*</.test(html)) {
      return Response.json(failed(url, page.url, `That link returned ${page.contentType || "a file"}, not a product page.`, page.status));
    }
    const result = extractFromHtml(html, page.url, { requestedUrl: url, httpStatus: page.status });
    if (page.status >= 400 && result.status !== "blocked") {
      if (result.status === "notProduct") {
        result.status = page.status === 404 ? "failed" : "blocked";
        result.notes.unshift(page.status === 404 ? "The retailer says this page doesn't exist (404). Check the link." : `The retailer refused the request (HTTP ${page.status}).`);
      }
    }
    if (result.status === "blocked") result.notes.unshift(`${result.retailer} blocks automated access to its pages, so the details couldn't be read. Enter them from the product page; the link is kept.`);
    return Response.json(result);
  } catch (e) {
    const message = e instanceof FetchError ? e.message : "Something went wrong while reading that page.";
    if (e instanceof FetchError && (e.code === "invalidUrl" || e.code === "forbiddenHost")) return Response.json({ error: message }, { status: 400 });
    return Response.json(failed(url, url, message));
  }
}

function failed(requestedUrl: string, url: string, message: string, httpStatus?: number): ExtractionResult {
  return {
    status: "failed",
    url,
    requestedUrl,
    retailer: retailerFromUrl(url) ?? hostOf(url),
    images: [],
    dimensions: {},
    colours: [],
    materials: [],
    sources: {},
    missing: ["name", "price", "images", "dimensions"],
    notes: [message],
    httpStatus,
  };
}
