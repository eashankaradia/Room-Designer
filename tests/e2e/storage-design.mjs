// Designing storage: shelf gaps, doors and baskets in a bookcase, drawers above a cabinet's doors, each side of a
// media wall; and "Fill it for me", which offers what suits the room and keeps what the person put in.
// Usage: node tests/e2e/storage-design.mjs [baseUrl]   (PHONE=1 for a phone's size)
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const tag = phone ? "phone" : "desktop";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const deviceScaleFactor = Number(process.env.SHOT_SCALE ?? 1);
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const last = async () => (await room()).furniture.at(-1);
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
  await panel(true);
};
const design = page.getByTestId("storage-design");
const choose = async (label, option) => {
  await design.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await pause(150);
};
const radio = async (group, option) => {
  await design.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name: option, exact: true }).click();
  await pause(150);
};
const shot = async (what, of) => {
  if (of) await of.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/storage-design-${what}-${tag}.png` });
};

try {
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Kitchen");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();

  // a bookcase
  await add("Tall bookcase");
  await choose("Shelf spacing", "Set each one");
  const bottom = page.getByTestId("shelf-gaps").getByLabel(/^Bottom space/);
  await bottom.fill("45");
  await bottom.press("Enter");
  await pause(200);
  check((await last()).params.shelfGaps[0] === 45, "one space between shelves is set to 45 cm");
  check(Number(await bottom.inputValue()) === 45, "and the panel says 45 cm");
  await radio("What to put in", "Drawer");
  const cells = page.getByTestId("cell-editor");
  await cells.locator('[data-cell="s0c0"]').click();
  await radio("What to put in", "Basket");
  await cells.locator('[data-cell="s1c0"]').click();
  await pause(150);
  let f = await last();
  check(f.params.cells.s0c0 === "drawer" && f.params.cells.s1c0 === "basket", "a drawer and a basket go in the spaces tapped");
  await shot("bookcase", cells);
  await choose("Top", "Cornice");
  await choose("Stands on", "Hairpin");
  await design.getByRole("switch").first().click();
  await design.getByRole("button", { name: "Amber" }).click();
  await pause(150);
  f = await last();
  check(f.params.topStyle === "cornice" && f.params.legs === "hairpin" && f.params.led === true && f.params.ledColor === "#ffb03b", "a cornice, legs and coloured lights go on");
  await radio("Shelves glow", "Above");
  check((await last()).params.ledGlow === "above", "its lights glow above each shelf");
  await radio("Shelves glow", "Below");
  check((await last()).params.ledGlow === undefined, "and below again");

  // filling it: a kitchen's things in a kitchen
  const fill = page.getByTestId("fill-for-me").first();
  const names = await fill.locator("[data-fill]").evaluateAll((all) => all.map((b) => b.dataset.fill));
  check(names[0] === "kitchen" && names.includes("pantry") && !names.includes("clothes"), `in a kitchen it offers ${names.join(", ")}`);
  await fill.locator('[data-fill="kitchen"]').click();
  await pause(400);
  const filled = (await last()).params.contents;
  check(Object.keys(filled).length >= 3 && Object.values(filled).every((c) => c.things.every((t) => t.auto)), "one tap fills its shelves");
  check(filled.s2c0.things.some((t) => ["plates", "mugs", "bowls", "jars", "glasses", "cookbooks", "pasta", "plants", "pans"].includes(t.kind)), "with things for a kitchen");
  await fill.locator('[data-fill="kitchen"]').click();
  await pause(300);
  check(JSON.stringify((await last()).params.contents) !== JSON.stringify(filled), "tapping again gives another arrangement");
  await shot("fill", fill);
  await fill.getByRole("button", { name: "Empty it again" }).click();
  await pause(200);
  check(!(await last()).params.contents, "and it can be emptied again");

  // a cabinet
  await add("Tall cupboard");
  await choose("Upper part", "Glass doors");
  await choose("Top", "Thick");
  f = await last();
  check(f.params.upperDoors === "glass" && f.params.topStyle === "thick", "a cabinet gets glass doors above and a thick top");
  await page.getByTestId("fill-for-me").first().locator("[data-fill]").nth(1).click();
  await pause(300);
  check(Object.keys((await last()).params.contents).length > 0, "and fills");
  await shot("cabinet");

  // a media wall
  await add("Media wall with fire and shelves");
  await choose("Left side", "Tall cupboard");
  await choose("Right side", "Shelves over a cupboard");
  await choose("Middle is faced with", "Slats");
  await choose("Fire", "Flames over logs");
  f = await last();
  check(f.params.mediaLeft === "doors" && f.params.mediaRight === "cupboard" && f.params.mediaFace === "slats" && f.params.fireBed === "logs", "each side of a media wall, its middle and its fire are chosen");
  await shot("media-wall", design);
  if (phone) {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    check(wide <= 390, "nothing is wider than the phone");
  }
  await panel(false);
  await pause(2500);
  await shot("room");

  // the same bookcase in a room of another name
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    raw.state.rooms[0].name = "Bathroom";
    raw.state.rooms[0].furniture = [];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").waitFor();
  shown = !phone;
  await add("Tall bookcase");
  const bath = await page.getByTestId("fill-for-me").first().locator("[data-fill]").evaluateAll((all) => all.map((b) => b.dataset.fill));
  check(bath[0] === "bathroom" && !bath.includes("pantry"), `in a bathroom it offers ${bath.join(", ")}`);
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
} catch (e) {
  await page.screenshot({ path: `${shots}/storage-design-failed-${tag}.png` });
  throw e;
} finally {
  await browser.close();
}
