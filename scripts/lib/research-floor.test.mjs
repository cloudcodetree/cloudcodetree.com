import { describe, expect, it } from 'vitest';
import {
  RESEARCH_FLOOR,
  STALE_FLOOR,
  STALE_HOURS,
  belowFloor,
  floorFor,
  hoursSinceNewestItem,
  parseRuns,
  pendingRuns,
  pendingSectionTexts,
  summarizeRun,
} from './research-floor.mjs';

// The shape the routine has written since 2026-12-18: dash bullets, one per
// search, and an empty run. This is the real 2026-12-29 20:05 UTC section.
const EMPTY_NARROW = `## 20:05 UTC

### Searched

- \`Claude Code new feature December 29 2026\` -> [Claude Code changelog](https://code.claude.com/docs/en/changelog) - nothing dated after Dec 16 officially
- \`Model Context Protocol OR Ollama OR vLLM release December 29 2026\` -> [vllm-mcp-server PyPI](https://pypi.org/project/vllm-mcp-server/) - community listings only

### Candidates evaluated

- Claude Code Dec 11-16 changelog items - [changelog](https://code.claude.com/docs/en/changelog) - **skipped**: older than freshness window / minor
- Teachable / Design - **skipped**: no strong fresh resource; holiday lull; design steady (13/12)

### Published

- Nothing this run (0 items today across all runs).
`;

const bullets = (n) => Array.from({ length: n }, (_, i) => `- \`query ${i + 1}\` -> nothing relevant`).join('\n');
const emptyRun = (header, n) => `## ${header}\n\n### Searched\n\n${bullets(n)}\n\n### Candidates evaluated\n\n- Thing - **skipped**: thin\n\n### Published\n\n- Nothing this run.\n`;
const publishingRun = (header, n) => `## ${header}\n\n### Searched\n\n${bullets(n)}\n\n### Candidates evaluated\n\n- Story - [src](https://example.com) - **published** as 2026-12-30-01-a-real-post [news]\n\n### Published\n\n- [News] 2026-12-30-01-a-real-post - what it is\n`;
const run = (text) => summarizeRun(parseRuns(text));

describe('parseRuns', () => {
  it('counts one search per top-level bullet and sees an empty run', () => {
    const [section] = parseRuns(`# Research log 2026-12-29\n\n${EMPTY_NARROW}`);
    expect(section).toEqual({ header: '20:05 UTC', isRun: true, searches: 2, published: 0 });
  });

  it('counts numbered searches and ignores their nested result bullets', () => {
    // The shape used on 2026-12-08: a numbered query with indented results.
    const text = `## 04:02 UTC\n\n### Searched\n\n1. **"first query"**\n   - [A](https://a.example)\n   - [B](https://b.example)\n\n2. **"second query"**\n   - [C](https://c.example)\n\n### Published\n\n- Nothing this run.\n`;
    expect(parseRuns(text)[0].searches).toBe(2);
  });

  it('counts a fetch bullet as research, the same as a search', () => {
    const text = `## 12:03 UTC\n\n### Searched\n\n- \`a query\` -> nothing\n- Fetched [Claude Code changelog](https://code.claude.com/docs/en/changelog) -> 2.1.355\n\n### Published\n\n- Nothing this run.\n`;
    expect(parseRuns(text)[0].searches).toBe(2);
  });

  it('does not mistake "day already has <guid>" for a published post', () => {
    const text = `## 12:03 UTC\n\n### Searched\n\n- \`q\` -> nothing\n\n### Candidates evaluated\n\n- X - **skipped**: duplicate of 2026-12-22-01-opus-5-6-sonnet-5-6\n\n### Published\n\n- Nothing this run (day already has 2026-12-22-01-opus-5-6-sonnet-5-6).\n`;
    expect(parseRuns(text)[0].published).toBe(0);
  });

  it('sees a published post from the candidate verdict or the Published index', () => {
    expect(parseRuns(publishingRun('04:02 UTC', 3))[0].published).toBe(1);
    const indexOnly = `## 04:02 UTC\n\n### Searched\n\n- \`q\` -> x\n\n### Published\n\n- [News] 2026-12-30-01-a-real-post - what it is\n- [Workflow] 2026-12-30-02-another-post - what it is\n`;
    expect(parseRuns(indexOnly)[0].published).toBe(2);
  });

  it('reads the short forms older runs used: "**published as <id>**" and an id with no slug', () => {
    // The real 2026-11-26 shape. Misreading it as empty would block a run that published.
    const text = `## 12:03 UTC\n\n### Searched\n\n- \`q\` -> x\n\n### Candidates evaluated\n\n- **Build your own MCP server** — [Real Python](https://realpython.com/python-mcp/) — **published as 2026-11-26-04** [Tutorial]\n\n### Published\n\n- [Tutorial/Area 5] 2026-11-26-04 — Build your first MCP server\n`;
    expect(parseRuns(text)[0].published).toBe(1);
  });

  it('marks a section with no run subsections as not a run', () => {
    const text = `## 17:05 UTC — post removed (operator)\n\nRemoved 2026-08-18-03 with scripts/remove-post.mjs.\n\n${emptyRun('20:02 UTC', 2)}`;
    expect(parseRuns(text).map((s) => [s.header, s.isRun])).toEqual([
      ['17:05 UTC — post removed (operator)', false],
      ['20:02 UTC', true],
    ]);
  });

  it('returns one entry per "## " section, in file order', () => {
    const text = `# Research log\n\n${emptyRun('04:02 UTC', 2)}\n${publishingRun('12:02 UTC', 7)}\n${emptyRun('20:02 UTC', 6)}`;
    expect(parseRuns(text).map((s) => [s.header, s.searches, s.published])).toEqual([
      ['04:02 UTC', 2, 0],
      ['12:02 UTC', 7, 1],
      ['20:02 UTC', 6, 0],
    ]);
  });
});

describe('pendingRuns', () => {
  const committed = `# Research log\n\n${emptyRun('04:02 UTC', 2)}`;

  it('is only the sections this run added on top of the committed file', () => {
    const current = `${committed}\n${emptyRun('12:02 UTC', 3)}`;
    expect(pendingRuns(current, committed).map((s) => s.header)).toEqual(['12:02 UTC']);
  });

  it('is every section when the log file is new today', () => {
    expect(pendingRuns(committed, '').map((s) => s.header)).toEqual(['04:02 UTC']);
  });

  it('is empty when nothing was added, so committed history never fails a build', () => {
    expect(pendingRuns(committed, committed)).toEqual([]);
  });
});

describe('pendingSectionTexts', () => {
  const committed = `# Research log\n\n${emptyRun('04:02 UTC', 2)}`;
  const current = `${committed}\n${emptyRun('12:02 UTC', 3)}`;

  it('is the raw text of the same sections pendingRuns returns', () => {
    const pending = pendingSectionTexts(current, committed);
    expect(pending.map((s) => s.header)).toEqual(pendingRuns(current, committed).map((s) => s.header));
    expect(pending[0].text).toContain('### Searched');
    expect(pending[0].text).not.toContain('04:02 UTC');
  });

  it('is empty when nothing was added', () => {
    expect(pendingSectionTexts(committed, committed)).toEqual([]);
  });
});

describe('belowFloor', () => {
  it('rejects an empty run that searched less than the floor', () => {
    expect(belowFloor(run(emptyRun('20:02 UTC', RESEARCH_FLOOR - 1)))).toBe(true);
  });

  it('accepts an empty run that met the floor: exiting empty stays a valid outcome', () => {
    expect(belowFloor(run(emptyRun('20:02 UTC', RESEARCH_FLOOR)))).toBe(false);
  });

  it('never applies to a run that published, however few searches it logged', () => {
    expect(belowFloor(run(publishingRun('04:02 UTC', 1)))).toBe(false);
  });

  it('rejects the real 2026-12-29 20:05 UTC run', () => {
    const summary = run(EMPTY_NARROW);
    expect(summary).toEqual({ headers: ['20:05 UTC'], isRun: true, searches: 2, published: 0 });
    expect(belowFloor(summary)).toBe(true);
  });

  it('adds up a run that wrote its research and a separate summary section', () => {
    // The real 2026-12-03 shape: "## 04:03 UTC" then "## 04:18 UTC — Run complete".
    const text = `${publishingRun('04:03 UTC', 2)}\n## 04:18 UTC — Run complete\n\n### Published\n\n- Nothing further.\n`;
    const summary = run(text);
    expect(summary.published).toBe(1);
    expect(belowFloor(summary)).toBe(false);
  });

  it('leaves an operator note alone: it is not a run', () => {
    expect(belowFloor(run('## 17:05 UTC — post removed (operator)\n\nRemoved one post.\n'))).toBe(false);
  });

  it('still catches a run that drops its Searched section to dodge the count', () => {
    const text = `## 20:02 UTC\n\n### Candidates evaluated\n\n- Thing - **skipped**: thin\n\n### Published\n\n- Nothing this run.\n`;
    expect(belowFloor(run(text))).toBe(true);
  });
});

describe('floorFor', () => {
  it('is the normal floor while the feed is fresh or its age is unknown', () => {
    expect(floorFor(0)).toBe(RESEARCH_FLOOR);
    expect(floorFor(STALE_HOURS)).toBe(RESEARCH_FLOOR);
    expect(floorFor(null)).toBe(RESEARCH_FLOOR);
  });

  it('rises once the blog has gone more than a day without a post', () => {
    expect(floorFor(STALE_HOURS + 1)).toBe(STALE_FLOOR);
    expect(STALE_FLOOR).toBeGreaterThan(RESEARCH_FLOOR);
  });

  it('holds an empty run during a gap to the higher floor', () => {
    const summary = run(emptyRun('04:02 UTC', RESEARCH_FLOOR));
    expect(belowFloor(summary, floorFor(2))).toBe(false);
    expect(belowFloor(summary, floorFor(184))).toBe(true);
    expect(belowFloor(run(emptyRun('04:02 UTC', STALE_FLOOR)), floorFor(184))).toBe(false);
  });
});

describe('hoursSinceNewestItem', () => {
  const feed = (...dates) => `<rss><channel>${dates.map((d) => `<item><pubDate>${d}</pubDate></item>`).join('')}</channel></rss>`;

  it('measures from the newest pubDate, wherever it sits in the file', () => {
    const xml = feed('Mon, 21 Dec 2026 20:03:00 +0000', 'Tue, 22 Dec 2026 04:03:00 +0000');
    const now = Date.parse('2026-12-29T20:03:00Z');
    expect(hoursSinceNewestItem(xml, now)).toBe(184);
    expect(hoursSinceNewestItem(xml, now)).toBeGreaterThan(STALE_HOURS);
  });

  it('is null when the feed has no dated item', () => {
    expect(hoursSinceNewestItem('<rss><channel></channel></rss>', Date.now())).toBeNull();
  });
});
