// Every card of the profile. Each function returns the pieces svgDoc() needs.
// Coordinates are in px of the card's viewBox. Base styles are the finished card;
// keyframes start hidden, build, hold, clear and loop.
import { createHash } from 'node:crypto';
import { esc, rng, wrap, truncate, textWidth, timeline, showStops, cardLabel, r1 } from './svg.mjs';
import { resolveIcon, drawIcon } from './icons.mjs';
import { normalizeName, pixels } from './pixelfont.mjs';
import { FACE_GRID } from './photo.mjs';
import { streaks, levels, languageSquares, formatRange, formatNumber } from './data.mjs';

const POP_HIDDEN = 'opacity:0;transform:scale(.25)';
const POP_SHOWN = 'opacity:1;transform:scale(1)';
const POP_OVER = 'opacity:1;transform:scale(1.25)';
const FADE_HIDDEN = 'opacity:0;transform:translateY(8px)';
const FADE_SHOWN = 'opacity:1;transform:translateY(0)';

/** Mixes two #RRGGBB colours, t=0 gives a, t=1 gives b. */
function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const fillClasses = (theme) =>
  theme.squares.map((c, i) => `.s${i}{fill:${c}}`).join('') +
  theme.face.map((c, i) => `.k${i + 1}{fill:${c}}`).join('');

/* 1. Header ------------------------------------------------------------- */
export function header({ config, theme, mode, face }) {
  const W = 1280;
  const H = 420;
  const T = 14;
  const tl = timeline(T);
  const OUT = 11.6;
  let body = '';

  // Portrait: 40x40 rounded squares, rippling out from the centre of the face.
  const n = FACE_GRID;
  const pitch = 9;
  const size = 7.6;
  const fx = 40;
  const fy = 30;
  const rand = rng(`face:${config.username}`);
  tl.rule('fp', tl.kf('fp', showStops(T, 0.2, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: 1.6 }));
  const cx = n / 2;
  const cy = n * 0.45;
  const maxDist = Math.hypot(n, n) / 2;
  let faceSvg = '';
  for (const c of face) {
    const level = mode === 'light' ? c.light : c.dark;
    const delay = (Math.hypot(c.x + 0.5 - cx, c.y + 0.5 - cy) / maxDist) * 1.4 + rand() * 0.12;
    faceSvg += `<rect x="${r1(fx + c.x * pitch)}" y="${r1(fy + c.y * pitch)}" width="${size}" height="${size}" rx="1.6" class="p fp ${level ? `k${level}` : 's0'} ${tl.d(delay)}"/>`;
  }
  body += `<g>${faceSvg}</g>`;

  // Name: a contribution graph whose squares light up into the name.
  const name = normalizeName(config.name);
  const px = pixels(name);
  const areaX = 460;
  const areaW = 780;
  const gp = Math.min(22, Math.floor((areaW / (px.cols + 4)) * 10) / 10);
  const cols = Math.floor(areaW / gp);
  const rows = 9;
  const gx = areaX;
  const gy = 72;
  const cs = r1(gp * 0.8);
  const lit = new Set(px.lit.map((p) => `${p.col + 1},${p.row + 1}`));
  const grand = rng(`grid:${config.username}`);
  const pickLevel = () => {
    const v = grand();
    return v < 0.42 ? 0 : v < 0.67 ? 1 : v < 0.85 ? 2 : v < 0.95 ? 3 : 4;
  };
  const gridW = cols * gp;
  const gridH = rows * gp;
  const sq = theme.squares;
  const light = mode === 'light';
  const FADE_IN = [[0, 'opacity:0'], [1.5, 'opacity:0'], [1.9, 'opacity:1'], [OUT, 'opacity:1'], [OUT + 0.3, 'opacity:0'], [T, 'opacity:0']];

  // Layer 1: the sharp random contribution graph. It pops in, then fades out column by column.
  tl.rule('gp', tl.kf('gp', showStops(T, 0.1, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: 1.0 }));
  tl.rule('ov', tl.kf('ov', [[0, 'opacity:1'], [1.5, 'opacity:1'], [1.9, 'opacity:0'], [13.0, 'opacity:0'], [13.02, 'opacity:1'], [T, 'opacity:1']], { maxDelay: 1.1 }), 'opacity:0', 'linear');
  // Layer 2: the same graph in lighter tones, blurred, fading in behind the name.
  tl.rule('bg', tl.kf('bg', FADE_IN, { maxDelay: 1.1 }), '', 'linear');
  // Layer 3: the name, popping in column by column.
  tl.rule('nf', tl.kf('nf', showStops(T, 1.5, OUT, POP_HIDDEN, POP_SHOWN, 'opacity:1;transform:scale(1.35)'), { maxDelay: 1.1 }));
  // Glow and shadow under the name.
  tl.rule('gl', tl.kf('gl', [[0, 'opacity:0'], [2.4, 'opacity:0'], [3.2, 'opacity:1'], [OUT, 'opacity:1'], [OUT + 0.6, 'opacity:0'], [T, 'opacity:0']]), '', 'ease-in-out');

  // Name shading: brighter at the top of each letter, deeper at the bottom.
  const top = light ? mix(sq[3], sq[2], 0.3) : mix(sq[4], '#FFFFFF', 0.28);
  const bottom = light ? sq[4] : sq[3];
  const shade = (row) => mix(top, bottom, row / (px.rows - 1));
  const softLevel = light ? [0, 1, 1, 2, 2] : [0, 0, 1, 1, 2];

  let sharp = '';
  let soft = '';
  let nameSvg = '';
  let glow = '';
  let clip = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = r1(gx + c * gp);
      const y = r1(gy + r * gp);
      const on = lit.has(`${c},${r}`);
      const start = pickLevel();
      const dIn = tl.d(((c + r) / (cols + rows)) * 1.0);
      const dCol = tl.d((c / cols) * 1.1);
      const rect = (cls, extra = '') => `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" rx="2" ${extra}class="${cls}"/>`;
      sharp += `<g class="p gp ${dIn}">${rect(`ov s${start} ${dCol}`)}</g>`;
      if (on) {
        const hl = r1(cs * 0.32);
        nameSvg +=
          `<g class="p nf ${dCol}">${rect('', `fill="${shade(r - 1)}" `)}` +
          `<rect x="${r1(x + cs * 0.16)}" y="${r1(y + cs * 0.16)}" width="${hl}" height="${hl}" rx="1" fill="#fff" opacity="${light ? 0.45 : 0.35}"/></g>`;
        glow += rect('', '');
        clip += rect('', '').replace(' class=""', '');
      } else {
        soft += rect(`bg s${softLevel[start]} ${dCol}`);
      }
    }
  }
  body += `<g filter="url(#soft)" opacity="${light ? 0.75 : 0.4}">${soft}</g>`;
  body += `<g class="gl"><g filter="url(#glow)" fill="${sq[3]}" opacity="${light ? 0.45 : 0.85}">${glow}</g>`;
  body += `<g filter="url(#shadow)" fill="${light ? sq[4] : '#000'}" opacity="${light ? 0.35 : 0.7}" transform="translate(3 4)">${glow}</g></g>`;
  body += `<g>${sharp}</g>`;
  body += `<g>${nameSvg}</g>`;

  // Soft light sweeping across the name squares.
  tl.rule('sw', tl.kf('sw', [[0, 'transform:translateX(0)'], [3.0, 'transform:translateX(0)'], [4.4, `transform:translateX(${r1(gridW + 320)}px)`], [T, `transform:translateX(${r1(gridW + 320)}px)`]]), '', 'ease-in-out');
  const defs =
    `<clipPath id="nameclip">${clip}</clipPath>` +
    `<filter id="soft" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="${r1(gp * 0.13)}"/></filter>` +
    `<filter id="glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="${r1(gp * 0.45)}"/></filter>` +
    `<filter id="shadow" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="${r1(gp * 0.12)}"/></filter>` +
    `<linearGradient id="sweep" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${light ? 0.6 : 0.5}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  body += `<g clip-path="url(#nameclip)"><rect x="${gx - 200}" y="${gy}" width="160" height="${r1(gridH)}" fill="url(#sweep)" class="sw"/></g>`;

  // Prompt, role and location.
  tl.rule('tx', tl.kf('tx', showStops(T, 2.4, OUT, FADE_HIDDEN, FADE_SHOWN), { maxDelay: 0.6 }));
  const tx = gx + gp;
  body += `<g class="p tx ${tl.d(0)}"><text x="${tx}" y="52" font-size="15" fill="${theme.secondary}"><tspan fill="${theme.squares[3]}">${esc(config.username)}@github</tspan>:~$ whoami</text></g>`;
  const roleSize = 20;
  const roleLines = wrap(config.role, Math.floor((W - 40 - tx) / (roleSize * 0.6)), 2);
  let y = gy + gridH + 42;
  roleLines.forEach((line, i) => {
    body += `<g class="p tx ${tl.d(0.2 + i * 0.1)}"><text x="${tx}" y="${r1(y)}" font-size="${roleSize}" fill="${theme.text}">${esc(line)}</text></g>`;
    y += 28;
  });
  y += 8;
  // A map pin made of squares.
  const pin = ['.##.', '#..#', '#..#', '.##.', '..#.'].flatMap((row, ry) =>
    [...row].map((ch, rx) => (ch === '#' ? `<rect x="${tx + rx * 4}" y="${r1(y - 17 + ry * 4)}" width="3.4" height="3.4" fill="${theme.squares[3]}"/>` : '')),
  );
  const loc = `${config.location}   ·   github.com/${config.username}`;
  body += `<g class="p tx ${tl.d(0.4)}">${pin.join('')}<text x="${tx + 26}" y="${r1(y)}" font-size="16" fill="${theme.secondary}">${esc(loc)}</text></g>`;

  return {
    file: 'header',
    width: W,
    height: H,
    title: `${config.name}: ${config.role}`,
    desc: `Portrait drawn as a 40 by 40 grid of squares, and the name ${name} spelled in a contribution graph. ${config.role}. ${config.location}.`,
    alt: `${config.name}: ${config.role}, based in ${config.location}. Portrait and name drawn in squares like a GitHub contribution graph.`,
    body,
    css: fillClasses(theme) + tl.css(),
    defs,
  };
}

/* 2. About: git log --graph ---------------------------------------------- */
export function about({ config, theme }) {
  const items = config.about.slice(0, 6);
  const W = 1280;
  const lineH = 52;
  const y0 = 150;
  const H = y0 + (items.length - 1) * lineH + 52;
  const T = 12;
  const tl = timeline(T);
  const step = 0.45;
  const spread = (items.length - 1) * step;
  const OUT = T - 0.6 - spread - 0.3;
  const sq = theme.squares;
  let body = cardLabel(theme, `~/${config.username} — about`);

  tl.rule('pr', tl.kf('pr', showStops(T, 0.1, OUT - 0.2, 'opacity:0', 'opacity:1')));
  body += `<g class="pr"><text x="40" y="98" font-size="16" fill="${theme.secondary}"><tspan fill="${sq[3]}">$</tspan> git log --graph --oneline --decorate</text></g>`;

  // Branch line drawing down as the commits appear.
  if (items.length > 1) {
    const L = (items.length - 1) * lineH;
    tl.rule('br', tl.kf('br', [[0, `stroke-dashoffset:${L}`], [0.7, `stroke-dashoffset:${L}`], [0.7 + spread, 'stroke-dashoffset:0'], [OUT, 'stroke-dashoffset:0'], [OUT + spread + 0.3, `stroke-dashoffset:${-L}`], [T, `stroke-dashoffset:${-L}`]]), '', 'linear');
    body += `<path d="M47 ${y0 - 6}V${y0 - 6 + L}" stroke="${sq[3]}" stroke-width="3" fill="none" stroke-dasharray="${L} ${L}" class="br"/>`;
  }
  tl.rule('cl', tl.kf('cl', showStops(T, 0.6, OUT, 'opacity:0;transform:translateX(-16px)', 'opacity:1;transform:translateX(0)'), { maxDelay: spread }));
  tl.rule('cn', tl.kf('cn', showStops(T, 0.6, OUT, POP_HIDDEN, POP_SHOWN, 'opacity:1;transform:scale(1.5)'), { maxDelay: spread }));

  items.forEach((item, i) => {
    const y = y0 + i * lineH;
    const hash = createHash('sha1').update(item.message).digest('hex').slice(0, 7);
    const d = tl.d(i * step);
    const dateW = textWidth(item.date, 15);
    let x = 76;
    let line = `<text x="${x}" y="${y}" font-size="17" font-weight="700" fill="${sq[3]}">${hash}</text>`;
    x += textWidth(hash, 17) + 14;
    if (i === 0) {
      const head = '(HEAD -> main)';
      line += `<text x="${x}" y="${y}" font-size="17" font-weight="700" fill="${theme.text}">(<tspan fill="${sq[4]}">HEAD -&gt;</tspan><tspan fill="${sq[3]}" x="${r1(x + textWidth('(HEAD -> ', 17))}">main</tspan>)</text>`;
      x += textWidth(head, 17) + 14;
    }
    const maxChars = Math.floor((W - 40 - dateW - 32 - x) / (17 * 0.6));
    line += `<text x="${x}" y="${y}" font-size="17" fill="${theme.text}">${esc(truncate(item.message, maxChars))}</text>`;
    line += `<text x="${W - 40}" y="${y}" font-size="15" fill="${theme.secondary}" text-anchor="end">${esc(item.date)}</text>`;
    body += `<rect x="40" y="${y - 13}" width="14" height="14" rx="2.5" fill="${i === 0 ? sq[3] : theme.background}" stroke="${sq[3]}" stroke-width="2.5" class="p cn ${d}"/>`;
    body += `<g class="p cl ${d}">${line}</g>`;
  });

  return {
    file: 'about',
    width: W,
    height: H,
    title: 'About, as a git log',
    desc: items.map((it) => `${it.message} (${it.date})`).join('. '),
    alt: `About me, newest first: ${items.map((it) => `${it.message} (${it.date})`).join('; ')}`,
    body,
    css: tl.css(),
  };
}

/* 3. Stack ---------------------------------------------------------------- */
export function stack({ config, theme }) {
  const tools = config.stack.slice(0, 16);
  const W = 1280;
  const perRow = 8;
  const gap = 16;
  const tile = (W - 80 - gap * (perRow - 1)) / perRow;
  const rows = Math.ceil(tools.length / perRow);
  const top = 72;
  const H = top + rows * tile + (rows - 1) * gap + 36;
  const T = 12;
  const tl = timeline(T);
  const step = 0.09;
  const spread = (tools.length - 1) * step;
  const OUT = T - 0.6 - spread;
  tl.rule('fl', tl.kf('fl', [[0, 'opacity:0;transform:scaleX(0)'], [0.3, 'opacity:0;transform:scaleX(0)'], [0.45, 'opacity:1;transform:scaleX(-.4)'], [0.75, 'opacity:1;transform:scaleX(1)'], [OUT, 'opacity:1;transform:scaleX(1)'], [OUT + 0.3, 'opacity:0;transform:scaleX(0)'], [T, 'opacity:0;transform:scaleX(0)']], { maxDelay: spread }));
  let body = cardLabel(theme, '~/stack — ls ./tools');
  tools.forEach((t, i) => {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    const x = r1(40 + col * (tile + gap));
    const y = r1(top + row * (tile + gap));
    const icon = resolveIcon(t.icon, t.fallback);
    const iconSize = 44;
    const label = truncate(t.name, Math.floor((tile - 12) / (13 * 0.6)));
    body +=
      `<g class="p fl ${tl.d(i * step)}">` +
      `<rect x="${x}" y="${y}" width="${r1(tile)}" height="${r1(tile)}" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}"/>` +
      `<rect x="${x + 8}" y="${y + 8}" width="6" height="6" rx="1" fill="${theme.squares[3]}"/>` +
      drawIcon(icon, r1(x + tile / 2 - iconSize / 2), y + 26, iconSize, theme.text) +
      `<text x="${r1(x + tile / 2)}" y="${r1(y + tile - 20)}" font-size="13" fill="${theme.secondary}" text-anchor="middle">${esc(label)}</text>` +
      `</g>`;
  });
  return {
    file: 'stack',
    width: W,
    height: H,
    title: 'Stack',
    desc: tools.map((t) => t.name).join(', '),
    alt: `Tools I use: ${tools.map((t) => t.name).join(', ')}`,
    body,
    css: tl.css(),
  };
}

/* 4. Stats ---------------------------------------------------------------- */
export function stats({ config, theme, data }) {
  const W = 630;
  const H = 400;
  const T = 12;
  const tl = timeline(T);
  const t = data.totals;
  const items = [
    { label: 'commits', value: t.commits },
    { label: 'PRs', value: t.pullRequests },
    { label: 'issues', value: t.issues },
    { label: 'stars', value: t.stars },
    { label: 'repos', value: t.repos },
  ];
  const MAXB = 10;
  const maxV = Math.max(...items.map((i) => i.value), 1);
  for (const it of items) {
    it.blocks = it.value > 0 ? Math.max(1, Math.round((MAXB * Math.log10(it.value + 1)) / Math.log10(maxV + 1))) : 0;
  }
  const block = 20;
  const bp = 24;
  const base = 330;
  const slot = (W - 80) / items.length;
  const towerStep = 0.25;
  const rowStep = 0.08;
  const spread = (items.length - 1) * towerStep + (MAXB - 1) * rowStep;
  const OUT = T - 0.6 - spread - 0.3;
  tl.rule('dr', tl.kf('dr', showStops(T, 0.2, OUT, 'opacity:0;transform:translateY(-70px)', 'opacity:1;transform:translateY(0)', 'opacity:1;transform:translateY(3px)', 0.45), { maxDelay: spread }), '', 'cubic-bezier(.5,0,.75,1)');
  tl.rule('nm', tl.kf('nm', showStops(T, 0.4, OUT, FADE_HIDDEN, FADE_SHOWN), { maxDelay: spread }));
  const followers = data.followers != null ? ` · ${formatNumber(data.followers)} followers` : '';
  let body = cardLabel(theme, `~/stats — @${config.username}${followers}`);
  // Ground made of small squares.
  for (let x = 40; x < W - 40; x += 8) body += `<rect x="${x}" y="${base + 6}" width="5" height="5" rx="1" fill="${theme.squares[1]}"/>`;
  items.forEach((it, ti) => {
    const cx = 40 + slot * ti + slot / 2;
    const left = cx - (3 * bp - (bp - block)) / 2;
    for (let r = 0; r < it.blocks; r++) {
      const level = 1 + Math.min(3, Math.floor((r / Math.max(1, MAXB - 1)) * 4));
      const d = tl.d(ti * towerStep + r * rowStep);
      for (let c = 0; c < 3; c++) {
        body += `<rect x="${r1(left + c * bp)}" y="${base - (r + 1) * bp + (bp - block)}" width="${block}" height="${block}" rx="3" fill="${theme.squares[level]}" class="p dr ${d}"/>`;
      }
    }
    const topY = base - it.blocks * bp - 10;
    body += `<g class="p nm ${tl.d(ti * towerStep + it.blocks * rowStep)}"><text x="${r1(cx)}" y="${topY}" font-size="22" font-weight="700" fill="${theme.text}" text-anchor="middle">${formatNumber(it.value)}</text></g>`;
    body += `<text x="${r1(cx)}" y="${base + 40}" font-size="14" fill="${theme.secondary}" text-anchor="middle">${it.label}</text>`;
  });
  body += `<text x="${W - 40}" y="${H - 14}" font-size="11" fill="${theme.secondary}" text-anchor="end">log scale · all time</text>`;
  const desc = `${t.commits} commits, ${t.pullRequests} pull requests, ${t.issues} issues, ${t.stars} stars, ${t.repos} public repositories`;
  return {
    file: 'stats',
    width: W,
    height: H,
    title: 'GitHub stats',
    desc,
    alt: `GitHub stats${data.sample ? ' (sample data)' : ''}: ${desc}`,
    body,
    css: tl.css(),
    sample: data.sample,
  };
}

/* 5. Languages ------------------------------------------------------------ */
export function languages({ theme, data }) {
  const W = 630;
  const H = 400;
  const T = 12;
  const tl = timeline(T);
  const langs = languageSquares(data.languages);
  const colors = theme.languages;
  const step = 0.014;
  const spread = 99 * step;
  const OUT = T - 0.6 - spread - 0.2;
  tl.rule('lq', tl.kf('lq', showStops(T, 0.3, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: spread }));
  tl.rule('lg', tl.kf('lg', showStops(T, 0.3, OUT, 'opacity:0;transform:translateX(-10px)', 'opacity:1;transform:translateX(0)'), { maxDelay: spread }));
  let body = cardLabel(theme, '~/languages — by bytes');
  const gx = 40;
  const gy = 76;
  const pitch = 26;
  const size = 22;
  const owner = [];
  langs.forEach((l, li) => {
    for (let k = 0; k < l.squares; k++) owner.push(li);
  });
  for (let i = 0; i < 100; i++) {
    const x = gx + (i % 10) * pitch;
    const y = gy + Math.floor(i / 10) * pitch;
    const li = owner[i];
    const fill = li == null ? theme.squares[0] : colors[li === langs.length - 1 && langs[li].name === 'Other' ? colors.length - 1 : li % (colors.length - 1)];
    body += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3" fill="${fill}" class="p lq ${tl.d(i * step)}"/>`;
  }
  const lx = 340;
  let first = 0;
  langs.forEach((l, li) => {
    const y = gy + 18 + li * 40;
    const fill = colors[l.name === 'Other' && li === langs.length - 1 ? colors.length - 1 : li % (colors.length - 1)];
    const pct = l.percent < 1 ? '<1%' : `${l.percent.toFixed(1)}%`;
    body +=
      `<g class="p lg ${tl.d(first * step)}">` +
      `<rect x="${lx}" y="${y - 14}" width="16" height="16" rx="3" fill="${fill}"/>` +
      `<text x="${lx + 28}" y="${y}" font-size="15" fill="${theme.text}">${esc(truncate(l.name, 13))}</text>` +
      `<text x="${W - 40}" y="${y}" font-size="15" fill="${theme.secondary}" text-anchor="end">${pct}</text></g>`;
    first += l.squares;
  });
  if (!langs.length) body += `<text x="${lx}" y="${gy + 18}" font-size="15" fill="${theme.secondary}">No language data yet</text>`;
  body += `<text x="${gx}" y="${H - 22}" font-size="12" fill="${theme.secondary}">1 square = 1% of code in public repos</text>`;
  const desc = langs.map((l) => `${l.name} ${l.percent.toFixed(1)}%`).join(', ') || 'no language data';
  return {
    file: 'languages',
    width: W,
    height: H,
    title: 'Languages',
    desc,
    alt: `Languages by code size${data.sample ? ' (sample data)' : ''}: ${desc}`,
    body,
    css: tl.css(),
    sample: data.sample,
  };
}

/* 6. Streak ---------------------------------------------------------------- */
export function streak({ config, theme, data }) {
  const W = 1280;
  const H = 310;
  const T = 14;
  const tl = timeline(T);
  const days = data.calendar.days;
  const lv = levels(days);
  const { longest, current } = streaks(days);
  const firstDow = days.length ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const pitch = 16;
  const size = 13;
  const gx = 40;
  const gy = 96;
  const colStep = 0.02;
  const weeks = Math.ceil((days.length + firstDow) / 7);
  const gridSpread = weeks * colStep + 0.06;
  const hlStart = 0.3 + gridSpread + 0.2;
  const hlStep = longest.length ? Math.min(0.1, 1.8 / longest.length) : 0;
  const hlSpread = Math.max(0, longest.length - 1) * hlStep;
  const OUT_HL = T - 0.6 - hlSpread - hlStart;
  const OUT = T - 0.6 - gridSpread;
  tl.rule('cg', tl.kf('cg', showStops(T, 0.3, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: gridSpread }));
  tl.rule('hl', tl.kf('hl', showStops(T, hlStart, hlStart + OUT_HL, 'opacity:0;transform:scale(.4)', POP_SHOWN, 'opacity:1;transform:scale(1.6)', 0.3), { maxDelay: hlSpread }));
  tl.rule('st', tl.kf('st', showStops(T, hlStart - 0.6, OUT, FADE_HIDDEN, FADE_SHOWN), { maxDelay: 0.6 }));
  let body = cardLabel(theme, '~/contributions — last year');
  let lastLabelCol = -9;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  days.forEach((d, i) => {
    const pos = i + firstDow;
    const col = Math.floor(pos / 7);
    const row = pos % 7;
    const x = gx + col * pitch;
    const y = gy + row * pitch;
    body += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" class="p cg s${lv[i]} ${tl.d(col * colStep + row * 0.008)}"/>`;
    if (d.date.endsWith('-01') && col - lastLabelCol >= 3 && col < weeks - 1) {
      body += `<text x="${x}" y="${gy - 10}" font-size="12" fill="${theme.secondary}">${months[+d.date.slice(5, 7) - 1]}</text>`;
      lastLabelCol = col;
    }
  });
  // The longest streak lights up one day at a time.
  for (let k = 0; k < longest.length; k++) {
    const pos = longest.from + k + firstDow;
    const x = gx + Math.floor(pos / 7) * pitch;
    const y = gy + (pos % 7) * pitch;
    body += `<rect x="${x - 1}" y="${y - 1}" width="${size + 2}" height="${size + 2}" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.5" class="p hl ${tl.d(k * hlStep)}"/>`;
  }
  // Legend.
  const legY = gy + 7 * pitch + 16;
  const legRight = gx + weeks * pitch - (pitch - size);
  let lx = legRight - 5 * pitch - textWidth('More', 12) - 8;
  body += `<text x="${lx - 8}" y="${legY + 10}" font-size="12" fill="${theme.secondary}" text-anchor="end">Less</text>`;
  for (let k = 0; k < 5; k++) body += `<rect x="${lx + k * pitch}" y="${legY}" width="${size}" height="${size}" rx="2.5" class="s${k}"/>`;
  body += `<text x="${lx + 5 * pitch + 6}" y="${legY + 10}" font-size="12" fill="${theme.secondary}">More</text>`;
  body += `<rect x="${gx}" y="${legY}" width="${size}" height="${size}" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.5"/><text x="${gx + 22}" y="${legY + 10}" font-size="12" fill="${theme.secondary}">longest streak</text>`;

  // Numbers beside the graph.
  const px = Math.max(gx + weeks * pitch + 40, 940);
  for (let y = 70; y < H - 30; y += 8) body += `<rect x="${px - 22}" y="${y}" width="4" height="4" rx="1" fill="${theme.border}"/>`;
  const stat = (y, big, label, sub, d) =>
    `<g class="p st ${tl.d(d)}"><text x="${px}" y="${y}" font-size="28" font-weight="700" fill="${theme.text}">${esc(big)}</text>` +
    `<text x="${px}" y="${y + 22}" font-size="13" fill="${theme.secondary}">${esc(label)}</text>` +
    (sub ? `<text x="${px}" y="${y + 40}" font-size="12" fill="${theme.secondary}">${esc(sub)}</text>` : '') +
    `</g>`;
  const fmtDays = (n) => `${n} day${n === 1 ? '' : 's'}`;
  const range = days.length ? `${days[0].date} – ${days[days.length - 1].date}` : '';
  body += stat(92, formatNumber(data.calendar.total), 'contributions in the last year', range ? formatRange(days[0].date, days[days.length - 1].date) : '', 0);
  body += stat(170, fmtDays(current.length), 'current streak', formatRange(current.start, current.end), 0.2);
  body += stat(248, fmtDays(longest.length), 'longest streak', formatRange(longest.start, longest.end), 0.4);

  const desc = `${data.calendar.total} contributions in the last year (${range}). Current streak ${fmtDays(current.length)}${current.start ? ` (${formatRange(current.start, current.end)})` : ''}. Longest streak ${fmtDays(longest.length)}${longest.start ? ` (${formatRange(longest.start, longest.end)})` : ''}.`;
  return {
    file: 'streak',
    width: W,
    height: H,
    title: 'Contributions and streaks',
    desc,
    alt: `Contribution graph${data.sample ? ' (sample data)' : ''}: ${desc}`,
    body,
    css: fillClasses(theme) + tl.css(),
    sample: data.sample,
  };
}

/* 7. Projects ------------------------------------------------------------- */
export function projectsHeading({ config, theme }) {
  const W = 1280;
  const H = 112;
  const T = 12;
  const tl = timeline(T);
  const rand = rng(`projects:${config.username}`);
  const count = 34;
  const step = 0.035;
  const OUT = T - 0.6 - count * step;
  tl.rule('hq', tl.kf('hq', showStops(T, 0.2, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: count * step }));
  tl.rule('ht', tl.kf('ht', showStops(T, 0.1, OUT, FADE_HIDDEN, FADE_SHOWN), { maxDelay: 0.2 }));
  let body = `<g class="p ht ${tl.d(0)}"><text x="40" y="58" font-size="30" font-weight="700" fill="${theme.text}">Projects</text></g>`;
  body += `<g class="p ht ${tl.d(0.2)}"><text x="40" y="86" font-size="15" fill="${theme.secondary}"><tspan fill="${theme.squares[3]}">$</tspan> ls ~/repos --pinned</text></g>`;
  for (let i = 0; i < count; i++) {
    for (let r = 0; r < 3; r++) {
      const v = rand();
      const level = v < 0.3 ? 0 : v < 0.55 ? 1 : v < 0.75 ? 2 : v < 0.9 ? 3 : 4;
      body += `<rect x="${W - 40 - (count - i) * 16 + 3}" y="${36 + r * 16}" width="13" height="13" rx="2.5" class="p hq s${level} ${tl.d(i * step)}"/>`;
    }
  }
  return {
    file: 'projects',
    width: W,
    height: H,
    title: 'Projects',
    desc: 'Projects',
    alt: 'Projects',
    body,
    css: fillClasses(theme) + tl.css(),
  };
}

export function project({ project: p, index, theme, data, langColors }) {
  const W = 630;
  const H = 200;
  const T = 12;
  const tl = timeline(T);
  const offset = (index % 2) * 0.25 + Math.floor(index / 2) * 0.15;
  const repo = (data.repos || []).find((r) => r.name.toLowerCase() === String(p.repo).toLowerCase());
  const language = (repo && repo.language) || p.language;
  const OUT = T - 2.6;
  tl.rule('pt', tl.kf('pt', showStops(T, 0.2 + offset, OUT, 'opacity:0;transform:translateX(-12px)', 'opacity:1;transform:translateX(0)'), { maxDelay: 0.5 }));
  tl.rule('pq', tl.kf('pq', showStops(T, 0.2 + offset, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER), { maxDelay: 1.4 }));
  let body = '';
  // Repo icon: a 2x2 block of squares.
  const sq = theme.squares;
  body += `<g class="p pq ${tl.d(0)}"><rect x="32" y="34" width="10" height="10" rx="2" fill="${sq[3]}"/><rect x="44" y="34" width="10" height="10" rx="2" fill="${sq[2]}"/><rect x="32" y="46" width="10" height="10" rx="2" fill="${sq[2]}"/><rect x="44" y="46" width="10" height="10" rx="2" fill="${sq[4]}"/></g>`;
  const nameMax = Math.floor((W - 72 - 120) / (22 * 0.6));
  body += `<g class="p pt ${tl.d(0.05)}"><text x="68" y="54" font-size="22" font-weight="700" fill="${theme.text}">${esc(truncate(p.name, nameMax))}</text></g>`;
  body += `<g class="p pt ${tl.d(0.05)}"><rect x="${W - 104}" y="33" width="72" height="24" rx="4" fill="none" stroke="${theme.border}"/><text x="${W - 68}" y="50" font-size="12" fill="${theme.secondary}" text-anchor="middle">public</text></g>`;
  const lines = wrap(p.description, Math.floor((W - 64) / (15 * 0.6)), 2);
  lines.forEach((l, i) => {
    body += `<g class="p pt ${tl.d(0.15 + i * 0.08)}"><text x="32" y="${96 + i * 24}" font-size="15" fill="${theme.secondary}">${esc(l)}</text></g>`;
  });
  // Language dot (a square) and tags.
  const y = 164;
  let x = 32;
  if (language) {
    const color = langColors.get(language) || sq[3];
    body += `<g class="p pt ${tl.d(0.3)}"><rect x="${x}" y="${y - 12}" width="13" height="13" rx="2.5" fill="${color}"/><text x="${x + 21}" y="${y}" font-size="14" fill="${theme.text}">${esc(language)}</text></g>`;
    x += 21 + textWidth(language, 14) + 22;
  }
  (p.tags || []).slice(0, 3).forEach((tag, i) => {
    const w = textWidth(tag, 13) + 18;
    if (x + w > W - 32) return;
    body += `<g class="p pq ${tl.d(0.45 + i * 0.12)}"><rect x="${x}" y="${y - 17}" width="${r1(w)}" height="24" rx="4" fill="${sq[0]}" stroke="${theme.border}"/><text x="${r1(x + 9)}" y="${y}" font-size="13" fill="${theme.text}">${esc(tag)}</text></g>`;
    x += w + 10;
  });
  return {
    file: `project-${index + 1}`,
    width: W,
    height: H,
    title: p.name,
    desc: `${p.description}${language ? ` Language: ${language}.` : ''}`,
    alt: `${p.name}: ${p.description}${language ? ` (${language})` : ''}`,
    body,
    css: tl.css(),
    url: p.url,
  };
}

/* 8. Links ---------------------------------------------------------------- */
export function linkButton({ link, index, theme }) {
  const W = 300;
  const H = 84;
  const T = 10;
  const tl = timeline(T);
  const off = index * 0.2;
  const OUT = T - 1.8;
  tl.rule('lb', tl.kf('lb', showStops(T, 0.2 + off, OUT, POP_HIDDEN, POP_SHOWN, 'opacity:1;transform:scale(1.3)'), { maxDelay: 0.5 }));
  tl.rule('lt', tl.kf('lt', showStops(T, 0.35 + off, OUT, 'opacity:0;transform:translateX(-10px)', 'opacity:1;transform:translateX(0)')));
  const icon = resolveIcon(link.icon, link.fallback);
  const sq = theme.squares;
  let body = '';
  body += `<g class="p lb ${tl.d(0)}">${drawIcon(icon, 28, 24, 36, theme.text)}</g>`;
  body += `<g class="p lt"><text x="84" y="50" font-size="22" font-weight="700" fill="${theme.text}">${esc(truncate(link.label, 12))}</text></g>`;
  // An arrow made of squares, pointing up-right.
  const arrow = ['.###', '..##', '.#.#', '#...'];
  arrow.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === '#') body += `<rect x="${W - 50 + c * 6}" y="${30 + r * 6}" width="5" height="5" rx="1" fill="${sq[3]}" class="p lb ${tl.d(0.1 + (3 - r + c) * 0.05)}"/>`;
    }),
  );
  return {
    file: `link-${index + 1}`,
    width: W,
    height: H,
    title: link.label,
    desc: `${link.label}: ${link.url.replace(/^mailto:/, '')}`,
    alt: link.label,
    body,
    css: tl.css(),
    url: link.url,
  };
}

/* 9. Footer ---------------------------------------------------------------- */
export function footer({ config, theme }) {
  const W = 1280;
  const H = 180;
  const T = 12;
  const tl = timeline(T);
  const sq = theme.squares;
  const cmd = 'git push origin main';
  const typeStart = 0.4;
  const charStep = 0.05;
  const barStart = typeStart + (cmd.length + 2) * charStep + 0.3;
  const blocks = 48;
  const blockStep = 0.025;
  const doneAt = barStart + blocks * blockStep + 0.3;
  const OUT = T - 0.5 - blocks * blockStep - 0.3;
  let body = cardLabel(theme, `~/${config.username} — push`);
  tl.rule('ch', tl.kf('ch', [[0, 'opacity:0'], [typeStart, 'opacity:0'], [typeStart + 0.01, 'opacity:1'], [OUT, 'opacity:1'], [OUT + 0.3, 'opacity:0']], { maxDelay: cmd.length * charStep }), '', 'linear');
  const size = 18;
  const cw = size * 0.6;
  body += `<text x="40" y="84" font-size="${size}" fill="${sq[3]}">$</text>`;
  [...cmd].forEach((c, i) => {
    if (c !== ' ') body += `<text x="${r1(40 + (i + 2) * cw)}" y="84" font-size="${size}" fill="${theme.text}" class="ch ${tl.d(i * charStep)}">${esc(c)}</text>`;
  });
  // Progress bar of squares.
  tl.rule('pb', tl.kf('pb', showStops(T, barStart, OUT, POP_HIDDEN, POP_SHOWN, POP_OVER, 0.25), { maxDelay: blocks * blockStep }));
  tl.rule('fd', tl.kf('fd', showStops(T, barStart - 0.2, OUT, 'opacity:0', 'opacity:1')));
  const label = 'Writing objects: ';
  body += `<g class="fd"><text x="40" y="122" font-size="15" fill="${theme.secondary}">${label}</text></g>`;
  const bx = 40 + textWidth(label, 15) + 6;
  for (let i = 0; i < blocks; i++) {
    const level = 2 + Math.min(2, Math.floor((i / blocks) * 3));
    body += `<rect x="${r1(bx + i * 14)}" y="109" width="11" height="15" rx="2" fill="${sq[level]}" class="p pb ${tl.d(i * blockStep)}"/>`;
  }
  tl.rule('dn', tl.kf('dn', showStops(T, doneAt, OUT, FADE_HIDDEN, FADE_SHOWN)));
  body += `<g class="p dn"><text x="${r1(bx + blocks * 14 + 8)}" y="122" font-size="15" fill="${theme.secondary}">100%, done.</text></g>`;
  body += `<g class="p dn"><text x="40" y="156" font-size="18" font-weight="700" fill="${sq[3]}">Everything up-to-date</text></g>`;
  // Blinking block cursor.
  const curX = r1(40 + textWidth('Everything up-to-date', 18) + 8);
  body += `<g class="p dn"><rect x="${curX}" y="141" width="10" height="18" fill="${theme.text}" class="cur"/></g>`;
  const css = tl.css() + `@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.cur{animation:blink 1s steps(1) infinite}`;
  return {
    file: 'footer',
    width: W,
    height: H,
    title: 'git push origin main',
    desc: 'git push origin main. Everything up-to-date.',
    alt: 'git push origin main: Everything up-to-date',
    body,
    css,
  };
}
