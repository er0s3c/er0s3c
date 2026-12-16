// Checks every card in profile/cards: well-formed SVG that librsvg (through sharp) can draw,
// and nothing GitHub would block in an <img>: no scripts, no event handlers, no outside files.
// Pass --png <dir> to also save a still PNG of each card (the finished state).
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, 'cards');
const pngArg = process.argv.indexOf('--png');
const pngDir = pngArg > 0 ? process.argv[pngArg + 1] : null;
if (pngDir) await mkdir(pngDir, { recursive: true });

const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
let failed = 0;
for (const f of files) {
  const svg = await readFile(path.join(dir, f), 'utf8');
  const problems = [];
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('does not start with an <svg> root');
  if (/<script\b/i.test(svg)) problems.push('contains <script>');
  if (/\son[a-z]+\s*=/i.test(svg)) problems.push('contains an event handler attribute');
  if (/(href|src)\s*=\s*"(?!#|data:)/i.test(svg) || /url\((?!#|data:)/i.test(svg)) problems.push('references an outside file');
  if (/:hover/.test(svg)) problems.push('uses :hover');
  if (!/<title[\s>]/.test(svg)) problems.push('has no <title>');
  if (!/prefers-reduced-motion/.test(svg)) problems.push('has no reduced-motion rule');
  if (!/font\/woff2;base64,/.test(svg)) problems.push('has no embedded font');
  try {
    const img = sharp(Buffer.from(svg));
    const meta = await img.metadata();
    if (!meta.width || !meta.height) problems.push('has no size');
    if (pngDir) await img.png().toFile(path.join(pngDir, f.replace(/\.svg$/, '.png')));
    else await img.png().toBuffer();
  } catch (err) {
    problems.push(`does not parse: ${err.message.split('\n')[0]}`);
  }
  const kb = (Buffer.byteLength(svg) / 1024).toFixed(1);
  if (problems.length) {
    failed++;
    console.log(`FAIL ${f} (${kb} KB): ${problems.join('; ')}`);
  } else console.log(`ok   ${f} (${kb} KB)`);
}
console.log(`\n${files.length - failed}/${files.length} cards valid`);
if (failed) process.exit(1);
