---
name: viewport-audit
description: Audits your app at every width from phone to desktop, fixes what breaks or looks awkward and saves annotated before and after screenshots to your desktop.
disable-model-invocation: true
---

# Viewport audit

This skill sweeps every route of an app from a 320px phone to a wide desktop, then looks at each width where the sweep fails or the layout changes. It fixes what breaks or looks awkward there and saves an annotated before and after screenshot of each fix to the desktop.

It owns the sweep, the evidence and the report. The rule behind each fix belongs to `better-layout`, `better-typography` or `better-accessibility`. Stress testing one component in isolation is `break`, reviewing a diff is `interface-review` and reviewing one screen across every domain is `better-interface`.

## Seen at a width, not predicted

With a browser, a finding is something seen in a screenshot of the rendered page at a named width. Reading `w-[480px]` in the source is a reason to look at 320px, never a finding.

**Broken** means a person cannot read or reach something. It runs off the edge, is clipped, sits under other content or disappears between two breakpoints.

**Awkward** means everything works and a person would still notice. A button label wraps, a column holds one word per line, the last card sits alone on its row or half a wide window stays empty. An awkward finding names what a person sees. "Feels tight" names nothing.

The widths come from the project's own breakpoints and are exact. A route that holds at every width is a result, so change nothing there and say so.

## Repair, never redesign

Fix a finding when the remedy is a constraint. That means letting text wrap, capping a width, letting a track shrink, giving a table its own scroll container or moving a breakpoint to where the content stops fitting. Reusing a pattern the project already has at another width counts too. So does stacking what sat side by side, such as a sidebar that moves above the page it squeezed.

Leave it and report it when the remedy is a new design. A table that needs to become cards is the person's decision. So is a band that needs its own navigation pattern, such as a drawer or a tab bar, or a page that needs a different composition on a wide screen. Capture the before screenshot, explain what you saw and move on.

## 1. Find a browser and the running app

Screenshots come from the first of these that works:

1. `agent-browser`, when `agent-browser --version` answers.
2. Playwright, when the project already has it.

Install nothing. With neither, take no screenshots and follow **Without a browser, fix only what the source proves**.

[browsers.md](browsers.md) holds the commands for both. The sweep in step 4 needs Playwright, and without it the same checks run through `agent-browser`. Start the project's dev server with its own command, or use the URL the request names. Open one page and take one screenshot before going further, so a browser that cannot launch fails now.

## 2. List the routes and the states behind a click

Read the router or the pages directory and list every route. Keep one URL per template, so `/blog/[slug]` is audited once, with the entry that has the longest content.

Then add the states a route hides behind one click, since they are the least tested part of any layout:

- The navigation menu, at every width that shows a menu button.
- Each dialog, drawer and popover the route can open.
- A table or list with real rows in it. Seed data the way the project does when the route renders empty.
- A cookie bar or banner that covers part of the page. Audit with it showing, then dismiss it and capture what it hid.

Routes behind a sign-in need a session. Use the one the project documents for development, such as a seeded account or a bypass flag. Without one, audit the public routes and list the rest as not looked at. Never guess credentials, and never submit a form that writes data.

Say which routes and states the run covers, then carry on without waiting for an answer.

## 3. Take the widths from the project's breakpoints

A layout is most squeezed just above a breakpoint and most stretched just below the next one. Both ends of every band get tested, so each breakpoint contributes two widths, itself and 1px less.

Collect the breakpoints from the project's styles. Read the media queries, the theme or framework config and the responsive variants that appear in the markup. A breakpoint the config defines and nothing uses changes no layout, so leave it out. A media query in `rem` or `em` counts at the browser's default font size, 16px, whatever font size the root sets. A container query in `rem` counts at the real root size, `getComputedStyle(document.documentElement).fontSize`, which the sweep prints for each route. Check a conversion with `matchMedia` on the query at that width.

A container query breakpoint follows a container, so the sweep measures each container's width and prints the viewport widths where it crosses a threshold.

The viewport list holds 320px, 390px, both sides of each breakpoint, the two widths around each container crossing, 1920px and one phone in landscape at 844 by 390. Each width comes with a height typical of its device, 844px for a phone, 1024px for a tablet, 800px for a desktop and 1080px at 1920px. Add a width the project names as supported.

320px stays in the list whatever the project supports, because `better-accessibility` requires reflow there.

## 4. Sweep every width, then look at every band

Run the sweep on every route first. [browsers.md](browsers.md#the-sweep) holds the command. It resizes the page every 40px from 320 to 1920 and at each breakpoint. It prints each width where the page scrolls sideways or an element crosses the viewport edge, with the element named, and each container crossing.

A failing width is where to look first. A `clamp()`, a wrapping grid or a long unbreakable string breaks in the middle of a band, where no breakpoint sits. A pass says nothing about awkward findings, such as a wrapped label or a lone card, so it never replaces looking.

The sweep resizes the page in place, so the fresh loads below still matter.

Load each route fresh at each viewport. A person on a phone never resized a desktop window to get there, and code that reads the width at mount only runs on load.

At each one, record how far the page scrolls sideways, then capture it one viewport at a time, scrolling between captures. A full-page capture of a phone layout arrives too small to read. [browsers.md](browsers.md#what-every-capture-needs) holds the order of a capture, including how to freeze the page so two captures of one width match. Open a route's hidden states at the widths where they exist and capture those too.

Look at both ends of every band on every route, and read each screenshot against the lists in [checks.md](checks.md). Where a screenshot cannot settle a question, such as the size of a tap target, measure the element in the page.

On a big app the sweep decides where screenshots go. Look at one route per layout at every width. Look at the rest at 320px, at the widest width, at the first, worst and last width of each failing run and at the two widths around each container crossing. Name the widths you skipped under what was not looked at.

Note each finding as you confirm it, with the widths it spans and the cause in the code. One cause is one finding, however many routes and widths it shows up on. [reporting.md](reporting.md) holds the output folder, the notes and the report format.

## 5. Capture the before screenshot while it is still broken

Take the before screenshot when you confirm the finding, never after the fix is in. Load the route at the width where the finding is worst, scroll to the elements at fault, outline them in red and save a viewport screenshot.

Record the viewport, the state and the outlined selectors in the notes. The after screenshot repeats them. Its scroll position may differ, since a fix moves things and the outline follows the element.

## 6. Fix the cause where it lives

Trace each finding to the line that causes it. A component that breaks on one route breaks on every route that renders it, so fix the shared component once.

Write the fix in the project's styling system, with its tokens and its existing breakpoints. A breakpoint the framework defines and the project has not used yet counts as existing. Follow the owner skill named in [checks.md](checks.md). Fix broken findings first, then awkward ones.

A fix repairs the layout at the failing widths and leaves the widths that worked looking as they did. A breakpoint that moves changes the band between its old and new place, and nothing else. These hide a finding and repair nothing:

- `overflow-x: hidden` on the root or a page wrapper.
- `display: none` on content or a control that the narrow layout has no room for.
- Smaller body or control text, `zoom` or `transform: scale()` to make content fit.
- `maximum-scale=1` or `user-scalable=no` in the viewport meta, which `better-accessibility` forbids.
- A new breakpoint at a device width, where the content did not ask for one.

A fix that adds a scroll container follows **Hint at hidden content** in `better-layout`. `better-accessibility` says what the container needs for the keyboard to scroll it.

Where a finding you left causes others, list those under it and fix only what does not depend on it. Two causes that one change fixes are one finding.

Edit the working tree. Commit, push or open a pull request only when the request asked for it.

## 7. Capture again and compare

A fix at 390px can break 1280px. After the fixes, load every route a changed file renders, at every viewport, and record the sideways scroll again. A route that scrolls further than before was broken by a fix, so repair it or revert the fix.

Then look again at both ends of each band the fixes touched, beside the screenshots from the first pass. A fix can look worse than what it replaced and still scroll no further. A breakpoint a fix added brings two widths that have no first pass to compare with, so look at those. Repeat this step after every further round of fixes.

Run the project's type check, linter and build before the report, where it has them. Delete build output the run created, unless the project tracks it.

## 8. Capture the after screenshot and write the report

For each fixed finding, repeat its recorded viewport and state, outline the same elements in green and save the after screenshot. Where the fix changed the markup and a selector no longer matches, outline the element that replaced it.

Leave an overflow test for the routes and widths the run fixed, so those bugs cannot come back. [regression-test.md](regression-test.md) holds the test.

Write `report.md` in the output folder, in the format [reporting.md](reporting.md#the-report) gives.

End with one message, in this order:

1. **Where the evidence is.** The output folder and its `report.md`. Without a browser, one line saying nothing was rendered and which browsers you tried.
2. **What was fixed.** One line per finding with what a person saw, the widths and the file changed.
3. **What was left.** Findings reported and not fixed, each with the reason. A choice you made inside a fix that the person may want made differently goes here too, and needs no screenshot.
4. **Leads to check by hand.** Only without a browser. Each one names the route, the width and what to look for.
5. **What was not looked at.** Routes behind a sign-in, states you could not open, themes and locales the run skipped.
6. **What is uncommitted.** The files changed, including the overflow test, and the checks that passed or could not run.

## Without a browser, fix only what the source proves

With no browser there are no screenshots, so the run changes shape.

The route list, the viewport list, **Repair, never redesign** and **Fix the cause where it lives** still apply. The look, the evidence and the report folder do not. [no-browser.md](no-browser.md) holds what replaces them. It covers the source patterns to search for and the line between a certain finding and a lead.

Fix only what the declared values make certain at one of those widths, and report everything else as a lead. Write no output folder and no `report.md`. A report with no screenshots proves nothing.

## Before you finish

| Pattern | Fix |
| --- | --- |
| An outline left in the page, or a script in the repository other than the overflow test | Reload the page and delete what the run added |
