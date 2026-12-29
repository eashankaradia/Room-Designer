// Making a bed up: a ready-made bed, then a different duvet, and colours of their own for duvet, sheet and pillows.
// Usage: node tests/e2e/bedding.mjs [baseUrl]   (PHONE=1 for phone size, SHOTS=dir for the pictures)
import { chromium } from "playwright-core";
import { openPanel } from "./helpers.mjs";
import { photoRoom } from "./fixtures/photo-room.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "computer";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } });
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const pause = (ms) => page.waitForTimeout(ms);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bedroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await pause(400);
// the test room, with a bed as it was saved before beds could be made up
await page.evaluate((v) => localStorage.setItem("room-designer:v1", v), await page.evaluate(() => localStorage.getItem("room-designer:v1")).then((raw) => {
  const saved = JSON.parse(raw);
  const room = photoRoom(saved.state.rooms[0]);
  const like = room.furniture.find((f) => f.id === "sofa");
  const lamp = room.furniture.find((f) => f.id === "art");
  room.furniture = [
    { ...like, id: "bed", name: "King bed", category: "bed", xCm: 270, zCm: 111, rotationDeg: 0, widthCm: 165, depthCm: 218, heightCm: 110, color: "#bdb4a6", accentColor: "#f5f3ef", finish: undefined, params: { legs: "block" } },
    { ...lamp, id: "left", name: "Bedside table", category: "bedsideTable", xCm: 155, zCm: 22, elevationCm: 0, rotationDeg: 0, widthCm: 45, depthCm: 40, heightCm: 52, color: "#8a6a4a", accentColor: "#2d2a27", finish: { main: "walnut" }, params: { fronts: "drawers" } },
    { ...lamp, id: "right", name: "Bedside table", category: "bedsideTable", xCm: 385, zCm: 22, elevationCm: 0, rotationDeg: 0, widthCm: 45, depthCm: 40, heightCm: 52, color: "#8a6a4a", accentColor: "#2d2a27", finish: { main: "walnut" }, params: { fronts: "drawers" } },
  ];
  const at = (x, y, z) => [(x - 260) / 100, y / 100, (z - 210) / 100];
  room.views = [{ id: "bed", name: "Bed", mode: "orbit", projection: "perspective", position: at(455, 175, 395), target: at(262, 55, 105), createdAt: "2026-12-29T00:00:00.000Z" }];
  saved.state.rooms[0] = { ...room, name: "Bedroom" };
  return JSON.stringify(saved);
}));
await page.reload();
await page.locator('[data-testid="viewport-canvas"] canvas').first().waitFor();
await pause(3000);
const bed = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === "bed"));
const canvas = page.locator('[data-testid="viewport-canvas"] canvas').first();
const picture = async (name) => {
  await pause(2500);
  await page.screenshot({ path: `${shots}/bedding-${tag}-${name}.png` });
};
// saved views come closer than the app opens
const comeClose = async () => {
  await openPanel(page, "settings");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: /^Bed/ }).first().click();
  // on a phone the menu is a drawer over the room
  if (phone) await page.mouse.click(380, 500);
  else await openPanel(page, "rooms");
  await pause(1500);
};
// on a phone the piece's panel is a drawer, opened and closed from the top bar
let shown = !phone;
const panel = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 500);
  shown = open;
  await pause(400);
};

try {
  const old = await bed();
  await comeClose();
  await picture("as-before");
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
  await pause(400);
  await panel(true);
  const layers = page.getByTestId("bed-layers");
  await layers.waitFor();
  check(JSON.stringify((await bed()).params) === JSON.stringify(old.params), "looking at a bed from before changes nothing about it");

  const ready = page.getByTestId("made-beds");
  await ready.getByRole("button", { name: "Botanical" }).click();
  await pause(300);
  let b = await bed();
  check(b.params.parts.duvet.print === "leaves" && b.params.pillowCount === 4 && b.params.linen.throw === "foot", "a ready-made bed changes every layer in one tap");
  check((await ready.getByRole("button", { name: "Botanical" }).getAttribute("aria-pressed")) === "true", "and shows as the one chosen");
  check(b.color === old.color && b.accentColor === old.accentColor && b.widthCm === old.widthCm, "the bed itself stays as it was");
  await page.screenshot({ path: `${shots}/bedding-${tag}-panel.png` });

  // pick a duvet, then a colour each for duvet, sheet and pillows
  const layer = (id) => page.getByTestId(`layer-${id}`);
  const open = async (id) => {
    const head = layer(id).locator("button[aria-expanded]").first();
    if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
  };
  const choose = async (label, option) => {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await pause(150);
  };
  await layer("duvet").getByRole("radio", { name: "Plump" }).click();
  await choose("How it's made", "One corner folded back");
  await choose("Sides", "Long, over the sides");
  await layer("duvet").getByRole("radiogroup", { name: "Duvet colour" }).getByRole("radio", { name: "Navy" }).click();
  await layer("duvet").getByRole("group", { name: "Duvet pattern" }).getByRole("button", { name: "Stars" }).click();
  await layer("duvet").getByRole("radiogroup", { name: "Duvet pattern colour" }).getByRole("radio", { name: "Butter" }).click();
  await page.screenshot({ path: `${shots}/bedding-${tag}-duvet.png` });
  await open("sheet");
  await layer("sheet").getByRole("radiogroup", { name: "Sheet colour" }).getByRole("radio", { name: "Powder blue" }).click();
  await open("pillows");
  await layer("pillows").getByRole("radiogroup", { name: "Pillows colour" }).getByRole("radio", { name: "Mustard" }).click();
  await choose("Pillows fabric", "Linen");
  await pause(200);
  b = await bed();
  const { duvet, sheet, pillows } = b.params.parts;
  check(b.params.linen.made === "corner" && b.params.linen.fill === "plump" && b.params.linen.drop === "long", "the duvet is as chosen: plump, a corner folded back, long at the sides");
  check(duvet.color === "#263248" && duvet.print === "stars" && duvet.printColor === "#f1e2a6", "in its own colour and pattern");
  check(sheet.color === "#b9cad8" && pillows.color === "#c99a2e" && pillows.finish === "linen", "with the sheet and the pillows in colours of their own");
  check((await ready.locator('[aria-pressed="true"]').count()) === 0, "and it is nobody's ready-made bed now");
  await panel(false);
  await picture("own");
  await page.getByRole("button", { name: /^Undo/ }).click();
  await pause(300);
  check((await bed()).params.parts.pillows.finish !== "linen", "each change can be undone");

  for (const name of process.env.ALL ? ["Crisp hotel", "Washed linen", "Cosy winter", "Country floral", "Velvet luxe"] : ["Washed linen"]) {
    await panel(true);
    await ready.getByRole("button", { name }).click();
    await panel(false);
    await page.keyboard.press("Escape");
    await picture(name.toLowerCase().replaceAll(" ", "-"));
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
    await pause(400);
  }
  check(errors.length === 0, "no errors " + errors.join("; ").slice(0, 400));
} catch (e) {
  await page.screenshot({ path: `${shots}/bedding-${tag}-failed.png` });
  throw e;
} finally {
  await browser.close();
}
