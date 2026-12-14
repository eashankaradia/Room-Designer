import { FetchError, safeFetch } from "@/lib/products/safeFetch";
import { readLinkPreview, sourceOf } from "@/lib/inspiration/preview";

/**
 * GET ?url= -> LinkPreview for a Pinterest, Instagram or other link: its
 * picture, title and author. Fetched server-side with the same guards as
 * product import (public addresses only, size and time limits).
 */
export async function GET(request: Request) {
  let url = new URL(request.url).searchParams.get("url")?.trim() ?? "";
  if (!url) return Response.json({ error: "Paste a link to save." }, { status: 400 });
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  try {
    const page = await safeFetch(url, { accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", maxBytes: 4 * 1024 * 1024, timeoutMs: 12000 });
    const html = new TextDecoder("utf-8", { fatal: false }).decode(page.body);
    return Response.json(readLinkPreview(html, page.url, url));
  } catch (e) {
    if (e instanceof FetchError && (e.code === "invalidUrl" || e.code === "forbiddenHost")) return Response.json({ error: e.message }, { status: 400 });
    return Response.json({ url, source: sourceOf(url), note: "That page couldn't be read just now. Add a screenshot; the link is kept." });
  }
}
