import "server-only";
import { FetchError, safeFetch } from "./safeFetch";

/** Stream a remote image or model through this origin, so it can be drawn into canvases and WebGL. */
export async function proxy(request: Request, kind: "image" | "model") {
  const target = new URL(request.url).searchParams.get("url");
  if (!target) return new Response("Missing url", { status: 400 });
  try {
    const res = await safeFetch(target, {
      accept: kind === "image" ? "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" : "model/gltf-binary,model/gltf+json,application/octet-stream,*/*;q=0.5",
      maxBytes: kind === "image" ? 15 * 1024 * 1024 : 60 * 1024 * 1024,
      timeoutMs: kind === "image" ? 15000 : 30000,
      allowTypes: kind === "image" ? /^image\/(?!svg)/i : /(gltf|octet-stream|binary|model|application\/json)/i,
    });
    if (res.status >= 400) return new Response(`Upstream returned ${res.status}`, { status: 502 });
    return new Response(res.body as BodyInit, {
      headers: {
        "Content-Type": kind === "image" ? res.contentType : res.contentType.includes("json") ? "model/gltf+json" : "model/gltf-binary",
        "Cache-Control": "public, max-age=86400, s-maxage=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    const status = e instanceof FetchError && (e.code === "invalidUrl" || e.code === "forbiddenHost") ? 400 : 502;
    return new Response(e instanceof Error ? e.message : "Proxy failed", { status });
  }
}
