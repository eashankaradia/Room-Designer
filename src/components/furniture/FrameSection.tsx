"use client";

import * as React from "react";
import { Button, ColorField, NumberField, Section, Segmented, Switch, cx } from "@/components/ui";
import {
  FRAME_MATERIALS, borderCm, cornerCm, fitRepeat, frameChoice, frameCm, frameDef, frameDepthCm, framesFor, hasJoints, isPhotoFrame, mostCornerCm, mostFrameCm, mountCm,
  resizeAbout, setFrameDepth, setFrameDesign, shapeOf, sizeForPicture, turnTo, usualFinish, type FrameDef,
} from "@/lib/furniture/frames";
import { GALLERY_LAYOUTS, arrangeGallery, fillGallery, frameAlike, galleryOf, type GalleryLayout } from "@/lib/furniture/gallery";
import { getImageUrl, readImageSize, saveImage } from "@/lib/images";
import { useProjectStore } from "@/lib/store/projectStore";
import type { FurniturePlacement, ProceduralParams, Room } from "@/lib/types";
import { Row } from "../layout/RightPanel";
import { ArtPicker } from "./ArtPicker";

/** The panel's section for the frame of a mirror, a picture or a photo. */

type Choice = ReturnType<typeof frameChoice>;
type Size = NonNullable<ProceduralParams["frameWidth"]>;

const SIZES: Array<{ value: Size; label: string }> = [{ value: "none", label: "None" }, { value: "slim", label: "Slim" }, { value: "standard", label: "Usual" }, { value: "wide", label: "Wide" }];
const round = (v: number) => Math.round(v * 10) / 10;

export function FrameSection({ room, f, set, locked }: { room: Room; f: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const p = f.params;
  const mirror = f.category === "mirror";
  const photo = isPhotoFrame(f);
  const chosen = frameChoice(f);
  const change = (params: Partial<ProceduralParams>, extra: Partial<FurniturePlacement> = {}) => !locked && set({ ...extra, params: { ...p, ...params } });
  const choices: Array<{ id: Choice; label: string }> = [
    ...framesFor(f).filter((d) => d.id !== "floating" || !photo),
    ...(f.category === "wallArt" ? ([{ id: "box", label: "Deep box" }, { id: "canvas", label: "No frame, canvas" }] as const) : []),
  ];
  const bare = chosen === "canvas";
  const thick = frameCm(f);
  const mount = mountCm(f);
  const canMount = !mirror && p.artFrame !== "canvas";
  const finish = f.finish?.main ?? usualFinish(f) ?? "plain";
  const corners = mirror ? (p.shape ?? "rect") === "rect" && chosen !== "sunburst" : !bare;
  const resize = ([w, h]: [number, number]) => !locked && set(resizeAbout(f, w, h, !photo));
  const fit = async () => {
    const url = p.artImageKey && (await getImageUrl(p.artImageKey));
    if (!url) return;
    const size = await readImageSize(url);
    resize(sizeForPicture(f, size.width / size.height));
  };
  return (
    <Section title="Frame">
      <div className="space-y-3" data-testid="frame-section">
        {photo && <ArtPicker params={{ ...p, artDesign: p.artDesign ?? "landscape" }} setParams={(x) => change(x)} locked={locked} />}
        {!mirror && (
          <>
            <Row label="Way up">
              <Segmented ariaLabel="Way up" value={shapeOf(f)} onChange={(to) => resize(turnTo(f, to))} options={[{ value: "portrait", label: "Portrait" }, { value: "landscape", label: "Landscape" }, { value: "square", label: "Square" }]} />
            </Row>
            {p.artImageKey && <Button size="sm" disabled={locked} onClick={() => void fit()}>Fit the frame to my photo</Button>}
          </>
        )}
        <div role="radiogroup" aria-label="Frame design" className="grid grid-cols-4 gap-1.5">
          {choices.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={chosen === id}
              disabled={locked}
              onClick={() => {
                const to = setFrameDesign(f, id);
                change(to.params, to.extra);
              }}
              className={cx("rounded-md border-2 p-1 text-center text-[11px] leading-tight transition-colors disabled:opacity-50", chosen === id ? "border-accent" : "border-transparent hover:border-line-strong")}
            >
              <FramePicture id={id} color={f.color} />
              <span className="mt-1 block">{label}</span>
            </button>
          ))}
        </div>
        {!bare && (
          <>
            <div role="radiogroup" aria-label="Frame material" className="flex flex-wrap gap-1.5">
              {FRAME_MATERIALS.map((m) => {
                const on = f.color.toLowerCase() === m.color && finish === m.finish;
                return (
                  <button
                    key={m.label}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={m.label}
                    title={m.label}
                    disabled={locked}
                    onClick={() => set({ color: m.color, finish: { ...f.finish, main: m.finish } })}
                    className={cx("flex items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2 text-[11px] disabled:opacity-50", on ? "border-accent" : "border-line-strong hover:border-accent")}
                  >
                    <span className="h-4 w-4 rounded-full border border-line-strong" style={{ background: m.color }} />
                    {m.label}
                  </button>
                );
              })}
            </div>
            <Row label="Thickness">
              <Segmented<Size | "own">
                ariaLabel="Frame thickness"
                value={p.frameCm !== undefined ? "own" : (p.frameWidth ?? "standard")}
                onChange={(v) => v !== "own" && change({ frameWidth: v === "standard" ? undefined : v, frameCm: undefined })}
                options={SIZES}
              />
            </Row>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Exact thickness" value={round(thick)} min={0} max={mostFrameCm(f)} step={0.5} disabled={locked} onCommit={(cm) => change({ frameCm: cm, ...(p.frameWidth === "none" ? { frameWidth: undefined } : {}) })} />
              <NumberField
                label="Depth"
                value={round(frameDepthCm(f))}
                min={mirror ? 1 : photo ? 0.5 : 1.5}
                max={photo ? round(f.depthCm * 0.6) : 15}
                step={0.5}
                disabled={locked}
                onCommit={(cm) => {
                  const to = setFrameDepth(f, cm);
                  change(to.params, to.extra);
                }}
              />
            </div>
            {corners && <NumberField label="Rounded corners" value={round(cornerCm(f))} min={0} max={mostCornerCm(f)} step={0.5} disabled={locked} onCommit={(cm) => change({ cornerCm: cm || undefined })} />}
            {hasJoints(f) && (
              <Row label="Corner joints">
                <Segmented ariaLabel="Corner joints" value={p.frameJoint ?? "mitred"} onChange={(v) => change({ frameJoint: v === "mitred" ? undefined : v })} options={[{ value: "mitred", label: "Mitred" }, { value: "straight", label: "Straight" }, { value: "blocks", label: "Blocks" }]} />
              </Row>
            )}
          </>
        )}
        {mirror && <Switch label="Bevelled glass" description="A sloping, polished edge round the mirror" checked={!!p.bevelledGlass} disabled={locked} onChange={(on) => change({ bevelledGlass: on || undefined })} />}
        {canMount && (
          <>
            <Switch label="Mount" description="A card border round the picture" checked={mount > 0} disabled={locked} onChange={(artMount) => change({ artMount })} />
            {mount > 0 && (
              <>
                <NumberField label="Mount width" value={round(mount)} min={0.5} max={round(0.3 * Math.min(f.widthCm - 2 * thick, f.heightCm - 2 * thick))} step={0.5} disabled={locked} onCommit={(cm) => change({ mountCm: cm })} />
                <ColorField label="Mount colour" value={f.accentColor} palette="items" disabled={locked} onChange={(accentColor) => set({ accentColor })} />
              </>
            )}
            <Switch label="Inner border" description="A thin raised line inside the frame" checked={borderCm(f) > 0} disabled={locked} onChange={(on) => change({ innerBorder: on ? "#d9b25a" : undefined })} />
            {p.innerBorder && <ColorField label="Border colour" value={p.innerBorder} palette="items" disabled={locked} onChange={(innerBorder) => change({ innerBorder })} />}
            <Row label="Glass">
              <Segmented ariaLabel="Glass" value={p.pictureGlass ?? "clear"} onChange={(v) => change({ pictureGlass: v === "clear" ? undefined : v })} options={[{ value: "clear", label: "Clear" }, { value: "soft", label: "Matt", title: "Non-reflective" }, { value: "none", label: "None" }]} />
            </Row>
          </>
        )}
        {f.category === "wallArt" && <GalleryWall room={room} f={f} locked={locked} />}
      </div>
    </Section>
  );
}

/** Several pictures arranged together, starting from this one. */
function GalleryWall({ room, f, locked }: { room: Room; f: FurniturePlacement; locked: boolean }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const arrange = useProjectStore((s) => s.arrangeFurniture);
  const count = galleryOf(room, f).length;
  const fill = async (files: File[]) => {
    if (!files.length) return;
    setNote("Adding your photos…");
    const photos: Array<{ key: string; aspect: number }> = [];
    let failed = 0;
    for (const file of files.slice(0, count)) {
      try {
        const key = await saveImage(file);
        const size = await readImageSize((await getImageUrl(key))!);
        photos.push({ key, aspect: size.width / size.height });
      } catch {
        failed++;
      }
    }
    if (photos.length) arrange(room.id, (r) => fillGallery(r, f, photos));
    setNote([failed ? `${failed} couldn't be used.` : "", files.length > count ? `There are ${count} frames, so the first ${count} photos were used.` : ""].join(" ").trim() || null);
  };
  return (
    <div className="space-y-2 border-t border-line pt-3" data-testid="gallery-wall">
      <div className="text-[12px] font-medium text-ink-soft">Gallery wall</div>
      <div className="grid grid-cols-4 gap-1.5">
        {GALLERY_LAYOUTS.map((l) => (
          <button key={l.id} type="button" aria-label={l.label} title={l.label} disabled={locked} onClick={() => arrange(room.id, (r) => arrangeGallery(r, r.furniture.find((o) => o.id === f.id) ?? f, l))} className="rounded-md border border-line-strong p-1 text-center text-[11px] leading-tight hover:border-accent disabled:opacity-50">
            <LayoutPicture layout={l} />
            <span className="mt-1 block">{l.label}</span>
          </button>
        ))}
      </div>
      {count > 1 ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" disabled={locked} onClick={() => arrange(room.id, (r) => frameAlike(r, f))}>Frame them all like this</Button>
            <Button size="sm" disabled={locked} onClick={() => input.current?.click()}>Fill with my photos</Button>
          </div>
          <input ref={input} type="file" accept="image/*" multiple className="hidden" data-testid="gallery-photo-input" onChange={(e) => { void fill([...(e.target.files ?? [])]); e.target.value = ""; }} />
          <p className="text-[11px] text-muted">{note ?? "Each picture is its own piece: tap one to move, resize or reframe it."}</p>
        </>
      ) : (
        <p className="text-[11px] text-muted">Hang more pictures round this one, framed to match.</p>
      )}
    </div>
  );
}

function LayoutPicture({ layout: { cells } }: { layout: GalleryLayout }) {
  const x0 = Math.min(...cells.map((c) => c.x));
  const y1 = Math.max(...cells.map((c) => c.y + c.h));
  const w = Math.max(...cells.map((c) => c.x + c.w)) - x0;
  const h = y1 - Math.min(...cells.map((c) => c.y));
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} className="aspect-square w-full" aria-hidden>
      {cells.map((c, i) => <rect key={i} x={c.x - x0} y={y1 - c.y - c.h} width={c.w} height={c.h} rx={1.5} fill="none" stroke="currentColor" strokeWidth={4} />)}
    </svg>
  );
}

const drawn = new Map<string, string>();
/** The corner of a frame, lit from the top left. */
function FramePicture({ id, color }: { id: Choice; color: string }) {
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    const key = `${id}|${color}`;
    let u = drawn.get(key);
    if (!u) {
      if (drawn.size > 300) drawn.clear();
      drawn.set(key, (u = corner(id, color)));
    }
    setUrl(u);
  }, [id, color]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="aspect-square w-full rounded-[3px]" /> : <span className="block aspect-square w-full" />;
}

const PX = 112;
function corner(id: Choice, color: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PX;
  const c = canvas.getContext("2d")!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const image = c.createImageData(PX, PX);
  const put = (x: number, y: number, R: number, G: number, B: number) => image.data.set([R, G, B, 255], (y * PX + x) * 4);
  const d: FrameDef = frameDef(id === "box" || id === "canvas" ? "plain" : id);
  const f = 7;
  const edge = 6;
  const face = id === "canvas" ? 0 : id === "sunburst" ? 0 : id === "floating" ? 9 : id === "panes" || id === "plain" ? 20 : id === "box" ? 22 : id === "bamboo" || id === "rope" || id === "rounded" ? 26 : 50;
  const perCm = Math.max(face, 1) / f;
  const repeat = fitRepeat(d, f, 60);
  const deep = d.deep * 0.8;
  const heightAt = (x: number, y: number) => {
    const inset = Math.min(x, y) - edge;
    const s = (Math.max(x, y) - edge) / perCm;
    const at = { u: 0, s, f, repeat, corners: true };
    let i = inset / face;
    if (d.edge) i = i < 0 ? i : i - d.edge(at) * (1 - Math.min(1, i)) ** 2;
    if (inset < 0 || i < 0) return -1;
    if (i >= 1) return -2;
    let h = d.height({ ...at, u: i }) * deep;
    if (d.beads) {
      const br = d.beads.r * f;
      const along = ((s / (2.06 * br)) % 1) - 0.5;
      const across = ((i - d.beads.u) * f) / br;
      h = Math.max(h, deep * 0.4 + br * Math.sqrt(Math.max(0, 1 - (2.06 * along) ** 2 - across ** 2)));
    }
    return h;
  };
  for (let y = 0; y < PX; y++)
    for (let x = 0; x < PX; x++) {
      if (id === "sunburst") {
        const dx = x - PX / 2;
        const dy = y - PX / 2;
        const rad = Math.hypot(dx, dy);
        const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * 24;
        const n = Math.round(turn);
        const reach = n % 6 === 0 ? 52 : n % 2 === 0 ? 45 : 37;
        const k = 0.8 + 0.35 * Math.cos(Math.atan2(dy + 1, dx + 1) + 2.3);
        if (rad < 22) put(x, y, 214 - y * 0.3, 222 - y * 0.3, 224 - y * 0.25);
        else if (rad < 27 || (rad < reach && Math.abs(turn - n) < 0.3 * (1 - (rad - 24) / 40))) put(x, y, r * k, g * k, b * k);
        else put(x, y, 233, 228, 219);
        continue;
      }
      const h = heightAt(x, y);
      if (h === -1) put(x, y, 233, 228, 219);
      else if (h === -2) {
        const i = Math.min(x, y) - edge - face;
        const bar = id === "panes" && (Math.abs(x - 72) < 4 || Math.abs(y - 72) < 4);
        // a shadow from the frame falls on what it holds
        const shade = Math.min(1, 0.62 + i / (id === "box" ? 40 : 18));
        if (bar) put(x, y, r, g, b);
        else if (id === "floating" && i < 6) put(x, y, 50, 47, 44);
        else if (id === "canvas" || id === "floating") {
          const v = 1 - 0.07 * (((x >> 1) + (y >> 1)) % 2);
          const sky = y + 10 * Math.sin(x / 17) < 70;
          put(x, y, (sky ? 205 : 122) * v, (sky ? 214 : 148) * v, (sky ? 214 : 128) * v);
        } else put(x, y, (222 - y * 0.2) * shade, (229 - y * 0.2) * shade, (231 - y * 0.15) * shade);
      } else {
        const px = Math.max(heightAt(x + 1, y), 0) - h;
        const py = Math.max(heightAt(x, y + 1), 0) - h;
        const [nx, ny] = [-px * perCm, -py * perCm];
        const len = Math.hypot(nx, ny, 1);
        const lit = Math.max(0, (-0.5 * nx - 0.62 * ny + 0.6) / len);
        const shine = Math.max(0, (-0.33 * nx - 0.4 * ny + 0.86) / len) ** 24 * 60;
        const k = 0.38 + 0.95 * lit;
        put(x, y, r * k + shine, g * k + shine, b * k + shine);
      }
    }
  c.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
