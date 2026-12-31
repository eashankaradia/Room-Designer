// A wall swapped for a handrail over the stairs, and a balcony outside upstairs doors: in the room, walking, on the plans and in the whole house.
// Usage: node tests/e2e/wall-rail.mjs [baseUrl] [shotsDir] [over|side|hall|balcony|house|open|openHouse|phone]
import { chromium, devices } from "playwright-core";
import { openPanel, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const E = Math.PI / 2;
const desktop = { viewport: { width: 1280, height: 800 } };

/** A hall with stairs, and beside the space over them an L-shaped landing; a bedroom with French doors in its outside wall. */
async function home(options, active, rails = [], around = false) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(60000);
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
    ([active, rails, around]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const k = raw.state.rooms[0];
      const from = structuredClone(k);
      const make = (id, name, patch) => {
        const r = Object.assign(structuredClone(from), { id, name, ceilingHeightCm: 228, wallThicknessCm: 12, features: [], furniture: [], ...patch });
        r.features.push(...rails.filter((x) => x.room === id).map((x) => x.f));
        for (const d of r.designs ?? []) d.furniture = structuredClone(r.furniture);
        return r;
      };
      const stairs = { id: "stairs", name: "Staircase", category: "staircase", modelKind: "procedural", locked: false, owned: false, elevationCm: 0, rotationDeg: 90, xCm: 261.5, zCm: 155, widthCm: 90, depthCm: 270, heightCm: 228, color: "#f1ede4", accentColor: "#8a5f3c", params: { banister: "left" } };
      const door = { type: "window", style: "frenchDoors", id: "fd", label: "French doors", wall: "east", offsetCm: 75, widthCm: 150, heightCm: 205, elevationCm: 0, sillDepthCm: 0, frameColor: "#f4f4f2", paneRows: 1, paneColumns: 1, leaves: 2, swing: "inward", openAngleDeg: 0 };
      const L = [[195, 322], [120, 322], [120, 82], [0, 82], [0, 0], [195, 0]].map(([xCm, zCm]) => ({ xCm, zCm }));
      raw.state.rooms = [
        make("hall", "Hall", { lengthCm: 400, widthCm: 200, house: { xCm: 100, zCm: -212, rotationDeg: 0, level: 0 }, furniture: [stairs] }),
        make("up", "Landing", { lengthCm: 195, widthCm: 322, house: { xCm: 392, zCm: -224, rotationDeg: 0, level: 1 }, shape: { points: L, wallIds: ["south", "side", "over", "west", "north", "east"] } }),
        make("bed", "Bedroom", { lengthCm: 350, widthCm: 300, house: { xCm: 600, zCm: -224, rotationDeg: 0, level: 1 }, features: [door] }),
        make("below", "Lounge", { lengthCm: 438, widthCm: 300, house: { xCm: 512, zCm: -224, rotationDeg: 0, level: 0 } }),
      ];
      if (around) {
        const pts = (list) => ({ points: list.map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: list.map((_, i) => `w${i}`) });
        const at = (xCm, zCm, level, rotationDeg = 0) => ({ xCm, zCm, level, rotationDeg });
        raw.state.rooms.splice(2, 2,
          make("bed1", "Bedroom 1", { lengthCm: 315, widthCm: 412, house: at(100, -424, 1), shape: pts([[0, 0], [280, 0], [280, 200], [315, 200], [315, 290], [125, 290], [125, 412], [0, 412]]) }),
          make("master", "Master", { lengthCm: 500, widthCm: 320, house: at(0, 0, 1, 180), shape: pts([[0, 220], [120, 220], [120, 0], [500, 0], [500, 320], [0, 320]]) }),
          make("bath", "Bathroom", { lengthCm: 220, widthCm: 188, house: at(392, -424, 1) }),
          make("bed2", "Bedroom 2", { lengthCm: 244, widthCm: 357, house: at(599, -424, 1) }),
          make("dress", "Dressing", { lengthCm: 280, widthCm: 375, house: at(599, 0, 1) }),
          make("living", "Living", { lengthCm: 500, widthCm: 320, house: at(0, 0, 0) }),
          make("kitchen", "Kitchen", { lengthCm: 330, widthCm: 744, house: at(512, -424, 0) }),
        );
      }
      raw.state.activeRoomId = active;
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    },
    [active, rails, around],
  );
  await page.reload();
  await page.locator("canvas").first().waitFor();
  return page;
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
async function stand(page, name, x, z, heading, pitch) {
  await toView(page, "walk");
  await page.waitForFunction(() => window.__me);
  await page.waitForTimeout(2000);
  for (let i = 0; i < 2; i++) {
    await page.evaluate((p) => Object.assign(window.__me, p), { x, z, yaw: heading, pitch });
    if (!i) await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(i ? 3000 : 300);
  }
  await page.screenshot({ path: `${shots}/${name}.png` });
}
/** Tap a wall on the plan, then a button in its panel. */
async function onWall(page, wall, button) {
  await toView(page, "plan");
  await page.waitForTimeout(500);
  await page.locator(`[data-select="wall:${wall}"]`).first().dispatchEvent("click");
  const b = page.getByRole("button", { name: button, exact: true });
  if ((page.viewportSize()?.width ?? 0) < 700) await page.getByRole("button", { name: "Toggle properties" }).first().click().catch(() => {});
  await b.click();
  await page.waitForTimeout(500);
}
const railing = (wall, offsetCm, widthCm) => ({ type: "railing", id: `r-${wall}`, label: "Handrail", wall, offsetCm, widthCm, heightCm: 90, elevationCm: 0, rail: { accentColor: "#f4f1ea", finish: { accent: "plain" }, params: { railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap", banister: "right" } } });

/** Two walls of the landing opened up, meeting in a corner over the stairs, with a door left in one of them. */
const joined = [{ room: "up", f: railing("over", 0, 120) }, { room: "up", f: railing("side", 98, 142) }];

const runs = {
  async over() {
    const page = await home(desktop, "up");
    await onWall(page, "over", "Swap for a handrail");
    const f = (await saved(page)).find((r) => r.id === "up").features[0];
    check(f?.type === "railing" && f.widthCm === 120 && !f.outside, "the whole wall became a handrail");
    check(/Looks down on the stairs/.test(await page.getByTestId("wall-rail").textContent()), "and the panel knows what it looks down on");
    await page.screenshot({ path: `${shots}/over-plan.png` });
    await toView(page, "dollhouse");
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${shots}/over-doll.png` });
    await stand(page, "over-walk", 40, 25, Math.PI - 0.5, 0.65);
    await toView(page, "plan");
    await page.getByRole("button", { name: "Undo" }).first().click();
    check((await saved(page)).find((r) => r.id === "up").features.length === 0, "undo puts the wall back");
    await page.close();
  },
  async side() {
    const page = await home(desktop, "up", [{ room: "up", f: railing("side", 0, 240) }, { room: "up", f: railing("over", 0, 120) }]);
    await stand(page, "side-walk", 175, 250, -E + 0.6, 0.45);
    await stand(page, "side-corner", 170, 30, -E - 0.75, 0.45);
    await page.close();
  },
  async hall() {
    const page = await home(desktop, "hall", [{ room: "up", f: railing("side", 0, 240) }, { room: "up", f: railing("over", 0, 120) }]);
    await stand(page, "hall-up", 60, 60, E + 0.45, -0.35);
    await page.close();
  },
  async balcony() {
    const page = await home(desktop, "bed");
    await onWall(page, "east", "Balcony");
    const f = (await saved(page)).find((r) => r.id === "bed").features.find((x) => x.type === "balcony");
    check(f && f.offsetCm + f.widthCm / 2 === 150, "a balcony is centred on the doors");
    await page.screenshot({ path: `${shots}/balcony-plan.png` });
    await stand(page, "balcony-walk", 200, 150, E, 0.15);
    await page.close();
  },
  async house() {
    const bal = { ...railing("east", 30, 240), type: "balcony", id: "bal", depthCm: 120, heightCm: 110, floorColor: "#b9b4aa" };
    const page = await home(desktop, "up", [{ room: "up", f: railing("over", 0, 120) }, { room: "up", f: railing("side", 0, 240) }, { room: "bed", f: bal }]);
    await openPanel(page, "home");
    await page.getByRole("button", { name: "Open the house view" }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/house-plan.png` });
    await page.getByRole("radio", { name: "All rooms in 3D" }).click();
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/house-3d.png` });
    await page.getByRole("radiogroup", { name: "Floor shown" }).getByRole("radio", { name: "First floor" }).click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${shots}/house-first.png` });
    await page.getByRole("radio", { name: "Exterior" }).click();
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${shots}/house-exterior.png` });
    await page.close();
  },
  async open() {
    const page = await home(desktop, "up", joined, true);
    const shot = (n) => page.screenshot({ path: `${shots}/open-${n}.png` });
    const box = await page.locator("canvas").first().boundingBox();
    const turn = async (dx) => {
      await page.mouse.move(box.x + 300, box.y + 600);
      await page.mouse.down();
      await page.mouse.move(box.x + 300 + dx, box.y + 600, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(1500);
    };
    await toView(page, "dollhouse");
    await page.waitForTimeout(3000);
    await shot("room-0");
    for (const i of [1, 2, 3]) {
      await turn(190);
      await shot(`room-${i}`);
    }
    // a wall that is only a handrail has nothing to draw a box round, picked or not
    await toView(page, "plan");
    await page.waitForTimeout(800);
    await shot("room-plan");
    await page.locator('[data-select="feature:r-over"]').first().dispatchEvent("click");
    await toView(page, "dollhouse");
    await page.waitForTimeout(3000);
    await shot("picked");
    await stand(page, "open-walk", 60, 30, Math.PI - 0.6, 0.3);
    await stand(page, "open-walk-2", 170, 290, -E + 0.9, 0.2);
    await stand(page, "open-walk-3", 170, 40, Math.PI + 0.75, 0.1);
    await page.close();
  },
  async openHouse() {
    const page = await home(desktop, "up", joined, true);
    await openPanel(page, "home");
    await page.getByRole("button", { name: "Open the house view" }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/open-plan.png` });
    await page.getByRole("radio", { name: "All rooms in 3D" }).click();
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/open-house.png` });
    await page.getByRole("radiogroup", { name: "Floor shown" }).getByRole("radio", { name: "First floor" }).click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${shots}/open-first.png` });
    await page.close();
  },
  async phone() {
    const page = await home({ ...devices["iPhone 13"] }, "up");
    await onWall(page, "over", "Swap for a handrail");
    check((await saved(page)).find((r) => r.id === "up").features.length === 1, "phone: swapped in two taps");
    await page.screenshot({ path: `${shots}/phone-panel.png` });
    await page.close();
  },
};
try {
  for (const [name, run] of Object.entries(runs)) if (!which || which === name) await run();
  check(!errors.length, "no errors on the page " + errors.join("\n"));
} finally {
  await browser.close();
}
