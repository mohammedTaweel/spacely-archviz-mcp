---
name: typography-craft
description: Set type the way a design studio does — variable fonts, optical sizing, OpenType features, balanced headings, correct measure and leading, and full Arabic/RTL support with logical properties. Use whenever styling text, choosing or loading fonts, building a heading or body style, or shipping a bilingual Arabic/English interface.
---

# Typography Craft

Typography is the largest surface area in almost every interface, so it is where
quality is most visible. Most "cheap-looking" sites are not badly colored — they are
badly set: wrong measure, default leading, unbalanced headings, and a system font
stack nobody chose.

## Choose fonts deliberately

Two families maximum: one for display, one for text — or one variable family used at
two optical sizes. A third family needs a written reason.

Prefer **variable fonts**. One file covers the whole weight range, so you can use
weight as a real design dimension (a 560 that sits between regular and semibold)
instead of jumping 400 → 700.

Load only what is used:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&display=swap">
```

`display=swap` is mandatory — without it, text is invisible during the font load and
that flash of nothing is worse than any fallback. Always give a real fallback stack;
`font-family: Inter` alone renders as Times if the load fails.

Set `size-adjust` on the fallback when the metrics differ noticeably, so the swap does
not shift layout (this is CLS, and it is measurable):

```css
@font-face {
  font-family: 'Inter Fallback';
  src: local('Arial');
  size-adjust: 107%;
  ascent-override: 90%;
  descent-override: 22%;
}
```

## The five settings that separate set type from default type

```css
:root {
  font-optical-sizing: auto;          /* variable fonts adjust their own contrast by size */
  font-variant-numeric: proportional-nums;
}

h1, h2, h3 {
  text-wrap: balance;                 /* no orphaned last word in a headline */
  letter-spacing: -0.02em;            /* large text needs negative tracking */
  line-height: 1.1;
}

p, li {
  text-wrap: pretty;                  /* prevents single-word last lines */
  line-height: 1.6;
  max-width: 65ch;
}

table, .tabular {
  font-variant-numeric: tabular-nums; /* digits align in columns; never optional */
  font-feature-settings: 'ss01';
}
```

**Tracking scales inversely with size.** Display text at 4rem wants roughly `-0.02em`
to `-0.03em`; body text wants `0`; small caps and 12px labels want `+0.02em` to
`+0.06em`. Uniform letter-spacing across sizes is a reliable amateur tell.

**Leading scales inversely with measure and size.** Headlines: 1.05–1.2. Body at 65ch:
1.5–1.65. Short UI labels: 1.3–1.4. Body text at 1.2 looks cramped; a headline at 1.6
falls apart.

**Measure is 60–75 characters.** Enforce with `max-width: 65ch`, never a pixel value —
`ch` follows the actual font. Wider than 80ch and the reader loses the line return.

## Weight, not size, carries most hierarchy

Three sizes and three weights give nine levels — more than any page needs. Reach for
weight and color (`--fg-muted`) before reaching for another size step. A page with
six font sizes is a page with no hierarchy.

Never use faux bold or faux italic. If the family lacks a real italic, do not use
italic; synthesized slant is visible and it looks broken.

## Arabic and RTL

Arabic is not English with the direction flipped. Details in
`references/arabic-rtl.md` — read it before any bilingual work. The essentials:

- **Never use a Latin font for Arabic.** Fallback rendering produces disconnected,
  mis-shaped letterforms. Use IBM Plex Sans Arabic, Rubik, Noto Sans Arabic, Cairo,
  or Tajawal, and declare it *first* in the stack for Arabic content.
- **Arabic needs more leading.** Its ascenders, descenders, and diacritics collide at
  Latin leading. Use ~1.75–1.9 for Arabic body against ~1.6 for Latin.
- **Arabic needs more size.** At the same `font-size`, Arabic reads smaller because
  its x-height equivalent is lower. Bump Arabic body ~5–8%, or use `font-size-adjust`.
- **No letter-spacing on Arabic. Ever.** Arabic script is connected; tracking breaks
  the joins and renders the word as disconnected glyphs. Scope any tracking rule to
  `:lang(en)` or reset it under `:lang(ar)`.
- **Arabic has no uppercase.** `text-transform: uppercase` is a no-op at best and a
  broken-looking style intent at worst. Scope it away from Arabic.
- Use `font-variant-numeric` deliberately for digits, and pick Arabic-Indic vs.
  Western digits per locale rather than by accident.

**Logical properties everywhere.** This is what makes RTL free instead of a second
stylesheet:

| Never | Always |
|---|---|
| `margin-left` / `margin-right` | `margin-inline-start` / `margin-inline-end` |
| `padding-left` | `padding-inline-start` |
| `text-align: left` | `text-align: start` |
| `left: 0` | `inset-inline-start: 0` |
| `border-left` | `border-inline-start` |
| `transform: translateX(10px)` | flip sign per direction, or use `inset-inline` |

Directional *icons* (arrows, chevrons, back buttons) still need an explicit flip —
logical properties move the box, not the glyph:

```css
[dir="rtl"] .icon-directional { transform: scaleX(-1); }
```

Do not flip icons that are not directional: logos, clocks, checkmarks, media
play buttons in a global player, or anything with embedded Latin text.

## Self-check

- [ ] Every text block has an explicit `line-height` — no browser defaults
- [ ] Body copy is capped at 65ch
- [ ] Headings have `text-wrap: balance`, body has `text-wrap: pretty`
- [ ] Negative tracking on display sizes, positive on small caps/labels, none on body
- [ ] Tabular numerals on every number in a table, price, or metric
- [ ] No faux bold or faux italic
- [ ] Arabic content uses an Arabic family, higher leading, and zero letter-spacing
- [ ] `grep` for `margin-left|padding-left|text-align: *left|border-left` returns nothing
- [ ] Rendered and read at 320px, 768px, and 1440px — in both directions if bilingual
