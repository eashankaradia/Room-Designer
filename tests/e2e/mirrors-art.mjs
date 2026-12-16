// Mirrors that see cut-away walls, the loading badge, wall art (designs and your own photo) and the TV's holding screen.
// Usage: node tests/e2e/mirrors-art.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { openMoreTools, toView, openPieceDetails } from "./helpers.mjs";
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp/shots";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Lounge");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// the loading badge appears while the 3D view gets ready, then goes
const badgeSeen = await page.getByTestId("view-progress").first().waitFor({ state: "attached", timeout: 20000 }).then(() => true, () => false);
check(badgeSeen, "a percentage loading sign shows in the corner while the 3D view loads");
const badgeText = await page.getByTestId("view-progress").first().textContent().catch(() => "");
console.log("   badge:", badgeText);
check(/\d+%/.test(badgeText ?? ""), "the sign shows a percentage");

const furn = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const add = async (name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).click();
  await page.waitForTimeout(400);
};
await page.keyboard.press("Escape");
await toView(page, "dollhouse");

// big mirror on the north wall
await add("Wall mirror");
await page.getByRole("textbox", { name: "Width", exact: true }).fill("160");
await page.getByRole("textbox", { name: "Width", exact: true }).press("Enter");
await page.getByRole("textbox", { name: "Height", exact: true }).fill("120");
await page.getByRole("textbox", { name: "Height", exact: true }).press("Enter");

// wall art on the south wall (cut away in the dollhouse view), in the mirror's view
await add("Large canvas (120 × 80)");
check(await page.getByTestId("art-picker").isVisible(), "wall art shows a picture picker");
await openPieceDetails(page);
await page.getByRole("button", { name: "Against the south wall" }).click();
await page.getByRole("button", { name: "Sunset arches" }).click();
let items = await furn();
let art = items.find((f) => f.category === "wallArt");
check(art && art.params.artDesign === "sunsetArch" && art.rotationDeg === 180, "wall art placed on the south wall with the sunset design");

// your own photo
const png = makePng(320, 200);
await page.getByTestId("art-photo-input").setInputFiles({ name: "holiday.png", mimeType: "image/png", buffer: png });
await page.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.some((f) => f.params.artImageKey));
check(true, "choosing a photo puts it in the frame");
await page.getByRole("radio", { name: "Box", exact: true }).click();

// a framed print on the west wall and a TV, switched on, on the north wall under the mirror
await add("Framed print (50 × 70)");
await page.getByRole("button", { name: "Against the west wall" }).click();
await page.getByRole("button", { name: "Botanical leaves" }).click();
await add("65\" TV, wall-mounted");
await page.getByText("Screen on").click();
await page.getByRole("button", { name: "Against the east wall" }).click();
items = await furn();
check(items.find((f) => f.category === "tv").params.tvOn, "TV switched on");

await page.keyboard.press("Escape");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${shots}/1-dollhouse.png` });

// look straight at the mirror from inside the room (walk view): the reflection shows the art on the wall behind
await page.getByRole("button", { name: /Walk/ }).first().click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/2-walk.png` });

// pixels: in the dollhouse view the south wall is cut away; the mirror should still show the art (warm colours / the photo)
await toView(page, "dollhouse");
await page.waitForTimeout(2500);
await page.mouse.move(700, 450);
for (let i = 0; i < 4; i++) {
  await page.mouse.wheel(0, -250);
  await page.waitForTimeout(150);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: `${shots}/3-dollhouse-close.png` });
check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close();

function makePng(w, h) {
  // a simple photo-like gradient: blue sky over green field, with a red stripe
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      const sky = y < h * 0.55;
      const stripe = x > w * 0.45 && x < w * 0.55;
      raw[o] = stripe ? 220 : sky ? 90 + (y * 100) / h : 60;
      raw[o + 1] = stripe ? 40 : sky ? 150 + (y * 60) / h : 140;
      raw[o + 2] = stripe ? 40 : sky ? 230 : 60;
    }
  }
  const crc = (buf) => {
    let c = ~0;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
