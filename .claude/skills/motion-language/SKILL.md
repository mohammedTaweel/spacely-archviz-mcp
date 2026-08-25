---
name: motion-language
description: Define one motion language for the whole product — named durations and easings, asymmetric enter/exit, spring-like curves, View Transitions for page navigation, scroll-driven effects, and mandatory reduced-motion handling. Use whenever adding an animation, transition, hover effect, page transition, loading state, or scroll effect.
---

# Motion Language

Motion is the difference between an interface that responds and one that just
redraws. But scattered, improvised animation reads as noise. The goal is a **small
vocabulary applied consistently** — the same way a brand has three colors, not thirty.

## Non-negotiables

1. **Never animate `width`, `height`, `top`, `left`, `margin`, or `padding`.** They
   trigger layout on every frame. Animate `transform` and `opacity` — they run on the
   compositor. For size changes, use `scale` with `transform-origin`, or the FLIP
   technique, or `interpolate-size: allow-keywords` where support allows.
2. **Every animation respects `prefers-reduced-motion`.** Not "most". Every one.
3. **Nothing animates longer than 500ms** unless the user initiated it and is watching
   it (a page transition, a deliberate reveal). UI feedback over 300ms feels sluggish.
4. **Never animate on page load without reason.** A hero that fades in on every visit
   is an obstacle by the third visit.

## The vocabulary

```css
:root {
  /* Durations — three, plus one for page-level transitions. */
  --dur-instant: 100ms;  /* color/opacity swaps, hover fills          */
  --dur-fast:    150ms;  /* small movement: buttons, checkboxes, chips */
  --dur-base:    250ms;  /* dropdowns, tooltips, accordion, tabs       */
  --dur-slow:    400ms;  /* modals, drawers, page-level reveals        */

  /* Easings — named by intent, not by curve. */
  --ease-out:    cubic-bezier(0.16, 1, 0.3, 1);     /* things ENTERING */
  --ease-in:     cubic-bezier(0.7, 0, 0.84, 0);     /* things LEAVING  */
  --ease-inout:  cubic-bezier(0.65, 0, 0.35, 1);    /* things MOVING   */
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); /* playful, overshoots */
}
```

That is the entire palette. A `cubic-bezier()` written inline anywhere else in the
codebase is a bug.

**`linear` and `ease` are forbidden.** `linear` reads mechanical; the browser default
`ease` reads generic. The single highest-leverage motion change in most codebases is
replacing every `transition: all 0.3s ease` with an intent-named curve.

**`transition: all` is forbidden too.** It animates properties you did not intend,
including ones that force layout, and it makes every future style change a
performance question. Name the properties.

## Enter and exit are not mirror images

This is what makes motion feel designed rather than defaulted. Things entering should
decelerate into place — fast at first, settling gently (`--ease-out`). Things leaving
should accelerate away and be gone (`--ease-in`), and should be **faster** than the
entrance: the user has already decided, so waiting on the exit is friction.

```css
.panel {
  transition: opacity var(--dur-base) var(--ease-out),
              transform var(--dur-base) var(--ease-out);
}
.panel[hidden], .panel.is-leaving {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
  transition-duration: var(--dur-fast);          /* exit is quicker */
  transition-timing-function: var(--ease-in);
}
```

Movement distance should be small: 4–12px for UI elements. Large travel reads as
theatrical and slows perceived responsiveness. Pair a small translate with a subtle
`scale(0.98)` — the combination reads as depth rather than sliding.

## Discrete properties: `@starting-style` and `allow-discrete`

Animating an element in and out of the DOM (or out of `display: none`) used to require
JavaScript timers. It no longer does:

```css
dialog {
  opacity: 1;
  transform: scale(1);
  transition: opacity var(--dur-base) var(--ease-out),
              transform var(--dur-base) var(--ease-out),
              overlay var(--dur-base) allow-discrete,
              display var(--dur-base) allow-discrete;
}

dialog:not([open]) { opacity: 0; transform: scale(0.96); }

@starting-style {
  dialog[open] { opacity: 0; transform: scale(0.96); }
}
```

`@starting-style` defines the *before-open* state, and `allow-discrete` keeps the
element visible through its exit. Use this for dialogs, popovers, and anything with
the `popover` attribute.

## Page navigation: View Transitions

The single biggest perceived-quality upgrade for a multi-page site.

```css
@view-transition { navigation: auto; }

::view-transition-old(root) {
  animation: fade-out var(--dur-base) var(--ease-in);
}
::view-transition-new(root) {
  animation: fade-in var(--dur-base) var(--ease-out);
}
```

For an element that persists across pages (a product image expanding into a detail
hero), give it a shared name on both pages and the browser morphs it:

```css
.product-hero { view-transition-name: hero-image; }
```

`view-transition-name` must be **unique per page** — two elements sharing a name break
the transition silently. For lists, assign the name only to the item being navigated
to, at click time.

Same-document (SPA) form:

```js
if (!document.startViewTransition) return update();       // graceful fallback
document.startViewTransition(() => update());
```

Always keep the fallback path: the feature is progressive, and the app must work
without it.

## Scroll-driven animation — CSS, not JavaScript

Replace scroll listeners and IntersectionObserver-driven reveals with the native API.
It runs off the main thread and cannot jank.

```css
.reveal {
  animation: reveal linear both;
  animation-timeline: view();
  animation-range: entry 15% cover 35%;
}
@keyframes reveal {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: none; }
}

.progress-bar {
  animation: grow linear both;
  animation-timeline: scroll();
  transform-origin: left center;   /* flip to right in RTL */
}
```

`linear` is correct *here* — the scroll position is the easing. Feature-detect with
`@supports (animation-timeline: view())` and leave content visible in the fallback:
a reveal that never fires must not leave the page blank.

## Staggering

Sequential reveals read as intentional; simultaneous ones read as a page load. Keep
the step small (30–60ms) and cap the total — a 20-item list at 60ms each takes 1.2s
before the last item appears, which is too long.

```css
.stagger > * { animation-delay: calc(var(--i) * 40ms); }
```

Cap it: `calc(min(var(--i), 8) * 40ms)`.

## Reduced motion — the mandatory block

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

This is the blunt safety net and every project ships it. But do better where it
matters: reduced motion means *less vestibular movement*, not *no feedback*. Replace
a slide with a cross-fade rather than removing the transition entirely — the user
still needs to see that something changed.

```css
@media (prefers-reduced-motion: reduce) {
  .panel { transition: opacity var(--dur-fast) var(--ease-out) !important; }
  .panel[hidden] { transform: none; }   /* keep the fade, drop the travel */
}
```

Parallax, auto-playing carousels, and looping background video must fully stop under
reduced motion — these are the ones that actually cause harm.

## Self-check

- [ ] `grep -rE "cubic-bezier|transition: *all|[0-9]+m?s +ease\b|linear"` — every hit
      is either a token definition or a scroll-driven animation
- [ ] Only `transform`, `opacity`, `filter`, and color properties are animated
- [ ] Exit transitions are faster than enter transitions
- [ ] Every animated element behaves correctly under reduced motion — verified in
      DevTools → Rendering → Emulate `prefers-reduced-motion`
- [ ] No `view-transition-name` collides on any single page
- [ ] Scroll-driven animations degrade to visible content without the feature
- [ ] Checked at 6× CPU throttle: nothing drops below 60fps
