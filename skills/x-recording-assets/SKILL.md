---
name: x-recording-assets
description: Produces raw 16:10 video clips of the components and interactions you name, each perfectly centered and ready for you to edit into a social post.
disable-model-invocation: true
---

# X recording assets

This skill builds a throwaway recording page with the components and interactions you name, then records each one as a raw video. Every clip is 16:10 at 2560x1600 and 60 fps, with one asset alone on the page background, zoomed in and exactly centered.

The deliverable is the raw clip, so editing, captions, music and posting stay with the user. Every state of one component on a page is `state-machine`, every scenario that can reach a component is `break` and design alternatives are `variant`.

## Exact output, judged by pixels

The output format is exact. Every clip is 2560x1600 at 60 fps, H.264 and `yuv420p`, and `ffprobe` has to report all four.

Centering is judged in the rendered pixels, never from the CSS. A clip is centered when the bounding box of everything visible has its center within 2 px of (1280, 800) in the 2560x1600 frame. The soft edge of a drop shadow counts as visible, so a leftover of a few pixels from a shadow is fine.

## 1. Scope the asset list

Read the issue, pull request or component list the user named. Write down one clip per asset, in the order the assets appear, numbered `01-hero`, `02-components-bento` and so on.

- **Static assets** become 5 s clips of one frame.
- **Moving assets** become a loop or a scripted clip. Where a static asset could move with animation the page already has, say so in the report. Do not invent new motion without asking.
- **Before and after pairs** share one clip, two columns side by side. Put a `Before` and an `After` badge under each column, or a cross and a tick. Keep the columns symmetric around the center line and close to it.
- **Several tabs or states** get one clip per tab, not one clip that cycles through them.

## 2. Build the recording page

A scratch route inside the app renders the real assets, imported from the project. For example, `src/app/dev/recording/`, with a layout that returns 404 outside development. Keep the route untracked and out of every commit.

Strip everything that is not the asset:

- Render each asset itself, not inside its demo wrapper. No demo footers, captions, titles, step badges, code snippets, guides or labels.
- Where a footer carried meaning, such as a caption that names each side or a cross and a tick, move that content into the asset.
- Fix the layout at desktop width and remove every responsive switch to a single column.
- Hide the framework's dev overlay, such as `nextjs-portal` in Next.js, and hide scrollbars, the cursor and everything outside the asset.

Use the project's page background, which is near-white in light mode, for example `#fcfcfc`. Inner containers and cards use the project's card surface token, so they read as white against the page. Light mode is the default. Make dark clips only when the user asks.

Support `?scene=<id>` to show one asset, and `?frozen` for the virtual clock in [capture.md](capture.md).

Make tweaks for the recording in recording-only copies of the components. Change the real component only when the user asks for the change to land in the product, and say which files changed. Never change a shared primitive without asking.

## 3. Frame, zoom and center

Use a viewport of 1280x800 CSS px at `deviceScaleFactor: 2`. That is 2560x1600 pixels, which is 16:10.

The fill target is the asset's visible box scaled to fit 84% of the width or 81.25% of the height, whichever binds first:

```
zoom = min(1075 / w, 650 / h)
```

Here `w` and `h` are the visible box in CSS px. Cap the zoom at 7x. Lean toward bigger rather than smaller, and never leave a small asset floating in empty space.

Measure the visible box, not the layout box. Walk the asset's descendants and take the union of `getBoundingClientRect()` over every visible element. Transforms count. Elements that are `display: none`, and parts a clipping parent hides, do not. Center the asset with `main { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 0 }` and apply `zoom` to the asset.

For an animated asset, take the union of the visible box over the whole clip and use one fixed zoom for the entire clip. Do not fit again per frame.

Verify from pixels. Take a screenshot and find the bounding box of every pixel that differs from the background by more than about 2%. Its center must be within 2 px of (1280, 800).

Then check optical centering in 4x crops. Look at text inside inputs, keys, pills and buttons, and at icons next to text. Known misses are a placeholder 1 px low in a 36 px input and two key glyphs 0.7 px high in their key caps. Nudge them in the recording copy and tell the user.

Where a component breaks under CSS zoom, such as a segmented-control pill that jumps, capture it at zoom 1, accept the smaller frame and flag it.

Phone-shaped or square assets sit inside the 16:10 frame and are never cropped. Pull their pieces closer together so the whole thing fills the frame without being squashed.

## 4. Capture frame by frame

Real-time screen capture gives only about 25 distinct frames a second, and drops frames in the first moments of an animation. Do not use it. Capture one screenshot per frame on a virtual clock that steps 1/60 s at a time. [capture.md](capture.md) holds the shim, the capture loop and the ffmpeg commands.

Timing:

- Loops are exactly one period long, so they close without a seam. Where a variant cuts at the loop point, say so.
- Scripted clips have a 0.5 s lead-in, the action and a 0.5 s hold at the end. Typical length is 4 to 15 s.
- Scrolls down a tall asset hold 0.5 s, scroll for about 2 s with the smoothstep ease `3t^2 - 2t^3`, then settle. Keep scrolls fast, about 1.8 to 2 s of scrolling in a 3.2 to 3.4 s clip.
- Autoplaying tabs or carousels get one full cycle per tab.
- Leave out the cursor, unless the asset is a pointer interaction the user asked to show.

## 5. Check before reporting

- Make a contact sheet of every still, and take one mid-frame from each animated clip. Check centering, clipped edges, missing labels, the wrong theme, flicker and loop seams.
- Probe each file with `ffprobe`, which must report 2560x1600, 60 fps, h264 and `yuv420p`.
- Say plainly what you did not check, for example that you reviewed contact sheets and did not play the clips back.

## 6. Deliver

Clips go in `~/Documents/twitter/<post-or-issue-name>/` by default, and the user can name another folder. Name them `NN-slug.mp4`, with PNG stills in a `stills/` folder beside them. Dark variants go in `dark/`. Put a PNG of a hero or logo on `~/Desktop/` when the user asks.

Report, in this order:

1. The output folder.
2. A table of each file and what it shows.
3. What moved or changed on the page, and which assets lost a footer or a label.
4. What is unverified.

Keep a scene list, so one command regenerates any clip or all of them. Re-record every clip a change touches without being asked.

Leave the page, the dev server and any temporary symlinks up while the user records. Remove the recording route, stop the server and delete the symlinks when the user says they have posted or asks for the recording page to go.

## If the user records it themselves

Skip step 4. Open the page at a 1280x800 viewport, with `?scene=` for single assets and keys for starting sequences and cycling assets. Give the user the URL. They record the screen themselves and edit it afterward.

## Before you finish

| Pattern | Fix |
| --- | --- |
| A small asset in a large empty frame | Raise the zoom toward the 7x cap |
| Centering checked from the CSS | Measure the pixel bounding box |
| A real-time screen capture | Capture frame by frame on the virtual clock |
| A demo footer, caption or badge in the frame | Remove it, or move its meaning into the asset |
| A responsive `flex-col` on the recording page | Keep the desktop layout |
| The recording route in a commit | Unstage it and keep it untracked |
