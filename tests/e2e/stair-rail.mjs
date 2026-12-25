// Choosing a stair rail: looks from the toolbar, the details in the panel, the plan, and a phone.
// Usage: node tests/e2e/stair-rail.mjs [baseUrl] [screenshot folder]
import { chromium, devices } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const stairs = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.category === "staircase"));

async function hallway(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Hallway");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Add architecture" }).click();
  await page.getByRole("menuitem", { name: /Straight staircase/ }).click();
  await page.getByTestId("stair-rail").waitFor();
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await hallway(page);
for (const [name, style] of [["Glass, oak rail", "glass"], ["All black metal", "bars"], ["Black bars, oak rail", "metal"]]) {
  await page.getByTestId("stair-rail").click();
  await page.getByRole("menuitem", { name }).click();
  await page.waitForTimeout(600);
  check((await stairs(page)).params.railStyle === style, `"${name}" goes on from the toolbar`);
}
await page.getByTestId("stair-rail").click();
await page.getByRole("menuitemcheckbox", { name: "Handrail on the wall side" }).click();
await page.waitForTimeout(400);
check((await stairs(page)).params.wallHandrail === true, "a handrail goes on the wall side");
await page.getByRole("radiogroup", { name: "Stair rail side" }).getByRole("radio", { name: "Left" }).click();
await page.getByRole("radiogroup", { name: "Post tops" }).getByRole("radio", { name: "Ball" }).click();
await page.getByLabel("Handrail colour hex").fill("#335577");
await page.getByLabel("Handrail colour hex").press("Enter");
await page.waitForTimeout(400);
const s = (await stairs(page)).params;
check(s.banister === "left" && s.postTop === "ball" && s.railColor === "#335577" && s.railStyle === "metal", "side, post tops and handrail colour change on their own");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/stair-rail-3d.png` });
await toView(page, "plan");
await page.waitForTimeout(800);
await page.screenshot({ path: `${shots}/stair-rail-plan.png` });
await toView(page, "orbit").catch(() => {});
await page.getByTestId("stair-rail").click();
await page.getByRole("menuitem", { name: "No rail" }).click();
await page.waitForTimeout(400);
check((await stairs(page)).params.banister === "none", "the rail can be taken away");
await page.close();

const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
const phone = await ctx.newPage();
await hallway(phone);
await phone.getByTestId("stair-rail").click();
await phone.waitForTimeout(400);
await phone.screenshot({ path: `${shots}/stair-rail-phone-menu.png` });
await phone.getByRole("menuitem", { name: "Traditional turned" }).click();
await phone.waitForTimeout(3000);
check((await stairs(phone)).params.railStyle === "turned", "a rail can be picked on a phone");
await phone.screenshot({ path: `${shots}/stair-rail-phone.png` });
check(!errors.length, `no page errors ${errors.join("; ")}`);
await browser.close();
