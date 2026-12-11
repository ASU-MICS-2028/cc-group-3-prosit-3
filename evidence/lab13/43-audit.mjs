// #43 inclusion audit of the built citizen app: slow network, slow phone, offline, small screens and big text.
// This is EMULATION in desktop Chrome, not a test on a real low-end phone.
//
// Usage:
//   (cd mobile && VITE_API_URL= npm run build)
//   mkdir -p /tmp/audit && (cd /tmp/audit && npm init -y >/dev/null && npm i puppeteer-core@23)
//   PUPPETEER_DIR=/tmp/audit node evidence/lab13/43-audit.mjs mobile/dist
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { createGzip } from 'node:zlib';

const require = createRequire(join(resolve(process.env.PUPPETEER_DIR ?? '.'), 'package.json'));
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DIST = resolve(process.argv[2] ?? 'mobile/dist');
const PORT = 4190;
const URL_ = `http://localhost:${PORT}/`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
// "Slow 3G"-like: 400 kbit/s each way, 400 ms round trip. CPU slowed 6x.
const SLOW = { offline: false, downloadThroughput: 50_000, uploadThroughput: 50_000, latency: 400 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  const server = createServer((req, res) => {
    let file = join(DIST, decodeURIComponent(new URL(req.url, URL_).pathname));
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(createGzip()).pipe(res);
  });
  return new Promise((r) => server.listen(PORT, () => r(server)));
}
const stop = (server) => new Promise((r) => { server.closeAllConnections(); server.close(r); });

async function newPage(browser, { slow = false, blockFonts = false } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 360, height: 740 });
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  const bytes = { app: 0, fonts: 0 };
  const urls = new Map();
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => {
    const u = urls.get(e.requestId) ?? '';
    if (u.startsWith(URL_)) bytes.app += e.encodedDataLength;
    else if (/fonts\.(googleapis|gstatic)\.com/.test(u)) bytes.fonts += e.encodedDataLength;
  });
  if (blockFonts) await cdp.send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'] });
  if (slow) {
    await cdp.send('Network.emulateNetworkConditions', SLOW);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  return { page, context, bytes };
}

/** Milliseconds from navigation until the first reading card is on screen. */
async function timeToReadings(page) {
  const t0 = Date.now();
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForSelector('.dial', { timeout: 90_000 });
  return Date.now() - t0;
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

async function loading(browser) {
  console.log('## 1. First visit on a slow network and slow phone (emulated: 400 kbit/s, 400 ms, CPU /6)');
  for (const blockFonts of [false, true]) {
    const { page, context, bytes } = await newPage(browser, { slow: true, blockFonts });
    const ms = await timeToReadings(page);
    await page.waitForNetworkIdle({ idleTime: 1500, timeout: 90_000 }).catch(() => {});
    console.log(`${blockFonts ? 'Google Fonts blocked' : 'as shipped          '}: readings on screen after ${seconds(ms)}; downloaded app ${kb(bytes.app)}, fonts ${kb(bytes.fonts)}`);
    await context.close();
  }
}

async function offline(browser) {
  console.log('\n## 2. Opening the app with the server gone (after N visits with it up)');
  for (const visits of [1, 2]) {
    let server = await serve();
    const { page, context } = await newPage(browser);
    for (let i = 0; i < visits; i++) {
      await page.goto(URL_, { waitUntil: 'networkidle0' });
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await wait(1000);
    }
    await stop(server);
    await page.setCacheEnabled(false); // only the service worker may help, as after a day away
    let result;
    try {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 });
      await wait(2500);
      result = (await page.$('.dial')) ? 'app opens' : 'BROKEN: page loads but the app does not start (blank screen)';
    } catch {
      result = 'BROKEN: nothing loads';
    }
    console.log(`after ${visits} visit(s): ${result}`);
    await context.close();
    server = null;
  }
}

async function layout(browser) {
  console.log('\n## 3. 320 px wide screen, normal and 200% text: sideways overflow and touch targets under 44 px');
  const { page, context } = await newPage(browser);
  await page.setViewport({ width: 320, height: 640 });
  const screens = [['home', 'Home'], ['alerts', 'Alerts'], ['report', 'Report']];
  for (const zoom of [100, 200]) {
    await page.goto(URL_, { waitUntil: 'networkidle0' });
    await page.evaluate((z) => (document.documentElement.style.fontSize = `${z}%`), zoom);
    for (const [name, label] of screens) {
      const button = await page.$(`nav button[aria-label^="${label}"]`);
      if (!button) {
        console.log(`text ${zoom}% ${name.padEnd(6)}: not in this build`);
        continue;
      }
      await button.evaluate((b) => b.click());
      await wait(300);
      await page.$$eval('details.why summary', (all) => all.slice(0, 1).forEach((s) => !s.parentElement.open && s.click()));
      const r = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll('button, a, select, summary, textarea, input')]
          .map((e) => [e, e.getBoundingClientRect()])
          .filter(([, b]) => b.width > 0 && (b.height < 43.5 || b.width < 43.5))
          .map(([e, b]) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 30)}" ${Math.round(b.width)}x${Math.round(b.height)}`),
      }));
      console.log(`text ${zoom}% ${name.padEnd(6)}: overflow ${r.overflow}px; small targets: ${r.small.length ? r.small.join('; ') : 'none'}`);
    }
  }
  await context.close();
}

async function language(browser) {
  console.log('\n## 4. Languages');
  const { page, context } = await newPage(browser);
  await page.goto(URL_, { waitUntil: 'networkidle0' });
  console.log(`page language declared: ${await page.evaluate(() => document.documentElement.lang)}`);
  console.log(`language switcher in the app: ${await page.evaluate(() => (document.querySelector('[data-language], select[name="language"]') ? 'yes' : 'no'))}`);
  await context.close();
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
console.log(`# #43 audit of the built citizen app, ${new Date().toISOString()}`);
console.log('# Emulated in desktop Chrome with sample data. Not a real phone, not a real network.\n');
let server = await serve();
await loading(browser);
await stop(server);
await offline(browser);
server = await serve();
await layout(browser);
await language(browser);
await stop(server);
await browser.close();
