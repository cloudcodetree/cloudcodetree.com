#!/usr/bin/env node
/**
 * prior-coverage.mjs — what has the blog already published on this subject?
 *
 *   node scripts/prior-coverage.mjs "<subject>"      closest posts in the whole archive
 *   node scripts/prior-coverage.mjs --post <id>      closest EARLIER posts for a post in posts.json
 *       --limit N   rows to print (default 12)
 *       --json      machine-readable output
 *
 * It searches public/blog/posts.json, the archive, not content/feed.xml, which
 * only holds about 15 days. Run it on the SUBJECT of a candidate before writing
 * ("git worktrees", not "worktree npm cache gotchas"): a narrower angle on a
 * subject is the repeat this exists to catch.
 *
 * A lookup, so it always exits 0. validate-research-log.mjs is what enforces
 * the "prior:" result. Logic and calibration: scripts/lib/prior-coverage.mjs.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME_PRIOR_AT, buildIndex, closest, closestToPost, ownSources, ref, termCounts } from './lib/prior-coverage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_JSON = path.join(ROOT, 'public', 'blog', 'posts.json');

function parseArgs(argv) {
  const args = { limit: 12, json: false, post: null, subject: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--limit') args.limit = Math.max(1, Number.parseInt(argv[++i], 10) || 12);
    else if (a === '--post') args.post = argv[++i] ?? '';
    else args.subject.push(a);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const subject = args.subject.join(' ').trim();
  if (!subject && !args.post) {
    console.error('usage: node scripts/prior-coverage.mjs "<subject>" | --post <id> [--limit N] [--json]');
    process.exit(2);
  }

  const posts = JSON.parse(await readFile(POSTS_JSON, 'utf8'));
  const index = buildIndex(posts);

  let label;
  let text;
  let rows;
  let linked = [];
  if (args.post) {
    const post = posts.find((p) => p.id === args.post || ref(p.id) === ref(args.post));
    if (!post) {
      console.error(`✗ no post with id ${args.post} in public/blog/posts.json`);
      process.exit(2);
    }
    label = `${ref(post.id)}  ${post.title}`;
    text = `${post.title} ${post.excerpt ?? ''}`;
    rows = closestToPost(index, post, { limit: args.limit });
    linked = ownSources(post.content).filter((id) => ref(id) < ref(post.id));
  } else {
    label = `"${subject}"`;
    text = subject;
    rows = closest(index, subject, { limit: args.limit });
  }
  const terms = termCounts(index, text).slice(0, 8);
  const close = rows.filter((r) => r.score >= NAME_PRIOR_AT);

  if (args.json) {
    console.log(JSON.stringify({ query: label, threshold: NAME_PRIOR_AT, closest: rows, terms, linked }, null, 2));
    return;
  }

  console.log(`prior coverage for ${label}`);
  console.log(`archive: ${posts.length} posts (public/blog/posts.json)\n`);
  if (linked.length) {
    console.log('cites our own earlier posts as a source, which is prior coverage by definition:');
    for (const id of linked) console.log(`  ${ref(id)}  ${posts.find((p) => p.id.startsWith(ref(id)))?.title ?? id}`);
    console.log('');
  }
  if (rows.length) {
    console.log(`closest ${args.post ? 'earlier ' : ''}posts (score, id, date, title):`);
    for (const r of rows) console.log(`  ${r.score.toFixed(2)}  ${ref(r.id)}  ${r.date}  ${r.title}`);
  } else {
    console.log('no post shares a term with this subject.');
  }
  if (terms.length) {
    console.log('\nterms already used in titles or excerpts:');
    for (const t of terms) console.log(`  ${t.term.padEnd(18)} ${String(t.posts).padStart(4)} post(s), newest ${ref(t.newest)}`);
  }

  console.log('');
  if (close.length || linked.length) {
    console.log(`→ ${close.length} post(s) at or above ${NAME_PRIOR_AT.toFixed(2)}${linked.length ? `, ${linked.length} cited as a source` : ''}. The archive covers this subject.`);
    console.log('  Write it only if something changed in the world since the newest one, then log:');
    console.log('    prior: <id> (<date>); changed: <what changed> — <url of the source that shows it>');
    console.log('  A different angle on the same subject is not a change. Otherwise skip it: "duplicate of <id>".');
  } else {
    console.log(`→ nothing at or above ${NAME_PRIOR_AT.toFixed(2)}. Read the rows above anyway: if one is the same subject, name it.`);
    console.log('  Otherwise log: prior: none');
  }
}

main().catch((e) => { console.error('✗ prior-coverage failed:', e.message); process.exit(1); });
