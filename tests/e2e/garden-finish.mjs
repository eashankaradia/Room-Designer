// Garden styles as new designs, sizes and quantities with your own prices, comparing designs, and showing the garden off by day and by night.
// Usage: node tests/e2e/garden-finish.mjs [baseUrl]   (PHONE=1 for a phone; SHOTS=folder for pictures)
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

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
const shot = (name) => page.screenshot({ path: `${shots}/finish-${tag}-${name}.png` });
// on a phone the properties are a drawer, opened and closed from the top bar
let shown = !phone;
const drawer = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 400);
  shown = open;
  await page.waitForTimeout(450);
};

await kitchenHome(page, base);
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByLabel("Width across").fill("1000");
await page.getByLabel("Depth down").fill("1200");
await page.getByLabel("Depth down").press("Tab");
await page.getByRole("button", { name: "Create garden" }).click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.kind === "garden"));
await page.waitForTimeout(800);
if (phone) await page.mouse.click(375, 400);

/* A style opens as a new design */
// adding the garden shared its doors with the kitchen; from here on the kitchen must stay as it is
const kitchen = JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden"));
const before = await garden();
await drawer(true);
await page.getByTestId("garden-inspector").getByRole("button", { name: "Try a garden style" }).click();
const styles = page.getByTestId("garden-styles");
await styles.waitFor();
await page.waitForTimeout(500);
check((await styles.locator("[data-style]").count()) === 7, "seven styles are offered, each drawn for this garden");
await shot("styles");
await styles.locator("[data-style=english]").click();
await page.waitForTimeout(800);
const english = await garden();
check(english.designs.length === before.designs.length + 1 && english.furniture.length > 10, `a style lays out a new design (${english.furniture.length} pieces)`);
check(english.lengthCm === before.lengthCm && english.widthCm === before.widthCm, "the garden stays the size it was");
if (!phone) {
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(400);
  check((await garden()).designs.length === before.designs.length, "one undo takes the whole design away");
  await page.keyboard.press("Control+Shift+z");
  await page.waitForTimeout(400);
  check((await garden()).furniture.length === english.furniture.length, "and redo brings it back");
}

/* Sizes, quantities and prices */
const inspector = page.getByTestId("garden-inspector");
const areas = await inspector.getByTestId("garden-areas").innerText();
const total = [...areas.matchAll(/([\d.]+) m²/g)].reduce((s, m) => s + Number(m[1]), 0);
check(Math.abs(total - 120) < 0.1, `the areas add up to the garden (${total.toFixed(2)} of 120 m²)`);
await inspector.getByRole("button", { name: "Quantities and costs" }).click();
const q = page.getByTestId("garden-quantities");
await q.waitFor();
check((await q.innerText()).includes("120.00 m²"), "the whole garden is measured from the plan");
check((await q.getByTestId("garden-cost").innerText()).includes("No prices yet"), "nothing is costed until there is a price");
const turf = q.getByTestId("quantity-line").filter({ hasText: /turf|lawn/i }).first();
check((await turf.innerText()).includes("Estimate"), "amounts to buy are marked as estimates");
await shot("quantities");
await turf.getByRole("textbox").fill("4.50");
await turf.getByRole("textbox").press("Enter");
await page.waitForTimeout(400);
const priced = await garden();
check(Object.values(priced.prices ?? {}).includes(4.5), "a price typed in is kept with the garden");
const said = await q.getByTestId("garden-cost").innerText();
check(/£\d/.test(said) && /no price yet/.test(said), `the estimate adds up what is priced and says what isn't (${said.split("\n")[1]})`);
const wide = await page.evaluate(() => { const d = document.querySelector("[data-testid=garden-quantities]"); return d.scrollWidth - d.clientWidth; });
check(wide <= 1, "nothing in it runs off the side");
await shot("priced");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

/* A second style, keeping the layout, and the two side by side */
await inspector.getByRole("button", { name: "Try a garden style" }).click();
await styles.waitFor();
await styles.getByRole("radio", { name: "Keep my layout" }).click();
await styles.locator("[data-style=modern]").click();
await page.waitForTimeout(800);
const modern = await garden();
const where = (r) => r.furniture.filter((f) => f.category === "gardenArea").map((f) => [f.xCm, f.zCm, f.widthCm, f.depthCm]);
check(JSON.stringify(where(modern)) === JSON.stringify(where(english)) && modern.designs.length === english.designs.length + 1, "keeping my layout changes the look and not the places");
await drawer(false);
await openPanel(page, "designs");
await page.getByRole("button", { name: /^Compare/ }).first().click();
const compare = page.getByTestId("garden-compare");
await compare.first().waitFor();
check((await compare.count()) >= 2 && /Lawn/.test(await compare.first().innerText()), "designs are compared by area and cost");
await page.waitForTimeout(500);
await shot("compare");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
if (phone) await page.mouse.click(375, 400);
await page.waitForTimeout(400);

/* Shown off by day and by night, changing nothing */
const saved = JSON.stringify((await state()).rooms);
await page.getByTestId("present-garden").click();
const bar = page.getByTestId("present-bar");
await bar.waitFor();
check((await page.getByTestId("garden-inspector").count()) === 0 && (await page.getByTestId("add-buttons").count()) === 0, "presenting clears the panels and buttons away");
const light = async (name) => {
  await bar.getByRole("radio", { name }).click();
  await page.waitForTimeout(4500);
  await shot(`present-${name.split(" ")[0].toLowerCase()}`);
  const { data } = await page.evaluate(async (png) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const c = new OffscreenCanvas(40, 40).getContext("2d");
    c.drawImage(img, 0, 0, 40, 40);
    return { data: [...c.getImageData(0, 0, 40, 40).data] };
  }, (await page.screenshot()).toString("base64"));
  return data.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) / (40 * 40 * 3);
};
const [day, golden, night] = [await light("Day"), await light("Golden hour"), await light("Night")];
check(day > 90 && golden > 90 && night < day * 0.6 && night > 8, `day, golden hour and night look like it (${Math.round(day)}, ${Math.round(golden)}, ${Math.round(night)})`);
const box = await bar.boundingBox();
check(box.x >= 0 && box.x + box.width <= page.viewportSize().width, "its bar fits the screen");
const middle = page.viewportSize();
await page.mouse.click(middle.width / 2, middle.height * 0.62);
await page.keyboard.press("Delete");
await page.locator('button[data-view="orbit"]').first().click();
await page.waitForTimeout(2500);
await shot("present-night-3d");
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
check((await bar.count()) === 0 && (await page.getByTestId("add-buttons").count()) === 1, "Escape goes back to designing");
check(JSON.stringify((await state()).rooms) === saved, "and nothing in the home has changed");

/* Kept */
await page.reload();
await page.locator('button[data-view="orbit"]').first().waitFor();
await page.waitForTimeout(1000);
const again = await garden();
check(again.designs.length === modern.designs.length && Object.values(again.prices).includes(4.5) && again.furniture.length === modern.furniture.length, "designs and prices are still there after reopening");
const now = JSON.parse(JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden")));
const was = JSON.parse(kitchen);
const changed = Object.keys({ ...was, ...now }).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(now[k]));
check(changed.length === 0, `the kitchen is untouched ${changed.map((k) => `${k}: ${JSON.stringify(was[k])} / ${JSON.stringify(now[k])}`).join("; ").slice(0, 600)}`);
check(errors.length === 0, `no errors on the page ${errors.join(" | ")}`);
await browser.close();
console.log("All good.");
