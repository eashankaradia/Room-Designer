// The tidied toolbar on a phone: one line, the extra tools behind an arrow, one
// overhead button, a closable tip, quick curtain and recline buttons, option
// pickers as icon + number, and no box drawn round a selected piece.
// Usage: node tests/e2e/toolbar-tidy.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";
import { openMoreTools, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/toolbar-tidy";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const ui = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:ui")).state);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Add window" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const win = r.features.find((f) => f.type === "window");
  win.dressing = { kind: "curtains", color: "#cfc2ae", length: "floor", closedPct: 0, extendCm: 20, hardwareColor: "#2d2a27" };
  const piece = (id, name, category, x, z, w, d, h, params = {}) => ({ id, name, category, modelKind: "procedural", rotationDeg: 0, color: "#8c7b6b", accentColor: "#2b2826", params, xCm: x, zCm: z, elevationCm: 0, widthCm: w, depthCm: d, heightCm: h });
  const sofa = piece("sofa", "Three-seat sofa", "sofa", 200, 250, 210, 95, 85);
  const tv = piece("tv", "55\" TV", "tv", 200, 30, 123, 25, 80, { screenInches: 55, tvMount: "stand", tvOn: true });
  const opt = (id, name, w) => ({ id, name, category: "sideboard", modelKind: "procedural", widthCm: w, depthCm: 45, heightCm: 80, color: "#6b4a2f", accentColor: "#2b2826", params: {} });
  const sb = { ...piece("sb", "Oak sideboard", "sideboard", 80, 150, 160, 45, 80), options: [opt("o1", "Oak sideboard", 160), opt("o2", "Walnut sideboard", 140), opt("o3", "White sideboard", 180)], optionIndex: 0 };
  r.furniture = [sofa, tv, sb];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(2500);
await shot("01-toolbar");

// one line: the views and the add / switch buttons share a row and nothing wraps
const row = page.getByTestId("toolbar-row");
const rowBox = await row.boundingBox();
check(rowBox.height < 50, `toolbar is one line (${Math.round(rowBox.height)} px tall)`);
check(rowBox.x + rowBox.width <= 390, "and fits the phone's width");
check((await page.getByTestId("more-tools").count()) === 0, "extra tools start tucked away");
check((await page.getByRole("button", { name: "Cut-away walls: on" }).count()) === 0, "cut-away is behind the arrow");

// the lock button has no words
const lockBtn = page.getByRole("button", { name: /Lock all items|Unlock all items/ });
check(((await lockBtn.textContent()) ?? "").trim() === "", "lock button is just an icon");
await lockBtn.click();
check(((await lockBtn.textContent()) ?? "").trim() === "", "locked: still just an icon");
await lockBtn.click();

// title: room and design only
const crumbs = (await page.getByRole("navigation", { name: "Breadcrumb" }).textContent()) ?? "";
check(crumbs.includes("Living room") && !crumbs.includes("My home") && !crumbs.includes("project"), `title is room and design only (${crumbs})`);

// the arrow opens the other tools on a second line
await openMoreTools(page);
for (const name of ["Look from", "Shape the walls", "Mock-up", "Save a photo", "Hide furniture", "Cut-away walls: on", "Wall visibility"]) {
  check((await page.getByTestId("more-tools").getByRole("button", { name }).count()) === 1, `${name} is behind the arrow`);
}
await shot("02-more-tools");
await page.getByTestId("more-tools-toggle").click();
check((await page.getByTestId("more-tools").count()) === 0, "the arrow tucks them away again");

// one overhead button: angled, then straight down, then angled again
const views = page.getByTestId("view-switcher").first();
check((await views.locator("button").count()) === 5, "five view buttons (3D, overhead, walk, plan, house)");
const over = views.locator('button[data-view="dollhouse"], button[data-view="top"]');
await over.click();
await page.waitForTimeout(300);
check((await ui()).viewMode === "top", "tapping overhead again looks straight down");
await over.click();
await page.waitForTimeout(300);
check((await ui()).viewMode === "dollhouse", "and again goes back to the angle");

// the tip at the bottom closes, and comes back when the buttons are shown again
check((await page.getByTestId("hint").count()) === 1, "tip shows");
await page.getByRole("button", { name: "Close the tip" }).click();
check((await page.getByTestId("hint").count()) === 0, "tip closes");
await page.reload();
await page.locator("canvas").waitFor();
check((await page.getByTestId("hint").count()) === 0, "and stays closed after a reload");
await page.getByRole("button", { name: "Hide buttons (just the room)" }).click();
await page.getByRole("button", { name: "Show buttons" }).click();
check((await page.getByTestId("hint").count()) === 1, "showing the buttons again brings the tip back");

// sofa: recline in one tap
await toView(page, "plan");
await page.locator('[data-select="furniture:sofa"]').click();
await page.getByTestId("recline").click();
await page.waitForTimeout(200);
let sofa = (await room()).furniture.find((f) => f.id === "sofa");
check(sofa.params.reclined === true && sofa.params.recliners.length >= 2, `recline opens every seat (${JSON.stringify(sofa.params.recliners)})`);
await toView(page, "dollhouse");
await page.waitForTimeout(2500);
await shot("03-sofa-reclined");
await page.getByTestId("recline").click();
await page.waitForTimeout(200);
sofa = (await room()).furniture.find((f) => f.id === "sofa");
check(sofa.params.reclined === false, "and sits it up again");

// option picker: icon and number; names on tap
await toView(page, "plan");
await page.locator('[data-select="furniture:sb"]').click();
const shown = page.getByTestId("option-shown");
check(((await shown.textContent()) ?? "").trim() === "1/3", `picker shows icon and 1/3 (${await shown.textContent()})`);
check(!((await page.getByTestId("option-cycler").textContent()) ?? "").includes("sideboard"), "no names on the toolbar");
await shown.click();
const names = page.getByTestId("option-names");
await names.waitFor();
check((await names.textContent()).includes("Walnut sideboard"), "tapping it lists the names");
await shot("04-option-names");
await names.getByRole("menuitem", { name: /Walnut sideboard/ }).click();
await page.waitForTimeout(200);
check((await room()).furniture.find((f) => f.id === "sb").optionIndex === 1, "picking a name shows that option");
check(((await shown.textContent()) ?? "").trim() === "2/3", "picker now says 2/3");

// window: curtains open and shut in one tap
const winId = (await room()).features.find((f) => f.type === "window").id;
await page.locator(`[data-select="feature:${winId}"]`).first().click();
await page.getByTestId("curtains-toggle").click();
await page.waitForTimeout(200);
check((await room()).features.find((f) => f.id === winId).dressing.closedPct === 100, "one tap closes the curtains");
await toView(page, "dollhouse");
await page.waitForTimeout(2500);
await shot("05-curtains-closed");
await page.getByTestId("curtains-toggle").click();
await page.waitForTimeout(200);
check((await room()).features.find((f) => f.id === winId).dressing.closedPct === 0, "another opens them");
await toView(page, "plan");
await page.locator('[data-select="furniture:sofa"]').click();
await toView(page, "dollhouse");
await page.waitForTimeout(2500);

// a selected piece has no box drawn round it (see 06-selected-no-box.png)
await page.locator('[data-testid="toolbar-row"]').waitFor();
await shot("06-selected-no-box");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("toolbar-tidy e2e passed");
