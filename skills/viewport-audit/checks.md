# What the probe measures and what only a look catches

`__viewportAudit.probe()` returns two tiers. `broken` holds checks that mean content or a control is lost. `leads` holds checks that are often fine, so look before calling one a finding. Each row names the skill whose rules the fix follows.

## Broken

| Check | Means | Owner | Not a finding when |
| --- | --- | --- | --- |
| `overflow` | An element or its text runs past the viewport edge, and the page scrolls sideways | `better-layout` | The element is decoration that is meant to bleed |
| `offscreen` | A fixed layer, such as a dialog, holds content outside the viewport that no scroll reaches | `better-layout` | Never |
| `vanished` | A band shows fewer navigation controls than the bands on both sides of it | `better-layout` | The band has another route to the same links |
| `clipped` | A box hides part of the text inside it, with no ellipsis and no line clamp | `better-layout` | The box is a carousel or a collapsed panel |
| `spill` | Text leaves a box that has a visible border or fill, its own or the card around it | `better-layout` | Never |
| `overlap` | Text or a control is drawn over other text or another control, or two fixed layers collide | `better-layout` | The overlap is designed, such as a badge on a button |
| `distorted` | An image is drawn at a different aspect ratio from its source | `better-ui` | Never. Crop it with `object-fit: cover` where the box has to keep its size, and say what the crop hides |

The `overflow` check names the deepest element that forces the width. Where it could not tell which child is responsible it names the parent, and the cause is one of its children.

An `overflow` entry that says the root hides it means the page already carries `overflow-x: hidden`. The content is cut off instead of scrollable, which is worse, so treat it as broken. Fix each element it hides and leave the declaration itself alone. Once the after sweep is clean it does nothing, so say that in the final message.

## Leads

| Check | Means | Owner | Becomes a finding when |
| --- | --- | --- | --- |
| `wrapped` | A button, tab or navigation label breaks onto a second line, or a navigation row wraps | `better-layout` | The control looks broken or pushes its neighbours out of line |
| `squeezed` | Text runs at about one word per line | `better-layout` | The column could be wider at that width |
| `orphan` | The last row of a grid holds a single item | `better-layout` | The lone item looks like a mistake beside full rows |
| `longLines` | Running text passes 90 characters per line | `better-typography` | The text is long-form and has no cap on its measure |
| `lopsided` | A wide viewport has far more empty space on one side | `better-layout` | The page has no sidebar or panel that explains it |
| `stretched` | A button or input is wider than 800px | `better-layout` | Nothing about its content needs the width |
| `upscaled` | A raster image is drawn more than a quarter wider than its source | `better-ui` | It looks soft in the screenshot. The remedy is a larger file, so report it |
| `covered` | Fixed and sticky bars take over 30% of the viewport height | `better-layout` | It happens on the landscape phone |
| `targets` | A control is smaller than 24 by 24 CSS pixels | `better-accessibility` | The width is one a finger uses and no exception applies |
| `tinyText` | Text renders below 12px | `better-typography` | The size came from a viewport unit or a narrow-width rule |
| `truncated` | Text sits behind an ellipsis or a line clamp | `better-layout` | Nothing leads to the full value |
| `scrollers` | A box scrolls sideways inside the page | `better-layout` | Nothing shows there is more to scroll to |

The digest tags an entry `[every width]` when it fails across the whole list. Such an entry is not caused by the viewport. Fix it anyway when it is broken or you can see it in a screenshot, such as a label wrapped inside a fixed-width button. A `targets` or `tinyText` entry at every width belongs in a review by its owner, so name it once in the final message and leave it.

A landscape phone is listed with its height, such as `844×390`, and never joins a range of widths.

The probe reads the page at rest, scrolled to the top. It cannot see anything behind a hover, inside a `canvas` or inside a cross-origin frame.

## What only a look catches

Read each screenshot for these. None of them trips a check.

At the narrow end of a band:

- A row of items squeezed until each holds a sliver of content, with room to drop to fewer columns.
- A heading at its desktop size taking most of a phone screen, or one sized in viewport units that shrinks to body size.
- Side padding from the desktop layout eating a third of a 320px screen.
- A sidebar still beside the content, leaving the content a narrow strip.
- A sticky header or cookie bar that leaves little of the screen for the page.

At the wide end of a band:

- A phone layout stretched across a tablet, with one full-width column of oversized cards.
- An image scaled up until it fills the screen and pushes all content below the fold.
- A form whose inputs span the whole window.
- Content at its maximum width pinned to one side with the rest empty.
- Columns so far apart that a label and its value no longer read as a pair.

At any width:

- The page with no navigation at all, because one breakpoint hides the links and another shows the menu button.
- A menu, dialog or drawer that opens wider or taller than the screen.
- Two elements that touch or nearly touch where every other width leaves a gap.
- A line break that splits a pair, such as a price from its unit or an icon from its label.
- Something that is centred at one width and left aligned at the next for no visible reason.
- A layout that changes at a width where nothing had run out of room.

Compare neighbours. A screenshot on one side of a breakpoint beside the one 1px across it shows whether the switch happens at the right place. A layout that is cramped on the wide side or sparse on the narrow side has its breakpoint in the wrong place, and `better-layout` owns where it goes.
