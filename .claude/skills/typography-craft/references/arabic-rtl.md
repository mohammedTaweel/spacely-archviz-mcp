# Arabic & RTL — working reference

## Font stacks

```css
:root {
  --font-latin:  'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-arabic: 'IBM Plex Sans Arabic', 'Noto Sans Arabic', 'Segoe UI',
                 'Geeza Pro', 'Arabic Typesetting', sans-serif;
}

/* Latin first for Latin content, Arabic first for Arabic content.
   The browser falls through per-glyph, so ordering decides which family
   actually shapes the Arabic letters. */
:lang(en) { font-family: var(--font-latin), var(--font-arabic); }
:lang(ar) { font-family: var(--font-arabic), var(--font-latin); }
```

Families that hold up at UI sizes: **IBM Plex Sans Arabic** (broadest weight range,
pairs with Plex/Inter), **Rubik** (geometric, friendly), **Noto Sans Arabic** (widest
coverage, safest fallback), **Cairo** (modern, good for display), **Tajawal** (clean,
narrow). For serif/display: **Amiri** (classical Naskh), **Aref Ruqaa** (Ruqaa,
display only — unreadable at body sizes).

Loading Arabic from Google Fonts requires the `arabic` subset, which `css2` includes
automatically when the family has it — but verify the file actually downloaded rather
than assuming, since a missing subset fails silently into fallback shaping.

## Metric compensation

```css
:lang(ar) {
  line-height: 1.85;        /* vs ~1.6 Latin */
  letter-spacing: 0;        /* MUST be zero — connected script */
  font-size: 1.06em;        /* Arabic reads smaller at equal font-size */
  word-spacing: 0.02em;     /* Arabic words are shorter; a touch of air helps */
}

:lang(ar) h1, :lang(ar) h2, :lang(ar) h3 {
  line-height: 1.4;         /* still looser than Latin headings at 1.1 */
  letter-spacing: 0;
  font-weight: 600;         /* Arabic bold gets heavy fast; 700 often too much */
}
```

Reset inherited Latin styling that damages Arabic:

```css
:lang(ar) {
  text-transform: none;      /* no uppercase in Arabic */
  font-style: normal;        /* no true italic; synthesized slant is broken */
  font-variant-caps: normal; /* no small caps */
}
```

## Digits

```css
/* Western digits (default in most Gulf/Levant UIs, and for anything technical) */
:lang(ar) { font-feature-settings: 'lnum'; }

/* Arabic-Indic digits ٠١٢٣ — only when the audience expects them */
:lang(ar).arabic-numerals { font-feature-settings: 'anum'; }
```

Format numbers with `Intl`, never by hand — it handles digit shape, grouping, and
currency placement per locale:

```js
new Intl.NumberFormat('ar-SA', { style: 'currency', currency: 'SAR' }).format(1234.5);
new Intl.DateTimeFormat('ar-SA', { dateStyle: 'long' }).format(new Date());
```

## Direction handling

Set direction on the document, not on containers:

```html
<html lang="ar" dir="rtl">
```

For mixed content, mark the inline exception rather than fighting the bidi algorithm:

```html
<p>الخادم يعمل على <bdi dir="ltr">localhost:8787</bdi> الآن.</p>
```

`<bdi>` isolates the run so a URL, code snippet, or English product name does not drag
surrounding punctuation to the wrong side. This is the fix for the classic
"the period jumped to the front of the line" bug.

For user-generated content of unknown direction:

```html
<span dir="auto">{{ userInput }}</span>
```

## Layout that survives the flip

Grid and flex already respect direction — `flex-direction: row` reverses under
`dir="rtl"` on its own. What breaks:

- **Absolute positioning** with `left`/`right` → use `inset-inline-start`/`-end`.
- **Transforms.** `translateX(20px)` moves right in both directions. Either negate it
  under `[dir="rtl"]` or animate `inset-inline-start` instead.
- **Scroll math.** `element.scrollLeft` is negative or reversed in RTL depending on the
  browser. Use `element.scrollBy({ left: sign * amount })` where `sign` comes from
  `getComputedStyle(el).direction === 'rtl' ? -1 : 1`.
- **Background positions** and `linear-gradient(to right, …)` do not flip. Use
  `to inline-end` where support allows, or define both.
- **Border radius shorthand** corners do not flip. Use the logical forms
  `border-start-start-radius`, `border-start-end-radius`, etc.
- **Box shadows** with a horizontal offset keep pointing the same way. Prefer
  symmetric shadows (`0 Npx …`) so the question never arises.
- **Slide-in animations** must reverse: a drawer that enters from the right in LTR
  enters from the left in RTL.

## Testing

Never ship RTL without seeing it. Toggle at runtime:

```js
document.documentElement.dir = document.documentElement.dir === 'rtl' ? 'ltr' : 'rtl';
document.documentElement.lang = document.documentElement.dir === 'rtl' ? 'ar' : 'en';
```

The `frontend-qa` skill captures both directions automatically. Look specifically for:
horizontal scrollbars, icons pointing the wrong way, punctuation on the wrong side of
a line, clipped text where Arabic ran longer than the English it replaced (plan for
~15–25% length change in either direction), and any element that did not move at all
— that one is using a physical property.
