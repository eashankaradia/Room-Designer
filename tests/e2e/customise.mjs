// Customising pieces: ready-made looks, a colour for one part, shapes, sizes, matching the others, and putting one
// piece's doors on all the storage; every change shown in the panel, kept in the room and undone in one step.
// Usage: node tests/e2e/customise.mjs [baseUrl]   (PHONE=1 for a phone's size)
import { chromium } from "playwright-core";
import { openPieceDetails } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const tag = phone ? "phone" : "desktop";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const piece = async (name) => (await room()).furniture.find((f) => f.name === name);
const pause = (ms) => page.waitForTimeout(ms);
// on a phone the piece's panel is a drawer, opened and closed from the top bar
let shown = !phone;
const panel = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 500);
  shown = open;
  await pause(400);
};
const add = async (name) => {
  await panel(false);
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill(name);
  await page.getByRole("menuitem", { name: new RegExp(`^${name}`) }).first().click();
  await pause(300);
};
const choose = async (label, option) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await pause(150);
};

try {
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();

  await add("Two-seater sofa");
  const first = (await room()).furniture[0];
  const name = first.name;
  await panel(true);
  await openPieceDetails(page);
  await page.getByTestId("looks").getByRole("button", { name: "Cottage" }).click();
  await pause(200);
  let s = await piece(name);
  check(s.finish.main === "check" && s.params.legs === "turned", "a look dresses the sofa in one tap");
  check(s.widthCm === first.widthCm, "and leaves its size alone");
  await page.screenshot({ path: `${shots}/customise-looks-${tag}.png` });

  await page.getByTestId("parts").getByRole("button", { name: /^Seat and back/ }).click();
  await choose("Seat and back material", "Velvet");
  s = await piece(name);
  check(s.params.parts.cushions.finish === "velvet" && s.finish.main === "check", "the seat and back get a material of their own");
  await page.screenshot({ path: `${shots}/customise-parts-${tag}.png` });
  check((await page.getByRole("combobox", { name: "Seat and back material" }).innerText()).trim() === "Velvet", "and the picker says so");
  check((await page.getByRole("radiogroup", { name: "Seat and back shine" }).count()) === 0, "cloth has no shine to choose");
  await page.getByRole("button", { name: "Match the piece again" }).click();
  await pause(150);
  check(!(await piece(name)).params.parts, "and can go back to matching");

  // the second material is wood: any of it can be matt, satin or gloss
  await page.getByTestId("parts").getByRole("button", { name: /^Legs, handles & frame/ }).click();
  await choose("Legs, handles & frame material", "Walnut");
  await page.getByRole("radiogroup", { name: "Legs, handles & frame shine" }).getByRole("radio", { name: "Gloss" }).click();
  await pause(150);
  s = await piece(name);
  check(s.finish.accent === "walnut" && s.finish.accentPolish === "gloss" && s.accentColor === "#5d3d29", "wood brings its colour and can be given a gloss finish");
  await page.getByRole("combobox", { name: "Legs, handles & frame material" }).click();
  await pause(400);
  await page.screenshot({ path: `${shots}/customise-materials-${tag}.png` });
  await page.getByRole("option", { name: "Linen", exact: true }).click();
  await pause(150);
  check(!(await piece(name)).finish.accentPolish, "and loses it when it becomes cloth");

  await page.getByRole("button", { name: "Bigger", exact: true }).click();
  await pause(150);
  check((await piece(name)).widthCm > first.widthCm, "Bigger makes it bigger");

  // storage: one design on every kind
  await add("Double wardrobe");
  await add("Chest of drawers");
  await add("Sideboard");
  await panel(true);
  await openPieceDetails(page);
  await choose("Front style", "Fluted");
  await choose("Handles", "Ring pull");
  await page.getByRole("button", { name: "Same doors and handles on all storage" }).click();
  await pause(200);
  const storage = (await room()).furniture.filter((f) => f.category !== "sofa");
  check(storage.length === 3 && storage.every((f) => f.params.doorStyle === "fluted" && f.params.handle === "ring"), "one tap puts its doors and handles on all the storage");
  await page.screenshot({ path: `${shots}/customise-storage-${tag}.png` });
  await panel(false);
  await page.getByRole("button", { name: /^Undo/ }).click();
  await pause(300);
  check((await room()).furniture.filter((f) => f.params.doorStyle === "fluted").length === 1, "one undo takes it off them all");

  const before = JSON.stringify((await room()).furniture);
  await page.reload();
  await page.locator("canvas").waitFor();
  check(JSON.stringify((await room()).furniture) === before, "everything chosen is still there when the room is opened again");

  check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "nothing runs off the side of the screen");
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
} catch (e) {
  await page.screenshot({ path: `${shots}/customise-failed-${tag}.png` });
  throw e;
} finally {
  await browser.close();
}
