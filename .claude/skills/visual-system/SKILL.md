---
name: visual-system
description: Establish and enforce the visual system (spacing scale, type scale, OKLCH color ramps with guaranteed contrast, radius scale, layered shadows) before writing any UI code. Use whenever building or restyling a web page, component, landing page, dashboard, or design system — and whenever a magic number, ad-hoc hex color, or one-off spacing value is about to be written.
---

# Visual System

A premium interface is not a collection of nice screens; it is one system applied
without exception. This skill defines that system and the rules that keep it intact.

## The rule that matters most

**Every dimension, color, radius, and shadow in the codebase comes from a token.**
No `padding: 13px`. No `#3b82f6` inline. No `border-radius: 7px`. If a value is not
on a scale, either it is wrong or the scale is missing a step — decide which, then
fix the scale. One-off values are how interfaces drift into looking cheap.

## Order of work

1. **Read the brand inputs first** — existing logo, colors, screenshots, or a named
   reference (`refs`). If none exist, ask for one reference the user considers
   premium, then derive from it. Never invent a palette in a vacuum.
2. **Write `tokens.css` before any component.** Copy `references/tokens.css` and
   replace the placeholder values. This file is the single source of truth.
3. **Validate contrast** with the script below before using any pair.
4. **Only then** write components, consuming tokens exclusively.

## Spacing — 4px base, 8px rhythm

```
--space-1: 4px    --space-5: 24px    --space-9:  64px
--space-2: 8px    --space-6: 32px    --space-10: 80px
--space-3: 12px   --space-7: 40px    --space-11: 96px
--space-4: 16px   --space-8: 48px    --space-12: 128px
```

Rules:
- Values below 16px are for *inside* components (icon gaps, chip padding).
- Values 32px and above are for *between* sections. Never pad a hero with `--space-4`.
- Vertical section rhythm on desktop: `--space-11` or `--space-12`. Cramped vertical
  space is the single most common tell of an amateur layout.
- Related elements sit closer than unrelated ones. If a label and its input have the
  same gap as two separate fields, the grouping is broken.

## Type scale — fixed ratio, no improvisation

Use a 1.25 (minor third) ratio for dense UI, 1.333 (perfect fourth) for marketing.
Pick one per project and never mix.

```
--text-xs: 0.75rem    --text-lg: 1.25rem    --text-3xl: 2.5rem
--text-sm: 0.875rem   --text-xl: 1.5rem     --text-4xl: 3.25rem
--text-base: 1rem     --text-2xl: 1.875rem  --text-5xl: 4rem
```

Fluid headings use `clamp()` against viewport, never a stack of media queries:
`font-size: clamp(2rem, 1.2rem + 3vw, 4rem)`.

Details in the `typography-craft` skill — load it before styling text.

## Color — OKLCH, not hex

Author every color in OKLCH. It is perceptually uniform, so a ramp built by stepping
lightness actually *looks* evenly stepped, and hue stays stable as lightness changes
(the reason hex-derived ramps go muddy or neon in the middle).

```css
--brand-500: oklch(0.62 0.17 264);
--brand-600: oklch(0.54 0.16 264);  /* L −0.08, C slightly down */
```

Ramp construction:
- 11 steps (50…950). Step lightness by ~0.07–0.08 in the mid range, tighter at the ends.
- Chroma peaks around step 500–600 and falls off toward both ends. Holding chroma
  constant makes light steps look chalky and dark steps look radioactive.
- Keep hue within ±4 of the base, or deliberately shift it 8–15 for a warmer highlight
  and cooler shadow — but do it consistently across every ramp.

Semantic layer on top of the ramps — components reference **only** these:

```
--bg, --bg-subtle, --bg-elevated
--fg, --fg-muted, --fg-subtle
--border, --border-strong
--accent, --accent-fg, --accent-hover
--success / --warning / --danger  (+ -fg, -bg for each)
```

A component that references `--brand-500` directly is a bug: it cannot be themed.

### Dark mode is a re-mapping, not an inversion

Define the full light palette on bare `:root`. Redefine **only** the semantic tokens
under `@media (prefers-color-scheme: dark)` guarded with `:root:not([data-theme="light"])`,
and again under `:root[data-theme="dark"]` so an explicit toggle wins both ways.

In dark mode: lower chroma by ~15–25% (saturated colors vibrate on dark backgrounds),
never use pure `#000` (use `oklch(0.16 0.01 264)` — near-black with a hue cast reads
as designed, pure black reads as unstyled), and raise surfaces with lighter
backgrounds rather than heavier shadows, which are invisible on dark.

## Contrast — verified, not assumed

Before shipping any foreground/background pair, run:

```bash
node .claude/skills/visual-system/references/contrast.mjs "oklch(0.62 0.17 264)" "oklch(0.98 0.005 264)"
```

Minimums: **4.5:1** body text, **3:1** large text (≥24px or ≥19px bold), **3:1** UI
boundaries and focus rings against adjacent colors. Placeholder text and disabled
states are still text — 4.5:1 unless genuinely decorative.

## Radius — one scale, one personality

```
--radius-sm: 6px   --radius-md: 10px   --radius-lg: 16px   --radius-xl: 24px   --radius-full: 9999px
```

Nested radii must be concentric: an inner element inside a `--radius-lg` container
with `--space-2` padding gets `calc(var(--radius-lg) - var(--space-2))`. Equal inner
and outer radii is the corner artifact that makes cards look pasted together.

Pick one personality and hold it: sharp (≤6px) reads technical and serious; medium
(10–16px) reads modern and approachable; pill reads playful. Mixing them reads as
indecision.

## Shadows — two layers, always

A single shadow looks like a drop shadow. Two layers look like light.

```css
--shadow-sm: 0 1px 2px oklch(0.2 0.02 264 / 0.06),
             0 1px 3px oklch(0.2 0.02 264 / 0.10);
--shadow-md: 0 2px 4px oklch(0.2 0.02 264 / 0.06),
             0 6px 12px oklch(0.2 0.02 264 / 0.10);
--shadow-lg: 0 4px 8px oklch(0.2 0.02 264 / 0.06),
             0 16px 32px oklch(0.2 0.02 264 / 0.12);
```

The tight layer is contact; the wide, softer layer is ambient. Tint the shadow with
the background hue rather than using neutral gray — gray shadows on a colored surface
look dirty. Elevation must be monotonic: a modal is never below a card.

Surface treatment beyond this — gradients, inner highlights, grain — belongs to the
`depth-and-surface` skill.

## Layout

- Content measure: 60–75 characters. Enforce with `max-width: 65ch`, not a pixel width.
- Container: `width: min(100% - var(--space-6) * 2, 1200px); margin-inline: auto;`
- Grids use `repeat(auto-fit, minmax(min(280px, 100%), 1fr))` so they reflow without
  breakpoints. The `min()` prevents overflow on narrow screens.
- Optical alignment beats mathematical alignment. Icons, quote marks, and round shapes
  need a nudge to look centered — but the nudge itself comes from the spacing scale.

## Self-check before declaring a UI done

- [ ] `grep` the stylesheet for raw `px` outside `tokens.css` — every hit is justified or fixed
- [ ] `grep` for `#` hex literals and `rgb(` outside `tokens.css` — should be zero
- [ ] No component references a raw ramp step (`--brand-500`), only semantic tokens
- [ ] Every fg/bg pair ran through `contrast.mjs` and passed
- [ ] Light and dark both defined on `:root` and both `[data-theme]` branches
- [ ] Nested radii are concentric
- [ ] Section vertical rhythm ≥ `--space-11` on desktop
