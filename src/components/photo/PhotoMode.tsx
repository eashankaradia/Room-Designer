"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Download, Share2, X } from "lucide-react";
import { Button, Segmented, cx } from "@/components/ui";
import type { Room, SavedView } from "@/lib/types";
import { useUIStore } from "@/lib/store/uiStore";
import { DEVELOP, type DevelopSettings } from "@/lib/photo/develop";
import { SHAPES, SHOTS, shotFor, shotOfView, type PhotoShape, type Shot, type ShotId } from "@/lib/photo/cameras";
import { usePhoto, SIZES, type PhotoSize } from "./usePhoto";

const BRIGHTNESS = [{ value: "-0.6", label: "Darker" }, { value: "0", label: "Auto" }, { value: "0.6", label: "Brighter" }];
const WARMTH = [{ value: "-0.6", label: "Cooler" }, { value: "0", label: "Auto" }, { value: "0.6", label: "Warmer" }];

/** The camera on screen when photo mode opened, if it stands in the room. */
async function viewOnScreen(room: Room, ratio: number): Promise<Shot | null> {
  const { sceneHandles, currentCamera } = await import("../viewport/Viewport3D");
  const cam = sceneHandles.camera as (typeof sceneHandles.camera & { isPerspectiveCamera?: boolean; fov?: number }) | null;
  const now = currentCamera();
  if (!cam?.isPerspectiveCamera || !now) return null;
  return shotOfView(room, now, cam.fov ?? 60, ratio);
}

/** Photo mode: the room as a photographer would show it. The editor waits underneath, exactly as it was left. */
export default function PhotoMode({ room, chosenId }: { room: Room; chosenId: string | null }) {
  const close = useUIStore((s) => s.setPhotoOpen);
  const [look, setLook] = React.useState<DevelopSettings>(DEVELOP);
  const [shape, setShape] = React.useState<PhotoShape>(() => (window.innerHeight > window.innerWidth * 1.2 ? "portrait" : "landscape"));
  const [size, setSize] = React.useState<PhotoSize>("standard");
  const [shot, setShot] = React.useState<ShotId | null>(null);
  const [here, setHere] = React.useState(false);
  const { canvas, state, take, stop } = usePhoto(look);
  const ratio = SHAPES[shape].ratio;
  const busy = state.status === "working";

  const go = React.useCallback(
    async (id: ShotId, form: PhotoShape, big: PhotoSize) => {
      const r = SHAPES[form].ratio;
      const s = id === "view" ? await viewOnScreen(room, r) : shotFor(room, id, r, chosenId);
      setShot(id);
      setShape(form);
      setSize(big);
      if (s) void take(room, s, r, big);
    },
    [room, chosenId, take],
  );

  // the first photo is of what is on screen, or else across the room from its best corner
  const began = React.useRef(false);
  React.useEffect(() => {
    if (began.current) return;
    began.current = true;
    void viewOnScreen(room, ratio).then((v) => {
      setHere(!!v);
      void go(v ? "view" : "corner", shape, size);
    });
  }, [go, ratio, room, shape, size]);

  // no graphics chip to trace light with: stand the ordinary camera there and use the ordinary high-quality picture
  const simple = state.status === "simple";
  const simpleUrl = useSimplePhoto(simple, room, shot, ratio, chosenId);

  const file = async (): Promise<File | null> => {
    const name = `${room.name.replace(/[^\w-]+/g, "-").toLowerCase() || "room"}-${shot ?? "photo"}`;
    if (simple) {
      if (!simpleUrl) return null;
      return new File([await (await fetch(simpleUrl)).blob()], `${name}.png`, { type: "image/png" });
    }
    const picture = canvas.current;
    const blob = picture && (await new Promise<Blob | null>((done) => picture.toBlob(done, "image/jpeg", 0.95)));
    return blob && new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  };
  const save = async () => {
    const f = await file();
    if (!f) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const share = async () => {
    const f = await file();
    if (f) await navigator.share({ files: [f], title: room.name }).catch(() => {});
  };
  const canShare = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File([], "a.jpg", { type: "image/jpeg" })] });
  const ready = simple ? !!simpleUrl : state.shown;
  const shots = here ? [{ id: "view" as ShotId, label: "This view", about: "What is on screen now, with the walls straightened" }, ...SHOTS] : SHOTS;

  return (
    <DialogPrimitive.Root open onOpenChange={(v) => !v && close(false)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content aria-describedby={undefined} data-testid="photo-mode" data-status={simple ? (simpleUrl ? "done" : "working") : state.status} className="fixed inset-0 z-50 flex flex-col bg-ink text-surface outline-none lg:flex-row">
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-3 lg:p-6">
            {simple ? (
              simpleUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={simpleUrl} alt="Photo of the room" className="max-h-full max-w-full object-contain" />
              )
            ) : (
              <canvas ref={canvas} role="img" aria-label="Photo of the room" className={cx("max-h-full max-w-full object-contain", !state.shown && "invisible")} />
            )}
            {!ready && state.status !== "failed" && (
              <p className="absolute text-center text-[13px] text-surface/80" role="status">
                {simple ? "Taking a simpler picture…" : `${state.stage || "Setting up"}…`}
              </p>
            )}
            {state.status === "failed" && (
              <div className="absolute max-w-xs text-center text-[13px] text-surface/90" role="alert">
                <p>This device ran out of room for the photo. A smaller one may work.</p>
                <Button className="mt-3" onClick={() => void go(shot ?? "corner", shape, "standard")}>
                  Try the standard size
                </Button>
              </div>
            )}
            {busy && (
              <div className="absolute inset-x-3 bottom-1 lg:inset-x-6 lg:bottom-3" data-testid="photo-progress">
                <div className="h-1 overflow-hidden rounded-full bg-surface/15">
                  <div className="h-full bg-surface/80 transition-[width] duration-300" style={{ width: `${Math.round(state.progress * 100)}%` }} />
                </div>
              </div>
            )}
          </div>
          <div className="max-h-[46vh] shrink-0 space-y-4 overflow-y-auto bg-surface p-4 text-ink lg:max-h-none lg:w-72">
            <div className="flex items-center justify-between">
              <DialogPrimitive.Title className="font-display text-[20px] font-medium">Photo</DialogPrimitive.Title>
              <DialogPrimitive.Close className="rounded-md p-1.5 text-muted hover:bg-panel hover:text-ink" aria-label="Back to editing">
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
            <div role="radiogroup" aria-label="Camera" className="grid grid-cols-2 gap-1.5">
              {shots.map((s) => {
                const none = s.id !== "view" && !shotFor(room, s.id, ratio, chosenId);
                return (
                  <button
                    key={s.id}
                    role="radio"
                    aria-checked={shot === s.id}
                    disabled={none}
                    title={none ? "There is nowhere to stand for this one" : s.about}
                    onClick={() => void go(s.id, shape, size)}
                    className={cx("rounded-lg border px-2.5 py-2 text-left text-[12.5px] font-medium disabled:opacity-40", shot === s.id ? "border-ink bg-panel" : "border-line hover:bg-panel")}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <Row label="Shape">
              <Segmented<PhotoShape> ariaLabel="Picture shape" value={shape} onChange={(v) => void go(shot ?? "corner", v, size)} options={(Object.keys(SHAPES) as PhotoShape[]).map((k) => ({ value: k, label: SHAPES[k].label }))} />
            </Row>
            {!simple && (
              <>
                <Row label="Size">
                  <Segmented<PhotoSize> ariaLabel="Picture size" value={size} onChange={(v) => void go(shot ?? "corner", shape, v)} options={(Object.keys(SIZES) as PhotoSize[]).map((k) => ({ value: k, label: SIZES[k].label }))} />
                </Row>
                <Row label="Brightness">
                  <Segmented ariaLabel="Brightness" value={String(look.stops)} onChange={(v) => setLook((l) => ({ ...l, stops: Number(v) }))} options={BRIGHTNESS} />
                </Row>
                <Row label="Colour">
                  <Segmented ariaLabel="Colour of the light" value={String(look.warmth)} onChange={(v) => setLook((l) => ({ ...l, warmth: Number(v) }))} options={WARMTH} />
                </Row>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={!ready} onClick={() => void save()}>
                <Download className="h-4 w-4" /> Save picture
              </Button>
              {canShare && (
                <Button disabled={!ready} onClick={() => void share()}>
                  <Share2 className="h-4 w-4" /> Share
                </Button>
              )}
              {busy && state.shown && (
                <Button variant="ghost" onClick={stop}>
                  Good enough
                </Button>
              )}
            </div>
            <p className="text-[11.5px] text-muted" data-testid="photo-note">
              {simple
                ? "This browser can't trace light, so this is the simpler high-quality picture. A recent Chrome, Edge or Safari takes true photos."
                : busy
                  ? state.shown
                    ? `${state.stage}. The picture gets finer while you wait.`
                    : `${state.stage || "Setting up"}…`
                  : "Uses the room's own lights and time of day. Change those in the editor and take another."}
            </p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <span className="text-[12px] font-medium">{label}</span>
      {children}
    </div>
  );
}

/** Takes the ordinary high-quality picture from a shot, and puts the view back afterwards. */
function useSimplePhoto(on: boolean, room: Room, id: ShotId | null, ratio: number, chosenId: string | null): string | null {
  const render = useUIStore((s) => s.render);
  const [cut, setCut] = React.useState<{ from: string; ratio: number; url: string } | null>(null);

  // that picture has the screen's shape, so it is trimmed to the one asked for
  React.useEffect(() => {
    if (!on || render.status !== "done" || !render.url) return;
    const from = render.url;
    let over = false;
    const img = new Image();
    img.onload = () => {
      if (over) return;
      const w = Math.min(img.width, img.height * ratio);
      const h = w / ratio;
      const c = document.createElement("canvas");
      c.width = Math.round(w);
      c.height = Math.round(h);
      c.getContext("2d")!.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, c.width, c.height);
      setCut({ from, ratio, url: c.toDataURL("image/png") });
    };
    img.src = from;
    return () => {
      over = true;
    };
  }, [on, render, ratio]);

  React.useEffect(() => {
    if (!on || !id) return;
    const ui = useUIStore.getState();
    const before = { mode: ui.viewMode, projection: ui.projection, ceiling: ui.showCeiling };
    let back: SavedView | null = null;
    let timer = 0;
    let over = false;
    void import("../viewport/Viewport3D").then(({ currentCamera }) => {
      if (over) return;
      const cam = currentCamera();
      if (cam && before.mode !== "plan" && before.mode !== "house") back = { id: "back", name: "", mode: before.mode, projection: before.projection, ...cam, createdAt: "" };
      const s = id === "view" ? null : shotFor(room, id, ratio, chosenId);
      ui.closeRender();
      if (s) {
        const at = (p: Shot["eye"]): [number, number, number] => [(p.x - room.lengthCm / 2) / 100, p.y / 100, (p.z - room.widthCm / 2) / 100];
        // an ordinary camera can't see through the wall behind it
        const k = s.behindCm ? (s.behindCm + 15) / Math.hypot(s.target.x - s.eye.x, s.target.z - s.eye.z) : 0;
        const eye = { x: s.eye.x + (s.target.x - s.eye.x) * k, y: s.eye.y, z: s.eye.z + (s.target.z - s.eye.z) * k };
        ui.goToView({ id: "photo", name: "", mode: "walk", projection: "perspective", position: at(eye), target: at({ ...s.target, y: eye.y - 12 }), createdAt: "" });
      }
      timer = window.setTimeout(() => useUIStore.getState().startRender(2), 1200);
    });
    return () => {
      over = true;
      window.clearTimeout(timer);
      const now = useUIStore.getState();
      now.closeRender();
      if (back) now.goToView(back);
      now.setShowCeiling(before.ceiling);
    };
  }, [on, id, room, ratio, chosenId]);

  return cut && render.status === "done" && cut.from === render.url && cut.ratio === ratio ? cut.url : null;
}
