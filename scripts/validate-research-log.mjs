#!/usr/bin/env node
/**
 * validate-research-log.mjs — structural guard against the "log says published,
 * content missing" failure mode.
 *
 * The daily routine writes a research log claiming which posts it published. If
 * its commit drops content/feed.xml / posts.json (a real bug we hit), the log
 * looks healthy while the posts are gone. This guard makes that impossible to
 * ship: every post listed under a '### Published' section in
 * content/research-log/*.md MUST exist in public/blog/posts.json. Exit 1 otherwise.
 *
 * Checked against posts.json, NOT content/feed.xml. posts.json is what actually
 * renders on the site, so "did the content ship?" is precisely a posts.json
 * question. It is also the only source that stays correct now that scripts/
 * trim-feed.mjs keeps the feed to a rolling window — checking the feed would fail
 * every log older than that window, for posts that are live and fine.
 *
 * Matching is by the YYYY-MM-DD-NN PREFIX (run-date + item number), not the full
 * guid: the routine sometimes logs a slightly different slug tail than the id
 * that ends up in the feed (cosmetic drift). The prefix still uniquely ties a log
 * entry to its post, so a genuinely-dropped post (no matching prefix in the feed)
 * still fails — while harmless slug drift no longer blocks the deploy.
 *
 * Second guard, the research floor (scripts/lib/research-floor.mjs). A run that
 * is about to commit an EMPTY section, having logged fewer searches than the
 * floor, fails here. "Nothing worth publishing" is a claim about the world and a
 * couple of searches cannot support it: from 2026-12-22 to 2026-12-29 every run
 * exited empty after two or three, and the blog went a week without a post while
 * this script stayed green.
 *
 * The floor is checked only on sections that are NOT committed yet, which is
 * exactly the run in progress (the routine runs this before it commits). A thin
 * run that is already in history prints a warning and nothing more, so it can
 * never fail CI or hold up an unrelated deploy. A run that publishes is never
 * held to the floor, and a run that meets it may still exit empty.
 *
 * Third guard, prior coverage (scripts/lib/prior-coverage.mjs). Every post a run
 * in progress publishes needs a "prior:" result on its line in the log: either
 * "prior: none", or the earlier post plus what changed since and a source for
 * the change. "prior: none" fails when the archive holds a close earlier post
 * or the new post links to one of our own. The archive search used to be a
 * request in the contract that nothing checked, and on 2026-12-17 the blog
 * published its 26th worktree post, sourced from its own 25th. Like the floor,
 * this reads only sections that are not committed yet, so history never fails.
 *
 * Runs in CI next to validate-blog.mjs.
 */
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex, checkPriorClaims } from './lib/prior-coverage.mjs';
import {
  STALE_HOURS,
  belowFloor,
  floorFor,
  hoursSinceNewestItem,
  parseRuns,
  pendingRuns,
  pendingSectionTexts,
  summarizeRun,
} from './lib/research-floor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG_DIR = path.join(ROOT, 'content', 'research-log');
const POSTS_JSON = path.join(ROOT, 'public', 'blog', 'posts.json');
// Posts unpublished on purpose via scripts/remove-post.mjs. A log entry pointing at
// one of these is accurate history, not the "log says published, content missing"
// bug this guard exists to catch — so they count as accounted for.
const TOMBSTONES = path.join(ROOT, 'content', 'removed-posts.json');
const FEED = path.join(ROOT, 'content', 'feed.xml');
const LOG_REL = 'content/research-log';
const IN_ACTIONS = process.env.GITHUB_ACTIONS === 'true';

/** A git command's stdout, or null when git or the repository is unavailable. */
function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}

/** Print a warning. In GitHub Actions it also becomes an annotation on the run. */
function warn(message) {
  console.warn(`! ${message}`);
  if (IN_ACTIONS) console.log(`::warning title=AI News research log::${message}`);
}

/**
 * The log files this run touched, each with its working-tree text and the text
 * at HEAD: `{ rel, current, committed }`. Null when git is unavailable. Then
 * there is no way to tell a run in progress from history, and the gates that
 * depend on it stand down rather than guess.
 */
async function touchedLogs() {
  const status = git(['status', '--porcelain', '--untracked-files=all', '--', LOG_REL]);
  if (status === null) return null;
  const touched = status.split('\n').map((l) => l.slice(3).trim()).filter((f) => /\/\d{4}-\d{2}-\d{2}\.md$/.test(f));
  return Promise.all(touched.map(async (rel) => ({
    rel,
    current: await readFile(path.join(ROOT, rel), 'utf8').catch(() => ''),
    committed: git(['show', `HEAD:${rel}`]) ?? '',
  })));
}

/**
 * Prior coverage. Returns error lines for each post the run in progress
 * publishes without an honest "prior:" result. History is never checked.
 */
function checkPriorCoverage(posts, touched) {
  if (touched === null) {
    warn('prior coverage not checked: git is unavailable here');
    return [];
  }
  const errors = [];
  let index = null;
  for (const { rel, current, committed } of touched) {
    for (const { header, text } of pendingSectionTexts(current, committed)) {
      index ??= buildIndex(posts);
      const found = checkPriorClaims({ sectionText: text, posts, index });
      if (found.length) errors.push(`  in ${rel}, section "${header}":`, ...found);
    }
  }
  if (errors.length) {
    errors.push(
      '  The archive is public/blog/posts.json, not the 15-day feed. Search it for the subject before writing:',
      '    node scripts/prior-coverage.mjs "<subject>"',
      '  Fix the log line. Or take the repeat out: delete its <item> from content/feed.xml, run',
      '    git checkout -- public/blog/posts.json',
      '  (ingest is a merge and never deletes), mark the candidate "**skipped**: duplicate of <id>", and run the',
      '  finish commands again. Never skip the commit over this: an honest "prior:" line always passes.',
      '  See "PRIOR COVERAGE" in docs/ai-news-feed-contract.md.',
    );
  }
  return errors;
}

/**
 * The research floor. Returns error lines for a run in progress that exits empty
 * below the floor, and warns (never fails) about history and a stale feed.
 */
async function checkResearchFloor(files, touched) {
  const errors = [];
  const age = existsSync(FEED) ? hoursSinceNewestItem(await readFile(FEED, 'utf8'), Date.now()) : null;
  const stale = age !== null && age > STALE_HOURS;
  const floor = floorFor(age);
  const ageText = age === null ? '' : `${age} hours (${(age / 24).toFixed(1)} days)`;

  if (touched === null) {
    warn('research floor not checked: git is unavailable here');
  } else {
    for (const { rel, current, committed } of touched) {
      const run = summarizeRun(pendingRuns(current, committed));
      if (!belowFloor(run, floor)) continue;
      errors.push(
        `✗ research floor: this run exits with nothing published after ${run.searches} search(es). The floor is ${floor}.`,
        `    run: ${rel}, section "${run.headers.join('", "')}"`,
        ...(stale ? [`    the newest post in content/feed.xml is ${ageText} old, so the floor is ${floor}, not the usual ${floorFor(0)}`] : []),
        '  An empty run claims that nothing worth publishing exists. That few searches cannot support it.',
        '  Do not commit yet. Do the research the contract asks for (docs/ai-news-feed-contract.md, "THE RESEARCH FLOOR"):',
        '    1. Check every source group, not only the Claude Code changelog and Anthropic news.',
        '    2. Open the primary source for each item marked "unverified" before discarding it.',
        '    3. "Nothing dated today" answers the news bucket only. The practitioner post and the',
        '       daily teachable do not depend on today\'s news.',
        '  Log every search you actually run as its own bullet under "### Searched", then re-run this script.',
        '  Never log a search you did not run. Once the floor is met, exiting empty is a valid outcome.',
      );
    }
  }

  // History: say it, never fail on it.
  const newest = files.slice().sort().at(-1);
  if (newest) {
    const lastRun = parseRuns(await readFile(path.join(LOG_DIR, newest), 'utf8')).filter((s) => s.isRun).at(-1);
    if (lastRun && !errors.length && belowFloor(summarizeRun([lastRun]), floor)) {
      warn(`newest run (${newest} "${lastRun.header}") exited empty after ${lastRun.searches} search(es); the floor is ${floor}`);
    }
  }
  if (stale) warn(`no post published for ${ageText}; the newest item in content/feed.xml is that old`);
  return errors;
}

// A blog guid: YYYY-MM-DD-NN-slug
const GUID = /\b(\d{4}-\d{2}-\d{2}-\d{2}-[a-z0-9-]+)\b/g;
// Run-date + item number — the stable part a log entry and its post always share.
const PREFIX = /^(\d{4}-\d{2}-\d{2}-\d{2})/;

async function main() {
  if (!existsSync(LOG_DIR)) { console.log('✓ research-log: no log dir, nothing to check'); return; }
  if (!existsSync(POSTS_JSON)) { console.error('✗ public/blog/posts.json missing'); process.exit(1); }

  const posts = JSON.parse(await readFile(POSTS_JSON, 'utf8'));
  const publishedPrefixes = new Set(
    posts.map((p) => (String(p.id ?? '').match(PREFIX) || [])[1]).filter(Boolean),
  );

  // Deliberate removals are accounted for, not missing.
  if (existsSync(TOMBSTONES)) {
    const removed = JSON.parse(await readFile(TOMBSTONES, 'utf8'));
    for (const t of removed) {
      const pfx = (String(t?.id ?? '').match(PREFIX) || [])[1];
      if (pfx) publishedPrefixes.add(pfx);
    }
  }

  const files = (await readdir(LOG_DIR)).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f));
  const missing = [];
  for (const f of files) {
    const text = await readFile(path.join(LOG_DIR, f), 'utf8');
    // Each '### Published' section, up to the next heading.
    for (const part of text.split(/^###\s+Published\s*$/mi).slice(1)) {
      const section = part.split(/^#{2,3}\s/m)[0];
      for (const m of section.matchAll(GUID)) {
        const pfx = (m[1].match(PREFIX) || [])[1];
        if (!pfx || !publishedPrefixes.has(pfx)) missing.push(`${f}: ${m[1]}`);
      }
    }
  }

  if (missing.length) {
    console.error(`✗ research-log claims ${missing.length} published post(s) NOT present in public/blog/posts.json`);
    console.error('  (a run committed its log but dropped the feed/posts content, OR the log is inaccurate):');
    for (const x of missing) console.error('   - ' + x);
  }

  const touched = await touchedLogs();
  const floorErrors = await checkResearchFloor(files, touched);
  for (const line of floorErrors) console.error(line);

  const priorErrors = checkPriorCoverage(posts, touched);
  for (const line of priorErrors) console.error(line);

  if (missing.length || floorErrors.length || priorErrors.length) process.exit(1);
  console.log('✓ research-log OK — every published guid exists in posts.json');
}

main().catch((e) => { console.error('✗ validate-research-log failed:', e.message); process.exit(1); });
