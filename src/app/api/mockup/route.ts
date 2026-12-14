/**
 * Realistic mock-ups through Cloudflare Workers AI (FLUX.2 klein), on the free
 * daily allowance of the account whose id and token are set in Vercel:
 * CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN. The browser sends the 3D view
 * and the prompt; the token never leaves the server.
 *
 * GET  -> { configured: boolean }
 * POST multipart { prompt, image (PNG/JPEG under 512 × 512), photo × up to 3 (real room photos), width, height, quality: best|quick } -> { image: base64 JPEG/PNG }
 */

export const maxDuration = 60;

const MODELS = {
  best: "@cf/black-forest-labs/flux-2-klein-9b",
  quick: "@cf/black-forest-labs/flux-2-klein-4b",
} as const;

const config = () => {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  return account && token ? { account, token } : null;
};

export async function GET() {
  return Response.json({ configured: !!config() });
}

const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n / 16) * 16));
};

export async function POST(request: Request) {
  const cf = config();
  if (!cf) return Response.json({ error: "The free Cloudflare image generator isn't connected yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN in Vercel, then redeploy." }, { status: 503 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "That request couldn't be read." }, { status: 400 });
  }
  const prompt = String(form.get("prompt") ?? "").slice(0, 4000);
  const image = form.get("image");
  const quality = form.get("quality") === "quick" ? "quick" : "best";
  if (!prompt) return Response.json({ error: "Missing prompt." }, { status: 400 });
  if (!(image instanceof Blob) || image.size > 4 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(image.type)) return Response.json({ error: "Send the 3D view as a PNG or JPEG under 4 MB." }, { status: 400 });

  const body = new FormData();
  body.set("prompt", prompt);
  body.set("width", String(clamp(form.get("width"), 256, 1920, 1024)));
  body.set("height", String(clamp(form.get("height"), 256, 1920, 768)));
  body.set("input_image_0", image, "view.png");
  // up to three real photos of the room, so the AI can match its actual finishes and light
  let n = 1;
  for (const ph of form.getAll("photo").slice(0, 3)) {
    if (ph instanceof Blob && ph.size <= 4 * 1024 * 1024 && /^image\/(png|jpeg|webp)$/.test(ph.type)) body.set(`input_image_${n++}`, ph, `photo${n}.jpg`);
  }
  const seed = Number(form.get("seed"));
  if (Number.isInteger(seed) && seed >= 0) body.set("seed", String(seed));

  let res: Response;
  try {
    res = await fetch(`${process.env.CLOUDFLARE_API_BASE || "https://api.cloudflare.com/client/v4"}/accounts/${encodeURIComponent(cf.account)}/ai/run/${MODELS[quality]}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cf.token}` },
      body,
      signal: AbortSignal.timeout(55000),
    });
  } catch {
    return Response.json({ error: "Cloudflare didn't answer in time. Try again in a moment." }, { status: 504 });
  }
  const data = (await res.json().catch(() => null)) as { success?: boolean; result?: { image?: string }; errors?: { code?: number; message?: string }[] } | null;
  const message = data?.errors?.map((e) => e.message).filter(Boolean).join("; ") ?? "";
  if (!res.ok || !data?.result?.image) {
    if (res.status === 429 || /neuron|allocation|quota|limit/i.test(message))
      return Response.json({ error: "Today's free images are used up. They reset at midnight UK time (00:00 UTC). The Gemini option still works.", limit: true }, { status: 429 });
    if (res.status === 401 || res.status === 403) return Response.json({ error: "Cloudflare refused the token. Check that CLOUDFLARE_AI_TOKEN in Vercel is a Workers AI token for the same account." }, { status: 502 });
    return Response.json({ error: message ? `Cloudflare: ${message}` : "The image couldn't be made. Try again." }, { status: 502 });
  }
  return Response.json({ image: data.result.image, model: MODELS[quality] });
}
