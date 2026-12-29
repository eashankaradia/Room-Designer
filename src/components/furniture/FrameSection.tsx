"use client";

import * as React from "react";
import { NumberField, Section, Segmented, Switch, cx } from "@/components/ui";
import { fitRepeat, frameChoice, frameCm, frameDef, frameDepthCm, framesFor, isPhotoFrame, mostFrameCm, mountCm, setFrameDepth, setFrameDesign, type FrameDef } from "@/lib/furniture/frames";
import type { FrameDesign, FurniturePlacement, ProceduralParams } from "@/lib/types";
import { Row } from "../layout/RightPanel";
import { ArtPicker } from "./ArtPicker";

/** The panel's section for the frame of a mirror, a picture or a photo. */

type Choice = ReturnType<typeof frameChoice>;
type Size = NonNullable<ProceduralParams["frameWidth"]>;

const SIZES: Array<{ value: Size; label: string }> = [{ value: "none", label: "None" }, { value: "slim", label: "Slim" }, { value: "standard", label: "Usual" }, { value: "wide", label: "Wide" }];
const round = (v: number) => Math.round(v * 10) / 10;

export function FrameSection({ f, set, locked }: { f: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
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
  return (
    <Section title="Frame">
      <div className="space-y-3" data-testid="frame-section">
        {photo && <ArtPicker params={{ ...p, artDesign: p.artDesign ?? "landscape" }} setParams={(x) => change(x)} locked={locked} />}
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
          </>
        )}
        {mirror && <Switch label="Bevelled glass" description="A sloping, polished edge round the mirror" checked={!!p.bevelledGlass} disabled={locked} onChange={(on) => change({ bevelledGlass: on || undefined })} />}
        {canMount && (
          <>
            <Switch label="Mount" description="A card border round the picture, in the second colour" checked={mount > 0} disabled={locked} onChange={(artMount) => change({ artMount })} />
            {mount > 0 && <NumberField label="Mount width" value={round(mount)} min={0.5} max={round(0.3 * Math.min(f.widthCm - 2 * thick, f.heightCm - 2 * thick))} step={0.5} disabled={locked} onCommit={(cm) => change({ mountCm: cm })} />}
            <Switch label="Glass in front" checked={!p.noGlass} disabled={locked} onChange={(on) => change({ noGlass: on ? undefined : true })} />
          </>
        )}
      </div>
    </Section>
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
