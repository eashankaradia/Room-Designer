// The walk: it starts on clear floor, the arrows on screen and the keyboard walk and turn, furniture is in the way,
// you can sit down and stand up again, and the side vision shows what is off to the sides.
// Usage: node tests/e2e/walk.mjs [baseUrl] [shotsDir] [desktop|phone|doors]
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { openPanel, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

async function open(options, change, arg) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && /shader|webgl|THREE/i.test(m.text()) && errors.push(m.text().slice(0, 400)));
  await page.addInitScript(() => {
    window.onWalk = (me) => (window.__me = me);
  });
  await page.goto(base);
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(change, arg);
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "walk");
  await page.waitForFunction(() => window.__me);
  await page.waitForTimeout(6000);
  return page;
}
const lounge = (data) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  Object.assign(raw.state.rooms[0], { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, ...data, furniture: data.furniture.filter((f) => f.category !== "person") });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
};
const me = (page) => page.evaluate(() => ({ ...window.__me }));
const until = (page, src) => page.waitForFunction(src, null, { timeout: 60000 });
async function hold(page, id, ms) {
  const b = await page.getByTestId(id).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
  await page.waitForTimeout(600);
}

async function walkAndSit(page, name) {
  const start = await me(page);
  check(start.y === 160, `eyes at 160 cm (${start.y})`);
  await page.screenshot({ path: `${shots}/${name}-start.png` });
  await hold(page, "walk-forward", 700);
  const on = await me(page);
  check(Math.hypot(on.x - start.x, on.z - start.z) > 10, `forward walks (${Math.round(Math.hypot(on.x - start.x, on.z - start.z))} cm)`);
  await hold(page, "walk-turnRight", 500);
  check((await me(page)).yaw > on.yaw + 0.1, "the right arrow turns right");
  await page.getByTestId("walk-sit").click();
  await page.getByTestId("walk-stand").waitFor();
  await page.waitForTimeout(2500);
  const sat = await me(page);
  check(sat.y > 95 && sat.y < 135, `sitting puts the eyes lower (${Math.round(sat.y)} cm)`);
  await page.screenshot({ path: `${shots}/${name}-seated.png` });
  await page.getByTestId("walk-stand").click();
  await until(page, () => window.__me.y === 160);
  await page.getByTestId("walk-stand").waitFor({ state: "detached" });
  check(true, "standing up again");
}

if (!which || which === "desktop") {
  const page = await open({ viewport: { width: 1280, height: 800 } }, lounge, fixture("people-room"));
  // tap the sofa in view, and the button offers that seat
  await page.mouse.click(410, 600);
  await page.getByRole("button", { name: "Sit here" }).click();
  await page.getByTestId("walk-stand").waitFor();
  check((await me(page)).z > 400, "sits on the sofa that was tapped");
  await page.keyboard.press("Escape");
  await page.getByTestId("walk-stand").click();
  await until(page, () => window.__me.y === 160);
  await page.getByTestId("walk-stand").waitFor({ state: "detached" });
  await walkAndSit(page, "desktop");
  // walking off gets you up, and the keyboard does what the arrows on screen do
  await page.getByTestId("walk-sit").click();
  await page.getByTestId("walk-stand").waitFor();
  await page.keyboard.down("ArrowUp");
  await until(page, () => window.__me.y === 160);
  await page.keyboard.up("ArrowUp");
  check(true, "walking off from a seat stands up first");
  await page.getByTestId("side-vision-size").click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${shots}/desktop-side-big.png` });
  await page.getByTestId("side-vision").getByRole("button", { name: "Fold the side vision away" }).click();
  await page.getByTestId("side-vision-folded").waitFor();
  await page.close();
}

if (!which || which === "phone") {
  const page = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, lounge, fixture("people-room"));
  await walkAndSit(page, "phone");
  await page.close();
}

if (!which || which === "doors") {
  // a home whose lounge has an open door and a window: both show the right thing at the side
  const page = await open(
    { viewport: { width: 1280, height: 800 } },
    (home) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const projectId = raw.state.rooms[0].projectId;
      const mirror = { id: "mir", name: "Mirror", category: "mirror", modelKind: "procedural", xCm: 2, zCm: 150, elevationCm: 60, rotationDeg: 270, widthCm: 90, depthCm: 3, heightCm: 130, color: "#c9a24a", accentColor: "#c9a24a", params: {} };
      const rooms = home.map((r) => ({ ...raw.state.rooms[0], ...r, projectId, furniture: r.furniture.filter((f) => f.category !== "person") }));
      rooms[0].furniture.push(mirror);
      const view = (id, target) => ({ id, name: id, mode: "walk", projection: "perspective", position: [1.6, 1.6, -1.2], target, createdAt: new Date().toISOString() });
      rooms[0].views = [view("At the door", [4, 1.6, -1.4]), view("Away from it", [1.6, 1.6, -5])];
      raw.state.rooms = rooms;
      raw.state.activeRoomId = rooms[0].id;
      raw.version = 6; // the upgrade links doors drawn in two rooms
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    },
    (() => {
      const h = fixture("live-home");
      return Array.isArray(h) ? h : (h.rooms ?? h);
    })(),
  );
  await page.getByTestId("side-vision-size").click();
  for (const name of ["At the door", "Away from it"]) {
    await openPanel(page, "settings");
    await page.getByRole("button", { name: "Saved views" }).click();
    await page.getByRole("menuitem", { name }).first().click();
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/${name.replace(/ /g, "-").toLowerCase()}.png` });
  }
  // through the open door, into the room behind it
  await page.getByTestId("side-vision-size").click();
  await openPanel(page, "settings");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: "At the door" }).first().click();
  await page.waitForTimeout(3000);
  const active = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.activeRoomId);
  const from = await active();
  const box = await page.locator("canvas").first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId("walk-panel").screenshot({ path: `${shots}/door-panel.png` });
  await page.getByTestId("walk-panel").getByRole("button", { name: /^Go to the/ }).click();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${shots}/next-room.png` });
  check((await active()) !== from, "goes through the door into the next room");
  check((await me(page)).y === 160, "standing up, at eye level");
  {
  }
  await page.close();
}

check(!errors.length, `no errors ${errors.join("\n")}`);
await browser.close();
