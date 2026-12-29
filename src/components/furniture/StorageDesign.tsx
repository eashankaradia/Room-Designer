"use client";

import * as React from "react";
import { FieldLabel, NumberField, Section, Segmented, Select, Switch, cx } from "@/components/ui";
import { cabinetKind, cabinetLayout, canHaveDrawersOnTop, canHaveTiers } from "@/lib/furniture/cabinets";
import { mediaSide, mediaWallLayout } from "@/lib/furniture/mediaWall";
import { backOf, bookcaseKind, columnsOf, gapsNow, hasCells, hasShelfFronts, shelfKind, shelvingLayout, spaceKey, withGap } from "@/lib/furniture/shelving";
import { glowWay } from "@/lib/furniture/shelfGlow";
import { DOOR_STYLES, HANDLES } from "@/lib/furniture/wardrobe";
import { standingIn } from "@/lib/geometry/shelves";
import type { CellFront, DoorStyle, FurnitureCategory, FurniturePlacement, LegStyle, MediaSide, ProceduralParams, Room, ShelfGlow } from "@/lib/types";
import { Row } from "../layout/RightPanel";
import { LEGS } from "./designRows";

/** The panel's section for how a shelf, bookcase, cabinet or media wall is put together. */

type SetParams = (p: Partial<ProceduralParams>) => void;
type Options<T extends string> = Array<{ value: T; label: string }>;
interface Props {
  f: FurniturePlacement;
  setParams: SetParams;
  locked: boolean;
}

const NAMES: Partial<Record<FurnitureCategory, string>> = { shelf: "shelf", bookcase: "bookcase", cabinet: "cabinet", mediaWall: "media wall" };

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: String(from + i) }));

/** A choice that changes one setting: buttons when there are up to three short ones, a list otherwise. */
function Pick<T extends string>({ label, value, options, locked, onPick }: { label: string; value: T; options: Options<T>; locked: boolean; onPick: (v: T) => void }) {
  return (
    <Row label={label}>
      {options.length > 3 || options.reduce((n, o) => n + o.label.length, 0) > 24 ? (
        <Select<T> ariaLabel={label} value={value} disabled={locked} options={options} onChange={onPick} />
      ) : (
        <Segmented<T> ariaLabel={label} value={value} options={options} onChange={(v) => !locked && onPick(v)} />
      )}
    </Row>
  );
}

/** How many: small whole numbers as buttons. */
function Count({ label, value, options, locked, onPick }: { label: string; value: number; options: Options<string>; locked: boolean; onPick: (n: number) => void }) {
  return (
    <Row label={label}>
      <Segmented<string> ariaLabel={label} value={String(value)} options={options} onChange={(v) => !locked && onPick(Number(v))} />
    </Row>
  );
}

const LIGHTS: Array<{ color: string; label: string }> = [
  { color: "#ffd9a0", label: "Warm white" },
  { color: "#fff1dc", label: "Soft white" },
  { color: "#e8f1ff", label: "Cool white" },
  { color: "#ffb03b", label: "Amber" },
  { color: "#7fb6ff", label: "Blue" },
  { color: "#b48cff", label: "Violet" },
  { color: "#ff9ec4", label: "Pink" },
  { color: "#8fe0a8", label: "Green" },
];

function LightRows({ f, setParams, locked }: Props) {
  const wall = f.category === "mediaWall";
  const on = wall ? f.params.led !== false : !!f.params.led;
  const now = f.params.ledColor;
  return (
    <div className="space-y-2">
      <Switch label={wall ? "Strip lights" : "Shelf lights"} description={wall ? undefined : "Slim strips that glow over the back."} checked={on} disabled={locked} onChange={(led) => setParams({ led })} />
      {on && (!wall || mediaWallLayout(f).shelves.length > 0) && (
        <Pick<ShelfGlow>
          label="Shelves glow"
          value={glowWay(f.params)}
          locked={locked}
          options={[{ value: "below", label: "Below" }, { value: "above", label: "Above" }, { value: "both", label: "Both" }]}
          onPick={(way) => setParams({ ledGlow: way === "below" ? undefined : way })}
        />
      )}
      {on && (
        <div role="group" aria-label="Light colour" className="flex flex-wrap gap-1.5">
          {LIGHTS.map(({ color, label }, i) => {
            const picked = now ? now === color : !wall && i === 0;
            return <button key={color} type="button" aria-label={label} title={label} aria-pressed={picked} disabled={locked} onClick={() => setParams({ ledColor: color })} className={cx("h-[30px] w-[30px] rounded-full border border-line", picked && "ring-2 ring-ink ring-offset-1 ring-offset-surface")} style={{ background: color }} />;
          })}
        </div>
      )}
    </div>
  );
}

const FRONTS: Options<CellFront | "open"> = [
  { value: "door", label: "Door" },
  { value: "glass", label: "Glass door" },
  { value: "drawer", label: "Drawer" },
  { value: "drawers", label: "Two drawers" },
  { value: "basket", label: "Basket" },
  { value: "open", label: "Open" },
];
const FRONT_LABEL = Object.fromEntries(FRONTS.map((x) => [x.value, x.label])) as Record<CellFront | "open", string>;
const SHORT: Record<CellFront, string> = { door: "Door", glass: "Glass", drawer: "Drawer", drawers: "2 drawers", basket: "Basket" };

/** A picture of the spaces: choose what goes in, then tap the spaces it goes in. */
function CellEditor({ room, f, setParams, locked }: Props & { room: Room }) {
  const [brush, setBrush] = React.useState<CellFront | "open">("door");
  const { spaces } = shelvingLayout(f);
  const inside = spaces.filter((s) => s.clear !== Infinity);
  const busy = JSON.parse(standingIn(f, room.furniture) || "{}") as Record<string, unknown[]>;
  const rows = [...new Set(inside.map((s) => s.row))].sort((a, b) => b - a);
  const taken = (key: string) => !!busy[key]?.length;
  const put = (keys: string[], what: CellFront | "open") => {
    const cells = { ...(f.params.cells ?? {}) };
    for (const key of keys) {
      if (what === "open") delete cells[key];
      else cells[key] = what;
    }
    setParams({ cells: Object.keys(cells).length ? cells : undefined });
  };
  const free = inside.map((s) => spaceKey(spaces, s)).filter((k) => !taken(k));
  return (
    <div className="space-y-2" data-testid="cell-editor">
      <FieldLabel>Doors, drawers and baskets</FieldLabel>
      <div role="radiogroup" aria-label="What to put in" className="flex flex-wrap gap-1.5">
        {FRONTS.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={brush === o.value} disabled={locked} onClick={() => setBrush(o.value)} className={cx("min-h-[34px] rounded-full border px-3 text-[12.5px]", brush === o.value ? "border-ink bg-ink text-surface" : "border-line text-ink hover:border-line-strong")}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-[11.5px] text-muted">Now tap the spaces to put it in. Tap again to open one up.</p>
      <div className="space-y-1 rounded-lg border border-line bg-panel p-1">
        {rows.map((r) => (
          <div key={r} className="flex gap-1">
            {inside
              .filter((s) => s.row === r)
              .map((s, i) => {
                const key = spaceKey(spaces, s);
                const now = s.front;
                const name = `Row ${r + 1}, space ${i + 1}: ${now ? FRONT_LABEL[now].toLowerCase() : taken(key) ? "your things stand here" : "open"}`;
                return (
                  <button key={key} type="button" data-cell={key} aria-label={name} title={name} disabled={locked || (taken(key) && !now)} onClick={() => put([key], now === brush ? "open" : brush)} className={cx("h-[38px] min-w-0 flex-1 truncate rounded border px-0.5 text-[10.5px]", now ? "border-ink/40 bg-surface font-medium text-ink" : "border-line text-muted", taken(key) && !now && "opacity-50")}>
                    {now ? SHORT[now] : taken(key) ? "In use" : "Open"}
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4">
        {brush !== "open" && (
          <button type="button" disabled={locked} onClick={() => put(free, brush)} className="min-h-[34px] text-[12.5px] text-ink underline underline-offset-2">
            Put it in all of them
          </button>
        )}
        {inside.some((s) => s.front) && (
          <button type="button" disabled={locked} onClick={() => setParams({ cells: undefined })} className="min-h-[34px] text-[12.5px] text-ink underline underline-offset-2">
            Open them all
          </button>
        )}
      </div>
    </div>
  );
}

function ShelfGaps({ f, setParams, locked }: Props) {
  const gaps = gapsNow(f);
  const [own, setOwn] = React.useState(false);
  if (gaps.length < 2) return null;
  const how = own ? "own" : (f.params.shelfSpacing ?? "even");
  return (
    <div className="space-y-2">
      <Pick
        label="Shelf spacing"
        value={how}
        locked={locked}
        options={[{ value: "even", label: "Even" }, { value: "tallBottom", label: "Taller at the bottom" }, { value: "tallTop", label: "Taller at the top" }, { value: "own", label: "Set each one" }]}
        onPick={(shelfSpacing) => {
          setOwn(false);
          setParams(shelfSpacing === "own" ? { shelfSpacing, shelfGaps: gaps } : { shelfSpacing: shelfSpacing === "even" ? undefined : shelfSpacing, shelfGaps: undefined });
        }}
      />
      {how === "own" && (
        <div className="grid grid-cols-2 gap-2.5" data-testid="shelf-gaps">
          {gaps
            .map((g, i) => <NumberField key={i} label={i === 0 ? "Bottom space" : i === gaps.length - 1 ? "Top space" : `Space ${i + 1}`} value={g} min={8} max={250} disabled={locked} onCommit={(cm) => setParams({ shelfSpacing: "own", shelfGaps: withGap(gaps, i, cm) })} />)
            .reverse()}
          <p className="col-span-2 text-[11.5px] text-muted">The other spaces share what is left.</p>
        </div>
      )}
    </div>
  );
}

const TOPS: Options<NonNullable<ProceduralParams["topStyle"]>> = [
  { value: "flush", label: "Flush" },
  { value: "overhang", label: "Overhanging" },
  { value: "thick", label: "Thick" },
  { value: "cornice", label: "Cornice" },
];
const OPAQUE = DOOR_STYLES.filter((d) => !["glass", "barred", "reeded", "mirror"].includes(d.value));

function ShelvingRows({ room, f, setParams, locked }: Props & { room: Room }) {
  const p = f.params;
  const bookcase = f.category === "bookcase";
  const kind = bookcase ? bookcaseKind(f) : shelfKind(f);
  const boxed = hasCells(f);
  const solid = bookcase && boxed;
  return (
    <>
      {kind === "bracket" && <Pick label="Brackets" value={p.bracketStyle ?? "strut"} locked={locked} onPick={(bracketStyle) => setParams({ bracketStyle })} options={[{ value: "strut", label: "With a strut" }, { value: "angle", label: "Plain angle" }, { value: "gallows", label: "Triangle" }, { value: "curved", label: "Curved" }]} />}
      {((solid && kind !== "cubes") || kind === "tiered") && <Count label="Columns" value={columnsOf(f)} options={upTo(1, 6)} locked={locked} onPick={(sections) => setParams({ sections })} />}
      <ShelfGaps f={f} setParams={setParams} locked={locked} />
      {kind === "cupboard" && <NumberField label="Cupboard height" value={Math.round(shelvingLayout(f).cupboardH)} min={26} max={Math.max(26, Math.round(f.heightCm - 40))} disabled={locked} onCommit={(cupboardCm) => setParams({ cupboardCm })} />}
      {boxed && <CellEditor room={room} f={f} setParams={setParams} locked={locked} />}
      {boxed && kind !== "cupboard" && hasShelfFronts(f) && (
        <>
          <Pick label="Door style" value={p.doorStyle ?? "flat"} options={OPAQUE} locked={locked} onPick={(doorStyle) => setParams({ doorStyle })} />
          <Pick label="Handles" value={p.handle ?? "knob"} options={HANDLES} locked={locked} onPick={(handle) => setParams({ handle })} />
        </>
      )}
      {!["floating", "ledge"].includes(kind) && <Pick label="Boards" value={p.boardThickness ?? "standard"} locked={locked} onPick={(boardThickness) => setParams({ boardThickness })} options={[{ value: "thin", label: "Thin" }, { value: "standard", label: "Usual" }, { value: "chunky", label: "Chunky" }]} />}
      {boxed && <Pick label="Back" value={backOf(f)} locked={locked} onPick={(backPanel) => setParams({ backPanel })} options={[{ value: "none", label: "Open" }, { value: "plain", label: "Plain" }, { value: "boarded", label: "Boarded" }]} />}
      {solid && (
        <>
          <Pick label="Top" value={p.topStyle ?? "flush"} options={TOPS} locked={locked} onPick={(topStyle) => setParams({ topStyle })} />
          <Pick<LegStyle> label="Stands on" value={p.legs ?? (kind === "cubes" ? "none" : "plinth")} options={BASES} locked={locked} onPick={(legs) => setParams({ legs })} />
        </>
      )}
      <LightRows f={f} setParams={setParams} locked={locked} />
    </>
  );
}

const BASES: Options<LegStyle> = [{ value: "plinth", label: "Plinth" }, { value: "none", label: "Down to the floor" }, ...LEGS];

function CabinetRows({ f, setParams, locked }: Props) {
  const p = f.params;
  const kind = cabinetKind(f);
  const lay = cabinetLayout(f);
  const doors = lay.doors.length > 0;
  const tiers = canHaveTiers(kind) && lay.doorY1 - lay.doorY0 > 70;
  return (
    <>
      {tiers && (
        <Pick<DoorStyle | "open" | "same">
          label="Upper part"
          value={p.upperDoors ?? "same"}
          locked={locked}
          options={[{ value: "same", label: "Same doors all the way up" }, { value: "open", label: "Open shelves" }, ...DOOR_STYLES.filter((d) => d.value !== "mirror").map((d) => ({ value: d.value, label: `${d.label} doors` }))]}
          onPick={(v) => setParams({ upperDoors: v === "same" ? undefined : v })}
        />
      )}
      {doors && (p.drawers ?? 0) > 0 && canHaveDrawersOnTop(kind) && <Pick label="Drawers go" value={p.drawersAt ?? "bottom"} locked={locked} onPick={(drawersAt) => setParams({ drawersAt })} options={[{ value: "bottom", label: "Below" }, { value: "top", label: "Above" }]} />}
      {doors && <Count label="Shelf spaces inside" value={lay.shelves.length - (kind === "arched" ? 1 : 0)} options={upTo(1, 7)} locked={locked} onPick={(shelves) => setParams({ shelves })} />}
      {(lay.showInside || lay.bays.length > 0) && !lay.grid && <Pick label="Back" value={p.backPanel === "boarded" ? "boarded" : "plain"} locked={locked} onPick={(backPanel) => setParams({ backPanel })} options={[{ value: "plain", label: "Plain" }, { value: "boarded", label: "Boarded" }]} />}
      {!["arched", "curved", "modular"].includes(kind) && <Pick label="Top" value={p.topStyle ?? "flush"} options={TOPS} locked={locked} onPick={(topStyle) => setParams({ topStyle })} />}
      {p.mount !== "wall" && <Pick<LegStyle> label="Stands on" value={p.legs ?? "plinth"} options={BASES} locked={locked} onPick={(legs) => setParams({ legs })} />}
      {(doors || lay.bays.length > 0) && <LightRows f={f} setParams={setParams} locked={locked} />}
    </>
  );
}

const SIDES: Options<MediaSide> = [
  { value: "plain", label: "Plain" },
  { value: "shelves", label: "Shelves" },
  { value: "cupboard", label: "Shelves over a cupboard" },
  { value: "doors", label: "Tall cupboard" },
  { value: "logs", label: "Log store" },
];

function MediaWallRows({ f, setParams, locked }: Props) {
  const p = f.params;
  const L = mediaWallLayout(f);
  const left = mediaSide(f, "left");
  const right = mediaSide(f, "right");
  const sides = [left, right];
  // each side is set on its own from here on, so changing one leaves the other
  const side = (patch: Partial<Record<"mediaLeft" | "mediaRight", MediaSide>>) => setParams({ mediaLeft: left, mediaRight: right, ...patch });
  const shape = p.mediaShape ?? "square";
  const column = L.middle.x0 + f.widthCm / 2 || f.widthCm / 2 - L.middle.x1;
  return (
    <>
      <Pick label="Shape" value={shape} locked={locked} onPick={(mediaShape) => setParams({ mediaShape })} options={[{ value: "square", label: "Square" }, { value: "curved", label: "Rounded ends" }, { value: "chimney", label: "Chimney breast" }]} />
      {shape === "chimney" && sides.every((s) => s === "plain") && <p className="text-[11.5px] text-muted">Give it shelves or cupboards at a side, and the middle stands forward of them.</p>}
      <Switch label="Floats off the floor" checked={!!p.mediaFloat} disabled={locked} onChange={(mediaFloat) => setParams({ mediaFloat })} />
      <Pick label="Left side" value={left} options={SIDES} locked={locked} onPick={(mediaLeft) => side({ mediaLeft })} />
      <Pick label="Right side" value={right} options={SIDES} locked={locked} onPick={(mediaRight) => side({ mediaRight })} />
      {sides.some((s) => s !== "plain") && <NumberField label="Width of each side" value={Math.round(column)} min={25} max={Math.max(25, Math.round((f.widthCm - 80) / 2))} disabled={locked} onCommit={(mediaSideCm) => setParams({ mediaSideCm })} />}
      {L.shelves.length > 0 && (
        <>
          <Count label="Columns each side" value={p.mediaColumns ?? 1} options={upTo(1, 3)} locked={locked} onPick={(mediaColumns) => setParams({ mediaColumns })} />
          {(p.mediaColumns ?? 1) > L.shelves.filter((s) => s.side === L.shelves[0].side).length && <p className="text-[11.5px] text-muted">Make the sides wider for that many columns.</p>}
          <Count label="Spaces each side" value={L.shelves[0].boards.length + 1} options={upTo(1, 7)} locked={locked} onPick={(shelves) => setParams({ shelves })} />
          <Pick label="Tops of the sides" value={p.sideArch ? "arch" : "square"} locked={locked} onPick={(v) => setParams({ sideArch: v === "arch" })} options={[{ value: "square", label: "Square" }, { value: "arch", label: "Arched" }]} />
        </>
      )}
      {sides.includes("cupboard") && <NumberField label="Cupboard height" value={p.cupboardCm ?? 80} min={28} max={Math.max(28, Math.round(f.heightCm - 90))} disabled={locked} onCommit={(cupboardCm) => setParams({ cupboardCm })} />}
      {L.tv && <NumberField label="TV recess height off the floor" value={Math.round(L.tv.y0)} min={10} max={200} disabled={locked} onCommit={(recessBottomCm) => setParams({ recessBottomCm })} />}
      <Pick label="Along the bottom" value={p.lowUnit ?? "none"} locked={locked} onPick={(lowUnit) => setParams({ lowUnit })} options={[{ value: "none", label: "Nothing" }, { value: "drawers", label: "Drawers" }, { value: "doors", label: "Cupboards" }]} />
      {(p.lowUnit ?? "none") !== "none" && !L.fronts.some((x) => x.key.startsWith("low")) && <p className="text-[11.5px] text-muted">There is no room along the bottom: raise the TV recess, or take out the fire.</p>}
      {L.fronts.length > 0 && (
        <>
          <Pick label="Door style" value={p.doorStyle ?? "flat"} options={OPAQUE} locked={locked} onPick={(doorStyle) => setParams({ doorStyle })} />
          <Pick label="Handles" value={p.handle ?? "bar"} options={HANDLES} locked={locked} onPick={(handle) => setParams({ handle })} />
        </>
      )}
      <Pick label="Middle is faced with" value={p.mediaFace ?? "plain"} locked={locked} onPick={(mediaFace) => setParams({ mediaFace })} options={[{ value: "plain", label: "Plaster" }, { value: "slats", label: "Slats" }, { value: "fluted", label: "Fluted" }, { value: "boards", label: "Boards" }, { value: "slabs", label: "Large slabs" }, { value: "panelled", label: "Panelling" }, { value: "brick", label: "Brick" }, { value: "stone", label: "Stacked stone" }]} />
      {L.fire && (
        <>
          <Pick label="Fire" value={p.fireBed ?? "ribbon"} locked={locked} onPick={(fireBed) => setParams({ fireBed })} options={[{ value: "ribbon", label: "Glowing ribbon" }, { value: "logs", label: "Flames over logs" }, { value: "crystals", label: "Flames over crystals" }]} />
          <Pick label="Flames" value={p.flame ?? "amber"} locked={locked} onPick={(flame) => setParams({ flame })} options={[{ value: "amber", label: "Amber" }, { value: "blue", label: "Blue" }, { value: "violet", label: "Violet" }]} />
          <Switch label="Full-width fire" checked={!!p.fireWide} disabled={locked} onChange={(fireWide) => setParams({ fireWide })} />
          {shape !== "curved" && sides.includes("plain") && <Switch label="Fire open at the ends" checked={!!p.fireWrap} disabled={locked} onChange={(fireWrap) => setParams({ fireWrap })} />}
          <Switch label="Beam over the fire" checked={!!p.mantel} disabled={locked} onChange={(mantel) => setParams({ mantel })} />
        </>
      )}
      <Pick label="Top" value={p.topStyle === "cornice" ? "cornice" : "flush"} locked={locked} onPick={(topStyle) => setParams({ topStyle })} options={[{ value: "flush", label: "Plain" }, { value: "cornice", label: "Cornice" }]} />
      <LightRows f={f} setParams={setParams} locked={locked} />
      {p.led !== false && <Switch label="Lines of light up the front" checked={!!p.mediaLines} disabled={locked} onChange={(mediaLines) => setParams({ mediaLines })} />}
    </>
  );
}

export function StorageDesignSection({ room, f, setParams, locked }: Props & { room: Room }) {
  const name = NAMES[f.category];
  if (!name || f.modelKind === "manufacturer") return null;
  const props = { f, setParams, locked };
  return (
    <Section title={`Design your ${name}`} fold="Design storage">
      <div className="space-y-3" data-testid="storage-design">
        {f.category === "cabinet" ? <CabinetRows {...props} /> : f.category === "mediaWall" ? <MediaWallRows {...props} /> : <ShelvingRows room={room} {...props} />}
      </div>
    </Section>
  );
}
