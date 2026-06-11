// driver.mjs — serve the MakkyDualCare site and poke it in a real browser.
//
// There's no build step: Tailwind loads from a CDN, so "running" the site is
// really just serving the folder and aiming a browser at it. This does both —
// starts a static server, then drives whatever Chrome (or Edge) is already on
// the machine through playwright-core, so there's no browser to download. It
// shoots every page at desktop and mobile size, clicks the mobile menu open,
// and drops the PNGs in shots/.
//
// Run it from the folder that has index.html:
//   node .claude/skills/run-maka-project/driver.mjs smoke      # the works: 3 pages x 2 sizes + menu check
//   node .claude/skills/run-maka-project/driver.mjs shot index # just one full-page desktop shot
//   node .claude/skills/run-maka-project/driver.mjs menu        # check the mobile hamburger opens
//
// Knobs:
//   MAKA_CHROME   chrome/edge exe — found on its own under Windows
//   MAKA_PORT     static server port, 8137 by default
//   MAKA_ROOT     folder to serve, defaults to the project root

import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(__dirname, 'shots');
const ROOT = process.env.MAKA_ROOT || resolve(__dirname, '..', '..', '..');
const PORT = Number(process.env.MAKA_PORT || 8137);
const PAGES = ['index', 'tyres', 'laundry'];

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json',
};

function findChrome() {
  if (process.env.MAKA_CHROME) return process.env.MAKA_CHROME;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ];
  const hit = candidates.find((p) => p && existsSync(p));
  if (!hit) throw new Error('No Chrome/Edge found. Set MAKA_CHROME=path\\to\\chrome.exe');
  return hit;
}

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      const file = join(ROOT, p);
      if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((ok) => server.listen(PORT, '127.0.0.1', () => ok(server)));
}

async function withBrowser(fn) {
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    return await fn(browser);
  } finally {
    await browser.close();
    server.close();
  }
}

const base = () => `http://127.0.0.1:${PORT}`;

async function shotPage(browser, name, { width = 1280, height = 900, tag = 'desktop' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.goto(`${base()}/${name}.html`, { waitUntil: 'networkidle' });
  const title = await page.title();
  const out = join(SHOTS, `${name}-${tag}.png`);
  await page.screenshot({ path: out, fullPage: true });
  await ctx.close();
  console.log(`  ${name}.html [${tag} ${width}x${height}] "${title}" -> ${out}`);
  return title;
}

// Tap the hamburger and make sure #mobileMenu actually loses its `hidden` class.
async function menuCheck(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(`${base()}/index.html`, { waitUntil: 'networkidle' });
  const hiddenBefore = await page.locator('#mobileMenu').evaluate((el) => el.classList.contains('hidden'));
  await page.locator('#mobileMenuButton').click();
  await page.waitForTimeout(300);
  const hiddenAfter = await page.locator('#mobileMenu').evaluate((el) => el.classList.contains('hidden'));
  await page.screenshot({ path: join(SHOTS, 'index-mobile-menu-open.png'), fullPage: false });
  await ctx.close();
  const pass = hiddenBefore === true && hiddenAfter === false;
  console.log(`  mobile menu: hidden ${hiddenBefore} -> ${hiddenAfter}  ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) throw new Error('mobile menu toggle did not work');
}

async function main() {
  const cmd = process.argv[2] || 'smoke';
  await mkdir(SHOTS, { recursive: true });
  console.log(`root=${ROOT}`);
  console.log(`chrome=${findChrome()}`);

  if (cmd === 'shot') {
    const name = process.argv[3] || 'index';
    await withBrowser((b) => shotPage(b, name));
  } else if (cmd === 'menu') {
    await withBrowser(menuCheck);
  } else if (cmd === 'smoke') {
    await withBrowser(async (b) => {
      console.log('-- desktop --');
      for (const p of PAGES) await shotPage(b, p, { tag: 'desktop' });
      console.log('-- mobile --');
      for (const p of PAGES) await shotPage(b, p, { width: 390, height: 844, tag: 'mobile' });
      console.log('-- interaction --');
      await menuCheck(b);
    });
    console.log('SMOKE OK');
  } else {
    console.error(`unknown command: ${cmd} (use: smoke | shot <page> | menu)`);
    process.exit(2);
  }
}

main().catch((e) => { console.error('DRIVER FAILED:', e.message); process.exit(1); });
