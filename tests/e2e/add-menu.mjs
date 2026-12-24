// The Add menu on a phone: sections start folded, open one at a time, and search finds sections and headings.
// Usage: node tests/e2e/add-menu.mjs http://localhost:3000 [screenshots dir]
import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp/add-menu";
mkdirSync(shots, { recursive: true });
const exe = ["/opt/pw-browsers/chromium", "/usr/bin/google-chrome"].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};
const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1) });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const shot = (name) => page.screenshot({ path: `${shots}/${name}.png` });
const open = async () => {
  await page.getByRole("button", { name: "Add furniture or a product" }).tap();
  await page.getByRole("menu").waitFor();
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

await open();
const menu = page.getByRole("menu");
const search = page.getByLabel("Search products and furniture");
const opened = () => menu.locator('[data-testid^="add-"][aria-expanded="true"]').evaluateAll((els) => els.map((e) => e.dataset.testid));
check((await opened()).length === 0 && (await menu.getByText("Three-seater sofa", { exact: true }).count()) === 0, "every section starts folded");
const box = await menu.boundingBox();
check(box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 780, `the menu fits the phone (${Math.round(box.width)} × ${Math.round(box.height)})`);
await shot("1-folded");

await page.getByTestId("add-office").tap();
check((await menu.getByText("Desk with drawers", { exact: true }).count()) === 1, "a short section opens straight to its pieces");
await shot("2-home-office");
await page.getByTestId("add-plants").tap();
check((await opened()).join() === "add-plants", "opening another section folds the first");
const at = await page.getByTestId("add-plants").boundingBox();
check(at.y >= box.y && at.y + at.height <= box.y + box.height, "and its title stays in sight");
await page.getByTestId("add-bedroom").tap();
check((await menu.getByText("Armoire on legs", { exact: true }).count()) === 0, "a long section keeps its headings folded");
await menu.getByRole("menuitem", { name: /^Wardrobes/ }).tap();
check((await menu.getByText("Armoire on legs", { exact: true }).count()) === 1, "and a tap on a heading opens it");
await shot("3-bedroom");
await page.getByTestId("add-bedroom").tap();
check((await opened()).length === 0, "tapping an open section folds it");

await search.fill("living room");
check((await opened()).join() === "add-living" && (await menu.getByRole("menuitem", { name: /^Sofas/ }).count()) === 1, "searching a section's title opens that section");
await shot("4-search-living-room");
await search.fill("wardrobes");
check((await menu.getByText("Armoire on legs", { exact: true }).count()) === 1, "searching a heading finds what is under it, whatever its name");
await shot("5-search-wardrobes");
await search.fill("zeppelin");
check(await menu.getByText(/Nothing matches/).isVisible(), "a search with no match says so");
await page.getByRole("button", { name: "Clear search" }).tap();
check((await search.inputValue()) === "" && (await page.getByTestId("add-living").isVisible()), "the cross clears the search");

await page.getByTestId("add-living").tap();
check((await menu.getByText("Two-seater sofa", { exact: true }).count()) === 0, "the living room is long enough to fold its headings");
await shot("7-living-room");
await menu.getByRole("menuitem", { name: /^Sofas/ }).tap();
await menu.getByRole("menuitem", { name: /^Two-seater sofa/ }).tap();
await page.waitForTimeout(400);
check((await furniture()).at(-1)?.category === "sofa", "a tap on a piece adds it");
check((await menu.count()) === 0, "and closes the menu");
await open();
check((await opened()).length === 0, "next time, everything is folded again");
await page.keyboard.press("Escape");
await page.setViewportSize({ width: 1300, height: 850 });
await page.waitForTimeout(500);
await open();
await page.getByTestId("add-tech").click();
await shot("6-desktop");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
