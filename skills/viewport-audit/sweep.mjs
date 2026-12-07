#!/usr/bin/env node
// Drives the viewport-audit sweep with the project's own Playwright, so run it
// from the project root. browsers.md has the usage.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AUDIT = fileURLToPath(new URL('./audit.js', import.meta.url));
const USAGE = `sweep.mjs before|after <base-url> <dir> <route>...
sweep.mjs shot <base-url> <dir> <route> <width>x<height> red|green <file.png> '<marks as JSON>' [state]
sweep.mjs cards <report-dir>`;

const [verb, ...args] = process.argv.slice(2);
const enough = { before: 3, after: 3, shot: 7, cards: 1 }[verb];
if (!enough || args.length < enough) {
  console.error(USAGE);
  process.exit(2);
}

const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const browser = await chromium.launch();

async function open(options = {}) {
  const context = await browser.newContext(options);
  await context.addInitScript({ path: AUDIT });
  const page = await context.newPage();
  // A state that does not exist at a width should fail fast, not hold the sweep.
  page.setDefaultTimeout(3000);
  page.setDefaultNavigationTimeout(30000);
  return page;
}

// <dir>/states.mjs maps a route to the states behind a click on it.
async function statesOf(dir, route) {
  const file = resolve(dir, 'states.mjs');
  return existsSync(file) ? ((await import(pathToFileURL(file))).default[route] ?? {}) : {};
}

async function load(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => __viewportAudit.settle());
}

async function sweep(run, base, dir, routes) {
  const slug = (route) => `route${route.replace(/[^a-z0-9]/gi, '-')}`;
  const stored = resolve(dir, 'store.json');
  mkdirSync(resolve(dir, run), { recursive: true });
  const page = await open();

  await page.goto(base + routes[0]);
  if (existsSync(stored)) await page.evaluate((json) => __viewportAudit.load(json), readFileSync(stored, 'utf8'));
  if (run === 'after') await page.evaluate(() => __viewportAudit.reset('after'));
  const { viewports } = await page.evaluate(() => __viewportAudit.breakpoints());

  for (const route of routes) {
    const states = Object.entries(await statesOf(dir, route));
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      await load(page, base + route);
      console.log((await page.evaluate((run) => __viewportAudit.probe({ run }), run)).line);
      for (const y of await page.evaluate(() => __viewportAudit.screens())) {
        await page.evaluate((top) => __viewportAudit.scroll(top), y);
        await page.screenshot({ path: resolve(dir, run, `${slug(route)}-${width}x${height}-${y}.png`) });
      }
      for (const [state, openState] of states) {
        await load(page, base + route);
        try {
          await openState(page);
        } catch {
          console.log(`${route} [${state}] ${width}×${height} did not open`);
          continue;
        }
        console.log((await page.evaluate((opts) => __viewportAudit.probe(opts), { run, state })).line);
        await page.screenshot({ path: resolve(dir, run, `${slug(route)}-${state}-${width}x${height}.png`) });
      }
    }
  }

  console.log((await page.evaluate((run) => __viewportAudit.digest(run), run)).join('\n'));
  if (run === 'after') console.log(JSON.stringify(await page.evaluate(() => __viewportAudit.compare()), null, 2));
  writeFileSync(stored, await page.evaluate(() => __viewportAudit.dump()));
}

async function shot(base, dir, route, size, color, file, marks, state) {
  const [width, height] = size.split('x').map(Number);
  const page = await open({ viewport: { width, height }, deviceScaleFactor: 2 });
  await load(page, base + route);
  if (state) await (await statesOf(dir, route))[state](page);
  console.log(JSON.stringify(await page.evaluate((opts) => __viewportAudit.mark(opts.marks, { color: opts.color }), { marks: JSON.parse(marks), color })));
  await page.screenshot({ path: file });
}

async function cards(out) {
  const page = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(resolve(out, 'index.html')).href);
  for (const card of await page.locator('article').all()) {
    await card.screenshot({ path: resolve(out, await card.getAttribute('data-card')) });
  }
}

try {
  if (verb === 'shot') await shot(...args);
  else if (verb === 'cards') await cards(...args);
  else await sweep(verb, args[0], args[1], args.slice(2));
} finally {
  await browser.close();
}
