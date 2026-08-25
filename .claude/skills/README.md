# UI & UX skills

Six project skills that make any interface built in this repo look and behave like a
studio shipped it. They load automatically when Claude Code works on UI in this
repository — nothing to configure.

## The order they apply

```
visual-system      ─┐  foundation: tokens, scales, color, contrast
typography-craft    ├─ apply before writing any component
motion-language    ─┘

depth-and-surface  ─┐  polish: only on top of a system that already works
interaction-polish ─┘

frontend-qa        ─── gate: nothing ships without rendering and looking at it
```

| Skill | What it enforces | Ships with |
|---|---|---|
| **visual-system** | One token system. No magic numbers, no inline hex. OKLCH ramps, semantic layer, verified contrast, two-layer shadows, concentric radii. | `tokens.css`, `contrast.mjs` |
| **typography-craft** | Variable fonts, optical sizing, balanced headings, 65ch measure, tracking that scales with size — plus real Arabic/RTL support. | `arabic-rtl.md` |
| **motion-language** | Named durations and easings, asymmetric enter/exit, View Transitions, scroll-driven CSS, mandatory reduced-motion. | `motion.css` |
| **depth-and-surface** | One light direction, inner highlights, multi-stop OKLCH gradients, grain, glass with fallbacks, honest image treatment. | — |
| **interaction-polish** | All eight states per component, skeletons over spinners, 44px targets, keyboard paths, forms that help. | `states.md` |
| **frontend-qa** | Renders every viewport × theme × direction, then fails the build on contrast, CLS, overflow, and reduced-motion violations. | `visual-audit.mjs` |

## The two runnable tools

```bash
# Is this color pair legible? Exits 1 below 4.5:1.
node .claude/skills/visual-system/references/contrast.mjs "oklch(0.54 0.17 264)" "#fff"

# Render the running app across all views and check it. Exits 1 on any FAIL.
node .claude/skills/frontend-qa/scripts/visual-audit.mjs http://localhost:5173 --rtl
```

`visual-audit.mjs` needs Playwright (`npm i -D playwright`). Browsers are
pre-installed in Claude Code web sessions — never run `playwright install` there.

## Starting a new interface

1. Copy `visual-system/references/tokens.css` into the project and replace the brand
   hue with the real one.
2. Copy `motion-language/references/motion.css` next to it and import it after.
3. Build components against the semantic tokens only — never a raw ramp step.
4. Run `visual-audit.mjs` before calling anything done.
