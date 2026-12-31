// Draws the pictures of lamp shades in public/shades, which the piece panel shows to choose from.
// Needs the app running. Usage: node scripts/previews/shades.mjs [baseUrl] [shade ids...]
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http")) ?? "http://localhost:3000";
const named = args.filter((a) => !a.startsWith("http"));
const dir = new URL("../../public/shades/", import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const exe = [process.env.CHROME_PATH, "/opt/pw-browsers/chromium", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
page.on("pageerror", (e) => console.error(String(e)));
await page.goto(`${base}/piece-pictures`);
await page.waitForFunction(() => window.drawShade && document.querySelector("canvas"));
await page.evaluate(() => window.loadMaterials());
await page.waitForTimeout(5000);
const ids = await page.evaluate(() => window.shadeIds());
for (const id of ids.filter((x) => !named.length || named.includes(x))) {
  const url = await page.evaluate((x) => window.drawShade(x), id);
  writeFileSync(`${dir}${id}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
for (const f of readdirSync(dir)) if (!ids.includes(f.replace(/\.webp$/, ""))) rmSync(dir + f);
await browser.close();
