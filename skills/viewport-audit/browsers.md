# Taking the screenshots

The order every capture follows and the commands for agent-browser and Playwright.

## What every capture needs

Whichever browser drives, each capture follows the same order:

1. Set the viewport to an exact width and height, then load the route.
2. Wait for fonts and images. Scroll to the bottom and back once, so content that loads on scroll is in.
3. Read the sideways scroll, `document.documentElement.scrollWidth - document.documentElement.clientWidth`, and note it against the route and width.
4. Save one screenshot per screen, scrolling by a little less than the viewport height between them, so nothing hides under a sticky bar in every capture.

An outline marks the elements at fault in an evidence screenshot. It changes no layout, and a reload removes it. Use `#e11d48` before the fix and `#16a34a` after:

```js
document.querySelectorAll('main > table').forEach((el) => {
  el.scrollIntoView({ block: 'center' });
  el.style.outline = '3px solid #e11d48';
  el.style.outlineOffset = '2px';
});
```

Take evidence screenshots at twice the pixel density, so they stay sharp. The screens captured for the look can stay at a density of 1.

## agent-browser

```bash
export AGENT_BROWSER_SESSION=viewport-audit
BASE=http://localhost:3000
SHOTS=$(mktemp -d)   # or a folder in the scratch directory the harness provides

agent-browser set viewport 390 844 1
agent-browser open "$BASE/pricing"
agent-browser eval "document.fonts.ready.then(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)"
agent-browser screenshot "$SHOTS/pricing-390-0.png"
agent-browser scroll down 760
agent-browser screenshot "$SHOTS/pricing-390-1.png"
```

The named session keeps the run apart from any browser the person already has open, and `agent-browser close` at the end closes only this one. The third argument of `set viewport` is the pixel density, so pass `2` for evidence.

A state behind a click is opened after the load, as in `agent-browser find role button click --name "Menu"`. Pass the outline to `agent-browser eval` before an evidence screenshot.

## Playwright

Write one short script in the working directory, never in the project. Run it from the project root so it resolves the project's own Playwright, with `SHOTS` exported as it is for agent-browser.

```js
import { createRequire } from 'node:module';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://localhost:3000/pricing', { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  await document.fonts.ready;
  scrollTo(0, document.documentElement.scrollHeight);
  scrollTo(0, 0);
});
console.log(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
await page.screenshot({ path: `${process.env.SHOTS}/pricing-390-0.png` });
await browser.close();
```

Loop it over the routes and the viewport list. A state is one more step after the load, such as `page.getByRole('button', { name: 'Menu' }).click()`. For evidence, open the page with `deviceScaleFactor: 2` and evaluate the outline before the screenshot.

Never close or kill a browser you did not start.

## Looking at many screens

Phone captures are small, so several fit side by side in one image at full size. Where ImageMagick or a similar tool is at hand, tile the screens of one route at one width into a single strip and look at that. Keep each tile at its captured size and the strip under about 1,500px wide, which is four phone screens. A wider image is scaled down when you read it and hides the problems you are looking for. Look at desktop captures one at a time.
