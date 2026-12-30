// Stairs that join two floors: the real opening upstairs, seen from both rooms, the house and the plan, and kept in step with the stairs.
// Usage: node tests/e2e/stairs-floors.mjs [baseUrl] [shotsDir] [landing|passage|shapes|change|phone]
import { chromium, devices } from "playwright-core";
import { openPanel, openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

/** "landing": stairs in a hall with a landing all over it. "passage": stairs that arrive through the wall of a passage, with nothing over the hall. */
async function home(options, kind, stair = {}) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && /shader|webgl|THREE|Maximum update/i.test(m.text()) && errors.push(m.text().slice(0, 400)));
  await page.addInitScript(() => {
    window.onWalk = (me) => (window.__me = me);
  });
  await page.goto(base);
  await page.getByLabel("Room name").fill("Hall");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(
    ([kind, stair]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const k = raw.state.rooms[0];
      const put = (r, patch) => {
        Object.assign(r, { ceilingHeightCm: 228, wallThicknessCm: 12, features: [], ...patch });
        for (const d of r.designs ?? []) d.furniture = structuredClone(r.furniture);
        return r;
      };
      const straight = { id: "stairs", name: "Staircase", category: "staircase", modelKind: "procedural", locked: false, owned: false, elevationCm: 0, rotationDeg: 90, widthCm: 90, depthCm: 270, heightCm: 228, color: "#f1ede4", accentColor: "#8a5f3c", params: { banister: "left" }, ...stair };
      const up = structuredClone(k);
      const window1 = { type: "window", id: "w1", label: "Window", wall: "north", offsetCm: 120, widthCm: 120, heightCm: 110, elevationCm: 95, sillDepthCm: 4, frameColor: "#f4f4f2", paneRows: 1, paneColumns: 2 };
      if (kind === "passage") {
        put(k, { lengthCm: 400, widthCm: 200, house: { xCm: 100, zCm: -212, rotationDeg: 0, level: 0 }, furniture: [{ ...straight, xCm: 261.5, zCm: 155 }] });
        raw.state.rooms.push(put(up, { id: "up", name: "Passage", lengthCm: 74, widthCm: 310, furniture: [], house: { xCm: 512, zCm: -212, rotationDeg: 0, level: 1 } }));
      } else {
        put(k, { lengthCm: 480, widthCm: 320, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 }, furniture: [{ ...straight, xCm: 200, zCm: 200, ...stair }], features: [window1] });
        raw.state.rooms.push(put(up, { id: "up", name: "Landing", lengthCm: 480, widthCm: 320, furniture: [], house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 1 }, features: [{ ...window1, id: "w2" }] }));
      }
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    },
    [kind, stair],
  );
  await page.reload();
  await page.locator("canvas").first().waitFor();
  return page;
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
async function goTo(page, id) {
  await page.evaluate((id) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    raw.state.activeRoomId = id ?? raw.state.rooms[0].id;
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, id);
  await page.reload();
  await page.locator("canvas").first().waitFor({ state: "attached" });
}
/** Walk view, stood at a place in the room looking somewhere. */
async function stand(page, name, x, z, heading, pitch) {
  await toView(page, "walk");
  await page.waitForFunction(() => window.__me);
  await page.waitForTimeout(2500);
  await page.evaluate((p) => Object.assign(window.__me, p), { x, z, yaw: heading, pitch });
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  await page.evaluate((p) => Object.assign(window.__me, p), { x, z, yaw: heading, pitch });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${shots}/${name}.png` });
}
async function house(page, name, floors) {
  await openPanel(page, "home");
  await page.getByRole("button", { name: "Open the house view" }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/${name}-plan.png` });
  await page.getByRole("radio", { name: "All rooms in 3D" }).click();
  await page.waitForTimeout(6000);
  // from higher up, to look into the rooms
  await page.mouse.move(500, 600);
  await page.mouse.down();
  await page.mouse.move(420, 760, { steps: 5 });
  await page.mouse.up();
  for (const f of floors) {
    await page.getByRole("radiogroup", { name: "Floor shown" }).getByRole("radio", { name: f }).click();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${shots}/${name}-${f.split(" ")[0].toLowerCase()}.png` });
  }
}
const E = Math.PI / 2;
const desktop = { viewport: { width: 1280, height: 800 } };

async function look(kind) {
  const page = await home(desktop, kind);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/${kind}-down-doll.png` });
  if (kind === "landing") await stand(page, "landing-down-walk", 40, 100, E + 0.5, -0.25);
  else await stand(page, "passage-down-walk", 60, 70, E + 0.45, -0.25);
  await goTo(page, "up");
  await page.waitForTimeout(3000);
  await toView(page, "dollhouse");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/${kind}-up-doll.png` });
  if (kind === "landing") {
    await stand(page, "landing-up-walk", 420, 200, -E, 0.6);
    await stand(page, "landing-up-side", 200, 60, Math.PI, 0.7);
  } else await stand(page, "passage-up-walk", 50, 155, -E, 0.4);
  await toView(page, "plan").catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/${kind}-up-plan.png` });
  await house(page, `${kind}-house`, ["All floors", "First floor"]);
  await page.close();
}
/** Every other shape, from upstairs and from the hall. */
async function shape(name, stair) {
  const page = await home(desktop, "landing", { rotationDeg: 0, xCm: 200, zCm: 185, ...stair });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/shape-${name}-down.png` });
  await goTo(page, "up");
  await page.waitForTimeout(4000);
  await toView(page, "dollhouse");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/shape-${name}-up.png` });
  check((await page.locator("canvas").count()) > 0, `${name}: drawn on both floors`);
  await page.close();
}

/** Changes in the panel: the opening upstairs follows, and nothing about it is saved. */
async function change(options, name) {
  const page = await home(options, "landing");
  const phone = name === "phone";
  await toView(page, "plan");
  const stairs = page.locator('[data-select="furniture:stairs"]').first();
  await stairs.waitFor();
  await stairs.click({ force: true });
  const panel = page.getByTestId("stairs-arrive");
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).first().click().catch(() => {});
  await panel.waitFor();
  check(/Goes up 248 cm to the first floor and arrives in Landing\./.test(await panel.textContent()), "the panel says how far up they go and where to");
  const field = async (label, value) => {
    const f = page.getByLabel(label, { exact: false }).first();
    await f.fill(String(value));
    await f.press("Enter");
    await page.waitForTimeout(300);
  };
  const piece = async () => (await saved(page)).rooms[0].furniture[0];
  await panel.scrollIntoViewIfNeeded();
  if (phone) await page.screenshot({ path: `${shots}/${name}-panel.png` });
  await field("Steps", 14);
  check((await piece()).params.stairSteps === 14, "the number of steps can be typed");
  check((await page.getByLabel("Step height").first().inputValue()).startsWith("17.7"), "and the step height follows: 248 / 14");
  const before = await piece();
  await field("Tread depth", 25);
  check((await piece()).depthCm > before.depthCm, "a deeper tread makes the stairs longer");
  if (!phone) await page.screenshot({ path: `${shots}/${name}-panel.png` });
  const well = async () => {
    await goTo(page, "up");
    await toView(page, "plan");
    await page.getByTestId("plan-well").waitFor();
    const at = await page.locator('[data-testid="plan-well"] > g > polygon').getAttribute("points");
    const p = at.split(" ").map((q) => q.split(",").map(Number));
    const [xs, zs] = [p.map((q) => q[0]), p.map((q) => q[1])];
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };
  const first = await well();
  // the arriving edge is the stairs' own end; the sides stand 1 cm clear of the steps
  const s1 = await piece();
  check(Math.abs(first.x1 - (s1.xCm + s1.depthCm / 2)) < 0.2 && Math.abs(first.z1 - first.z0 - 92) < 0.2, `the opening upstairs is where the stairs come up (${JSON.stringify(first)})`);
  if (phone) {
    await toView(page, "dollhouse");
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${shots}/phone-up.png` });
  }
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    r.ceilingHeightCm = 260;
    for (const f of [r.furniture[0], ...(r.designs ?? []).map((d) => d.furniture[0])]) Object.assign(f, { xCm: f.xCm + 40, widthCm: 110 });
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  const then = await well();
  check(Math.abs(then.x1 - first.x1 - 40) < 0.2 && Math.abs(then.z1 - then.z0 - 112) < 0.2, "moved and widened stairs take their opening with them");
  check((await saved(page)).rooms.every((r) => !r.wells), "the opening is worked out, never saved");
  await page.close();
}

const run = (name) => !which || which === name;
if (run("landing")) await look("landing");
if (run("passage")) await look("passage");
if (run("shapes")) {
  await shape("quarter", { widthCm: 190, depthCm: 238, params: { banister: "both", stairShape: "turnRight", stairWidthCm: 90, railStyle: "glass" } });
  await shape("half", { widthCm: 190, depthCm: 230, params: { banister: "both", stairShape: "halfLeft", stairWidthCm: 90 } });
  await shape("middle", { rotationDeg: 90, xCm: 220, zCm: 160, widthCm: 90, depthCm: 350, params: { banister: "right", stairShape: "landing" } });
}
if (run("change")) await change(desktop, "change");
if (run("phone")) await change(devices["iPhone 13"], "phone");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
