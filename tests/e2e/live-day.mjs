// Play: the home through its day, for looking at only. It gets dark, curtains close, lamps and the TV come on,
// people do something else every hour, vibes jump to their hour, and nothing in the home is changed or saved.
// Usage: node tests/e2e/live-day.mjs [baseUrl] [shotsDir] [phone|desktop|house]
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const home = JSON.parse(readFileSync(new URL("./fixtures/live-home.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

async function open(options, ui) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(120000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    window.onRoomPeople = (c) => (window.__people = c);
    window.__shaders = 0;
    const P = WebGL2RenderingContext.prototype;
    const link = P.linkProgram;
    P.linkProgram = function (...a) {
      window.__shaders++;
      return link.apply(this, a);
    };
  });
  await page.goto(base);
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(
    ([home, ui]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const projectId = raw.state.rooms[0].projectId;
      const plain = raw.state.rooms[0];
      raw.state.rooms = home.map((r) => ({ ...plain, ...r, projectId }));
      raw.state.activeRoomId = home[0].id;
      raw.version = 6; // the upgrade links doors drawn in two rooms
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const saved = JSON.parse(localStorage.getItem("room-designer:ui"));
      const { settings, ...rest } = ui;
      Object.assign(saved.state, { hintDismissed: true, page: "editor" }, rest);
      saved.state.settings = { ...saved.state.settings, ...settings };
      localStorage.setItem("room-designer:ui", JSON.stringify(saved));
    },
    [home, ui],
  );
  await page.reload();
  await page.locator("canvas").first().waitFor({ state: "attached" });
  await page.waitForTimeout(6000);
  return page;
}
const saved = (page) => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms));
const time = (page) => page.getByTestId("live-time").innerText();
const shot = (page, name) => page.screenshot({ path: `${shots}/live-${name}.png`, timeout: 120000 });
/** Move the clock with the keyboard, as a person might. */
async function goTo(page, hour) {
  const thumb = page.getByRole("slider", { name: "Time of day" });
  await thumb.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < hour; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(5000);
}

if (!which || which === "phone") {
  const page = await open({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }, { projection: "orthographic", viewMode: "dollhouse" });
  const before = await saved(page);
  await page.getByTestId("play-house").click();
  await page.getByTestId("live-bar").waitFor();
  check((await page.getByTestId("add-buttons").count()) === 0 && (await page.locator("header").count()) === 0, "playing hides everything that changes the home");
  const bar = await page.getByTestId("live-bar").boundingBox();
  check(bar.x >= 0 && bar.x + bar.width <= 360 && bar.height < 260, `the player fits a 360 px phone (${Math.round(bar.width)} x ${Math.round(bar.height)})`);
  await page.getByTestId("live-play").click();
  await goTo(page, 13);
  await shot(page, "phone-1pm");
  const built = await page.evaluate(() => window.__shaders);
  await page.getByRole("radio", { name: "Film night" }).click();
  check((await time(page)) === "8 pm", "picking a vibe goes to its hour");
  await page.waitForTimeout(6000);
  await shot(page, "phone-film");
  const who = await page.evaluate(() => window.__people.people.filter((p) => !p.gone).map((p) => [p.act, p.sit, p.lie]));
  check(who.length === 2 && who.every(([, sit, lie]) => sit === 1 || lie === 1), `on film night both are on the sofa or a chair (${JSON.stringify(who)})`);
  await page.getByRole("radio", { name: "Cosy" }).click();
  await page.waitForTimeout(6000);
  await shot(page, "phone-cosy");
  const now = await page.evaluate(() => window.__shaders);
  check(now - built <= 2, `day to night builds no shaders (${now - built})`);
  await page.getByRole("button", { name: "Minimise the player" }).click();
  await page.getByTestId("live-bar-minimised").waitFor();
  await page.getByTestId("live-stop").click();
  await page.getByTestId("add-buttons").waitFor();
  check((await saved(page)) === before, "nothing in the home was changed or saved");
  check(page.errors.length === 0, `no page errors ${page.errors.join("; ")}`);
  await page.close();
}

if (!which || which === "desktop") {
  const page = await open({ viewport: { width: 1100, height: 760 } }, { viewMode: "dollhouse", settings: { realisticLighting: true } });
  await page.getByTestId("play-house").click();
  await page.getByTestId("live-bar").waitFor();
  await page.getByRole("radio", { name: "Everyday" }).click();
  await page.getByRole("button", { name: /^Speed/ }).click();
  await page.getByRole("button", { name: /^Speed/ }).click();
  check((await time(page)) === "7 am", "an ordinary day starts at 7");
  await page.waitForFunction(() => document.querySelector("[data-testid=live-time]").textContent === "8 am", null, { timeout: 30000 });
  check(true, "the hours go by on their own");
  await page.getByTestId("live-play").click();
  await goTo(page, 13);
  await shot(page, "real-1pm");
  await page.getByRole("radio", { name: "Bedtime" }).click();
  const chip = page.getByTestId("live-who").getByRole("button").first();
  check(/bed/i.test(await chip.innerText()), "at bedtime they are in bed");
  await chip.click();
  await page.waitForTimeout(9000);
  await shot(page, "real-bedtime");
  check(await page.evaluate(() => window.__people.people.filter((p) => p.lie === 1).length === 2), "and that's where the room shows them");
  await page.getByRole("radio", { name: "Film night" }).click();
  await page.getByTestId("live-who").getByRole("button").first().click();
  await page.waitForTimeout(9000);
  await shot(page, "real-film");
  await page.keyboard.press("Escape");
  await page.getByTestId("add-buttons").waitFor();
  check(page.errors.length === 0, `no page errors ${page.errors.join("; ")}`);
  await page.close();
}

if (!which || which === "house") {
  home.find((r) => r.name === "Bedroom").house.level = 1;
  const page = await open({ viewport: { width: 1000, height: 700 } }, { viewMode: "house" });
  await page.getByTestId("play-house").click();
  await page.getByTestId("live-bar").waitFor();
  await page.getByTestId("live-play").click();
  await goTo(page, 13);
  await page.waitForTimeout(6000);
  await shot(page, "house-1pm");
  const built = await page.evaluate(() => window.__shaders);
  await page.getByRole("radio", { name: "Cosy" }).click();
  await page.waitForTimeout(9000);
  await shot(page, "house-cosy");
  const now = await page.evaluate(() => window.__shaders);
  check(now - built <= 2, `the whole house goes dark without building shaders (${now - built})`);
  // one floor at a time works while it plays, too
  const floors = page.getByRole("radiogroup", { name: "Floor shown" });
  for (const name of ["First floor", "Ground floor", "All floors"]) {
    await floors.getByRole("radio", { name }).click();
    await page.waitForTimeout(2500);
    await shot(page, `house-cosy-${name.split(" ")[0].toLowerCase()}`);
  }
  const after = await page.evaluate(() => window.__shaders);
  check(after - now <= 2, `so does changing floor (${after - now})`);
  await page.getByTestId("live-stop").click();
  check(page.errors.length === 0, `no page errors ${page.errors.join("; ")}`);
  await page.close();
}
await browser.close();
