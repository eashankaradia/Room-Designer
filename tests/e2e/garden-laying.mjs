// How gardens are laid: paving and decking sizes, patterns, joints and edges, loose ground, edging, and each fence side.
// Usage: node tests/e2e/garden-laying.mjs [baseUrl]   (PHONE=1 for a phone; SHOTS=folder for pictures)
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel, openAddSection } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "desktop";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext(phone ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const garden = async () => (await state()).rooms.find((r) => r.kind === "garden");
const area = async () => (await garden()).furniture.filter((f) => f.category === "gardenArea").at(-1);
const shot = (name) => page.screenshot({ path: `${shots}/laying-${tag}-${name}.png` });
const pick = async (scope, label, option) => {
  await scope.getByRole("combobox", { name: label }).first().click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(200);
};
const type = async (scope, label, v) => {
  const box = scope.getByLabel(label, { exact: false }).first();
  await box.fill(String(v));
  await box.press("Enter");
  await page.waitForTimeout(200);
};
// on a phone the properties are a drawer, opened and closed from the top bar
let shown = !phone;
const drawer = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 400);
  shown = open;
  await page.waitForTimeout(450);
};
const unfold = async (scope, name) => {
  const b = scope.getByRole("button", { name, exact: true });
  if (await b.count()) if (await b.locator("xpath=ancestor::*[@data-folded]").count()) await b.click();
};

await kitchenHome(page, base);
const kitchen = JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden"));
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByRole("button", { name: "Create garden" }).click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.kind === "garden"));
await page.waitForTimeout(800);
if (phone) await page.mouse.click(375, 400);

/* A patio */
await (await openAddSection(page, "add-garden-areas")).getByRole("menuitem", { name: /^Patio(?!s)/ }).first().click();
await page.waitForTimeout(600);
await drawer(true);
const laying = page.locator("[data-testid=laying]:visible").first();
await laying.waitFor();
check((await area()).params.laying === undefined, "a new patio is laid as it always was");
await laying.getByRole("radio", { name: "Kandla grey" }).click();
check((await area()).params.laying.color === "#93969a", "its colour is one tap");
await pick(laying, "Slab size", "90 × 60 cm");
await pick(laying, "Pattern", "Herringbone");
await laying.getByRole("radio", { name: "Diagonal" }).click();
let l = (await area()).params.laying;
check(l.longCm === 90 && l.wideCm === 60 && l.pattern === "herringbone" && l.turnDeg === 45, "slab size, pattern and direction change");
await pick(laying, "Slab size", "Your own size");
await type(laying, "Length", 75.5);
check((await area()).params.laying.longCm === 75.5, "a slab takes an exact size");
await unfold(laying, "Finish, gaps and edge");
await type(laying, "Joint", 1.5);
await pick(laying, "Surface", "Polished");
await pick(laying, "Edge", "Contrasting border");
await type(laying, "Border width", 25);
l = (await area()).params.laying;
check(l.jointCm === 1.5 && l.finish === "polished" && l.edge === "border" && l.borderCm === 25, "joints, surface and border change");
await shot("1-patio");
await page.keyboard.press("Escape");
await page.keyboard.press("Control+z");
await page.waitForTimeout(250);
check((await area()).params.laying.borderCm === undefined, "undo takes back the last change");
await page.keyboard.press("Control+Shift+z");
await page.waitForTimeout(250);
check((await area()).params.laying.borderCm === 25, "and redo puts it back");

/* Decking and gravel show what applies to them */
const add = async (name) => {
  await drawer(false);
  await (await openAddSection(page, "add-garden-areas")).getByRole("menuitem", { name }).first().click();
  await page.waitForTimeout(600);
  await drawer(true);
  await laying.waitFor();
};
await add(/^Decking/);
check((await laying.getByRole("combobox", { name: "Board size" }).count()) === 1 && (await laying.getByLabel("Joint colour").count()) === 0, "decking has boards, and no joint colour");
await add(/^Gravel/);
check((await laying.getByRole("combobox", { name: "Pattern" }).count()) === 0, "gravel has no pattern");
await page.getByRole("combobox", { name: "Edging" }).click();
await page.getByRole("option", { name: "Steel" }).click();
await page.waitForTimeout(200);
check((await area()).params.bedEdge === "steel", "and can be held in with an edging");
await add(/^Flower bed/);
await page.getByRole("combobox", { name: "Covered with" }).click();
await page.getByRole("option", { name: "Bark chippings" }).click();
await page.waitForTimeout(200);
check((await area()).params.ground === "bark", "a bed can be covered with bark");

/* One side's fence */
if (!(await page.getByTestId("garden-inspector").count())) await page.getByRole("button", { name: /^(Room|Garden|Furniture|Back)$/ }).last().click();
const panel = page.getByTestId("garden-inspector");
await panel.waitFor();
await panel.getByRole("button", { name: /Close-board fence ·/ }).first().click();
const side = page.getByTestId("garden-side-inspector");
await side.waitFor();
await pick(side, "Fence, wall or hedge", "Brick wall");
await pick(side, "Top of the wall", "Brick on edge");
await unfold(side, "Thickness and height changes");
await type(side, "Thickness", 33);
await type(side, "Height at far end", 100);
const g = await garden();
const changed = Object.values(g.boundaries).filter((b) => b.style === "brick");
check(changed.length === 1 && changed[0].thicknessCm === 33 && changed[0].endHeightCm === 100 && changed[0].finish === "brickTop", "one side takes its own wall, thickness, top and stepped height");
await page.waitForTimeout(1200);
await drawer(false);
await shot("2-side");

/* Saved, and indoors untouched */
const saved = JSON.stringify([g.boundaries, g.furniture]);
await page.reload();
await page.locator("canvas").first().waitFor();
await page.waitForTimeout(2500);
const again = await garden();
check(JSON.stringify([again.boundaries, again.furniture]) === saved, "it is all there after closing and opening the app");
const k = (await state()).rooms.find((r) => r.kind !== "garden");
check(JSON.stringify(k.furniture) === JSON.stringify(JSON.parse(kitchen).furniture) && k.floorMaterial === JSON.parse(kitchen).floorMaterial, "the kitchen is as it was");
const bad = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(!bad.length, "no errors" + (bad.length ? ": " + bad.join("\n") : ""));
await browser.close();
