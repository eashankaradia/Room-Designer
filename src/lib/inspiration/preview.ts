/**
 * Reads what a saved inspiration link shows: the post's image, title, author
 * and site, from Open Graph / Twitter card tags. Pure, so it can be tested
 * against fixture HTML. Many social sites hide posts from servers; then the
 * image is missing and the person adds a screenshot instead.
 */
export type InspirationSource = "pinterest" | "instagram" | "web" | "upload";

export interface LinkPreview {
  url: string;
  source: InspirationSource;
  title?: string;
  description?: string;
  author?: string;
  imageUrl?: string;
  /** Why the image couldn't be read, in plain words. */
  note?: string;
}

export function sourceOf(url: string): InspirationSource {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "web";
  }
  if (/(^|\.)pinterest\.[a-z.]+$/.test(host) || host === "pin.it") return "pinterest";
  if (/(^|\.)instagram\.com$/.test(host) || host === "instagr.am") return "instagram";
  return "web";
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .trim();

function metaTags(html: string) {
  const out = new Map<string, string>();
  const re = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    if (key && content !== undefined && !out.has(key)) out.set(key, decode(content));
  }
  return out;
}

const absolute = (u: string | undefined, base: string) => {
  if (!u) return undefined;
  try {
    return new URL(u, base).toString();
  } catch {
    return undefined;
  }
};

export function readLinkPreview(html: string, pageUrl: string, requestedUrl = pageUrl): LinkPreview {
  const meta = metaTags(html);
  const source = sourceOf(pageUrl) === "web" ? sourceOf(requestedUrl) : sourceOf(pageUrl);
  const title = meta.get("og:title") ?? meta.get("twitter:title") ?? (/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ? decode(/<title[^>]*>([^<]*)<\/title>/i.exec(html)![1]) : undefined);
  const description = meta.get("og:description") ?? meta.get("twitter:description") ?? meta.get("description");
  const imageUrl = absolute(meta.get("og:image:secure_url") ?? meta.get("og:image") ?? meta.get("twitter:image") ?? meta.get("twitter:image:src"), pageUrl);
  let author = meta.get("pinterestapp:pinner") ?? meta.get("article:author") ?? meta.get("author");
  // Instagram titles read "Name on Instagram: “caption”"
  if (!author && source === "instagram" && title) author = /^(.+?) (?:on|\(@[^)]+\) on) Instagram/i.exec(title)?.[1];
  const loginWall = source === "instagram" && (!imageUrl || /accounts\/login/i.test(pageUrl));
  const preview: LinkPreview = { url: requestedUrl, source, title: tidyTitle(title, source), description, author, imageUrl: loginWall ? undefined : imageUrl };
  if (!preview.imageUrl) {
    preview.note =
      source === "instagram"
        ? "Instagram didn't share this post's picture with us. Add a screenshot of it; the link is kept so you can open the post."
        : "This page didn't share a picture. Add a screenshot; the link is kept.";
  }
  return preview;
}

function tidyTitle(t: string | undefined, source: InspirationSource) {
  if (!t) return undefined;
  let s = t;
  s = s.replace(/\s*\|\s*Pinterest\s*$/i, "");
  if (source === "pinterest") s = s.replace(/^Pin on\s+/i, "");
  if (source === "instagram") s = s.replace(/^.+? on Instagram:\s*/i, "").replace(/^[“"]|[”"]$/g, "");
  s = s.trim();
  return s.length > 140 ? `${s.slice(0, 137)}…` : s || undefined;
}
