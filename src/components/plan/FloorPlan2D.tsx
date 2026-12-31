"use client";

import { alcoveOf, BOX_CM, FRAME_CM, wallBackAt } from "@/lib/windowAlcove";
import { PLAN_BEYOND_CM } from "@/lib/garden/street";
import { StreetPlan } from "./StreetPlan";
import { LightMapPlan } from "../lighting/LightMap";
import { planUpBearing } from "@/lib/daylight";

import * as React from "react";
import { flushSync } from "react-dom";
import type { ArchitecturalFeature, Room, WallId } from "@/lib/types";
import { cornerPostQuads, isValidOutline, moveWall, normaliseShape, outline, setDrawnLength, setWallLength, shapeOf, wallName, wallsOf, type Wall } from "@/lib/geometry/shape";
import type { RoomShape } from "@/lib/types";
import { MeasurePill, WallLengthInput, measureSpot } from "./WallMeasure";
import { DrawLayer, ShapeHandles, drawnSpot, finishDrawing, snapCorner, snapDrawPoint } from "./ShapeEditor";
import { featureDepth, openingRect, wallFrame, wallToPlan, type Rect, type WallFrame } from "@/lib/geometry/room";
import { floorRuns } from "@/lib/geometry/walls";
import { floorMaterial } from "@/lib/materials/floors";
import { getImageUrl } from "@/lib/images";
import { boundaryThickness, boundaryOf, isFenceSide, isGarden } from "@/lib/garden/boundaries";
import { useUIStore } from "@/lib/store/uiStore";
import { wallColor } from "../viewport/materials";
import { useProjectStore } from "@/lib/store/projectStore";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { sitsOnAPiece } from "@/lib/geometry/furniture";
import { activeIssues } from "@/lib/geometry/notices";
import { foldPlanes } from "@/lib/geometry/plantWalls";
import { dragPlacement } from "@/lib/geometry/drag";
import { issueSeverityById, useLiveRoom } from "../viewport/furniture/FurnitureLayer";
import { PlanGuides, PlanMeasurements, PlanPiece, PlanProjections, PlanTurnRing } from "./PlanFurniture";
import { PlanRail } from "./PlanRail";
import { openCorner } from "@/lib/wallRail";
import { PlanGaps, PlanWells } from "./PlanWells";
import { bearingTo, swivels, turnTo } from "@/lib/furniture/swivel";
import { together } from "@/lib/furniture/groups";
import { commitTurn, previewTurn } from "@/lib/furniture/turning";
import { activeLockedForMe } from "@/lib/designs";
import type { AreaOutline } from "@/lib/types";
import { bowSide, movePoint, pushSide, setSideLength, sideCount, sideLength, sideMiddle, splitSide, validArea } from "@/lib/geometry/areaShape";
import { AreaHandles, HouseFootprint, PathPreview, areaSpot, finishArea, keepOutline, outlineRoom, snapAreaCorner, snapAreaDraw, useEdgesAround, useEditedArea } from "./areaEditing";

/** A wall length being typed on the plan. */
interface LengthEdit {
  tool: "draw" | "shape";
  /** Drawing: the wall's index, or "next" for the one to the pointer. Reshaping: the wall's id. */
  wall: string;
  /** The drawn corners before typing, to work from and go back to. */
  points: Array<{ xCm: number; zCm: number }>;
  /** Which way the next wall goes. */
  dir?: { x: number; z: number };
  text: string;
}

/**
 * Measured 2D floor plan. SVG user units are centimetres, so everything drawn
 * here is at true scale. Wheel to zoom, drag to pan.
 */
export function FloorPlan2D({ room: docRoom }: { room: Room }) {
  const liveRoom = useLiveRoom(docRoom);
  const planTool = useUIStore((s) => s.planTool);
  /** A setup bar sits over the top of the plan: keep the room clear of it. */
  const setupBar = useUIStore((s) => s.setup?.roomId === docRoom.id);
  /** The outline while a corner or wall is being dragged (not yet in the document). */
  const [shapePreview, setShapePreview] = React.useState<RoomShape | null>(null);
  const [hover, setHover] = React.useState<{ xCm: number; zCm: number } | null>(null);
  /** Shaping an area in the garden rather than the garden itself: its outline as saved, and while it's being dragged or typed. */
  const { edit: areaEdit, piece: areaPiece, base: areaBase } = useEditedArea(docRoom);
  const [areaPreview, setAreaPreview] = React.useState<AreaOutline | null>(null);
  const around = useEdgesAround(docRoom, areaPiece?.id);
  // undone, or taken away on another device: nothing left to shape
  React.useEffect(() => {
    if (areaEdit?.id && !areaPiece) useUIStore.getState().setPlanTool("select");
  }, [areaEdit, areaPiece]);
  const room = React.useMemo(
    () => (areaPiece && areaPreview ? outlineRoom(liveRoom, areaPiece, areaPreview) : shapePreview ? { ...liveRoom, shape: shapePreview } : liveRoom),
    [liveRoom, shapePreview, areaPiece, areaPreview],
  );
  const showFurniture = useUIStore((s) => s.showFurniture);
  const issues = React.useMemo(() => activeIssues(room), [room]);
  const severity = React.useMemo(() => issueSeverityById(issues), [issues]);
  const planId = React.useId();
  const svgRef = React.useRef<SVGSVGElement>(null);
  const select = useUIStore((s) => s.select);
  const selection = useUIStore((s) => s.selection);
  const showGrid = useUIStore((s) => s.settings.showGrid);
  const showDimensions = useUIStore((s) => s.settings.showDimensions);
  const frameRequest = useUIStore((s) => s.frameRequest);
  const t = room.wallThicknessCm;
  const [size, setSize] = React.useState({ w: 800, h: 600 });
  const [view, setView] = React.useState({ x: 0, y: 0, w: 100, h: 100 });

  /** Height of the shaping or setup bar over the top of the plan, in px. */
  const topPx = planTool === "select" && !setupBar ? 0 : Math.min(size.h * 0.4, size.w < 640 ? 250 : setupBar ? 200 : 160);

  // Fit the room on mount, on resize and on "reset view".
  const fit = React.useCallback(() => {
    const pad = 90;
    const contentW = room.lengthCm + 2 * t + 2 * pad;
    const contentH = room.widthCm + 2 * t + 2 * pad;
    // leave room for the shaping bar over the top of the plan
    const usableH = Math.max(1, size.h - topPx);
    const aspect = size.w / usableH;
    let w = contentW;
    let h = contentW / aspect;
    if (h < contentH) {
      h = contentH;
      w = contentH * aspect;
    }
    const fullH = (h * size.h) / usableH;
    const topCm = fullH - h;
    setView({ x: room.lengthCm / 2 - w / 2, y: room.widthCm / 2 - h / 2 - topCm, w, h: fullH });
  }, [room.lengthCm, room.widthCm, t, size.w, size.h, topPx]);

  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width || 1, h: entry.contentRect.height || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  React.useEffect(() => fit(), [fit, frameRequest, room.id]);

  const drawPoints = useUIStore((s) => s.drawPoints);
  React.useEffect(() => {
    const p = drawPoints[drawPoints.length - 1];
    if (!p) return;
    setView((v) => {
      const m = Math.min(v.w, v.h) * 0.12;
      if (p.xCm > v.x + m && p.xCm < v.x + v.w - m && p.zCm > v.y + m * 2 && p.zCm < v.y + v.h - m) return v;
      const xs = [...drawPoints.map((q) => q.xCm), v.x + v.w / 2];
      const zs = [...drawPoints.map((q) => q.zCm), v.y + v.h / 2];
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const need = Math.max((Math.max(...xs) - Math.min(...xs)) * 1.4, ((Math.max(...zs) - Math.min(...zs)) * 1.6 * v.w) / v.h, v.w);
      const k = need / v.w;
      return { x: cx - (v.w * k) / 2, y: cz - (v.h * k) / 2 - v.h * k * 0.1, w: v.w * k, h: v.h * k };
    });
  }, [drawPoints]);
  const pxPerCm = size.w / view.w;
  const px = (n: number) => n / pxPerCm; // convert screen px to cm

  // wheel zoom around the cursor
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(e.deltaY * 0.0015);
      setView((v) => {
        const mx = v.x + ((e.clientX - rect.left) / rect.width) * v.w;
        const my = v.y + ((e.clientY - rect.top) / rect.height) * v.h;
        const w = Math.min(20000, Math.max(20, v.w * factor));
        const h = (w / v.w) * v.h;
        return { x: mx - ((mx - v.x) / v.w) * w, y: my - ((my - v.y) / v.h) * h, w, h };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const drag = React.useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** Reshaping: a corner (by index) or a whole wall being dragged. */
  const shapeDrag = React.useRef<{ corner?: number; wall?: string; /** An area's side pushed, or its middle pulled into a curve. */ side?: number; bend?: number; start: { x: number; z: number }; moved: boolean } | null>(null);
  /** Dragging a piece of furniture: offset from the pointer to the piece's centre. */
  /** Turning a swivel seat by its ring: how far its front was from where it was taken hold of. */
  const turnDrag = React.useRef<{ id: string; offset: number } | null>(null);
  const pieceDrag = React.useRef<{ id: string; dx: number; dz: number; moved: boolean } | null>(null);
  const toCm = (clientX: number, clientY: number) => {
    const el = svgRef.current!;
    const rect = el.getBoundingClientRect();
    return { x: view.x + ((clientX - rect.left) / rect.width) * view.w, z: view.y + ((clientY - rect.top) / rect.height) * view.h };
  };
  /** Commit a reshaped outline, keeping the view still while the origin moves. */
  const commitShape = (shape: RoomShape) => {
    const n = normaliseShape(shape);
    if (n.dx || n.dz) setView((v) => ({ ...v, x: v.x + n.dx, y: v.y + n.dz }));
  };
  /** How far beyond the interior face a wall's construction reaches (walls, bays, deep recesses). */
  const outward = (side: WallId) =>
    Math.max(
      t,
      ...room.features
        .filter((f) => f.wall === side)
        .map((f) => (f.type === "bayWindow" ? f.projectionCm + 10 : f.type === "alcove" ? f.depthCm + 8 : f.type === "balcony" ? t + f.depthCm : alcoveOf(f) ? wallBackAt(f, t) : 0)),
    );

  /* Typing a wall's length on the plan, with the walls following as you type. */
  const [typing, setTyping] = React.useState<LengthEdit | null>(null);
  const edit = typing?.tool === planTool ? typing : null;
  const openEdit = (wall: string) => {
    const points = useUIStore.getState().drawPoints;
    const w = planTool === "shape" ? wallsOf(docRoom).find((x) => x.id === wall) : undefined;
    const i = Number(wall);
    const len = areaBase && planTool === "shape" ? sideLength(areaBase, i) : w ? w.length : Math.hypot(points[i + 1].xCm - points[i].xCm, points[i + 1].zCm - points[i].zCm);
    setHover(null);
    // straight away, inside the tap, or an iPhone doesn't bring up its keyboard
    flushSync(() => setTyping({ tool: planTool === "shape" ? "shape" : "draw", wall, points, text: String(round(len)) }));
  };
  /** Where a drawn corner goes: an area's meets the edges round it. */
  const drawSnap = (to: { xCm: number; zCm: number }, free: boolean) => {
    const points = useUIStore.getState().drawPoints;
    return areaEdit ? snapAreaDraw(points, to, around, px(12), free, !!areaEdit.pathCm) : snapDrawPoint(points, to, px(12), free);
  };
  /** The drawing is back at its first corner: make it. */
  const closeDrawing = (points: LengthEdit["points"]) => (areaEdit ? !finishArea(docRoom, points) : finishDrawing(docRoom.id, points, commitShape));
  const nextCorner = (e: LengthEdit, cm: number) => {
    const last = e.points[e.points.length - 1];
    return { xCm: round(last.xCm + e.dir!.x * cm), zCm: round(last.zCm + e.dir!.z * cm) };
  };
  /** Show the wall at a typed length; false when the walls wouldn't make a room. */
  const liveLength = (e: LengthEdit, cm: number): boolean => {
    if (e.wall === "next") setHover(nextCorner(e, cm));
    else if (e.tool === "draw") useUIStore.getState().setDrawPoints(setDrawnLength(e.points, Number(e.wall), cm));
    else if (areaBase) {
      const next = setSideLength(areaBase, Number(e.wall), cm);
      if (!validArea(next)) return false;
      setAreaPreview(next);
    } else {
      const next = setWallLength(shapeOf(docRoom), e.wall, cm);
      if (!isValidOutline(next.points)) return false;
      setShapePreview(next);
    }
    return true;
  };
  const keepLength = (e: LengthEdit, cm: number) => {
    setTyping(null);
    if (e.wall === "next") {
      const p = nextCorner(e, cm);
      const first = e.points[0];
      setHover(null);
      if (!areaEdit?.pathCm && e.points.length >= 3 && Math.hypot(p.xCm - first.xCm, p.zCm - first.zCm) < 1 && closeDrawing(e.points)) return;
      useUIStore.getState().setDrawPoints([...e.points, p]);
    } else if (e.tool === "shape" && areaBase && areaPiece) {
      keepOutline(docRoom, areaPiece, setSideLength(areaBase, Number(e.wall), cm));
      setAreaPreview(null);
    } else if (e.tool === "shape") {
      // one document update, so a single undo puts the wall back
      useProjectStore.getState().setWallLength(docRoom.id, e.wall, cm);
      commitShape(setWallLength(shapeOf(docRoom), e.wall, cm));
      setShapePreview(null);
    }
  };
  const cancelLength = (e: LengthEdit) => {
    setTyping(null);
    setHover(null);
    if (e.tool === "shape") {
      setShapePreview(null);
      setAreaPreview(null);
    } else useUIStore.getState().setDrawPoints(e.points);
  };
  // Drawing with a mouse: point the way the wall goes and type its length.
  React.useEffect(() => {
    if (planTool !== "draw" || typing) return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (!/^[0-9]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || el?.tagName === "INPUT" || el?.tagName === "TEXTAREA") return;
      const points = useUIStore.getState().drawPoints;
      const last = points[points.length - 1];
      if (!last) return;
      // elsewhere number keys switch views, which would throw the drawing away
      e.preventDefault();
      e.stopPropagation();
      const len = hover ? Math.hypot(hover.xCm - last.xCm, hover.zCm - last.zCm) : 0;
      if (!hover || len < 1) return;
      setTyping({ tool: "draw", wall: "next", points, dir: { x: (hover.xCm - last.xCm) / len, z: (hover.zCm - last.zCm) / len }, text: e.key });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [planTool, hover, typing]);
  /** A wall's length sits close against its outside, so the two in an inside corner stay apart. */
  const shapeSpot = (w: Wall) => measureSpot(w.a, w.b, outward(w.id) + px(14));
  /** Where the box to type in goes, in px over the plan. */
  const editSpot = (() => {
    if (!edit) return null;
    let at: { x: number; z: number } | null = null;
    if (edit.tool === "shape" && areaEdit) {
      const o = areaPreview ?? areaBase;
      if (o && Number(edit.wall) < sideCount(o)) at = areaSpot(o, Number(edit.wall), px);
    } else if (edit.tool === "shape") {
      const w = wallsOf(room).find((x) => x.id === edit.wall);
      if (w) at = shapeSpot(w);
    } else {
      const i = Number(edit.wall);
      const [a, b] = edit.wall === "next" ? [drawPoints[drawPoints.length - 1], hover] : [drawPoints[i], drawPoints[i + 1]];
      if (a && b) at = drawnSpot(drawPoints, a, b, px);
    }
    if (!at) return null;
    const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), n));
    return { left: clamp((at.x - view.x) * pxPerCm, 60, size.w - 60), top: clamp((at.z - view.y) * pxPerCm, topPx + 24, size.h - 30) };
  })();
  /** This tap only closed the box: it shouldn't also place a corner. */
  const closedTyping = React.useRef(false);

  /** What the pointer went down on: with pointer capture, the click's own target is the whole plan. */
  const dropPick = React.useRef<string | null>(null);
  const downTarget = React.useRef<Element | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    downTarget.current = e.target as Element;
    dropPick.current = null;
    closedTyping.current = !!edit;
    if (edit) return (document.activeElement as HTMLElement | null)?.blur();
    if (planTool === "shape") {
      const el = e.target as Element;
      const corner = el.closest("[data-corner]")?.getAttribute("data-corner");
      const wall = areaEdit ? undefined : el.closest("[data-select^='wall:']")?.getAttribute("data-select")?.slice(5);
      const at = (name: string) => {
        const v = areaBase && !areaPiece?.locked ? el.closest(`[${name}]`)?.getAttribute(name) : null;
        return v == null ? undefined : Number(v);
      };
      const [side, bend] = [at("data-area-side"), at("data-area-mid")];
      if ((corner != null && !areaPiece?.locked) || wall || side !== undefined || bend !== undefined) {
        shapeDrag.current = { side, bend, corner: corner != null ? Number(corner) : undefined, wall: corner == null ? wall : undefined, start: toCm(e.clientX, e.clientY), moved: false };
        drag.current = { x: e.clientX, y: e.clientY, moved: false };
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        return;
      }
    }
    const turning = (e.target as Element).closest("[data-turn]")?.getAttribute("data-turn");
    const spun = turning ? docRoom.furniture.find((f) => f.id === turning) : undefined;
    if (planTool === "select" && spun && !spun.locked && !activeLockedForMe(docRoom)) {
      const c = toCm(e.clientX, e.clientY);
      turnDrag.current = { id: spun.id, offset: spun.rotationDeg - bearingTo(spun, c.x, c.z) };
      drag.current = { x: e.clientX, y: e.clientY, moved: false };
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    const target = (e.target as Element).closest("[data-select]")?.getAttribute("data-select");
    if (planTool === "select" && target?.startsWith("furniture:")) {
      const id = target.slice("furniture:".length);
      const item = docRoom.furniture.find((f) => f.id === id);
      if (item) {
        const ui = useUIStore.getState();
        // choosing several: a tap on one already chosen leaves it out again, but not a drag
        const again = (ui.picking || e.shiftKey) && (ui.picked.includes(id) || (ui.selection?.kind === "furniture" && ui.selection.id === id));
        if (again) dropPick.current = id;
        else if (e.shiftKey) ui.pick(id);
        else select({ kind: "furniture", id });
        if (!item.locked && !activeLockedForMe(docRoom)) {
          const c = toCm(e.clientX, e.clientY);
          pieceDrag.current = { id, dx: item.xCm - c.x, dz: item.zCm - c.z, moved: false };
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          return;
        }
      }
    }
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const sd = shapeDrag.current;
    if (sd && drag.current) {
      if (!sd.moved && Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) < 3) return;
      sd.moved = true;
      drag.current.moved = true;
      const c = toCm(e.clientX, e.clientY);
      const base = shapeOf(docRoom);
      const free = !useUIStore.getState().settings.snapping || e.altKey;
      if (areaEdit) {
        if (!areaBase) return;
        const step = (n: number) => (free ? Math.round(n * 10) / 10 : Math.round(n / 5) * 5);
        let o = areaBase;
        if (sd.corner != null) o = movePoint(o, sd.corner, snapAreaCorner(o, sd.corner, { xCm: c.x, zCm: c.z }, around, px(10), free));
        else if (sd.side != null) {
          const m = sideMiddle(o, sd.side);
          o = pushSide(o, sd.side, -step((c.x - sd.start.x) * m.nx + (c.z - sd.start.z) * m.nz));
        } else if (sd.bend != null) {
          const m = sideMiddle(o, sd.bend);
          const out = (c.x - sd.start.x) * m.nx + (c.z - sd.start.z) * m.nz;
          // a flowing outline curves by its points: pull a new one out of it
          if (o.smooth) o = movePoint(splitSide(o, sd.bend), sd.bend + 1, { xCm: c.x, zCm: c.z });
          else {
            const bow = (o.points[sd.bend].bowCm ?? 0) + out;
            o = bowSide(o, sd.bend, !free && Math.abs(bow) < px(7) ? 0 : step(bow));
          }
        }
        if (validArea(o)) setAreaPreview(o);
        return;
      }
      let next: RoomShape | null = null;
      if (sd.corner != null) {
        const p = snapCorner(base, sd.corner, { xCm: c.x, zCm: c.z }, px(10), free);
        next = { ...base, points: base.points.map((q, i) => (i === sd.corner ? p : q)) };
      } else if (sd.wall) {
        const w = wallsOf(docRoom).find((x) => x.id === sd.wall);
        if (w) {
          let d = (c.x - sd.start.x) * w.normal.x + (c.z - sd.start.z) * w.normal.z;
          d = free ? Math.round(d) : Math.round(d / 5) * 5;
          next = moveWall(base, sd.wall, d);
        }
      }
      // never show walls crossing: keep the last good outline
      if (next && isValidOutline(next.points)) setShapePreview(next);
      return;
    }
    if (planTool === "draw" && !drag.current && !edit) {
      if ((e.target as Element).closest("[data-measure]")) return setHover(null);
      const c = toCm(e.clientX, e.clientY);
      setHover(drawSnap({ xCm: c.x, zCm: c.z }, !useUIStore.getState().settings.snapping || e.altKey));
    }
    const td = turnDrag.current;
    if (td && drag.current) {
      const item = docRoom.furniture.find((f) => f.id === td.id);
      if (!item) return;
      const c = toCm(e.clientX, e.clientY);
      drag.current.moved = true;
      previewTurn(item, turnTo(bearingTo(item, c.x, c.z) + td.offset, useUIStore.getState().settings.snapping && !e.altKey));
      return;
    }
    const pd = pieceDrag.current;
    if (pd && drag.current) {
      if (!pd.moved && Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) < 3) return;
      pd.moved = true;
      drag.current.moved = true;
      const item = docRoom.furniture.find((f) => f.id === pd.id);
      if (!item) return;
      const c = toCm(e.clientX, e.clientY);
      const x = c.x + pd.dx;
      const z = c.z + pd.dz;
      const ui = useUIStore.getState();
      const snapped = dragPlacement(item, docRoom, x, z, { pxToCm: px(1), free: !ui.settings.snapping || e.altKey, floating: ui.settings.floating });
      ui.setPreview({ id: item.id, xCm: snapped.xCm, zCm: snapped.zCm, elevationCm: snapped.elevationCm, rotationDeg: snapped.rotationDeg, params: snapped.params });
      ui.setGuides(snapped.guides);
      return;
    }
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.current.moved = true;
    drag.current.x = e.clientX;
    drag.current.y = e.clientY;
    setView((v) => ({ ...v, x: v.x - dx / pxPerCm, y: v.y - dy / pxPerCm }));
  };
  const onPointerUp = () => {
    const sd = shapeDrag.current;
    if (sd) {
      shapeDrag.current = null;
      if (areaEdit) {
        // one document update per drag, so a single undo puts it back
        if (sd.moved && areaPreview && areaPiece) keepOutline(docRoom, areaPiece, areaPreview);
        setAreaPreview(null);
      } else if (sd.moved && shapePreview) {
        const store = useProjectStore.getState();
        if (sd.corner != null) store.moveCorner(docRoom.id, sd.corner, shapePreview.points[sd.corner]);
        else if (sd.wall) {
          const before = wallsOf(docRoom).find((w) => w.id === sd.wall);
          const after = wallsOf(room).find((w) => w.id === sd.wall);
          if (before && after) store.pushWall(docRoom.id, sd.wall, Math.round(((after.a.x - before.a.x) * before.normal.x + (after.a.z - before.a.z) * before.normal.z) * 10) / 10);
        }
        commitShape(shapePreview);
      }
      setShapePreview(null);
    }
    const td = turnDrag.current;
    if (td) {
      turnDrag.current = null;
      commitTurn(docRoom.id, td.id);
    }
    const pd = pieceDrag.current;
    if (pd) {
      pieceDrag.current = null;
      const ui = useUIStore.getState();
      const pv = ui.preview;
      ui.setPreview(null);
      ui.setGuides([]);
      // One document update per drag, so a single undo puts the piece back.
      if (pd.moved && pv && pv.id === pd.id) useProjectStore.getState().updateFurniture(docRoom.id, pd.id, { xCm: pv.xCm, zCm: pv.zCm, elevationCm: pv.elevationCm, rotationDeg: pv.rotationDeg, ...(pv.params ? { params: pv.params } : {}) });
    }
    setTimeout(() => (drag.current = null), 0);
  };
  // Selection uses one delegated handler: clickable shapes carry data-select.
  const onClick = (e: React.MouseEvent) => {
    if (drag.current?.moved) return;
    const measure = (downTarget.current ?? (e.target as Element)).closest("[data-measure]")?.getAttribute("data-measure");
    if (closedTyping.current && !measure) return;
    if (planTool === "draw") {
      const ui = useUIStore.getState();
      const c = toCm(e.clientX, e.clientY);
      const p = drawSnap({ xCm: c.x, zCm: c.z }, !ui.settings.snapping || e.altKey);
      const first = ui.drawPoints[0];
      if (!areaEdit?.pathCm && first && ui.drawPoints.length >= 3 && Math.hypot(p.xCm - first.xCm, p.zCm - first.zCm) < px(14)) {
        closeDrawing(ui.drawPoints);
        return;
      }
      if (measure) return openEdit(measure);
      const last = ui.drawPoints[ui.drawPoints.length - 1];
      // a path ends with a second tap on its last point
      if (areaEdit?.pathCm && last && ui.drawPoints.length >= 2 && Math.hypot(p.xCm - last.xCm, p.zCm - last.zCm) < px(14)) return void closeDrawing(ui.drawPoints);
      if (last && Math.hypot(p.xCm - last.xCm, p.zCm - last.zCm) < 2) return;
      ui.setDrawPoints([...ui.drawPoints, p]);
      return;
    }
    if (planTool === "shape") {
      if (measure) return openEdit(measure);
      const el = downTarget.current ?? (e.target as Element);
      const split = el.closest("[data-split]")?.getAttribute("data-split");
      const corner = el.closest("[data-corner]")?.getAttribute("data-corner");
      const ui = useUIStore.getState();
      if (areaEdit) {
        const mid = el.closest("[data-area-mid]")?.getAttribute("data-area-mid");
        const side = el.closest("[data-area-side]")?.getAttribute("data-area-side");
        if (mid != null && areaBase && areaPiece) {
          if (keepOutline(docRoom, areaPiece, splitSide(areaBase, Number(mid)))) ui.setShapeCorner(Number(mid) + 1);
        } else if (corner != null) ui.setShapeCorner(Number(corner));
        else ui.setShapeSide(side != null ? Number(side) : null);
        return;
      }
      const wall = garden ? el.closest("[data-select^='wall:']")?.getAttribute("data-select")?.slice(5) : undefined;
      if (split) {
        const w = wallsOf(docRoom).find((x) => x.id === split);
        if (w) {
          useProjectStore.getState().splitWall(docRoom.id, split, Math.round(w.length / 2));
          ui.setShapeCorner(w.index + 1);
        }
      } else if (corner != null) ui.setShapeCorner(Number(corner));
      else ui.setShapeSide(wall ? (wallsOf(docRoom).find((w) => w.id === wall)?.index ?? null) : null);
      return;
    }
    const target = (downTarget.current ?? (e.target as Element)).closest("[data-select]")?.getAttribute("data-select");
    if (!target) return select(null);
    const [kind, value] = target.split(":");
    if (kind === "room") select({ kind: "room" });
    else if (kind === "wall") select({ kind: "wall", wall: value });
    else if (kind === "feature") select({ kind: "feature", id: value });
    else if (kind === "furniture") {
      const drop = dropPick.current === value;
      dropPick.current = null;
      if (drop) useUIStore.getState().pick(value);
      else select({ kind: "furniture", id: value });
    }
  };
  const selectedPiece = selection?.kind === "furniture" ? room.furniture.find((f) => f.id === selection.id) : undefined;
  const picked = useUIStore((s) => s.picked);
  const mates = React.useMemo(() => new Set(selectedPiece ? together(docRoom.furniture, selectedPiece.id, picked).map((f) => f.id) : []), [docRoom.furniture, selectedPiece, picked]);
  const labelFits = (f: Room["furniture"][number]) => f.category !== "worktop" && f.params.appliance !== "hob" && f.params.appliance !== "sink" && f.category !== "kitchenWall" && Math.min(f.widthCm, f.depthCm) * pxPerCm > 34 && f.widthCm * pxPerCm > f.name.length * 5.6;
  const showPeople = useUIStore((s) => s.showPeople);
  const visible = showFurniture ? room.furniture.filter((f) => (showPeople || f.category !== "person") && (!sitsOnAPiece(f) || f.id === selectedPiece?.id)) : [];
  const rugs = visible.filter((f) => CATEGORY_META[f.category].underlay);
  const pieces = visible
    .filter((f) => !CATEGORY_META[f.category].underlay)
    .sort((a, b) => (a.id === selectedPiece?.id ? 1 : b.id === selectedPiece?.id ? -1 : a.elevationCm - b.elevationCm));

  const selectedFeature = selection?.kind === "feature" ? room.features.find((f) => f.id === selection.id) : undefined;
  const selectedWall: WallId | undefined = selection?.kind === "wall" ? selection.wall : selectedFeature?.wall;
  const floorDef = floorMaterial(room.floorMaterial);
  const garden = isGarden(room);
  const allRooms = useProjectStore((s) => s.rooms);
  const showLightMap = useUIStore((s) => s.lightMap.show);
  const gridMinor = pxPerCm * 10 >= 6;

  return (
    <>
    <svg
      ref={svgRef}
      data-testid="floor-plan"
      className={`absolute inset-0 h-full w-full touch-none select-none bg-[#f4f1eb] ${planTool === "draw" ? "cursor-crosshair [&>*:not([data-testid=draw-layer])]:opacity-45" : "cursor-grab active:cursor-grabbing"}`}
      data-plan-tool={planTool}
      onPointerLeave={() => !edit && setHover(null)}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onClick={onClick}
    >
      <defs>
        <pattern id="grid-minor" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e3dcd1" strokeWidth={px(0.6)} />
        </pattern>
        <pattern id="grid-major" width="100" height="100" patternUnits="userSpaceOnUse">
          {gridMinor && <rect width="100" height="100" fill="url(#grid-minor)" />}
          <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#d2c8b9" strokeWidth={px(1)} />
        </pattern>
        <pattern id="wall-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#4b4540" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#6b645c" strokeWidth="1.2" />
        </pattern>
      </defs>

      {showGrid && <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="url(#grid-major)" />}

      {room.street && <StreetPlan room={room} rooms={allRooms} beyond={PLAN_BEYOND_CM} dataSelect={`wall:${room.street.side}`} />}
      <FloorPlanImage room={room} />

      {/* floor */}
      <polygon
        points={outline(room).map((p) => `${p.x},${p.z}`).join(" ")}
        fill={floorDef.swatch}
        fillOpacity={room.floorPlan ? 0.25 : garden ? 0.5 : 0.32}
        data-select="room"
        className="cursor-pointer"
      />

      {garden && planTool !== "select" && <HouseFootprint room={docRoom} px={px} />}
      <PlanWells room={room} line={px(1)} />
      {showLightMap && <LightMapPlan room={room} px={px} />}
      <CompassRose x={room.lengthCm + t + px(40)} y={-t - px(40)} r={px(20)} upBearing={planUpBearing(room.compass, room)} set={!!room.compass} px={px} />

      {/* rugs lie under everything else */}
      {rugs.map((f) => (
        <PlanPiece key={f.id} p={f} selected={mates.has(f.id)} severity={severity.get(f.id)} px={px} showLabel={labelFits(f) && f.id === selectedPiece?.id} />
      ))}

      {/* features that sit in the room (drawn under walls) */}
      {room.features.map((f) => (
        <g key={f.id} data-select={`feature:${f.id}`}>
          <FeaturePlan f={f} room={room} selected={f.id === selectedFeature?.id} px={px} />
        </g>
      ))}

      {/* walls with gaps at openings */}
      {!garden && cornerPostQuads(room, t).filter(({ walls: [a, b] }) => !openCorner(room, a, b)).map(({ quad: q }, i) => (
        <polygon key={`post${i}`} points={q.map((p) => `${p.x},${p.z}`).join(" ")} fill="url(#wall-hatch)" stroke="#2a2724" strokeWidth={px(1)} pointerEvents="none" />
      ))}
      {wallsOf(room).map(({ id: side }) => {
        const frame = wallFrame(room, side);
        const fence = isFenceSide(room, side) ? boundaryOf(room, side) : null;
        const open = fence?.style === "open";
        const thick = fence ? Math.max(8, boundaryThickness(fence)) : t;
        const ext = 0;
        const openings = room.features.filter((f) => f.wall === side).map(openingRect).filter((r): r is Rect => !!r);
        const runs = floorRuns(-ext, frame.length + ext, openings, Infinity);
        return (
          <g key={side} data-select={`wall:${side}`} className="cursor-pointer">
            {runs.map(([a, b], i) => (
              <polygon
                key={i}
                points={quad(frame, a, b, 0, -thick)}
                fill={open ? "transparent" : fence ? fence.color : "url(#wall-hatch)"}
                strokeDasharray={open ? `${px(6)} ${px(5)}` : undefined}
                stroke={selectedWall === side && !selectedFeature ? "#b07a3e" : open ? "#8b8175" : "#2a2724"}
                strokeWidth={px(selectedWall === side && !selectedFeature ? 2.5 : 1)}
              />
            ))}
            {/* paint colour strip on the interior face */}
            {!fence && <polygon points={quad(frame, 0, frame.length, 0, Math.min(3, px(4)))} fill={wallColor(room, side)} stroke="none" opacity={0.9} pointerEvents="none" />}
          </g>
        );
      })}

      <PlanGaps room={room} />
      {/* furniture, drawn over the walls so pieces pushed into a wall stay visible */}
      <clipPath id={`${planId}-room`}>
        <polygon points={outline(room).map((q) => `${q.x},${q.z}`).join(" ")} />
      </clipPath>
      <PlanProjections room={room} pieces={pieces} px={px} />
      {pieces.map((f) => (
        // a plant's leaves fold back from the walls, so they stop at them here too
        <PlanPiece key={f.id} p={f} selected={mates.has(f.id)} severity={severity.get(f.id)} px={px} showLabel={labelFits(f)} within={foldPlanes(room, f).length ? `url(#${planId}-room)` : undefined} />
      ))}
      {selectedPiece && showFurniture && <PlanMeasurements room={room} item={selectedPiece} px={px} />}
      {selectedPiece && showFurniture && planTool === "select" && !selectedPiece.locked && swivels(selectedPiece) && !activeLockedForMe(docRoom) && <PlanTurnRing p={selectedPiece} px={px} />}
      <PlanGuides px={px} />

      {/* wall labels, outside each wall and beyond any bay or recess (their lengths go there while reshaping) */}
      {planTool !== "shape" && wallsOf(room).map(({ id: side }) => {
        const frame = wallFrame(room, side);
        const label = wallName(room, side);
        // a short wall's name would run over its neighbours: it's in the wall panel instead
        if (frame.length * pxPerCm < label.length * 7 + 12 && selectedWall !== side) return null;
        const p = wallToPlan(frame, frame.length / 2, -outward(side) - px(16));
        // along the wall, kept the right way up
        let rotate = (Math.atan2(frame.dirZ, frame.dirX) * 180) / Math.PI;
        if (rotate > 90.5) rotate -= 180;
        if (rotate < -89.5) rotate += 180;
        return (
          <text
            key={side}
            transform={`translate(${p.x} ${p.z}) rotate(${rotate})`}
            fontSize={px(10.5)}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#8a8279"
            fontWeight={600}
            letterSpacing={px(1)}
            style={{ textTransform: "uppercase" }}
            pointerEvents="none"
          >
            {label}
          </text>
        );
      })}

      {/* overall interior dimensions, unless measurements are switched off; every wall's while reshaping, to tap and type */}
      {planTool === "draw" || areaEdit ? null : planTool === "shape" ? (
        wallsOf(room).map((w) => (
          edit?.wall === w.id ? null : <MeasurePill key={`dim${w.id}`} at={shapeSpot(w)} px={px} label={`${round(w.length)} cm`} measure={w.id} name={garden ? "side" : "wall"} />
        ))
      ) : !showDimensions ? null : room.shape ? (
        wallsOf(room).map((w) => (
          <Dimension key={`dim${w.id}`} a={w.a} b={w.b} offset={-outward(w.id) - px(44)} px={px} label={`${round(w.length)} cm`} strong />
        ))
      ) : (
        <>
          <Dimension a={{ x: 0, z: 0 }} b={{ x: room.lengthCm, z: 0 }} offset={-outward("north") - px(44)} px={px} label={`${room.lengthCm} cm`} strong />
          <Dimension a={{ x: room.lengthCm, z: 0 }} b={{ x: room.lengthCm, z: room.widthCm }} offset={-outward("east") - px(44)} px={px} label={`${room.widthCm} cm`} strong />
        </>
      )}

      {/* chain dimensions along the selected wall */}
      {selectedWall && planTool === "select" && <WallChain room={room} side={selectedWall} px={px} highlight={selectedFeature?.id} />}

      {planTool === "shape" && (areaEdit ? (areaPreview ?? areaBase) && <AreaHandles o={(areaPreview ?? areaBase)!} px={px} typing={edit?.wall} /> : <ShapeHandles room={room} px={px} />)}
      {planTool === "draw" && areaEdit?.pathCm && <PathPreview points={drawPoints} hover={hover} pathCm={areaEdit.pathCm} />}
      {planTool === "draw" && <DrawLayer hover={hover} px={px} open={!!areaEdit?.pathCm} editing={edit?.wall} name={garden ? "side" : "wall"} />}
    </svg>
    {edit && editSpot && (
      <WallLengthInput
        key={edit.wall}
        left={editSpot.left}
        top={editSpot.top}
        initial={edit.text}
        selectAll={edit.wall !== "next"}
        name={garden ? "side" : "wall"}
        onLive={(cm) => liveLength(edit, cm)}
        onKeep={(cm) => keepLength(edit, cm)}
        onCancel={() => cancelLength(edit)}
      />
    )}
    </>
  );
}

const SILL_SWATCH = { painted: "#ffffff", oak: "#c9a578", stone: "#cfcac0" };

function quad(frame: WallFrame, u0: number, u1: number, n0: number, n1: number) {
  return [wallToPlan(frame, u0, n0), wallToPlan(frame, u1, n0), wallToPlan(frame, u1, n1), wallToPlan(frame, u0, n1)]
    .map((p) => `${p.x},${p.z}`)
    .join(" ");
}

function FeaturePlan({ f, room, selected, px }: { f: ArchitecturalFeature; room: Room; selected: boolean; px: (n: number) => number }) {
  const frame = wallFrame(room, f.wall);
  const t = room.wallThicknessCm;
  const o = f.offsetCm;
  const w = f.widthCm;
  const stroke = selected ? "#b07a3e" : "#2a2724";
  const sw = px(selected ? 2 : 1);
  const P = (u: number, n: number) => wallToPlan(frame, u, n);

  switch (f.type) {
    case "door": {
      if (f.garage) {
        // shut in the wall, with where it goes overhead dashed inside the garage
        const into = f.swing === "inward";
        const back = f.garage.opens === "roller" ? 30 : f.heightCm;
        const line = into ? 0 : -t;
        return (
          <g className="cursor-pointer">
            <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" stroke="none" />
            <polygon points={quad(frame, o, o + w, line, line + (into ? 5 : -5))} fill={f.color} stroke={stroke} strokeWidth={sw} />
            {into && <polygon points={quad(frame, o, o + w, 0, back)} fill="transparent" stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(4)} ${px(3)}`} />}
          </g>
        );
      }
      const leaves = f.leaves === 2 ? [{ hinge: "left" as const, w: w / 2 }, { hinge: "right" as const, w: w / 2 }] : [{ hinge: f.hinge, w }];
      const sign = f.swing === "inward" ? 1 : -1;
      const base = f.swing === "inward" ? 0 : -t;
      return (
        <g className="cursor-pointer">
          <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" stroke="none" />
          {leaves.map((leaf, i) => {
            const hingeU = leaf.hinge === "left" ? o : o + w;
            const freeU = leaf.hinge === "left" ? o + leaf.w : o + w - leaf.w;
            const h = P(hingeU, base);
            const open = P(hingeU, base + sign * leaf.w);
            const closed = P(freeU, base);
            // sweep direction depends on hinge side and swing
            const cross = (open.x - h.x) * (closed.z - h.z) - (open.z - h.z) * (closed.x - h.x);
            return (
              <g key={i}>
                <line x1={h.x} y1={h.z} x2={open.x} y2={open.z} stroke={stroke} strokeWidth={px(selected ? 3 : 2)} />
                <path d={`M ${open.x} ${open.z} A ${leaf.w} ${leaf.w} 0 0 ${cross > 0 ? 1 : 0} ${closed.x} ${closed.z}`} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(4)} ${px(3)}`} />
              </g>
            );
          })}
        </g>
      );
    }
    case "window":
      if (f.style === "frenchDoors") {
        const n = f.leaves === 1 ? 1 : 2;
        const lw = w / n;
        const sign = f.swing === "inward" ? 1 : -1;
        const base = f.swing === "inward" ? 0 : -t;
        return (
          <g className="cursor-pointer">
            <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" stroke={stroke} strokeWidth={sw} />
            <polygon points={quad(frame, o, o + w, -t * 0.5, -t * 0.7)} fill="#dde8ec" stroke="none" />
            {Array.from({ length: n }, (_, i) => {
              const hingeU = i === 0 ? o : o + w;
              const freeU = i === 0 ? o + lw : o + w - lw;
              const h = P(hingeU, base);
              const open = P(hingeU, base + sign * lw);
              const closed = P(freeU, base);
              const cross = (open.x - h.x) * (closed.z - h.z) - (open.z - h.z) * (closed.x - h.x);
              return (
                <g key={i}>
                  <line x1={h.x} y1={h.z} x2={open.x} y2={open.z} stroke="#5d8ea1" strokeWidth={px(selected ? 3 : 2)} />
                  <path d={`M ${open.x} ${open.z} A ${lw} ${lw} 0 0 ${cross > 0 ? 1 : 0} ${closed.x} ${closed.z}`} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(4)} ${px(3)}`} />
                </g>
              );
            })}
          </g>
        );
      }
      if (f.style === "slidingDoors") {
        const n = Math.max(2, Math.min(4, Math.round(f.leaves ?? 2)));
        const pw = w / n;
        return (
          <g className="cursor-pointer">
            <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" stroke={stroke} strokeWidth={sw} />
            {Array.from({ length: n }, (_, i) => (
              <polygon key={i} points={quad(frame, o + i * pw - (i ? 3 : 0), o + (i + 1) * pw + (i < n - 1 ? 3 : 0), i % 2 ? -t * 0.62 : -t * 0.38, i % 2 ? -t * 0.8 : -t * 0.56)} fill="#dde8ec" stroke="#5d8ea1" strokeWidth={sw} />
            ))}
          </g>
        );
      }
      if (alcoveOf(f)) {
        const a = alcoveOf(f);
        const back = wallBackAt(f, t);
        return (
          <g className="cursor-pointer" data-testid="plan-alcove">
            {back > t && <polygon points={quad(frame, o - BOX_CM, o + w + BOX_CM, -t, -back)} fill="#5b524a" stroke={stroke} strokeWidth={sw} />}
            <polygon points={quad(frame, o, o + w, 0, -back)} fill="#fbf9f5" stroke={stroke} strokeWidth={sw} />
            <polygon points={quad(frame, o, o + w, -a, -a - FRAME_CM)} fill="#dde8ec" stroke={stroke} strokeWidth={sw} />
            <polygon points={quad(frame, o, o + w, 0, -a)} fill={SILL_SWATCH[f.sillFinish ?? "painted"]} stroke={stroke} strokeWidth={sw * 0.7} />
            {f.sillDepthCm > 0 && <polygon points={quad(frame, o - 4, o + w + 4, 0, f.sillDepthCm)} fill={SILL_SWATCH[f.sillFinish ?? "painted"]} stroke={stroke} strokeWidth={sw * 0.7} />}
          </g>
        );
      }
      return (
        <g className="cursor-pointer">
          <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" stroke={stroke} strokeWidth={sw} />
          <polygon points={quad(frame, o, o + w, -t * 0.45, -t * 0.65)} fill="#dde8ec" stroke={stroke} strokeWidth={sw} />
          {f.sillDepthCm > 0 && <polygon points={quad(frame, o - 4, o + w + 4, 0, f.sillDepthCm)} fill="#fff" stroke={stroke} strokeWidth={sw * 0.7} />}
        </g>
      );
    case "bayWindow": {
      const d = f.projectionCm;
      const pts = [P(o, 0), P(o + d, -d), P(o + w - d, -d), P(o + w, 0)];
      const outer = [P(o - 8, 0), P(o + d - 3.3, -d - 8), P(o + w - d + 3.3, -d - 8), P(o + w + 8, 0)];
      return (
        <g className="cursor-pointer">
          <polygon points={pts.map((p) => `${p.x},${p.z}`).join(" ")} fill={floorMaterial(room.floorMaterial).swatch} fillOpacity={0.32} stroke="none" />
          <polyline points={outer.map((p) => `${p.x},${p.z}`).join(" ")} fill="none" stroke={stroke} strokeWidth={sw} />
          <polyline points={pts.map((p) => `${p.x},${p.z}`).join(" ")} fill="none" stroke={stroke} strokeWidth={sw} />
          <polyline points={pts.map((p, i) => { const q = outer[i]; return `${(p.x + q.x) / 2},${(p.z + q.z) / 2}`; }).join(" ")} fill="none" stroke="#8fb2c0" strokeWidth={px(2)} />
          <polygon points={quad(frame, o, o + w, 0, -t)} fill="#fbf9f5" fillOpacity={0.6} stroke="none" />
        </g>
      );
    }
    case "alcove": {
      return (
        <g className="cursor-pointer">
          <polygon points={quad(frame, o, o + w, 0, -f.depthCm)} fill="#efe9df" stroke={stroke} strokeWidth={sw} />
          {f.elevationCm > 0 && <line {...line(P(o, 0), P(o + w, -f.depthCm))} stroke={stroke} strokeWidth={px(0.7)} strokeDasharray={`${px(3)} ${px(3)}`} />}
        </g>
      );
    }
    case "railing":
    case "balcony":
      return (
        <g className="cursor-pointer">
          <PlanRail room={room} f={f} stroke={stroke} line={sw} />
        </g>
      );
    case "socket": {
      const c = P(o + w / 2, 0);
      return (
        <g className="cursor-pointer">
          <circle cx={c.x} cy={c.z} r={Math.max(4, px(5))} fill="#fff" stroke={stroke} strokeWidth={sw} />
          <text x={c.x} y={c.z} fontSize={Math.max(5, px(7))} textAnchor="middle" dominantBaseline="central" fill={stroke}>
            {f.kind === "switch" ? "S" : f.kind === "data" ? "D" : "⏚"}
          </text>
        </g>
      );
    }
    default: {
      const depth = featureDepth(f);
      const n0 = f.type === "radiator" && !f.cover ? 4 : 0;
      const fill = f.type === "chimneyBreast" || f.type === "structural" ? "url(#wall-hatch)" : f.type === "radiator" ? "#ffffff" : "#efe7da";
      return (
        <g className="cursor-pointer">
          <polygon points={quad(frame, o, o + w, n0, n0 + depth)} fill={fill} stroke={stroke} strokeWidth={sw} fillOpacity={f.type === "chimneyBreast" || f.type === "structural" ? 1 : 0.95} />
          {f.type === "cupboard" && <line {...line(P(o, 0), P(o + w, depth))} stroke={stroke} strokeWidth={px(0.7)} />}
          {f.type === "chimneyBreast" && f.hasFireplace && (
            <polygon points={quad(frame, o + (w - f.fireplaceWidthCm) / 2, o + (w + f.fireplaceWidthCm) / 2, 1, depth)} fill="#3a3430" stroke={stroke} strokeWidth={sw} />
          )}
          {f.type === "radiator" && !f.cover && <line {...line(P(o + 2, n0 + depth / 2), P(o + w - 2, n0 + depth / 2))} stroke={stroke} strokeWidth={px(0.7)} />}
          {f.type === "radiator" && f.cover && (
            <polygon points={quad(frame, o + w / 2 - f.cover.widthCm / 2, o + w / 2 + f.cover.widthCm / 2, 0, f.cover.depthCm)} fill={f.cover.color} fillOpacity={0.55} stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(3)} ${px(2)}`} />
          )}
        </g>
      );
    }
  }
}

const line = (a: { x: number; z: number }, b: { x: number; z: number }) => ({ x1: a.x, y1: a.z, x2: b.x, y2: b.z });

function Dimension({ a, b, offset, px, label, strong }: { a: { x: number; z: number }; b: { x: number; z: number }; offset: number; px: (n: number) => number; label: string; strong?: boolean }) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  // left-hand normal of a->b (points away from the room for our call sites)
  const nx = dz / len;
  const nz = -dx / len;
  const a2 = { x: a.x + nx * -offset, z: a.z + nz * -offset };
  const b2 = { x: b.x + nx * -offset, z: b.z + nz * -offset };
  const mid = { x: (a2.x + b2.x) / 2, z: (a2.z + b2.z) / 2 };
  let angle = (Math.atan2(dz, dx) * 180) / Math.PI;
  if (angle > 90 || angle < -90) angle += 180;
  const tick = px(5);
  const color = strong ? "#2a2724" : "#9c7653";
  return (
    <g pointerEvents="none">
      <line x1={a.x} y1={a.z} x2={a2.x + nx * -tick} y2={a2.z + nz * -tick} stroke="#bdb2a3" strokeWidth={px(0.7)} />
      <line x1={b.x} y1={b.z} x2={b2.x + nx * -tick} y2={b2.z + nz * -tick} stroke="#bdb2a3" strokeWidth={px(0.7)} />
      <line {...line(a2, b2)} stroke={color} strokeWidth={px(1)} />
      {[a2, b2].map((p, i) => (
        <line key={i} x1={p.x - (dx / len + nx) * tick} y1={p.z - (dz / len + nz) * tick} x2={p.x + (dx / len + nx) * tick} y2={p.z + (dz / len + nz) * tick} stroke={color} strokeWidth={px(1)} />
      ))}
      <g transform={`translate(${mid.x} ${mid.z}) rotate(${angle})`}>
        <rect x={-px(label.length * 3.4 + 6)} y={-px(8)} width={px(label.length * 6.8 + 12)} height={px(16)} rx={px(8)} fill="#fcfbf9" stroke={strong ? "#d6ccbd" : "#e4d3bd"} strokeWidth={px(0.8)} />
        <text x={0} y={0} fontSize={px(11)} textAnchor="middle" dominantBaseline="central" fill={color} fontWeight={strong ? 600 : 500} style={{ fontVariantNumeric: "tabular-nums" }}>
          {label}
        </text>
      </g>
    </g>
  );
}

function WallChain({ room, side, px, highlight }: { room: Room; side: WallId; px: (n: number) => number; highlight?: string }) {
  const frame = wallFrame(room, side);
  const features = room.features
    .filter((f) => f.wall === side && (!highlight || f.id === highlight))
    .sort((a, b) => a.offsetCm - b.offsetCm);
  const stops = Array.from(new Set([0, ...features.flatMap((f) => [f.offsetCm, f.offsetCm + f.widthCm]), frame.length]))
    .filter((u) => u >= 0 && u <= frame.length)
    .sort((a, b) => a - b);
  const off = px(34);
  return (
    <g>
      {stops.slice(0, -1).map((u, i) => {
        const v = stops[i + 1];
        if (v - u < 0.5) return null;
        // measure along the interior face, drawn inside the room
        const a = wallToPlan(frame, v, 0);
        const b = wallToPlan(frame, u, 0);
        return <Dimension key={i} a={a} b={b} offset={-off} px={px} label={`${round(v - u)} cm`} />;
      })}
    </g>
  );
}

const round = (n: number) => Math.round(n * 10) / 10;

function FloorPlanImage({ room }: { room: Room }) {
  const plan = room.floorPlan;
  const [img, setImg] = React.useState<{ url: string; aspect: number } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    if (!plan) {
      setImg(null);
      return;
    }
    getImageUrl(plan.imageKey).then((url) => {
      if (!url || cancelled) return;
      const el = new Image();
      el.onload = () => !cancelled && setImg({ url, aspect: el.naturalHeight / el.naturalWidth });
      el.src = url;
    });
    return () => {
      cancelled = true;
    };
  }, [plan?.imageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan || !img) return null;
  return (
    <image
      href={img.url}
      x={plan.offsetXCm}
      y={plan.offsetZCm}
      width={plan.widthCm}
      height={plan.widthCm * img.aspect}
      opacity={plan.opacity}
      preserveAspectRatio="none"
      pointerEvents="none"
    />
  );
}

/** North arrow: true north, from the room's compass setting (plan top when it isn't set). */
function CompassRose({ x, y, r, upBearing, set, px }: { x: number; y: number; r: number; upBearing: number; set: boolean; px: (n: number) => number }) {
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none" data-testid="compass-rose">
      <circle r={r} fill="#fffdf9" stroke="#cfc5b6" strokeWidth={px(1)} />
      <g transform={`rotate(${-upBearing})`}>
        <path d={`M 0 ${-r * 0.82} L ${r * 0.28} ${r * 0.2} L 0 ${r * 0.05} L ${-r * 0.28} ${r * 0.2} Z`} fill={set ? "#b4543a" : "#8c7a68"} />
        <text y={-r * 1.18} textAnchor="middle" fontSize={px(11)} fontWeight={700} fill="#2f2a25">N</text>
      </g>
    </g>
  );
}

