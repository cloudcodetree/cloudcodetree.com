/**
 * research-floor.mjs — how much research a run owes before it may exit empty.
 *
 * Why this exists. On 2026-12-18 the publishing routine's model changed. Its
 * runs went from about ten searches to two or three, all of them the same dated
 * news queries, and from 2026-12-22 every run exited with "nothing this run".
 * The contract allowed that: "exiting without writing is a valid outcome" had no
 * precondition, and nothing measured how wide a run had looked. The blog went
 * seven days without a post while every check stayed green.
 *
 * The floor puts a number on "looked properly". It gates an EMPTY run only. A
 * run that publishes is never held to it, and a run that meets it may still
 * exit empty. It is a floor under research, never a quota on posts.
 *
 * Pure functions, shared by validate-research-log.mjs and its tests.
 */

/**
 * Searches or first-party fetches an empty run must log. One per source group
 * in the contract. Six until 2026-12-29, when the industry, hardware, research
 * and every-role groups were added.
 */
export const RESEARCH_FLOOR = 10;

/** Past this many hours without a post the feed counts as stale, and the floor rises. */
export const STALE_HOURS = 24;

/**
 * The floor while the feed is stale. A gap is evidence that the net has been too
 * narrow, so the longer the blog has been silent the more an empty run must show.
 */
export const STALE_FLOOR = 12;

// Run date + item number, the part of a guid every log format carries. Some
// runs log the full `YYYY-MM-DD-NN-slug`, others only `YYYY-MM-DD-NN`.
const POST_REF = /\b\d{4}-\d{2}-\d{2}-\d{2}\b/;
// A list item at column 0: "- x", "* x" or "1. x". Indented result bullets are not searches.
const TOP_LEVEL_ITEM = /^(?:[-*]|\d+\.)\s+\S/;
// "Nothing this run (day already has <guid>)" names a post without publishing one.
const SAYS_NOTHING = /^(?:[-*]|\d+\.)\s+\W*(?:nothing|none|no\s+(?:new\s+)?(?:items?|posts?)|0\s+(?:items?|posts?))\b/i;
const RUN_PARTS = ['Searched', 'Candidates', 'Published'];

/** Lines of one "### <name>" subsection of a section, or null when it has none. */
function subsection(section, name) {
  const parts = section.split(new RegExp(`^###\\s+${name}\\b.*$`, 'mi'));
  if (parts.length < 2) return null;
  return parts[1].split(/^#{2,3}\s/m)[0].split('\n');
}

/**
 * Every "## <header>" section of a research log, in file order:
 * `{ header, isRun, searches, published }`.
 *
 * `isRun` is false for a section with none of the three run subsections: an
 * operator's note about a removed post, a "Run complete" summary, a table of
 * curriculum counts. Those are not research and are never held to the floor.
 */
export function parseRuns(text) {
  return String(text ?? '')
    .split(/^##\s+(?!#)/m)
    .slice(1)
    .map((section) => {
      const header = section.split('\n')[0].trim();
      const [searched, candidates, index] = RUN_PARTS.map((name) => subsection(section, name));
      const searches = (searched ?? []).filter((l) => TOP_LEVEL_ITEM.test(l)).length;
      // Two independent signs of a published post, because the wording drifts
      // between runs: the candidate verdict ("**published** as …", "**published
      // as …**") and a post reference in the Published index.
      const verdicts = (candidates ?? []).filter((l) => /\*\*published\b/i.test(l)).length;
      const indexed = (index ?? []).filter(
        (l) => TOP_LEVEL_ITEM.test(l) && POST_REF.test(l) && !SAYS_NOTHING.test(l),
      ).length;
      return {
        header,
        isRun: Boolean(searched || candidates || index),
        searches,
        published: Math.max(verdicts, indexed),
      };
    });
}

/**
 * The sections in `currentText` that are not in `committedText` yet: the work of
 * the run in progress. Only these are gated, so a thin run already in history can
 * warn but can never fail a build or block an unrelated deploy.
 */
export function pendingRuns(currentText, committedText) {
  const committed = new Set(parseRuns(committedText).map((s) => s.header));
  return parseRuns(currentText).filter((s) => !committed.has(s.header));
}

/**
 * The raw text of the same sections `pendingRuns` returns: `{ header, text }`
 * for each "## <header>" section not committed yet. For checks that need to
 * read a run's own lines, such as the prior-coverage results.
 */
export function pendingSectionTexts(currentText, committedText) {
  const committed = new Set(parseRuns(committedText).map((s) => s.header));
  return String(currentText ?? '')
    .split(/^##\s+(?!#)/m)
    .slice(1)
    .map((text) => ({ header: text.split('\n')[0].trim(), text }))
    .filter((s) => !committed.has(s.header));
}

/**
 * One run, from the sections it wrote. A run may spread over several sections
 * (its research, then a "Run complete" summary), so they are added together.
 */
export function summarizeRun(sections) {
  const runs = sections.filter((s) => s.isRun);
  return {
    headers: runs.map((s) => s.header),
    isRun: runs.length > 0,
    searches: runs.reduce((n, s) => n + s.searches, 0),
    published: runs.reduce((n, s) => n + s.published, 0),
  };
}

/** The floor that applies, given the hours since the last post (null = unknown). */
export function floorFor(hoursSinceNewest) {
  return hoursSinceNewest !== null && hoursSinceNewest > STALE_HOURS ? STALE_FLOOR : RESEARCH_FLOOR;
}

/** True when a run exits empty without having searched as far as the floor. */
export function belowFloor(run, floor = RESEARCH_FLOOR) {
  return run.isRun && run.published === 0 && run.searches < floor;
}

/** Whole hours since the newest `<pubDate>` in a feed, or null if it has none. */
export function hoursSinceNewestItem(feedXml, nowMs) {
  let newest = -Infinity;
  for (const m of String(feedXml ?? '').matchAll(/<pubDate>([^<]+)<\/pubDate>/g)) {
    const t = Date.parse(m[1]);
    if (Number.isFinite(t) && t > newest) newest = t;
  }
  return Number.isFinite(newest) ? Math.floor((nowMs - newest) / 3_600_000) : null;
}
