// Floating panels over the room (light map, house room card) can be minimised to a chip and opened again.
// Usage: node tests/e2e/minimise-panels.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

async function run(viewport, tag) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: tag === "phone" ? 2 : 1 });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").first().waitFor();
  await page.waitForTimeout(1500);

  // switch the light map on from the Lights popover, then close the popover
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  await page.getByRole("dialog", { name: "Lights and curtains" }).getByRole("switch", { name: "Light map" }).click();
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  const legend = page.getByTestId("light-map-legend");
  await legend.waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${tag}-1-light-map-open.png` });

  await legend.getByRole("button", { name: "Minimise" }).click();
  const chip = page.getByTestId("light-map-legend-minimised");
  await chip.waitFor();
  check(!(await legend.isVisible()), `${tag}: minimise hides the light map panel`);
  check(await page.locator("canvas").first().isVisible(), `${tag}: the map stays on the room`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${tag}-2-light-map-minimised.png` });
  const box = await chip.boundingBox();
  console.log(`${tag}: chip is ${Math.round(box.width)} x ${Math.round(box.height)} px`);
  check(box.width < 200 && box.height < 44, `${tag}: the chip is small`);

  // it stays minimised over a reload, and opens again from the chip
  await page.reload();
  await chip.waitFor();
  check(true, `${tag}: stays minimised after a reload`);
  await chip.getByRole("button", { name: "Show light map" }).click();
  await legend.waitFor();
  check(await legend.getByRole("radio", { name: "Table height" }).isVisible(), `${tag}: the chip opens the full panel again`);

  // the chip's X switches the map off; switching it on again opens it full size
  await legend.getByRole("button", { name: "Minimise" }).click();
  await chip.getByRole("button", { name: "Hide light map" }).click();
  check(!(await chip.isVisible()) && !(await legend.isVisible()), `${tag}: the chip's close switches the map off`);
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  await page.getByRole("dialog", { name: "Lights and curtains" }).getByRole("switch", { name: "Light map" }).click();
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  await legend.waitFor();
  check(true, `${tag}: switching the map on again opens the full panel`);

  // house plan room card
  await page.keyboard.press("6");
  const plan = page.getByRole("radio", { name: "House plan" });
  if (await plan.isVisible().catch(() => false)) {
    await plan.click();
    await page.waitForTimeout(800);
    const card = page.getByTestId("house-room-card");
    if (await card.isVisible().catch(() => false)) {
      await card.getByRole("button", { name: "Minimise" }).click();
      const c = page.getByTestId("house-room-card-minimised");
      await c.waitFor();
      await page.screenshot({ path: `${out}/${tag}-3-house-card-minimised.png` });
      await c.getByRole("button", { name: /Show living room/i }).click();
      await card.waitFor();
      check(true, `${tag}: house plan room card minimises and opens again`);
    } else console.log(`${tag}: no room card on the house plan (no room selected), skipped`);
  }
  await page.close();
}

await run({ width: 1440, height: 900 }, "desktop");
await run({ width: 390, height: 844 }, "phone");
await browser.close();
check(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);
