# The comparison sheet

Copy [sheet.css](sheet.css) and [sheet.mjs](sheet.mjs) beside the scratch page. The two files have no dependencies. In an app, import the stylesheet and call `lineup` after the samples mount. Its return value is the cleanup function. Run it before replacing the set.

For a standalone file, inline the stylesheet and the module in one HTML file. Put the call to `lineup` at the end of that module. Relative imports can fail on `file:` URLs.

## Wrap the fixed slot

Put the slot around the stationary part of each example. For a spinner, keep the moving drawing inside the slot. For a mark in a button, keep the button around it.

```html
<link rel="stylesheet" href="./sheet.css">
<main data-lineup>
  <h1>Article toolbar</h1>
  <div data-lineup-tools></div>

  <h2>16px icons in 32px buttons</h2>
  <div data-lineup-row>
    <figure>
      <div data-lineup-slot inert>
        <button type="button" class="icon-button" aria-label="Save">
          <img src="./bookmark.svg" alt="" width="16" height="16">
        </button>
      </div>
      <figcaption>Bookmark</figcaption>
    </figure>
    <!-- One figure per peer, in product order. -->
  </div>
</main>
<script type="module">
  import { lineup } from "./sheet.mjs";
  lineup(document.querySelector("[data-lineup]"));
</script>
```

Use the project's control in place of the sample button. Set `--lineup-column` and `--lineup-height` on the row to leave room for the widest and tallest examples. Wrap the row before shrinking a sample.

Turn on **Guides** to see a dashed slot and its center lines. For inline marks, align the surrounding text across the row. Set `--lineup-baseline` on each slot to the measured distance from its top to the text baseline, in CSS pixels. A zero-height inline block aligned to the baseline beside the text gives its position.

## Measure the ink only when you can isolate it

For a transparent raster covering the entire slot, import `ink` from the same module. It outlines the smallest rectangle containing every pixel with nonzero alpha. The solid outline scales with the slot. The returned coordinates are in source pixels.

```js
const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
const bounds = ink(slot, pixels);
```

An empty frame returns `null` and clears the previous outline. For animation, call `ink` after each draw. Include transparent margins in the capture. A tight crop loses the position of the mark in the slot.

An opaque screenshot includes the surface. To isolate a mark, compare two identical captures, one with the mark hidden using `visibility: hidden`. Hold the frame, layout and background still. Use the changed pixels as a mask. With no reliable mask, leave the solid guide out.

## Compare a whole loop

The playhead starts paused. **Play** runs every loop over the longest period on the sheet. Use the product itself to judge speed. At 50%, a 600ms loop is at 300ms and a 2s loop is at 1s. At 100% the next loop begins.

For repeating CSS animations, the helper reads the period inside each slot and keeps the layers' offsets. Alternating motion takes two iterations to return. A change to the reduced motion preference resets playback using the project's new styles.

If the shorter layers do not divide evenly into the longest period, the sheet labels that mark **Native timing** and leaves it out of playback. Set `data-lineup-period` on its slot to the full shared period in milliseconds when known. Layers of 400ms and 600ms meet again at 1200ms.

For a canvas or a frame sequence, pass the longest duration in milliseconds and use the project's draw function. The callback receives a fraction from zero up to but excluding one. Keep the same origin for every frame.

```js
const dispose = lineup(root, {
  duration: 2400,
  draw(phase) {
    for (const mark of marks) {
      const index = Math.floor(phase * mark.frames.length);
      mark.draw(mark.frames[index]);
    }
  },
});
```

Use **Play** to inspect motion between stops. For a discrete sequence, check every frame when claiming something stays fixed throughout the loop. Where you cannot seek the source, show labelled stills or identify that sample as unsynchronized.
