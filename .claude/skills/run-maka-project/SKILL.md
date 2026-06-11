---
name: run-maka-project
description: Build, run, and screenshot the MakkyDualCare (makkydualcare.com) static marketing site. Use when asked to run, serve, preview, screenshot, or visually verify the maka-project site, its pages (index/home, tyres/Autohub, laundry/Laundry Haven), or its HTML/CSS/JS changes.
---

# Run MakkyDualCare (maka-project)

A 3-page **static** marketing site — `index.html` (home), `tyres.html`
(Makky's Autohub), `laundry.html` (Makky's Laundry Haven). No framework, no
build step: Tailwind, AOS, and Font Awesome all load from CDNs at runtime, and
`js/main.js` wires up the mobile menu, scroll-aware header, smooth scroll, and
WhatsApp links.

There is nothing to compile. To *see* a change you serve the folder and drive a
real browser. The driver does both:
[`.claude/skills/run-maka-project/driver.mjs`](driver.mjs) starts an in-process
static server and drives the **system-installed Chrome** via `playwright-core`
(no Playwright browser download). It renders each page at desktop + mobile
widths, exercises the mobile menu, and writes PNGs to
`.claude/skills/run-maka-project/shots/`.

> All paths below are relative to the project root — the directory containing
> `index.html` and `package.json`.

## Prerequisites

- **Node** (tested on v24) and **Chrome** (or Edge) installed on the machine.
- One npm package, browser binaries **not** included:
  ```bash
  npm install --no-save playwright-core
  ```
  `playwright-core` ships no browsers on purpose; the driver points Playwright at
  the Chrome already on disk. On Windows it auto-detects
  `C:\Program Files\Google\Chrome\Application\chrome.exe` (then the x86 path,
  the per-user path, then Edge). Override with `MAKA_CHROME=...\chrome.exe`.

No `npm run build` exists and none is needed — `npm test` is a stub that exits 1.

## Run (agent path) — the driver

From the project root:

```bash
# Full sweep: all 3 pages x {desktop, mobile} + mobile-menu interaction check.
node .claude/skills/run-maka-project/driver.mjs smoke

# One full-page desktop screenshot of a single page (index | tyres | laundry).
node .claude/skills/run-maka-project/driver.mjs shot tyres

# Prove the mobile hamburger toggles #mobileMenu open (asserts + screenshots).
node .claude/skills/run-maka-project/driver.mjs menu
```

`smoke` prints a per-page line (viewport, `<title>`, output path) and ends with
`SMOKE OK`. Screenshots land in `.claude/skills/run-maka-project/shots/`:
`index-desktop.png`, `tyres-mobile.png`, `index-mobile-menu-open.png`, etc.
**Open the PNGs and look** — a render that loaded but is blank or wrong won't
fail the run.

Env overrides: `MAKA_CHROME` (browser exe), `MAKA_PORT` (default `8137`),
`MAKA_ROOT` (site root to serve; defaults to the project root).

## Run (human path)

Serve the folder and open it in a normal browser:

```bash
python -m http.server 8137 --bind 127.0.0.1
# then open http://127.0.0.1:8137/index.html
```

Useless headless — there's no window — which is exactly why the driver exists.

## Gotchas

- **Full-page screenshots show blank gaps below the fold.** Most sections use
  AOS (`data-aos`) and start at `opacity:0`, animating in only when scrolled
  into view. A `fullPage` screenshot keeps the viewport at the top, so
  below-fold AOS elements never trigger and photograph empty (very visible on
  `tyres-desktop.png` / `laundry-desktop.png`). The content *is* there — it's an
  animation artifact, not a broken page. To capture a specific section filled
  in, scroll to it first (`page.locator(sel).scrollIntoViewIfNeeded()`) before
  shooting.
- **Everything depends on the network.** Tailwind, Google Fonts, Font Awesome,
  and AOS are CDN `<script>`/`<link>` tags. Offline, the page renders unstyled.
  The driver waits for `networkidle`, so a slow CDN just makes runs slower.
- **The `tailwindcss` devDependency is a red herring.** Pages load
  `https://cdn.tailwindcss.com` directly; the local Tailwind is unused and there
  is no Tailwind config or compiled stylesheet. Don't try to "build CSS."
- **Repo is double-nested.** The real project (with `index.html`) may sit one
  level down, e.g. `maka-project-main/maka-project-main/`. Run from the inner
  folder that actually contains `index.html`.

## Troubleshooting

- `No Chrome/Edge found` → install Chrome, or set
  `MAKA_CHROME=C:\path\to\chrome.exe`.
- `Cannot find package 'playwright-core'` → run
  `npm install --no-save playwright-core` from the project root first.
- `EADDRINUSE` on 8137 → a stale server is holding the port; rerun with
  `MAKA_PORT=8200 node .claude/skills/run-maka-project/driver.mjs smoke`.
- 404s for every page → you're in the wrong directory or `MAKA_ROOT` is off;
  run from the folder containing `index.html`.
