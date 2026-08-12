import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/plain",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const file = url.pathname === "/" ? "/index.html" : url.pathname;
  try {
    const buf = await readFile(join(root, decodeURIComponent(file)));
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});

await new Promise((r) => server.listen(8768, "127.0.0.1", r));
const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: "new",
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

await page.goto("http://127.0.0.1:8768/", { waitUntil: "domcontentloaded" });
await page.waitForFunction(
  () => document.getElementById("intro")?.hidden === true || document.getElementById("intro")?.classList.contains("is-done"),
  { timeout: 6000 }
);
await new Promise((r) => setTimeout(r, 400));
const stars = await page.$$eval(".star-node", (els) => els.length);
const introHidden = await page.$eval(
  "#intro",
  (el) => el.hidden || el.classList.contains("is-done") || getComputedStyle(el).display === "none"
);
await page.screenshot({ path: join(root, "scripts", "intro-fixed.png") });
console.log(JSON.stringify({ stars, introHidden, errors }, null, 2));
await browser.close();
server.close();
process.exit(introHidden && stars >= 28 && errors.length === 0 ? 0 : 1);
