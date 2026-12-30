// Garden structures and furniture with their own designs, planting many at once, groups, and plants by season and age.
// Usage: node tests/e2e/garden-planting.mjs [baseUrl]   (PHONE=1 for a phone; SHOTS=folder for pictures)
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel, addBySearch, toView } from "./helpers.mjs";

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
const items = async (kind) => (await garden()).furniture.filter((f) => f.params.garden === kind);
const item = async (kind) => (await items(kind))[0];
const shot = (name) => page.screenshot({ path: `${shots}/planting-${tag}-${name}.png` });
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

const add = async (name) => {
  await drawer(false);
  await addBySearch(page, name);
  await page.waitForTimeout(700);
  await drawer(true);
};
const section = (id) => page.locator(`[data-testid=${id}]:visible`).first();

/* A pergola and a corner sofa, designed */
await add("Pergola");
const look = section("garden-look");
await look.waitFor();
check((await item("pergola")).params.look === undefined, "a new pergola is drawn as it always was");
await pick(look, "Made of", "Powder-coated metal");
await pick(look, "Roof", "Tilting louvres");
check((await look.getByLabel("Rafters every").count()) === 0 && (await look.getByLabel("Louvres open").count()) === 1, "only what matters for that roof is shown");
await type(look, "Post thickness", 14.5);
let p = await item("pergola");
check(p.params.look.frame === "metal" && p.params.look.roof === "louvres" && p.params.look.post === 14.5 && p.color === "#3d4245", "its material, roof and posts change, to an exact size");
await add("Outdoor corner sofa");
await pick(look, "Shape", "Straight");
check((await item("outdoorSofa")).depthCm < 100, "a straight sofa isn't as deep as a corner one");
await pick(look, "Shape", "U shape");
await pick(look, "Frame", "Timber");
await shot("1-sofa");
const remove = async () => {
  await drawer(false);
  await page.getByRole("button", { name: "Delete (Del)" }).click();
  await page.waitForTimeout(250);
};
await remove();
await add("Outdoor kitchen");
check(await item("outdoorKitchen"), "an outdoor kitchen goes in");
await remove();
check(!(await item("outdoorKitchen")) && !(await item("outdoorSofa")), "and is taken out again");
await page.waitForTimeout(500);

/* Lavender: its size, and a row of it */
await add("Lavender");
const grown = (await item("lavender")).heightCm;
await section("growth-stage").getByRole("radio", { name: "Young" }).click();
await page.waitForTimeout(200);
check((await item("lavender")).heightCm < grown, "a plant can start young");
await section("growth-stage").getByRole("radio", { name: "Established" }).click();
await look.getByRole("switch", { name: "In a pot" }).click();
await pick(look, "Pot shape", "Square");
check((await item("lavender")).params.look.potStyle === "square", "it can stand in a pot, of a shape of its own");
await look.getByRole("switch", { name: "In a pot" }).click();
const more = section("plant-more");
await type(more, "How many more", 4);
await type(more, "Apart", 45);
await more.getByTestId("plant-out").click();
await page.waitForTimeout(500);
let all = await items("lavender");
check(all.length === 5 && Math.abs(all[2].xCm - all[1].xCm - 45) < 0.01 && all[1].groupId && all[1].groupId === all[4].groupId, "four more are planted in a row, 45 cm apart, as one group");
const together = section("together");
check(await page.locator("text=4 together").count(), "they are shown to be together");
await drawer(false);
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(250);
const moved = await items("lavender");
check(moved.slice(1).every((f, i) => f.zCm === all[i + 1].zCm + 1) && moved[0].zCm === all[0].zCm, "moving one moves its group, and nothing else");
await page.keyboard.press("Control+z");
await page.waitForTimeout(250);
check((await items("lavender")).every((f, i) => f.zCm === all[i].zCm), "one undo puts them all back");
await drawer(true);
await together.getByRole("button", { name: "Ungroup" }).click();
await page.waitForTimeout(200);
check((await items("lavender")).every((f) => !f.groupId), "a group can be let go again");
await more.getByRole("radio", { name: "Fill an area" }).click();
await more.getByRole("switch", { name: "Natural" }).click();
await type(more, "Apart", 150);
const n = Number((await more.getByTestId("plant-out").innerText()).match(/\d+/)[0]);
await more.getByTestId("plant-out").click();
await page.waitForTimeout(900);
all = await items("lavender");
check(n > 5 && all.length === 5 + n && new Set(all.slice(5).map((f) => f.rotationDeg)).size > 3, `an area fills naturally (${n} plants)`);
await together.getByRole("button", { name: "Delete all" }).click();
await page.waitForTimeout(400);
check((await items("lavender")).length === 5, "and a whole group is deleted at once");

/* Choosing several by hand, on the plan */
if (!phone) {
  await toView(page, "plan");
  await page.waitForTimeout(900);
  all = await items("lavender");
  const on = (id) => page.locator(`[data-select="furniture:${id}"]`).first();
  await on(all[1].id).click();
  await on(all[2].id).click({ modifiers: ["Shift"] });
  await page.waitForTimeout(200);
  check(await page.locator("text=2 together").count(), "Shift and a click choose several");
  await together.getByRole("button", { name: "Keep as a group" }).click();
  await page.waitForTimeout(200);
  all = await items("lavender");
  check(all[1].groupId && all[1].groupId === all[2].groupId && !all[3].groupId, "which can be kept as a group");
  const box = await on(all[1].id).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const now = await items("lavender");
  check(now[1].zCm > all[1].zCm + 5 && Math.abs(now[2].zCm - all[2].zCm - (now[1].zCm - all[1].zCm)) < 0.11 && now[3].zCm === all[3].zCm, "and dragged together on the plan");
  await shot("2-plan");
  await toView(page, "dollhouse");
  await page.waitForTimeout(900);
}

/* Through the year, and the years */
await add("Cherry blossom");
await page.waitForTimeout(500);
await page.getByRole("button", { name: /^(Room|Garden|Furniture|Back)$/ }).last().click();
const view = section("plant-view");
await view.waitFor();
const before = JSON.stringify((await garden()).furniture);
await view.getByRole("switch", { name: /season/ }).click();
for (const season of ["Autumn", "Winter"]) {
  await section("sun-time").getByRole("radio", { name: season }).click();
  await page.waitForTimeout(1200);
  await drawer(false);
  await shot(`3-${season.toLowerCase()}`);
  await drawer(true);
}
await view.getByRole("radio", { name: "Full grown" }).click();
await page.waitForTimeout(900);
const g = await garden();
check(g.plantView?.seasons === true && g.plantView.growth === "mature" && g.lighting.sunTime.season === "winter", "plants are shown by season and full grown");
check(JSON.stringify(g.furniture) === before, "which changes nothing in the design");
await drawer(false);
await shot("4-grown");

/* Saved, and indoors untouched */
const saved = JSON.stringify([g.plantView, g.furniture]);
await page.reload();
await page.locator("canvas").first().waitFor();
await page.waitForTimeout(2500);
const again = await garden();
check(JSON.stringify([again.plantView, again.furniture]) === saved, "it is all there after closing and opening the app");
const k = (await state()).rooms.find((r) => r.kind !== "garden");
check(JSON.stringify(k.furniture) === JSON.stringify(JSON.parse(kitchen).furniture) && k.floorMaterial === JSON.parse(kitchen).floorMaterial, "the kitchen is as it was");
const bad = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(!bad.length, "no errors" + (bad.length ? ": " + bad.join("\n") : ""));
await browser.close();
