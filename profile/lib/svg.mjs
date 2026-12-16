// Small helpers shared by every card: escaping, seeded randomness, CSS keyframe timelines
// and the outer <svg> wrapper with the embedded font.
import { fontFaceCss, FAMILY } from './font.mjs';

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const unesc = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

export const r1 = (n) => Math.round(n * 10) / 10;
export const r2 = (n) => Math.round(n * 100) / 100;

/** JetBrains Mono advances are 600/1000 em. */
export const textWidth = (s, size) => [...String(s)].length * size * 0.6;

/** Deterministic PRNG so cards only change when the data does. */
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) {
    h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wraps text to lines of at most `max` characters; the last line gets an ellipsis if cut. */
export function wrap(text, max, maxLines = Infinity) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if ([...next].length <= max) line = next;
    else {
      if (line) lines.push(line);
      line = [...w].length > max ? [...w].slice(0, max - 1).join('') + '…' : w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while ([...last].length > max - 1) last = [...last].slice(0, -1).join('');
    kept[maxLines - 1] = last.replace(/[\s,.;:]+$/, '') + '…';
    return kept;
  }
  return lines;
}

export const truncate = (s, max) => ([...s].length <= max ? s : [...s].slice(0, max - 1).join('') + '…');

/**
 * One looping timeline per card. Every animation shares the same duration T, so the whole
 * card stays in sync: it builds, holds, clears and builds again. Keyframes are written in
 * seconds and converted to percentages. Elements stagger with animation-delay classes.
 * The base (non-animated) style of every element is its finished state, so a renderer
 * that ignores animation, or prefers-reduced-motion, shows the complete card.
 */
export function timeline(T) {
  const keyframes = [];
  const rules = [];
  const delays = new Map();
  const pc = (s) => `${r2(Math.max(0, Math.min(100, (s / T) * 100)))}%`;
  let latest = 0;
  return {
    T,
    /** stops: [[seconds, 'css declarations'], ...]. 0s and T are added if missing. */
    kf(name, stops, { maxDelay = 0 } = {}) {
      const s = [...stops].sort((a, b) => a[0] - b[0]);
      if (s[0][0] > 0) s.unshift([0, s[0][1]]);
      if (s[s.length - 1][0] < T) s.push([T, s[s.length - 1][1]]);
      latest = Math.max(latest, s[s.length - 2][0] + maxDelay);
      keyframes.push(`@keyframes ${name}{${s.map(([t, d]) => `${pc(t)}{${d}}`).join('')}}`);
      return name;
    },
    /** A class that runs keyframes `name` on the shared loop. */
    rule(cls, name, extra = '', timing = 'cubic-bezier(.2,.7,.3,1)') {
      rules.push(`.${cls}{animation:${name} ${T}s ${timing} infinite both;${extra}}`);
      return cls;
    },
    /** A delay class, quantised to 10ms. */
    d(sec) {
      const n = Math.max(0, Math.round(sec * 100));
      const cls = `d${n}`;
      delays.set(cls, n / 100);
      return cls;
    },
    css() {
      const ds = [...delays].map(([c, s]) => `.${c}{animation-delay:${s}s}`).join('');
      return keyframes.join('') + rules.join('') + ds;
    },
    /** Latest moment any keyframe changes, including stagger. Must stay below T. */
    get latest() {
      return latest;
    },
  };
}

/** Pop/fade keyframes: hidden → overshoot → shown, hold, then hidden again before T. */
export function showStops(T, inAt, outAt, hidden, shown, over = shown, dur = 0.35) {
  return [
    [0, hidden],
    [inAt, hidden],
    [inAt + dur * 0.6, over],
    [inAt + dur, shown],
    [outAt, shown],
    [outAt + 0.3, hidden],
    [T, hidden],
  ];
}

/** Card header: three squares and a terminal-style label. */
export function cardLabel(theme, label, x = 32, y = 40) {
  const sq = theme.squares;
  return (
    `<rect x="${x}" y="${y - 10}" width="10" height="10" rx="2" fill="${sq[3]}"/>` +
    `<rect x="${x + 14}" y="${y - 10}" width="10" height="10" rx="2" fill="${sq[2]}"/>` +
    `<rect x="${x + 28}" y="${y - 10}" width="10" height="10" rx="2" fill="${sq[1]}"/>` +
    `<text x="${x + 50}" y="${y}" font-size="14" fill="${theme.secondary}">${esc(label)}</text>`
  );
}

/** Wraps a card body into a complete standalone SVG document. */
export async function svgDoc({ width, height, theme, title, desc, body, css = '', defs = '', sample = false }) {
  let extra = '';
  if (sample) {
    const label = 'Sample data';
    const w = textWidth(label, 12) + 20;
    const x = width - w - 20;
    extra =
      `<g><rect x="${x}" y="18" width="${w}" height="24" rx="4" fill="${theme.background}" stroke="${theme.secondary}" stroke-dasharray="3 3"/>` +
      `<text x="${x + 10}" y="34" font-size="12" fill="${theme.secondary}">${label}</text></g>`;
  }
  const content = body + extra;
  const texts = [...content.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((m) => unesc(m[1].replace(/<[^>]+>/g, '')))
    .join('');
  const bold = /font-weight="(700|bold)"/.test(content);
  const fonts = await fontFaceCss(texts, bold ? [400, 700] : [400]);
  const style =
    fonts +
    `text{font-family:${FAMILY},ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre}` +
    `.p{transform-box:fill-box;transform-origin:center}` +
    css +
    `@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">` +
    `<title id="title">${esc(title)}</title><desc id="desc">${esc(desc)}</desc>` +
    `<defs><style>${style}</style>${defs}</defs>` +
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${theme.background}" stroke="${theme.border}"/>` +
    content +
    `</svg>\n`
  );
}
