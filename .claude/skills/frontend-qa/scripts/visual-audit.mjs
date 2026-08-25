#!/usr/bin/env node
/**
 * visual-audit.mjs — look at the page before claiming it works.
 *
 *   node visual-audit.mjs http://localhost:5173
 *   node visual-audit.mjs http://localhost:5173 --rtl --out ./audit
 *
 * Captures every viewport x theme (x direction) combination, then runs the
 * checks that catch the failures screenshots alone do not: horizontal overflow,
 * layout shift, contrast, touch targets, missing image dimensions, and focus
 * visibility.
 *
 * Exits non-zero when any FAIL check trips, so it can gate a commit.
 */

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  const candidates = [
    'playwright',
    'playwright-core',
    '/opt/node22/lib/node_modules/playwright',
    '/usr/lib/node_modules/playwright',
  ];
  for (const id of candidates) {
    try { return require(id); } catch { /* keep looking */ }
  }
  console.error(
    'Playwright not found. Install it with:\n' +
    '  npm i -D playwright\n' +
    'Browsers are already present at $PLAYWRIGHT_BROWSERS_PATH, so no download is needed.'
  );
  process.exit(2);
}

const { chromium } = loadPlaywright();

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--'));
if (!url) {
  console.error('usage: node visual-audit.mjs <url> [--rtl] [--out <dir>]');
  process.exit(2);
}
const testRtl = args.includes('--rtl');
const outDir = resolve(args[args.indexOf('--out') + 1] ?? './visual-audit');
mkdirSync(outDir, { recursive: true });

const VIEWPORTS = [
  { name: 'mobile',  width: 360,  height: 800 },
  { name: 'tablet',  width: 768,  height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];
const THEMES = ['light', 'dark'];
const DIRECTIONS = testRtl ? ['ltr', 'rtl'] : ['ltr'];

const findings = [];
const record = (level, scope, message) => findings.push({ level, scope, message });

/* ── In-page checks. Runs in the browser, returns plain data. ───────────── */
const collect = () => {
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = ([r, g, b]) =>
    0.2126 * toLinear(r / 255) + 0.7152 * toLinear(g / 255) + 0.0722 * toLinear(b / 255);
  const parseRgb = (s) => {
    const m = String(s).match(/-?[\d.]+/g);
    return m && m.length >= 3 ? m.slice(0, 3).map(Number) : null;
  };
  const alphaOf = (s) => {
    const m = String(s).match(/-?[\d.]+/g);
    return m && m.length >= 4 ? Number(m[3]) : 1;
  };
  const ratio = (a, b) => {
    const [hi, lo] = lum(a) > lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
    return (hi + 0.05) / (lo + 0.05);
  };

  // Walk up for the first non-transparent background.
  const effectiveBg = (el) => {
    let node = el;
    while (node && node !== document.documentElement.parentNode) {
      const bg = getComputedStyle(node).backgroundColor;
      if (alphaOf(bg) > 0.9) return parseRgb(bg);
      node = node.parentElement;
    }
    return [255, 255, 255];
  };

  const describe = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
    const text = (el.textContent || '').trim().slice(0, 40);
    return `${el.tagName.toLowerCase()}${id}${cls}${text ? ` "${text}"` : ''}`;
  };

  const out = { overflow: null, contrast: [], targets: [], images: [], focus: [], counts: {} };

  /* 1. Horizontal overflow — the page body must never scroll sideways. */
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) {
    // 8px tolerance: rotated and scaled elements report an overhang that
    // varies frame to frame and does not contribute to the scroll width.
    const culprits = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const over = Math.max(r.right - de.clientWidth, -r.left);
      if (over > 8) culprits.push({ name: describe(el), over: Math.round(over) });
    }
    culprits.sort((a, b) => b.over - a.over);
    out.overflow = {
      scrollWidth: de.scrollWidth,
      clientWidth: de.clientWidth,
      culprits: culprits.slice(0, 5).map((c) => `${c.name} (+${c.over}px)`),
    };
  }

  /* 2. Text contrast against the nearest opaque background. */
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!el.childNodes.length) continue;
    const hasText = [...el.childNodes].some(
      (n) => n.nodeType === 3 && n.textContent.trim().length > 1
    );
    if (!hasText) continue;

    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.1) continue;

    const fg = parseRgb(cs.color);
    if (!fg) continue;
    const bg = effectiveBg(el);
    const r = ratio(fg, bg);

    const size = parseFloat(cs.fontSize);
    const weight = Number(cs.fontWeight) || 400;
    const isLarge = size >= 24 || (size >= 18.66 && weight >= 700);
    const required = isLarge ? 3 : 4.5;

    if (r < required) {
      const key = `${cs.color}|${cs.fontSize}|${el.tagName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.contrast.push({
        el: describe(el),
        ratio: Number(r.toFixed(2)),
        required,
        color: cs.color,
        fontSize: cs.fontSize,
      });
    }
  }

  /* 3. Touch targets below 44px. */
  const interactive = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [tabindex]:not([tabindex="-1"])';
  for (const el of document.querySelectorAll(interactive)) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // Inline links inside a paragraph are exempt — they are text, not controls.
    if (el.tagName === 'A' && cs.display.startsWith('inline') && el.closest('p, li')) continue;
    if (r.width < 44 || r.height < 44) {
      out.targets.push({ el: describe(el), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }

  /* 4. Images without intrinsic dimensions, and lazy-loaded above the fold. */
  for (const img of document.querySelectorAll('img')) {
    const hasDims =
      (img.getAttribute('width') && img.getAttribute('height')) ||
      getComputedStyle(img).aspectRatio !== 'auto';
    const r = img.getBoundingClientRect();
    const aboveFold = r.top < window.innerHeight && r.bottom > 0;
    if (!hasDims) out.images.push({ el: describe(img), issue: 'no width/height or aspect-ratio' });
    if (aboveFold && img.loading === 'lazy') {
      out.images.push({ el: describe(img), issue: 'lazy-loaded above the fold' });
    }
    if (!img.alt && img.getAttribute('alt') === null) {
      out.images.push({ el: describe(img), issue: 'missing alt attribute' });
    }
  }

  /* 5. Focus suppressed with no visible replacement. */
  for (const el of document.querySelectorAll(interactive)) {
    const cs = getComputedStyle(el);
    if (cs.outlineStyle === 'none' && !el.matches(':focus-visible')) {
      // Only a heuristic; the report says so.
      out.focus.push(describe(el));
      if (out.focus.length >= 5) break;
    }
  }

  out.counts = {
    interactive: document.querySelectorAll(interactive).length,
    images: document.querySelectorAll('img').length,
  };
  return out;
};

/* ── Layout shift + LCP, measured on a fresh load. ──────────────────────── */
const metricsScript = `
  window.__cls = 0;
  window.__lcp = 0;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      const es = list.getEntries();
      window.__lcp = es[es.length - 1]?.startTime ?? 0;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {}
`;

/* ── Run ────────────────────────────────────────────────────────────────── */

const browser = await chromium.launch();
const shots = [];

for (const dir of DIRECTIONS) {
  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      const label = `${vp.name}-${theme}${dir === 'rtl' ? '-rtl' : ''}`;
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
        deviceScaleFactor: 2,
        reducedMotion: 'no-preference',
      });
      const page = await context.newPage();
      await page.addInitScript(metricsScript);

      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
      } catch (err) {
        record('FAIL', label, `could not load: ${err.message.split('\n')[0]}`);
        await context.close();
        continue;
      }

      if (dir === 'rtl') {
        await page.evaluate(() => {
          document.documentElement.dir = 'rtl';
          document.documentElement.lang = 'ar';
        });
        await page.waitForTimeout(200);
      }

      // Settle, then scroll through to trigger lazy content and scroll animations.
      await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const step = window.innerHeight;
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 200));
      });

      const shot = join(outDir, `${label}.png`);
      await page.screenshot({ path: shot, fullPage: true });
      shots.push(shot);

      const result = await page.evaluate(collect);
      const cls = await page.evaluate(() => window.__cls ?? 0);
      const lcp = await page.evaluate(() => window.__lcp ?? 0);

      if (result.overflow) {
        record(
          'FAIL',
          label,
          `horizontal overflow: ${result.overflow.scrollWidth}px content in ` +
            `${result.overflow.clientWidth}px viewport — ${result.overflow.culprits.join(', ') || 'culprit not isolated'}`
        );
      }
      for (const c of result.contrast) {
        record('FAIL', label, `contrast ${c.ratio}:1 (needs ${c.required}) — ${c.el} [${c.color} @ ${c.fontSize}]`);
      }
      for (const t of result.targets) {
        record('WARN', label, `touch target ${t.w}x${t.h} (needs 44x44) — ${t.el}`);
      }
      for (const i of result.images) {
        record(i.issue === 'missing alt attribute' ? 'WARN' : 'FAIL', label, `${i.issue} — ${i.el}`);
      }
      if (result.focus.length) {
        record('WARN', label, `outline:none with no obvious replacement (verify by hand) — ${result.focus.join(', ')}`);
      }
      if (cls > 0.1) record('FAIL', label, `cumulative layout shift ${cls.toFixed(3)} (budget 0.1)`);
      else if (cls > 0.05) record('WARN', label, `cumulative layout shift ${cls.toFixed(3)}`);
      if (lcp > 2500) record('WARN', label, `LCP ${Math.round(lcp)}ms (budget 2500ms)`);

      await context.close();
    }
  }
}

/* Reduced-motion pass: nothing may still be animating. */
{
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
    await page.waitForTimeout(600);
    const running = await page.evaluate(() =>
      document.getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => a.effect?.target?.tagName?.toLowerCase() ?? 'unknown')
        .slice(0, 5)
    );
    if (running.length) {
      record('FAIL', 'reduced-motion', `still animating under prefers-reduced-motion: ${running.join(', ')}`);
    }
  } catch (err) {
    record('WARN', 'reduced-motion', `pass skipped: ${err.message.split('\n')[0]}`);
  }
  await context.close();
}

await browser.close();

/* ── Report ─────────────────────────────────────────────────────────────── */

const fails = findings.filter((f) => f.level === 'FAIL');
const warns = findings.filter((f) => f.level === 'WARN');

console.log(`\n  visual audit — ${url}`);
console.log(`  ${shots.length} screenshots in ${outDir}\n`);

if (!findings.length) {
  console.log('  No findings. Look at the screenshots anyway — this tool cannot see taste.\n');
} else {
  // The same defect surfaces in every viewport/theme combination. Collapse it
  // into one line listing where it appeared, so the report stays readable.
  for (const level of ['FAIL', 'WARN']) {
    const group = findings.filter((f) => f.level === level);
    if (!group.length) continue;

    const byMessage = new Map();
    for (const f of group) {
      if (!byMessage.has(f.message)) byMessage.set(f.message, []);
      byMessage.get(f.message).push(f.scope);
    }

    console.log(`  ${level} — ${byMessage.size} distinct (${group.length} occurrences)`);
    for (const [message, scopes] of byMessage) {
      const where = scopes.length === DIRECTIONS.length * THEMES.length * VIEWPORTS.length
        ? 'all views'
        : scopes.join(', ');
      console.log(`    ${message}`);
      console.log(`      in: ${where}`);
    }
    console.log('');
  }
}

const distinctFails = new Set(fails.map((f) => f.message)).size;
const distinctWarns = new Set(warns.map((f) => f.message)).size;
console.log(`  ${distinctFails} failing, ${distinctWarns} warnings\n`);
process.exit(fails.length ? 1 : 0);
