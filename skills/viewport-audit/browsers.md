# Driving the browser

Commands for the sweep in each browser, the output folder and the capture steps. Every browser runs the same helpers from [audit.js](audit.js), so results match whichever one drives.

## Loading the helpers

[audit.js](audit.js) defines `window.__viewportAudit`. Register it as an init script so every page load has it. It changes nothing in the page until `mark()` draws an overlay, and `probe()` keeps its results in `sessionStorage` under one key, so they survive navigation within one origin.

| Call | Returns |
| --- | --- |
| `breakpoints()` | The breakpoints in the loaded stylesheets and the `viewports` list of width and height pairs |
| `settle()` | A promise that resolves once fonts and images have loaded and finite animations have ended |
| `screens()` | The scroll offset of each screen of the page. Each step leaves out the height that fixed and sticky bars cover, so nothing hides behind them in every capture |
| `probe({ run, state, quiet })` | What failed at this width, and stores it. `run` defaults to `before`. `state` names an opened menu or dialog. `quiet` returns one line in place of the detail |
| `digest(run)` | Every stored result, one line per failing element with the widths it fails across |
| `compare()` | The `before` run against the `after` run, as `pageScroll`, `resolved`, `remaining`, `added` and `probedInOneRunOnly` |
| `mark(targets, { color, scrollY })` | Scrolls to the first target and outlines each one. A target is a selector, or an object with `sel` and `label`. `color` is `red` or `green`. `scrollY` holds the page at an offset instead |
| `unmark()` | Removes the overlay |
| `at(x, y)` | The selector of the element at a point in the viewport, for something you saw in a screenshot |
| `scroll(y)` | Scrolls without animation |
| `reset(run)` | Clears one stored run, or every run with no argument |
| `dump()` and `load(json)` | The stored runs as text, and the way back in, for a driver whose page does not outlive one script |

Each viewport pairs a width with a height typical of the device that has it, `844` for a phone, `1024` for a tablet and `800` or `1080` for a desktop. The `vanished` check compares widths, so it shows up in `digest()` and never in a single `probe()`.

The stylesheets must be loaded before `breakpoints()` can read them, so call it on a real route. Sheets from another origin are listed under `unreadable`. Read the breakpoints for those from the project's config.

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
| `index.html` | A copy of [report.html](report.html) |
| `findings.js` | Every finding, as below |
| `03-pricing-table-390-before.png` | The marked viewport before the fix |
| `03-pricing-table-390-after.png` | The same viewport after it |
| `03-pricing-table.png` | The finding's card from the report, both states in one image |

Keep a notes file in the working directory through the run, with each finding's capture details added as you confirm it. A run of hours outlives its context, and the after screenshots are taken from those notes. Write `findings.js` from them once the fixes are in:

```js
window.viewportAudit = {
  project: 'ledgerly-web',
  date: '2026-12-06',
  url: 'http://localhost:5173',
  browser: 'agent-browser',
  summary: 'Six routes at ten viewports. Nine findings, eight fixed.',
  widths: [320, 390, 639, 640, 767, 768, 1023, 1024, 1920],
  routes: ['/', '/pricing', '/pricing with the sales dialog open'],
  notLooked: ['Dark theme', '/app/invoices/[id], which needs seeded data'],
  findings: [
    {
      id: 3,
      title: 'Comparison table pushes the page sideways',
      kind: 'broken',            // or 'awkward'
      status: 'fixed',           // or 'left', or 'unverified' for a fix with no after screenshot
      route: '/pricing',
      widths: '320–640',
      owner: 'better-layout',
      was: 'The table keeps a 720px minimum, so the whole page scrolls 424px sideways at 320px.',
      now: 'The table scrolls inside its own container and the page stays still.',
      files: ['src/pages/Pricing.tsx:66'],
      shot: '390 × 844',
      before: '03-pricing-table-390-before.png',
      after: '03-pricing-table-390-after.png',
      capture: { viewport: [390, 844], state: null, marks: ['main > table'], marksAfter: ['main > div > table'] },
    },
  ],
};
```

Write `was` and `now` as what a person sees. For a finding that was left, `now` holds the reason. `files` cites lines as they are after the fix. `marksAfter` is only needed where the fix changed the markup and the first selectors no longer match.

A cause that looks different in two bands gets a second pair of screenshots. Add `also: [{ shot, before, after }]` to the finding, and the report shows each pair under the first.

## agent-browser

```bash
export AGENT_BROWSER_SESSION=viewport-audit
SKILL=/absolute/path/to/this/skill
BASE=http://localhost:3000
SHOTS=$(mktemp -d)   # or a folder in the scratch directory the harness provides

agent-browser --init-script "$SKILL/audit.js" open "$BASE/"
agent-browser eval "__viewportAudit.breakpoints()"
```

The named session keeps the run apart from any browser the person already has open, and `agent-browser close` at the end closes only this one. The init script registers when the session launches.

Where each shell call starts fresh, keep these lines and the functions below in one file and source it at the top of every call.

One route at one viewport, probed and captured a screen at a time:

```bash
sweep() {  # sweep <run> <route> <width> <height>
  agent-browser set viewport "$3" "$4" 1 >/dev/null
  agent-browser open "$BASE$2" >/dev/null
  agent-browser eval "__viewportAudit.settle().then(() => __viewportAudit.probe({ run: '$1', quiet: true }))"
  local name; name="route$(printf %s "$2" | tr -c 'a-zA-Z0-9' '-')"
  for y in $(agent-browser eval "__viewportAudit.screens().join(' ')" | tr -d '"'); do
    agent-browser eval "__viewportAudit.scroll($y)" >/dev/null
    agent-browser screenshot "$SHOTS/$1-$name-$3-$y.png" >/dev/null
  done
}

VIEWPORTS=$(agent-browser eval "__viewportAudit.breakpoints().viewports.map((v) => v.join('x')).join(' ')" | tr -d '"')
for vp in $(echo $VIEWPORTS); do sweep before /pricing "${vp%x*}" "${vp#*x}"; done
agent-browser eval "__viewportAudit.digest()"
```

`eval` prints its result as JSON, so the digest arrives as an array with one finding per line.

A state behind a click is opened after the load and probed under its own name:

```bash
agent-browser set viewport 390 844 1 && agent-browser open "$BASE/"
agent-browser eval "__viewportAudit.settle()" >/dev/null
agent-browser find role button click --name "Menu"
agent-browser eval "__viewportAudit.probe({ run: 'before', state: 'menu', quiet: true })"
agent-browser screenshot "$SHOTS/before-menu-390.png"
```

`sweep` cannot click, so repeat these lines at each width the state exists at.

Evidence at twice the pixel density, so it stays sharp in the report. One function serves every before and every after:

```bash
evidence() {  # evidence <file> <route> <width> <height> <red|green> <marks as JSON>
  agent-browser set viewport "$3" "$4" 2 >/dev/null
  agent-browser open "$BASE$2" >/dev/null
  agent-browser eval "__viewportAudit.settle().then(() => __viewportAudit.mark($6, { color: '$5' }))" >/dev/null
  agent-browser screenshot "$OUT/$1" >/dev/null
}

evidence 03-pricing-table-390-before.png /pricing 390 844 red "[{ sel: 'main > table', label: '1' }]"
evidence 03-pricing-table-390-after.png /pricing 390 844 green "[{ sel: 'main > div > table', label: '1' }]"
```

For a state, open it between the `open` and the `mark`.

## Playwright

One script does a whole sweep. A script's page ends with it, so the stored runs go to a file between the before sweep and the after sweep.

```js
// node sweep.mjs before   and later   node sweep.mjs after
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const SKILL = '/absolute/path/to/this/skill';
const BASE = 'http://localhost:3000';
const TMP = '/path/to/a/temp/directory';
const RUN = process.argv[2] || 'before';
const routes = ['/', '/pricing'];
const slug = (route) => `route${route.replace(/[^a-z0-9]+/gi, '-')}`;
mkdirSync(`${TMP}/${RUN}`, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addInitScript({ path: `${SKILL}/audit.js` });
const page = await context.newPage();

await page.goto(BASE + routes[0]);
if (existsSync(`${TMP}/store.json`)) await page.evaluate((json) => __viewportAudit.load(json), readFileSync(`${TMP}/store.json`, 'utf8'));
await page.evaluate((run) => __viewportAudit.reset(run), RUN);
const { viewports } = await page.evaluate(() => __viewportAudit.breakpoints());

for (const route of routes) {
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    await page.evaluate(() => __viewportAudit.settle());
    console.log(await page.evaluate((run) => __viewportAudit.probe({ run, quiet: true }), RUN));
    for (const y of await page.evaluate(() => __viewportAudit.screens())) {
      await page.evaluate((top) => __viewportAudit.scroll(top), y);
      await page.screenshot({ path: `${TMP}/${RUN}/${slug(route)}-${width}x${height}-${y}.png` });
    }
  }
}

console.log((await page.evaluate((run) => __viewportAudit.digest(run), RUN)).join('\n'));
if (RUN === 'after') console.log(JSON.stringify(await page.evaluate(() => __viewportAudit.compare()), null, 2));
writeFileSync(`${TMP}/store.json`, await page.evaluate(() => __viewportAudit.dump()));
await browser.close();
```

Run it from the project root, so the `createRequire` line resolves the project's own Playwright. Keep the script in the temp directory, never in the project.

A state behind a click is opened after `settle()` and probed under its own name:

```js
await page.getByRole('button', { name: 'Menu' }).click();
await page.evaluate((run) => __viewportAudit.probe({ run, state: 'menu', quiet: true }), RUN);
```

Evidence comes from a second context at twice the pixel density:

```js
const sharp = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await sharp.addInitScript({ path: `${SKILL}/audit.js` });
const shot = await sharp.newPage();
await shot.goto(`${BASE}/pricing`, { waitUntil: 'networkidle' });
await shot.evaluate(() => __viewportAudit.settle());
await shot.evaluate(() => __viewportAudit.mark([{ sel: 'main > table', label: '1' }], { color: 'red' }));
await shot.screenshot({ path: `${OUT}/03-pricing-table-390-before.png` });
```

## A browser MCP server

With `chrome-devtools-mcp`, pass the text of [audit.js](audit.js) as `initScript` on `navigate_page`. Where that parameter is off, evaluate the file after each navigation, wrapped as `() => { <file> }`. Set the size with `resize_page` or the `viewport` field of `emulate`, call the helpers through `evaluate_script` and save with `take_screenshot` and a `filePath`.

Any other browser tool works the same way, as long as it can set an exact viewport width. A browser that only offers device presets or a window you cannot size is not enough for the sweep.

Never close or kill a browser you did not start.

## Looking at many screens

Phone captures are small, so several fit side by side in one image at full size. Where ImageMagick or a similar tool is at hand, tile the screens of one route at one width into a single strip and look at that. Keep each tile at its captured size and the strip under about 1,500px wide, which is four phone screens. A wider image is scaled down when you read it and hides the problems you are looking for. Look at desktop captures one at a time.

## One image per finding

Once `findings.js` is complete, open the report and capture each card:

```bash
agent-browser set viewport 1440 900 2
agent-browser open "file://$OUT/index.html"
agent-browser screenshot "#finding-3" "$OUT/03-pricing-table.png"
```

Where the browser refuses the file URL, close the session and open it again with `--allow-file-access`. In Playwright the capture is `page.locator('#finding-3').screenshot({ path })`.
