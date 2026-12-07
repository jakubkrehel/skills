# Driving the browser

The helpers every browser runs, the output folder and the commands for each driver. Every browser runs the same helpers from [audit.js](audit.js), so results match whichever one drives.

## The helpers

[audit.js](audit.js) defines `window.__viewportAudit`. It is registered as an init script, so every page load has it. `probe()` keeps its results in `sessionStorage` under one key, so they survive navigation within one origin. To find what forces a page wider it hides one child at a time and restores each. Nothing else touches the page until `mark()` draws an overlay.

| Call | Returns |
| --- | --- |
| `breakpoints()` | The breakpoints in the loaded stylesheets and the `viewports` list of width and height pairs |
| `settle()` | A promise that resolves once fonts and images have loaded and finite animations have ended |
| `screens()` | The scroll offset of each screen of the page. Each step leaves out the height that fixed and sticky bars cover, so nothing hides behind them in every capture |
| `probe({ run, state })` | What failed at this width, and stores it. `run` defaults to `before`. `state` names an opened menu or dialog. `line` on the result is a one-line summary |
| `digest(run)` | Every stored result, one line per failing element with the widths it fails across |
| `compare()` | The `before` run against the `after` run. **Sweep again and compare** in [SKILL.md](SKILL.md) says how to read each part |
| `mark(targets, { color, scrollY })` | Scrolls to the first target and outlines each one. A target is a selector, or an object with `sel` and `label`. `color` is `red` or `green`. `scrollY` holds the page at an offset instead |
| `unmark()` | Removes the overlay |
| `at(x, y)` | The selector of the element at a point in the viewport, for something you saw in a screenshot |
| `scroll(y)` | Scrolls without animation |
| `reset(run)` | Clears one stored run, or every run with no argument |
| `dump()` and `load(json)` | The stored runs as text, and the way back in, for a driver whose page does not outlive one script |

The `vanished` check compares widths, so it shows up in `digest()` and never in a single `probe()`.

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

## The sweep scripts

[sweep.sh](sweep.sh) drives agent-browser and [sweep.mjs](sweep.mjs) drives Playwright. Run them where they are, and never copy them into the project. `SKILL` below is this skill's directory and `TMP` is a working directory, in the system temp directory or the scratch directory the harness provides.

```bash
"$SKILL/sweep.sh" before http://localhost:3000 "$TMP" / /pricing
node "$SKILL/sweep.mjs" before http://localhost:3000 "$TMP" / /pricing
```

Either one loads each route fresh at every viewport `breakpoints()` returns. It prints the probe's line for each, saves every screen to `$TMP/before/` and ends with the digest. Run the Playwright script from the project root, since it resolves the project's own Playwright.

After the fixes, the same call with `after` in place of `before` ends with `compare()` as well. An after sweep starts from an empty `after` run, so name every route to probe again in one call.

### States behind a click

For Playwright, write the states to `$TMP/states.mjs`. The sweep opens each one after the page it belongs to, probes it under its name and saves one screenshot. A state that fails to open at a width is reported and skipped, which is right for a menu button that only exists on a phone.

```js
export default {
  '/': { menu: (page) => page.getByRole('button', { name: 'Menu' }).click() },
  '/pricing': { 'sales dialog': (page) => page.getByRole('button', { name: 'Talk to sales' }).click() },
};
```

With agent-browser, open each state by hand once the sweep has run, at each width it exists at:

```bash
export AGENT_BROWSER_SESSION=viewport-audit
agent-browser set viewport 390 844 1 && agent-browser open http://localhost:3000/
agent-browser eval "__viewportAudit.settle()" >/dev/null
agent-browser find role button click --name "Menu"
agent-browser eval "__viewportAudit.probe({ run: 'before', state: 'menu' }).line"
agent-browser screenshot "$TMP/before/menu-390.png"
```

The scripts use the `viewport-audit` session, which keeps the run apart from any browser the person already has open. `agent-browser close` at the end closes only that one.

### Evidence

`shot` loads a route at one viewport, marks the elements and saves the screenshot at twice the pixel density, so it stays sharp in the report. One call serves every before and every after. The marks are JSON.

```bash
"$SKILL/sweep.sh" shot http://localhost:3000 /pricing 390x844 red "$OUT/03-pricing-table-390-before.png" '["main > table"]'
"$SKILL/sweep.sh" shot http://localhost:3000 /pricing 390x844 green "$OUT/03-pricing-table-390-after.png" '["main > div > table"]'

node "$SKILL/sweep.mjs" shot http://localhost:3000 "$TMP" /pricing 390x844 red "$OUT/03-pricing-table-390-before.png" '["main > table"]'
node "$SKILL/sweep.mjs" shot http://localhost:3000 "$TMP" / 390x844 red "$OUT/05-menu-390-before.png" '["nav > ul"]' menu
```

The Playwright script takes a state from `states.mjs` as its last argument. With agent-browser, capture a state by hand. Set the viewport with a density of `2`, open the route, open the state, call `mark()` and save the screenshot.

## A browser MCP server

With `chrome-devtools-mcp`, pass the text of [audit.js](audit.js) as `initScript` on `navigate_page`. Where that parameter is off, evaluate the file after each navigation, wrapped as `() => { <file> }`. Set the size with `resize_page` or the `viewport` field of `emulate`, call the helpers through `evaluate_script` and save with `take_screenshot` and a `filePath`.

No script drives an MCP server, so follow the order [sweep.mjs](sweep.mjs) keeps. Load each route fresh at each viewport, wait for `settle()`, call `probe()` and capture each offset `screens()` returns. Call `reset('after')` before an after sweep. For the cards, capture each `article` in the report under the name in its `data-card` attribute.

Any other browser tool works the same way, as long as it can set an exact viewport width. A browser that only offers device presets or a window you cannot size is not enough for the sweep.

Never close or kill a browser you did not start.

## Looking at many screens

Phone captures are small, so several fit side by side in one image at full size. Where ImageMagick or a similar tool is at hand, tile the screens of one route at one width into a single strip and look at that. Keep each tile at its captured size and the strip under about 1,500px wide, which is four phone screens. A wider image is scaled down when you read it and hides the problems you are looking for. Look at desktop captures one at a time.

## One image per finding

Once `findings.js` is complete, `cards` opens the report and saves each finding's card beside its screenshots. A card is named after the finding's before screenshot, so `03-pricing-table-390-before.png` gives `03-pricing-table.png`.

```bash
"$SKILL/sweep.sh" cards "$OUT"
node "$SKILL/sweep.mjs" cards "$OUT"
```

With agent-browser this closes the session first, since the report is a file URL and a running session was launched without access to those. Run it last.
