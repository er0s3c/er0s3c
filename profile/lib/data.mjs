// Loads profile/data/github.json, or builds clearly labelled sample data when it is missing.
// Also derives streaks, contribution levels and language shares.
import { readFile } from 'node:fs/promises';
import { rng } from './svg.mjs';

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

function sampleData(config) {
  const rand = rng(`sample:${config.username}`);
  // GitHub's calendar: from the Sunday 52 weeks back up to today.
  const today = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const start = today - 52 * 7 * DAY - new Date(today).getUTCDay() * DAY;
  const days = [];
  for (let t = start, i = 0; t <= today; t += DAY, i++) {
    const season = 0.5 + 0.5 * Math.sin(i / 23);
    const weekday = new Date(t).getUTCDay();
    const active = rand() < 0.35 + 0.4 * season - (weekday === 0 || weekday === 6 ? 0.2 : 0);
    days.push({ date: iso(t), count: active ? 1 + Math.floor(rand() * rand() * 14) : 0 });
  }
  // A visible streak in the middle of the year.
  for (let i = 200; i < 223 && i < days.length; i++) days[i].count ||= 1 + Math.floor(rand() * 6);
  return {
    sample: true,
    login: config.username,
    followers: 42,
    totals: { commits: 1280, pullRequests: 64, issues: 18, stars: 120, repos: 24 },
    calendar: { total: days.reduce((s, d) => s + d.count, 0), days },
    languages: { TypeScript: 420000, Python: 260000, JavaScript: 150000, Shell: 40000, CSS: 30000, HTML: 20000 },
    repos: [],
  };
}

export async function loadData(config, file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return { ...data, sample: false };
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    console.log('render: no profile/data/github.json, using sample data (cards are labelled "Sample data")');
    return sampleData(config);
  }
}

/** Streaks over the calendar days (oldest first). */
export function streaks(days) {
  let longest = { length: 0, start: null, end: null, from: -1 };
  let runStart = -1;
  days.forEach((d, i) => {
    if (d.count > 0) {
      if (runStart < 0) runStart = i;
      const len = i - runStart + 1;
      if (len > longest.length) longest = { length: len, start: days[runStart].date, end: d.date, from: runStart };
    } else runStart = -1;
  });
  // Current streak: today counts if it has contributions, otherwise it can still start from yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let end = i;
  while (i >= 0 && days[i].count > 0) i--;
  const length = end - i;
  const current = length > 0 ? { length, start: days[i + 1].date, end: days[end].date } : { length: 0, start: null, end: null };
  return { longest, current };
}

/** Contribution level 0..4 by quartiles of the non-zero days, like GitHub's graph. */
export function levels(days) {
  const counts = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  if (!counts.length) return days.map(() => 0);
  const q = (p) => counts[Math.min(counts.length - 1, Math.floor(p * counts.length))];
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return days.map(({ count: c }) => (c === 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4));
}

/** Top languages as whole squares out of 100 (largest remainder), the rest grouped as Other. */
export function languageSquares(languages, top = 5) {
  const entries = Object.entries(languages || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) return [];
  let list = entries.slice(0, top).map(([name, bytes]) => ({ name, bytes }));
  const rest = entries.slice(top).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) list.push({ name: 'Other', bytes: rest });
  list = list.map((l) => ({ ...l, exact: (l.bytes / total) * 100 }));
  list.forEach((l) => (l.squares = Math.floor(l.exact)));
  let left = 100 - list.reduce((s, l) => s + l.squares, 0);
  [...list].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((l) => {
    if (left > 0) {
      l.squares++;
      left--;
    }
  });
  return list.map((l) => ({ ...l, percent: l.exact }));
}

export function formatDate(d, withYear = false) {
  const opts = { month: 'short', day: 'numeric', timeZone: 'UTC' };
  if (withYear) opts.year = 'numeric';
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', opts);
}

export function formatRange(start, end) {
  if (!start) return 'no active streak';
  const y1 = start.slice(0, 4);
  const y2 = end.slice(0, 4);
  if (start === end) return formatDate(start, true);
  if (y1 !== y2) return `${formatDate(start, true)} – ${formatDate(end, true)}`;
  return `${formatDate(start)} – ${formatDate(end)}, ${y1}`;
}

export function formatNumber(n) {
  if (n >= 100000) return `${Math.round(n / 1000)}k`;
  if (n >= 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toLocaleString('en-US');
}
