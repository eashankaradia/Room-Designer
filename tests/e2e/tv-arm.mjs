// Pull-out TV brackets: choose one, pull it out, turn it, face the sofa, push it back; on a desktop and a phone.
// Usage: node tests/e2e/tv-arm.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const only = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

async function run(name, options) {
  const phone = !!options.isMobile;
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const tv = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.category === "tv"));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate((ortho) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 420, widthCm: 340, ceilingHeightCm: 240 });
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0 };
    r.features = [];
    r.furniture = [
      { ...b, id: "unit", name: "TV unit", category: "tvUnit", xCm: 210, zCm: 20, elevationCm: 0, widthCm: 180, depthCm: 40, heightCm: 50, color: "#b58d62", accentColor: "#2d2a27", params: { fronts: "mixed", sections: 3, legs: "metal" } },
      { ...b, id: "tv", name: "TV", category: "tv", xCm: 210, zCm: 3, elevationCm: 72, widthCm: 123.8, depthCm: 6, heightCm: 70.5, color: "#111111", accentColor: "#2b2826", params: { screenInches: 55, tvMount: "wall", tvOn: true } },
      { ...b, id: "sofa", name: "Sofa", category: "sofa", xCm: 90, zCm: 280, elevationCm: 0, rotationDeg: 180, widthCm: 170, depthCm: 90, heightCm: 80, color: "#8b9a86", accentColor: "#3a2f28", params: { sections: 2, seatHeightCm: 45 } },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    if (ortho) ui.state.projection = "orthographic";
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, phone);
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "plan");
  const onPlan = page.locator('[data-select="furniture:tv"]').first();
  await onPlan.click({ force: true });
  await page.getByTestId("piece-toolbar").waitFor();
  check((await page.getByTestId("tv-pull").count()) === 0, "a TV flat on the wall has no pull-out button");
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
  await page.getByRole("radiogroup", { name: "TV mount" }).or(page.getByLabel("TV mount")).first().getByText("Pull-out").click();
  await page.waitForTimeout(300);
  let t = await tv();
  check(t.params.tvArm && t.params.tvPulled && t.depthCm === 10 && t.zCm === 5 && t.xCm === 210, "choosing the bracket pulls the TV out where it hangs");

  const section = page.getByTestId("tv-arm-section");
  await section.getByLabel(/Out from the wall/).fill("55");
  await section.getByLabel(/Out from the wall/).press("Enter");
  await section.getByRole("button", { name: "Turn the TV to the left" }).click();
  await page.waitForTimeout(200);
  t = await tv();
  check(t.params.tvOutCm === 55 && t.params.tvTurnDeg === 10, "how far out and which way can be set");
  await section.getByRole("button", { name: "Face the sofa" }).click();
  await page.waitForTimeout(200);
  t = await tv();
  check(t.params.tvTurnDeg > 20 && /left/.test(await section.getByTestId("tv-facing").innerText()), "it turns to face the sofa");
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/tv-arm-${name}-options.png` });
  if (phone) await page.getByRole("button", { name: "Close properties" }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/tv-arm-${name}-plan.png` });
  await toView(page, "dollhouse");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${shots}/tv-arm-${name}-3d.png` });

  await page.getByTestId("tv-pull").click();
  await page.waitForTimeout(300);
  check(!(await tv()).params.tvPulled, "the toolbar pushes it back");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/tv-arm-${name}-back.png` });
  await page.getByTestId("tv-pull").click();
  await page.waitForTimeout(300);
  const again = await tv();
  check(again.params.tvPulled && again.params.tvOutCm === 55 && again.params.tvTurnDeg === t.params.tvTurnDeg, "and pulls it out to the same place");
  check(errors.length === 0, `no page errors on ${name}` + (errors.length ? ": " + errors.join(" | ") : ""));
}

try {
  const runs = {
    desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
    phone: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  };
  await Promise.all(Object.entries(runs).filter(([n]) => !only || n === only).map(([n, o]) => run(n, o)));
} finally {
  await browser.close();
}
