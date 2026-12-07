# Taking the screenshots

The commands for agent-browser and Playwright, the output folder and the report format.

## What every capture needs

Whichever browser drives, each capture follows the same order:

1. Set the viewport to an exact width and height, then load the route fresh.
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

Write one short script in the temp directory, never in the project, and run it from the project root so it resolves the project's own Playwright.

```js
import { createRequire } from 'node:module';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://localhost:3000/pricing', { waitUntil: 'networkidle' });
console.log(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
await page.screenshot({ path: '/tmp/shots/pricing-390-0.png' });
await browser.close();
```

Loop it over the routes and the viewport list. A state is one more step after the load, such as `page.getByRole('button', { name: 'Menu' }).click()`. For evidence, open the page with `deviceScaleFactor: 2` and evaluate the outline before the screenshot.

Never close or kill a browser you did not start.

## Looking at many screens

Phone captures are small, so several fit side by side in one image at full size. Where ImageMagick or a similar tool is at hand, tile the screens of one route at one width into a single strip and look at that. Keep each tile at its captured size and the strip under about 1,500px wide, which is four phone screens. A wider image is scaled down when you read it and hides the problems you are looking for. Look at desktop captures one at a time.

## The output folder

Evidence goes on the desktop, where the person will find it:

```bash
DESKTOP="$HOME/Desktop"
command -v xdg-user-dir >/dev/null && DESKTOP=$(xdg-user-dir DESKTOP)
OUT="$DESKTOP/viewport-audit/<project>-$(date +%F)"
mkdir -p "$OUT"
```

`<project>` is the name of the repository's directory. On Windows the desktop is `%USERPROFILE%\Desktop`, or the OneDrive desktop when that folder is redirected. Where `$HOME/Desktop` does not exist, which is common in a container or on a remote machine, use `viewport-audit/<project>-<date>/` at the project root. List `viewport-audit/` in `.git/info/exclude` and say where the evidence went. Where the folder for today already exists, add `-2` to the name instead of overwriting it.

Only evidence goes in this folder. The screens captured for the look, the scripts and the notes are working files. They stay in the system temp directory, or in the scratch directory the harness provides.

| File | Holds |
| --- | --- |
| `report.md` | Every finding, as below |
| `03-pricing-table-390-before.png` | The outlined viewport before the fix |
| `03-pricing-table-390-after.png` | The same viewport after it |

Keep a notes file in the working directory through the run. Add each finding's viewport, state and outlined selectors as you confirm it. A run of hours outlives its context, and the after screenshots are taken from those notes.

## The report

Write `report.md` from the notes once the fixes are in:

```markdown
# Viewport audit · ledgerly-web

2026-12-06 · http://localhost:5173 · captured with agent-browser

Six routes at ten viewports. Nine findings, eight fixed.

Widths: 320, 390, 639, 640, 767, 768, 1023, 1024, 1920 and 844 by 390.

## 3. Comparison table pushes the page sideways

Broken · Fixed · `/pricing` · 320–640px · `better-layout`

**What was wrong.** The table keeps a 720px minimum, so the whole page scrolls 424px sideways at 320px.

**What changed.** The table scrolls inside its own container and the page stays still.

**Files.** `src/pages/Pricing.tsx:66`

| Before, 390 × 844 | After, 390 × 844 |
| --- | --- |
| ![Before](03-pricing-table-390-before.png) | ![After](03-pricing-table-390-after.png) |

## Routes covered

- `/`
- `/pricing`, also with the sales dialog open

## Not looked at

- Dark theme
- `/app/invoices/[id]`, which needs seeded data
```

Write what was wrong and what changed as what a person sees. A finding that was left reads `Left for you` in place of `Fixed`, has one image and gives the reason under **Why it was left**. A fix with no after screenshot reads `Fixed, not verified`. Files are cited at their lines after the fix.

A cause that looks different in two bands gets a second pair of screenshots in the same table.
