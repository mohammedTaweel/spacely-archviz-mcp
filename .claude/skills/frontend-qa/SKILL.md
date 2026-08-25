---
name: frontend-qa
description: Gate any UI change by actually rendering it — capture every viewport, theme, and text direction with Playwright, then check contrast, layout shift, horizontal overflow, touch targets, image dimensions, and reduced-motion compliance. Use before declaring any frontend work done, before opening a PR that touches UI, and whenever a visual regression is suspected.
---

# Frontend QA

The rule this skill exists to enforce: **never claim a UI works without having looked
at it.** Code that compiles, tests that pass, and a diff that reads correctly are all
compatible with a page that is visibly broken at 360px, unreadable in dark mode, or
scrolling sideways.

## Run it

```bash
node .claude/skills/frontend-qa/scripts/visual-audit.mjs http://localhost:5173
node .claude/skills/frontend-qa/scripts/visual-audit.mjs http://localhost:5173 --rtl --out ./audit
```

It captures **every viewport × theme (× direction)** combination — 6 screenshots
normally, 12 with `--rtl` — then runs the automated checks and exits **1** on any
FAIL, so it works as a pre-commit or CI gate.

Requires Playwright. If the project does not have it: `npm i -D playwright`. Browsers
are already installed in this environment, so do **not** run `playwright install`.

## What it catches automatically

| Check | Level | Why |
|---|---|---|
| Horizontal overflow | FAIL | The most common and most visible mobile break |
| Text contrast < 4.5:1 (3:1 large) | FAIL | Measured against the real computed background |
| CLS > 0.1 | FAIL | The strongest "unfinished site" signal there is |
| Images without width/height | FAIL | The main cause of CLS |
| Lazy-loaded above-fold image | FAIL | Directly delays LCP |
| Animation running under reduced-motion | FAIL | Accessibility failure, not a preference |
| Touch targets < 44px | WARN | Inline text links are correctly exempt |
| Missing `alt` | WARN | Needs a human to judge decorative vs. meaningful |
| `outline: none` with no replacement | WARN | Heuristic — verify by hand |
| LCP > 2500ms | WARN | Depends on the dev server; re-check on a real build |

Findings are deduplicated across views, so one defect appearing in all twelve
captures reads as one line.

## What it cannot catch — look at the screenshots

The script measures. It does not have taste. Open the PNGs and check:

- **Does the hierarchy read?** Squint at the desktop capture. The most important thing
  should still be the most prominent thing.
- **Is the vertical rhythm right?** Cramped sections are the most common flatness tell,
  and no measurement catches them.
- **Does dark mode look designed, or inverted?** Look for pure black, glowing
  over-saturated accents, shadows that vanished, and images that now float on nothing.
- **Does the RTL capture look native, or mirrored-with-bugs?** Icons pointing the wrong
  way, punctuation on the wrong side, Latin text dragged out of position.
- **Do the mobile captures look designed for mobile,** or like a desktop layout that
  reflowed?

## Manual pass — required, and short

Automation cannot press Tab. Before declaring done:

1. **Tab through the whole page.** Every stop visible, order matches visual order, no
   trap outside a modal, Escape closes and returns focus.
2. **Throttle to 6× CPU and Slow 4G** (DevTools → Performance / Network). Interact.
   Anything that jumps, stutters, or blocks is a real user's default experience.
3. **Emulate `prefers-reduced-motion: reduce`** (DevTools → Rendering) and click
   through the primary flow. State changes must still be perceivable — the script
   only checks that nothing is *still animating*, not that feedback survived.
4. **Zoom to 200%.** Text must reflow, not clip. This is a WCAG requirement and it
   catches fixed-height containers.
5. **Trigger every error and empty state you shipped.** They are the states most
   likely to have been written but never rendered.

## Wiring it into the project

Add a script so it is one command:

```json
{
  "scripts": {
    "qa:visual": "node .claude/skills/frontend-qa/scripts/visual-audit.mjs http://localhost:5173 --rtl"
  }
}
```

In CI, start the preview server, wait for it, then run the audit against the built
output rather than the dev server — dev-server timings are not representative and
will produce noisy LCP warnings.

## The gate

Do not report UI work as complete until:

- [ ] `visual-audit.mjs` exits 0, or every remaining finding has a written justification
- [ ] Every screenshot has been looked at, not just generated
- [ ] The five manual checks above are done
- [ ] Any new component has all eight interaction states (`interaction-polish`)
- [ ] Any new color pair passed `contrast.mjs` (`visual-system`)

"It should work" is not an outcome. Either the audit ran and the screenshots were
reviewed, or the work is not done.
