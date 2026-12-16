// Reads the photo with sharp, crops it to the face and turns it into a 40x40 grid of ink levels.
// Level 0 is an empty square (background); 1..7 are shades of the accent.
// "ink" is darkness in light mode and brightness in dark mode, so the face always reads right.
import sharp from 'sharp';
import path from 'node:path';

export const FACE_GRID = 40;

export async function facePixels(photo, baseDir) {
  const n = FACE_GRID;
  const { data } = await sharp(path.join(baseDir, photo.file))
    .extract(photo.crop)
    .resize(n, n, { fit: 'fill', kernel: 'mitchell' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const mask = photo.mask || { cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5 };
  const satLimit = photo.backgroundSaturation ?? 1;
  const cells = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 3;
      const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
      const max = Math.max(r, g, b);
      const sat = max ? (max - Math.min(r, g, b)) / max : 0;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const dx = ((x + 0.5) / n - mask.cx) / mask.rx;
      const dy = ((y + 0.5) / n - mask.cy) / mask.ry;
      const background = dx * dx + dy * dy > 1 || sat > satLimit;
      cells.push({ x, y, lum, background });
    }
  }

  // Stretch the contrast over the face cells only.
  const lums = cells.filter((c) => !c.background).map((c) => c.lum).sort((a, b) => a - b);
  const [pLo, pHi] = photo.contrast || [0.02, 0.98];
  const lo = lums[Math.floor(pLo * (lums.length - 1))] ?? 0;
  const hi = lums[Math.floor(pHi * (lums.length - 1))] ?? 1;
  for (const c of cells) {
    const v = Math.min(1, Math.max(0, (c.lum - lo) / Math.max(1e-6, hi - lo)));
    c.light = c.background ? 0 : Math.round((1 - v) * 7);
    c.dark = c.background ? 0 : Math.round(v * 7);
  }
  return cells;
}
