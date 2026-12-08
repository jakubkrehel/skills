import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { step: { type: 'string', default: '40' }, at: { type: 'string', default: '' } },
});
const [base, ...routes] = positionals;
if (!base || !routes.length) {
  console.error('usage: node sweep.mjs <base-url> <route>... [--step 40] [--at 639,640]');
  process.exit(2);
}

const step = Number(values.step);
const grid = Array.from({ length: Math.floor(1600 / step) + 1 }, (_, i) => 320 + i * step);
const extra = values.at.split(',').filter(Boolean).map(Number);
const widths = [...new Set([...grid, 1920, ...extra])].sort((a, b) => a - b);

const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const browser = await chromium.launch();

try {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: widths[0], height: 900 } });
  await context.addInitScript('Math.random = () => 0.5');
  await context.addInitScript(readFileSync(new URL('./measure.js', import.meta.url), 'utf8'));
  const page = await context.newPage();
  await page.clock?.setFixedTime(new Date('2026-01-15T10:00:00'));

  for (const route of routes) {
    await page.setViewportSize({ width: widths[0], height: 900 });
    await page.goto(new URL(route, base).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => __viewportAudit.settle());
    const root = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
    console.log(`${route} root font size ${root}`);

    const runs = [];
    for (const [i, width] of widths.entries()) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const result = await page.evaluate(() => __viewportAudit.measure());
      for (const line of result.lines) console.log(`${route} ${line}`);
      if (!result.failed) continue;
      const last = runs.at(-1);
      if (last && last.end === i - 1) {
        last.end = i;
        if (result.scroll > last.scroll) Object.assign(last, { scroll: result.scroll, worst: width });
      } else {
        runs.push({ start: i, end: i, worst: width, scroll: result.scroll });
      }
    }

    const summary = runs.map((r) => `${widths[r.start]} to ${widths[r.end]} (worst ${r.worst})`);
    console.log(`${route} ${summary.length ? `fails at ${summary.join(', ')}` : 'holds at every width'}`);
  }
} finally {
  await browser.close();
}
