"use client";

import * as React from "react";
import { NumberField, Segmented, Select, Switch } from "@/components/ui";
import type { FurniturePlacement, LegStyle, ProceduralParams, RugMade, RugPattern } from "@/lib/types";
import { DOOR_STYLES, HANDLES, seesThrough } from "@/lib/furniture/wardrobe";
import { BOWL_FILLS, CANDLE_KINDS, candleDesign, candlesInRow, FLOWER_KINDS, ORNAMENTS, VASE_SHAPES, booksInStack } from "@/lib/furniture/ornaments";
import { DECOR_BY_KIND } from "@/lib/furniture/decor";
import { LITTLE_BOXES, hasHingedLid, isLittleBox, swapBox } from "@/lib/furniture/littleBoxes";
import { tableDef } from "@/lib/furniture/dressingTable";
import { Row } from "../layout/RightPanel";

/**
 * More ways to change how each kind of piece is designed: rows for the piece
 * panel (and for adding a product), on top of the ones in ShapeOptions.
 */
type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm"> & Partial<Pick<FurniturePlacement, "color" | "accentColor">>;
type SetParams = (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void;
type Options<T> = Array<{ value: T; label: string }>;

export const LEGS: Options<LegStyle> = [
  { value: "tapered", label: "Tapered" },
  { value: "splayed", label: "Splayed" },
  { value: "block", label: "Square" },
  { value: "turned", label: "Turned" },
  { value: "metal", label: "Slim metal" },
  { value: "hairpin", label: "Hairpin" },
  { value: "sled", label: "Sled" },
];

const RUG_MADE: Options<RugMade | "shaggy"> = [
  { value: "pile", label: "Soft wool pile" },
  { value: "loop", label: "Looped wool" },
  { value: "flat", label: "Flat-woven cotton" },
  { value: "jute", label: "Braided jute" },
  { value: "shaggy", label: "Long, shaggy pile" },
];

export const RUG_PATTERNS: Options<RugPattern> = [
  { value: "plain", label: "Plain" },
  { value: "border", label: "Bordered" },
  { value: "stripes", label: "Striped" },
  { value: "check", label: "Checked" },
  { value: "chevron", label: "Chevron" },
  { value: "diamond", label: "Diamond" },
  { value: "trellis", label: "Trellis" },
  { value: "medallion", label: "Traditional medallion" },
  { value: "dots", label: "Spotted" },
  { value: "fade", label: "Fading into the border colour" },
  { value: "abstract", label: "Abstract" },
];

/** Doors in a row of units, none of them mirrors. */
const FRONT_STYLES = DOOR_STYLES.filter((d) => d.value !== "mirror");

/** Pieces whose legs can be any shape, and what no legs at all is called on them. */
const LEGGED: Partial<Record<FurniturePlacement["category"], { usual: LegStyle; without?: { value: LegStyle; label: string } }>> = {
  sofa: { usual: "block", without: { value: "plinth", label: "None, down to the floor" } },
  armchair: { usual: "block", without: { value: "plinth", label: "None, down to the floor" } },
  coffeeTable: { usual: "block", without: { value: "plinth", label: "Solid block" } },
  sideTable: { usual: "block", without: { value: "plinth", label: "Solid block" } },
  diningTable: { usual: "block" },
  tvUnit: { usual: "plinth", without: { value: "plinth", label: "Plinth" } },
  sideboard: { usual: "plinth", without: { value: "plinth", label: "Plinth" } },
  bedsideTable: { usual: "plinth", without: { value: "plinth", label: "Plinth" } },
  chestOfDrawers: { usual: "plinth", without: { value: "plinth", label: "Plinth" } },
  bed: { usual: "block", without: { value: "none", label: "None" } },
  desk: { usual: "tapered" },
  dressingTable: { usual: "tapered" },
  footstool: { usual: "tapered", without: { value: "none", label: "None, down to the floor" } },
  bench: { usual: "block", without: { value: "plinth", label: "Solid block" } },
};

export function legRow(f: Input, setParams: SetParams, locked: boolean): React.ReactNode {
  const def = LEGGED[f.category];
  const p = f.params;
  if (!def) return null;
  if (f.category === "dressingTable" && !tableDef(f).legs) return null;
  if (f.category === "bed" && (p.bedBase ?? "frame") !== "frame") return null;
  // a desk with drawers each side stands on them
  if (f.category === "desk" && p.pedestal === "both") return null;
  const table = isTable(f);
  if (table && tableBase(f) !== "legs") return null;
  return (
    <Row key="legs" label="Legs">
      <Select<LegStyle> ariaLabel="Legs" value={p.legs ?? def.usual} disabled={locked} onChange={(legs) => setParams({ legs })} options={def.without ? [...LEGS, def.without] : LEGS} />
    </Row>
  );
}

const isTable = (f: Input) => f.category === "coffeeTable" || f.category === "sideTable" || f.category === "diningTable";
const tableBase = (f: Input) => f.params.tableBase ?? ((f.params.shape ?? "rect") === "rect" ? "legs" : "pedestal");

/** How many, from none up: small whole numbers as buttons. */
function Count({ label, value, options, onChange }: { label: string; value: number; options: number[]; onChange: (n: number) => void }) {
  return <Segmented<string> ariaLabel={label} value={String(value)} onChange={(v) => onChange(Number(v))} options={options.map((n) => ({ value: String(n), label: n === 0 ? "None" : String(n) }))} />;
}

export function designRows(f: Input, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const rows: React.ReactNode[] = [];
  const pick = <K extends keyof ProceduralParams>(key: K, label: string, value: NonNullable<ProceduralParams[K]> & string, options: Options<NonNullable<ProceduralParams[K]> & string>) =>
    rows.push(
      <Row key={key} label={label}>
        {options.length > 3 ? (
          <Select ariaLabel={label} value={value} disabled={locked} onChange={(v) => setParams({ [key]: v })} options={options} />
        ) : (
          <Segmented ariaLabel={label} value={value} onChange={guard((v) => setParams({ [key]: v }))} options={options} />
        )}
      </Row>,
    );
  const toggle = (key: keyof ProceduralParams, label: string, checked: boolean, description?: string) => rows.push(<Switch key={key} label={label} description={description} checked={checked} disabled={locked} onChange={(v) => setParams({ [key]: v })} />);
  const count = (key: keyof ProceduralParams, label: string, value: number, options: number[]) =>
    rows.push(
      <Row key={key} label={label}>
        <Count label={label} value={value} options={options} onChange={guard((n) => setParams({ [key]: n }))} />
      </Row>,
    );

  /** A choice that brings its usual size or colour with it. */
  const choose = <O extends { value: string; label: string }>(label: string, value: string, options: O[], onPick: (o: O) => void) =>
    rows.push(
      <Row key={label} label={label}>
        <Select<string> ariaLabel={label} value={value} disabled={locked} onChange={(v) => onPick(options.find((o) => o.value === v)!)} options={options} />
      </Row>,
    );

  switch (f.category) {
    case "sofa":
    case "armchair":
      pick("backStyle", "Back", p.backStyle ?? "cushions", [{ value: "cushions", label: "Loose cushions" }, { value: "smooth", label: "Smooth" }, { value: "buttoned", label: "Buttoned" }, { value: "channelled", label: "Channelled" }]);
      if ((p.arms ?? "both") !== "none") pick("armStyle", "Arm shape", p.armStyle ?? "square", [{ value: "square", label: "Square" }, { value: "round", label: "Rounded" }, { value: "rolled", label: "Rolled" }]);
      count("scatter", "Scatter cushions", p.scatter ?? 0, f.category === "sofa" ? [0, 1, 2, 3, 4] : [0, 1]);
      toggle("throwOver", "Throw over it", !!p.throwOver);
      if (p.throwOver) {
        if ((p.arms ?? "both") === "both") pick("throwAt", "Throw lies", p.throwAt ?? "left", [{ value: "left", label: "Left arm" }, { value: "right", label: "Right arm" }, { value: "seat", label: "Seat" }]);
        toggle("throwKnit", "Chunky knit", !!p.throwKnit);
      }
      if (f.category === "sofa") toggle("modular", "Made of separate units", !!p.modular);
      toggle("piping", "Piped seams", !!p.piping, "In the second colour");
      break;
    case "coffeeTable":
    case "sideTable":
    case "diningTable": {
      const round = (p.shape ?? "rect") !== "rect";
      pick("tableBase", "Stands on", tableBase(f), [{ value: "legs", label: "Four legs" }, { value: "pedestal", label: "Pedestal" }, { value: "tulip", label: "Tulip" }, { value: "drum", label: "Drum" }, { value: "trestle", label: "Trestles" }, { value: "cross", label: "Crossed legs" }]);
      pick("topThickness", "Top", p.topThickness ?? "standard", [{ value: "thin", label: "Thin" }, { value: "standard", label: "Standard" }, { value: "chunky", label: "Chunky" }]);
      if (!round) pick("corners", "Corners", p.corners ?? "square", [{ value: "square", label: "Square" }, { value: "rounded", label: "Rounded" }]);
      if (!round && tableBase(f) === "legs" && f.heightCm > 30) toggle("lowerShelf", "Shelf underneath", p.lowerShelf ?? f.category === "coffeeTable");
      break;
    }
    case "tvUnit":
    case "sideboard":
    case "bedsideTable":
    case "chestOfDrawers":
      if (p.fronts !== "open") {
        pick("doorStyle", "Front style", p.doorStyle ?? "flat", FRONT_STYLES.filter((o) => !seesThrough(o.value) || p.fronts !== "drawers"));
        pick("handle", "Handles", p.handle ?? "bar", HANDLES);
      }
      pick("topStyle", "Top", p.topStyle ?? "flush", [{ value: "flush", label: "Flush" }, { value: "overhang", label: "Overhanging" }, { value: "thick", label: "Thick" }]);
      break;
    case "kitchenBase":
    case "kitchenWall":
    case "kitchenTall":
      if (p.fronts !== "open") pick("doorStyle", "Door style", p.doorStyle ?? "flat", FRONT_STYLES);
      break;
    case "desk":
      pick("pedestal", "Drawers", p.pedestal ?? "none", [{ value: "none", label: "None" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "both", label: "Both sides" }]);
      break;
    case "doormat":
      pick("rugPattern", "Pattern", p.rugPattern ?? "border", RUG_PATTERNS);
      pick("shape", "Shape", p.shape ?? "rect", [{ value: "rect", label: "Rectangle" }, { value: "round", label: "Round" }]);
      break;
    case "rug":
      rows.push(
        <Row key="rugMade" label="Made of">
          <Select<RugMade | "shaggy"> ariaLabel="Made of" value={p.shaggy ? "shaggy" : (p.rugMade ?? "pile")} disabled={locked} onChange={(v) => setParams({ shaggy: v === "shaggy", rugMade: v === "shaggy" || v === "pile" ? undefined : v })} options={RUG_MADE} />
        </Row>,
      );
      if (!p.shaggy) pick("rugEdge", "Edge", p.rugEdge ?? "bound", [{ value: "bound", label: "Bound" }, { value: "contrast", label: "Second colour" }, { value: "none", label: "Unbound" }]);
      if ((p.shape ?? "rect") === "rect") toggle("fringe", "Tassels at the ends", !!p.fringe);
      break;
    case "curtains":
      pick("drawn", "Drawn", p.drawn ?? "open", [{ value: "open", label: "Open" }, { value: "half", label: "Half" }, { value: "closed", label: "Closed" }]);
      toggle("sheer", "Sheer fabric", !!p.sheer, "Thin enough to see through");
      break;
    case "cushion":
      pick("cushionShape", "Shape", p.cushionShape ?? "square", [{ value: "square", label: "Square" }, { value: "round", label: "Round" }, { value: "bolster", label: "Bolster" }]);
      toggle("piping", "Piped edge", !!p.piping, "In the second colour");
      break;
    case "officeChair":
      rows.push(<Switch key="chairArms" label="Armrests" checked={(p.arms ?? "both") !== "none"} disabled={locked} onChange={(on) => setParams({ arms: on ? "both" : "none" })} />);
      toggle("headrest", "Headrest", !!p.headrest);
      rows.push(<NumberField key="sh" label="Seat height" value={p.seatHeightCm ?? 48} min={30} max={Math.max(31, f.heightCm - 20)} disabled={locked} onCommit={(seatHeightCm) => setParams({ seatHeightCm })} />);
      break;
    case "footstool":
      pick("shape", "Shape", p.shape ?? "rect", [{ value: "rect", label: "Rectangle" }, { value: "round", label: "Round" }]);
      toggle("buttoned", "Buttoned top", !!p.buttoned);
      break;
    case "bench":
      toggle("upholstered", "Cushioned seat", !!p.upholstered);
      break;
    case "bin":
      pick("shape", "Shape", p.shape ?? "round", [{ value: "round", label: "Round" }, { value: "rect", label: "Square" }]);
      break;
    case "decoration":
      if (isLittleBox(p.decor)) {
        const from = DECOR_BY_KIND[p.decor];
        choose("Design", p.decor, LITTLE_BOXES.map((value) => ({ value, label: DECOR_BY_KIND[value].name })), (o) => {
          const to = swapBox(f as Partial<FurniturePlacement>, from, { ...DECOR_BY_KIND[o.value], kind: o.value });
          setParams(to.params, to.rest);
        });
        if (hasHingedLid(f)) toggle("lidOpen", "Lid open", !!p.lidOpen);
        break;
      }
      switch (p.decor) {
        case undefined:
        case "vase":
          choose("Shape", p.vaseShape ?? "classic", VASE_SHAPES, (o) => setParams({ vaseShape: o.value }, o.size));
          break;
        case "flowers":
          choose("Flowers", p.flowerKind ?? "roses", FLOWER_KINDS, (o) => setParams({ flowerKind: o.value }, { accentColor: o.color }));
          pick("vaseShape", "Vase", p.vaseShape ?? "classic", VASE_SHAPES);
          break;
        case "candles":
          choose("Candles", p.candleKind ?? "pillars", CANDLE_KINDS, (o) => {
            // colours nobody has changed go with the design
            const was = candleDesign(p.candleKind);
            setParams({ candleKind: o.value, candleCount: undefined, shape: o.round ? "round" : undefined }, { ...o.size, ...(f.color === was.color ? { color: o.color } : {}), ...(f.accentColor === was.accentColor ? { accentColor: o.accentColor } : {}) });
          });
          if (candleDesign(p.candleKind).row) {
            const n = candlesInRow(p.candleCount);
            // each keeps its size, so the row grows and shrinks
            rows.push(
              <Row key="candleCount" label="How many">
                <Count label="How many" value={n} options={[1, 2, 3, 4, 5]} onChange={guard((to) => setParams({ candleCount: to }, { widthCm: Math.round((f.widthCm / n) * to * 10) / 10 }))} />
              </Row>,
            );
          }
          break;
        case "ornament":
          choose("Design", p.ornament ?? "knot", ORNAMENTS, (o) => setParams({ ornament: o.value }, o.size));
          break;
        case "bowl":
          choose("In it", p.bowlFill ?? "mixed", BOWL_FILLS, (o) => setParams({ bowlFill: o.value }, { accentColor: o.color }));
          break;
        case "booksRow":
          pick("bookLay", "Books", p.bookLay ?? "upright", [{ value: "upright", label: "Upright" }, { value: "leaning", label: "Leaning" }, { value: "mixed", label: "Some flat" }]);
          break;
        case "booksStack": {
          const n = booksInStack(f.heightCm, p.bookCount);
          // each book keeps its thickness, so the stack grows and shrinks
          rows.push(<NumberField key="bookCount" label="Books in the stack" unit="" value={n} min={1} max={12} step={1} disabled={locked} onCommit={(v) => { const to = Math.round(v); setParams({ bookCount: to }, { heightCm: Math.round((f.heightCm / n) * to * 10) / 10 }); }} />);
          break;
        }
      }
      break;
    case "lighting":
      if (p.lamp === "table" && !p.lampStyle) pick("lampBase", "Base", p.lampBase ?? "ball", [{ value: "ball", label: "Ball" }, { value: "column", label: "Column" }, { value: "bottle", label: "Bottle" }, { value: "cone", label: "Cone" }, { value: "block", label: "Block" }]);
      break;
  }
  return rows;
}
