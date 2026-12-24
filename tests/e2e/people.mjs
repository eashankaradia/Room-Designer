// People live in the room: Girl and Guy come from the Add menu, their height is set in feet and inches,
// and they walk, sit, look in mirrors, open doors and talk without anything being saved or rebuilt.
// Usage: node tests/e2e/people.mjs [baseUrl] [shotsDir] [desktop|chairs|add|phone]
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

async function open(options, ui, room = "people-room") {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.addInitScript(() => {
    window.onRoomPeople = (c) => (window.__people = c);
    window.__gpu = { shaders: 0, clears: 0, frames: 0 };
    const P = WebGL2RenderingContext.prototype;
    const link = P.linkProgram;
    P.linkProgram = function (...a) {
      window.__gpu.shaders++;
      return link.apply(this, a);
    };
    const clear = P.clear;
    P.clear = function (...a) {
      window.__gpu.clears++;
      return clear.apply(this, a);
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) =>
      raf((t) => {
        const was = window.__gpu.clears;
        f(t);
        if (window.__gpu.clears > was) window.__gpu.frames++;
      });
  });
  await page.goto(base);
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(
    ([room, ui]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      Object.assign(raw.state.rooms[0], { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, ...room });
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const saved = JSON.parse(localStorage.getItem("room-designer:ui"));
      const { settings, ...rest } = ui;
      Object.assign(saved.state, { hintDismissed: true }, rest);
      saved.state.settings = { ...saved.state.settings, ...settings };
      localStorage.setItem("room-designer:ui", JSON.stringify(saved));
    },
    [fixture(room), ui],
  );
  await page.reload();
  await page.locator("canvas").waitFor();
  await page.waitForFunction(() => window.__people?.people.length === 2);
  await page.waitForTimeout(4000);
  return page;
}
/** Hurry everybody along until `test(crowd)` holds, then look. */
async function until(page, name, test) {
  const found = await page.evaluate((src) => {
    const c = window.__people;
    const test = eval(src);
    for (let i = 0; i < 20 * 60 * 40; i++) {
      if (test(c)) return c.people.map((p) => ({ id: p.id, act: p.act, x: Math.round(p.x), z: Math.round(p.z) }));
      c.step(1 / 20);
    }
    return null;
  }, test.toString());
  check(found, `${name}: ${JSON.stringify(found)}`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${shots}/people-${name}.png` });
}
const saved = (page) => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]));

async function desktop() {
  const page = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }, { viewMode: "orbit", settings: { showDimensions: false } });
  const before = await saved(page);
  await page.mouse.move(610, 470);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(150);
  }
  await page.screenshot({ path: `${shots}/people-start.png` });
  await until(page, "outfit", (c) => c.people.some((p) => p.act === "outfit" && p.actFor > 2));
  await until(page, "mirror", (c) => c.people.some((p) => p.act === "mirror" && p.actFor > 1));
  await until(page, "door", (c) => (c.doors.get("door")?.now ?? 0) > 0.95);
  await until(page, "wardrobe", (c) => [...c.doors].some(([id, d]) => id.startsWith("wardrobe") && d.now > 0.95));
  await until(page, "talking", (c) => c.people.some((p) => p.act === "talk" && p.sit === 0 && p.actFor > 1));
  await until(page, "sofa", (c) => c.people.every((p) => p.sit === 1) && Math.abs(c.people[0].z - c.people[1].z) < 5);
  check((await saved(page)) === before, "nothing people do is saved to the room");
}

/** Chairs tucked under a desk and a table: pulled out, sat on, drawn up and tucked in again. */
async function chairs() {
  const page = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }, { viewMode: "orbit", settings: { showDimensions: false } }, "people-study");
  const before = await saved(page);
  await page.mouse.move(610, 470);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(150);
  }
  const shaders = () => page.evaluate(() => window.__gpu.shaders);
  const at = await shaders();
  await until(page, "chair-pull", (c) => c.people.some((p) => p.seat?.startsWith("office") && p.act === "haul" && Math.hypot(c.slides.get("office")?.x ?? 0, c.slides.get("office")?.z ?? 0) > 25));
  await until(page, "chair-between", (c) => c.people.some((p) => p.seat?.startsWith("office") && p.sit > 0.3 && p.sit < 0.7));
  await until(page, "chair-desk", (c) => c.people.some((p) => p.act === "work" && p.actFor > 2));
  await until(page, "chair-table", (c) => c.people.every((p) => p.sit === 1 && p.actFor > 1 && /^c\d/.test(p.seat ?? "")));
  await until(page, "chair-tucked", (c) => c.slides.size === 0);
  check((await shaders()) === at, "moving chairs rebuilds nothing");
  check((await saved(page)) === before, "and the chairs stay where they were put in the design");
}

/** Girl and Guy from the Add menu, and their height in feet and inches. */
async function add() {
  const page = await open({ viewport: { width: 1280, height: 860 } }, { viewMode: "orbit" });
  const people = async () => JSON.parse(await saved(page)).furniture.filter((f) => f.category === "person");
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill("girl");
  await page.getByText("Girl", { exact: true }).last().click();
  await page.waitForFunction(() => window.__people.people.length === 3);
  const section = page.getByTestId("person-section");
  await section.waitFor();
  const id = (await people()).at(-1).id;
  const me = async () => (await people()).find((p) => p.id === id);
  check((await me()).params.figure === "girl", "the Add menu has a girl");
  const type = async (label, v) => {
    await section.getByLabel(label).fill(String(v));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
  };
  await type("Feet", 5);
  await type("Inches", 9);
  check(Math.abs((await me()).heightCm - 175.3) < 0.2, `5 ft 9 in is ${(await me()).heightCm} cm`);
  await page.screenshot({ path: `${shots}/people-panel.png` });
  await section.getByRole("radio", { name: "Guy" }).or(section.getByRole("button", { name: "Guy", exact: true })).first().click();
  await page.waitForTimeout(700);
  check((await me()).params.figure === "guy" && (await me()).name === "Guy" && Math.abs((await me()).heightCm - 175.3) < 0.2, "a guy of the same height, at a tap");
  check(await page.evaluate((id) => window.__people.get(id).still, id), "someone being changed stands still");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check(!(await page.evaluate((id) => window.__people.get(id).still, id)), "and walks again when you're done");
}

async function phone() {
  const page = await open({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }, { viewMode: "orbit", projection: "orthographic", settings: { realisticLighting: true, sky: "sunny" } });
  await page.waitForTimeout(6000);
  const shaders = () => page.evaluate(() => window.__gpu.shaders);
  const at = await shaders();
  const before = await page.evaluate(() => ({ ...window.__gpu }));
  await page.waitForTimeout(5000);
  const after = await page.evaluate(() => ({ ...window.__gpu }));
  const frames = after.frames - before.frames;
  const each = (after.clears - before.clears) / Math.max(1, frames);
  check(frames <= 5 * 31, `people don't keep the phone flat out (${(frames / 5).toFixed(1)} frames a second)`);
  check(each < 4.2, `a frame is the room, one reflection and the shadows (${each.toFixed(1)} drawings)`);
  await until(page, "phone-wardrobe", (c) => [...c.doors].some(([id, d]) => id.startsWith("wardrobe") && d.now > 0.95));
  await until(page, "phone-outfit", (c) => c.people.some((p) => p.act === "outfit" && p.actFor > 2));
  await until(page, "phone-door", (c) => (c.doors.get("door")?.now ?? 0) > 0.95);
  await until(page, "phone-sitting", (c) => c.people.some((p) => p.sit === 1));
  check((await shaders()) === at, `nothing is rebuilt while people move about (${(await shaders()) - at} shaders)`);
}

for (const [name, run] of Object.entries({ desktop, chairs, add, phone })) if (!which || which === name) await run();
await browser.close();
