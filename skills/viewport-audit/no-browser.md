# Auditing without a browser

What replaces the sweep when nothing can render the page. Every fix here is a deduction, so the bar for making one is higher than with a screenshot.

## The widths to reason about

Collect the breakpoints the project uses from its styles. Read the media queries, the theme or framework config and the responsive variants that appear in the markup. A breakpoint the config defines and nothing uses changes no layout, so leave it out.

Reason about 320px, 390px, both sides of each breakpoint, 1920px and a phone in landscape at 844 by 390. Assume 844px of height on a phone, 1024px on a tablet and 800px on a laptop when a fixed layer or a full-height pane is involved.

## What to search for

Search the routes' markup and styles for the declarations that stop a layout from adapting. Each hit is a place to do the arithmetic, never a finding by itself.

| Pattern | Why it is worth the arithmetic |
| --- | --- |
| A fixed `width` or `min-width` in `px`, or a utility such as `w-[480px]` or `min-w-[720px]` | Wider than the space left at 320px, with nothing that lets it shrink |
| `width: 100vw` or `w-screen` inside a padded or offset parent | As wide as the window, so it overflows by the parent's offset |
| `white-space: nowrap` on text of unknown length | Cannot wrap, so it leaves its box when the box is narrower than the text |
| A flex row with no `flex-wrap`, or children with `flex-shrink: 0` | Children keep their size and run past the edge |
| A grid with a fixed column count and no narrower variant | Each column shrinks until its content has no room |
| A fixed `height` on a box that holds text | The text wraps to more lines at a narrow width and is clipped or spills |
| `<table>` or `<pre>` with no scrolling ancestor | Cannot shrink below its content |
| `position: fixed` or `absolute` with a fixed size | A dialog, drawer or menu wider or taller than a small screen |
| One element hidden from a breakpoint up and its replacement shown from a different one | Neither shows in the band between them |
| A sidebar or panel with a fixed width at every breakpoint | Leaves the content a strip on a phone |
| A text container with no `max-width` in a full-width layout | Lines run the width of a desktop window |
| `width` and `height` attributes or styles that disagree with the image file's ratio | The image is distorted unless `object-fit` covers it |

Then run the detection tables in `better-layout` and `better-typography` over the same files. Their `Reporting` sections each list what to check without a browser. The tables in [checks.md](checks.md) say what each kind of failure means and which skill owns it.

## Certain, or a lead

A finding is certain when the source alone proves it:

- The declared lengths add up to more than the width available. Padding, gaps and fixed widths count, and text counts for nothing.
- Two declarations contradict each other, such as a menu button hidden from 640px and the links it replaces shown from 768px.
- Text that cannot wrap needs far more room than it has. Estimate half the font size per character, and call it certain only when the text is over 30% too wide.

Anything closer than that is a lead. So is anything that depends on how a font renders, how a flex item shrinks or where a line happens to break.

A certain finding can have an uncertain remedy. Apply the part that is certain, such as removing the rule that forbids wrapping, and report the rest as a lead. Where a fix needs a breakpoint, choose it by the same arithmetic and list both sides of it as leads.

Leave anything you cannot fix without choosing how it should look, as **Repair, never redesign** in [SKILL.md](SKILL.md) says.

## The final message

Open with the fact that nothing was rendered and which browsers you tried. Then keep the order of the usual ending, with these changes:

1. **Where the evidence is** becomes one line saying there is none.
2. **What was fixed** lists each fix with the widths the arithmetic covers.
3. **What was left** is unchanged.
4. **Leads to check by hand** is added here. Each one names the route, the width and what to look for.
5. **What was not looked at** and **What is uncommitted** follow as usual.

Write no report folder and no `findings.js`. A report with no screenshots proves nothing.
