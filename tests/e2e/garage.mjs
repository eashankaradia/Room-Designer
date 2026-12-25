// A garage: its things come first in the Add menu; wall units are built section by section, racking
// gets bays, shelves and wire decks, a workbench gets drawers, a tool board and wheels, a ceiling
// rack stays on the ceiling, and a box added with a rack selected stands on one of its shelves.
// Then a whole garage is photographed in 3D and on the plan.
// Usage: node tests/e2e/garage.mjs [baseUrl]   (PHONE=1 for a phone's size)
import { chromium } from "playwright-core";
import { addBySearch, openAddSection, openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const tag = phone ? "-phone" : "";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1) });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const last = async () => (await furniture()).at(-1);
const pause = () => page.waitForTimeout(350);
// on a phone the piece's panel is a drawer, opened and closed from the top bar
let shown = !phone;
const panel = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 500);
  shown = open;
  await page.waitForTimeout(400);
};
const details = async () => {
  await panel(true);
  await openPieceDetails(page);
};
const add = async (name) => {
  await panel(false);
  await addBySearch(page, name);
  await pause();
};
const pick = async (label, option) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await pause();
};
const tap = async (name, times = 1) => {
  for (let i = 0; i < times; i++) await page.getByRole("button", { name, exact: true }).click();
  await pause();
};
const flip = async (name) => {
  await page.getByRole("switch", { name }).click();
  await pause();
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Garage");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  Object.assign(raw.state.rooms[0], { lengthCm: 620, widthCm: 560, ceilingHeightCm: 260, features: [] });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

const section = await openAddSection(page, "add-garage");
const offered = await section.getByRole("menuitem").count();
check(offered >= 75, `the garage section offers ${offered} pieces`);
await page.screenshot({ path: `${shots}/garage-menu${tag}.png` });
await section.getByRole("menuitem", { name: /^Garage wall units, three sections/ }).click();
await details();

const three = await last();
await pick("Section 3", "Tool board");
await page.getByRole("button", { name: "Add a section" }).click();
await pause();
let p = await last();
check(p.params.bays.join() === "tall,drawers,tools,cupboards" && p.widthCm === 360, `a section is changed and another added, and the units grow by one section (${three.widthCm} to ${p.widthCm} cm)`);
await tap("Move section 4 left");
await tap("Remove section 1");
p = await last();
check(p.params.bays.join() === "drawers,cupboards,tools" && p.widthCm === 270, "sections can be moved and taken away");
await pick("Tool board", "Slat wall");
await pick("Hanging on it", "Garden tools");
await pick("Door style", "Louvred");
await flip(/^Show doors open/);
p = await last();
check(p.params.toolBoard === "slat" && p.params.toolSet === "garden" && p.params.doorStyle === "louvred" && p.params.doorsOpen, "its tool board, tools and doors are chosen");
await page.screenshot({ path: `${shots}/garage-panel${tag}.png` });
await panel(false);
await page.waitForTimeout(phone ? 2500 : 1500);
await page.screenshot({ path: `${shots}/garage-units${tag}.png` });

await add("Garage racking");
await details();
await tap("More: bays");
await tap("More: shelves", 2);
await pick("Shelves made of", "Wire mesh");
p = await last();
check(p.params.sections === 2 && p.widthCm === 240 && p.params.shelves === 7 && p.params.deck === "wire", "racking gets another bay, two more shelves and wire decks");
await add("Plastic storage box");
const box = await last();
check(box.elevationCm > 5, `a box added with the racking selected stands on a shelf (${box.elevationCm} cm up)`);

await add("Workbench with a shelf");
await details();
await pick("Under the top", "Drawers and cupboards");
await flip(/^Tool board behind it/);
await flip(/^On wheels/);
p = await last();
check(p.params.benchUnder === "mixed" && p.params.benchBack === "board" && p.params.castors && p.heightCm === 200, "a workbench gets drawers and cupboards, a tool board and wheels");
await pick("Garage storage type", "Tool chest");
p = await last();
check(p.params.garage === "toolChest" && p.name === "Tool chest on wheels" && !p.params.benchBack, "and can be swapped for a tool chest");

await add("Ceiling storage rack");
await details();
p = await last();
check(p.elevationCm + p.heightCm === 260, "a ceiling rack hangs from the ceiling");
await page.getByLabel("Height", { exact: true }).fill("90");
await page.getByLabel("Height", { exact: true }).press("Enter");
await pause();
p = await last();
check(p.heightCm === 90 && p.elevationCm === 170, "and still does when it is made taller");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

await panel(false);
// a whole garage: every piece added by name, then put in its place
const scene = [
  ["Garage wall units, five sections", 300, 30, 0],
  ["Workbench with a tool board", 32.5, 160, 270],
  ["Tool chest on wheels", 23, 300, 270],
  ["Pillar drill", 30, 362, 270],
  ["Garage racking, two bays", 595, 235, 90],
  ["Storage box rack, nine boxes", 587, 435, 90],
  ["Bike hooks for two", 56, 445, 270],
  ["Bicycle on its stand", 450, 520, 0],
  ["Lawnmower", 400, 400, 200],
  ["Four tyres in a pile", 152, 526, 0],
  ["Ladder leaning on the wall", 260, 529, 180],
  ["Ceiling storage rack", 330, 300, 0],
  ["Chest freezer", 588, 60, 90],
  ["Table saw", 210, 330, 30],
];
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.rooms[0].furniture = [];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
for (const [name] of scene) await add(name);
await pause();
await page.evaluate((places) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.rooms[0].furniture = raw.state.rooms[0].furniture.map((f, i) => ({ ...f, xCm: places[i][1], zCm: places[i][2], rotationDeg: places[i][3], elevationCm: f.params.hanging || f.params.mount === "wall" ? f.elevationCm : 0 }));
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
}, scene);
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
await page.screenshot({ path: `${shots}/garage-3d${tag}.png` });
check((await furniture()).length === scene.length, `the garage keeps its ${scene.length} pieces`);
await toView(page, "plan").catch(() => page.keyboard.press("5"));
await page.locator('[data-select^="furniture:"]').first().waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/garage-plan${tag}.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
