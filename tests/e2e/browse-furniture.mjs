// Pictures in the Add menu, and the full page of pieces: sections, a piece's details, adding, and the phone's Back button.
// Usage: node tests/e2e/browse-furniture.mjs http://localhost:3000 [screenshots dir]
import { chromium, devices } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp/browse-furniture";
mkdirSync(shots, { recursive: true });
const exe = ["/opt/pw-browsers/chromium", "/usr/bin/google-chrome"].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};
const context = await browser.newContext({ ...devices["Pixel 7"] });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const shot = (name) => page.screenshot({ path: `${shots}/${name}.png` });
/** Every picture on screen has arrived. */
const pictures = (within) =>
  within.getByTestId("piece-picture").evaluateAll(async (all) => {
    const seen = all.filter((i) => {
      const b = i.getBoundingClientRect();
      return b.bottom > 0 && b.top < innerHeight && b.width > 0;
    });
    await Promise.all(seen.map((i) => i.decode().catch(() => {})));
    return seen.length > 0 && seen.every((i) => i.naturalWidth > 0);
  });

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").first().waitFor();

const openMenu = async () => {
  await page.getByRole("button", { name: "Add furniture or a product" }).tap();
  await page.getByRole("menu").waitFor();
};
const menu = page.getByRole("menu");
const browse = page.getByTestId("browse-page");
const details = page.getByTestId("piece-details-page");
const title = () => browse.getByRole("heading", { level: 2 }).first().innerText();

await openMenu();
await page.getByTestId("add-living").tap();
await menu.getByRole("menuitem", { name: /^Sofas/ }).tap();
check((await pictures(menu)) && (await menu.getByTestId("piece-picture").count()) > 4, "the menu shows pictures of sections and pieces");
await page.waitForTimeout(300);
await shot("1-menu");
await page.getByTestId("add-living").tap();
await page.getByTestId("open-browse").tap();
await browse.waitFor();
await page.waitForTimeout(300);
check((await menu.count()) === 0 && (await title()) === "Add to Living room", "the full page opens over the room");
check(await pictures(browse), "with pictures of what each section holds");
const wide = await browse.evaluate((b) => [...b.querySelectorAll("*")].some((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".overflow-x-auto")));
check(!wide, "and nothing runs off the side");
await shot("2-sections");

await page.getByTestId("browse-kitchen").tap();
check((await title()) === "Kitchen and dining" && (await pictures(browse)), "a section opens to its pieces");
await browse.getByRole("button", { name: "Worktops", exact: true }).tap();
await page.waitForTimeout(400);
const heading = await browse.getByRole("heading", { name: "Worktops", exact: true }).boundingBox();
check(heading.y > 100 && heading.y < 260, `the row at the top jumps to a kind of piece (${Math.round(heading.y)})`);
await pictures(browse);
await shot("3-section");

await page.goBack();
check((await browse.isVisible()) && (await title()) === "Add to Living room", "the phone's Back goes back to the sections");
await page.getByTestId("browse-living").tap();
await browse.getByRole("button", { name: /^Corner sofa with chaise end/ }).tap();
await details.waitFor();
const facts = await details.getByTestId("piece-facts").innerText();
check(/274 cm/.test(facts) && /Seat height/.test(facts), "a piece shows its measurements");
check((await details.getByTestId("marked-piece").count()) > 0, "and where it would start in the room");
await pictures(details);
await shot("4-piece");
await details.getByRole("button", { name: "Turn it in 3D" }).tap();
await details.locator("canvas").waitFor();
await page.waitForTimeout(2500);
const c = await details.locator("canvas").boundingBox();
await shot("5-in-3d");
const before = await details.locator("canvas").screenshot();
await page.mouse.move(c.x + 100, c.y + 150);
await page.mouse.down();
await page.mouse.move(c.x + 260, c.y + 150, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(1000);
check(!before.equals(await details.locator("canvas").screenshot()), "it turns round in 3D");
await shot("5-turned-round");
await details.getByRole("region", { name: "More like this" }).getByRole("button").first().tap();
await page.waitForTimeout(300);
check((await details.getByRole("heading", { level: 2 }).innerText()) !== "Corner sofa with chaise end", "another like it opens in its place");
await page.goBack();
check((await details.count()) === 0 && (await title()) === "Living room", "Back returns to the list");

await browse.getByLabel("Search everything you can add").fill("floor lamp");
await browse.getByRole("button", { name: "Add Floor lamp", exact: true }).waitFor();
await pictures(browse);
await shot("6-search");
await browse.getByLabel("Search everything you can add").fill("zeppelin");
check(await browse.getByText(/Nothing matches/).isVisible(), "a search with no match says so");
await browse.getByLabel("Search everything you can add").fill("");
check((await title()) === "Living room", "clearing the search shows the section again");

await browse.getByRole("button", { name: "Close" }).tap();
await openMenu();
await page.getByLabel("Search products and furniture").fill("armchair");
check(/armchair/i.test(await menu.getByRole("menuitem").first().innerText()), "searching the menu puts what it finds first");
await page.getByTestId("open-browse").tap();
await browse.waitFor();
check((await title()) === "Search" && (await browse.getByLabel("Search everything you can add").inputValue()) === "armchair", "and the full page carries the search on");
await browse.getByLabel("Search everything you can add").fill("");
await browse.getByTestId("browse-living").tap();

const had = (await furniture()).length;
await browse.getByRole("button", { name: /^Two-seater sofa/ }).tap();
await details.getByRole("button", { name: "Add to Living room" }).tap();
await page.waitForTimeout(600);
let now = await furniture();
check(now.length === had + 1 && now.at(-1).name === "Two-seater sofa", "Add puts it in the room");
check((await browse.count()) === 0, "and closes the page");
await openMenu();
await page.getByTestId("add-living").tap();
await page.getByTestId("open-browse").tap();
await browse.waitFor();
check((await title()) === "Living room", "from an open section of the menu, the page opens there");
await browse.getByRole("button", { name: "Add Rectangular coffee table", exact: true }).tap();
await page.waitForTimeout(600);
now = await furniture();
check(now.length === had + 2 && now.at(-1).category === "coffeeTable", "the plus on a card adds it straight away");

await openMenu();
await page.getByTestId("open-browse").tap();
await browse.waitFor();
await page.keyboard.press("Delete");
await browse.getByRole("button", { name: "Close" }).tap();
await page.waitForTimeout(500);
check((await browse.count()) === 0 && (await furniture()).length === had + 2, "closing it leaves the room as it was");
check(page.url().replace(/\/$/, "") === base.replace(/\/$/, "") && (await page.locator("canvas").first().isVisible()), "and stays in the app");

await openMenu();
await page.getByTestId("open-browse").tap();
await page.setViewportSize({ width: 1300, height: 850 });
await page.getByTestId("browse-lighting").click();
await page.waitForTimeout(300);
await pictures(browse);
await shot("7-desktop-lights");
await browse.getByRole("button", { name: /^Floor lamp/ }).first().click();
await details.waitFor();
await pictures(details);
await shot("8-desktop-piece");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
check((await details.count()) === 0 && (await browse.isVisible()), "Escape goes one step back");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
