// Reads public GitHub data for the configured user and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without one it prints a message and exits cleanly, so render.mjs
// falls back to labelled sample data.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('fetch: GITHUB_TOKEN is not set, skipping. render.mjs will use sample data.');
  process.exit(0);
}

async function gql(query, variables) {
  for (let attempt = 1; ; attempt++) {
    let res;
    let body = {};
    try {
      res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          Authorization: `bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'profile-cards',
        },
        body: JSON.stringify({ query, variables }),
      });
      body = await res.json().catch(() => ({}));
    } catch (err) {
      res = { ok: false, status: 0, statusText: err.message };
    }
    if (res.ok && !body.errors) return body.data;
    const msg = body.errors ? body.errors.map((e) => e.message).join('; ') : `HTTP ${res.status} ${res.statusText || ''}`;
    const retryable = res.status === 0 || res.status >= 500;
    if (!retryable || attempt >= 3) throw new Error(`fetch: GitHub API error: ${msg}`);
    console.warn(`fetch: attempt ${attempt} failed (${msg}), retrying`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

const login = config.username;

// 1. Profile, all-time PR and issue counts, contribution calendar for the last year.
const base = await gql(
  `query($login: String!) {
    user(login: $login) {
      login name createdAt
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`,
  { login },
);
const user = base.user;
if (!user) throw new Error(`fetch: user ${login} not found`);

// 2. Commits per year, summed for an all-time count.
let commits = 0;
const years = user.contributionsCollection.contributionYears;
for (const year of years) {
  const d = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) { totalCommitContributions }
      }
    }`,
    { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  commits += d.user.contributionsCollection.totalCommitContributions;
}

// 3. Owned public repositories: stars, primary language and language sizes.
const repos = [];
let cursor = null;
do {
  const d = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            name isFork stargazerCount
            primaryLanguage { name }
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name } }
            }
          }
        }
      }
    }`,
    { login, cursor },
  );
  const page = d.user.repositories;
  repos.push(...page.nodes);
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const languages = {};
for (const repo of repos) {
  if (repo.isFork) continue;
  for (const edge of repo.languages.edges) {
    languages[edge.node.name] = (languages[edge.node.name] || 0) + edge.size;
  }
}

const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((w) =>
  w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })),
);

const out = {
  fetchedAt: new Date().toISOString(),
  login: user.login,
  followers: user.followers.totalCount,
  totals: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    repos: user.repositories.totalCount,
  },
  calendar: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days,
  },
  languages,
  repos: repos.map((r) => ({
    name: r.name,
    stars: r.stargazerCount,
    language: r.primaryLanguage ? r.primaryLanguage.name : null,
    fork: r.isFork,
  })),
};

await mkdir(path.join(here, 'data'), { recursive: true });
await writeFile(path.join(here, 'data', 'github.json'), JSON.stringify(out, null, 2) + '\n');
console.log(
  `fetch: saved ${days.length} days, ${repos.length} repos, ${Object.keys(languages).length} languages for ${login}`,
);
