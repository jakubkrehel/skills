# The overflow test

What the run leaves behind, so a width it fixed cannot break again.

## What goes in it

One test per fixed route and width, in the project's own Playwright test setup. Match its language, its tests folder and its base URL. Write nothing unless the project already has `@playwright/test`. Install nothing, and name the routes and widths in the final message instead.

Take the routes and widths from the notes. Each fixed finding gives its route and the selectors that were outlined. It also gives the first, worst and last width of the failing run, and both sides of any breakpoint the fix moved. A container query fix adds the two widths around its crossing.

```ts
import { expect, test } from '@playwright/test';

const fixed = [{ route: '/pricing', widths: [320, 390, 640], selectors: ['main > table'] }];

for (const { route, widths, selectors } of fixed) {
  for (const width of widths) {
    test(`${route} fits at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const { sideways, outside } = await page.evaluate((list) => {
        const edge = document.documentElement.clientWidth;
        const past = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.left < -0.5 || r.right > edge + 0.5;
        };
        return {
          sideways: document.documentElement.scrollWidth - edge,
          outside: list.filter((s) => [...document.querySelectorAll(s)].some(past)),
        };
      }, selectors);
      expect(sideways).toBe(0);
      expect(outside).toEqual([]);
    });
  }
}
```

Name the file for what it guards, such as `viewport-overflow.spec.ts`. Run it once with the fix in and see it pass. Where stashing the fix is cheap, run it once without the fix too, so you know it fails when the bug is back.

A state behind a click, such as an open dialog, is opened before the check.
