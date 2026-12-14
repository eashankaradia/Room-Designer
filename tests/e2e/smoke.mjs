// Browser smoke test: drives the real app in headless Chrome (WebGL via SwiftShader).
// Usage: node tests/e2e/smoke.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results";
fs.mkdirSync(out, { recursive: true });

const executablePath = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const browser = await chromium.launch({
  executablePath,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
const errors = [];
let step = "start";
page.on("console", (m) => m.type() === "error" && errors.push(`[${step}] ${m.text()}`));
page.on("pageerror", (e) => errors.push(`[${step}] ${String(e)}`));

const shot = async (name) => {
  step = name;
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("screenshot", name);
};
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await shot("01-empty-state");

// Create the 500 x 320 x 240 room from the brief
await page.getByLabel("Room name").fill("Living room");
await page.locator("#room-lengthCm").fill("500");
await page.locator("#room-widthCm").fill("320");
await page.locator("#room-ceilingHeightCm").fill("240");
await page.getByRole("button", { name: "Create room" }).click();
// structure first: walls, then doors and windows, then furniture
await page.getByTestId("setup-steps").waitFor();
await page.getByTestId("shape-handles").waitFor();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByTestId("openings-bar").waitFor();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await shot("02-room-dollhouse");

const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
check(stored.lengthCm === 500 && stored.widthCm === 320 && stored.ceilingHeightCm === 240, "room saved with exact dimensions 500 x 320 x 240 cm");

// Add architecture via the toolbar menu: a door, a window, a radiator on the north wall
const addVia = async (label) => {
  await page.getByRole("button", { name: "Add architecture" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${label}`) }).click();
  await page.waitForTimeout(300);
};
await addVia("Window");
// move the window to the north wall centre and set exact numbers
await page.getByLabel("Width", { exact: true }).fill("150");
await page.getByLabel("Width", { exact: true }).press("Enter");
await page.getByRole("button", { name: "Centre on wall" }).click();

await addVia("Radiator");
await page.getByRole("button", { name: "Centre on wall" }).click();

// door on the south wall: select the south wall from the room inspector, add a door there
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^south/i }).first().click();
await page.getByRole("button", { name: "Door", exact: true }).click();
await page.getByLabel("From left corner").fill("40");
await page.getByLabel("From left corner").press("Enter");

// chimney breast on the east wall, bay window on the west wall, socket on the north wall
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^east/i }).first().click();
await page.getByRole("button", { name: "Chimney breast", exact: true }).click();
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^west/i }).first().click();
await page.getByRole("button", { name: "Bay window", exact: true }).click();
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^north/i }).first().click();
await page.getByRole("button", { name: "Socket / switch", exact: true }).click();
await page.getByLabel("From left corner").fill("30");
await page.getByLabel("From left corner").press("Enter");
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^north/i }).first().click();
await page.getByRole("button", { name: "Alcove / recess", exact: true }).click();
await page.getByLabel("From left corner").fill("380");
await page.getByLabel("From left corner").press("Enter");

const room = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const win = room.features.find((f) => f.type === "window");
check(win.widthCm === 150 && win.offsetCm === 175, "window is 150 cm wide, centred 175 cm from the left corner of a 500 cm wall");
const door = room.features.find((f) => f.type === "door");
check(door.wall === "south" && door.offsetCm === 40, "door placed on the south wall 40 cm from the corner");
check(room.features.length === 7, "seven features saved");
check(room.lengthCm === 500 && room.widthCm === 320, "room dimensions unchanged after adding features");

await page.keyboard.press("Escape");
await page.getByRole("button", { name: /Dollhouse/ }).click();
await shot("03-dollhouse-with-features");

await page.getByRole("button", { name: /^3D/ }).click();
await shot("04-orbit");

await page.getByRole("button", { name: /^Top/ }).click();
await shot("05-top");

await page.getByRole("button", { name: /^Plan/ }).click();
await shot("06-plan");
// select the window in the plan via the inspector list to show chain dimensions
await page.getByRole("button", { name: /Window 1/ }).click();
await shot("07-plan-window-selected");

await page.getByRole("button", { name: /^Walk/ }).click();
await page.waitForTimeout(800);
// walk forward a little and look around
const canvas = page.locator("canvas");
const box = await canvas.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 - 260, box.y + box.height / 2, { steps: 10 });
await page.mouse.up();
await shot("08-walk");

await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 780, box.y + box.height / 2 + 30, { steps: 10 });
await page.mouse.up();
await shot("09-walk-towards-bay");

// orthographic toggle
await page.getByRole("button", { name: /^3D/ }).click();
check((await page.getByRole("main").getByRole("button", { name: "Perspective" }).count()) === 0, "view options are off the view (in Settings)");
await page.getByRole("complementary", { name: "Navigation" }).getByRole("button", { name: "Settings" }).click();
await page.getByTestId("view-settings").getByRole("radio", { name: "Orthographic" }).click();
await shot("10-orthographic");
await page.getByTestId("view-settings").getByRole("radio", { name: "Perspective" }).click();

// undo / redo: change the window width, undo it, redo it
const win1 = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].features.find((f) => f.type === "window").widthCm);
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /Window 1/ }).click();
await page.getByLabel("Width", { exact: true }).fill("160");
await page.getByLabel("Width", { exact: true }).press("Enter");
check((await win1()) === 160, "window width edited to 160 cm");
await page.keyboard.press("Control+z");
await page.waitForTimeout(300);
check((await win1()) === 150, "undo restores 150 cm");
await page.keyboard.press("Control+Shift+z");
await page.waitForTimeout(300);
check((await win1()) === 160, "redo re-applies 160 cm");
const afterRedo = 7;

// ---------------------------------------------------------------- Phase 2: furniture
const furn = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const field = (label) => page.getByLabel(new RegExp(`^${label.replace(/[()]/g, "\\$&")}`));
const setField = async (label, v) => {
  await field(label).fill(String(v));
  await field(label).press("Enter");
  await page.waitForTimeout(150);
};
const addFurniture = async (name) => {
  await page.getByRole("button", { name: "Add furniture" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${name}`) }).click();
  await page.waitForTimeout(300);
};
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /Dollhouse/ }).click();
await addFurniture("Three-seater sofa");
let items = await furn();
check(items.length === 1 && items[0].widthCm === 210 && items[0].depthCm === 95 && items[0].heightCm === 85, "sofa placed at 210 x 95 x 85 cm");
check(await page.getByText("Approximate model.").isVisible(), "inspector labels the sofa as an approximate model");
await setField("Width", 220);
check((await furn())[0].widthCm === 220, "sofa width edited to 220 cm");
await page.keyboard.press("Control+z");
await page.waitForTimeout(300);
check((await furn())[0].widthCm === 210, "undo restores the sofa to 210 cm");
await page.getByRole("button", { name: "Against the south wall" }).click();
await page.waitForTimeout(200);
items = await furn();
check(Math.abs(items[0].zCm - (320 - 47.5)) < 0.01 && items[0].rotationDeg === 180, "against the chosen (south) wall: back on that wall, facing into the room");
await page.getByRole("button", { name: "Against the west wall" }).click();
await page.waitForTimeout(200);
items = await furn();
check(Math.abs(items[0].xCm - 47.5) < 0.01 && items[0].rotationDeg === 270, "against the west wall when picked");
await setField("X (from west wall)", 250);
await setField("Z (from north wall)", 260);
await setField("Rotation", 180);
items = await furn();
check(items[0].xCm === 250 && items[0].zCm === 260 && items[0].rotationDeg === 180, "sofa moved to 250, 260 facing north via numeric fields");

// keyboard nudge and rotate
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^Three-seater sofa/ }).click();
await page.keyboard.press("ArrowRight");
await page.keyboard.press("Shift+ArrowUp");
items = await furn();
check(items[0].xCm === 251 && items[0].zCm === 250, "arrow keys nudge 1 cm and Shift+arrow 10 cm");
await page.keyboard.press("r");
check((await furn())[0].rotationDeg === 270, "R rotates the piece 90 degrees");
await page.keyboard.press("Shift+r");

await addFurniture("Rectangular coffee table");
await setField("X (from west wall)", 251);
await setField("Z (from north wall)", 230);
const overlapMsg = page.getByText(/overlap/).first();
check(await overlapMsg.isVisible(), "overlapping coffee table shows a collision warning");
check((await furn()).find((f) => f.category === "coffeeTable").zCm === 230, "warning does not move the piece");
await setField("Z (from north wall)", 150);
await shot("14-furniture-3d-selected");

// duplicate, delete, lock
await page.keyboard.press("Control+d");
await page.waitForTimeout(200);
check((await furn()).length === 3, "Ctrl+D duplicates the selected piece");
await page.keyboard.press("Delete");
await page.waitForTimeout(200);
check((await furn()).length === 2, "Delete removes the duplicate");
// the on-screen toolbar (over the viewport) has lock, duplicate and delete
const toolbar = page.getByRole("main");
await page.getByRole("button", { name: /^Three-seater sofa/ }).click();
await toolbar.getByRole("button", { name: "Duplicate (Ctrl+D)" }).click();
await page.waitForTimeout(200);
check((await furn()).length === 3, "on-screen Duplicate adds a copy");
await toolbar.getByRole("button", { name: "Delete (Del)" }).click();
await page.waitForTimeout(200);
check((await furn()).length === 2, "on-screen Delete removes it without opening settings");
await page.getByRole("button", { name: /^Three-seater sofa/ }).click();
await toolbar.getByRole("button", { name: "Lock in position" }).click();
await page.keyboard.press("Delete");
await page.waitForTimeout(200);
check((await furn()).length === 2 && (await furn())[0].locked, "a locked piece is not deleted");
await toolbar.getByRole("button", { name: "Unlock", exact: true }).click();

// gizmo modes render
await page.getByRole("button", { name: "Rotate", exact: true }).click();
await shot("15-furniture-rotate-gizmo");
await page.getByRole("button", { name: "Move", exact: true }).click();

// 2D plan: furniture drawn, drag a piece with snapping, single undo
await page.getByRole("button", { name: /^Plan/ }).click();
await page.waitForTimeout(600);
const tableId = (await furn()).find((f) => f.category === "coffeeTable").id;
const toScreen = (x, z) =>
  page.evaluate(([x, z]) => {
    const svg = document.querySelector('[data-testid="floor-plan"]');
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = z;
    const p = pt.matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, [x, z]);
check((await page.locator('[data-select^="furniture:"]').count()) === 2, "plan draws both pieces");
const t0 = (await furn()).find((f) => f.id === tableId);
const from = await toScreen(t0.xCm, t0.zCm);
const to = await toScreen(t0.xCm - 120, t0.zCm + 3);
await page.mouse.move(from.x, from.y);
await page.mouse.down();
await page.mouse.move(to.x, to.y, { steps: 12 });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/16-plan-dragging.png` });
await page.mouse.up();
await page.waitForTimeout(300);
const t1 = (await furn()).find((f) => f.id === tableId);
check(Math.abs(t1.xCm - (t0.xCm - 120)) < 10 && t1.xCm !== t0.xCm, `plan drag moved the table from x=${t0.xCm} to x=${t1.xCm}`);
await page.keyboard.press("Control+z");
await page.waitForTimeout(300);
const t2 = (await furn()).find((f) => f.id === tableId);
check(t2.xCm === t0.xCm && t2.zCm === t0.zCm, "one undo puts the dragged table back");
await shot("17-plan-furniture");
// room dimensions never change
const r2 = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
check(r2.lengthCm === 500 && r2.widthCm === 320 && r2.features.length === 7, "room and architecture unchanged by furniture work");

// 3D: drag the selected table across the floor in the top view, then undo in one step
await page.getByRole("button", { name: /^Top/ }).click();
await page.getByRole("button", { name: /^Move/ }).click().catch(() => {});
await page.waitForTimeout(1200);
{
  const before = (await furn()).find((f) => f.id === tableId);
  const box = await page.locator("canvas").boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx + 3, cy - 12);
  await page.mouse.down();
  await page.mouse.move(cx + 3 - 90, cy - 12, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = (await furn()).find((f) => f.id === tableId);
  check(after.xCm < before.xCm - 20 && Math.abs(after.zCm - before.zCm) < 10, `3D drag moved the table from x=${before.xCm} to x=${after.xCm}`);
  await shot("18-top-after-3d-drag");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  const undone = (await furn()).find((f) => f.id === tableId);
  check(undone.xCm === before.xCm && undone.zCm === before.zCm, "one undo reverses the 3D drag");
}
await page.getByRole("button", { name: /Dollhouse/ }).click();
await page.getByRole("button", { name: /^Move/ }).click();
await shot("19-move-gizmo");

// reload keeps the room
await page.getByRole("button", { name: /Dollhouse/ }).click();
await page.reload();
await page.locator("canvas").waitFor();
const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
check(reloaded.features.length === afterRedo && reloaded.furniture.length === 2, "work (architecture and furniture) survives a reload");
await shot("11-after-reload");

// Materials panel
const nav = page.getByRole("complementary", { name: "Navigation" });
const roomNow = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
await nav.getByRole("button", { name: "Materials & Finishes" }).click();
await page.getByRole("button", { name: /Herringbone oak/ }).click();
await page.getByRole("radiogroup", { name: "Finish type" }).first().getByRole("radio", { name: "Wallpaper" }).click();
await page.waitForTimeout(300);
const papered = await roomNow();
check(papered.floorMaterial.includes("herringbone"), "herringbone floor applied");
check(papered.wallFinish.kind === "wallpaper", "walls switched to wallpaper");
check(papered.lengthCm === 500 && papered.widthCm === 320, "finishes never change the room's dimensions");
await page.getByRole("button", { name: /Dollhouse/ }).click();
await shot("12-herringbone-wallpaper");

// Lighting presets
await nav.getByRole("button", { name: "Lighting" }).click();
await page.getByRole("radio", { name: /Warm evening/ }).click();
await page.waitForTimeout(300);
check((await roomNow()).lighting.preset === "warmEvening", "warm evening lighting preset applied");
await shot("12b-warm-evening");

// Compass, light switches and the light map
await page.getByLabel(/^It faces/).fill("30");
await page.getByLabel(/^It faces/).press("Enter");
await page.waitForTimeout(200);
let lit = await roomNow();
check(lit.compass && lit.compass.bearingDeg === 30, "the room's compass bearing is saved");
await page.getByRole("radiogroup", { name: "Season" }).getByRole("radio", { name: "Winter" }).click();
await page.waitForTimeout(200);
lit = await roomNow();
check(lit.lighting.sunTime && lit.lighting.sunTime.season === "winter" && lit.lighting.sunElevationDeg < 20, "picking winter moves the sun low in the sky");
await shot("12b2-winter-afternoon");
await page.getByRole("radio", { name: /Warm evening/ }).click();
await page.getByRole("button", { name: "Ceiling light", exact: true }).first().click();
await page.waitForTimeout(300);
await page.keyboard.press("Escape");
await page.getByRole("main").getByRole("button", { name: "Lights and curtains" }).click();
const switches = page.getByRole("dialog", { name: "Lights and curtains" });
await switches.getByRole("button", { name: "All off" }).click();
await page.waitForTimeout(200);
lit = await roomNow();
check(lit.furniture.filter((f) => f.category === "lighting").every((f) => f.light && !f.light.on), "all off switches every light off");
await switches.getByRole("switch", { name: /^Ceiling light/ }).click();
await page.waitForTimeout(200);
lit = await roomNow();
check(lit.furniture.find((f) => f.category === "lighting" && f.params.lamp === "ceiling").light.on && lit.lighting.fixtures > 0, "one light switched back on from the on-screen switches");
await switches.getByRole("switch", { name: /^Light map/ }).click();
await page.getByTestId("light-map-legend").waitFor();
check(/\d+ lx/.test(await page.getByTestId("light-map-legend").innerText()), "the light map shows lux figures");
await page.keyboard.press("Escape");
await page.mouse.click(5, 500);
await shot("12c-light-map-3d");
await page.keyboard.press("5");
await page.getByTestId("light-map-plan").waitFor();
await shot("12d-light-map-plan");
await page.getByTestId("light-map-legend").getByRole("button", { name: "Hide light map" }).click();
await page.keyboard.press("2");
// take the test light out again so the furniture counts below stay as they were
await page.getByTestId("light-list").getByText("Ceiling light", { exact: true }).click();
await page.getByRole("main").getByRole("button", { name: "Delete (Del)" }).click();
await page.waitForTimeout(200);
check(!(await roomNow()).furniture.some((f) => f.category === "lighting"), "test light removed");

// Saved view and high-quality render
await nav.getByRole("button", { name: "Settings" }).click();
await page.getByTestId("view-settings").getByRole("button", { name: "Saved views" }).click();
await page.getByRole("menuitem", { name: "Save this view" }).click();
await page.waitForTimeout(300);
check((await roomNow()).views.length === 1, "camera view saved with the room");
await page.getByTestId("view-settings").getByRole("button", { name: "Render", exact: true }).click();
await page.getByRole("dialog").getByRole("button", { name: "Render", exact: true }).click();
await page.getByRole("img", { name: "Rendered view of the room" }).waitFor({ timeout: 180000 });
check(true, "high-quality render produced an image");
await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).first().click();

// Owned pieces, options to compare, and room designs
await page.keyboard.press("2");
const pick = async (name) => {
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name }).first().click();
};
await pick(/^Three-seater sofa/);
check((await furn()).every((f) => f.owned === true), "pieces added to the starter room count as owned");
check(await page.getByRole("switch", { name: /^I already own this/ }).isDisabled(), "the owned switch is fixed on in the starter room");
await pick(/^Rectangular coffee table/);
await page.getByRole("combobox", { name: "Add an option" }).click();
await page.getByRole("option", { name: /^Round coffee table/ }).click();
await page.waitForTimeout(300);
let table = (await furn()).find((f) => f.category === "coffeeTable");
check(table.options.length === 2 && table.name === "Round coffee table", "round table added as a second option in the same spot");
await page.getByRole("main").getByRole("button", { name: "Next option" }).click();
await page.waitForTimeout(200);
table = (await furn()).find((f) => f.category === "coffeeTable");
check(table.name === "Rectangular coffee table" && table.optionIndex === 0, "toolbar arrows cycle back to the first option");
await shot("20-options");

const nav2 = page.getByRole("complementary", { name: "Navigation" });
await nav2.getByRole("button", { name: "Room Designs" }).click();
await page.getByRole("button", { name: "From starter" }).click();
await page.waitForTimeout(300);
let r5 = await roomNow();
check(r5.designs.length === 2 && r5.furniture.length === 2 && r5.furniture.every((f) => f.owned), "a design from the starter room starts with what you own");
check(r5.lengthCm === 500 && r5.features.length === afterRedo, "designs share the room's dimensions and architecture");
// a new piece in this design isn't owned until ticked; ticking it puts it in the starter too
await nav2.getByRole("button", { name: "Furniture & products" }).click();
await page.getByRole("combobox", { name: "Furniture type" }).click();
await page.getByRole("option", { name: /^Armchairs/ }).click();
check((await page.getByRole("button", { name: /^Add / }).count()) >= 1 && (await page.getByRole("button", { name: "Add Three-seater sofa" }).count()) === 0, "the furniture type dropdown filters the library");
await page.getByRole("button", { name: "Add Armchair" }).first().click();
await page.waitForTimeout(300);
r5 = await roomNow();
check(r5.furniture.length === 3 && !r5.furniture.find((f) => f.category === "armchair").owned, "a piece added to another design is new, not owned");
await page.getByRole("switch", { name: /^I already own this/ }).click();
await page.waitForTimeout(200);
r5 = await roomNow();
check(r5.designs.find((d) => d.isBase).furniture.some((f) => f.category === "armchair" && f.owned), "ticking owned in another design adds the piece to the starter room");
await nav2.getByRole("button", { name: "Room Designs" }).click();
await page.getByRole("button", { name: "Add a description" }).nth(1).click();
await page.getByLabel("Design description").fill("Armchair by the window");
await page.getByLabel("Design description").blur();
r5 = await roomNow();
check(r5.designs[1].description === "Armchair by the window", "a room design can have a description");
await shot("21-new-design");
await page.getByRole("button", { name: "Switch design" }).click();
await page.getByRole("menuitem", { name: /Starter room/ }).click();
await page.waitForTimeout(300);
r5 = await roomNow();
check(r5.furniture.length === 3, "switching back shows the starter room, now with the armchair you own");

// Home page
await nav2.getByRole("button", { name: "Home", exact: true }).click();
await page.getByTestId("home-page").waitFor();
check((await page.getByTestId("home-room").count()) === 1, "the home page lists the room");
await shot("24-home-page");
await page.getByTestId("home-room").click();
check((await page.getByTestId("home-page").count()) === 0, "opening a room from the home page goes to the editor");

// Whole-house view
await page.getByRole("button", { name: /^House/ }).first().click();
await page.locator('[data-testid="house-plan"]').waitFor();
check((await page.locator("[data-room]").count()) === 1, "house plan shows the room");
await shot("22-house-plan");
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await page.locator('[data-testid="house-canvas"] canvas').waitFor();
await shot("23-house-3d");
await page.getByRole("radio", { name: "House plan" }).click();
await page.keyboard.press("2");

// Mobile layout
await page.setViewportSize({ width: 390, height: 844 });
await shot("13-mobile");

const relevant = errors.filter((e) => !/GPU stall|WebGL|swiftshader|Automatic fallback/i.test(e));
console.log("console errors:", relevant.length ? relevant : "none");
await browser.close();
if (relevant.length) process.exit(1);
