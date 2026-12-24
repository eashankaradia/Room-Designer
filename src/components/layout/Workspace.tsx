"use client";

import * as React from "react";
import { isViewOnly } from "@/lib/share/viewOnly";
import dynamic from "next/dynamic";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Fence, Check,
  Box as BoxIcon,
  Camera,
  ImagePlus,
  MoreHorizontal,
  Copy,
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
  Trash2,
  Unlock,
  Eye,
  EyeOff,
  Footprints,
  Home,
  Layers2,
  Link2,
  Search,
  Magnet,
  Move,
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
  Shuffle,
  Image as ImageIcon,
  House as HouseIcon,
} from "lucide-react";
import { openHome } from "../home/HomePage";
import { Badge, Button, IconButton, MinimiseButton, MinimisedChip, Slider, Tooltip, cx } from "@/components/ui";
import { showOption } from "@/lib/designs";
import { useDesignLock } from "../household/Whose";
import { HouseView } from "../house/HouseView";
import { freePanel } from "@/lib/furniture/tvPanel";
import { mountTvOnWall, nearestUnit, standTv } from "@/lib/furniture/tvMount";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type ViewMode } from "@/lib/store/uiStore";
import { createFeature, createGlazing, FEATURE_META, GLAZING_META } from "@/lib/defaults";
import { validateFeatures } from "@/lib/geometry/validation";
import { turnRound } from "@/lib/furniture/flip";
import { type FeatureType, type WallId } from "@/lib/types";
import { wallIds, wallName } from "@/lib/geometry/shape";
import { FloorPlan2D } from "../plan/FloorPlan2D";
import { BOUNDARIES, boundaryIn, boundaryOf, isFenceSide, isGarden } from "@/lib/garden/boundaries";
import { GARDEN_BY_KIND, GARDEN_GROUPS, type GardenGroup } from "@/lib/garden/items";
import { openWallFlat } from "../viewport/openWallFlat";
import { useOptionAdder } from "../furniture/OptionsSection";
import { SlideAlongWall } from "../furniture/SlideAlongWall";
import { CommentOnThis, CommentsPanel } from "../share/Comments";
import { MockupButton } from "../mockup/MockupDialog";
import { seatView, viewAspect, wallView } from "@/lib/views";
import { seatsIn } from "@/lib/furniture/people";
import { sofaLayout } from "@/lib/furniture/sofa";
import { SetupSteps, ShapeToolbar } from "../plan/ShapeToolbar";
import { KitchenDialog } from "../furniture/KitchenDialog";
import { RoomForm } from "../room/RoomForm";
import { useImageUrl } from "../reference/ReferencesPanel";
import { FeatureIcon } from "../room/FeatureIcon";
import { FurnitureIcon } from "../furniture/FurnitureIcon";
import { useAddFurniture } from "../furniture/useAddFurniture";
import { PutOnMenu } from "../furniture/PutOn";
import { LightMapLegend, LightSwitches } from "../lighting/LightMap";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  FURNITURE_PRESETS,
  presetsFor,
  type FurniturePreset,
  ARCHITECTURE_PRESETS,
  typeName,
} from "@/lib/furniture/catalog";
import { activeIssues } from "@/lib/geometry/furniture";
import type { GizmoMode } from "@/lib/store/uiStore";
import { PLANT_SPECIES, plantSizeLabel } from "@/lib/furniture/plants";
import { DECOR_BY_KIND, DECOR_GROUPS, type DecorGroup } from "@/lib/furniture/decor";
import { BATHROOM_CATEGORIES, isBathroom } from "@/lib/furniture/bathroom";
import { hasCabinetDoors } from "@/lib/furniture/cabinets";
import { dressingGroups } from "@/lib/furniture/dressing";
import { productMatches } from "@/lib/products/library";
import { OPEN_VALUE, isOpen, type DoorLike } from "@/lib/doorways";
import { placeProduct } from "../products/ProductLibraryPanel";
import { useHousehold } from "../household/Whose";
import { ProductThumb } from "../products/ProductImage";
import { isLight, lightOf } from "@/lib/lighting";
import { lightGroups } from "@/lib/furniture/lights";
import type { FurnitureCategory, FurniturePlacement, Room } from "@/lib/types";
import { LoadingSign } from "../viewport/LoadingSign";
import { SafeBoundary } from "../ui/SafeBoundary";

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

  const designLocked = useDesignLock(room).locked;
  if (!room) return <EmptyState />;

  const away = viewMode === "plan" || viewMode === "house" || onHome;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* The 3D canvas stays mounted (and paused) while the plan or house view is shown, so switching views is instant. */}
      <div
        className={cx("absolute inset-0", away && "invisible")}
        aria-hidden={away}
      >
        <SafeBoundary name="3D view" resetKey={room.id}>
          <Viewport3D room={room} paused={away} />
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
      {kitchenOpen && <KitchenDialog room={room} open={kitchenOpen} onOpenChange={setKitchenOpen} />}
      {/* the show/hide toggle stays in the bottom-right corner either way */}
      {viewMode !== "house" && !shaping && !openingsStep && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-10">
          <Floating>
            <IconButton label={controlsHidden ? "Show buttons" : "Hide buttons (just the room)"} onClick={() => setControlsHidden(!controlsHidden)}>
              {controlsHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </IconButton>
          </Floating>
        </div>
      )}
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
      {viewMode !== "house" && !controlsHidden && !shaping && !openingsStep && (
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
              <FlatWallBar room={room} />
              <WallViewPrompt room={room} />
              {!designLocked && <FurnitureTools />}
              <WindowTools room={room} />
              <CommentOnThis room={room} />
            </div>
          </div>
          <BottomBar />
          <PhotoReference />
          <CommentsPanel room={room} />
          {showLightMap && (
            <div className="pointer-events-none absolute bottom-16 left-3 z-10">
              <LightMapLegend room={room} />
            </div>
          )}
        </>
      )}
    </div>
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
  if (!wall || !wallIds(room).includes(wall)) return null;
  return (
    <Floating className="flex max-w-full items-center gap-1" data-testid="wall-view-prompt" role="group" aria-label="Look at this wall?">
      <span className="min-w-0 truncate px-2 text-[12.5px] text-ink">
        Look straight at the <b className="font-semibold">{wallName(room, wall)}</b>?
      </span>
      <Button size="sm" variant="primary" className="shrink-0" onClick={() => void openWallFlat(room, wall)}>
        View wall
      </Button>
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

function ViewSwitcher() {
  const viewMode = useUIStore((s) => s.viewMode);
  const setViewMode = useUIStore((s) => s.setViewMode);
  return (
    <Floating className="flex shrink-0 items-center gap-0.5" data-testid="view-switcher">
      {VIEWS.map((base) => {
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
        {!viewOnly && <ToolButton label={isGarden(room) ? "Shape the garden" : "Shape the walls"} text="Shape" icon={PenLine} onClick={() => ui.setPlanTool("shape")} />}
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
      const f = createFeature(type, wall, room);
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
  const { add, addGlazing, targetWall, targetName } = useAddFeature();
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
              {door("Back door", () => add("door"))}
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
  const { add, addGlazing, targetName } = useAddFeature();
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

function AddFurnitureMenu() {
  const add = useAddFurniture();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const q = query.trim().toLowerCase();
  const garden = isGarden(useActiveRoom());
  const all = presetsFor(garden);
  const presets = q ? all.filter((p) => q.split(/\s+/).every((w) => `${p.name} ${CATEGORY_META[p.category].label} ${CATEGORY_META[p.category].plural}`.toLowerCase().includes(w))) : all;
  const itemClass = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setQuery("");
      }}
    >
      <DropdownMenu.Trigger asChild>
        <button aria-label="Add furniture or a product" className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:h-10 bg-ink text-[13px] font-medium text-canvas shadow-soft sm:px-3.5 hover:bg-ink-soft">
          <Plus className="h-4 w-4" /> <span className="hidden @min-[346px]:inline">Add</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 max-h-[70vh] w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          <div className="sticky top-0 z-10 -mx-1 -mt-1 bg-surface px-1 pb-1 pt-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                aria-label="Search products and furniture"
                placeholder={garden ? "Search your products and garden things" : "Search your products and furniture"}
                value={query}
                autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches}
                onChange={(e) => setQuery(e.target.value)}
                // keep typing in the box: the menu would otherwise jump to items by letter
                onKeyDown={(e) => {
                  if (e.key !== "Escape" && e.key !== "ArrowDown" && e.key !== "Tab") e.stopPropagation();
                }}
                className="h-8 w-full rounded-lg border border-line bg-panel/50 pl-8 pr-2 text-[12.5px] text-ink outline-none placeholder:text-muted focus:border-accent"
              />
            </div>
          </div>
          {!q && (
            <>
              <DropdownMenu.Item onSelect={() => useUIStore.getState().setProductDialog({ mode: "new" })} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                  <Link2 className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12.5px] font-medium text-ink">Import a product from a link…</span>
              </DropdownMenu.Item>
              {!garden && <DropdownMenu.Item onSelect={() => useUIStore.getState().setKitchenDialog(true)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                  <FurnitureIcon category="kitchenBase" className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12.5px] font-medium text-ink">Fit a kitchen…</span>
              </DropdownMenu.Item>}
            </>
          )}
          <YourProducts query={query} />
          {!q && <p className="px-2 pb-1 pt-2 text-[11px] text-muted">Generic pieces are approximate models. Edit any size after placing.</p>}
          {q && presets.length > 0 && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Generic pieces</DropdownMenu.Label>}
          {garden && !q && <GardenMenu onAdd={add} />}
          {CATEGORY_ORDER.filter((c) => !(garden && !q) && presets.some((p) => p.category === c) && (q || ((!isBathroom(c) || c === "bathroomSink") && (!BEDROOM.includes(c) || c === "bed") && c !== "bookcase" && c !== "cabinet"))).map((c) => !q && c === "dressingRoom" ? (
            <DropdownMenu.Group key={c}>
              <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Dressing room</DropdownMenu.Label>
              <PresetSubmenu label="Furniture, shoes, bags and jewellery" groups={dressingGroups(presets)} onAdd={add} testId="add-dressing-room" note="To stand something on a shelf or table, tap that piece first, then add it." />
            </DropdownMenu.Group>
          ) : !q && c === "shelf" ? <StorageSubmenus key={c} onAdd={add} /> : !q && c === "bed" ? <BedroomSubmenu key={c} onAdd={add} /> : !q && c === "plant" ? <PlantSubmenu key={c} onAdd={add} /> : !q && c === "decoration" ? <DecorSubmenu key={c} onAdd={add} /> : !q && c === "lighting" ? (
            <DropdownMenu.Group key={c}>
              <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Lighting</DropdownMenu.Label>
              <PresetSubmenu label="Lamps, ceiling, wall and picture lights" groups={lightGroups(presets)} onAdd={add} testId="add-lighting" />
            </DropdownMenu.Group>
          ) : !q && c === "bathroomSink" ? <BathroomSubmenu key={c} onAdd={add} /> : (
            <DropdownMenu.Group key={c}>
              {!q && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{CATEGORY_META[c].plural}</DropdownMenu.Label>}
              {presets
                .filter((p) => p.category === c)
                .map((p) => (
                  <DropdownMenu.Item key={p.id} onSelect={() => add(p)} className={itemClass}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                      <FurnitureIcon category={p.category} params={p.params} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{p.name}</span>
                    <span className="text-[11px] tabular-nums text-muted">
                      {p.widthCm}×{p.depthCm}
                    </span>
                  </DropdownMenu.Item>
                ))}
            </DropdownMenu.Group>
          ))}
          {q && (
            <DropdownMenu.Item onSelect={() => useUIStore.getState().setProductDialog({ mode: "new" })} className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 outline-none data-[highlighted]:bg-panel">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                <Link2 className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12.5px] font-medium text-ink">Not here? Import a product from a link…</span>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Submenus open beside the Add menu; on a phone there is no room, so they slide over it instead. */
const subOffset = () => (typeof window !== "undefined" && window.innerWidth < 640 ? -200 : 4);

const BEDROOM: FurnitureCategory[] = ["bed", "bedsideTable", "wardrobe", "chestOfDrawers", "dressingTable"];

/** Wall shelves, bookcases and cabinets: a row for each in the Add menu. */
function StorageSubmenus({ onAdd }: { onAdd: (p: FurniturePreset) => void }) {
  const of = (c: FurnitureCategory) => FURNITURE_PRESETS.filter((p) => p.category === c);
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Shelves and cabinets</DropdownMenu.Label>
      <PresetSubmenu label="Wall shelves" items={of("shelf")} onAdd={onAdd} testId="add-shelves" note="They go up on a wall. To stand something on one, tap the shelf, then add it." />
      <PresetSubmenu label="Bookcases" items={of("bookcase")} onAdd={onAdd} testId="add-bookcases" />
      <PresetSubmenu label="Cabinets" items={of("cabinet")} onAdd={onAdd} testId="add-cabinets" />
    </DropdownMenu.Group>
  );
}

/** Beds, bedside tables, wardrobes, chests and dressing tables: one row in the Add menu opens them, grouped. */
function BedroomSubmenu({ onAdd }: { onAdd: (p: (typeof FURNITURE_PRESETS)[number]) => void }) {
  const extra = new Set(["blanket-box", "dressing-stool"]);
  const items = FURNITURE_PRESETS.filter((p) => BEDROOM.includes(p.category) || extra.has(p.id));
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  const groups: Array<[string, (p: (typeof items)[number]) => boolean]> = [
    ...BEDROOM.map((c) => [CATEGORY_META[c].plural, (p: (typeof items)[number]) => p.category === c && !extra.has(p.id)] as [string, (p: (typeof items)[number]) => boolean]),
    ["Stools and blanket boxes", (p) => extra.has(p.id)],
  ];
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Bedroom</DropdownMenu.Label>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger className={row} data-testid="add-bedroom">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
            <FurnitureIcon category="bed" className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">Beds, wardrobes and drawers</span>
          <span className="text-[11px] tabular-nums text-muted">{items.length}</span>
          <ChevronRight className="h-3.5 w-3.5 text-muted" />
        </DropdownMenu.SubTrigger>
        <DropdownMenu.Portal>
          <DropdownMenu.SubContent sideOffset={subOffset()} collisionPadding={8} className="z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
            {groups.map(([label, test]) => (
              <DropdownMenu.Group key={label}>
                <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{label}</DropdownMenu.Label>
                {items.filter(test).map((p) => (
                  <DropdownMenu.Item key={p.id} onSelect={() => onAdd(p)} className={row}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                      <FurnitureIcon category={p.category} params={p.params} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{p.name}</span>
                    <span className="text-[11px] tabular-nums text-muted">{p.widthCm}×{p.depthCm}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
      </DropdownMenu.Sub>
    </DropdownMenu.Group>
  );
}

/** Sinks, toilets, baths and showers: one row in the Add menu opens them, grouped. */
function BathroomSubmenu({ onAdd }: { onAdd: (p: (typeof FURNITURE_PRESETS)[number]) => void }) {
  const items = FURNITURE_PRESETS.filter((p) => isBathroom(p.category));
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Bathroom</DropdownMenu.Label>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger className={row} data-testid="add-bathroom">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
            <FurnitureIcon category="toilet" className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">Sinks, toilets, baths and showers</span>
          <span className="text-[11px] tabular-nums text-muted">{items.length}</span>
          <ChevronRight className="h-3.5 w-3.5 text-muted" />
        </DropdownMenu.SubTrigger>
        <DropdownMenu.Portal>
          <DropdownMenu.SubContent sideOffset={subOffset()} collisionPadding={8} className="z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
            {BATHROOM_CATEGORIES.map((c) => (
              <DropdownMenu.Group key={c}>
                <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{c === "bathroomSink" ? "Sinks" : CATEGORY_META[c].plural}</DropdownMenu.Label>
                {items.filter((p) => p.category === c).map((p) => (
                  <DropdownMenu.Item key={p.id} onSelect={() => onAdd(p)} className={row}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                      <FurnitureIcon category={p.category} params={p.params} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{p.name}</span>
                    <span className="text-[11px] tabular-nums text-muted">{p.widthCm}×{p.depthCm}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
      </DropdownMenu.Sub>
    </DropdownMenu.Group>
  );
}

/** What you can put in a garden: a row for each kind of thing, which opens its list. */
function GardenMenu({ onAdd }: { onAdd: (p: FurniturePreset) => void }) {
  const all = presetsFor(true);
  const areas = all.filter((p) => p.category === "gardenArea");
  const walls = all.filter((p) => p.category === "gardenWall");
  const people = all.filter((p) => p.category === "person");
  const rest = all.filter((p) => p.category === "cushion" || p.category === "other");
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Garden</DropdownMenu.Label>
      <PresetSubmenu label="Patios, paths and beds" items={areas} onAdd={onAdd} testId="add-garden-areas" />
      <PresetSubmenu label="Walls and fences" items={walls} onAdd={onAdd} testId="add-garden-walls" note="A length of wall or fence to put anywhere. For the edges of the garden, tap a side." />
      {(Object.keys(GARDEN_GROUPS) as GardenGroup[]).map((g) => (
        <PresetSubmenu key={g} label={GARDEN_GROUPS[g]} items={all.filter((p) => p.params.garden && GARDEN_BY_KIND[p.params.garden].group === g)} onAdd={onAdd} testId={`add-garden-${g}`} />
      ))}
      <PresetSubmenu label="Garden lights" items={all.filter((p) => p.category === "lighting")} onAdd={onAdd} testId="add-garden-lights" />
      <PlantSubmenu onAdd={onAdd} title="Plants in pots" />
      <PresetSubmenu label="People" items={people} onAdd={onAdd} testId="add-garden-people" />
      {rest.length > 0 && <PresetSubmenu label="Other" items={rest} onAdd={onAdd} testId="add-garden-other" />}
    </DropdownMenu.Group>
  );
}

/** One row in the Add menu that opens a list of pieces, in one run or under headings. */
function PresetSubmenu({ label, groups, items = groups?.flatMap((g) => g.items) ?? [], onAdd, testId, note }: { label: string; items?: FurniturePreset[]; groups?: Array<{ label: string; items: FurniturePreset[] }>; onAdd: (p: FurniturePreset) => void; testId: string; note?: string }) {
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  const icon = (p: FurniturePreset) => (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
      <FurnitureIcon category={p.category} params={p.params} className="h-3.5 w-3.5" />
    </span>
  );
  return (
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger className={row} data-testid={testId}>
        {icon(items[0])}
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{label}</span>
        <span className="text-[11px] tabular-nums text-muted">{items.length}</span>
        <ChevronRight className="h-3.5 w-3.5 text-muted" />
      </DropdownMenu.SubTrigger>
      <DropdownMenu.Portal>
        <DropdownMenu.SubContent sideOffset={subOffset()} collisionPadding={8} className={cx("z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float", groups ? "w-72" : "w-64")}>
          {note && <p className="px-2 pb-1 pt-1.5 text-[11px] text-muted">{note}</p>}
          {(groups ?? [{ label: "", items }]).map((g) => (
            <DropdownMenu.Group key={g.label}>
              {g.label && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{g.label}</DropdownMenu.Label>}
              {g.items.map((p) => (
                <DropdownMenu.Item key={p.id} onSelect={() => onAdd(p)} className={row}>
                  {icon(p)}
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{p.name}</span>
                  <span className="text-[11px] tabular-nums text-muted">
                    {p.widthCm}×{p.depthCm}
                  </span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          ))}
        </DropdownMenu.SubContent>
      </DropdownMenu.Portal>
    </DropdownMenu.Sub>
  );
}

/** Home items (record player, books, vases...): one row in the Add menu opens them, grouped. */
function DecorSubmenu({ onAdd }: { onAdd: (p: (typeof FURNITURE_PRESETS)[number]) => void }) {
  const groupOf = (p: FurniturePreset) => (p.params.decor ? DECOR_BY_KIND[p.params.decor]?.group : undefined) ?? "decor";
  // shoes, bags and jewellery are in the Dressing room list
  const items = FURNITURE_PRESETS.filter((p) => p.category === "decoration" && groupOf(p) !== "dressing");
  const groups = (Object.keys(DECOR_GROUPS) as DecorGroup[]).filter((g) => items.some((p) => groupOf(p) === g));
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Home items</DropdownMenu.Label>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger className={row} data-testid="add-home-items">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
            <FurnitureIcon category="decoration" params={{ decor: "recordPlayer" }} className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">Choose a home item</span>
          <span className="text-[11px] tabular-nums text-muted">{items.length}</span>
          <ChevronRight className="h-3.5 w-3.5 text-muted" />
        </DropdownMenu.SubTrigger>
        <DropdownMenu.Portal>
          <DropdownMenu.SubContent sideOffset={subOffset()} collisionPadding={8} className="z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
            {groups.map((g) => (
              <DropdownMenu.Group key={g}>
                <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{DECOR_GROUPS[g]}</DropdownMenu.Label>
                {items.filter((p) => groupOf(p) === g).map((p) => (
                  <DropdownMenu.Item key={p.id} onSelect={() => onAdd(p)} className={row}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
                      <FurnitureIcon category={p.category} params={p.params} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{p.name}</span>
                    <span className="text-[11px] tabular-nums text-muted">{p.widthCm}×{p.depthCm}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
      </DropdownMenu.Sub>
    </DropdownMenu.Group>
  );
}

/** Plants are many: one row in the Add menu opens them, grouped by plant. */
function PlantSubmenu({ onAdd, title }: { onAdd: (p: (typeof FURNITURE_PRESETS)[number]) => void; title?: string }) {
  const plants = FURNITURE_PRESETS.filter((p) => p.category === "plant");
  const groups = [...new Set(plants.map((p) => p.params.plantSpecies ?? "generic"))];
  const row = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Group>
      {!title && <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Plants</DropdownMenu.Label>}
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger className={row} data-testid="add-plants">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-panel text-ink-soft">
            <FurnitureIcon category="plant" className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{title ?? "Choose a plant"}</span>
          <span className="text-[11px] tabular-nums text-muted">{plants.length}</span>
          <ChevronRight className="h-3.5 w-3.5 text-muted" />
        </DropdownMenu.SubTrigger>
        <DropdownMenu.Portal>
          <DropdownMenu.SubContent sideOffset={subOffset()} collisionPadding={8} className="z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
            {groups.map((g) => (
              <DropdownMenu.Group key={g}>
                <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">{g === "generic" ? "Simple" : PLANT_SPECIES[g].label}</DropdownMenu.Label>
                {plants.filter((p) => (p.params.plantSpecies ?? "generic") === g).map((p) => (
                  <DropdownMenu.Item key={p.id} onSelect={() => onAdd(p)} className={row}>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{g === "generic" ? p.name : plantSizeLabel(g, p.params.plantSize ?? "medium").replace(/^./, (x) => x.toUpperCase())}</span>
                    <span className="text-[11px] tabular-nums text-muted">{p.heightCm} cm tall</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
      </DropdownMenu.Sub>
    </DropdownMenu.Group>
  );
}

/** Your products in the Add menu: the newest six, or every match while searching. */
function YourProducts({ query }: { query: string }) {
  const products = useProjectStore((s) => s.products);
  const room = useActiveRoom();
  const household = useHousehold();
  if (!products.length || !room) return null;
  const searching = !!query.trim();
  const mine = products.filter((p) => household.show(household.ownerOf(p.id)));
  const shown = searching ? mine.filter((p) => productMatches(p, query)) : mine.slice(0, 6);
  if (!shown.length) return searching ? <p className="px-2 pb-1 pt-2 text-[11.5px] text-muted">None of your products match.</p> : null;
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="label-caps px-2 pb-0.5 pt-2">Your products</DropdownMenu.Label>
      {shown.map((p) => (
        <DropdownMenu.Item
          key={p.id}
          onSelect={() => placeProduct(p, room)}
          className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none data-[highlighted]:bg-panel"
        >
          <ProductThumb product={p} className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] text-ink">{p.name}</span>
            {searching && p.retailer && <span className="block truncate text-[10.5px] text-muted">{p.retailer}</span>}
          </span>
          <span className="text-[11px] tabular-nums text-muted">
            {p.widthCm}×{p.depthCm}
          </span>
        </DropdownMenu.Item>
      ))}
      {!searching && mine.length > shown.length && <p className="px-2 pt-0.5 text-[11px] text-muted">Search to find the other {mine.length - shown.length}.</p>}
    </DropdownMenu.Group>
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
  const { updateFurniture, duplicateFurniture, deleteFurniture } =
    useProjectStore.getState();
  if (!item) return null;
  return (
    <Floating className="no-scrollbar flex max-w-[calc(100vw-1.5rem)] flex-nowrap items-center gap-0.5 overflow-x-auto [&>*]:shrink-0" data-testid="piece-toolbar">
      <span
        className="max-w-[9rem] shrink-0 truncate px-2 text-[12px] font-semibold text-ink"
        title={item.name}
      >
        {CATEGORY_META[item.category].label}
      </span>
      <QuickToggles item={item} />
      <OptionCycler room={room} item={item} />
      <SlideAlongWall room={room} item={item} />
      <PutOnMenu room={room} item={item} onPlace={(patch) => updateFurniture(room.id, item.id, patch)} />
      <PieceMoreMenu
        locked={!!item.locked}
        snapping={snapping}
        onLock={() => updateFurniture(room.id, item.id, { locked: !item.locked })}
        onTurn={() => updateFurniture(room.id, item.id, turnRound(item))}
        onDuplicate={() => {
          const id = duplicateFurniture(room.id, item.id);
          if (id) select({ kind: "furniture", id });
        }}
        onSnap={() => updateSettings({ snapping: !snapping })}
      />
      <IconButton
        label={item.locked ? "Unlock to delete" : "Delete (Del)"}
        disabled={item.locked}
        onClick={() => {
          deleteFurniture(room.id, item.id);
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

/** The less used things to do with a piece, with words, so the toolbar keeps only the everyday ones. */
function PieceMoreMenu({ locked, snapping, onLock, onTurn, onDuplicate, onSnap }: { locked: boolean; snapping: boolean; onLock: () => void; onTurn: () => void; onDuplicate: () => void; onSnap: () => void }) {
  const item = "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] text-ink outline-none data-[highlighted]:bg-panel data-[disabled]:cursor-default data-[disabled]:opacity-40";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="More for this piece" className={cx("inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium hover:bg-panel hover:text-ink", locked ? "text-accent" : "text-ink-soft")} data-testid="piece-more">
          {locked ? <Lock className="h-4 w-4" /> : <MoreHorizontal className="h-4 w-4" />}
          <span className="hidden sm:inline">More</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={6} align="end" className="z-50 min-w-[220px] rounded-xl border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Item className={item} onSelect={onLock}>
            {locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span className="flex-1">{locked ? "Let it move again" : "Keep it in place"}</span>
          </DropdownMenu.Item>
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

/** Switches that only make sense for some pieces: lights and TVs. */
function QuickToggles({ item }: { item: FurniturePlacement }) {
  const room = useActiveRoom()!;
  const updateFurniture = useProjectStore((s) => s.updateFurniture);
  if (item.category === "tv") {
    const on = !!item.params.tvOn;
    const wall = item.params.tvMount === "wall";
    const unit = nearestUnit(item, room);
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
          label={wall ? (unit ? `Stand it on the ${typeName(unit.category)}` : "Take it off the wall") : panel ? "Put it on the TV panel" : unit ? `Mount on the wall above the ${typeName(unit.category)}` : "Mount on the nearest wall"}
          active={wall}
          disabled={!!item.locked}
          onClick={mount}
        >
          <MonitorUp className="h-4 w-4" />
        </IconButton>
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
  if (item.category === "sofa" || item.category === "armchair") return <ReclineButton room={room} item={item} />;
  if ((item.category === "wardrobe" && item.params.wardrobeDoors !== "open") || (item.category === "cabinet" && item.modelKind !== "manufacturer" && hasCabinetDoors(item))) {
    const open = !!item.params.doorsOpen;
    return (
      <IconButton label={open ? "Close the doors" : "Open the doors"} active={open} onClick={() => updateFurniture(room.id, item.id, { params: { ...item.params, doorsOpen: !open } })} data-testid="wardrobe-doors">
        {open ? <DoorOpen className="h-4 w-4" /> : <DoorClosed className="h-4 w-4" />}
      </IconButton>
    );
  }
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
        <span className="px-2 text-[12px] font-semibold text-ink">{f.type === "door" ? FEATURE_META.door.label : f.style === "frenchDoors" ? "French doors" : "Sliding doors"}</span>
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
  const select = useUIStore((s) => s.select);
  const warnings = React.useMemo(() => validateFeatures(room), [room]);
  const errorCount = new Set(
    warnings.filter((w) => w.severity === "error").map((w) => w.featureId),
  ).size;
  const layout = React.useMemo(
    () => activeIssues(room).filter((i) => i.severity !== "info"),
    [room],
  );
  const warnCount =
    new Set(warnings.map((w) => w.featureId)).size + layout.length;
  const layoutErrors = layout.filter((i) => i.severity === "error").length;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 pr-16">
      {hintDismissed ? <span /> : (
      <Floating className="flex items-start gap-1 py-1 pl-3 pr-1 text-[12px] text-ink-soft" data-testid="hint">
        <span className="min-w-0 py-1">
        {viewMode === "walk" ? (
          <span>
            <b className="font-semibold text-ink">Drag</b> to look ·{" "}
            <b className="font-semibold text-ink">W A S D</b> or arrows to walk
            · <b className="font-semibold text-ink">Shift</b> to hurry
          </span>
        ) : flatWall ? (
          <span>
            <span className="hidden md:inline">Click a piece on the wall, then drag it along the wall · Alt-drag to skip snapping · Esc when done</span>
            <span className="md:hidden">Tap a piece on the wall, then drag it along the wall</span>
          </span>
        ) : isViewOnly() ? (
          <span>
            <span className="hidden md:inline">View only · drag to look round · scroll to zoom · the bulb switches lights and curtains</span>
            <span className="md:hidden">View only · drag to look round · pinch to zoom</span>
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
      {warnCount > 0 && !isViewOnly() && (
        <button
          onClick={() => select({ kind: "room" })}
          className="pointer-events-auto flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface/92 px-3 py-2 text-[12px] shadow-soft backdrop-blur hover:border-line-strong"
        >
          <Badge tone={errorCount || layoutErrors ? "danger" : "warn"}>
            {warnCount}
          </Badge>
          {warnCount === 1 ? "thing needs a look" : "things need a look"}
        </button>
      )}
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
