// The "You own" list in the Designs panel folds down to one line, and stays folded.
// Usage: node tests/e2e/owned-list.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

/** Open the Designs panel; on a phone it can be mounted but slid off the left edge. */
async function showDesigns(page, list) {
  const box = await list.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!box || box.x < 0) await openPanel(page, "designs");
}

async function run(viewport, tag) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await kitchenHome(page, base);
  for (const name of ["Sofa", "Armchair", "Floor lamp"]) {
    await page.getByRole("button", { name: "Add furniture or a product" }).click();
    await page.getByLabel("Search products and furniture").fill(name);
    await page.getByRole("menuitem", { name: new RegExp(name, "i") }).first().click();
  }
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    for (const f of raw.state.rooms[0].furniture) f.owned = true;
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
  const list = page.getByTestId("owned-list");
  const title = list.getByRole("button", { name: /You own/ });
  await showDesigns(page, list);
  await list.waitFor();
  check((await list.getByRole("listitem").count()) === 3, `${tag}: the list shows what you own`);
  await page.screenshot({ path: `${out}/owned-${tag}-open.png` });
  const before = (await list.boundingBox()).height;

  await title.click();
  check((await list.getByRole("listitem").count()) === 0, `${tag}: tapping "You own" folds the list away`);
  check((await title.innerText()).includes("3"), `${tag}: the folded line says how many things you own`);
  const after = (await list.boundingBox()).height;
  check(after < 50 && after < before, `${tag}: folded, it is one line (${Math.round(before)} to ${Math.round(after)} px)`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/owned-${tag}-folded.png` });

  await page.reload();
  await page.locator("canvas").first().waitFor();
  await showDesigns(page, list);
  await list.waitFor();
  check((await title.getAttribute("aria-expanded")) === "false", `${tag}: it stays folded after a reload`);
  await title.click();
  check((await list.getByRole("listitem").count()) === 3, `${tag}: tapping again opens it`);
  await context.close();
}

try {
  await Promise.all([run({ width: 1280, height: 800 }, "desktop"), run({ width: 390, height: 844 }, "phone")]);
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
} finally {
  await browser.close();
}
