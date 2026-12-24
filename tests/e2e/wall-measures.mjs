// Drawing and reshaping a room: every wall shows its length on the plan, and tapping
// the length types a new one, with the walls following as you type.
// Usage: node tests/e2e/wall-measures.mjs [baseUrl] [screenshotDir] [desktop|phone]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3];
const only = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

for (const phone of [false, true]) {
  if (only && only !== (phone ? "phone" : "desktop")) continue;
  const name = phone ? "phone" : "desktop";
  console.log(`--- ${name}`);
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${name}-${n}.png` });
  const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
  const plan = page.getByTestId("floor-plan");
  const labels = () => plan.locator("[data-measure]").evaluateAll((els) => els.map((e) => e.textContent.trim()));
  const box = page.getByTestId("wall-length").getByRole("textbox");
  const tap = (x, y) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const tapLabel = async (l) => {
    // the finger-sized target of the wall with this length
    const b = await l.boundingBox();
    await tap(b.x + b.width / 2, b.y + b.height / 2);
    await box.waitFor();
  };

  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await plan.waitFor();
  await page.waitForTimeout(400);
  check((await labels()).length === 4, `a new rectangle shows all four walls (${await labels()})`);

  // ---- drawing
  await page.getByRole("button", { name: "Draw the walls" }).click();
  await page.waitForTimeout(400);
  const bar = await page.getByTestId("shape-toolbar").boundingBox();
  const area = await plan.boundingBox();
  const corner = async (i) => {
    const r = await page.getByTestId("draw-layer").locator("circle").nth(i).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const w = Math.min(260, area.width * 0.42), h = Math.min(200, area.height * 0.25);
  // the plan can shift to keep the drawing in view, so each corner is placed from the last one
  await tap(area.x + area.width * 0.3, bar.y + bar.height + 90);
  await page.waitForTimeout(200);
  let at = await corner(0);
  await tap(at[0] + w, at[1]);
  await page.waitForTimeout(200);
  at = await corner(1);
  await tap(at[0], at[1] + h);
  await page.waitForTimeout(150);
  check((await labels()).length === 2, `each drawn wall shows its length (${await labels()})`);
  await shot("1-drawing");

  const before = await labels();
  await tapLabel(plan.locator('[data-measure="0"]'));
  check((await box.inputValue()) + " cm" === before[0], "tapping a length opens it to type");
  await box.fill("425");
  await page.waitForTimeout(100);
  const live = await page.getByTestId("draw-layer").locator("polyline").getAttribute("points");
  const [a, b, c] = live.split(" ").map((p) => p.split(",").map(Number));
  check(Math.abs(b[0] - a[0] - 425) < 0.2 && Math.abs(c[0] - b[0]) < 0.2, "the wall follows before Enter, and the next wall moves with it");
  await shot("2-typing");
  await box.press("Escape");
  check(JSON.stringify(await labels()) === JSON.stringify(before), "Escape puts the wall back");
  await tapLabel(plan.locator('[data-measure="0"]'));
  await box.fill("425");
  {
    const p2 = await corner(2);
    await tap(p2[0] - 60, p2[1] + 40);
  }
  await page.waitForTimeout(150);
  check((await box.count()) === 0 && JSON.stringify(await labels()) === JSON.stringify(["425 cm", before[1]]), `tapping away keeps it, without adding a corner (${await labels()})`);
  await tapLabel(plan.locator('[data-measure="1"]'));
  await box.fill("3");
  await box.press("Enter");
  check(await page.getByText("Type a length from 10 to 5000 cm.").isVisible(), "a length that's too short says so");
  await box.fill("310,5");
  await box.press("Enter");
  check((await labels())[1] === "310.5 cm", "a decimal comma works");
  await tapLabel(plan.locator('[data-measure="1"]'));
  await box.fill("310");
  await box.press("Enter");

  if (phone) {
    const p2 = await corner(2), p0 = await corner(0);
    await tap(p0[0], p2[1]);
  } else {
    // point left and type
    const p2 = await corner(2);
    await page.mouse.move(p2[0] - 150, p2[1]);
    await page.waitForTimeout(100);
    await page.keyboard.press("4");
    await box.waitFor();
    await page.keyboard.type("25");
    await shot("3-type-next-wall");
    await page.keyboard.press("Enter");
    check((await plan.count()) === 1, "number keys don't switch the view while drawing");
  }
  await page.waitForTimeout(150);
  check((await labels()).length === 3 && (await labels())[2] === "425 cm", `the third wall (${await labels()})`);
  await tap(...(await corner(0)));
  await page.waitForTimeout(500);
  let r = await room();
  check(r.lengthCm === 425 && r.widthCm === 310, `closing the room keeps the typed sizes (${r.lengthCm} x ${r.widthCm})`);

  // ---- reshaping
  check((await labels()).length === 4, `the finished room shows every wall (${await labels()})`);
  await tapLabel(plan.locator('[data-measure="east"]'));
  await box.fill("360");
  await page.waitForTimeout(100);
  check((await room()).widthCm === 310, "nothing is saved while typing");
  check((await labels()).includes("360 cm"), "the opposite wall's length follows while typing");
  await shot("4-reshape");
  await box.press("Enter");
  await page.waitForTimeout(300);
  check((await room()).widthCm === 360, "Enter saves it");
  if (!phone) {
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(200);
    check((await room()).widthCm === 310, "one undo takes it back");
  }
  await page.getByTestId("shape-toolbar").getByRole("button", { name: "L-shape" }).click();
  await page.waitForTimeout(300);
  check((await labels()).length === 6, `an L-shape shows six walls (${await labels()})`);
  await shot("5-l-shape");
  const saved = JSON.stringify((await room()).shape);
  const notch = plan.locator("[data-measure]").nth(2);
  await tapLabel(notch);
  await box.fill("600");
  await box.press("Enter");
  check(await page.getByText("The walls would cross at that length.").isVisible(), "a length that would cross walls is refused");
  await box.press("Escape");
  check(JSON.stringify((await room()).shape) === saved, "and the room is left alone");
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log("wall-measures e2e passed");
