# Taking the screenshots

The order every capture follows, the sweep and the commands for agent-browser and Playwright.

## What every capture needs

Whichever browser drives, each capture follows the same order:

1. Set the viewport to an exact width and height, then load the route.
2. Freeze the page, then wait for fonts, images and network idle. Scroll to the bottom and back once, so content that loads on scroll is in.
3. Read the sideways scroll, `document.documentElement.scrollWidth - document.documentElement.clientWidth`, and note it against the route and width.
4. Save one screenshot per screen, scrolling by a little less than the viewport height between them, so nothing hides under a sticky bar in every capture.

Freeze means no animation or transition, set with `*,*::before,*::after{animation:none!important;transition:none!important}` or by emulating reduced motion. Make lazy images eager. `__viewportAudit.settle()` in [measure.js](measure.js) does the freeze, the lazy images and the waiting in one call.

Pin what changes on its own. Fix the clock and `Math.random` before the load, park a carousel on its first slide and use the project's seed data or a stub for dates, counters and feeds. Playwright takes `page.clock.setFixedTime` and an init script for `Math.random`. Where something still moves between two captures, note it and never call it a finding.

An outline marks the elements at fault in an evidence screenshot. It changes no layout, and a reload removes it. Use `#e11d48` before the fix and `#16a34a` after:

```js
document.querySelectorAll('main > table').forEach((el) => {
  el.scrollIntoView({ block: 'center' });
  el.style.outline = '3px solid #e11d48';
  el.style.outlineOffset = '2px';
});
```

Take evidence screenshots at twice the pixel density, so they stay sharp. The screens captured for the look can stay at a density of 1.

## The sweep

Run it from the project root, once for every route, so it resolves the project's own Playwright. `SKILL` is the folder this skill lives in.

```bash
node "$SKILL/sweep.mjs" http://localhost:3000 / /pricing /blog/longest-post --at 639,640,767,768
```

`--at` adds the exact breakpoint widths to the 40px grid, and `--step` changes the grid, from 20 to 50. It loads each route once, freezes it with `settle()` and resizes in place. The output reads like this:

```
/pricing root font size 16px
/pricing 360 scrolls 424px sideways
/pricing   table.min-w-\[720px\] spans 16 to 736
/pricing   div.\@container.card crosses 384px between 640 and 680
/pricing fails at 320 to 640 (worst 320)
```

An element line names the deepest element past the edge, and skips what an ancestor clips with its own overflow. It is a lead and not a verdict. A drawer parked off screen shows up too, so look at it in a screenshot. A crossing line gives the two sweep widths that hold either side of a container threshold.

A state behind a click is measured the same way, by calling `__viewportAudit.measure()` once it is open.

Without Playwright, load [measure.js](measure.js) with `agent-browser eval "$(cat "$SKILL/measure.js")"`, then call `agent-browser eval "JSON.stringify(__viewportAudit.measure())"` after each `agent-browser set viewport`. Go from the narrowest width to the widest in one page, so a crossing has a neighbour to compare with.

## agent-browser

```bash
export AGENT_BROWSER_SESSION=viewport-audit
BASE=http://localhost:3000
SHOTS=$(mktemp -d)   # or a folder in the scratch directory the harness provides

agent-browser set viewport 390 844 1
agent-browser open "$BASE/pricing"
agent-browser eval "$(cat "$SKILL/measure.js")"
agent-browser eval "__viewportAudit.settle().then(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)"
agent-browser screenshot "$SHOTS/pricing-390-0.png"
agent-browser scroll down 760
agent-browser screenshot "$SHOTS/pricing-390-1.png"
```

The named session keeps the run apart from any browser the person already has open, and `agent-browser close` at the end closes only this one. The third argument of `set viewport` is the pixel density, so pass `2` for evidence.

A state behind a click is opened after the load, as in `agent-browser find role button click --name "Menu"`. Pass the outline to `agent-browser eval` before an evidence screenshot.

## Playwright

Write one short script in the working directory, never in the project. Run it from the project root so it resolves the project's own Playwright, with `SHOTS` and `SKILL` exported.

```js
import { createRequire } from 'node:module';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
await context.addInitScript({ path: `${process.env.SKILL}/measure.js` });
await context.addInitScript('Math.random = () => 0.5');
const page = await context.newPage();
await page.clock.setFixedTime(new Date('2026-01-15T10:00:00'));
await page.goto('http://localhost:3000/pricing', { waitUntil: 'networkidle' });
await page.evaluate(() => __viewportAudit.settle());
console.log(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
await page.screenshot({ path: `${process.env.SHOTS}/pricing-390-0.png`, animations: 'disabled' });
await browser.close();
```

Loop it over the routes and the viewport list. A state is one more step after the load, such as `page.getByRole('button', { name: 'Menu' }).click()`. For evidence, open the context with `deviceScaleFactor: 2` and evaluate the outline before the screenshot.

Never close or kill a browser you did not start.

## Looking at many screens

Phone captures are small, so several fit side by side in one image at full size. Where ImageMagick or a similar tool is at hand, tile the screens of one route at one width into a single strip and look at that. Keep each tile at its captured size and the strip under about 1,500px wide, which is four phone screens. A wider image is scaled down when you read it and hides the problems you are looking for. Look at desktop captures one at a time.
