// Local preview: serves README.md twice, side by side, as GitHub shows it in light and dark,
// at GitHub's README width. Run: node profile/preview.mjs, then open http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.PORT) || 4173;

// Turn each <picture> into the image for one mode, the way GitHub picks it.
function forMode(readme, mode) {
  return readme
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<source[^>]*>/g, '')
    .replace(/-light\.svg/g, mode === 'dark' ? '-dark.svg' : '-light.svg');
}

async function page() {
  const readme = await readFile(path.join(root, 'README.md'), 'utf8');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Profile preview</title>
<style>
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;flex-wrap:wrap;gap:0}
  .pane{flex:1 1 900px;padding:24px 0 48px;display:flex;flex-direction:column;align-items:center}
  .light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#e6edf3}
  .bar{width:830px;display:flex;justify-content:space-between;margin-bottom:12px;opacity:.7}
  article{width:830px;box-sizing:border-box;border:1px solid;border-radius:6px;padding:32px}
  .light article{border-color:#d1d9e0}.dark article{border-color:#3d444d}
  article p{margin:0 0 16px}article img{max-width:100%;vertical-align:middle;box-sizing:content-box}
  a{color:inherit}
</style></head><body>
<section class="pane light"><div class="bar"><b>Light</b><span>README width 830px (article 766px)</span></div><article>${forMode(readme, 'light')}</article></section>
<section class="pane dark"><div class="bar"><b>Dark</b><span>README width 830px (article 766px)</span></div><article>${forMode(readme, 'dark')}</article></section>
</body></html>`;
}

const types = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp' };

createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' });
      return res.end(await page());
    }
    const file = path.join(root, path.normalize(url));
    if (!file.startsWith(path.join(root, 'profile'))) throw Object.assign(new Error('forbidden'), { code: 'ENOENT' });
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, () => console.log(`preview: http://localhost:${port}`));
