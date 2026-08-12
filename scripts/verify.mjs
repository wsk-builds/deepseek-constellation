import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  let file = url.pathname === "/" ? "/index.html" : url.pathname;
  try {
    const buf = await readFile(join(root, decodeURIComponent(file)));
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});

await new Promise((r) => server.listen(8765, "127.0.0.1", r));
const base = "http://127.0.0.1:8765";

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: "new",
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});

const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => page.screenshot({ path: join(root, "scripts", `${name}.png`) });
const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

try {
  await page.goto(`${base}/?skip=1`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForSelector(".star-node.origin");
  await page.waitForFunction(() => document.getElementById("intro")?.hidden === true);
  await sleep(700);
  await shot("01-desktop");

  const starCount = await page.$$eval(".star-node", (els) => els.length);
  check("renders stars", starCount >= 28, `${starCount} nodes`);
  const edgeCount = await page.$$eval(".edge", (els) => els.length);
  check("renders edges", edgeCount >= 20, `${edgeCount} edges`);
  check("v3 node exists", await page.$('[data-id="v3"]'));

  const introGone = await page.$eval("#intro", (el) => el.hidden || getComputedStyle(el).display === "none");
  check("intro dismissed", introGone);

  const box = await page.$eval('[data-id="v3"]', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  });
  check("v3 on screen", box.w > 4 && box.x > 0 && box.y > 0, JSON.stringify(box));

  await page.hover('[data-id="v3"]');
  await sleep(350);
  const hoverText = await page.$eval("#hover-card", (el) => el.innerText);
  const hoverOn = await page.$eval("#hover-card", (el) => !el.hidden && el.classList.contains("is-on"));
  check("hover card appears", hoverOn && hoverText.includes("DeepSeek-V3"), hoverText.slice(0, 90));
  await shot("02-hover-v3");

  await page.click('[data-id="v3"]');
  await sleep(500);
  const sheetText = await page.$eval("#detail-sheet", (el) => el.innerText);
  const sheetOn = await page.$eval("#detail-sheet", (el) => el.classList.contains("is-on"));
  const hasOfficial = await page.$eval("#detail-sheet", (el) =>
    Boolean(el.querySelector('a[href*="deepseek.com"], a[href*="github.com/deepseek-ai"], a[href*="arxiv.org"]'))
  );
  check("detail sheet opens", sheetOn && sheetText.includes("671"));
  check("detail has official link", hasOfficial);
  check("hash updates", page.url().includes("#star/v3"), page.url());
  await shot("03-detail-v3");

  await page.keyboard.press("Escape");
  await sleep(420);
  check("escape closes detail", await page.$eval("#detail-sheet", (el) => !el.classList.contains("is-on")));

  await page.click("#btn-search");
  await page.waitForSelector("#search-overlay.is-on", { timeout: 4000 });
  await page.type("#search-input", "R1");
  await sleep(180);
  const rows = await page.$$eval(".search-row", (els) => els.map((e) => e.innerText));
  check("search ranks DeepSeek-R1 first", rows[0]?.includes("DeepSeek-R1"), rows[0]);
  await shot("04-search");
  await page.keyboard.press("Enter");
  await sleep(500);
  check("search opens R1", await page.$eval("#detail-sheet", (el) => el.innerText.includes("DeepSeek-R1")));

  await page.keyboard.press("Escape");
  await sleep(450);
  await page.click('#legend [data-branch="reasoning"]');
  await sleep(400);
  const isolated = await page.$eval('[data-id="coder"]', (el) => el.classList.contains("is-off-branch") || el.classList.contains("is-dim"));
  const r1Still = await page.$eval('[data-id="r1"]', (el) => !el.classList.contains("is-off-branch"));
  check("branch isolate dims other arms", isolated && r1Still);
  await shot("05-branch-reasoning");

  await page.goto(`${base}/?skip=1#star/v4-flash-0731`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#detail-sheet.is-on", { timeout: 5000 });
  await sleep(400);
  const deep = await page.$eval("#detail-sheet", (el) =>
    el.innerText.includes("V4-Flash-0731") && el.querySelectorAll("a.source-link").length >= 2
  );
  check("deep link opens latest star", deep);
  await shot("06-deeplink-flash");

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(`${base}/?skip=1#star/origin`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#detail-sheet.is-on", { timeout: 5000 });
  await sleep(400);
  await shot("07-mobile-origin");
  const mobileSheet = await page.$eval("#detail-sheet", (el) => {
    const r = el.getBoundingClientRect();
    return { w: r.width, bottom: r.bottom, h: window.innerHeight };
  });
  check("mobile sheet is full width", mobileSheet.w >= 380, JSON.stringify(mobileSheet));

  await page.keyboard.press("Escape");
  await sleep(300);
  await shot("08-mobile-sky");

  check("no page errors", errors.length === 0, errors.join(" | ") || "clean");
} catch (err) {
  check("script completed", false, String(err));
  await shot("99-error").catch(() => {});
} finally {
  console.log(JSON.stringify({ results, errors }, null, 2));
  await browser.close();
  server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
