// Logos from simple-icons, with simple line icons for tools it doesn't cover.
import * as simpleIcons from 'simple-icons';

const bySlug = new Map(
  Object.values(simpleIcons)
    .filter((i) => i && typeof i === 'object' && i.slug && i.path)
    .map((i) => [i.slug, i]),
);

// Line icons on a 24x24 grid, drawn with square caps to match the cards.
const LINE = {
  shield: '<path d="M12 2.8 20 5.8v5.6c0 4.8-3.3 8.3-8 9.8-4.7-1.5-8-5-8-9.8V5.8z"/><path d="m8.4 12 2.6 2.6 4.6-5"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.6"/><path d="M12 12 18.4 5.6"/><rect x="10.9" y="10.9" width="2.2" height="2.2"/>',
  matrix:
    '<rect x="3" y="3" width="5" height="5"/><rect x="9.5" y="3" width="5" height="5"/><rect x="16" y="3" width="5" height="5"/>' +
    '<rect x="3" y="9.5" width="5" height="5"/><rect x="9.5" y="9.5" width="5" height="5"/><rect x="16" y="9.5" width="5" height="5"/>' +
    '<rect x="3" y="16" width="5" height="5"/><rect x="9.5" y="16" width="5" height="5"/><rect x="16" y="16" width="5" height="5"/>',
  network: '<rect x="9" y="2.5" width="6" height="5"/><rect x="2.5" y="16.5" width="6" height="5"/><rect x="15.5" y="16.5" width="6" height="5"/><path d="M12 7.5V12M5.5 16.5V12h13v4.5"/>',
  mail: '<rect x="2.5" y="5" width="19" height="14"/><path d="m3 5.8 9 7 9-7"/>',
  profile: '<rect x="2.5" y="2.5" width="19" height="19"/><path d="M7.5 10.5V17M7.5 7v.6M11 17v-6.5M11 13.5c0-2 1.4-3 3-3s2.7 1 2.7 3V17"/>',
  square: '<rect x="4" y="4" width="16" height="16"/>',
};

export function resolveIcon(slug, fallback) {
  const si = slug && bySlug.get(slug);
  if (si) return { kind: 'path', d: si.path, title: si.title };
  return { kind: 'line', inner: LINE[fallback] || LINE.square };
}

/** Draws an icon of `size` px with its top-left corner at x,y. */
export function drawIcon(icon, x, y, size, color, attrs = '') {
  const s = size / 24;
  if (icon.kind === 'path') {
    return `<g transform="translate(${x} ${y}) scale(${s})"${attrs}><path d="${icon.d}" fill="${color}"/></g>`;
  }
  return (
    `<g transform="translate(${x} ${y}) scale(${s})"${attrs}>` +
    `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">${icon.inner}</g></g>`
  );
}
