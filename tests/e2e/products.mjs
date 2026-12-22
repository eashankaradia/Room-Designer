// Browser test for Phase 3 (Add Product). Needs the app started with
// ROOM_DESIGNER_TEST_ALLOW_LOCAL_FETCH=1 and tests/e2e/fixtures/server.mjs running.
// Usage: node tests/e2e/products.mjs [appUrl] [fixturesUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";
import { openMoreTools, toView, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3100";
const fx = process.argv[3] ?? "http://127.0.0.1:3200";
const out = process.argv[4] ?? "test-results/products";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
const errors = [];
let step = "start";
page.on("console", (m) => m.type() === "error" && errors.push(`[${step}] ${m.text()}`));
page.on("pageerror", (e) => errors.push(`[${step}] ${String(e)}`));
const shot = async (name) => {
  step = name;
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("screenshot", name);
};
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const dialog = () => page.getByRole("dialog");
const fill = async (label, v) => dialog().getByLabel(label, { exact: true }).fill(String(v));
const fetchProduct = async (path) => {
  if (!(await page.getByRole("button", { name: "Add product" }).first().isVisible())) await openPanel(page, "products");
  await page.getByRole("button", { name: "Add product" }).first().click();
  await dialog().getByLabel("Product link").fill(`${fx}${path}`);
  await dialog().getByRole("button", { name: "Fetch details" }).click();
  await dialog().getByLabel("Product name").waitFor({ timeout: 20000 });
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.locator("#room-lengthCm").fill("500");
await page.locator("#room-widthCm").fill("400");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Skip to furniture" }).click();
await page.locator("canvas").waitFor();

// 1. structured-data product
await fetchProduct("/sofa");
check(await dialog().getByText("Found the product").isVisible(), "sofa page read successfully");
check((await dialog().getByLabel("Product name").inputValue()) === "Elmstead 3 Seater Sofa, Sage Velvet", "name extracted");
check((await dialog().getByLabel("Width", { exact: true }).inputValue()) === "215" && (await dialog().getByLabel("Depth", { exact: true }).inputValue()) === "98" && (await dialog().getByLabel("Height", { exact: true }).inputValue()) === "85", "dimensions 215 x 98 x 85 extracted");
check(await dialog().getByText(/Read from:.*H85 x W215 x D98cm/).isVisible(), "shows the text the dimensions were read from");
check((await dialog().getByLabel("Price").inputValue()) === "899", "price extracted");
await page.waitForTimeout(800); // colour sampling from the photo
await shot("01-sofa-preview");
await fill("Depth", 100); // correct a dimension before confirming
await dialog().getByRole("button", { name: /Save and place in Living room/ }).click();
let s = await state();
check(s.products.length === 1 && s.products[0].depthCm === 100 && s.products[0].url === `${fx}/sofa`, "product saved with corrected depth and its link");
check(s.products[0].color !== "#d9cdb8" && s.products[0].color !== "#cfc4b2", `model colour taken from the photo (${s.products[0].color})`);
let room = s.rooms[0];
check(room.furniture.length === 1 && room.furniture[0].productId === s.products[0].id && room.furniture[0].widthCm === 215 && room.furniture[0].modelKind === "procedural", "placed in the room at the product's size");
check(await page.getByText("Approximate model.").isVisible(), "placed product is labelled as an approximate model");
check(await page.getByRole("link", { name: /View on/ }).isVisible(), "inspector links back to the retailer");
await shot("02-sofa-placed");

// 2. Open Graph rug with photo texture
await fetchProduct("/rug");
check((await dialog().getByLabel("Width", { exact: true }).inputValue()) === "160" && (await dialog().getByLabel("Depth", { exact: true }).inputValue()) === "230", "rug size 160 x 230 read from an unlabelled pair");
check(await dialog().getByRole("switch", { name: /Use the product photo/ }).isChecked(), "rug uses its photo by default");
await dialog().getByRole("button", { name: /Save and place/ }).click();
s = await state();
check(s.rooms[0].furniture[1].modelKind === "image", "rug placed with its photo applied");
await shot("03-rug-placed");

// 3. blocked retailer: manual details, link kept
await fetchProduct("/blocked");
check(await dialog().getByText(/didn't let the page be read/).isVisible(), "blocked page is explained");
check((await dialog().getByLabel("Product name").inputValue()) === "", "challenge page title is not used as the name");
await shot("04-blocked");
await dialog().getByRole("button", { name: "Save to library" }).click();
check(await dialog().getByText("Add a name and all three dimensions to save.").isVisible(), "can't save without a name and dimensions");
await fill("Product name", "Oak sideboard");
await fill("Width", 160);
await fill("Depth", 45);
await fill("Height", 80);
await dialog().getByRole("button", { name: "Save to library" }).click();
s = await state();
check(s.products.length === 3 && s.products[0].name === "Oak sideboard" && s.products[0].url === `${fx}/blocked` && s.products[0].source.status === "blocked", "manually completed product keeps the link and records that the page was blocked");
check(await page.getByRole("heading", { name: "Your products" }).isVisible(), "library opens after saving");

// 4. manual entry without a link
await page.getByRole("button", { name: "Add product" }).first().click();
await dialog().getByRole("button", { name: "Enter details manually" }).click();
await fill("Product name", "Bedside lamp");
await fill("Width", 30);
await fill("Depth", 30);
await fill("Height", 55);
await dialog().getByRole("button", { name: "Save to library" }).click();
s = await state();
check(s.products[0].name === "Bedside lamp" && s.products[0].source.kind === "manual" && !s.products[0].url, "manual product saved");

// 5. manufacturer GLB
await fetchProduct("/chair-3d");
check(await dialog().getByRole("radio", { name: "Manufacturer 3D file" }).getAttribute("aria-checked").then((v) => v === "true").catch(() => false) || (await dialog().getByRole("button", { name: "Manufacturer 3D file" }).getAttribute("aria-pressed")) === "true", "3D file found on the page is selected");
await dialog().getByRole("button", { name: /Save and place/ }).click();
await page.waitForTimeout(2500);
check(await page.getByText("Manufacturer 3D model,").isVisible(), "placed chair is labelled as the manufacturer's model");
s = await state();
const chair = s.rooms[0].furniture.find((f) => f.name === "Lund Lounge Chair");
check(chair.modelKind === "manufacturer" && chair.widthCm === 80 && chair.depthCm === 85 && chair.heightCm === 78, "GLB placed at the product's dimensions");
check(!(await page.getByText(/couldn't be loaded/).isVisible()), "GLB loaded without errors");
await shot("05-glb-placed");

// 6. library: search, edit and push changes to placed copies
await openPanel(page, "products");
check((await page.getByTestId("product-card").count()) === 5, "library lists five products");
await page.getByLabel("Search products").fill("rug");
check((await page.getByTestId("product-card").count()) === 1, "search filters the library");
await page.getByLabel("Search products").fill("");
await page.getByTestId("product-card").filter({ hasText: "Elmstead" }).getByRole("button", { name: "Edit product" }).click();
await fill("Width", 220);
await dialog().getByRole("switch", { name: /Also update the 1 placed piece/ }).click();
await dialog().getByRole("button", { name: "Save changes" }).click();
s = await state();
check(s.products.find((p) => p.name.startsWith("Elmstead")).widthCm === 220 && s.rooms[0].furniture[0].widthCm === 220, "editing a product can update its placed copies");
// place the same product again (reused, not re-imported)
await page.getByTestId("product-card").filter({ hasText: "Elmstead" }).getByRole("button", { name: /Place/ }).click();
s = await state();
check(s.rooms[0].furniture.filter((f) => f.productId === s.products.find((p) => p.name.startsWith("Elmstead")).id).length === 2 && s.products.length === 5, "a library product can be placed again without re-importing");
await shot("06-library");

// 7. delete a product: placements stay
await page.getByTestId("product-card").filter({ hasText: "Berber" }).getByRole("button", { name: "Delete product" }).click();
await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
s = await state();
check(s.products.length === 4 && s.rooms[0].furniture.some((f) => f.name === "Berber Wool Rug"), "deleting a product leaves placed pieces in the room");

// 8. reload
await page.reload();
await page.locator("canvas").waitFor();
s = await state();
check(s.products.length === 4 && s.rooms[0].furniture.length === 4, "library and placements survive a reload");
await toView(page, "dollhouse");
await shot("07-after-reload");

// 8b. the library as a full page: filter, group and see a product's details
await openPanel(page, "products");
await page.getByRole("button", { name: "Full page" }).click();
await page.getByTestId("products-page").waitFor();
check((await page.getByTestId("product-tile").count()) === 4, "the full library page shows every product");
await page.getByTestId("products-page").getByRole("combobox", { name: "Placed" }).click();
await page.getByRole("option", { name: "Not placed yet" }).click();
check((await page.getByTestId("product-tile").count()) < 4, "the placed filter narrows the list");
await page.getByTestId("products-page").getByRole("button", { name: "Clear filters" }).click();
await page.getByTestId("products-page").getByRole("button", { name: "Shop", exact: true }).click();
await page.getByTestId("product-tile").filter({ hasText: "Elmstead" }).click();
await dialog().getByText(/^W 220 × D \d+ × H \d+ cm$/).waitFor();
await shot("08b-products-page");
await dialog().getByRole("button", { name: "Close" }).click();

// 8c. tick what you own: placed copies become owned, an unplaced one can go straight into the starter room
{
  const before = await state();
  const placedIds = new Set(before.rooms[0].furniture.map((f) => f.productId).filter(Boolean));
  const placedP = before.products.find((p) => placedIds.has(p.id));
  const unplacedP = before.products.find((p) => !placedIds.has(p.id));
  const picker = page.getByTestId("owned-picker");
  if (!(await picker.getByRole("checkbox").first().isVisible().catch(() => false))) await picker.getByRole("button", { name: /What I own/ }).click();
  await picker.getByRole("checkbox", { name: `I own ${placedP.name}` }).check();
  let after = await state();
  check(after.products.find((p) => p.id === placedP.id).owned && after.rooms[0].furniture.filter((f) => f.productId === placedP.id).every((f) => f.owned), "ticking a product you own marks its placed copies as owned");
  if (unplacedP) {
    await picker.getByRole("checkbox", { name: `I own ${unplacedP.name}` }).check();
    await picker.getByRole("button", { name: after.rooms[0].name, exact: false }).first().click();
    after = await state();
    check(after.rooms[0].furniture.some((f) => f.productId === unplacedP.id && f.owned), "an owned product can be put straight into the starter room");
  }
  await shot("08c-what-i-own");
}
await page.getByRole("button", { name: "Back to the room" }).click();
check((await page.getByTestId("products-page").count()) === 0, "back from the library page returns to the room");

// 9. inspiration board: save a link (picture copied into this browser), a link without a picture, then tag and note
await page.getByRole("button", { name: "Inspiration" }).click();
await page.getByLabel("Pinterest, Instagram or web link").fill(`${fx}/pin`);
await page.getByRole("button", { name: "Save link" }).click();
await page.getByTestId("inspiration-grid").getByRole("button", { name: /Sage green living room/ }).waitFor();
s = await state();
let pin = s.inspiration[0];
check(pin && pin.title === "Sage green living room with oak shelving" && pin.author === "Test Pinner" && pin.imageKey && !pin.imageUrl, "a saved link keeps its title, author and its own copy of the picture");
await page.getByLabel("Pinterest, Instagram or web link").fill(`${fx}/no-picture`);
await page.getByRole("button", { name: "Save link" }).click();
await dialog().getByText("No picture yet. Add a screenshot of the post.").waitFor();
await dialog().getByLabel("Picture file").setInputFiles("tests/e2e/fixtures/sofa.png");
await dialog().locator("img").waitFor();
s = await state();
check(s.inspiration.length === 2 && s.inspiration[0].imageKey, "a screenshot can be added to a link that had no picture");
await dialog().getByRole("button", { name: "Close" }).click();
await page.getByTestId("inspiration-grid").getByRole("button", { name: /Sage green living room/ }).click();
await dialog().getByLabel("Note").fill("Love the shelving");
await dialog().getByRole("combobox", { name: "Room" }).click();
await page.getByRole("option").nth(1).click();
await dialog().getByRole("button", { name: /reference$/ }).click();
await dialog().getByRole("status").waitFor();
s = await state();
pin = s.inspiration.find((p) => p.title?.startsWith("Sage"));
check(pin.note === "Love the shelving" && pin.roomId === s.rooms[0].id && s.rooms[0].photos.length === 1, "a pin can carry a note, be tagged to a room and become a room reference image");
await shot("08-inspiration-pin");
await dialog().getByRole("button", { name: "Close" }).click();
await page.getByRole("button", { name: "Board" }).click();
await dialog().getByRole("button", { name: "Whole home" }).first().waitFor();
await shot("09-inspiration-board");
await dialog().getByRole("button", { name: "Close" }).click();

const relevant = errors.filter((e) => !/GPU stall|WebGL|swiftshader|Automatic fallback/i.test(e));
console.log("console errors:", relevant.length ? relevant : "none");
await browser.close();
if (relevant.length) process.exit(1);
