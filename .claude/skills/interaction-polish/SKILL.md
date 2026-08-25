---
name: interaction-polish
description: Ship every interaction state, not just the happy path — hover, active, focus-visible, disabled, loading, empty, error, and success — plus skeletons over spinners, optimistic UI, real touch targets, keyboard navigation, and honest form validation. Use whenever building a button, form, input, list, table, modal, or any component a user can touch.
---

# Interaction Polish

The gap between a demo and a product is states. A component that only has a default
and a hover state is a third of a component. This skill is the checklist that closes
that gap.

## Every interactive element has eight states

`references/states.md` has the full matrix with markup. The states are:

| State | Requirement |
|---|---|
| **default** | Clearly interactive without hover — an affordance, not a mystery |
| **hover** | Visible on pointer devices only; never the sole indicator of anything |
| **active** | Immediate (≤100ms) press feedback. Scale down or darken, never nothing |
| **focus-visible** | Visible ring, ≥3:1 against the adjacent surface. Never removed |
| **disabled** | Looks unavailable *and* explains why; still readable (≥3:1) |
| **loading** | Preserves layout, blocks double-submit, announces to screen readers |
| **error** | States what is wrong and how to fix it — not just a red border |
| **empty** | Explains the state and offers the next action — never a blank box |

Missing states, in order of how often they are forgotten: **empty**, **loading**,
**disabled-with-reason**, **focus-visible**.

## Focus is not optional

```css
/* Never do this: */
:focus { outline: none; }

/* Do this: */
:focus { outline: none; }                 /* only alongside the line below */
:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}
```

`:focus-visible` gives mouse users a clean UI and keyboard users a usable one — this
is why the old `:focus { outline: none }` tradeoff no longer exists. Use
`outline` rather than `box-shadow` for the ring: outline follows the element's shape,
does not affect layout, and survives `overflow: hidden`.

Test it by pressing **Tab** through the whole page. Every stop must be visible, the
order must match the visual order, and nothing must trap focus except a modal (which
must trap it deliberately, and release on Escape).

## Touch targets

**44×44px minimum**, always — including on desktop, since touch laptops exist. When
the visual element must be smaller, expand the hit area without changing the layout:

```css
.icon-button {
  position: relative;
  inline-size: 24px;
  block-size: 24px;
}
.icon-button::after {
  content: '';
  position: absolute;
  inset: -10px;          /* 44px total hit area */
}
```

Adjacent targets need ≥8px between them. Two 44px buttons touching produce mis-taps.

## Loading: skeletons, not spinners

A spinner communicates "something is happening". A skeleton communicates "*this* is
what is coming, and here is its shape" — which measurably reduces perceived wait and
eliminates the layout shift when content arrives.

Rules:
- The skeleton must match the **real content's dimensions**. A skeleton that is a
  different size than what replaces it causes the exact CLS it was meant to prevent.
- Under ~300ms, show nothing. A skeleton that flashes is worse than no skeleton.
- Over ~3s, add text explaining the delay.
- Spinners are correct only for indeterminate work with no known shape (a file
  upload's processing step, a payment confirmation).

Buttons in flight must **not** change size:

```css
.btn[aria-busy="true"] { color: transparent; pointer-events: none; position: relative; }
.btn[aria-busy="true"]::after {
  content: '';
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: 16px; block-size: 16px;
  margin: -8px 0 0 -8px;
  border: 2px solid currentColor;
  border-block-start-color: transparent;
  border-radius: 50%;
  color: var(--accent-fg);
  animation: spin 0.7s linear infinite;
}
```

A button that shrinks to "Loading…" makes the layout jump under the user's cursor.

## Optimistic UI

For actions that almost always succeed (like, favorite, toggle, reorder, delete a
draft), update the UI immediately and reconcile with the server afterward. The
interaction feels instant because it *is* instant.

```js
async function toggleFavorite(id) {
  const previous = state.favorites.has(id);
  setFavorite(id, !previous);                 // immediate
  try {
    await api.setFavorite(id, !previous);
  } catch (err) {
    setFavorite(id, previous);                // roll back
    toast('Could not save. Try again.');       // and say so
  }
}
```

Two rules: **always roll back visibly on failure**, and **never do this for
irreversible or money-moving actions** — a payment that appears to succeed and then
un-succeeds is worse than a 400ms wait.

## Forms

- **Validate on blur, not on keystroke.** Turning a field red while someone is still
  typing their email is hostile. After the first error, *then* re-validate on input so
  they see it clear as they fix it.
- **Error messages say what to do**: "Password needs at least 8 characters" — not
  "Invalid password".
- **Never rely on color alone.** Error state = red border **+** an icon **+** text.
- Wire it up for assistive tech:
  ```html
  <input id="email" aria-invalid="true" aria-describedby="email-err">
  <p id="email-err" role="alert">Enter an email address like name@example.com</p>
  ```
- Use the right `type` and `autocomplete` — `type="email"`, `inputmode="numeric"`,
  `autocomplete="one-time-code"`. This changes the mobile keyboard and it is free.
- **Never disable the submit button** on an invalid form. The user gets no explanation
  of what is wrong. Let them submit and show the errors.
- Preserve entered data on error. Losing a filled form is unforgivable.

## Empty states

Three parts: what this is, why it is empty, and one clear action. An empty box with
"No results" wastes the moment when the user most needs direction.

Distinguish **empty because new** ("Create your first project") from **empty because
filtered** ("No projects match 'archviz' — clear filters") from **empty because
failed** ("Couldn't load projects — retry"). These are three different screens and
collapsing them into one is a common shortcut that shows.

## Feedback for every action

Every user action gets a response within **100ms** — even if the response is only
"received". Silence reads as breakage, and the user clicks again.

- ≤100ms: feels instant; no indicator needed
- 100ms–1s: show the pressed state
- 1s–3s: skeleton or progress
- \>3s: progress *plus* an explanation of what is happening

## Self-check

- [ ] Tab through the entire page: every stop visible, order matches visual order
- [ ] Escape closes every modal, popover, and menu; focus returns where it started
- [ ] Every interactive element has all eight states implemented
- [ ] No `outline: none` without a `:focus-visible` replacement
- [ ] Every hit target is ≥44px with ≥8px separation
- [ ] Buttons do not resize when they enter the loading state
- [ ] Every list/table/search has a designed empty state — three variants where relevant
- [ ] Errors say how to fix, and are conveyed by more than color
- [ ] Tested with a screen reader on at least the primary flow
