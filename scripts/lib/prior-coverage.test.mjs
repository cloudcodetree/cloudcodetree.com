import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  NAME_PRIOR_AT,
  buildIndex,
  checkPriorClaims,
  closest,
  closestToPost,
  ownSources,
  priorClaims,
  publishedRefs,
  ref,
  termCounts,
  tokens,
} from './prior-coverage.mjs';

const post = (id, title, excerpt, content = '') => ({
  id,
  title,
  excerpt,
  content,
  date: `${id.slice(5, 10)}-${id.slice(0, 4)}`,
});

// Real titles and excerpts from the archive, newest first like posts.json.
const WORKTREE_GOTCHAS = post(
  '2026-12-17-07-parallel-worktree-shared-resources-npm-cache-env-database',
  'Your Parallel Claude Code Agents Each Get Their Own Git Branch — They Still Share Your npm Cache, .env, and Any Database They Touch',
  'Worktree isolation separates the working tree and git history but leaves package caches, environment files, and databases shared — here are the patterns that prevent conflict.',
  'The [December 14 post](https://cloudcodetree.com/ai-news/2026-12-14-08-claude-code-background-agents-worktree-isolation) covered how Claude Code moves background agents into separate git worktrees.\n\n**Sources:** [Claude Code background agents — Dec 14 post](https://cloudcodetree.com/ai-news/2026-12-14-08-claude-code-background-agents-worktree-isolation) · [git-worktree docs — git-scm.com](https://git-scm.com/docs/git-worktree)',
);
const KTO = post(
  '2026-12-17-08-kto-binary-preference-labels-trl-trainer-dpo-no-pairs',
  'Your Preference Data Is Thumbs Up/Down From Users — DPO Requires Paired Examples But KTO Trains on Binary Labels Directly',
  "TRL's KTOTrainer learns from individual (prompt, completion, True/False) triples — no pairing needed, easier to collect than DPO's chosen/rejected pairs.",
  'The [DPO post from Dec 13](https://cloudcodetree.com/ai-news/2026-12-12-05-subagent-isolation-worktree-frontmatter-git-branch-per-run) requires paired examples.\n\n**Sources:** [KTOTrainer docs](https://huggingface.co/docs/trl/main/en/kto_trainer)',
);
const WORKTREE_BACKGROUND = post(
  '2026-12-14-08-claude-code-background-agents-worktree-isolation',
  'Your Background Claude Code Agents Share a Working Directory by Default — Enable Worktree Isolation and Each Gets Its Own Branch',
  'Claude Code v2.1.198+ automatically isolates each background session in its own git worktree under .claude/worktrees/ — parallel agents work on separate branches.',
);
const WORKTREE_FRONTMATTER = post(
  '2026-12-12-05-subagent-isolation-worktree-frontmatter-git-branch-per-run',
  'Your Parallel Subagents Race to Modify the Same Files — Add `isolation: worktree` to the Agent Definition File and Each Run Gets Its Own Branch',
  'Add `isolation: worktree` to your .claude/agents/<name>.md frontmatter and Claude Code creates a temporary git branch and working tree per subagent run.',
);
const PGVECTOR_OCT = post(
  '2026-10-12-04-pgvector-supabase-vecs-python-vector-store',
  'Your Postgres Database Is Already a Vector Store — Enable pgvector and You Are One CREATE INDEX Away from Semantic Search',
  "pgvector adds a vector column type and cosine similarity operators to Postgres. Supabase's vecs Python client manages collections and queries them in four lines.",
);
const PGVECTOR_SEP = post(
  '2026-09-03-07-pgvector-postgres-vector-search-rag-foundations',
  "You're Already on Postgres — Add Vector Search in Five SQL Lines With pgvector",
  'pgvector adds a vector column type and similarity search operators to PostgreSQL — add vector search to your existing database with one extension, no new infra.',
);
const MEM0 = post(
  '2026-08-28-04-mem0-persistent-agent-memory',
  'Your Agent Forgets Everything Between Sessions — mem0 Adds Persistent Memory in 10 Lines',
  'mem0 adds a persistent memory layer to any LLM agent — store, retrieve, and update facts about users and tasks across sessions.',
);
const PGVECTOR_JUL = post(
  '2026-07-27-07-pgvector-postgresql-vector-search',
  'Your Postgres Is Already a Vector Database: A pgvector Quickstart',
  'pgvector adds a vector column type and cosine similarity operator to any PostgreSQL instance -- store embeddings where your other data already lives, no separate vector DB required.',
);
const WORKTREE_WORKFLOW = post(
  '2026-07-16-03-worktree-isolation-parallel-agents-claude-code',
  'No More Git Conflicts: Worktree Isolation for Parallel Claude Code Agents',
  "Set isolation: 'worktree' on any agent() call in a Claude Code Workflow to give each subagent its own git checkout — 50 parallel file-writing agents, zero branch conflicts.",
);
const DEPLOYCO = post(
  '2026-05-29-14-openai-launches-4b-enterprise-consulting-subsidi',
  'OpenAI Launches $4B Enterprise Consulting Subsidiary (DeployCo)',
  'OpenAI launched the OpenAI Deployment Company with $4B+ from TPG, Goldman Sachs, McKinsey, Bain Capital, and Capgemini as co-investors.',
);

const ARCHIVE = [
  WORKTREE_GOTCHAS, KTO, WORKTREE_BACKGROUND, WORKTREE_FRONTMATTER, PGVECTOR_OCT,
  PGVECTOR_SEP, MEM0, PGVECTOR_JUL, WORKTREE_WORKFLOW, DEPLOYCO,
];
const index = buildIndex(ARCHIVE);
const refs = (rows) => rows.map((r) => ref(r.id));

describe('tokens', () => {
  it('keeps the words that carry the subject', () => {
    expect(tokens('Your Parallel Agents each get 3 Worktrees')).toEqual(['parallel', 'agent', 'worktree']);
  });

  it('folds a plural into its singular so "worktrees" finds "worktree"', () => {
    expect(tokens('worktrees')).toEqual(tokens('worktree'));
  });

  it('splits code-ish names on punctuation', () => {
    expect(tokens('`isolation: worktree` in CLAUDE.md')).toEqual(['isolation', 'worktree', 'claude', 'md']);
  });
});

describe('closest', () => {
  it('ranks the posts on the subject above everything else', () => {
    const top = closest(index, 'pgvector postgres vector search', { limit: 3 });
    expect(refs(top).sort()).toEqual(['2026-07-27-07', '2026-09-03-07', '2026-10-12-04']);
  });

  it('returns nothing close for a subject the archive never covered', () => {
    const top = closest(index, 'Gaussian splatting for 3D scene capture');
    expect(top.every((r) => r.score < NAME_PRIOR_AT)).toBe(true);
  });

  it('reports the date and title a run needs to name the prior post', () => {
    const [first] = closest(index, 'mem0 persistent memory for agents');
    expect(first).toMatchObject({ id: MEM0.id, date: '08-28-2026', title: MEM0.title });
    expect(first.score).toBeGreaterThan(NAME_PRIOR_AT);
  });
});

describe('closestToPost', () => {
  it('compares a post only with posts older than it', () => {
    const rows = closestToPost(index, WORKTREE_BACKGROUND, { limit: 20 });
    expect(refs(rows)).not.toContain('2026-12-14-08');
    expect(refs(rows)).not.toContain('2026-12-17-07');
    expect(refs(rows)).toContain('2026-12-12-05');
  });

  it('finds the rewrite of an intro the blog already ran', () => {
    const [first] = closestToPost(index, PGVECTOR_OCT);
    expect(/pgvector/i.test(first.title)).toBe(true);
    expect(first.score).toBeGreaterThanOrEqual(NAME_PRIOR_AT);
  });

  it('has nothing to compare the oldest post with', () => {
    expect(closestToPost(index, DEPLOYCO)).toEqual([]);
  });
});

describe('termCounts', () => {
  it('counts how many posts already carry each term in a title or excerpt', () => {
    const rows = termCounts(index, 'worktree isolation with pgvector');
    const worktree = rows.find((r) => r.term === 'worktree');
    expect(worktree).toMatchObject({ posts: 4, newest: WORKTREE_GOTCHAS.id });
    expect(rows.find((r) => r.term === 'pgvector').posts).toBe(3);
  });

  it('leaves out terms the archive has never used', () => {
    expect(termCounts(index, 'gaussian splatting')).toEqual([]);
  });
});

describe('ownSources', () => {
  it("lists the blog's own articles a post cites as a source", () => {
    expect(ownSources(WORKTREE_GOTCHAS.content)).toEqual(['2026-12-14-08-claude-code-background-agents-worktree-isolation']);
  });

  it('does not count a cross-reference in the body', () => {
    expect(ownSources(KTO.content)).toEqual([]);
  });

  it('ignores every other site and repeats', () => {
    const md = 'Sources: [a](https://git-scm.com/docs/git-worktree) [b](https://cloudcodetree.com/ai-news/2026-12-14-08-x/) [c](https://cloudcodetree.com/ai-news/2026-12-14-08-x)';
    expect(ownSources(md)).toEqual(['2026-12-14-08-x']);
  });
});

const section = (candidates, published) =>
  ['20:02 UTC', '', '### Searched', '', '- `query` → nothing', '', '### Candidates evaluated', '', ...candidates, '', '### Published', '', ...published, ''].join('\n');

describe('publishedRefs', () => {
  it('reads the posts a run says it published', () => {
    const text = section(
      [
        '- KTO — [docs](https://huggingface.co/docs/trl) — **published** as 2026-12-17-08 [Tutorial]',
        '- Skydive — [post](https://openai.com/index/meet-skydive/) — **skipped**: duplicate of 2026-12-14-02',
      ],
      ['- [Workflow] 2026-12-17-07 — worktree gotchas', '- [Tutorial] 2026-12-17-08 — KTO'],
    );
    expect(publishedRefs(text)).toEqual(['2026-12-17-07', '2026-12-17-08']);
  });

  it('does not count an empty run that names an earlier post', () => {
    expect(publishedRefs(section([], ['- Nothing this run (day already has 2026-12-29-01).']))).toEqual([]);
  });
});

describe('priorClaims', () => {
  it('reads "prior: none"', () => {
    const claims = priorClaims('- KTO — [docs](https://x.dev) — **published** as 2026-12-17-08 [Tutorial] — prior: none');
    expect(claims.get('2026-12-17-08')).toMatchObject({ none: true, ids: [] });
  });

  it('reads the prior post, what changed and the source of the change', () => {
    const claims = priorClaims(
      '- Worktrees — [docs](https://x.dev) — **published** as 2026-12-17-07 [Workflow] — prior: 2026-12-14-08 (2026-12-14); changed: v2.1.360 isolates the pnpm store per worktree — https://code.claude.com/docs/en/changelog',
    );
    expect(claims.get('2026-12-17-07')).toMatchObject({
      none: false,
      ids: ['2026-12-14-08'],
      externalUrls: ['https://code.claude.com/docs/en/changelog'],
    });
    expect(claims.get('2026-12-17-07').changed).toMatch(/^v2\.1\.360 isolates/);
  });

  it('gives the claim to the post named before "prior:", not the one cited after it', () => {
    const claims = priorClaims('- [Workflow] 2026-12-17-07 — gotchas — prior: 2026-12-14-08 (2026-12-14); changed: x — https://x.dev');
    expect([...claims.keys()]).toEqual(['2026-12-17-07']);
  });

  it('reads a claim that wraps onto the next line', () => {
    const claims = priorClaims('- Worktrees — **published** as 2026-12-17-07 [Workflow]\n  prior: none\n- Other — **skipped**: thin');
    expect(claims.get('2026-12-17-07').none).toBe(true);
  });
});

describe('checkPriorClaims', () => {
  const check = (candidates, published) => checkPriorClaims({ sectionText: section(candidates, published), posts: ARCHIVE, index });

  it('passes a new subject logged as "prior: none", even when its body links to another post of ours', () => {
    const errors = check(['- KTO — [docs](https://x.dev) — **published** as 2026-12-17-08 [Tutorial] — prior: none'], ['- [Tutorial] 2026-12-17-08 — KTO']);
    expect(errors).toEqual([]);
  });

  it('fails a published post with no prior-coverage result, and names the closest posts', () => {
    const errors = check(['- Worktrees — [docs](https://x.dev) — **published** as 2026-12-17-07 [Workflow]'], ['- [Workflow] 2026-12-17-07 — gotchas']);
    expect(errors.join('\n')).toMatch(/2026-12-17-07.*no "prior:" result/);
    expect(errors.join('\n')).toMatch(/2026-12-14-08/);
  });

  it('fails "prior: none" when the post cites our own earlier article as a source', () => {
    const errors = check(['- Worktrees — [docs](https://x.dev) — **published** as 2026-12-17-07 [Workflow] — prior: none'], ['- [Workflow] 2026-12-17-07 — gotchas']);
    expect(errors.join('\n')).toMatch(/says "prior: none"/);
    expect(errors.join('\n')).toMatch(/cites our own 2026-12-14-08/);
  });

  it('fails "prior: none" when the archive holds a close earlier post', () => {
    const errors = check(['- pgvector — [docs](https://x.dev) — **published** as 2026-10-12-04 [Tutorial] — prior: none'], ['- [Tutorial] 2026-10-12-04 — pgvector']);
    expect(errors.join('\n')).toMatch(/says "prior: none"/);
    expect(errors.join('\n')).toMatch(/2026-0[79]-\d\d-\d\d/);
  });

  it('passes a repeat that names the prior post, the change and its source', () => {
    const errors = check(
      ['- pgvector 0.9 — [release](https://github.com/pgvector/pgvector/releases) — **published** as 2026-10-12-04 [News] — prior: 2026-09-03-07 (2026-09-03); changed: 0.9 ships sparse HNSW — https://github.com/pgvector/pgvector/releases/tag/v0.9.0'],
      ['- [News] 2026-10-12-04 — pgvector 0.9'],
    );
    expect(errors).toEqual([]);
  });

  it('fails a named prior with no "changed:" line', () => {
    const errors = check(['- pgvector — **published** as 2026-10-12-04 [Tutorial] — prior: 2026-09-03-07 (2026-09-03)'], ['- [Tutorial] 2026-10-12-04 — pgvector']);
    expect(errors.join('\n')).toMatch(/does not say what changed/);
  });

  it('fails a change whose only source is our own blog', () => {
    const errors = check(
      ['- Worktrees — **published** as 2026-12-17-07 [Workflow] — prior: 2026-12-14-08 (2026-12-14); changed: fills in what that post missed — https://cloudcodetree.com/ai-news/2026-12-14-08-claude-code-background-agents-worktree-isolation'],
      ['- [Workflow] 2026-12-17-07 — gotchas'],
    );
    expect(errors.join('\n')).toMatch(/no source outside this blog/);
  });

  it('fails a prior post that is not in the archive or is not older', () => {
    const missing = check(['- pgvector — **published** as 2026-10-12-04 [News] — prior: 2026-01-01-01 (2026-01-01); changed: x — https://x.dev'], ['- [News] 2026-10-12-04 — pgvector']);
    expect(missing.join('\n')).toMatch(/2026-01-01-01 is not in the archive/);
    const newer = check(['- pgvector — **published** as 2026-10-12-04 [News] — prior: 2026-12-14-08 (2026-12-14); changed: x — https://x.dev'], ['- [News] 2026-10-12-04 — pgvector']);
    expect(newer.join('\n')).toMatch(/2026-12-14-08 is not older/);
  });

  it('asks nothing of a run that published nothing', () => {
    expect(check(['- Skydive — [post](https://openai.com) — **skipped**: 3 days old'], ['- Nothing this run.'])).toEqual([]);
  });

  it('leaves a post that is missing from the archive to the missing-post guard', () => {
    expect(check(['- X — **published** as 2026-12-30-01 [News]'], ['- [News] 2026-12-30-01 — x'])).toEqual([]);
  });
});

// The repeats that prompted this guard, checked against the real archive.
const ARCHIVE_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/blog/posts.json');
describe.runIf(existsSync(ARCHIVE_FILE))('the real archive', () => {
  const posts = existsSync(ARCHIVE_FILE) ? JSON.parse(readFileSync(ARCHIVE_FILE, 'utf8')) : [];
  const real = buildIndex(posts);
  const byRef = (r) => posts.find((p) => p.id.startsWith(r));

  it('does not let 2026-12-17-07 (the 26th worktree post) pass as "prior: none"', () => {
    const flagged = byRef('2026-12-17-07');
    const near = closestToPost(real, flagged).filter((r) => r.score >= NAME_PRIOR_AT);
    expect(near.length).toBeGreaterThan(0);
    expect(ownSources(flagged.content).map(ref)).toContain('2026-12-14-08');
    expect(termCounts(real, 'worktree')[0].posts).toBeGreaterThanOrEqual(20);
  });

  it('returns every pgvector intro for the subject "pgvector"', () => {
    const found = refs(closest(real, 'pgvector postgres vector database', { limit: 15 }));
    for (const intro of ['2026-07-27-07', '2026-08-09-04', '2026-09-03-07', '2026-09-24-05', '2026-10-12-04']) {
      expect(found).toContain(intro);
    }
  });

  it('flags each later pgvector intro as a repeat of an earlier one', () => {
    for (const intro of ['2026-08-09-04', '2026-09-03-07', '2026-09-24-05', '2026-10-12-04']) {
      const [first] = closestToPost(real, byRef(intro));
      expect(first.score, intro).toBeGreaterThanOrEqual(NAME_PRIOR_AT);
    }
  });
});
