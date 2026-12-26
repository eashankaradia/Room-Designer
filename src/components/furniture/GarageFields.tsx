"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { Select, Switch } from "@/components/ui";
import { GARAGE_BAYS, GARAGE_KINDS, MAX_BAYS, TOOL_BOARDS, TOOL_SETS, baysOf, garageAcross, garageHigh, garageKind, garageLayout, garageOnWall, garagePresetFor, garagePresets, toolBoardOf } from "@/lib/furniture/garage";
import { DOOR_STYLES, HANDLES, seesThrough } from "@/lib/furniture/wardrobe";
import type { FurniturePlacement, GarageBay, GarageStorageKind, ProceduralParams, ToolBoardStyle, ToolSet } from "@/lib/types";
import { Row } from "../layout/RightPanel";

type Shape = Pick<FurniturePlacement, "category" | "params" | "depthCm" | "heightCm" | "widthCm">;
type SetParams = (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void;

/** Buttons are sized in px: the app's root font is small, and these are for thumbs. */
const small = "inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-soft transition-colors hover:border-line-strong hover:text-ink disabled:opacity-35";

/** One fewer, the number, one more. */
function Counter({ label, value, range: [from, to], disabled, onChange }: { label: string; value: number; range: [number, number]; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button className={small} aria-label={`Fewer: ${label.toLowerCase()}`} disabled={disabled || value <= from} onClick={() => onChange(value - 1)}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-8 text-center text-[14px] font-medium tabular-nums text-ink" aria-live="polite">
        {value}
      </span>
      <button className={small} aria-label={`More: ${label.toLowerCase()}`} disabled={disabled || value >= to} onClick={() => onChange(value + 1)}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

const options = <T extends string>(of: Record<T, string>) => (Object.keys(of) as T[]).map((value) => ({ value, label: of[value] }));

/** Wall units, built section by section: what each one is, its place in the row, and adding or taking one away. The others keep their width. */
function Sections({ f, setParams, locked }: { f: Shape; setParams: SetParams; locked: boolean }) {
  const bays = baysOf(f);
  const each = f.widthCm / bays.length;
  const apply = (next: GarageBay[]) => setParams({ bays: next }, next.length === bays.length ? undefined : { widthCm: Math.round(each * next.length) });
  // what is kept in a section is known by its number, so moving one takes its things along
  const reorder = (i: number, j: number) => {
    const next = [...bays];
    [next[i], next[j]] = [next[j], next[i]];
    setParams({ bays: next, ...rekeyed(f, (n) => (n === i ? j : n === j ? i : n)) });
  };
  const remove = (i: number) => {
    setParams({ bays: bays.filter((_, k) => k !== i), ...rekeyed(f, (n) => (n === i ? null : n > i ? n - 1 : n)) }, { widthCm: Math.round(each * (bays.length - 1)) });
  };
  return (
    <div className="space-y-1.5" data-testid="garage-sections">
      <div className="text-[13px] text-ink-soft">Sections, left to right</div>
      {bays.map((bay, i) => (
        <div key={i} className="flex items-center gap-1">
          <span className="w-4 shrink-0 text-[12px] tabular-nums text-muted">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <Select<GarageBay> ariaLabel={`Section ${i + 1}`} value={bay} disabled={locked} onChange={(to) => apply(bays.map((b, k) => (k === i ? to : b)))} options={options(GARAGE_BAYS)} />
          </div>
          <button className={small} aria-label={`Move section ${i + 1} left`} disabled={locked || i === 0} onClick={() => reorder(i, i - 1)}>
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button className={small} aria-label={`Move section ${i + 1} right`} disabled={locked || i === bays.length - 1} onClick={() => reorder(i, i + 1)}>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button className={small} aria-label={`Remove section ${i + 1}`} disabled={locked || bays.length === 1} onClick={() => remove(i)}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        className="flex h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-[13px] text-ink-soft hover:text-ink disabled:opacity-40"
        disabled={locked || bays.length >= MAX_BAYS}
        onClick={() => apply([...bays, "cupboards"])}
      >
        <Plus className="h-4 w-4" /> Add a section
      </button>
      <p className="text-[11px] text-muted">Each section is {Math.round(each)} cm wide. Change the width of the whole piece to make them wider or narrower.</p>
    </div>
  );
}

/** What is kept in each section, with the sections given new numbers (null: gone). */
function rekeyed(f: Shape, to: (n: number) => number | null): Partial<ProceduralParams> {
  if (!f.params.contents) return {};
  const contents: NonNullable<ProceduralParams["contents"]> = {};
  for (const [key, what] of Object.entries(f.params.contents)) {
    const at = /^b(\d+)(.*)$/.exec(key);
    if (!at) contents[key] = what;
    else {
      const n = to(Number(at[1]));
      if (n !== null) contents[`b${n}${at[2]}`] = what;
    }
  }
  return { contents };
}

/** Garage storage: the kind, how many of everything, what it is made of, what hangs on it, and doors shown open. */
export function garageRows(f: Shape, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const kind = garageKind(f);
  const type = GARAGE_KINDS[kind];
  const lay = garageLayout(f);
  const rows: React.ReactNode[] = [];
  // a piece on the wall can be another piece on the wall, and one on the floor another on the floor
  const kinds = (Object.keys(GARAGE_KINDS) as GarageStorageKind[]).filter((k) => k === kind || (kind !== "overhead" && k !== "overhead" && garageOnWall(k) === garageOnWall(kind)));
  if (kinds.length > 1)
    rows.push(
      <Row key="gkind" label="Type">
        <Select<GarageStorageKind>
          ariaLabel="Garage storage type"
          value={kind}
          onChange={guard((k: GarageStorageKind) => {
            if (k === kind) return;
            const to = garagePresetFor(k);
            const name = (f as Partial<FurniturePlacement>).name;
            const stock = garagePresets().some((q) => q.name === name);
            const none: Partial<ProceduralParams> = { sections: undefined, shelves: undefined, bays: undefined, deck: undefined, toolBoard: undefined, toolSet: undefined, benchUnder: undefined, benchBack: undefined, vice: undefined, castors: undefined, contents: undefined, doorsOpen: false };
            setParams({ ...none, ...to.params }, { widthCm: to.widthCm, depthCm: to.depthCm, heightCm: to.heightCm, ...(garageOnWall(k) ? { elevationCm: to.elevationCm } : {}), ...(stock ? { name: to.name } : {}) });
          })}
          options={kinds.map((value) => ({ value, label: GARAGE_KINDS[value].label }))}
        />
      </Row>,
    );
  if (kind === "wallSystem") rows.push(<Sections key="gbays" f={f} setParams={setParams} locked={locked} />);
  if (type.across) {
    const n = garageAcross(f);
    rows.push(
      <Row key="gacross" label={type.across.label}>
        {/* one more bay makes the piece longer, except for drawers side by side in a chest */}
        <Counter label={type.across.label} value={n} range={type.across.range} disabled={locked} onChange={(sections) => setParams({ sections }, kind === "toolChest" ? undefined : { widthCm: Math.round((f.widthCm / n) * sections) })} />
      </Row>,
    );
  }
  if (type.high)
    rows.push(
      <Row key="ghigh" label={type.high.label}>
        <Counter label={type.high.label} value={garageHigh(f)} range={type.high.range} disabled={locked} onChange={(shelves) => setParams({ shelves })} />
      </Row>,
    );
  if (kind === "racking")
    rows.push(
      <Row key="gdeck" label="Shelves made of">
        <Select ariaLabel="Shelves made of" value={p.deck ?? "board"} onChange={guard((deck: "board" | "wire" | "steel") => setParams({ deck }))} options={[{ value: "board", label: "Timber board" }, { value: "wire", label: "Wire mesh" }, { value: "steel", label: "Solid steel" }]} />
      </Row>,
    );
  if (kind === "workbench") {
    rows.push(
      <Row key="gunder" label="Under the top">
        <Select
          ariaLabel="Under the top"
          value={p.benchUnder ?? "shelf"}
          onChange={guard((benchUnder: NonNullable<ProceduralParams["benchUnder"]>) => setParams({ benchUnder }))}
          options={[{ value: "open", label: "Nothing, to sit at" }, { value: "shelf", label: "A shelf" }, { value: "drawers", label: "Drawers" }, { value: "cupboards", label: "Cupboards" }, { value: "mixed", label: "Drawers and cupboards" }]}
        />
      </Row>,
      <Switch
        key="gback"
        label="Tool board behind it"
        checked={p.benchBack === "board"}
        disabled={locked}
        // the worktop stays at the height it is
        onChange={(on) => setParams({ benchBack: on ? "board" : "none" }, { heightCm: on ? Math.max(200, f.heightCm) : Math.round(lay.worktop ?? 90) })}
      />,
      <Switch key="gvice" label="Vice on the worktop" checked={!!p.vice} disabled={locked} onChange={(vice) => setParams({ vice })} />,
    );
  }
  if (type.castors) rows.push(<Switch key="gwheels" label="On wheels" checked={kind === "toolChest" ? p.castors !== false : !!p.castors} disabled={locked} onChange={(castors) => setParams({ castors })} />);
  if (lay.areas.length > 0)
    rows.push(
      <Row key="gboard" label="Tool board">
        <Select<ToolBoardStyle> ariaLabel="Tool board" value={toolBoardOf(f)} onChange={guard((toolBoard: ToolBoardStyle) => setParams({ toolBoard }))} options={options(TOOL_BOARDS)} />
      </Row>,
      <Row key="gtools" label="Hanging on it">
        <Select<ToolSet>
          ariaLabel="Hanging on it"
          value={p.toolSet ?? "hand"}
          onChange={guard((toolSet: ToolSet) => setParams({ toolSet, filled: undefined }))}
          options={options(TOOL_SETS)}
        />
      </Row>,
    );
  if (lay.fronts.length > 0) {
    const doors = lay.fronts.some((d) => d.kind === "door");
    rows.push(
      <Row key="gstyle" label={doors ? "Door style" : "Drawer style"}>
        <Select ariaLabel="Door style" value={p.doorStyle ?? "flat"} onChange={guard((doorStyle) => setParams({ doorStyle }))} options={DOOR_STYLES.filter((d) => d.value !== "mirror" && (doors || !seesThrough(d.value)))} />
      </Row>,
      <Row key="ghandle" label="Handles">
        <Select ariaLabel="Handles" value={p.handle ?? "bar"} onChange={guard((handle) => setParams({ handle }))} options={HANDLES} />
      </Row>,
      <Switch key="gopen" label={doors ? "Show doors open" : "Show drawers open"} description="So you can see what is inside." checked={!!p.doorsOpen} onChange={(doorsOpen) => setParams({ doorsOpen })} />,
    );
  }
  rows.push(
    <Switch key="gfill" label={type.fills} description="Turn it off to see the piece on its own." checked={p.filled !== false} disabled={locked} onChange={(filled) => setParams({ filled })} />,
    <p key="gnote" className="text-[11px] text-muted">
      {type.note}
    </p>,
  );
  return rows;
}
