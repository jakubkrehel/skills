# The evidence and the report

Where the evidence goes, the notes that carry a run and the format of `report.md`.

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
| `report.md` | Every finding, as below |
| `03-pricing-table-390-before.png` | The outlined viewport before the fix |
| `03-pricing-table-390-after.png` | The same viewport after it |

## The notes

Keep a notes file in the working directory through the run, with one entry per finding. A run of hours outlives its context, and the after screenshots and the report are both written from the notes.

## The report

Write `report.md` from the notes once the fixes are in:

```markdown
# Viewport audit · ledgerly-web

2026-12-06 · http://localhost:5173 · captured with agent-browser

Six routes at ten viewports, swept every 40px from 320 to 1920. Nine findings, eight fixed.

Widths: 320, 390, 639, 640, 767, 768, 1023, 1024, 1920 and 844 by 390.

## 3. Comparison table pushes the page sideways

Broken · Fixed · `/pricing` · 320–640px · `better-layout`

**What was wrong.** The table keeps a 720px minimum, so the whole page scrolls 424px sideways at 320px.

**What changed.** The table scrolls inside its own container and the page stays still.

**Files.** `src/pages/Pricing.tsx:66`

| Before, 390 × 844 | After, 390 × 844 |
| --- | --- |
| ![Before](03-pricing-table-390-before.png) | ![After](03-pricing-table-390-after.png) |

## Routes covered

- `/`
- `/pricing`, also with the sales dialog open

## Not looked at

- Dark theme
- `/app/invoices/[id]`, which needs seeded data
```

Write what was wrong and what changed as what a person sees. A finding that was left reads `Left for you` in place of `Fixed`, has one image and gives the reason under **Why it was left**. A fix with no after screenshot reads `Fixed, not verified`. Files are cited at their lines after the fix.

A cause that looks different in two bands gets a second pair of screenshots in the same table.
