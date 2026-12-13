import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/**
 * Fetch a public web resource on the user's behalf without letting the server
 * be pointed at private networks (SSRF). Every redirect hop is re-checked.
 */

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, prefix, "ipv6");

/**
 * Note: Node's BlockList also matches IPv4 addresses against IPv4-mapped IPv6
 * rules (::ffff:0:0/96), so that range must not be added as a rule. Mapped
 * addresses are unwrapped and checked as IPv4 instead.
 */
export function isPrivateAddress(address: string, family: number): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  return blocked.check(address, family === 6 ? "ipv6" : "ipv4");
}

export class FetchError extends Error {
  constructor(
    message: string,
    public code: "invalidUrl" | "forbiddenHost" | "timeout" | "tooLarge" | "network" | "badType" | "tooManyRedirects",
    public status?: number,
  ) {
    super(message);
  }
}

/** Test-only escape hatch so the browser test can serve fixture pages from localhost. Never set in production. */
const allowLocal = () => process.env.ROOM_DESIGNER_TEST_ALLOW_LOCAL_FETCH === "1" && process.env.VERCEL !== "1";

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError("That doesn't look like a web address.", "invalidUrl");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchError("Only http and https links can be imported.", "invalidUrl");
  if (url.username || url.password) throw new FetchError("Links with a username or password can't be imported.", "invalidUrl");
  if (allowLocal() && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) return url;
  if (url.port && url.port !== "80" && url.port !== "443") throw new FetchError("Links to unusual ports can't be imported.", "forbiddenHost");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) throw new FetchError("That address isn't on the public internet.", "forbiddenHost");
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => {
    throw new FetchError(`Couldn't find the website ${host}.`, "network");
  });
  for (const a of addrs) {
    if (isPrivateAddress(a.address, a.family)) throw new FetchError("That address isn't on the public internet.", "forbiddenHost");
  }
  return url;
}

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "en-GB,en;q=0.9",
};

export interface FetchedResource {
  url: string;
  status: number;
  contentType: string;
  body: Uint8Array;
}

export async function safeFetch(
  raw: string,
  opts: { accept: string; maxBytes: number; timeoutMs: number; allowTypes?: RegExp; maxRedirects?: number },
): Promise<FetchedResource> {
  let current = raw;
  const deadline = AbortSignal.timeout(opts.timeoutMs);
  for (let hop = 0; hop <= (opts.maxRedirects ?? 5); hop++) {
    const url = await assertPublicUrl(current);
    let res: Response;
    try {
      res = await fetch(url, { redirect: "manual", signal: deadline, headers: { ...BROWSER_HEADERS, Accept: opts.accept } });
    } catch (e) {
      if (deadline.aborted) throw new FetchError("The website took too long to respond.", "timeout");
      throw new FetchError(`Couldn't reach ${url.hostname}. ${e instanceof Error && e.message ? `(${e.message})` : ""}`.trim(), "network");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      await res.body?.cancel();
      continue;
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (opts.allowTypes && res.ok && !opts.allowTypes.test(contentType)) {
      await res.body?.cancel();
      throw new FetchError(`Unexpected content type ${contentType || "(none)"}.`, "badType", res.status);
    }
    const declared = Number(res.headers.get("content-length"));
    if (declared && declared > opts.maxBytes) {
      await res.body?.cancel();
      throw new FetchError("The file is too large.", "tooLarge", res.status);
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read().catch(() => {
          throw deadline.aborted ? new FetchError("The website took too long to respond.", "timeout") : new FetchError("The connection dropped.", "network");
        });
        if (done) break;
        size += value.byteLength;
        if (size > opts.maxBytes) {
          await reader.cancel();
          throw new FetchError("The file is too large.", "tooLarge", res.status);
        }
        chunks.push(value);
      }
    }
    const body = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      body.set(c, at);
      at += c.byteLength;
    }
    return { url: url.toString(), status: res.status, contentType, body };
  }
  throw new FetchError("The link redirected too many times.", "tooManyRedirects");
}
