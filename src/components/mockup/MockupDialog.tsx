"use client";

import * as React from "react";
import { nanoid } from "nanoid";
import { Download, ExternalLink, ImagePlus, Loader2, Trash2, WandSparkles } from "lucide-react";
import { Button, Dialog, IconButton, Segmented, Select } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { deleteImage, getImageUrl, saveImage } from "@/lib/images";
import { mockupPrompt } from "@/lib/mockup/prompt";
import { cameraInsideRoom, cornerViews, photoView } from "@/lib/views";
import { wallsOf } from "@/lib/geometry/shape";
import type { Mockup, Room, SavedView } from "@/lib/types";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The current 3D view as a high-quality render (falls back to a plain capture). */
async function captureView(): Promise<Blob> {
  const ui = useUIStore.getState();
  ui.select(null);
  await wait(150);
  ui.startRender(1);
  const url = await new Promise<string | null>((resolve) => {
    const stop = setTimeout(() => {
      unsub();
      resolve(null);
    }, 90000);
    const unsub = useUIStore.subscribe((s) => {
      if (s.render.status === "done" && s.render.url) {
        clearTimeout(stop);
        unsub();
        resolve(s.render.url);
      }
    });
  });
  useUIStore.getState().closeRender();
  let dataUrl = url;
  if (!dataUrl) {
    const { captureScreenshot } = await import("../viewport/Viewport3D");
    dataUrl = captureScreenshot();
  }
  if (!dataUrl) throw new Error("Couldn't capture the 3D view. Switch to a 3D view and try again.");
  return (await fetch(dataUrl)).blob();
}

/** Shrink a picture to fit `max` pixels on its longest side. */
async function shrink(blob: Blob, max: number, type = "image/png"): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(16, Math.round(bmp.width * k));
  const h = Math.max(16, Math.round(bmp.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  const out = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't shrink the view."))), type, 0.92));
  return { blob: out, width: bmp.width, height: bmp.height };
}

function base64ToBlob(b64: string): Blob {
  const bin = atob(b64.replace(/^data:[^,]+,/, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const type = bytes[0] === 0x89 ? "image/png" : bytes[0] === 0x52 ? "image/webp" : "image/jpeg";
  return new Blob([bytes], { type });
}

function useImageUrl(key?: string) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    if (key) void getImageUrl(key).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [key]);
  return url;
}

type Angle = { id: string; label: string; view: () => SavedView | null };
type Camera = { position: [number, number, number]; target: [number, number, number] };

/**
 * Angles for a mock-up, all from inside the room. A view from outside (the
 * dollhouse or an orbit view) shows empty space around the room, and the AI
 * fills it with more floor and ceiling, so the room comes out bigger.
 */
function anglesFor(room: Room, here: Camera | null): Angle[] {
  const inside = (v: { position: [number, number, number] }) => cameraInsideRoom(room, v.position);
  const now: Angle[] = here && inside(here)
    ? [{ id: "current", label: "Where you're standing now", view: () => ({ id: "current", name: "Where you're standing now", mode: "walk", projection: "perspective", position: here.position, target: here.target, createdAt: new Date().toISOString() }) }]
    : [];
  return [
    ...now,
    ...cornerViews(room).map((c, i) => ({ id: `corner:${i}`, label: c.name, view: () => cornerViews(room)[i] ?? null })),
    ...wallsOf(room).map((w) => {
      const v = () => photoView(room, w.id);
      return { id: `wall:${w.id}`, label: v()?.name ?? w.id, view: v };
    }),
    ...(room.views ?? []).filter((v) => v.mode !== "top" && inside(v)).map((v) => ({ id: `view:${v.id}`, label: `Saved view: ${v.name}`, view: () => ({ ...v, mode: "walk" as const, projection: "perspective" as const }) })),
  ];
}

export function MockupButton() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button aria-label="Realistic mock-up" onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-ink-soft hover:bg-panel hover:text-ink">
        <WandSparkles className="h-4 w-4" />
        <span className="hidden text-[12px] font-medium sm:inline">Mock-up</span>
      </button>
      {open && <MockupDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}

export function MockupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const room = useActiveRoom();
  const addMockup = useProjectStore((s) => s.addMockup);
  const [angleId, setAngleId] = React.useState<string | null>(null);
  // where the camera was when the dialog opened (null until read, or in plan)
  const [here, setHere] = React.useState<Camera | null>(null);
  const [quality, setQuality] = React.useState<"best" | "quick">("best");
  const [busy, setBusy] = React.useState<null | "flux" | "gemini">(null);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [geminiSource, setGeminiSource] = React.useState<{ key: string; angle: string; prompt: string } | null>(null);
  const [shown, setShown] = React.useState<Mockup | null>(null);
  const [usePhotos, setUsePhotos] = React.useState(true);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const mode = useUIStore.getState().viewMode;
    if (mode === "plan" || mode === "house") return;
    void import("../viewport/Viewport3D").then(({ currentCamera }) => {
      const cam = currentCamera();
      if (cam) setHere({ position: cam.position, target: cam.target });
    });
  }, []);

  React.useEffect(() => {
    void fetch("/api/mockup")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => setConfigured(!!d.configured))
      .catch(() => setConfigured(false));
  }, []);

  if (!room) return null;
  const design = room.designs.find((d) => d.id === room.activeDesignId);
  const mockups = design?.mockups ?? [];
  const angles = anglesFor(room, here);
  const angle = angles.find((a) => a.id === angleId) ?? angles[0];
  const screenIsOutside = !!here && !cameraInsideRoom(room, here.position);
  const roomPhotos = room.photos ?? [];
  /** The room's own reference photos (up to three), if they're to be used. */
  const photoBlobs = async (): Promise<Blob[]> => {
    if (!usePhotos) return [];
    const out: Blob[] = [];
    for (const ph of roomPhotos.slice(0, 3)) {
      const url = await getImageUrl(ph.imageKey);
      if (url) out.push(await (await fetch(url)).blob());
    }
    return out;
  };

  /** Move the camera to the chosen angle and take the 3D view. */
  const takeView = async () => {
    const ui = useUIStore.getState();
    if (ui.viewMode === "plan" || ui.viewMode === "house") ui.setViewMode("orbit");
    // always shot at eye level from inside the room, with the ceiling showing
    const v = angle.view();
    if (!v) throw new Error("Pick an angle first.");
    ui.goToView(v);
    await wait(1200);
    const label = (v.name ?? angle.label).replace(/^Saved view: /, "");
    return { blob: await captureView(), label };
  };

  const makeWithFlux = async () => {
    if (!design) return;
    setBusy("flux");
    setError(null);
    setNote(null);
    try {
      const { blob, label } = await takeView();
      const photos = await photoBlobs();
      const prompt = mockupPrompt(room, label, photos.length);
      const input = await shrink(blob, 504);
      const k = 1280 / Math.max(input.width, input.height);
      const form = new FormData();
      form.set("prompt", prompt);
      form.set("image", input.blob, "view.png");
      form.set("width", String(Math.round((input.width * k) / 16) * 16));
      form.set("height", String(Math.round((input.height * k) / 16) * 16));
      form.set("quality", quality);
      for (const ph of photos) form.append("photo", (await shrink(ph, 504, "image/jpeg")).blob, "photo.jpg");
      const res = await fetch("/api/mockup", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
      if (!res.ok || !data.image) throw new Error(data.error ?? "The picture couldn't be made. Try again.");
      const sourceKey = await saveImage(blob);
      const imageKey = await saveImage(base64ToBlob(data.image));
      const m: Mockup = { id: nanoid(), imageKey, sourceKey, angle: label, maker: "flux", prompt, createdAt: new Date().toISOString() };
      addMockup(room.id, design.id, m);
      setShown(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  };

  /** Hand the view and prompt to the Gemini app, then take its picture back. */
  const startGemini = async () => {
    setBusy("gemini");
    setError(null);
    setNote(null);
    try {
      const { blob, label } = await takeView();
      const photos = await photoBlobs();
      const prompt = mockupPrompt(room, label, photos.length);
      const key = await saveImage(blob);
      setGeminiSource({ key, angle: label, prompt });
      const file = new File([blob], `${room.name.replace(/[^\w-]+/g, "-").toLowerCase()}-view.png`, { type: "image/png" });
      // on phones, share straight into the Gemini app; elsewhere download the picture and copy the words
      const extra = photos.map((b, i) => new File([b], `room-photo-${i + 1}.${b.type === "image/png" ? "png" : "jpg"}`, { type: b.type || "image/jpeg" }));
      const files = [file, ...extra];
      if (navigator.canShare?.({ files })) {
        await navigator.clipboard?.writeText(prompt).catch(() => {});
        await navigator.share({ files, text: prompt }).catch(() => {});
        setNote("Pick Gemini in the share menu (the words are copied too, in case it only takes the picture). When Gemini has made the picture, save it and add it below.");
      } else {
        for (const f of files) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(f);
          a.download = f.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          await wait(300);
        }
        await navigator.clipboard?.writeText(prompt).catch(() => {});
        window.open("https://gemini.google.com/app", "_blank", "noopener");
        setNote(`The view${extra.length ? ` and ${extra.length} room photo${extra.length === 1 ? "" : "s"} are` : " is"} downloaded and the words are copied. In Gemini, attach ${extra.length ? "the pictures (the 3D view first)" : "the picture"}, paste the words and send. Save Gemini's picture, then add it below.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  };

  const addResult = async (file: File) => {
    if (!design) return;
    try {
      const imageKey = await saveImage(file);
      const m: Mockup = { id: nanoid(), imageKey, sourceKey: geminiSource?.key, angle: geminiSource?.angle ?? "Your chosen view", maker: "gemini", prompt: geminiSource?.prompt ?? "", createdAt: new Date().toISOString() };
      addMockup(room.id, design.id, m);
      setGeminiSource(null);
      setNote(null);
      setShown(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That picture couldn't be added.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)} title="Realistic mock-up" description={`An AI turns your 3D view into a realistic photo of ${design?.name ?? "this design"}, keeping everything exactly where it is. Pictures are saved with the design.`} width="max-w-3xl">
      {shown ? (
        <MockupViewer m={shown} onBack={() => setShown(null)} onDelete={() => { useProjectStore.getState().removeMockup(room.id, design!.id, shown.id); void deleteImage(shown.imageKey); setShown(null); }} />
      ) : (
        <div className="space-y-4" data-testid="mockup-dialog">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11.5px] font-medium text-ink-soft">Angle</p>
              <Select<string> ariaLabel="Angle" value={angle.id} onChange={setAngleId} options={angles.map((a) => ({ value: a.id, label: a.label }))} />
              {screenIsOutside && (
                <p className="mt-1 text-[11.5px] text-muted">Pictures are taken from inside the room. Your view on screen is from outside it, and the AI would fill the space around the room and make it look bigger.</p>
              )}
            </div>
            <div>
              <p className="mb-1 text-[11.5px] font-medium text-ink-soft">Quality</p>
              <Segmented ariaLabel="Quality" value={quality} onChange={setQuality} options={[{ value: "best", label: "Best (≈6 a day)" }, { value: "quick", label: "Quick (≈80 a day)" }]} />
            </div>
          </div>
          {roomPhotos.length > 0 && (
            <label className="flex items-center gap-2 text-[12.5px] text-ink">
              <input type="checkbox" checked={usePhotos} onChange={(e) => setUsePhotos(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
              Use my real room photos too ({Math.min(3, roomPhotos.length)} of {roomPhotos.length}) so the floor, walls and light match the real room
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!!busy || configured === false} onClick={() => void makeWithFlux()}>
              {busy === "flux" ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
              {busy === "flux" ? "Making it realistic…" : "Make it realistic"}
            </Button>
            <Button disabled={!!busy} onClick={() => void startGemini()}>
              {busy === "gemini" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />} Use Gemini (best detail)
            </Button>
            <Button variant="ghost" disabled={!!busy} onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-4 w-4" /> Add Gemini&apos;s picture
            </Button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addResult(f); e.target.value = ""; }} />
          </div>
          {busy === "flux" && <p className="text-[12px] text-muted">Rendering the view, then the AI paints it. This usually takes 10 to 30 seconds.</p>}
          {configured === false && <p className="text-[12px] text-muted">The one-tap generator needs the free Cloudflare account connecting in Vercel. Gemini works now.</p>}
          {note && <p className="rounded-lg bg-accent-soft/60 px-3 py-2 text-[12px] text-ink">{note}</p>}
          {error && <p className="text-[12px] text-danger">{error}</p>}
          <div>
            <p className="label-caps mb-2">Saved with this design ({mockups.length})</p>
            {mockups.length ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {mockups.map((m) => (
                  <Thumb key={m.id} m={m} onOpen={() => setShown(m)} />
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-muted">None yet. Each picture is kept with the design and the angle it was taken from.</p>
            )}
          </div>
          <p className="text-[11px] text-muted">AI pictures are impressions: they follow your layout and sizes closely, but fabrics, light and small details are the AI&apos;s interpretation, not the real products.</p>
        </div>
      )}
    </Dialog>
  );
}

function Thumb({ m, onOpen }: { m: Mockup; onOpen: () => void }) {
  const url = useImageUrl(m.imageKey);
  return (
    <button onClick={onOpen} className="overflow-hidden rounded-lg border border-line text-left hover:border-line-strong">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Mock-up, ${m.angle}`} className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="aspect-[4/3] w-full bg-panel" />
      )}
      <span className="block truncate px-2 py-1 text-[11.5px] text-ink-soft">
        {m.angle} · {m.maker === "gemini" ? "Gemini" : "FLUX.2"}
      </span>
    </button>
  );
}

function MockupViewer({ m, onBack, onDelete }: { m: Mockup; onBack: () => void; onDelete: () => void }) {
  const url = useImageUrl(m.imageKey);
  const src = useImageUrl(m.sourceKey);
  const [side, setSide] = React.useState<"ai" | "3d">("ai");
  const shown = side === "3d" && src ? src : url;
  return (
    <div className="space-y-3">
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt={side === "ai" ? `Realistic mock-up, ${m.angle}` : `3D view, ${m.angle}`} className="w-full rounded-lg border border-line" />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onBack}>
          Back
        </Button>
        {src && <Segmented ariaLabel="Show" value={side} onChange={setSide} options={[{ value: "ai", label: "Realistic" }, { value: "3d", label: "3D view" }]} />}
        <span className="text-[12px] text-muted">
          {m.angle} · {m.maker === "gemini" ? "Gemini" : "FLUX.2"} · {new Date(m.createdAt).toLocaleDateString()}
        </span>
        <span className="ml-auto flex gap-1">
          {url && (
            <IconButton label="Download" onClick={() => { const a = document.createElement("a"); a.href = url; a.download = `mockup-${m.id}.jpg`; a.click(); }}>
              <Download className="h-4 w-4" />
            </IconButton>
          )}
          <IconButton label="Delete this picture" onClick={onDelete}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </span>
      </div>
    </div>
  );
}
