"use client";

import * as React from "react";
import { NumberField, Segmented, Select, Switch } from "@/components/ui";
import { BACK_COVERS, FOOTRESTS, FOOTREST_FROM, SEATING_KINDS, SEAT_COVERS, SEAT_DETAILS, SEAT_LEGS, STOOL_HEIGHTS, coverPatch, hasBack, isSeating, legChoices, seatTop, seatingLook, seatingPatch, stoolHeight, type SeatingCategory } from "@/lib/furniture/seating";
import type { BackCover, Footrest, FurniturePlacement, ProceduralParams, SeatCover, SeatDetail, SeatingKind, SeatLegs } from "@/lib/types";
import { Row } from "../layout/RightPanel";

type SetParams = (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void;

const options = <T extends string>(from: Record<T, string>, only?: T[]) => (only ?? (Object.keys(from) as T[])).map((value) => ({ value, label: from[value] }));

/** Dining chairs and stools: the design, what it's covered in, its legs, arms, stitching and footrest. */
export function seatingRows(piece: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">, setParams: SetParams, locked: boolean): React.ReactNode[] {
  // a product being added has no name or colours of its own yet
  const f = { name: "", color: "#d6cbb8", accentColor: "#c19a6b", ...piece } as FurniturePlacement;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const apply = ({ params, ...rest }: Partial<FurniturePlacement>) => setParams(params ?? {}, rest);
  const styled = isSeating(f);
  const stool = f.category === "barStool";
  const kinds = (Object.keys(SEATING_KINDS) as SeatingKind[]).filter((k) => SEATING_KINDS[k].for.includes(f.category as SeatingCategory));
  const rows: React.ReactNode[] = [
    <Row key="seating" label="Design">
      <Select<SeatingKind | "simple">
        ariaLabel={stool ? "Stool design" : "Chair design"}
        value={f.params.seating ?? "simple"}
        onChange={guard((k: SeatingKind | "simple") => k !== "simple" && apply(seatingPatch(f, k)))}
        options={[...(styled ? [] : [{ value: "simple" as const, label: "Simple" }]), ...kinds.map((value) => ({ value, label: SEATING_KINDS[value].label }))]}
      />
    </Row>,
  ];
  if (!styled) return rows;
  const look = seatingLook(f);
  const type = SEATING_KINDS[look.kind];
  const top = seatTop(f);
  if (type.seat.length > 1)
    rows.push(
      <Row key="seatCover" label="Seat">
        <Segmented<SeatCover> ariaLabel="Seat" value={look.seat} onChange={guard((seatCover: SeatCover) => apply(coverPatch(f, { seatCover })))} options={options(look.kind === "cafe" ? { ...SEAT_COVERS, wood: "Metal" } : SEAT_COVERS, type.seat)} />
      </Row>,
    );
  if (type.back && type.back.length > 1)
    rows.push(
      <Row key="backCover" label="Back">
        <Segmented<BackCover> ariaLabel="Back" value={look.back!} onChange={guard((backCover: BackCover) => apply(coverPatch(f, { backCover })))} options={options(BACK_COVERS, type.back)} />
      </Row>,
    );
  if (look.padded)
    rows.push(
      <Row key="seatDetail" label="Stitching">
        <Select<SeatDetail> ariaLabel="Stitching" value={look.detail} onChange={guard((seatDetail: SeatDetail) => setParams({ seatDetail }))} options={options(SEAT_DETAILS, look.back === "fabric" ? undefined : ["plain", "piped"])} />
      </Row>,
    );
  rows.push(
    <Row key="seatLegs" label="Legs">
      <Select<SeatLegs> ariaLabel="Legs" value={look.legs} onChange={guard((seatLegs: SeatLegs) => setParams({ seatLegs }))} options={options(SEAT_LEGS, legChoices(f))} />
    </Row>,
  );
  if (type.arms) rows.push(<Switch key="seatArms" label="Arms" checked={look.arms} disabled={locked} onChange={(seatArms: boolean) => setParams({ seatArms }, { widthCm: Math.max(30, f.widthCm + (seatArms ? 10 : -10)) })} />);
  if (stool) {
    const usual = STOOL_HEIGHTS.find((x) => x.value === top);
    rows.push(
      <Row key="stoolHeight" label="For a">
        <Segmented<string> ariaLabel="Stool height" value={usual ? String(usual.value) : ""} onChange={guard((v: string) => apply(stoolHeight(f, Number(v))))} options={STOOL_HEIGHTS.map((x) => ({ value: String(x.value), label: x.label }))} />
      </Row>,
    );
    if (top >= FOOTREST_FROM)
      rows.push(
        <Row key="footrest" label="Footrest">
          <Segmented<Footrest> ariaLabel="Footrest" value={look.footrest} onChange={guard((footrest: Footrest) => setParams({ footrest }))} options={options(FOOTRESTS, look.legs === "swivel" ? ["ring", "none"] : undefined)} />
        </Row>,
      );
  }
  if (stool || hasBack(f)) rows.push(<NumberField key="seatHeight" label="Seat height" value={top} min={25} max={90} disabled={locked} onCommit={(v) => apply(stoolHeight(f, v))} />);
  return rows;
}
