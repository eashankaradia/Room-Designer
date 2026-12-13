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
await page.getByRole("button", { name: "Perspective" }).click();
await shot("10-orthographic");
await page.getByRole("button", { name: "Orthographic" }).click();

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

// reload keeps the room
await page.reload();
await page.locator("canvas").waitFor();
const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
check(reloaded.features.length === afterRedo, "work survives a reload");
await shot("11-after-reload");

// Materials panel
await page.getByRole("button", { name: "Materials & Finishes" }).click();
await page.getByRole("button", { name: /Herringbone oak/ }).click();
await page.getByRole("button", { name: /Dollhouse/ }).click();
await shot("12-herringbone");

// Mobile layout
await page.setViewportSize({ width: 390, height: 844 });
await shot("13-mobile");

const relevant = errors.filter((e) => !/GPU stall|WebGL|swiftshader|Automatic fallback/i.test(e));
console.log("console errors:", relevant.length ? relevant : "none");
await browser.close();
if (relevant.length) process.exit(1);
