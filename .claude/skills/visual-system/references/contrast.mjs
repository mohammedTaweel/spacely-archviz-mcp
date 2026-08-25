#!/usr/bin/env node
// WCAG contrast checker that speaks OKLCH, hex, and rgb().
//
//   node contrast.mjs "<foreground>" "<background>"
//   node contrast.mjs "oklch(0.62 0.17 264)" "#ffffff"
//
// Exits 1 when the pair fails 4.5:1, so it can gate a build.

function parseColor(input) {
  const s = String(input).trim().toLowerCase();

  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }

  const rgb = s.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    return parts.map((p) => (p.endsWith('%') ? parseFloat(p) / 100 : parseFloat(p) / 255));
  }

  const oklch = s.match(/^oklch\(([^)]+)\)$/);
  if (oklch) {
    const parts = oklch[1].split(/[\s,/]+/).filter(Boolean);
    const L = parts[0].endsWith('%') ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]);
    const C = parseFloat(parts[1]);
    const H = parseFloat(parts[2] ?? '0');
    return oklchToSrgb(L, C, H);
  }

  throw new Error(`unrecognized color: ${input}`);
}

function oklchToSrgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;

  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];

  return lin.map((v) => {
    const c = Math.min(Math.max(v, 0), 1);
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  });
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function luminance([r, g, b]) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function ratio(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const [, , fgArg, bgArg] = process.argv;
if (!fgArg || !bgArg) {
  console.error('usage: node contrast.mjs "<foreground>" "<background>"');
  process.exit(2);
}

const value = ratio(parseColor(fgArg), parseColor(bgArg));
const r = value.toFixed(2);

const checks = [
  ['body text        (4.5:1)', value >= 4.5],
  ['large text       (3.0:1)', value >= 3.0],
  ['UI / focus ring  (3.0:1)', value >= 3.0],
  ['AAA body text    (7.0:1)', value >= 7.0],
];

console.log(`\n  ${fgArg}  on  ${bgArg}`);
console.log(`  contrast ratio: ${r}:1\n`);
for (const [label, ok] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
console.log('');

process.exit(value >= 4.5 ? 0 : 1);
