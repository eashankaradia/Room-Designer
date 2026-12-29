"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Button, ColorField, Section, Segmented, Select, Switch, cx } from "@/components/ui";
import { MADE_BEDS, canHangLong, canHaveValance, linenLook, linenOf, madeUpAs, makeUp, type LinenPart, type Made } from "@/lib/furniture/bedding";
import { setPart } from "@/lib/furniture/parts";
import { SURFACE_FINISHES, surfaceFinish } from "@/lib/materials/surfaces";
import type { BedLinen, BedPrint, FurniturePlacement, PartLook, ProceduralParams, SurfaceFinishId } from "@/lib/types";
import { ColourChips } from "../garden/BoundaryPicker";
import { Row } from "../layout/RightPanel";
import { PRINTS, drawPrint, printColour } from "../viewport/furniture/bedding/prints";

/** The panel's section for making a bed up: ready-made ones, then each layer from the sheet up. */

type Options<T extends string> = Array<{ value: T; label: string }>;

/** Colours bedding is sold in. */
const LINEN_COLOURS: Array<[string, string]> = [
  ["White", "#f7f5f0"], ["Ivory", "#efe8db"], ["Oatmeal", "#d8cdbb"], ["Sand", "#c9b496"], ["Taupe", "#9c8c7a"], ["Silver grey", "#c9c7c2"],
  ["Slate", "#6e6c69"], ["Charcoal", "#3b3f45"], ["Blush", "#ecd3cb"], ["Dusky rose", "#c48e8b"], ["Terracotta", "#b5653d"], ["Burgundy", "#6a2532"],
  ["Lilac", "#b9a8c9"], ["Powder blue", "#b9cad8"], ["Denim", "#5a7696"], ["Navy", "#263248"], ["Sage", "#a9b8a2"], ["Olive", "#7f7a5a"],
  ["Forest", "#2f5a4c"], ["Teal", "#2f6b6b"], ["Mustard", "#c99a2e"], ["Butter", "#f1e2a6"],
];
const FABRICS: Options<SurfaceFinishId> = [
  { value: "plain", label: "Smooth cotton" },
  ...SURFACE_FINISHES.filter((d) => d.group === "Fabric" && d.id !== "leather" && d.id !== "suede").map((d) => ({ value: d.id, label: d.name })),
];

/** Layers that go with another one until they are given their own look. */
const MATCHES = new Set<LinenPart>(["reverse", "sheet", "euros", "frontCushion", "valance"]);

const COVERS: Options<Made["cover"]> = [{ value: "duvet", label: "Duvet" }, { value: "quilt", label: "Quilted bedspread" }, { value: "blanket", label: "Blanket and top sheet" }, { value: "none", label: "None, just the sheet" }];
const MADE: Options<Made["made"]> = [{ value: "neat", label: "Pulled up smooth" }, { value: "turned", label: "Turned down at the top" }, { value: "corner", label: "One corner folded back" }, { value: "folded", label: "Folded at the foot" }, { value: "relaxed", label: "Relaxed" }, { value: "unmade", label: "Unmade" }];
const FILLS: Options<Made["fill"]> = [{ value: "light", label: "Light" }, { value: "medium", label: "Medium" }, { value: "plump", label: "Plump" }];
const DROPS: Options<Made["drop"]> = [{ value: "tucked", label: "Tucked in" }, { value: "short", label: "Over the mattress" }, { value: "long", label: "Long, over the sides" }];
const CREASES: Options<Made["crease"]> = [{ value: "pressed", label: "Pressed" }, { value: "soft", label: "Soft" }, { value: "rumpled", label: "Rumpled" }];
const STANDS: Options<Made["pillows"]> = [{ value: "flat", label: "Lying flat" }, { value: "propped", label: "Propped up" }];
const EDGES: Options<Made["edge"]> = [{ value: "plain", label: "Plain" }, { value: "oxford", label: "Oxford border" }, { value: "piped", label: "Piped" }, { value: "frill", label: "Frilled" }];
const THROWS: Options<Made["throw"]> = [{ value: "none", label: "None" }, { value: "foot", label: "Folded across the foot" }, { value: "half", label: "Over the end of the bed" }, { value: "corner", label: "Thrown over a corner" }];

const pictures = new Map<string, string>();
/** A little picture of a pattern in its colours. */
function printPicture(print: BedPrint, ground: string, ink: string) {
  const key = [print, ground, ink].join();
  let url = pictures.get(key);
  if (!url) {
    const c = document.createElement("canvas");
    c.width = c.height = 72;
    drawPrint(c.getContext("2d")!, 72, print, ground, ink);
    if (pictures.size > 200) pictures.clear();
    pictures.set(key, (url = c.toDataURL()));
  }
  return url;
}
const swatch = (l: PartLook): React.CSSProperties => (l.print ? { backgroundImage: `url(${printPicture(l.print, l.color, printColour(l))})`, backgroundSize: "100% 100%" } : { background: l.color });

export function BedSection({ f, setParams, locked, nearby }: { f: FurniturePlacement; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean; nearby: string[] }) {
  const [open, setOpen] = React.useState<string | null>("duvet");
  const l = linenOf(f);
  const now = madeUpAs(f);
  const set = (patch: BedLinen) => setParams({ linen: { ...f.params.linen, ...patch } });
  const wide = f.widthCm >= 120;
  const cover = l.cover === "quilt" ? "Bedspread" : l.cover === "blanket" ? "Blanket" : "Duvet";

  const pick = <K extends keyof BedLinen>(key: K, label: string, options: Options<Made[K] & string>) => (
    <Row label={label}>
      {options.length > 3 || options.reduce((n, o) => n + o.label.length, 0) > 24 ? (
        <Select ariaLabel={label} value={l[key] as Made[K] & string} disabled={locked} options={options} onChange={(v) => set({ [key]: v })} />
      ) : (
        <Segmented ariaLabel={label} value={l[key] as Made[K] & string} options={options} onChange={(v) => !locked && set({ [key]: v })} />
      )}
    </Row>
  );
  const look = (id: LinenPart, label: string, pattern = true) => <LayerLook key={id} f={f} id={id} label={label} pattern={pattern} setParams={setParams} locked={locked} nearby={nearby} />;

  /** One layer, folded to a line that shows its colour and says what it is. */
  const layer = (id: LinenPart, label: string, says: string, there: boolean, children: React.ReactNode, shows = id) => {
    const shown = open === id;
    return (
      <div key={id} data-testid={`layer-${id}`}>
        <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : id)} className="flex min-h-11 w-full items-center gap-2.5 px-2.5 py-2 text-left text-[12.5px] text-ink">
          <span aria-hidden className={cx("h-6 w-6 shrink-0 rounded-md border", there ? "border-black/15" : "border-dashed border-line-strong")} style={there ? swatch(linenLook(f, shows)) : undefined} />
          <span className="shrink-0">{label}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted">{says}</span>
          <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform", shown && "rotate-180")} />
        </button>
        {shown && <div className="space-y-3 border-t border-line px-2.5 py-3">{children}</div>}
      </div>
    );
  };
  const named = <T extends string>(options: Options<T>, v: T) => options.find((o) => o.value === v)?.label ?? "";
  const counts = (wide ? [0, 1, 2, 4] : [0, 1, 2]).map((n) => ({ value: String(n), label: n ? String(n) : "None" }));
  const cushions: Options<Made["cushions"]> = [{ value: "none", label: "None" }, { value: "one", label: "One long one" }, { value: "pair", label: "Two" }, { value: "trio", label: "Three" }, ...(wide ? [{ value: "five" as const, label: "Five" }] : [])];

  return (
    <Section title="Make the bed">
      <p className="mb-1.5 text-[12px] text-ink-soft">Start from a ready-made bed, or change each layer below.</p>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Ready-made beds" data-testid="made-beds">
        {MADE_BEDS.map((m) => {
          const to = { ...f, params: { ...f.params, ...makeUp(f, m) } };
          return (
            <button key={m.id} type="button" disabled={locked} aria-pressed={now === m.id} onClick={() => setParams(makeUp(f, m))} className={cx("flex h-9 items-center gap-2 rounded-lg border px-2 text-left text-[12px] font-medium disabled:opacity-40", now === m.id ? "border-accent bg-accent-soft/50 text-ink" : "border-line text-ink-soft hover:border-line-strong")}>
              <span className="flex shrink-0" aria-hidden>
                {([m.linen.cover === "none" ? "sheet" : "duvet", m.parts.throw ? "throw" : m.parts.frontCushion ? "frontCushion" : m.parts.scatter ? "scatter" : "pillows"] as LinenPart[]).map((id, i) => (
                  <span key={id} className={cx("h-4 w-4 rounded-full border border-black/15", i > 0 && "-ml-1.5")} style={swatch(linenLook(to, id))} />
                ))}
              </span>
              <span className="truncate">{m.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 divide-y divide-line rounded-lg border border-line" data-testid="bed-layers">
        {layer("duvet", cover, l.cover === "none" ? "None" : named(MADE, l.made), l.cover !== "none", <>
          {pick("cover", "On top", COVERS)}
          {l.cover !== "none" && <>
            {l.cover === "duvet" && pick("fill", "Thickness", FILLS)}
            {pick("made", "How it's made", l.cover === "blanket" ? MADE.filter((o) => o.value !== "neat" || l.made === "neat") : MADE)}
            {pick("drop", "Sides", canHangLong(f) ? DROPS : DROPS.filter((o) => o.value !== "long"))}
            {pick("crease", "Creases", CREASES)}
            {look("duvet", cover)}
          </>}
        </>)}
        {l.cover !== "none" && l.cover !== "blanket" && l.made !== "neat" && layer("reverse", `${cover} reverse`, f.params.parts?.reverse ? "Own colour" : `Matches the ${cover.toLowerCase()}`, true, look("reverse", "Reverse"))}
        {layer("sheet", "Sheet", f.params.parts?.sheet ? "Own colour" : "Matches the pillows", true, look("sheet", "Sheet"))}
        {layer("pillows", "Pillows", l.count ? `${l.count}, ${l.pillows === "propped" ? "propped up" : "lying flat"}` : "None", l.count > 0, <>
          <Row label="How many">
            <Segmented ariaLabel="Pillows" value={String(l.count)} options={counts} onChange={(n) => !locked && setParams({ pillowCount: Number(n) })} />
          </Row>
          {l.count > 0 && <>
            <Row label="Placed">
              <Segmented ariaLabel="Pillows placed" value={l.pillows === "stacked" ? "flat" : l.pillows} options={STANDS} onChange={(pillows) => !locked && set({ pillows })} />
            </Row>
            {pick("edge", "Edges", EDGES)}
            {look("pillows", "Pillows")}
            {l.edge === "piped" && look("trim", "Piping", false)}
          </>}
        </>)}
        {layer("euros", "Square pillows", l.euros ? "At the back" : "None", l.euros, <>
          <Switch label="Big square pillows at the back" checked={l.euros} disabled={locked} onChange={(euros) => set({ euros })} />
          {l.euros && look("euros", "Square pillows")}
        </>)}
        {layer("scatter", "Cushions", named(cushions, l.cushions), l.cushions !== "none", <>
          {pick("cushions", "Cushions", cushions)}
          {l.cushions !== "none" && l.cushions !== "one" && look("scatter", "Cushions")}
          {l.cushions !== "none" && (l.cushions !== "pair" || !wide) && look("frontCushion", l.cushions === "one" ? "Cushion" : "Front cushion")}
        </>, l.cushions === "one" ? "frontCushion" : "scatter")}
        {layer("throw", "Throw", named(THROWS, l.throw), l.throw !== "none", <>
          {pick("throw", "Throw", THROWS)}
          {l.throw !== "none" && <>
            <Switch label="Tassels" checked={l.tassels} disabled={locked} onChange={(tassels) => set({ tassels })} />
            {look("throw", "Throw")}
          </>}
        </>)}
        {canHaveValance(f) && layer("valance", "Valance", l.valance ? "Down to the floor" : "None", l.valance, <>
          <Switch label="Pleated valance" description="A skirt round the base that hides the legs." checked={l.valance} disabled={locked} onChange={(valance) => set({ valance })} />
          {l.valance && look("valance", "Valance")}
        </>)}
      </div>
    </Section>
  );
}

/** A layer's colour, fabric and pattern. */
function LayerLook({ f, id, label, pattern, setParams, locked, nearby }: { f: FurniturePlacement; id: LinenPart; label: string; pattern: boolean; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean; nearby: string[] }) {
  const { own, ...now } = linenLook(f, id);
  const set = (patch: Partial<PartLook>) => setParams(setPart(f.params, id, { ...now, ...patch }));
  const hexes = LINEN_COLOURS.map(([, hex]) => hex);
  const room = [...new Set(nearby)].filter((hex) => !hexes.includes(hex)).slice(0, 6);
  const chips = (what: string, value: string, onChange: (c: string) => void) => (
    <div className="space-y-2">
      <p className="text-[12px] text-ink-soft">{what}</p>
      <ColourChips label={what} colours={[...hexes, ...room]} names={[...LINEN_COLOURS.map(([n]) => n), ...room.map((hex) => `In this room, ${hex}`)]} value={value} disabled={locked} onChange={onChange} />
      <ColorField value={value} disabled={locked} onChange={onChange} palette="none" />
    </div>
  );
  return (
    <div className="space-y-3">
      {chips(`${label} colour`, now.color, (color) => set({ color }))}
      <Row label="Fabric">
        <Select<SurfaceFinishId> ariaLabel={`${label} fabric`} value={surfaceFinish(now.finish).id} disabled={locked} options={FABRICS} onChange={(finish) => set({ finish: finish === "plain" ? undefined : finish })} />
      </Row>
      {pattern && (
        <div>
          <p className="mb-1.5 text-[12px] text-ink-soft">Pattern: {PRINTS.find((x) => x.id === now.print)?.label ?? "none"}</p>
          <div role="group" aria-label={`${label} pattern`} className="flex flex-wrap gap-1.5">
            {[undefined, ...PRINTS].map((x) => (
              <button key={x?.id ?? "none"} type="button" disabled={locked} aria-label={x?.label ?? "No pattern"} title={x?.label ?? "No pattern"} aria-pressed={now.print === x?.id} onClick={() => set({ print: x?.id, printColor: x ? now.printColor : undefined })} className={cx("h-9 w-9 rounded-lg border border-line disabled:opacity-40", now.print === x?.id && "ring-2 ring-ink ring-offset-1 ring-offset-surface")} style={swatch({ color: now.color, print: x?.id, printColor: now.printColor })} />
            ))}
          </div>
        </div>
      )}
      {pattern && now.print && chips(`${label} pattern colour`, printColour(now), (printColor) => set({ printColor }))}
      {own && (
        <Button size="sm" disabled={locked} onClick={() => setParams(setPart(f.params, id, null))}>
          {MATCHES.has(id) ? "Match again" : "Back to how it was"}
        </Button>
      )}
    </div>
  );
}
