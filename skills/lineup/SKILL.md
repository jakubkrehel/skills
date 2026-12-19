---
name: lineup
description: Compares icons, logos, illustrations or spinners side by side at actual size, with optional guides and a shared playhead for loops.
disable-model-invocation: true
---

# Lineup

This skill puts related icons, logos, illustrations or spinners on a temporary page at their actual sizes. It helps you trace a visible difference to the artwork or its container.

Optical alignment and icon styling belong to `better-ui`, animation to `better-motion` and reduced motion to `better-accessibility`. Exploring new designs for one piece is `variant`. Comparing one component across its states is `state-machine`.

## Judge with the guides off

Match the rendered sizes exactly. Report a difference only when it looks wrong in the plain view. Use measurements to investigate why. A preferred shape is a matter of taste. A sheet with no findings is a complete result.

## 1. Find the peers

Start at the call sites. For "the toolbar icons", use the icons that actually appear in the toolbar. Trace each to its source and note what sets its size.

For loose assets, use a standalone HTML file at the requested sizes. If you have to choose a size, label it as a preview and limit any findings to that size.

Group marks by the job they do. A wordmark and a symbol can share a sponsor row even though they have different proportions.

Keep a lone selected action in the toolbar for context. Label its state and exclude it from the weight comparison with the outline icons.

Keep the user's reference beside the others. Without one, compare an apparent outlier against its neighbors. Do not make the largest mark the target for the set.

## 2. Build the sheet at actual size

Use [the sheet](sheet.md) on a scratch page inside the project. Import the real marks with their buttons, text or tiles. Keep the project's styling system, including the surrounding spacing and background. Use inert fixtures for any actions.

Show the intact toolbar or strip above the individual samples when judging spacing. Keep the originals untouched.

Start a new row when the size, state or theme changes. Repeat the same order down the page so each column follows one mark. Label each sample by its source name. Reserve a labelled space for any missing mark.

Start with the plain view. Look along each row for a change in apparent weight, scale, spacing or alignment. Look down a column to see whether it survives a change of size or context.

## 3. Test the impression

Turn on the guides. The slot is the space the layout gives the mark. The ink is what the mark paints inside or beyond that space. [Measuring the ink](sheet.md#measure-the-ink-only-when-you-can-isolate-it) is optional.

If one mark stands out, swap its drawing with a neighbor's, leaving both containers in place. If the problem stays in the same position, inspect the container. If it travels with the mark, check the drawing, its padding and any transform. Restore the order.

For loops, [scrub together](sheet.md#compare-a-whole-loop) and watch a complete cycle. If a feature should stay still, like the ring around a moving dot, track it through the loop. Check the last frame against the first.

Hide the guides and check the original placement again. A play triangle can look centered with unequal side gaps. A hexagon can have even rings in a rectangular box. Leave both alone when they read well.

## 4. Hand over the sheet

Open the sheet in a browser. Check that the samples hold still when you toggle guides and that scrubbing moves every synchronized loop. With no browser, hand over the unverified sheet and skip visual findings.

Give the running URL or the local file, the rows compared and any missing marks or unverified playback.

For each finding, name the mark and row, the comparison that revealed it and the smallest change worth trying. Put the note beside the sample so the sheet stands on its own.

> **Archive, 16px toolbar.** The lid looks heavier than the other strokes. It stays heavy in the Search slot. Check the two paths that share its bottom edge.

Only edit the product when asked. After a fix, compare the same row before and after with its neighbors unchanged. Keep the temporary page out of the shipped change. Remove just its files when the user is done.

## Before you finish

| Detection | Check |
| --- | --- |
| `width: 100%`, `flex-shrink` or `object-fit` on a sample | Compare its rendered size with the original placement at the same viewport |
| Repeated SVG `id` values in `clipPath`, `mask` or `linearGradient` | Check each mark in isolation for references resolving to a neighbor's definition |
| A label inside the slot | Move the sheet's label outside so it cannot change the measured center |
| `getBBox()`, `viewBox` or `getBoundingClientRect()` labelled as ink | Relabel the geometry or measure the painted pixels |
| A range input seeking every loop to the same millisecond | Compare the shortest and longest loops halfway through their own cycles |
