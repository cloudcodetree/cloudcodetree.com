/**
 * prior-coverage.mjs — has the blog already covered this subject?
 *
 * Why this exists. The routine dedups against content/feed.xml, a rolling
 * ~15-day window, and was only asked to search the archive for anything older.
 * Nothing made it do so and nothing checked. By 2026-12-17 the archive held 25
 * posts on git worktrees. The run that day compared its candidate with one of
 * them, called the result a "different angle" and published the 26th, sourced
 * from our own earlier post. The "your Postgres is already a vector database"
 * intro ran nine times the same way.
 *
 * Two jobs:
 *   1. Search. `closest()` ranks the whole archive against a subject, so a run
 *      sees every earlier post without loading posts.json into context.
 *   2. Check. `checkPriorClaims()` holds each post a run publishes to a
 *      "prior:" result in its research log, and rejects "prior: none" when the
 *      archive plainly says otherwise. Our own posts are never a source.
 *
 * The measure is TF-IDF cosine over title + excerpt. Those two fields state a
 * post's subject. Bodies share too much boilerplate to separate subjects.
 *
 * Pure functions, shared by scripts/prior-coverage.mjs,
 * scripts/validate-research-log.mjs and the tests.
 */

/**
 * Similarity at which "prior: none" stops being believable.
 *
 * Calibrated on the archive (1,541 posts, 2026-12-29). A third of all posts
 * have an earlier post at or above 0.30, and in a sample of those nearly every
 * pair was the same technique or the same story. Below 0.25 the pairs are
 * mostly different subjects that share vocabulary. A false alarm costs a run
 * one log line, so the threshold leans low.
 */
export const NAME_PRIOR_AT = 0.3;

/**
 * A term in more than this share of posts says nothing about a subject
 * ("claude", "agent", "model"). The floor keeps a small archive from calling
 * every term common.
 */
const COMMON_TERM_SHARE = 0.15;
const COMMON_TERM_FLOOR = 20;

const STOP = new Set(
  ('a about after all already also an and any are as at be been before but by can do does each every for from get gets ' +
    'has have here how if in into is it its just more most new no not now of on one only or our out over so still than ' +
    'that the their them then there these they this those three to two up use used uses using via was what when which ' +
    'while who why will with without you your yours').split(' '),
);

// Run date + item number: the part of an id every log format carries.
const POST_REF = /\b\d{4}-\d{2}-\d{2}-\d{2}\b/;
const POST_REFS = /\b\d{4}-\d{2}-\d{2}-\d{2}\b/g;
const TOP_LEVEL_ITEM = /^(?:[-*]|\d+\.)\s+\S/;
const SAYS_NOTHING = /^(?:[-*]|\d+\.)\s+\W*(?:nothing|none|no\s+(?:new\s+)?(?:items?|posts?)|0\s+(?:items?|posts?))\b/i;
const OWN_ARTICLE = /cloudcodetree\.com\/ai-news\/(\d{4}-\d{2}-\d{2}-\d{2}[a-z0-9-]*)/gi;
const SOURCES_LINE = /^[\s>*_#-]*sources?\b/i;
const OWN_SITE = /^https?:\/\/(?:[a-z0-9-]+\.)*cloudcodetree\.com(?:[/:?#]|$)/i;

/** The `YYYY-MM-DD-NN` prefix of a post id, or '' when it has none. Sorts oldest first. */
export const ref = (id) => (String(id ?? '').match(/^\d{4}-\d{2}-\d{2}-\d{2}/) ?? [''])[0];

/** The words of a text that carry its subject: lowercased, no stopwords, no bare numbers, plurals folded. */
export function tokens(text) {
  return (String(text ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => t.length > 1 && !/^\d+$/.test(t) && !STOP.has(t))
    .map((t) => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

// The title states the subject most directly, so it counts twice.
const subjectText = (post) => `${post.title ?? ''} ${post.title ?? ''} ${post.excerpt ?? ''}`;

function cosine(a, b) {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let sum = 0;
  for (const [term, weight] of small) {
    const other = large.get(term);
    if (other) sum += weight * other;
  }
  return sum;
}

/** Index an archive (the parsed posts.json array) for `closest()` and friends. */
export function buildIndex(posts) {
  const docs = posts.map((p) => tokens(subjectText(p)));
  const sets = docs.map((d) => new Set(d));
  const df = new Map();
  for (const set of sets) for (const t of set) df.set(t, (df.get(t) ?? 0) + 1);
  const n = posts.length;
  // Smoothed, so a term the archive has never used gets the highest weight
  // instead of dividing by zero. That keeps a new subject scoring low.
  const idf = (t) => Math.log((n + 1) / ((df.get(t) ?? 0) + 0.5));
  const vector = (toks) => {
    const weights = new Map();
    for (const t of toks) weights.set(t, (weights.get(t) ?? 0) + 1);
    let norm = 0;
    for (const [t, count] of weights) {
      const w = (1 + Math.log(count)) * idf(t);
      weights.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of weights) weights.set(t, w / norm);
    return weights;
  };
  return { posts, n, df, sets, vector, vectors: docs.map(vector) };
}

/**
 * The archived posts closest to a subject, best first:
 * `{ id, date, title, score }`. `before` (a `YYYY-MM-DD-NN` ref) keeps only
 * posts older than it.
 */
export function closest(index, text, { before = null, limit = 10 } = {}) {
  const query = index.vector(tokens(text));
  const rows = [];
  index.posts.forEach((p, i) => {
    if (before && !(ref(p.id) < before)) return;
    const score = cosine(query, index.vectors[i]);
    if (score > 0) rows.push({ id: p.id, date: p.date, title: p.title, score });
  });
  return rows.sort((a, b) => b.score - a.score || (a.id < b.id ? 1 : -1)).slice(0, limit);
}

/** The EARLIER posts closest to a post that is already in the archive. */
export function closestToPost(index, post, { limit = 10 } = {}) {
  return closest(index, subjectText(post), { before: ref(post.id), limit });
}

/**
 * How many posts already carry each term of a subject in a title or excerpt,
 * rarest term first: `{ term, posts, newest }`. Terms the archive never used,
 * and terms too common to mean anything, are left out.
 */
export function termCounts(index, text) {
  const rows = [];
  for (const term of new Set(tokens(text))) {
    const count = index.df.get(term) ?? 0;
    if (count === 0 || count > Math.max(COMMON_TERM_FLOOR, index.n * COMMON_TERM_SHARE)) continue;
    let newest = '';
    index.sets.forEach((set, i) => {
      if (set.has(term) && ref(index.posts[i].id) > ref(newest)) newest = index.posts[i].id;
    });
    rows.push({ term, posts: count, newest });
  }
  return rows.sort((a, b) => a.posts - b.posts || (a.term < b.term ? -1 : 1));
}

/**
 * Ids of the blog's own articles that a post cites on its "Sources:" line, in
 * order, no repeats.
 *
 * Only the Sources line counts. A link in the body ("the DPO post from Dec 13
 * covers the paired format") is a cross-reference to a different subject and
 * is fine. A post that lists one of ours as a source was written from it.
 */
export function ownSources(markdown) {
  const cited = String(markdown ?? '').split('\n').filter((line) => SOURCES_LINE.test(line)).join('\n');
  return [...new Set([...cited.matchAll(OWN_ARTICLE)].map((m) => m[1].toLowerCase()))];
}

/** Top-level list items of a log section, each joined with the lines that continue it. */
function bullets(sectionText) {
  const items = [];
  let open = false;
  for (const line of String(sectionText ?? '').split('\n')) {
    if (TOP_LEVEL_ITEM.test(line)) {
      items.push(line);
      open = true;
    } else if (open && /^\s+\S/.test(line)) {
      items[items.length - 1] += `\n${line}`;
    } else {
      open = false;
    }
  }
  return items;
}

/** The text under one "### <name>" heading of a section, or '' when it has none. */
function subsection(sectionText, name) {
  const parts = String(sectionText ?? '').split(new RegExp(`^###\\s+${name}\\b.*$`, 'mi'));
  return parts.length < 2 ? '' : parts[1].split(/^#{2,3}\s/m)[0];
}

/**
 * Refs of the posts one run section says it published, oldest first. Read from
 * the candidate verdicts ("**published** as <id>") and the Published index.
 */
export function publishedRefs(sectionText) {
  const found = new Set();
  for (const item of bullets(subsection(sectionText, 'Candidates'))) {
    const verdict = item.search(/\*\*published\b/i);
    if (verdict === -1) continue;
    const named = item.slice(verdict).match(POST_REF);
    if (named) found.add(named[0]);
  }
  for (const item of bullets(subsection(sectionText, 'Published'))) {
    if (SAYS_NOTHING.test(item)) continue;
    const named = item.match(POST_REF);
    if (named) found.add(named[0]);
  }
  return [...found].sort();
}

/**
 * The prior-coverage results logged in a section, keyed by the ref of the post
 * each one is about: `{ line, none, ids, changed, externalUrls }`.
 *
 * A result belongs to the post named BEFORE "prior:" on its bullet. The ids
 * after it are the earlier posts being cited.
 */
export function priorClaims(sectionText) {
  const claims = new Map();
  for (const item of bullets(sectionText)) {
    const at = item.search(/\bprior:/i);
    if (at === -1) continue;
    const about = item.slice(0, at).match(POST_REFS) ?? [];
    if (!about.length) continue;
    const [priorPart, ...rest] = item.slice(at + 'prior:'.length).split(/\bchanged:/i);
    const changed = rest.join('changed:').replace(/\s+/g, ' ').trim();
    const urls = changed.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
    const claim = {
      line: item.replace(/\s+/g, ' ').trim(),
      none: /^\s*none\b/i.test(priorPart),
      ids: priorPart.match(POST_REFS) ?? [],
      changed,
      externalUrls: urls.map((u) => u.replace(/[.,;]+$/, '')).filter((u) => !OWN_SITE.test(u)),
    };
    for (const r of about) claims.set(r, claim);
  }
  return claims;
}

const show = (row) => `      ${row.score.toFixed(2)}  ${ref(row.id)}  ${row.title}`;
const FORMAT = [
  '    Log one of these on the candidate line of that post, then re-run this script:',
  '      prior: none',
  '      prior: <id> (<date>); changed: <what changed in the world since that post> — <url of the source that shows it>',
];

/**
 * Check the prior-coverage results of one run section against the archive.
 * Returns error lines, empty when every published post is accounted for.
 *
 * Every post the section publishes needs a "prior:" result. "prior: none" fails
 * when the post cites one of our own articles as a source or sits within
 * NAME_PRIOR_AT of an earlier post. A named prior must exist, be older, and come with a
 * "changed:" line that cites a source outside this blog.
 */
export function checkPriorClaims({ sectionText, posts, index }) {
  const errors = [];
  const claims = priorClaims(sectionText);
  const find = (r) => posts.find((p) => ref(p.id) === r);

  for (const r of publishedRefs(sectionText)) {
    const post = find(r);
    if (!post) continue; // not in posts.json: the missing-post guard reports it
    const near = closestToPost(index, post, { limit: 5 }).filter((row) => row.score >= NAME_PRIOR_AT);
    const cited = ownSources(post.content).map(ref).filter((l) => l && l < r && find(l));
    const evidence = [
      ...cited.map((l) => `      its Sources line cites our own ${l}  ${find(l).title}`),
      ...near.map(show),
    ];
    const claim = claims.get(r);

    if (!claim) {
      errors.push(
        `✗ prior coverage: ${r} was published with no "prior:" result in the research log.`,
        `    ${post.title}`,
        ...(evidence.length ? ['    Closest earlier posts in the archive:', ...evidence] : ['    The archive has no close earlier post.']),
        ...FORMAT,
      );
      continue;
    }
    if (claim.none) {
      if (!evidence.length) continue;
      errors.push(
        `✗ prior coverage: ${r} says "prior: none", and the archive disagrees.`,
        `    ${post.title}`,
        ...evidence,
        '    Name the closest one and say what changed since it ran. A different angle on a subject',
        '    we already covered is not a change. If nothing changed, take the post out of the feed.',
        ...FORMAT,
      );
      continue;
    }

    const problems = [];
    if (!claim.ids.length) problems.push('it names no earlier post (use "prior: none" or "prior: <id> …")');
    for (const id of claim.ids) {
      if (!find(id)) problems.push(`${id} is not in the archive`);
      else if (!(id < r)) problems.push(`${id} is not older than ${r}`);
    }
    if (!claim.changed) problems.push('it does not say what changed ("changed: …")');
    else if (!claim.externalUrls.length) problems.push('"changed:" cites no source outside this blog');
    if (problems.length) {
      errors.push(
        `✗ prior coverage: the "prior:" result for ${r} is incomplete: ${problems.join('; ')}.`,
        `    logged: ${claim.line}`,
        ...FORMAT,
      );
    }
  }
  return errors;
}
