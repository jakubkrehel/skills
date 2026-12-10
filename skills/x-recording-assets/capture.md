# Capture

Frame-by-frame capture on a virtual clock. Every screenshot is one frame at 1/60 s, so the clip is a true 60 fps with no dropped frames.

## The virtual clock

Inject this before any page script, for example with Playwright's `context.addInitScript`. It is active only when the URL contains `frozen`. It replaces `performance.now`, `Date.now`, `requestAnimationFrame`, `setTimeout` and `setInterval` with a clock you step by hand. It also pauses every Web Animations API animation and sets its `currentTime` to the virtual time.

```js
(() => {
  if (!location.search.includes("frozen") || window.__vt) return;
  const real = { setTimeout: window.setTimeout.bind(window) };
  let now = 0, ids = 0, frames = [], timers = [];
  performance.now = () => now;
  const base = Date.now(); Date.now = () => base + now;
  window.requestAnimationFrame = (cb) => (frames.push({ cb, id: ++ids }), ids);
  window.cancelAnimationFrame = (id) => { frames = frames.filter((f) => f.id !== id); };
  window.setTimeout = (cb, ms = 0, ...a) => (timers.push({ a, at: now + Math.max(0, ms), cb, id: ++ids }), ids);
  window.setInterval = (cb, ms = 0, ...a) => (timers.push({ a, at: now + Math.max(1, ms), cb, every: Math.max(1, ms), id: ++ids }), ids);
  window.clearTimeout = window.clearInterval = (id) => { timers = timers.filter((t) => t.id !== id); };
  const flush = () => new Promise((r) => real.setTimeout(r, 0));
  const starts = new WeakMap();
  const syncAnimations = () => {
    for (const an of document.getAnimations()) {
      if (!starts.has(an)) starts.set(an, now);
      try {
        const at = now - starts.get(an);
        const end = an.effect?.getComputedTiming().endTime ?? 0;
        if (Number.isFinite(end) && at >= end) an.finish();
        else { an.pause(); an.currentTime = at; }
      } catch {}
    }
  };
  const tick = async (ms) => {
    now += ms;
    for (let g = 0; g < 50; g++) {
      const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      if (due.every) due.at += due.every; else timers = timers.filter((t) => t !== due);
      try { due.cb(...due.a); } catch (e) { console.error(e); }
      await Promise.resolve();
    }
    const batch = frames; frames = [];
    for (const f of batch) { try { f.cb(now); } catch (e) { console.error(e); } }
    await flush(); await flush();
    syncAnimations();
  };
  window.__vt = { now: () => now, async step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) await tick(ms); return Math.round(now); } };
})();
```

Canvas and WebGL animations driven by `requestAnimationFrame` follow the virtual clock too. Where a canvas reads wall-clock time through `performance.now`, it does as well. A media element such as a `<video>` does not, so it needs its own seek per frame.

## The capture loop

1. Launch Chromium with `--hide-scrollbars`. Create the context with `{ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: "light" }`.
2. Open `/dev/recording?scene=<id>&frozen`. Wait for `document.fonts.ready`, then call `__vt.step(30)`.
3. Warm up by stepping to the clip's start. For a loop, step one full period. For a scripted clip, step 0.5 s.
4. Repeat `seconds * 60` times: take `page.screenshot({ path: "frames/%05d.png", caret: "initial" })`, then call `__vt.step(1)`. Scripted interactions such as typing, clicking and hovering run between steps, driven by the same script on the virtual clock.

For a Playwright driver:

```js
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const [scene, seconds, warm = "0.5"] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--hide-scrollbars"] });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  colorScheme: "light",
});
await context.addInitScript({ content: readFileSync("virtual-clock.js", "utf8") });
const page = await context.newPage();
await page.goto(`http://localhost:3000/dev/recording?scene=${scene}&frozen`);
await page.evaluate(() => document.fonts.ready);
await page.evaluate((n) => window.__vt.step(n), Math.round(Number(warm) * 60));

const count = Math.round(Number(seconds) * 60);
for (let i = 1; i <= count; i++) {
  await page.screenshot({ path: `frames/${String(i).padStart(5, "0")}.png`, caret: "initial" });
  await page.evaluate(() => window.__vt.step(1));
}
await browser.close();
```

## Encode

Animated clips:

```sh
ffmpeg -y -framerate 60 -i frames/%05d.png \
  -vf "scale=2560:1600:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -crf 12 -preset slow -movflags +faststart NN-slug.mp4
```

Static assets use one screenshot as `still.png`, then hold it for 5 s:

```sh
ffmpeg -y -loop 1 -framerate 60 -i still.png -t 5 \
  -c:v libx264 -pix_fmt yuv420p -crf 12 -tune stillimage -movflags +faststart NN-slug.mp4
```

Keep `still.png` too, and copy it into `stills/`.

## Check the file

```sh
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,r_frame_rate,codec_name,pix_fmt -of csv=p=0 NN-slug.mp4
```

It must print `h264,2560,1600,yuv420p,60/1`.
