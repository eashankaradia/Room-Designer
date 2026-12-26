// Putting things in storage and labelling it: clothes go on a wardrobe's rail from the "Inside"
// button, its doors open to show them, a shelf gets a label, a chest's drawer
// pulls out, one of the person's own pieces goes inside, labels show on every piece on request,
// everything is still there after a reload, and the panel fits a phone.
// Usage: node tests/e2e/storage.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openMoreTools, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const piece = (id) => page.evaluate((i) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === i), id);
const settle = () => page.waitForTimeout(400);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bedroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const base = { modelKind: "procedural", elevationCm: 0, rotationDeg: 0 };
  r.furniture = [
    { ...base, id: "ward", name: "Wardrobe", category: "wardrobe", color: "#e3ddd2", accentColor: "#b8934f", params: { wardrobeDoors: "hinged", sections: 4, legs: "plinth", doorStyle: "shaker", handle: "long", drawers: 1 }, xCm: 110, zCm: 30, widthCm: 200, depthCm: 60, heightCm: 220 },
    { ...base, id: "chest", name: "Chest", category: "chestOfDrawers", color: "#b58d62", accentColor: "#2d2a27", params: { fronts: "drawers", legs: "plinth" }, xCm: 280, zCm: 25, widthCm: 100, depthCm: 48, heightCm: 90 },
    { ...base, id: "books", name: "Bookcase", category: "bookcase", color: "#d9cdb8", accentColor: "#2d2a27", params: { shelves: 4, filled: false }, xCm: 400, zCm: 17, widthCm: 90, depthCm: 34, heightCm: 150 },
    { ...base, id: "vase", name: "Vase", category: "decoration", color: "#b4563f", accentColor: "#8b6a43", params: { decor: "vase", shape: "round" }, xCm: 250, zCm: 180, widthCm: 16, depthCm: 16, heightCm: 24 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

/** Pick a piece on the plan, then go back to 3D. */
const pick = async (id) => {
  await toView(page, "plan");
  await page.locator(`[data-select="furniture:${id}"]`).first().click({ force: true });
  await page.getByTestId("piece-toolbar").waitFor();
  await toView(page, "dollhouse");
  await settle();
};
const panel = page.getByTestId("storage-panel");
const row = (key) => panel.locator(`[data-space="${key}"]`);
const putIn = async (key, thing) => {
  if ((await row(key).getByRole("button").first().getAttribute("aria-expanded")) !== "true") await row(key).getByRole("button").first().click();
  await row(key).getByTestId("put-in").click();
  await row(key).getByTestId("stuff-picker").getByRole("button", { name: thing, exact: true }).click();
  await settle();
};

await pick("ward");
await page.getByTestId("whats-inside").click();
await panel.waitFor();
const keys = await panel.getByTestId("storage-space").evaluateAll((els) => els.map((e) => e.dataset.space));
const rail = keys.find((k) => k.endsWith("rail"));
const shelf = keys.find((k) => k.endsWith("top") && k !== "ontop");
const drawer = keys.find((k) => /d\d+c\d+$/.test(k));
check(rail && shelf && drawer, `a wardrobe lists its rail, shelves and drawers (${keys.length} places)`);
await putIn(rail, "Dresses");
await putIn(rail, "Coats and jackets");
let w = await piece("ward");
check(w.params.contents[rail].things.length === 2 && w.params.doorsOpen === true, "two things go on the rail, and the doors open to show them");
await putIn(shelf, "Storage boxes");
await row(shelf).getByLabel("Label", { exact: true }).fill("Ski kit");
await row(shelf).getByLabel("Label", { exact: true }).press("Enter");
await settle();
check((await piece("ward")).params.contents[shelf].label === "Ski kit", "a shelf takes a label");
check((await page.getByTestId("storage-tag").count()) === 0, "nothing is written over the room");
check(/Ski kit/.test(await row(shelf).getByRole("button").first().innerText()), "and the label shows in the panel");
await putIn(drawer, "Socks");
// a colour for one thing, and taking one out
await row(drawer).getByRole("button", { name: /^Colour of the/ }).click();
await row(drawer).getByRole("group", { name: "Colour" }).getByRole("button").nth(1).click();
await settle();
check(!!(await piece("ward")).params.contents[drawer].things[0].color, "a thing takes a colour");
await row(rail).getByRole("button").first().click();
await row(rail).getByRole("button", { name: /^Take out/ }).first().click();
await settle();
w = await piece("ward");
check(w.params.contents[rail].things.length === 1, "a thing can be taken out again");
await page.keyboard.press("Control+z");
await settle();
check((await piece("ward")).params.contents[rail].things.length === 2, "and undo puts it back");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/storage-wardrobe.png` });

// on top of it: boxes, without the doors having anything to do with it
await putIn("ontop", "Storage boxes");
check((await piece("ward")).params.contents.ontop.things.length === 1, "storage boxes go on top of the wardrobe");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/storage-on-top.png` });

// a chest: the drawer something is put in pulls out
await pick("chest");
const first = await panel.getByTestId("storage-space").nth(1).getAttribute("data-space");
await putIn(first, "Socks");
const chest = await piece("chest");
check(chest.params.doorsOpen && chest.params.contents[first].things.length === 1, "something goes in a chest's top drawer, which opens");

// one of the person's own pieces goes on top, beside a plant
await putIn("ontop", "Small plants");
await row("ontop").getByTestId("put-in").click();
await row("ontop").getByRole("group", { name: "Already in this room" }).getByRole("button", { name: "Vase" }).click();
await settle();
check(Math.abs((await piece("vase")).elevationCm - 90) < 1, "the vase from the room stands on top of the chest");
check(/Small plants, Vase/.test(await row("ontop").getByRole("button").first().innerText()), "and is listed with what else is there");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/storage-chest-top.png` });

// one of the person's own pieces goes inside, picked from the list
await row("ontop").getByRole("button", { name: /^Vase/ }).click();
await settle();
await page.getByRole("button", { name: "Put it on another piece" }).click();
const menu = page.getByRole("menu").last();
await menu.getByText("Put it inside", { exact: true }).waitFor();
await menu.getByRole("menuitem", { name: "Wardrobe" }).last().click();
await settle();
const v = await piece("vase");
check(v.elevationCm > 5 && v.elevationCm < 215 && Math.abs(v.zCm - 30) < 25, `the vase stands on a shelf in the wardrobe (${v.elevationCm} cm up)`);

// every piece says what is in it
await openMoreTools(page);
await page.getByRole("button", { name: "Show what's in every cupboard" }).click();
await page.keyboard.press("Escape");
await settle();
const tags = await page.getByTestId("storage-tag").allTextContents();
check(tags.length === 2 && tags.some((t) => /Ski kit/.test(t)) && tags.some((t) => /socks/i.test(t)), `with storage labels on, each piece says what it holds (${tags.join(" | ")})`);
const spot = await page.getByTestId("storage-tag").filter({ hasText: "Ski kit" }).boundingBox();
check(spot.x > 300 && spot.y > 100, `on the wardrobe, not in a corner of the screen (${Math.round(spot.x)}, ${Math.round(spot.y)})`);
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/storage-labels.png` });

await openMoreTools(page);
await page.getByRole("button", { name: "Hide the storage labels" }).click();
await settle();
check((await page.getByTestId("storage-tag").count()) === 0, "and they go again when switched off");

// any tech: a TV on top of a bookcase, a speaker on one of its shelves
const addTech = async (key, name) => {
  if ((await row(key).getByRole("button").first().getAttribute("aria-expanded")) !== "true") await row(key).getByRole("button").first().click();
  await row(key).getByTestId("put-in").click();
  await row(key).getByRole("group", { name: "Tech", exact: true }).getByRole("button", { name }).first().click();
  await settle();
};
const all = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
await pick("books");
if (!(await panel.count())) await page.getByTestId("whats-inside").click();
await panel.waitFor();
const spots = await panel.getByTestId("storage-space").evaluateAll((els) => els.map((e) => [e.dataset.space, e.innerText]));
const upper = spots.find(([, t]) => /on top/i.test(t))[0];
const middle = spots.find(([, t]) => /shelf 2/i.test(t))[0];
await addTech(upper, /" TV$/);
await addTech(middle, "Bookshelf speaker");
await addTech(middle, "Games console and controller");
const tech = (await all()).filter((f) => f.category === "tv" || /speaker|console/i.test(f.name));
check(tech.length === 3 && tech.find((f) => f.category === "tv").elevationCm > 140 && tech.filter((f) => f.category !== "tv").every((f) => f.elevationCm > 20 && f.elevationCm < 120), `a TV goes on top of the bookcase, a speaker and a console on its shelf (${tech.map((f) => `${f.name} at ${f.elevationCm}`).join(", ")})`);
check(/speaker.*console/i.test(await row(middle).getByRole("button").first().innerText()), "and the shelf lists them");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/storage-tech.png` });

await page.reload();
await page.locator("canvas").waitFor();
check(Object.keys((await piece("ward")).params.contents).length === 4, "it is all still there after a reload");

// on a phone, the panel leaves the wardrobe in view and its rows are big enough to tap
await page.setViewportSize({ width: 390, height: 844 });
await pick("ward");
if (!(await panel.count())) await page.getByTestId("whats-inside").click();
await panel.waitFor();
const topTap = await row("ontop").getByRole("button").first().boundingBox();
check(topTap.height >= 43, "what is on top comes first, and is easy to tap");
await row(rail).getByRole("button").first().click();
await row(rail).getByTestId("put-in").click();
await page.waitForTimeout(4000);
const box = await panel.boundingBox();
const tap = await row(shelf).getByRole("button").first().boundingBox();
check(box.x >= 0 && box.x + box.width <= 390 && box.y > 390, `the panel fits a phone and leaves the top half to the room (from ${Math.round(box.y)})`);
check(tap.height >= 44, `its rows are easy to tap (${Math.round(tap.height)} px)`);
await page.screenshot({ path: `${shots}/storage-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("storage e2e passed");
