// "Things to look at": the chip opens into a list, each notice can be dismissed, and dismissed ones can be shown again.
// Usage: node tests/e2e/notices.mjs [baseUrl] [outDir]
import { chromium, devices } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

async function run(options, tag) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").first().waitFor();
  // two sofas on the same spot, and two windows overlapping
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill("sofa");
  await page.getByRole("menuitem").first().click();
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    const s = { ...r.furniture[0], xCm: 250, zCm: 180, rotationDeg: 0 };
    r.furniture = [s, { ...s, id: "sofa2", name: "Second sofa", xCm: 270 }];
    const w = { type: "window", wall: "north", sillDepthCm: 4, frameColor: "#ffffff", paneRows: 1, paneColumns: 2, elevationCm: 95, widthCm: 110, heightCm: 110 };
    r.features = [
      { ...w, id: "w1", label: "Window", offsetCm: 100 },
      { ...w, id: "w2", label: "Second window", offsetCm: 160 },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();

  const chip = page.getByTestId("notices-chip");
  const list = page.getByTestId("notices");
  await chip.waitFor();
  check(/2\s*things to look at/.test(await chip.innerText()), `${tag}: the chip counts both`);
  check(!(await list.isVisible()), `${tag}: the list starts folded`);
  await chip.click();
  await list.waitFor();
  check((await list.getByRole("listitem").count()) === 2, `${tag}: the chip opens the list`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${tag}-1-open.png` });
  const box = await list.boundingBox();
  check(box.x >= 0 && box.x + box.width <= page.viewportSize().width, `${tag}: the list fits on the screen`);
  await list.getByRole("button", { name: "Fold the list" }).click();
  check(!(await list.isVisible()) && (await chip.isVisible()), `${tag}: it folds away again`);

  await chip.click();
  await list.getByRole("button", { name: "Dismiss this suggestion" }).first().click();
  check((await list.getByRole("listitem").count()) === 1, `${tag}: one notice can be dismissed`);
  check(/1\s*thing to look at/.test(await chip.innerText()), `${tag}: the count goes down`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${tag}-2-one-dismissed.png` });
  await list.getByRole("button", { name: "Dismiss this suggestion" }).click();
  check(!(await chip.isVisible()) && !(await list.isVisible()), `${tag}: dismissing the last one clears the chip`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${tag}-3-clear.png` });
  await page.reload();
  await page.locator("canvas").first().waitFor();
  await page.waitForTimeout(500);
  check(!(await chip.isVisible()), `${tag}: they stay dismissed after a reload`);

  if (tag === "computer") {
    await page.getByRole("button", { name: /Dismissed suggestions \(2\)/ }).click();
    await page.getByRole("button", { name: "Show them all again" }).click();
    await chip.waitFor();
    check(!(await list.isVisible()), "computer: shown again, the list is still folded");
    await chip.click();
    await list.getByRole("button", { name: "Dismiss all" }).click();
    check(!(await chip.isVisible()), "computer: Dismiss all clears them in one go");
  }
  await context.close();
}

await Promise.all([run({ ...devices["Pixel 7"] }, "phone"), run({ viewport: { width: 1440, height: 900 } }, "computer")]);
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
