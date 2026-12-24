// TV panels: add one behind the TV, design it, move it with the TV on it, fit it, take it away; on a desktop and a phone.
// Usage: node tests/e2e/tv-panel.mjs [baseUrl] [shotsDir] [desktop|phone]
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
  const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
  const piece = async (c) => (await furniture()).find((f) => f.category === c);
  const near = (a, b) => Math.abs(a - b) < 0.2;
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
    r.features = [{ id: "win", type: "window", label: "Window", wall: "west", offsetCm: 70, elevationCm: 60, widthCm: 170, heightCm: 140, paneRows: 2, paneColumns: 3, frameColor: "#f6f4ef", sillDepthCm: 4 }];
    r.furniture = [
      { ...b, id: "unit", name: "TV unit", category: "tvUnit", xCm: 210, zCm: 20, elevationCm: 0, widthCm: 180, depthCm: 40, heightCm: 50, color: "#b58d62", accentColor: "#2d2a27", params: { fronts: "mixed", sections: 3, legs: "metal" } },
      { ...b, id: "tv", name: "TV", category: "tv", xCm: 210, zCm: 3, elevationCm: 72, widthCm: 123.8, depthCm: 6, heightCm: 70.5, color: "#111111", accentColor: "#2b2826", params: { screenInches: 55, tvMount: "wall", tvOn: false } },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    if (ortho) {
      ui.state.projection = "orthographic";
      ui.state.settings = { ...ui.state.settings, realisticLighting: true, sky: "sunny" };
    }
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, phone);
  await page.reload();
  await page.locator("canvas").waitFor();

  // work in the plan, which is quick to draw
  await toView(page, "plan");
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill("tv panel");
  await page.getByRole("menuitem", { name: /Slatted TV panel/ }).waitFor();
  await page.screenshot({ path: `${shots}/tv-panel-${name}-menu.png` });
  await page.getByRole("menuitem", { name: /Slatted TV panel/ }).click();
  await page.waitForTimeout(400);
  let [panel, tv] = [await piece("tvPanel"), await piece("tv")];
  check(near(panel.xCm, 210) && panel.elevationCm >= 50, "the panel goes behind the TV, above the unit");
  check(near(tv.zCm - tv.depthCm / 2, panel.depthCm), "the TV hangs on the front of the panel");

  const design = page.getByTestId("tv-panel-design");
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
  await design.waitFor();
  await design.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/tv-panel-${name}-design.png` });
  for (const [style, look] of [["Fluted", "Walnut"], ["Slabs", "White marble"], ["Panelled", "Sage paint"], ["Padded", "Cream bouclé"], ["Plain", "Travertine"], ["Slats", "Oak"]]) {
    await design.getByRole("button", { name: style, exact: true }).click();
    await design.getByRole("button", { name: look, exact: true }).click();
  }
  await design.getByRole("button", { name: "Slabs", exact: true }).click();
  await design.getByRole("button", { name: "White marble" }).click();
  panel = await piece("tvPanel");
  check(panel.params.panelStyle === "slabs" && panel.finish.main === "marble" && panel.color === "#efebe5", "style and material change with a tap");
  await design.getByText("Side to side").click();
  check((await piece("tvPanel")).params.panelAcross === true, "the pattern can run side to side");
  await design.getByText("Up and down").click();
  await design.getByRole("button", { name: "Slats", exact: true }).click();
  await design.getByRole("button", { name: "Oak", exact: true }).click();

  await design.getByRole("button", { name: "Floor to ceiling" }).click();
  await page.waitForTimeout(300);
  panel = await piece("tvPanel");
  const unit = await piece("tvUnit");
  check(panel.elevationCm === 0 && panel.heightCm === 240, "floor to ceiling");
  check(near(unit.zCm, 20 + panel.depthCm), "the TV unit stands in front of the panel");
  check((await piece("tv")).elevationCm === 72, "the TV stays where it was when the panel is resized");

  if (phone) await page.getByRole("button", { name: "Close properties" }).click();
  await toView(page, "dollhouse");
  await page.waitForTimeout(6000);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/tv-panel-${name}-3d.png` });

  if (!phone) {
    await toView(page, "plan");
    await page.locator(`[data-select="furniture:${panel.id}"]`).first().click({ force: true, position: { x: 4, y: 1 } });
    await page.getByTestId("piece-toolbar").waitFor();
    const before = await piece("tv");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(300);
    const [p2, t2] = [await piece("tvPanel"), await piece("tv")];
    check(p2.xCm > panel.xCm && near(t2.xCm - before.xCm, p2.xCm - panel.xCm), "moving the panel takes the TV along");
    await page.keyboard.press("Delete");
    await page.waitForTimeout(300);
    check(!(await piece("tvPanel")) && near((await piece("tv")).zCm, 3) && near((await piece("tvUnit")).zCm, 20), "without the panel, the TV and unit go back to the wall");
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
    check(!!(await piece("tvPanel")) && near((await piece("tv")).zCm, 3 + panel.depthCm), "undo brings it all back in one step");
  }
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
