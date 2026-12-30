import { useProjectStore } from "../store/projectStore";
import { useWalkStore } from "../store/walkStore";
import { useUIStore } from "../store/uiStore";
import { sceneHandles } from "@/components/viewport/Viewport3D";
import { useViewProgress } from "@/components/viewport/progress";
import type { LightingPresetId } from "../types";
import { LIGHTING_PRESETS } from "../lighting";
import { TEST_ROOMS, testHome, testView } from "./rooms";

declare global {
  interface Window {
    /** What the picture on screen took to draw, for tests/e2e/test-room.mjs. */
    showTestRoom?: (p: Picture) => void;
    testRoomStats?: () => { ready: boolean; triangles: number; calls: number; textures: number; geometries: number };
  }
}

function countForTests() {
  window.testRoomStats = () => {
    const gl = sceneHandles.gl;
    if (!gl || !sceneHandles.scene || !sceneHandles.camera) return { ready: false, triangles: 0, calls: 0, textures: 0, geometries: 0 };
    const auto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.render(sceneHandles.scene, sceneHandles.camera);
    gl.shadowMap.autoUpdate = auto;
    const drawn = { triangles: gl.info.render.triangles, calls: gl.info.render.calls };
    return { ready: useViewProgress.getState().stage === "ready", ...drawn, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries };
  };
}

interface Picture {
  room?: string | null;
  light?: string | null;
  view?: string | null;
  realistic?: boolean;
}

/** Fills the app with the test home, looking at one room of it. */
function show(p: Picture) {
  const def = TEST_ROOMS.find((r) => r.id === p.room) ?? TEST_ROOMS[0];
  const light = p.light && p.light in LIGHTING_PRESETS ? (p.light as LightingPresetId) : "daylight";
  const { project, rooms } = testHome(light);
  useProjectStore.setState({ projects: [project], rooms, activeProjectId: project.id, activeRoomId: `test-${def.id}`, products: [], schemes: [], inspiration: [] });
  useProjectStore.temporal.getState().clear();
  const ui = useUIStore.getState();
  ui.setPage("editor");
  useWalkStore.getState().setSideVision("folded");
  ui.updateSettings({ realisticLighting: !!p.realistic });
  if (p.view === "normal" || p.view === "close" || p.view === "detail") ui.goToView(testView(def, p.view));
}

/** ?room=living&light=warmEvening&view=close&realistic=1 opens one picture; window.showTestRoom does the same without reloading. */
export function openTestRoom() {
  const q = new URLSearchParams(window.location.search);
  countForTests();
  window.showTestRoom = show;
  show({ room: q.get("room"), light: q.get("light"), view: q.get("view"), realistic: q.get("realistic") === "1" });
}
