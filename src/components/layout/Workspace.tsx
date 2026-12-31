"use client";

import type { FloorSnap } from "@/lib/snapFloor";
import * as React from "react";
import { createRail } from "@/lib/wallRail";
import { isViewOnly } from "@/lib/share/viewOnly";
import dynamic from "next/dynamic";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Fence, Check,
  Box as BoxIcon,
  Camera,
  ImagePlus,
  MoreHorizontal,
  Copy,
  LampDesk,
  Lightbulb,
  Lock,
  ArrowDownUp,
  Power,
  PersonStanding,
  Ruler,
  Building2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Blinds,
  Armchair,
  MonitorUp,
  FoldHorizontal,
  UnfoldHorizontal,
  Trash2,
  Unlock,
  Eye,
  EyeOff,
  Footprints,
  Home,
  Layers2,
  Magnet,
  Move,
  Minus,
  Plus,
  RotateCw,
  Scaling,
  Sofa,
  Scan,
  SquareDashed,
  X,
  PenLine,
  ScanEye,
  DoorOpen,
  DoorClosed,
  PackageOpen,
  Tag,
  Shuffle,
  Image as ImageIcon,
  House as HouseIcon,
} from "lucide-react";
import { StairRailMenu } from "@/components/furniture/StairRail";
import { openHome } from "../home/HomePage";
import { Button, IconButton, MinimiseButton, MinimisedChip, Segmented, Slider, Tooltip, cx } from "@/components/ui";
import { showOption } from "@/lib/designs";
import { useDesignLock } from "../household/Whose";
import { HouseView } from "../house/HouseView";
import { canOpen, opens, storageSpaces } from "@/lib/furniture/storage";
import { StoragePanel, hasTop } from "../furniture/StorageSection";
import { freePanel } from "@/lib/furniture/tvPanel";
import { freeMediaWall } from "@/lib/furniture/mediaWallTv";
import { tvOnArm } from "@/lib/furniture/tvArm";
import { mountTvOnWall, nearestUnit, standTv } from "@/lib/furniture/tvMount";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { together } from "@/lib/furniture/groups";
import { deleteTogether, duplicateTogether } from "../furniture/together";
import { useUIStore, type ViewMode } from "@/lib/store/uiStore";
import { createFeature, createGarageDoor, createGlazing, FEATURE_META, GLAZING_META } from "@/lib/defaults";
import { turnRound } from "@/lib/furniture/flip";
import { TurnControl } from "../furniture/TurnControl";
import { type FeatureType, type WallId } from "@/lib/types";
import { wallIds, wallName } from "@/lib/geometry/shape";
import { NoticesChip } from "./Notices";
import { AddFurnitureMenu } from "./AddFurnitureMenu";
import { FloorPlan2D } from "../plan/FloorPlan2D";
import { BOUNDARIES, boundaryIn, boundaryOf, isFenceSide, isGarden, placeNoun } from "@/lib/garden/boundaries";
import { openWallFlat } from "../viewport/openWallFlat";
import { useOptionAdder } from "../furniture/OptionsSection";
import { SlideAlongWall } from "../furniture/SlideAlongWall";
import { CommentOnThis, CommentsPanel } from "../share/Comments";
import { MockupButton } from "../mockup/MockupDialog";
import { seatView, viewAspect, wallView } from "@/lib/views";
import { seatsIn } from "@/lib/furniture/people";
import { sofaLayout } from "@/lib/furniture/sofa";
import { SetupSteps, ShapeToolbar } from "../plan/ShapeToolbar";
import { BrowseFurniture } from "../furniture/BrowseFurniture";
import { KitchenDialog } from "../furniture/KitchenDialog";
import { RoomForm } from "../room/RoomForm";
import { useImageUrl } from "../reference/ReferencesPanel";
import { FeatureIcon } from "../room/FeatureIcon";
import { FurnitureIcon } from "../furniture/FurnitureIcon";
import { useAddFurniture } from "../furniture/useAddFurniture";
import { PutHereMenu, PutOnMenu } from "../furniture/PutOn";
import { LightMapLegend, LightSwitches } from "../lighting/LightMap";
import { RoomControls } from "../lighting/RoomControls";
import {
  CATEGORY_META,
  ARCHITECTURE_PRESETS,
  typeName,
} from "@/lib/furniture/catalog";
import type { GizmoMode } from "@/lib/store/uiStore";
import { OPEN_VALUE, isOpen, type DoorLike } from "@/lib/doorways";
import { isLight, lightOf } from "@/lib/lighting";
import { newLight } from "@/lib/furniture/catalog";
import { switchedLights } from "@/lib/tapSwitch";
import { isOn, powerOf, switched } from "@/lib/furniture/switches";
import { projectionOf, stepInches } from "@/lib/furniture/projection";
import type { FurniturePlacement, Room } from "@/lib/types";
import { PhotoButton, PhotoLayer } from "../photo/PhotoButton";
import { PresentBar, PresentButton } from "../garden/PresentBar";
import { presentAs } from "@/lib/garden/present";
import { LiveBar, PlayButton } from "../live/LiveBar";
import { useLive } from "@/lib/live/liveStore";
import { LoadingSign } from "../viewport/LoadingSign";
import { SideVisionBox, WalkBar } from "../viewport/WalkBar";
import { SafeBoundary } from "../ui/SafeBoundary";
import { OutsidePanel } from "../exterior/OutsidePanel";
import { useCanShowOutside, useWholeOutside } from "../viewport/useWholeOutside";
import { useCanShowFloor, useFloorShown } from "../viewport/useWholeFloor";

const Viewport3D = dynamic(() => import("../viewport/Viewport3D"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 bg-[#ece7df]">
      <LoadingSign pct={10} label="Loading 3D" />
    </div>
  ),
});

const VIEWS: Array<{
  id: ViewMode;
  label: string;
  icon: React.ElementType;
  key: string;
  hint: string;
}> = [
  {
    id: "orbit",
    label: "3D",
    icon: BoxIcon,
    key: "1",
    hint: "Orbit around the room",
  },
  {
    id: "dollhouse",
    label: "Overhead",
    icon: Home,
    key: "2",
    hint: "From above, at an angle. Tap again to look straight down",
  },
  {
    id: "walk",
    label: "Walk",
    icon: Footprints,
    key: "4",
    hint: "Eye-level walkthrough",
  },
  {
    id: "plan",
    label: "Plan",
    icon: SquareDashed,
    key: "5",
    hint: "Measured 2D floor plan",
  },
  {
    id: "house",
    label: "House",
    icon: Building2,
    key: "6",
    hint: "Every room of the home together",
  },
];

export function Workspace() {
  const room = useActiveRoom();
  const viewMode = useUIStore((s) => s.viewMode);
  const onHome = useUIStore((s) => s.page !== "editor");
  const showLightMap = useUIStore((s) => s.lightMap.show);
  const controlsHidden = useUIStore((s) => s.controlsHidden);
  const setControlsHidden = useUIStore((s) => s.setControlsHidden);
  const shaping = useUIStore((s) => s.planTool !== "select" && s.viewMode === "plan");
  const kitchenOpen = useUIStore((s) => s.kitchenDialog);
  const setKitchenOpen = useUIStore((s) => s.setKitchenDialog);
  const openingsStep = useUIStore((s) => s.setup?.step === "openings" && s.setup.roomId === room?.id && s.viewMode === "plan");

  const houseTapped = useUIStore((s) => !!s.outsidePick);
  const live = useUIStore((s) => s.live);
  const presenting = useUIStore((s) => s.presenting);
  const looking = live || !!presenting;
  const presentingHouse = useUIStore((s) => s.presentingHouse);
  // only gardens and the house from outside are shown off: anything else on screen (undone, or opened another way) ends it
  const wrong = !!presenting && !presentingHouse && (!room || !isGarden(room));
  React.useEffect(() => {
    if (wrong) useUIStore.getState().present(null);
  }, [wrong]);
  // the room as it is at this hour, while the day plays or a garden is being shown off
  const shown = useLive((s) => (s.on ? s.rooms.find((r) => r.id === room?.id) : undefined)) ?? (room && presenting && isGarden(room) ? presentAs(room, presenting) : room);

  const designLocked = useDesignLock(room).locked;
  if (!room || !shown) return <EmptyState />;

  const away = viewMode === "plan" || viewMode === "house" || onHome;
  // the picture makes room for what opens under it on a phone
  const sheet = houseTapped && isGarden(room) && !away && !controlsHidden && !looking;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* The 3D canvas stays mounted (and paused) while the plan or house view is shown, so switching views is instant. */}
      <div
        className={cx("absolute inset-0", away && "invisible", sheet && "max-lg:bottom-[46%]")}
        aria-hidden={away}
      >
        <SafeBoundary name="3D view" resetKey={room.id}>
          <Viewport3D room={shown} paused={away} />
        </SafeBoundary>
      </div>
      {viewMode === "house" && (
        <div className="absolute inset-0 z-10">
          <SafeBoundary name="House view">
            <HouseView switcher={<ViewSwitcher />} />
          </SafeBoundary>
        </div>
      )}
      {viewMode === "plan" && (
        <SafeBoundary name="Plan" resetKey={room.id}>
          <FloorPlan2D room={room} />
        </SafeBoundary>
      )}
      <BrowseFurniture room={room} allowed={!designLocked && !looking && !onHome} />
      {kitchenOpen && <KitchenDialog room={room} open={kitchenOpen} onOpenChange={setKitchenOpen} />}
      {/* the show/hide toggle stays in the bottom-right corner either way */}
      {looking && viewMode !== "house" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3">
          <div className="@container flex">
            <ViewSwitcher only3D={!!presenting} />
          </div>
        </div>
      )}
      {!away && !isGarden(room) && <PhotoLayer room={room} />}
      {live && !onHome && <LiveBar />}
      {presenting && !away && <PresentBar moment={presenting} />}
      {viewMode === "walk" && !onHome && (looking || !controlsHidden) && <WalkBar room={shown} />}
      {!looking && viewMode !== "house" && !shaping && !openingsStep && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex items-center gap-2">
          {!controlsHidden && !away && isGarden(room) && <PresentButton compact />}
          {!controlsHidden && <PlayButton compact />}
          {!away && !isGarden(room) && (
            <Floating>
              <PhotoButton />
            </Floating>
          )}
          <Floating>
            <IconButton label={controlsHidden ? "Show buttons" : "Hide buttons (just the room)"} onClick={() => setControlsHidden(!controlsHidden)}>
              {controlsHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </IconButton>
          </Floating>
        </div>
      )}
      {!looking && controlsHidden && !away && !shaping && !openingsStep && <HiddenModeControls room={room} />}
      {shaping && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3">
          <ShapeToolbar room={room} />
        </div>
      )}
      {openingsStep && !shaping && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3">
          <OpeningsBar />
        </div>
      )}
      {!looking && viewMode !== "house" && !controlsHidden && !shaping && !openingsStep && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-3">
            {/* the views, the add buttons and the switches all on one line; names show where this row (not the window) has room */}
            <div className="@container">
              <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2" data-testid="toolbar-row">
                <ViewSwitcher />
                <div className="flex min-w-0 flex-nowrap items-center justify-end gap-1.5 sm:gap-2" data-testid="add-buttons">
                  {!designLocked && <AddFurnitureMenu />}
                  {!isViewOnly() && (isGarden(room) ? <GardenSidesMenu /> : <AddFeatureMenu />)}
                  <DisplayControls />
                </div>
              </div>
            </div>
            <MoreTools />
            <div className="flex flex-col items-start gap-2">
              <LockedDesignBar room={room} />
              <OutsideScope room={room} />
              <FloorScope room={room} />
              <FlatWallBar room={room} />
              <WallViewPrompt room={room} />
              {!designLocked && <FurnitureTools />}
              <WindowTools room={room} />
              <CommentOnThis room={room} />
              {viewMode === "walk" && <SideVisionBox />}
            </div>
          </div>
          {viewMode !== "walk" && <BottomBar />}
          <OutsideSheet room={room} />
          <PhotoReference />
          <CommentsPanel room={room} />
          {!designLocked && <StoragePanel room={room} />}
          {showLightMap && (
            <div className={cx("pointer-events-none absolute left-3 z-10", viewMode === "walk" ? "bottom-60" : "bottom-16")}>
              <LightMapLegend room={room} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** With the buttons hidden: the room's own switches along the bottom, and a word about the lock if one was refused. */
function HiddenModeControls({ room }: { room: Room }) {
  const nudge = useUIStore((s) => s.lockNudge);
  const [before] = React.useState(nudge);
  return (
    <>
      {nudge !== before && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3">
          <LockedDesignBar room={room} />
        </div>
      )}
      {/* clear of the button that brings the others back, which is on the right */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-start pl-3 pr-16 sm:justify-center sm:pl-16">
        <RoomControls key={room.id} room={room} />
      </div>
    </>
  );
}

/**
 * The design on screen is locked by someone else in the household: say so,
 * and offer a copy of your own to change. Shakes when a change was refused.
 */
function LockedDesignBar({ room }: { room: Room }) {
  const { locked, by, signedIn } = useDesignLock(room);
  const nudge = useUIStore((s) => s.lockNudge);
  const select = useUIStore((s) => s.select);
  const addDesign = useProjectStore((s) => s.addDesign);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (nudge) ref.current?.animate?.([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 300 });
  }, [nudge]);
  if (!locked || isViewOnly()) return null;
  const name = room.designs.find((d) => d.id === room.activeDesignId)?.name ?? "Design";
  return (
    <div ref={ref} className="pointer-events-auto">
      <Floating className="flex max-w-[calc(100vw-1.5rem)] items-center gap-2 py-1.5 pl-3 pr-1.5 text-[12.5px] text-ink-soft" data-testid="locked-design">
        <Lock className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="min-w-0">{signedIn ? <><b className="font-semibold text-ink">{by}</b> locked this design</> : "Locked. Sign in to change it"}</span>
        <Button
          size="sm"
          variant="primary"
          data-testid="copy-locked"
          onClick={() => {
            select(null);
            addDesign(room.id, `${name} copy`, "current");
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Make my copy
        </Button>
      </Floating>
    </div>
  );
}

/** In the 3D view of a garden or drive: everything outside together, or only this place. */
function OutsideScope({ room }: { room: Room }) {
  const can = useCanShowOutside(room);
  const shown = useUIStore((s) => s.viewMode === "orbit" && !s.wallFlat);
  const whole = useUIStore((s) => s.wholeOutside);
  const setWhole = useUIStore((s) => s.setWholeOutside);
  if (!can || !shown) return null;
  return (
    <Floating data-testid="outside-scope">
      <Segmented<"all" | "one"> ariaLabel="How much of the outside" value={whole ? "all" : "one"} onChange={(v) => setWhole(v === "all")} options={[{ value: "all", label: "Everything outside" }, { value: "one", label: `Just the ${placeNoun(room)}` }]} />
    </Floating>
  );
}

/** In the 3D and overhead views of a room: the whole floor together, or only this room. */
function FloorScope({ room }: { room: Room }) {
  const can = useCanShowFloor(room);
  const shown = useUIStore((s) => (s.viewMode === "orbit" || s.viewMode === "dollhouse" || s.viewMode === "top") && !s.wallFlat);
  const whole = useUIStore((s) => s.wholeFloor);
  const setWhole = useUIStore((s) => s.setWholeFloor);
  const closed = useFloorClosed(room);
  if (!can || !shown) return null;
  return (
    <>
    <Floating data-testid="floor-scope">
      <Segmented<"one" | "all"> ariaLabel="How much of the floor" value={whole ? "all" : "one"} onChange={(v) => setWhole(v === "all")} options={[{ value: "one", label: "This room" }, { value: "all", label: "Whole floor" }]} />
    </Floating>
    {whole && closed.what && (
      <Floating className="flex max-w-[19rem] items-start gap-1 py-1 pl-3 pr-1 text-[12px] text-ink-soft" data-testid="floor-closed">
        <span className="min-w-0 py-1">
          {closed.what}{" "}
          {closed.undo && <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={closed.undo}>Undo</button>}
        </span>
        <IconButton size="sm" label="Close the message" onClick={closed.dismiss} className="shrink-0">
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </Floating>
    )}
    </>
  );
}

/** Whenever a whole floor is opened its rooms are closed up and their doors joined. Says what moved, with a way back. */
function useFloorClosed(room: Room) {
  const shown = useFloorShown(room);
  const rooms = useProjectStore((s) => s.rooms);
  const [done, setDone] = React.useState<{ floor: string; what: string; rooms: Room[]; key: string } | null>(null);
  // only as it opens, so nothing slides about while someone is working on it
  const floor = shown ? `${room.projectId} ${room.house.level}` : null;
  React.useEffect(() => {
    const { rooms: all, activeRoomId, snapFloor } = useProjectStore.getState();
    const open = all.find((r) => r.id === activeRoomId);
    if (!floor || !open) return;
    const key = floor + JSON.stringify(all.filter((r) => r.projectId === open.projectId && r.house.level === open.house.level).map((r) => [r.id, r.house]));
    if (useUIStore.getState().floorsLeftOpen.includes(key)) return;
    const snap = snapFloor(open.id);
    if (snap) setDone({ floor, what: closedUp(snap), rooms: useProjectStore.getState().rooms, key });
  }, [floor]);
  return {
    what: done?.floor === floor ? done?.what : undefined,
    // once something else has changed, the last step is no longer this one
    undo: done && done.rooms === rooms ? () => {
      useUIStore.getState().leaveFloorOpen(done.key);
      setDone(null);
      useProjectStore.temporal.getState().undo();
    } : undefined,
    dismiss: () => setDone(null),
  };
}

/** What closing up a floor changed, in a sentence. */
function closedUp({ moved, joined }: FloorSnap): string {
  const doors = joined ? `${joined === 1 ? "1 door now opens" : `${joined} doors now open`} into the room next door` : "";
  if (!moved.length) return doors ? `${doors}.` : "Doors lined up.";
  const rooms = moved.length > 2 ? `${moved.length} rooms` : moved.map((m) => `${m.name} ${m.cm} cm`).join(" and ");
  return `Moved ${rooms} to close the gaps.${doors ? ` ${doors}.` : ""}`;
}

/** On a phone the properties are put away, so what was tapped on the house opens along the bottom. */
function OutsideSheet({ room }: { room: Room }) {
  const on = useUIStore((s) => !!s.outsidePick) && isGarden(room);
  if (!on) return null;
  return <OutsidePanel place={room} className="absolute inset-x-0 bottom-0 z-20 h-[46%] overflow-y-auto border-t border-line bg-surface shadow-float lg:hidden" />;
}

/** Looking at a wall flat: which wall, step to the next one, and back to the 3D view. */
function FlatWallBar({ room }: { room: NonNullable<ReturnType<typeof useActiveRoom>> }) {
  const flat = useUIStore((s) => s.wallFlat);
  const close = useUIStore((s) => s.closeWallView);
  React.useEffect(() => {
    if (!flat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flat, close]);
  if (!flat) return null;
  const ids = wallIds(room);
  const i = Math.max(0, ids.indexOf(flat.wall));
  const go = (d: number) => void openWallFlat(room, ids[(i + d + ids.length) % ids.length]);
  return (
    <div data-testid="flat-wall-bar" className="contents">
    <Floating className="flex max-w-[calc(100vw-24px)] items-center gap-1">
      <IconButton label="Wall to the left" onClick={() => go(-1)}>
        <ChevronLeft className="h-4 w-4" />
      </IconButton>
      <div className="min-w-0 px-1 text-center">
        <div className="truncate text-[12.5px] font-semibold text-ink">{wallName(room, flat.wall)}, flat</div>
        <div className="hidden truncate text-[11px] text-muted sm:block">Drag things along the wall. Gaps show as you go.</div>
      </div>
      <IconButton label="Wall to the right" onClick={() => go(1)}>
        <ChevronRight className="h-4 w-4" />
      </IconButton>
      <Button size="sm" variant="primary" onClick={close}>
        Done
      </Button>
    </Floating>
    </div>
  );
}

/** A wall was clicked in 3D: ask before turning the view to face it, so a stray click never moves the camera. */
function WallViewPrompt({ room }: { room: Room }) {
  const wall = useUIStore((s) => (s.selection?.kind === "wall" && s.selection.wall === s.askWall ? s.askWall : null));
  const dismiss = useUIStore((s) => s.dismissWallOffer);
  const { add } = useAddFeature();
  if (!wall || !wallIds(room).includes(wall)) return null;
  return (
    <Floating className="flex max-w-full items-center gap-1" data-testid="wall-view-prompt" role="group" aria-label="Look at this wall?">
      <span className="min-w-0 truncate px-2 text-[12.5px] text-ink">
        Look straight at the <b className="font-semibold">{wallName(room, wall)}</b>?
      </span>
      <Button size="sm" variant="primary" className="shrink-0" onClick={() => void openWallFlat(room, wall)}>
        View wall
      </Button>
      {!isViewOnly() && !isGarden(room) && !room.features.some((f) => f.type === "railing" && f.wall === wall) && (
        <Button size="sm" className="shrink-0" onClick={() => add("railing", wall)} data-testid="wall-to-rail" title="Take the wall away and put a handrail there">
          <Fence className="h-3.5 w-3.5" /> Handrail
        </Button>
      )}
      <IconButton label="Not now" className="shrink-0" onClick={dismiss}>
        <X className="h-4 w-4" />
      </IconButton>
    </Floating>
  );
}

function Floating({
  children,
  className,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement> & { "data-testid"?: string }) {
  return (
    <div
      {...rest}
      className={cx(
        "pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One overhead button for both the angled view and the straight-down one:
 * tapping it again while it's on flips between the two.
 */
function overheadOf(viewMode: ViewMode, v: (typeof VIEWS)[number]) {
  if (v.id !== "dollhouse") return v;
  return viewMode === "top"
    ? { ...v, id: "top" as ViewMode, icon: Scan, hint: "Straight down from above. Tap again for the angled view" }
    : v;
}

function ViewSwitcher({ only3D }: { only3D?: boolean }) {
  const viewMode = useUIStore((s) => s.viewMode);
  const setViewMode = useUIStore((s) => s.setViewMode);
  return (
    <Floating className="flex shrink-0 items-center gap-0.5" data-testid="view-switcher">
      {VIEWS.filter((v) => !only3D || (v.id !== "plan" && v.id !== "house")).map((base) => {
        const v = overheadOf(viewMode, base);
        const Icon = v.icon;
        const active = viewMode === v.id;
        const go = () =>
          base.id === "dollhouse" ? setViewMode(viewMode === "dollhouse" ? "top" : viewMode === "top" ? "dollhouse" : "dollhouse") : setViewMode(v.id);
        return (
          <Tooltip key={base.id} content={`${v.hint} (${v.key})`}>
            <button
              onClick={go}
              aria-label={v.label}
              data-view={v.id}
              aria-pressed={active}
              className={cx(
                "flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium transition-colors sm:px-2.5",
                active
                  ? "bg-ink text-canvas"
                  : "text-ink-soft hover:bg-panel hover:text-ink",
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
              {/* the view you're in is named wherever the toolbar has room for it on one line */}
              <span className={active ? "hidden @min-[460px]:inline" : "hidden @min-[650px]:inline"}>{v.label}</span>
            </button>
          </Tooltip>
        );
      })}
    </Floating>
  );
}

/** Always on the toolbar: lock everything, lights, and the arrow that opens the other tools. */
function DisplayControls() {
  const room = useActiveRoom()!;
  const more = useUIStore((s) => s.moreTools);
  const setMore = useUIStore((s) => s.setMoreTools);
  return (
    <Floating className="flex shrink-0 flex-nowrap items-center justify-end gap-0.5">
      {!isViewOnly() && <LockAllButton room={room} />}
      <LightSwitches room={room} />
      <IconButton label={more ? "Fewer tools" : "More tools"} aria-expanded={more} active={more} onClick={() => setMore(!more)} data-testid="more-tools-toggle">
        {more ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </IconButton>
    </Floating>
  );
}

/** The tools behind the arrow: views and looks, walls, mock-up and photo, on a second line under the toolbar. */
function MoreTools() {
  const room = useActiveRoom()!;
  const ui = useUIStore();
  const [flash, setFlash] = React.useState(false);
  if (!ui.moreTools) return null;
  const viewOnly = isViewOnly();
  const is3D = ui.viewMode !== "plan";
  const orbiting = ui.viewMode === "orbit" || ui.viewMode === "dollhouse";

  const screenshot = async () => {
    let url: string | null = null;
    if (ui.viewMode === "plan") {
      url = await planToPng();
    } else {
      const { captureScreenshot } = await import("../viewport/Viewport3D");
      url = captureScreenshot();
    }
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${room.name.replace(/[^\w-]+/g, "-").toLowerCase()}-${ui.viewMode}.png`;
    a.click();
    setFlash(true);
    setTimeout(() => setFlash(false), 250);
  };

  return (
    <div className="flex justify-end">
      <Floating className="no-scrollbar flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto [&>*]:shrink-0" data-testid="more-tools">
        <LookFromMenu />
        {!viewOnly && <ToolButton label={isGarden(room) ? `Shape the ${placeNoun(room)}` : "Shape the walls"} text="Shape" icon={PenLine} onClick={() => ui.setPlanTool("shape")} />}
        {is3D && !viewOnly && <MockupButton />}
        <ToolButton label="Save a photo" text="Save picture" icon={Camera} onClick={screenshot} className={flash ? "bg-accent-soft" : undefined} />
        {!viewOnly && <ToolButton label="Photos of the real room" text="Room photos" icon={ImagePlus} onClick={() => ui.openSection("references")} />}
        <ToolButton label={ui.showFurniture ? "Hide furniture" : "Show furniture"} text="Furniture" icon={Sofa} active={!ui.showFurniture} off={!ui.showFurniture} onClick={() => ui.setShowFurniture(!ui.showFurniture)} />
        <ToolButton
          label={ui.settings.showDimensions ? "Hide the measurements" : "Show the measurements"}
          text="Measurements"
          icon={Ruler}
          active={!ui.settings.showDimensions}
          off={!ui.settings.showDimensions}
          onClick={() => ui.updateSettings({ showDimensions: !ui.settings.showDimensions })}
        />
        {room.furniture.some((f) => f.params.contents) && (
          <ToolButton
            label={ui.settings.storageLabelsOn ? "Hide the storage labels" : "Show what's in every cupboard"}
            text="Storage labels"
            icon={Tag}
            active={ui.settings.storageLabelsOn}
            onClick={() => ui.updateSettings({ storageLabelsOn: !ui.settings.storageLabelsOn })}
          />
        )}
        {room.furniture.some((f) => f.category === "person") && (
          <ToolButton label={ui.showPeople ? "Hide people" : "Show people"} text="People" icon={PersonStanding} active={!ui.showPeople} off={!ui.showPeople} onClick={() => ui.setShowPeople(!ui.showPeople)} />
        )}
        {orbiting && (
          <ToolButton label={ui.cutaway ? "Cut-away walls: on" : "Cut-away walls: off"} text="Cut-away" icon={Layers2} active={ui.cutaway} onClick={() => ui.setCutaway(!ui.cutaway)} />
        )}
        {is3D && <WallVisibilityMenu />}
      </Floating>
    </div>
  );
}

/** A tool with its name beside its icon, so nothing in More tools is a guess. */
function ToolButton({ label, text, icon: Icon, onClick, active, off, className }: { label: string; text: string; icon: React.ElementType; onClick: () => void; active?: boolean; off?: boolean; className?: string }) {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[12px] font-medium transition-colors",
        active ? "bg-accent-soft text-ink" : "text-ink-soft hover:bg-panel hover:text-ink",
        className,
      )}
    >
      <Icon className={cx("h-4 w-4", off && "opacity-50")} />
      {text}
    </button>
  );
}

/** One switch that locks every item in the room, so nothing moves by accident. */
export function LockAllButton({ room, withLabel }: { room: Room; withLabel?: boolean }) {
  const setAll = useProjectStore((s) => s.setAllFurnitureLocked);
  const designLocked = useDesignLock(room).locked;
  if (room.furniture.length === 0 || designLocked) return null;
  const all = room.furniture.every((f) => f.locked);
  const label = all ? "Unlock all items" : "Lock all items";
  if (withLabel)
    return (
      <Button size="sm" variant="ghost" onClick={() => setAll(room.id, !all)} aria-label={label}>
        {all ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} {all ? "Unlock all" : "Lock all"}
      </Button>
    );
  return (
    <Tooltip content={all ? "Everything is locked: tap to unlock" : "Lock every item so nothing moves by accident"}>
      <button
        aria-label={label}
        aria-pressed={all}
        onClick={() => setAll(room.id, !all)}
        className={cx("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", all ? "bg-accent-soft text-ink" : "text-ink-soft hover:bg-panel hover:text-ink")}
      >
        {all ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
      </button>
    </Tooltip>
  );
}

async function planToPng(): Promise<string | null> {
  const svg = document.querySelector<SVGSVGElement>(
    '[data-testid="floor-plan"]',
  );
  if (!svg) return null;
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.querySelectorAll("image").forEach((n) => n.remove()); // blob images can't be embedded
  const data = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([data], { type: "image/svg+xml" }));
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = url;
  });
  const canvas = document.createElement("canvas");
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f4f1eb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/png");
}

/** Jump to an eye-level view: facing one wall from across the room, or sitting on a seat. */
function LookFromMenu() {
  const room = useActiveRoom()!;
  const goToView = useUIStore((s) => s.goToView);
  const seats = seatsIn(room);
  const byPiece = new Map<string, typeof seats>();
  for (const s of seats) byPiece.set(s.pieceId, [...(byPiece.get(s.pieceId) ?? []), s]);
  const item = "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <Tooltip content="Look at a wall, or sit on a seat">
        <DropdownMenu.Trigger asChild>
          <button aria-label="Look from" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-ink-soft hover:bg-panel hover:text-ink">
            <ScanEye className="h-4 w-4" />
            <span className="hidden text-[12px] font-medium sm:inline">Look</span>
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Label className="label-caps px-2 pb-1 pt-2">Face a wall from across the room</DropdownMenu.Label>
          {wallIds(room).map((id) => (
            <DropdownMenu.Item key={id} className={item} onSelect={() => { const v = wallView(room, id, viewAspect()); if (v) { useUIStore.getState().setCutaway(true); goToView(v); } }}>
              {wallName(room, id)}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Label className="label-caps px-2 pb-1 pt-3">Sit and look</DropdownMenu.Label>
          {byPiece.size === 0 && <p className="px-2 pb-2 text-[11.5px] text-muted">Add a sofa, chair, stool or bed to see the room from a seat.</p>}
          {[...byPiece].map(([pieceId, list]) => {
            const piece = room.furniture.find((f) => f.id === pieceId);
            if (!piece) return null;
            return list.map((seat, i) => (
              <DropdownMenu.Item key={`${pieceId}-${i}`} className={item} onSelect={() => goToView(seatView(room, seat))}>
                {piece.name}
                {list.length > 1 ? `, seat ${i + 1}` : ""}
              </DropdownMenu.Item>
            ));
          })}
          <p className="px-2 pb-1.5 pt-2 text-[11px] text-muted">Drag to look around. Leave with any view button above.</p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function WallVisibilityMenu() {
  const room = useActiveRoom()!;
  const hiddenWalls = useUIStore((s) => s.hiddenWalls);
  const toggleWall = useUIStore((s) => s.toggleWall);
  const showAll = useUIStore((s) => s.showAllWalls);
  return (
    <DropdownMenu.Root>
      <Tooltip content="Show or hide individual walls">
        <DropdownMenu.Trigger asChild>
          <button
            aria-label="Wall visibility"
            className={cx(
              "inline-flex h-8 items-center gap-1 rounded-lg px-2 text-ink-soft hover:bg-panel hover:text-ink",
              hiddenWalls.length > 0 && "text-accent",
            )}
          >
            {hiddenWalls.length > 0 ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            <span className="hidden text-[12px] font-medium sm:inline">Walls</span>
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-48 rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          {wallIds(room).map((w) => (
            <DropdownMenu.CheckboxItem
              key={w}
              checked={!hiddenWalls.includes(w)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => toggleWall(w)}
              className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel"
            >
              <span
                className={cx(
                  "flex h-4 w-4 items-center justify-center rounded border",
                  hiddenWalls.includes(w)
                    ? "border-line-strong"
                    : "border-ink bg-ink text-canvas",
                )}
              >
                {!hiddenWalls.includes(w) && (
                  <span className="text-[10px]">✓</span>
                )}
              </span>
              <span className="truncate">{wallName(room, w)}</span>
            </DropdownMenu.CheckboxItem>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            onSelect={showAll}
            className="flex h-8 cursor-pointer items-center rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel"
          >
            Show all walls
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const FEATURE_ORDER: FeatureType[] = [
  "door",
  "window",
  "bayWindow",
  "radiator",
  "socket",
  "cupboard",
  "chimneyBreast",
  "alcove",
  "structural",
  "railing",
  "balcony",
];

export function useAddFeature() {
  const room = useActiveRoom();
  const addFeature = useProjectStore((s) => s.addFeature);
  const select = useUIStore((s) => s.select);
  const selection = useUIStore((s) => s.selection);
  // in a garden, start with a side that isn't the house
  const firstWall = room ? ((isGarden(room) && wallIds(room).find((w) => isFenceSide(room, w))) || wallIds(room)[0]) : "north";
  const targetWall: WallId =
    selection?.kind === "wall"
      ? selection.wall
      : selection?.kind === "feature"
        ? (room?.features.find((f) => f.id === selection.id)?.wall ?? firstWall)
        : firstWall;
  return {
    targetWall,
    targetName: room ? wallName(room, targetWall) : "",
    add: (type: FeatureType, wall: WallId = targetWall) => {
      if (!room) return;
      const f = type === "railing" || type === "balcony" ? createRail(type, wall, room, useProjectStore.getState().rooms) : createFeature(type, wall, room);
      addFeature(room.id, f);
      select({ kind: "feature", id: f.id });
    },
    addGarageDoor: (wall: WallId = targetWall) => {
      if (!room) return;
      const f = createGarageDoor(wall, room);
      addFeature(room.id, f);
      select({ kind: "feature", id: f.id });
    },
    addGlazing: (style: keyof typeof GLAZING_META, wall: WallId = targetWall) => {
      if (!room) return;
      const f = createGlazing(style, wall, room);
      addFeature(room.id, f);
      select({ kind: "feature", id: f.id });
    },
  };
}

/** Setup step 2: put the doors, windows and other fixed things on the walls. */
function OpeningsBar() {
  const room = useActiveRoom()!;
  const { add, addGlazing, targetName } = useAddFeature();
  const setSetup = useUIStore((s) => s.setSetup);
  const quick: Array<{ label: string; icon: FeatureType; onClick: () => void }> = [
    { label: "Door", icon: "door", onClick: () => add("door") },
    { label: "Window", icon: "window", onClick: () => add("window") },
    { label: "French doors", icon: "door", onClick: () => addGlazing("frenchDoors") },
    { label: "Sliding doors", icon: "door", onClick: () => addGlazing("slidingDoors") },
    { label: "Glass wall", icon: "window", onClick: () => addGlazing("glassWall") },
    { label: "Bay window", icon: "bayWindow", onClick: () => add("bayWindow") },
    { label: "Radiator", icon: "radiator", onClick: () => add("radiator") },
  ];
  return (
    <div className="pointer-events-auto mx-auto w-full max-w-xl rounded-xl border border-line bg-surface/95 p-2.5 shadow-soft backdrop-blur" data-testid="openings-bar">
      <SetupSteps room={room} step={2} />
      <p className="text-[12.5px] leading-snug text-ink-soft">
        <span className="font-semibold text-ink">Doors and windows.</span> Tap a wall, then add what&rsquo;s on it. Set exact sizes and positions in the panel.
      </p>
      <p className="label-caps mt-2">Adds to the {targetName}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <Button key={q.label} size="sm" onClick={q.onClick} aria-label={`Add ${q.label.toLowerCase()}`}>
            <FeatureIcon type={q.icon} className="h-3.5 w-3.5" /> {q.label}
          </Button>
        ))}
        <AddFeatureMenu compact />
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => setSetup(room.id, "walls")}>
          Back to walls
        </Button>
        <span className="text-[12px] text-ink-faint">{room.features.length ? `${room.features.length} added` : ""}</span>
        <Button size="sm" variant="primary" className="ml-auto" onClick={() => setSetup(room.id, null)}>
          Next: furniture <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

/** What goes on the sides of a garden: a gate in a fence, doors in the house wall, or a different fence. */
function GardenSidesMenu() {
  const room = useActiveRoom()!;
  const { add, addGlazing, addGarageDoor, targetWall, targetName } = useAddFeature();
  const setBoundary = useProjectStore((s) => s.setBoundary);
  const b = boundaryOf(room, targetWall);
  const house = b.style === "house";
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  const door = (label: string, onSelect: () => void) => (
    <DropdownMenu.Item onSelect={onSelect} className={row}>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
        <FeatureIcon type="door" className="h-3.5 w-3.5" />
      </span>
      <span className="text-[12.5px] font-medium text-ink">{label}</span>
    </DropdownMenu.Item>
  );
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Fences, walls and gates" className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:h-10 border border-line bg-surface text-[13px] font-medium text-ink sm:px-3.5 shadow-soft hover:border-line-strong">
          <Fence className="h-4 w-4" /> <span className="hidden @min-[520px]:inline">Fences</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Item onSelect={() => useUIStore.getState().setPlanTool("shape")} className={row}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
              <PenLine className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12.5px] font-medium text-ink">Draw where the fences go…</span>
          </DropdownMenu.Item>
          <DropdownMenu.Label className="label-caps px-2 pb-1 pt-2">{targetName}</DropdownMenu.Label>
          {house ? (
            <>
              {door(room.outside ? "Front door" : "Back door", () => add("door"))}
              {room.outside && door("Garage door", () => addGarageDoor())}
              {door("French doors", () => addGlazing("frenchDoors"))}
              {door("Sliding doors", () => addGlazing("slidingDoors"))}
            </>
          ) : (
            b.style !== "open" && door("Add a gate", () => add("door"))
          )}
          {BOUNDARIES.filter((d) => d.id !== "house").map((d) => (
            <DropdownMenu.Item key={d.id} onSelect={() => setBoundary(room.id, targetWall, boundaryIn(d.id, b))} className={row}>
              <span className="h-6 w-6 shrink-0 rounded-md border border-black/10" style={{ background: d.group === "None" ? "transparent" : d.color }} />
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{d.name}</span>
              {b.style === d.id && <Check className="h-3.5 w-3.5 text-accent" />}
            </DropdownMenu.Item>
          ))}
          <p className="px-2 pb-1.5 pt-1 text-[11px] text-muted">Tap another side first to change that one.</p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function AddFeatureMenu({ compact }: { compact?: boolean }) {
  const { add, addGlazing, addGarageDoor, targetName } = useAddFeature();
  const addPiece = useAddFurniture();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {compact ? (
          <Button size="sm" variant="ghost">
            <Plus className="h-3.5 w-3.5" /> More
          </Button>
        ) : (
          <button aria-label="Add architecture" className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:h-10 border border-line bg-surface text-[13px] font-medium text-ink sm:px-3.5 shadow-soft hover:border-line-strong">
            <DoorOpen className="h-4 w-4" /> <span className="hidden @min-[520px]:inline">Architecture</span>
          </button>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          <DropdownMenu.Label className="label-caps px-2 pb-1 pt-2">
            Adds to the {targetName}
          </DropdownMenu.Label>
          {FEATURE_ORDER.flatMap((type) => {
            const item = (key: string, icon: FeatureType, label: string, description: string, onSelect: () => void) => (
              <DropdownMenu.Item
                key={key}
                onSelect={onSelect}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                  <FeatureIcon type={icon} className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[13px] font-medium text-ink">{label}</span>
                  <span className="block text-[11.5px] text-muted">{description}</span>
                </span>
              </DropdownMenu.Item>
            );
            const items = [item(type, type, FEATURE_META[type].label, FEATURE_META[type].description, () => add(type))];
            if (type === "door") items.push(item("garageDoor", "door", "Garage door", "A big door that lifts up and back", () => addGarageDoor()));
            if (type === "window")
              for (const [style, meta] of Object.entries(GLAZING_META))
                items.push(item(style, style === "glassWall" ? "window" : "door", meta.label, meta.description, () => addGlazing(style as keyof typeof GLAZING_META)));
            return items;
          })}
          <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Staircases</DropdownMenu.Label>
          {ARCHITECTURE_PRESETS.map((p) => (
            <DropdownMenu.Item key={p.id} onSelect={() => addPiece(p)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                <FurnitureIcon category={p.category} params={p.params} className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink">{p.name}</span>
                <span className="block text-[11.5px] text-muted">In every design of this room. Move it anywhere.</span>
              </span>
            </DropdownMenu.Item>
          ))}
          <p className="px-2 pb-1.5 pt-1 text-[11px] text-muted">
            Select a wall first to add to a different wall. You can move it
            later.
          </p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const GIZMOS: Array<{
  id: GizmoMode;
  label: string;
  icon: React.ElementType;
  hint: string;
}> = [
  {
    id: "move",
    label: "Move",
    icon: Move,
    hint: "Drag the piece or its arrows to move it (G)",
  },
  {
    id: "rotate",
    label: "Rotate",
    icon: RotateCw,
    hint: "Drag the ring to rotate in 15° steps (R rotates 90°)",
  },
  {
    id: "resize",
    label: "Resize",
    icon: Scaling,
    hint: "Drag the handles to change width, depth and height (S)",
  },
];

/**
 * Flick between the pieces tried in one spot, right on the toolbar. With one
 * piece only, "Try another" adds a second straight from here.
 */
function OptionCycler({ room, item }: { room: Room; item: FurniturePlacement }) {
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  const set = (patch: Partial<FurniturePlacement>) => updateFurniture(room.id, item.id, patch);
  const locked = !!item.locked;
  const { candidates, add } = useOptionAdder(room, item, set, locked);
  const opts = item.options ?? [];
  const many = opts.length > 1;
  const groups = [...new Set(candidates.map((c) => c.group))];
  const menuItem = "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-panel";
  const tryMenu = (
    <DropdownMenu.Root>
      <Tooltip content="Try another piece in this exact spot">
        <DropdownMenu.Trigger asChild>
          <button aria-label="Try another option here" disabled={locked} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink disabled:opacity-40">
            {many ? <Plus className="h-4 w-4" /> : <><Shuffle className="h-4 w-4" /><span>Try another</span></>}
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Item className={menuItem} onSelect={() => add("copy:")}>A copy of this one, to change</DropdownMenu.Item>
          {groups.map((g) => (
            <DropdownMenu.Group key={g}>
              <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{g}</DropdownMenu.Label>
              {candidates.filter((c) => c.group === g).map((c) => (
                <DropdownMenu.Item key={c.value} className={menuItem} onSelect={() => add(c.value)}>
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
  if (!many) return tryMenu;
  const i = item.optionIndex ?? 0;
  // Just an icon and a number on the toolbar; tapping it lists the options by name.
  return (
    <span className="flex shrink-0 items-center rounded-lg bg-panel/70" data-testid="option-cycler">
      <IconButton label="Previous option" disabled={locked} onClick={() => set(showOption(item, "prev"))}>
        <ChevronLeft className="h-4 w-4" />
      </IconButton>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button aria-label={`Option ${i + 1} of ${opts.length}: show the names`} data-testid="option-shown" className="inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-[12px] font-medium tabular-nums text-ink-soft hover:bg-panel hover:text-ink">
            <FurnitureIcon category={item.category} params={item.params} className="h-4 w-4" />
            <span>
              {i + 1}/{opts.length}
            </span>
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float" data-testid="option-names">
            <DropdownMenu.Label className="label-caps px-2 pb-1 pt-2">Options in this spot</DropdownMenu.Label>
            {opts.map((o, k) => (
              <DropdownMenu.Item key={o.id} disabled={locked} className={cx(menuItem, k === i && "bg-accent-soft/60")} onSelect={() => set(showOption(item, k))}>
                <span className="w-5 shrink-0 text-right tabular-nums text-muted">{k + 1}</span>
                <FurnitureIcon category={o.category} params={o.params} className="h-4 w-4 shrink-0 text-ink-soft" />
                <span className="min-w-0 flex-1 truncate">{k === i ? item.name : o.name}</span>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <IconButton label="Next option" disabled={locked} onClick={() => set(showOption(item, "next"))}>
        <ChevronRight className="h-4 w-4" />
      </IconButton>
      {tryMenu}
    </span>
  );
}

/** Shown while a piece of furniture is selected. */
function FurnitureTools() {
  const room = useActiveRoom()!;
  const selection = useUIStore((s) => s.selection);
  const viewMode = useUIStore((s) => s.viewMode);
  const gizmo = useUIStore((s) => s.gizmo);
  const setGizmo = useUIStore((s) => s.setGizmo);
  const snapping = useUIStore((s) => s.settings.snapping);
  const updateSettings = useUIStore((s) => s.updateSettings);
  const item =
    selection?.kind === "furniture"
      ? room.furniture.find((f) => f.id === selection.id)
      : undefined;
  const select = useUIStore((s) => s.select);
  const { updateFurniture } = useProjectStore.getState();
  const picked = useUIStore((s) => s.picked);
  if (!item) return null;
  const many = together(room.furniture, item.id, picked).length;
  return (
    <Floating className="no-scrollbar flex max-w-[calc(100vw-1.5rem)] flex-nowrap items-center gap-0.5 overflow-x-auto [&>*]:shrink-0" data-testid="piece-toolbar">
      <span
        className="max-w-[9rem] shrink-0 truncate px-2 text-[12px] font-semibold text-ink"
        title={item.name}
      >
        {many > 1 ? `${many} together` : CATEGORY_META[item.category].label}
      </span>
      <LockPiece locked={!!item.locked} onLock={() => updateFurniture(room.id, item.id, { locked: !item.locked })} />
      <QuickToggles item={item} />
      <PutHereMenu room={room} target={item} />
      <OptionCycler room={room} item={item} />
      <TurnControl room={room} item={item} />
      <SlideAlongWall room={room} item={item} />
      <PutOnMenu room={room} item={item} onPlace={(patch) => updateFurniture(room.id, item.id, patch)} />
      <PieceMoreMenu
        locked={!!item.locked}
        snapping={snapping}
        onTurn={() => updateFurniture(room.id, item.id, turnRound(item))}
        onDuplicate={() => duplicateTogether(room.id, item.id)}
        onSnap={() => updateSettings({ snapping: !snapping })}
      />
      <IconButton
        label={item.locked ? "Unlock to delete" : "Delete (Del)"}
        disabled={item.locked}
        onClick={() => {
          deleteTogether(room.id, item.id);
          select(null);
        }}
        className="text-danger"
      >
        <Trash2 className="h-4 w-4" />
      </IconButton>
      <span className="mx-0.5 h-5 w-px bg-line" />
      {viewMode !== "plan" &&
        viewMode !== "walk" &&
        GIZMOS.map((g) => {
          const Icon = g.icon;
          const active = gizmo === g.id;
          return (
            <Tooltip key={g.id} content={g.hint}>
              <button
                onClick={() => setGizmo(g.id)}
                aria-pressed={active}
                disabled={item.locked}
                className={cx(
                  "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors disabled:opacity-40",
                  active
                    ? "bg-accent-soft text-ink"
                    : "text-ink-soft hover:bg-panel hover:text-ink",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{g.label}</span>
              </button>
            </Tooltip>
          );
        })}
    </Floating>
  );
}

/** Keeps one piece where it is. First on the toolbar, so on a phone it shows without scrolling along. */
function LockPiece({ locked, onLock }: { locked: boolean; onLock: () => void }) {
  return (
    <IconButton label={locked ? "Locked in place: tap to let it move" : "Lock in place"} active={locked} onClick={onLock} data-testid="lock-piece">
      {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
    </IconButton>
  );
}

/** The less used things to do with a piece, with words, so the toolbar keeps only the everyday ones. */
function PieceMoreMenu({ locked, snapping, onTurn, onDuplicate, onSnap }: { locked: boolean; snapping: boolean; onTurn: () => void; onDuplicate: () => void; onSnap: () => void }) {
  const item = "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] text-ink outline-none data-[highlighted]:bg-panel data-[disabled]:cursor-default data-[disabled]:opacity-40";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="More for this piece" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink" data-testid="piece-more">
          <MoreHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">More</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={6} align="end" className="z-50 min-w-[220px] rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Item className={item} disabled={locked} onSelect={onTurn}>
            <ArrowDownUp className="h-4 w-4" />
            <span className="flex-1">Face the other way</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={onDuplicate}>
            <Copy className="h-4 w-4" />
            <span className="flex-1">Duplicate</span>
            <span className="text-[11px] text-muted">Ctrl+D</span>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.CheckboxItem className={item} checked={snapping} onCheckedChange={onSnap} onSelect={(e) => e.preventDefault()}>
            <Magnet className={cx("h-4 w-4", snapping && "text-accent")} />
            <span className="flex-1">Snap to walls and pieces</span>
            <span className="text-[11px] text-muted">{snapping ? "On" : "Off"}</span>
          </DropdownMenu.CheckboxItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Switches that only make sense for some pieces: anything with a screen or a light, doors, recliners. */
function QuickToggles({ item }: { item: FurniturePlacement }) {
  return (
    <>
      <PowerButton item={item} />
      <PictureSize item={item} />
      <PieceToggles item={item} />
    </>
  );
}

/** On or off, for anything with a screen or a light in it that isn't a TV or a light fitting; and a light bar for a monitor without one. */
function PowerButton({ item }: { item: FurniturePlacement }) {
  const room = useActiveRoom()!;
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  const lights = switchedLights(item, room);
  if (lights !== null)
    return (
      <IconButton label={`Turn the room's lights ${lights ? "off" : "on"}`} active={lights} onClick={() => useProjectStore.getState().switchLights(room.id, null, !lights)} data-testid="wall-switch">
        <Lightbulb className={cx("h-4 w-4", lights && "text-accent")} />
      </IconButton>
    );
  const power = item.category === "tv" ? null : powerOf(item);
  if (!power) return null;
  const on = isOn(item);
  const addBar = () => {
    updateFurniture(room.id, item.id, { params: { ...item.params, lightBar: true }, light: item.light ?? newLight({ lightBar: true }) });
    useProjectStore.getState().switchLights(room.id, item.id, true);
  };
  return (
    <>
      <IconButton label={`Turn the ${power.noun} ${on ? "off" : "on"}`} active={on} onClick={() => updateFurniture(room.id, item.id, { params: switched(item, !on) })} data-testid="power">
        <Power className={cx("h-4 w-4", on && "text-accent")} />
      </IconButton>
      {item.category === "monitor" && !item.params.lightBar && item.modelKind !== "manufacturer" && !isViewOnly() && (
        <button type="button" disabled={!!item.locked} onClick={addBar} title="Add a light bar on top of the monitor" data-testid="add-light-bar" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink disabled:opacity-40">
          <LampDesk className="h-4 w-4" /> Light bar
        </button>
      )}
    </>
  );
}

/** A projector's picture: smaller, its size, bigger. */
function PictureSize({ item }: { item: FurniturePlacement }) {
  const room = useActiveRoom()!;
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  const t = projectionOf(room, item);
  if (!t || isViewOnly()) return null;
  const step = (way: 1 | -1) => {
    const to = stepInches(t, way);
    return (
      <IconButton label={way > 0 ? "Bigger picture" : "Smaller picture"} disabled={!!item.locked || to === t.inches} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, pictureInches: to } })} data-testid={way > 0 ? "picture-bigger" : "picture-smaller"}>
        {way > 0 ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
      </IconButton>
    );
  };
  return (
    <span className="inline-flex items-center" role="group" aria-label="Size of the picture">
      {step(-1)}
      <span className="min-w-[2.4rem] text-center text-[12px] font-medium tabular-nums text-ink" title="Corner to corner" data-testid="picture-inches">
        {Math.round(t.inches)}&quot;
      </span>
      {step(1)}
    </span>
  );
}

function LightButton({ item }: { item: FurniturePlacement }) {
  const room = useActiveRoom()!;
  if (!isLight(item)) return null;
  const light = lightOf(item);
  return (
    <IconButton
      label={light.on ? "Turn light off" : "Turn light on"}
      active={light.on}
      onClick={() => useProjectStore.getState().switchLights(room.id, item.id, !light.on)}
    >
      <Lightbulb className={cx("h-4 w-4", light.on && "text-accent")} />
    </IconButton>
  );
}

function PieceToggles({ item }: { item: FurniturePlacement }) {
  const room = useActiveRoom()!;
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  const storageOpen = useUIStore((s) => s.storageOpen);
  const setStorageOpen = useUIStore((s) => s.setStorageOpen);
  if (item.category === "tv") {
    const on = !!item.params.tvOn;
    const wall = item.params.tvMount === "wall";
    const unit = nearestUnit(item, room);
    const media = wall ? null : freeMediaWall(item, room.furniture);
    const panel = wall ? null : freePanel(item, room.furniture);
    const mount = () => {
      if (item.locked) return;
      const plan = wall ? standTv(item, room) : mountTvOnWall(item, room);
      updateFurniture(room.id, item.id, plan.patch);
    };
    return (
      <>
        <IconButton label={on ? "Turn TV off" : "Turn TV on"} active={on} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, tvOn: !on } })}>
          <Power className={cx("h-4 w-4", on && "text-accent")} />
        </IconButton>
        <IconButton
          label={wall ? (unit ? `Stand it on the ${typeName(unit.category)}` : "Take it off the wall") : media ? "Put it in the media wall" : panel ? "Put it on the TV panel" : unit ? `Mount on the wall above the ${typeName(unit.category)}` : "Mount on the nearest wall"}
          active={wall}
          disabled={!!item.locked}
          onClick={mount}
        >
          <MonitorUp className="h-4 w-4" />
        </IconButton>
        {tvOnArm(item) && item.modelKind !== "manufacturer" && (
          <IconButton label={item.params.tvPulled ? "Push the TV back to the wall" : "Pull the TV out"} active={!!item.params.tvPulled} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, tvPulled: !item.params.tvPulled } })} data-testid="tv-pull">
            {item.params.tvPulled ? <FoldHorizontal className="h-4 w-4 rotate-90" /> : <UnfoldHorizontal className="h-4 w-4 rotate-90" />}
          </IconButton>
        )}
      </>
    );
  }
  if (item.category === "tvPanel") {
    const lit = (item.params.panelGlow ?? "off") !== "off";
    return (
      <IconButton label={lit ? "Turn the panel's glow off" : "Turn the panel's glow on"} active={lit} disabled={!!item.locked} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, panelGlow: lit ? "off" : "warm" } })} data-testid="panel-glow">
        <Lightbulb className={cx("h-4 w-4", lit && "text-accent")} />
      </IconButton>
    );
  }
  if (item.category === "staircase" && item.modelKind !== "manufacturer") return <StairRailMenu item={item} onChange={(patch) => updateFurniture(room.id, item.id, patch)} />;
  if (item.category === "sofa" || item.category === "armchair") return <ReclineButton room={room} item={item} />;
  if (storageSpaces(item).length) {
    const open = !!item.params.doorsOpen;
    return (
      <>
        {canOpen(item) && (
          <IconButton label={open ? `Close the ${opens(item)}` : `Open the ${opens(item)}`} active={open} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, doorsOpen: !open } })} data-testid="wardrobe-doors">
            {open ? <DoorOpen className="h-4 w-4" /> : <DoorClosed className="h-4 w-4" />}
          </IconButton>
        )}
        <button
          type="button"
          onClick={() => setStorageOpen(!storageOpen)}
          aria-pressed={storageOpen}
          title={hasTop(item) ? "Choose what's kept in it and on top of it" : "Choose what's kept in it, and label it"}
          className={cx("inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium", storageOpen ? "bg-accent-soft text-ink" : "text-ink-soft hover:bg-panel hover:text-ink")}
          data-testid="whats-inside"
        >
          <PackageOpen className="h-4 w-4" /> {hasTop(item) ? "In & on" : "Inside"}
        </button>
        {/* a dressing table can have lights on its mirror as well as drawers */}
        <LightButton item={item} />
      </>
    );
  }
  return <LightButton item={item} />;
}

/**
 * Recline a sofa or armchair in one tap, footrests out. A piece with no
 * recliner seats set yet gets every seat that can recline (not a chaise end).
 */
function ReclineButton({ room, item }: { room: Room; item: FurniturePlacement }) {
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  const lay = sofaLayout(item);
  const able = lay.seats.map((st, i) => (st.kind === "chaise" ? -1 : i)).filter((i) => i >= 0);
  if (!able.length) return null;
  const has = (item.params.recliners ?? []).length > 0;
  const open = has && !!item.params.reclined;
  const toggle = () => {
    if (item.locked) return;
    updateFurniture(room.id, item.id, { params: { ...item.params, recliners: has ? item.params.recliners : able, reclined: !open } });
  };
  return (
    <IconButton label={open ? "Sit it up" : "Recline"} active={open} disabled={!!item.locked} onClick={toggle} data-testid="recline">
      <Armchair className={cx("h-4 w-4", open && "-rotate-12")} />
    </IconButton>
  );
}

/**
 * A window with curtains or a blind selected: open or close them in one tap,
 * like a light switch. A door (or French or sliding doors): open or shut it.
 */
function WindowTools({ room }: { room: Room }) {
  const selection = useUIStore((s) => s.selection);
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const f = selection?.kind === "feature" ? room.features.find((x) => x.id === selection.id) : undefined;
  if (f && (f.type === "door" || (f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors"))) && !(f.type === "window" && f.dressing && f.dressing.kind !== "none")) {
    return (
      <Floating className="flex items-center gap-0.5" data-testid="door-tools">
        <span className="px-2 text-[12px] font-semibold text-ink">{f.type === "door" ? (f.garage ? "Garage door" : FEATURE_META.door.label) : f.style === "frenchDoors" ? "French doors" : "Sliding doors"}</span>
        <DoorToggle room={room} f={f} />
      </Floating>
    );
  }
  if (!f || (f.type !== "window" && f.type !== "bayWindow")) return null;
  const d = f.dressing;
  const dressed = !!d && d.kind !== "none";
  const closed = dressed && (d.closedPct >= 50 || (!!d.blind && d.blind.kind !== "none" && d.blind.closedPct >= 50));
  const curtains = d?.kind === "curtains" || d?.kind === "sheers";
  const what = !dressed ? "" : curtains ? "curtains" : d.kind === "shutters" ? "shutters" : "blind";
  const toggle = () => {
    if (!d) return;
    const pct = closed ? 0 : 100;
    updateFeature(room.id, f.id, { dressing: { ...d, closedPct: pct, ...(d.blind ? { blind: { ...d.blind, closedPct: pct } } : {}) } });
  };
  return (
    <Floating className="flex items-center gap-0.5" data-testid="window-tools">
      <span className="px-2 text-[12px] font-semibold text-ink">{FEATURE_META[f.type].label}</span>
      {dressed ? (
        <IconButton label={closed ? `Open the ${what}` : `Close the ${what}`} active={closed} onClick={toggle} data-testid="curtains-toggle">
          <Blinds className="h-4 w-4" />
        </IconButton>
      ) : (
        <span className="px-1.5 text-[11.5px] text-muted">No curtains yet</span>
      )}
      {f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors") && <DoorToggle room={room} f={f} />}
    </Floating>
  );
}

/** Open or shut a door in one tap. A door shared with the next room opens on both sides. */
function DoorToggle({ room, f }: { room: Room; f: DoorLike }) {
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const open = isOpen(f);
  const leaves = f.type === "door" ? f.leaves : (f.leaves ?? 2);
  const what = leaves > 1 ? "doors" : "door";
  return (
    <IconButton
      label={open ? `Close the ${what}` : `Open the ${what}`}
      active={open}
      onClick={() => updateFeature(room.id, f.id, { openAngleDeg: open ? 0 : OPEN_VALUE(f) })}
      data-testid="door-toggle"
    >
      {open ? <DoorOpen className="h-4 w-4 text-accent" /> : <DoorClosed className="h-4 w-4" />}
    </IconButton>
  );
}

function BottomBar() {
  const room = useActiveRoom()!;
  const hintDismissed = useUIStore((s) => s.hintDismissed);
  const setHintDismissed = useUIStore((s) => s.setHintDismissed);
  const viewMode = useUIStore((s) => s.viewMode);
  const flatWall = useUIStore((s) => !!s.wallFlat);
  const everything = useWholeOutside(room);
  const floor = useFloorShown(room);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 pr-36">
      {hintDismissed ? <span /> : (
      <Floating className="flex items-start gap-1 py-1 pl-3 pr-1 text-[12px] text-ink-soft" data-testid="hint">
        <span className="min-w-0 py-1">
        {flatWall ? (
          <span>
            <span className="hidden md:inline">Click a piece on the wall, then drag it along the wall · Alt-drag to skip snapping · Esc when done</span>
            <span className="md:hidden">Tap a piece on the wall, then drag it along the wall</span>
          </span>
        ) : isViewOnly() ? (
          <span>
            <span className="hidden md:inline">View only · drag to look round · scroll to zoom · click a light or screen to switch it</span>
            <span className="md:hidden">View only · drag to look round · tap a light or screen to switch it</span>
          </span>
        ) : everything ? (
          <span>
            <span className="hidden md:inline">Drag to orbit · scroll to zoom · click a wall, window, roof, fence, plant or anything else outside to change it</span>
            <span className="md:hidden">Drag to orbit · tap the house, a fence, a plant or anything else outside to change it</span>
          </span>
        ) : floor ? (
          <span>
            <span className="hidden md:inline">You&apos;re in the {room.name} · click anything in any room to change it, then drag it, into another room too</span>
            <span className="md:hidden">You&apos;re in the {room.name} · tap anything in any room to change it, then drag it</span>
          </span>
        ) : viewMode === "plan" ? (
          <span>
            Scroll to zoom · drag to pan · click to select · drag a selected
            piece to move it
          </span>
        ) : (
          <span>
            <span className="hidden md:inline">
              Drag to orbit · right-drag to pan · scroll to zoom · click
              furniture, then drag it to move
            </span>
            <span className="md:hidden">
              Drag to orbit · pinch to zoom · tap furniture, then drag it to
              move
            </span>
          </span>
        )}
        </span>
        <IconButton size="sm" label="Close the tip" onClick={() => setHintDismissed(true)} className="shrink-0">
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </Floating>
      )}
      {!isViewOnly() && <NoticesChip key={room.id} room={room} />}
    </div>
  );
}

function PhotoReference() {
  const room = useActiveRoom()!;
  const activePhotoId = useUIStore((s) => s.activePhotoId);
  const setActivePhoto = useUIStore((s) => s.setActivePhoto);
  const overlay = useUIStore((s) => s.photoOverlay);
  const setOverlay = useUIStore((s) => s.setPhotoOverlay);
  const photo = room.photos.find((p) => p.id === activePhotoId);
  const url = useImageUrl(photo?.imageKey);
  const [minimised, setMinimised] = React.useState(false);
  if (!photo || !url) return null;
  return (
    <>
      {overlay.mode === "overlay" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          style={{ opacity: overlay.opacity }}
        />
      )}
      {minimised ? (
        <div className="absolute bottom-16 right-3">
          <MinimisedChip
            title="Photo"
            icon={<ImageIcon className="h-3.5 w-3.5 text-muted" />}
            onExpand={() => setMinimised(false)}
            onClose={() => setActivePhoto(null)}
            closeLabel="Close photo"
            testId="photo-reference-minimised"
          />
        </div>
      ) : (
      <div className="absolute bottom-16 right-3 w-72 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-line bg-surface shadow-float" data-testid="photo-reference">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <span className="flex-1 truncate text-[12px] font-medium">
            {photo.name}
          </span>
          <button
            onClick={() =>
              setOverlay({
                mode: overlay.mode === "panel" ? "overlay" : "panel",
              })
            }
            className={cx(
              "rounded-md px-2 py-0.5 text-[11px] font-medium",
              overlay.mode === "overlay"
                ? "bg-ink text-canvas"
                : "bg-panel text-ink-soft hover:text-ink",
            )}
          >
            Overlay
          </button>
          <MinimiseButton label="Minimise" onClick={() => setMinimised(true)} />
          <IconButton
            size="sm"
            label="Close photo"
            onClick={() => setActivePhoto(null)}
          >
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={photo.name}
          className="block max-h-56 w-full object-cover"
        />
        {overlay.mode === "overlay" && (
          <div className="px-3 py-2">
            <Slider
              label="Overlay opacity"
              value={overlay.opacity}
              min={0.1}
              max={0.9}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => setOverlay({ opacity: v })}
            />
          </div>
        )}
      </div>
      )}
    </>
  );
}

function EmptyState() {
  const projectName = useProjectStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId)?.name,
  );
  const projects = useProjectStore((s) => s.projects);
  const rooms = useProjectStore((s) => s.rooms);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  // the home view needs a room, so this is the way back to homes that have some
  const others = projects.filter((p) => p.id !== activeProjectId && rooms.some((r) => r.projectId === p.id));
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-10 px-6 py-10 lg:flex-row lg:items-center">
        <div className="max-w-sm">
          <p className="label-caps mb-3">{projectName ?? "New project"}</p>
          <h1 className="font-display text-[34px] font-medium leading-[1.1] tracking-tight text-ink">
            Start with a real room.
          </h1>
          <p className="mt-4 text-[14px] leading-relaxed text-ink-soft">
            Enter the measurements of a room in your home. You&apos;ll get an
            accurate 3D model to add doors, windows, radiators and other fixed
            features to, then walk around it at eye level.
          </p>
          {others.length > 0 && (
            <div className="mt-5" data-testid="other-homes">
              <p className="mb-2 text-[13px] text-ink-soft">Or open a home you already have:</p>
              <div className="flex flex-wrap gap-2">
                {others.map((p) => (
                  <Button key={p.id} onClick={() => openHome(p.id)}>
                    <HouseIcon className="h-3.5 w-3.5" /> {p.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <ul className="mt-6 space-y-2 text-[13px] text-ink-soft">
            <li className="flex gap-2">
              <span className="text-accent">—</span> Every dimension is stored
              in centimetres, exactly as entered.
            </li>
            <li className="flex gap-2">
              <span className="text-accent">—</span> Doors and windows cut real
              openings in the walls.
            </li>
            <li className="flex gap-2">
              <span className="text-accent">—</span> Your work saves
              automatically on this device.
            </li>
          </ul>
        </div>
        <div className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-float">
          <h2 className="mb-5 font-display text-[20px] font-medium">
            Create a room
          </h2>
          <RoomForm />
        </div>
      </div>
    </div>
  );
}
