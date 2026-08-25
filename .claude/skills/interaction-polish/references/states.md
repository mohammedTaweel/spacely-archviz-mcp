# The state matrix — reference implementations

Every row is a state that must exist before a component is done.

## Button

```css
.btn {
  /* default — reads as interactive at rest */
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-block-size: 44px;
  padding-inline: var(--space-5);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: var(--accent);
  color: var(--accent-fg);
  font-weight: 560;
  cursor: pointer;
  transition: background-color var(--dur-instant) var(--ease-out),
              transform var(--dur-fast) var(--ease-out),
              box-shadow var(--dur-fast) var(--ease-out);
}

/* hover — pointer devices only, so it never sticks on touch */
@media (hover: hover) {
  .btn:hover { background: var(--accent-hover); box-shadow: var(--shadow-md); }
}

/* active — must be immediate */
.btn:active {
  transform: scale(0.98);
  transition-duration: var(--dur-instant);
}

/* focus-visible — never removed */
.btn:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

/* disabled — unavailable but still readable */
.btn:disabled,
.btn[aria-disabled="true"] {
  background: var(--bg-subtle);
  color: var(--fg-subtle);
  cursor: not-allowed;
  box-shadow: none;
  transform: none;
}

/* loading — size preserved, input blocked, announced */
.btn[aria-busy="true"] { color: transparent; pointer-events: none; position: relative; }
```

```html
<!-- disabled must explain itself; aria-disabled keeps it focusable so the
     tooltip is reachable by keyboard, unlike the `disabled` attribute -->
<button class="btn" aria-disabled="true" aria-describedby="why">Publish</button>
<span id="why" role="note">Add a title before publishing</span>

<!-- loading -->
<button class="btn" aria-busy="true">
  Save<span class="sr-only">, saving…</span>
</button>
```

## Input

```css
.input {
  min-block-size: 44px;
  inline-size: 100%;
  padding-inline: var(--space-4);
  border: 1px solid var(--border-strong);   /* 3:1 — a boundary must be perceivable */
  border-radius: var(--radius-md);
  background: var(--bg-elevated);
  color: var(--fg);
  transition: border-color var(--dur-fast) var(--ease-out),
              box-shadow var(--dur-fast) var(--ease-out);
}

.input::placeholder { color: var(--fg-subtle); }  /* still needs 4.5:1 */

@media (hover: hover) { .input:hover { border-color: var(--fg-subtle); } }

.input:focus-visible {
  outline: none;                                   /* replaced, not removed */
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in oklch, var(--accent), transparent 78%);
}

.input[aria-invalid="true"] {
  border-color: var(--danger);
  box-shadow: 0 0 0 3px color-mix(in oklch, var(--danger), transparent 82%);
}

.input:disabled {
  background: var(--bg-subtle);
  color: var(--fg-subtle);
  cursor: not-allowed;
}

.input:read-only { background: var(--bg-subtle); cursor: default; }
```

```html
<div class="field">
  <label for="email">Email</label>
  <input class="input" id="email" type="email" autocomplete="email"
         aria-invalid="true" aria-describedby="email-err">
  <p class="field-error" id="email-err" role="alert">
    <svg aria-hidden="true" width="16" height="16"><!-- icon --></svg>
    Enter an email address like name@example.com
  </p>
</div>
```

Error conveyed three ways: border color, icon, and text. Color alone fails for
~8% of men with color vision deficiency, and for anyone on a bad screen in sunlight.

## Card / list item (clickable)

```css
.card-link {
  display: block;
  border-radius: var(--radius-lg);
  transition: transform var(--dur-fast) var(--ease-out),
              box-shadow var(--dur-fast) var(--ease-out);
}
@media (hover: hover) {
  .card-link:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); }
}
.card-link:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
.card-link:active { transform: translateY(0); }
```

For a card whose whole area is clickable but which contains other links, use the
stretched-pseudo-element pattern rather than wrapping everything in `<a>` (nested
interactive elements are invalid and break keyboard navigation):

```css
.card { position: relative; }
.card .title-link::after { content: ''; position: absolute; inset: 0; }
.card .secondary-link { position: relative; z-index: 1; }
```

## Skeleton — must match real dimensions

```html
<article class="card" aria-busy="true">
  <div class="skeleton" style="aspect-ratio: 16/9;"></div>
  <div class="skeleton" style="block-size: 1.25rem; inline-size: 70%; margin-block-start: var(--space-4);"></div>
  <div class="skeleton" style="block-size: 1rem; inline-size: 45%; margin-block-start: var(--space-2);"></div>
</article>
```

Rendered next to the loaded card, the two must occupy identical space. If they do
not, the skeleton is causing the layout shift it exists to prevent.

## Empty states — three distinct variants

```html
<!-- 1. Empty because new -->
<div class="empty">
  <h3>No renders yet</h3>
  <p>Upload a floor plan to generate your first visualization.</p>
  <button class="btn">Upload floor plan</button>
</div>

<!-- 2. Empty because filtered -->
<div class="empty">
  <h3>No renders match “exterior”</h3>
  <p>Try a different search, or clear the filters.</p>
  <button class="btn btn-secondary">Clear filters</button>
</div>

<!-- 3. Empty because failed -->
<div class="empty" role="alert">
  <h3>Couldn’t load renders</h3>
  <p>The request timed out. Your work is safe.</p>
  <button class="btn">Retry</button>
</div>
```

Collapsing these three into one "No data" is the shortcut that makes a product feel
unfinished.

## Screen-reader-only utility

```css
.sr-only {
  position: absolute;
  inline-size: 1px; block-size: 1px;
  padding: 0; margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
```

Use `display: none` for this and it is invisible to screen readers too — which
defeats the entire purpose.

## Live regions

Announce async results without stealing focus:

```html
<div aria-live="polite" aria-atomic="true" class="sr-only" id="status"></div>
```

```js
document.getElementById('status').textContent = 'Saved';
```

`polite` waits for a pause in speech. Reserve `assertive` for genuine errors — it
interrupts whatever the user is hearing.
