---
name: depth-and-surface
description: Add the surface treatment that reads as expensive — consistent light direction, inner highlights, mesh and multi-stop gradients, controlled glassmorphism, grain texture, and honest image treatment. Use when a UI is correct but looks flat, cheap, or generic, and when styling cards, heroes, navbars, buttons, or any elevated surface.
---

# Depth & Surface

The visual system gets the interface *correct*. This is what makes it look
*expensive*. Everything here is optional decoration layered on a system that already
works — apply it after `visual-system`, never instead of it.

The governing idea: **premium surfaces behave like physical materials under a single
light source.** Cheap surfaces are flat fills with a gray drop shadow.

## 1. One light source, one direction

Pick a light direction and never contradict it. The convention is **top, slightly
left** (or top, slightly *right* in RTL-first designs — but pick one and hold it
globally, including in RTL, since light direction is not a reading direction).

That means, on every raised surface:
- Shadow falls **down** and slightly away from the light.
- A subtle **highlight sits on the top edge**.
- Recessed elements (inputs, wells, pressed buttons) invert both.

```css
.surface-raised {
  background: var(--bg-elevated);
  box-shadow:
    inset 0 1px 0 oklch(1 0 0 / 0.08),        /* top-edge highlight */
    0 1px 2px oklch(0.2 0.02 264 / 0.06),     /* contact shadow */
    0 8px 24px oklch(0.2 0.02 264 / 0.10);    /* ambient shadow */
}

.surface-recessed {
  background: var(--bg-subtle);
  box-shadow:
    inset 0 1px 3px oklch(0.2 0.02 264 / 0.10),
    inset 0 -1px 0 oklch(1 0 0 / 0.06);
}
```

That `inset 0 1px 0` white line is the single highest-value line of CSS in this
document. It costs nothing, and it is the difference between a rectangle and an
object with an edge catching light. In dark mode raise it to `/ 0.10`–`/ 0.14`; in
light mode keep it under `/ 0.10` or it turns chalky.

## 2. Gradients with more than two stops

A two-stop linear gradient looks like a two-stop linear gradient. Real light falls
off non-linearly, so add a mid-stop and shift the hue slightly along the ramp.

```css
/* Subtle surface gradient — the eye should not detect it as a gradient. */
.card {
  background: linear-gradient(
    180deg,
    oklch(from var(--bg-elevated) calc(l + 0.015) c h) 0%,
    var(--bg-elevated) 40%,
    oklch(from var(--bg-elevated) calc(l - 0.01) c h) 100%
  );
}

/* Brand gradient with a hue shift — warmer toward the light, cooler away. */
.hero-accent {
  background: linear-gradient(
    135deg,
    oklch(0.68 0.17 274) 0%,
    oklch(0.62 0.18 264) 45%,
    oklch(0.54 0.16 252) 100%
  );
}
```

**Interpolate in OKLCH** for anything with visible travel — `linear-gradient(in oklch, …)`
avoids the gray dead-zone that sRGB interpolation produces between complementary hues.

**Mesh gradient background** — several soft radial gradients at low opacity, which is
what most "premium SaaS" backgrounds actually are:

```css
.mesh-bg {
  background-color: var(--bg);
  background-image:
    radial-gradient(at 18% 12%, oklch(0.62 0.17 264 / 0.14) 0px, transparent 55%),
    radial-gradient(at 82% 8%,  oklch(0.68 0.14 200 / 0.10) 0px, transparent 50%),
    radial-gradient(at 60% 88%, oklch(0.66 0.15 320 / 0.08) 0px, transparent 55%);
}
```

Keep every alpha under ~0.18. The moment the shapes become individually identifiable,
it stops reading as atmosphere and starts reading as clip art.

## 3. Grain

A single noise overlay at very low opacity kills the plastic flatness of large color
fields and hides gradient banding. Generate it inline — no image request:

```css
.grain::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.035;
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
```

Opacity between **0.02 and 0.05**. Above that it is visible texture, which is a
different (and usually worse) design decision. Never apply grain over text.

## 4. Glass — sparingly, and never without a fallback

`backdrop-filter` is expensive and it destroys text contrast. Use it on **chrome**
(sticky navbars, floating toolbars, modal backdrops), never on content surfaces.

```css
.glass {
  background: oklch(from var(--bg) l c h / 0.72);
  backdrop-filter: blur(16px) saturate(1.6);
  border-block-end: 1px solid oklch(1 0 0 / 0.08);
  box-shadow: inset 0 1px 0 oklch(1 0 0 / 0.10);
}

@supports not (backdrop-filter: blur(1px)) {
  .glass { background: var(--bg); }   /* opaque fallback — contrast preserved */
}
```

The `saturate()` is what separates good glass from gray mush: blurring alone washes
out the color behind it. And **always verify text contrast against the blurred
result**, not against the token — glass over a light photo can drop body text below
4.5:1 while looking fine in a screenshot of a dark section.

Two glass layers stacked is one too many.

## 5. Borders that are actually light, not lines

A flat `1px solid gray` border is the most common flatness tell. Replace it with a
gradient border that reads as an edge catching light:

```css
.bordered-glow {
  position: relative;
  background: var(--bg-elevated);
  border-radius: var(--radius-lg);
}
.bordered-glow::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(
    180deg,
    oklch(1 0 0 / 0.14),
    oklch(1 0 0 / 0.02) 40%,
    transparent
  );
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask-composite: exclude;
  pointer-events: none;
}
```

## 6. Images

The fastest way to make a good layout look cheap is a badly handled image.

```css
img {
  display: block;
  max-width: 100%;
  height: auto;
  object-fit: cover;
}
```

- **Always set `width` and `height` attributes** (or `aspect-ratio`). Missing
  intrinsic size is the number-one cause of layout shift, and CLS is the single most
  perceptible "unfinished site" signal.
- `loading="lazy"` on below-fold images, `fetchpriority="high"` on the LCP image, and
  **never `loading="lazy"` on the LCP image** — that combination directly delays the
  metric it is trying to help.
- Serve AVIF/WebP with a `<picture>` fallback.
- Give photos a consistent treatment: one shared `aspect-ratio`, one radius, and a
  subtle inset ring (`box-shadow: inset 0 0 0 1px oklch(0 0 0 / 0.06)`) so light
  images do not bleed into a light background.
- Placeholder color while loading should be sampled from the image, not `#eee`.

## 7. What to avoid

- **Neumorphism.** It cannot meet contrast requirements. It is not a style choice,
  it is an accessibility failure.
- **Heavy glassmorphism on content.** Looks impressive in a mockup, unreadable in use.
- **Pure black `#000` or pure white `#fff` as a page background.** Both read as
  unstyled. Use near-black with a hue cast and off-white.
- **Multiple competing focal effects.** Mesh gradient + glass + grain + glow + heavy
  shadow on the same element is not more premium; it is louder. Pick one or two per
  surface.
- **Shadows as a substitute for hierarchy.** If everything is elevated, nothing is.

## Self-check

- [ ] Light direction is consistent on every raised and recessed surface
- [ ] Every raised surface has an inner top highlight
- [ ] Shadows are tinted with the surface hue, not neutral gray
- [ ] Gradients have ≥3 stops or a hue shift, and interpolate in OKLCH
- [ ] Grain opacity is between 0.02 and 0.05, and not over text
- [ ] Every `backdrop-filter` has an `@supports not` opaque fallback
- [ ] Text over glass was contrast-checked against the actual blurred background
- [ ] Every `<img>` has intrinsic dimensions; LCP image is not lazy-loaded
- [ ] No element carries more than two decorative treatments
