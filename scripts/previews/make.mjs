// Draws the pictures of furniture in public/previews: the ones missing or out of date, or all of them.
// Needs the app running. After changing how a model is drawn, name its pieces (or use --all).
// Usage: node scripts/previews/make.mjs [baseUrl] [--all | piece ids...]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http")) ?? "http://localhost:3000";
const named = args.filter((a) => !a.startsWith("http") && !a.startsWith("--"));
const dir = new URL("../../public/previews/", import.meta.url).pathname;
const list = `${dir}stamps.json`;
mkdirSync(dir, { recursive: true });
const stamps = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
const save = () => writeFileSync(list, JSON.stringify(Object.fromEntries(Object.entries(stamps).sort(([a], [b]) => (a < b ? -1 : 1))), null, 0).replaceAll(",", ",\n") + "\n");

const exe = [process.env.CHROME_PATH, "/opt/pw-browsers/chromium", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
// a browser each: one draws everything its pages ask for on a single core
const browsers = [];
const open = async () => {
  const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  browsers.push(browser);
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.on("pageerror", (e) => console.error(String(e)));
  await page.goto(`${base}/piece-pictures`);
  await page.waitForFunction(() => window.drawPiece && document.querySelector("canvas"));
  await page.evaluate(() => window.loadMaterials());
  await page.waitForTimeout(8000);
  return page;
};
const pages = await Promise.all([open(), open(), open()]);
const now = await pages[0].evaluate(() => window.pieceIds());
const todo = Object.keys(now).filter((id) => (named.length ? named.includes(id) : args.includes("--all") || stamps[id] !== now[id] || !existsSync(`${dir}${id}.webp`)));
console.log(`${todo.length} of ${Object.keys(now).length} to draw`);
let done = 0;
const failed = [];
await Promise.all(
  pages.map(async (page) => {
    for (let id = todo.shift(); id; id = todo.shift()) {
      try {
        const url = await page.evaluate((x) => window.drawPiece(x), id);
        writeFileSync(`${dir}${id}.webp`, Buffer.from(url.split(",")[1], "base64"));
        stamps[id] = now[id];
      } catch (e) {
        failed.push(id);
        console.error(id, String(e).slice(0, 200));
      }
      if (++done % 50 === 0) save();
    }
  }),
);
// pictures of pieces no longer offered
for (const f of readdirSync(dir)) if (f.endsWith(".webp") && !now[f.slice(0, -5)]) rmSync(dir + f);
for (const id of Object.keys(stamps)) if (!now[id]) delete stamps[id];
save();
await Promise.all(browsers.map((b) => b.close()));
if (failed.length) process.exitCode = 1;
