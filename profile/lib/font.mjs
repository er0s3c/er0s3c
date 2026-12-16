// Embeds JetBrains Mono into an SVG as base64 WOFF2, cut down to the characters the card uses.
// Fontsource ships the font split by script (latin, latin-ext, ...), each with a unicode-range.
// For every weight we subset only the files whose range covers a character on the card.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const pkgDir = path.dirname(require.resolve('@fontsource/jetbrains-mono/package.json'));
export const FAMILY = 'JBM';

const faceCache = new Map();
async function faces(weight) {
  if (faceCache.has(weight)) return faceCache.get(weight);
  const css = await readFile(path.join(pkgDir, `${weight}.css`), 'utf8');
  const out = [];
  for (const block of css.split('@font-face').slice(1)) {
    const file = /url\(\.\/(files\/[^)]+\.woff2)\)/.exec(block)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1]?.trim();
    if (!file || !range) continue;
    const spans = range.split(',').map((part) => {
      const [a, b] = part.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(a, 16), parseInt(b ?? a, 16)];
    });
    out.push({ file: path.join(pkgDir, file), range, spans });
  }
  faceCache.set(weight, out);
  return out;
}

const subsetCache = new Map();
async function subset(file, text) {
  const key = `${file}\u0000${text}`;
  if (!subsetCache.has(key)) {
    subsetCache.set(
      key,
      readFile(file).then((buf) => subsetFont(buf, text, { targetFormat: 'woff2' })),
    );
  }
  return subsetCache.get(key);
}

/** Returns @font-face rules covering exactly the characters in `text`, for each weight. */
export async function fontFaceCss(text, weights = [400, 700]) {
  const chars = [...new Set([...text])].filter((c) => c.codePointAt(0) >= 32).sort();
  if (!chars.length) return '';
  let css = '';
  for (const weight of weights) {
    for (const face of await faces(weight)) {
      const mine = chars.filter((c) => {
        const cp = c.codePointAt(0);
        return face.spans.some(([a, b]) => cp >= a && cp <= b);
      });
      if (!mine.length) continue;
      const buf = await subset(face.file, mine.join(''));
      css +=
        `@font-face{font-family:${FAMILY};font-weight:${weight};font-style:normal;` +
        `src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2');` +
        `unicode-range:${face.range}}`;
    }
  }
  return css;
}
