#!/usr/bin/env node
// Regenerate the resume downloads (PDF, DOCX, ODT, RTF) from the Markdown source,
// so every format says the same thing as public/resume/chris_harper-resume.md.
// macOS only: headless Google Chrome prints the PDF and textutil converts the ODT.
// The DOCX and the RTF are written here directly.
//
//   node scripts/export-resume.mjs
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import JSZip from 'jszip';

const DIR = resolve('public/resume');
const BASE = 'chris_harper-resume';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const md = readFileSync(join(DIR, `${BASE}.md`), 'utf8');
const body = renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm] }, md));

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Chris Harper Resume</title>
<style>
  @page { size: Letter; margin: 0.5in 0.6in; }
  body { font-family: Helvetica, Arial, sans-serif; font-size: 10pt; line-height: 1.35; color: #111; margin: 0; }
  h1 { font-size: 20pt; margin: 0 0 2pt; text-align: center; }
  h1 + p { text-align: center; font-size: 8.5pt; margin: 0 0 4pt; }
  h1 + p + p { text-align: center; font-size: 10.5pt; margin: 0 0 6pt; }
  h2 { font-size: 11.5pt; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #999; margin: 10pt 0 4pt; padding-bottom: 1pt; }
  h3 { font-size: 10.5pt; margin: 7pt 0 0; break-after: avoid; }
  /* The current role fills page one; earlier roles always start page two. */
  h3:nth-of-type(2) { break-before: page; }
  h3 + p { margin: 0 0 2pt; color: #444; }
  p { margin: 0 0 4pt; }
  ul { margin: 0 0 4pt; padding-left: 14pt; }
  li { margin: 0 0 1.5pt; }
  a { color: #111; text-decoration: none; }
</style></head><body>
${body}
</body></html>
`;

// ---------------------------------------------------------------------------
// Word-processor formats. textutil's own DOCX drops links and heading styles and
// writes indent attributes Word ignores, and its HTML importer mis-sizes text.
// So the DOCX and the RTF are written here directly, from one list of blocks,
// with the PDF's sizes and spacing. Only the ODT still goes through textutil.
// ---------------------------------------------------------------------------
const TITLE = 'Chris Harper Resume';
const AUTHOR = 'Chris Harper';
const FONT = 'Arial'; // Word, Pages, LibreOffice and Google Docs all have it or a metric match
const INK = '111111';
const MUTED = '444444';
const RULE = '999999';
// Points. Letter paper, the PDF's margins; bullet at 5pt, its text at 14pt.
const PAGE = { width: 612, height: 792, top: 36, side: 43.2 };
const INDENT = 14;
const HANGING = 9;
// Line pitch, as a multiple of the font's own. The PDF runs a little looser, but
// Word breaks a few lines differently, and a page one that spills gives a third
// page. At 1.1 each page keeps about five lines spare.
const LINE = Math.round(240 * 1.1);
// Mirrors the PDF's CSS. Word adds space-after to the next space-before where CSS
// collapses the two, so `before` is the CSS top margin minus the 4pt above it.
const STYLES = {
  title: { id: 'Title', name: 'Title', size: 20, bold: true, center: true, after: 2 },
  contact: { id: 'Contact', name: 'Contact', custom: true, size: 8.5, center: true, after: 4 },
  headline: { id: 'Headline', name: 'Headline', custom: true, size: 10.5, center: true, after: 6 },
  section: { id: 'Heading1', name: 'heading 1', size: 11.5, bold: true, upper: true, tracking: 0.45, rule: true, keepNext: true, before: 6, after: 4, outline: 0 },
  role: { id: 'Heading2', name: 'heading 2', size: 10.5, bold: true, keepNext: true, before: 3, after: 0, outline: 1 },
  dates: { id: 'Dates', name: 'Dates', custom: true, size: 10, color: MUTED, keepNext: true, after: 2 },
  body: { id: 'Normal', name: 'Normal', size: 10, after: 4 },
  bullet: { id: 'ListBullet', name: 'List Bullet', size: 10, after: 1.5 },
};
const twips = (pt) => Math.round(pt * 20);
const halfPoints = (pt) => Math.round(pt * 2);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
  if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()] ?? whole;
  const hex = entity[1].toLowerCase() === 'x';
  return String.fromCodePoint(hex ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
});

// Inline HTML (<strong>, <em>, <a href>) -> runs of { text, bold, italic, href }.
function toRuns(inline) {
  const runs = [];
  let bold = 0;
  let italic = 0;
  let href = null;
  for (const part of inline.split(/(<[^>]+>)/)) {
    if (!part) continue;
    if (part[0] !== '<') runs.push({ text: decode(part).replace(/\s+/g, ' '), bold: bold > 0, italic: italic > 0, href });
    else if (part === '<strong>') bold += 1;
    else if (part === '</strong>') bold -= 1;
    else if (part === '<em>') italic += 1;
    else if (part === '</em>') italic -= 1;
    else if (part === '</a>') href = null;
    else if (part.startsWith('<a ')) href = decode(/href="([^"]*)"/.exec(part)?.[1] ?? '');
    else throw new Error(`export-resume: no word-processor mapping for inline tag ${part}`);
  }
  return runs;
}

// Anything the block list cannot place stops the export: a table or a numbered
// list would otherwise vanish from three of the four downloads without a word.
const blocks = [];
const unplaced = body
  .replace(/<(h1|h2|h3|p|li)>([\s\S]*?)<\/\1>/g, (_, tag, inner) => {
    blocks.push({ tag, runs: toRuns(inner) });
    return '';
  })
  .replace(/<\/?ul>/g, '')
  .trim();
if (unplaced) {
  throw new Error(`export-resume: no word-processor mapping for: ${unplaced.slice(0, 120)}`);
}

let roleHeadings = 0;
blocks.forEach((block, i) => {
  const prev = blocks[i - 1]?.tag;
  if (block.tag === 'h1') block.style = 'title';
  else if (block.tag === 'h2') block.style = 'section';
  else if (block.tag === 'h3') {
    block.style = 'role';
    // Same split as the PDF: earlier roles start page two.
    block.pageBreak = ++roleHeadings === 2;
  } else if (block.tag === 'li') {
    block.style = 'bullet';
    block.lastInList = blocks[i + 1]?.tag !== 'li';
  } else if (prev === 'h1') block.style = 'contact';
  else if (i === 2 && blocks[0].tag === 'h1') block.style = 'headline';
  else if (prev === 'h3') block.style = 'dates';
  else block.style = 'body';
});
if (roleHeadings < 2) throw new Error('export-resume: expected at least two roles (### headings)');

const spaceAfter = (block) => (block.lastInList ? STYLES.body.after : STYLES[block.style].after);
const shown = (run, style) => (style.upper ? run.text.toUpperCase() : run.text);

// --- RTF -------------------------------------------------------------------
const rtfText = (s) => s.replace(/[\\{}]/g, '\\$&').replace(/[^\x20-\x7e]/g, (c) => {
  const unit = c.charCodeAt(0);
  return `\\u${unit > 32767 ? unit - 65536 : unit}?`;
});
const rtfColor = (hex) => `\\red${parseInt(hex.slice(0, 2), 16)}\\green${parseInt(hex.slice(2, 4), 16)}\\blue${parseInt(hex.slice(4, 6), 16)};`;

function rtfRun(run, style) {
  let out = rtfText(shown(run, style));
  if (run.bold) out = `{\\b ${out}}`;
  if (run.italic) out = `{\\i ${out}}`;
  if (run.href) out = `{\\field{\\*\\fldinst{HYPERLINK "${rtfText(run.href)}"}}{\\fldrslt ${out}}}`;
  return out;
}

// `breakMarker` swaps the page break for a text marker. The ODT writer drops a
// real break, so that copy is built from marked RTF and patched afterwards.
function toRtf(breakMarker = '') {
  const paragraphs = blocks.map((block) => {
    const style = STYLES[block.style];
    const ctl = ['\\pard'];
    if (style.keepNext) ctl.push('\\keepn');
    if (style.center) ctl.push('\\qc');
    if (block.style === 'bullet') ctl.push(`\\tx${twips(INDENT)}\\li${twips(INDENT)}\\fi-${twips(HANGING)}`);
    if (style.rule) ctl.push('\\brdrb\\brdrs\\brdrw10\\brsp20\\brdrcf3');
    if (style.before) ctl.push(`\\sb${twips(style.before)}`);
    ctl.push(`\\sa${twips(spaceAfter(block))}\\sl${LINE}\\slmult1`);
    ctl.push(`\\plain\\f0\\fs${halfPoints(style.size)}\\cf${style.color ? 2 : 1}`);
    if (style.bold) ctl.push('\\b');
    if (style.tracking) ctl.push(`\\expnd${Math.round(style.tracking * 4)}\\expndtw${twips(style.tracking)}`);
    const pageBreak = block.pageBreak && !breakMarker ? '\\page' : '';
    const marker = block.pageBreak ? breakMarker : '';
    const bullet = block.style === 'bullet' ? '\\u8226?\\tab ' : '';
    return `${pageBreak}${ctl.join('')} ${marker}${bullet}${block.runs.map((run) => rtfRun(run, style)).join('')}\\par`;
  });
  return [
    '{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1',
    `{\\fonttbl{\\f0\\fswiss\\fcharset0 ${FONT};}}`,
    `{\\colortbl;${[INK, MUTED, RULE].map(rtfColor).join('')}}`,
    `{\\info{\\title ${rtfText(TITLE)}}{\\author ${rtfText(AUTHOR)}}}`,
    `\\paperw${twips(PAGE.width)}\\paperh${twips(PAGE.height)}\\margl${twips(PAGE.side)}\\margr${twips(PAGE.side)}\\margt${twips(PAGE.top)}\\margb${twips(PAGE.top)}`,
    '\\widowctrl\\deflang1033',
    ...paragraphs,
    '}',
    '',
  ].join('\n');
}

// A fixed timestamp on every archive entry: an unchanged resume gives unchanged files.
const ENTRY = { date: new Date('2026-01-01T00:00:00Z'), createFolders: false };

// --- DOCX ------------------------------------------------------------------
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

async function writeDocx(path) {
  const links = new Map(); // url -> relationship id
  const linkId = (url) => {
    if (!links.has(url)) links.set(url, `rId${links.size + 10}`);
    return links.get(url);
  };

  // Every paragraph and run carries its formatting directly as well as through its
  // style. Word, Pages, LibreOffice and Google Docs read the styles; TextEdit and
  // some resume parsers ignore styles.xml and would otherwise show 12pt body text.
  const paraProps = (style, block) => [
    style.keepNext ? '<w:keepNext/>' : '',
    block?.pageBreak ? '<w:pageBreakBefore/>' : '',
    block?.style === 'bullet' ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '',
    style.rule ? `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="${RULE}"/></w:pBdr>` : '',
    `<w:spacing w:before="${twips(style.before ?? 0)}" w:after="${twips(block ? spaceAfter(block) : style.after)}" w:line="${LINE}" w:lineRule="auto"/>`,
    style.id === 'ListBullet' ? `<w:ind w:left="${twips(INDENT)}" w:hanging="${twips(HANGING)}"/>` : '',
    style.center ? '<w:jc w:val="center"/>' : '',
  ].join('');
  const runProps = (style, run) => [
    `<w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/>`,
    style.bold || run?.bold ? '<w:b/><w:bCs/>' : '',
    run?.italic ? '<w:i/><w:iCs/>' : '',
    `<w:color w:val="${style.color ?? INK}"/>`,
    style.tracking ? `<w:spacing w:val="${twips(style.tracking)}"/>` : '',
    `<w:sz w:val="${halfPoints(style.size)}"/><w:szCs w:val="${halfPoints(style.size)}"/>`,
  ].join('');

  const paragraphs = blocks.map((block) => {
    const style = STYLES[block.style];
    const runs = block.runs.map((run) => {
      const r = `<w:r><w:rPr>${runProps(style, run)}</w:rPr><w:t xml:space="preserve">${xml(shown(run, style))}</w:t></w:r>`;
      return run.href ? `<w:hyperlink r:id="${linkId(run.href)}">${r}</w:hyperlink>` : r;
    });
    return `<w:p><w:pPr><w:pStyle w:val="${style.id}"/>${paraProps(style, block)}</w:pPr>${runs.join('')}</w:p>`;
  });

  const styleDefs = Object.values(STYLES).map((style) => {
    const base = style.id === 'Normal';
    const outline = style.outline === undefined ? '' : `<w:outlineLvl w:val="${style.outline}"/>`;
    return `<w:style w:type="paragraph"${base ? ' w:default="1"' : ''}${style.custom ? ' w:customStyle="1"' : ''} w:styleId="${style.id}"><w:name w:val="${style.name}"/>${base ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}<w:qFormat/><w:pPr>${paraProps(style)}${outline}</w:pPr><w:rPr>${runProps(style)}</w:rPr></w:style>`;
  });

  const parts = {
    '[Content_Types].xml': `${XML_DECL}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WML}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WML}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${WML}.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="${WML}.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${XML_DECL}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'docProps/core.xml': `${XML_DECL}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(TITLE)}</dc:title><dc:creator>${xml(AUTHOR)}</dc:creator></cp:coreProperties>`,
    'word/document.xml': `${XML_DECL}<w:document ${NS_W} ${NS_R}><w:body>${paragraphs.join('')}<w:sectPr><w:pgSz w:w="${twips(PAGE.width)}" w:h="${twips(PAGE.height)}"/><w:pgMar w:top="${twips(PAGE.top)}" w:right="${twips(PAGE.side)}" w:bottom="${twips(PAGE.top)}" w:left="${twips(PAGE.side)}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${XML_DECL}<w:styles ${NS_W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:color w:val="${INK}"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${LINE}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${styleDefs.join('')}</w:styles>`,
    // A plain "•" in the text font: the usual Symbol-font bullet turns into a box
    // in viewers that lack that font.
    'word/numbering.xml': `${XML_DECL}<w:numbering ${NS_W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${twips(INDENT)}" w:hanging="${twips(HANGING)}"/></w:pPr><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}" w:hint="default"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    // Without this Word opens the file in "Compatibility Mode".
    'word/settings.xml': `${XML_DECL}<w:settings ${NS_W}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    'word/_rels/document.xml.rels': `${XML_DECL}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${REL}/settings" Target="settings.xml"/>${[...links].map(([url, id]) => `<Relationship Id="${id}" Type="${REL}/hyperlink" Target="${xml(url)}" TargetMode="External"/>`).join('')}</Relationships>`,
  };

  const zip = new JSZip();
  for (const [name, content] of Object.entries(parts)) zip.file(name, content, ENTRY);
  writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

// --- ODT -------------------------------------------------------------------
const BREAK = 'ZZPAGEBREAKZZ';
const inches = (pt) => `${+(pt / 72).toFixed(4)}in`;

// textutil converts the RTF; two things it gets wrong are then fixed in the XML:
// it writes 1in side margins whatever the source says, and it drops page breaks.
async function writeOdt(path, workDir) {
  const source = join(workDir, 'odt-source.rtf');
  const raw = join(workDir, 'raw.odt');
  writeFileSync(source, toRtf(BREAK), 'ascii');
  execFileSync('textutil', ['-convert', 'odt', '-output', raw, source]);
  const odt = await JSZip.loadAsync(readFileSync(raw));

  let styles = await odt.file('styles.xml').async('string');
  const layout = /<style:page-layout-properties [^>]*>/.exec(styles);
  if (!layout) throw new Error('export-resume: no page layout in the ODT styles');
  styles = styles.replace(layout[0], layout[0].replace(
    /fo:margin-(top|bottom|left|right)="[^"]*"/g,
    (_, edge) => `fo:margin-${edge}="${inches(edge === 'left' || edge === 'right' ? PAGE.side : PAGE.top)}"`,
  ));

  let content = await odt.file('content.xml').async('string');
  const heading = new RegExp(`<text:p text:style-name="([^"]+)">(?:<text:span[^>]*>)?${BREAK}`).exec(content);
  const base = heading && new RegExp(`<style:style style:name="${heading[1]}" [^>]*>[\\s\\S]*?</style:style>`).exec(content);
  if (!base) throw new Error('export-resume: the page-break marker or its style is missing from the ODT');
  const named = base[0].replace(`style:name="${heading[1]}"`, 'style:name="PageBreak"');
  const breaking = named.includes('<style:paragraph-properties')
    ? named.replace('<style:paragraph-properties', '<style:paragraph-properties fo:break-before="page"')
    : named.replace(/^<style:style [^>]*>/, '$&<style:paragraph-properties fo:break-before="page"/>');
  content = content
    .replace(base[0], `${base[0]}${breaking}`)
    .replace(heading[0], heading[0].replace(`"${heading[1]}"`, '"PageBreak"').replace(BREAK, ''));

  // An ODT must start with an uncompressed `mimetype` entry.
  const out = new JSZip();
  out.file('mimetype', await odt.file('mimetype').async('nodebuffer'), { ...ENTRY, compression: 'STORE' });
  const patched = { 'styles.xml': styles, 'content.xml': content };
  for (const [name, entry] of Object.entries(odt.files)) {
    if (entry.dir || name === 'mimetype') continue;
    out.file(name, patched[name] ?? await entry.async('nodebuffer'), ENTRY);
  }
  writeFileSync(path, await out.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

const tmp = mkdtempSync(join(tmpdir(), 'resume-'));
try {
  const htmlPath = join(tmp, `${BASE}.html`);
  writeFileSync(htmlPath, html);

  // Chrome can write the whole PDF and still exit non-zero: on some builds its
  // shutdown watchdog fires ("Teardown watchdog expired", status 2). So the step is
  // judged by the file. It prints to the temp folder first, and a failed run
  // leaves the published PDF as it was.
  const pdfDraft = join(tmp, `${BASE}.pdf`);
  let chromeError = null;
  try {
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--user-data-dir=${join(tmp, 'chrome')}`,
      `--print-to-pdf=${pdfDraft}`,
      `file://${htmlPath}`,
    ], { stdio: 'ignore' });
  } catch (error) {
    chromeError = error;
  }
  const pdf = existsSync(pdfDraft) ? readFileSync(pdfDraft) : null;
  const complete = pdf && pdf.subarray(0, 5).toString('latin1') === '%PDF-' && pdf.subarray(-1024).includes('%%EOF');
  if (!complete) throw chromeError ?? new Error('export-resume: Chrome wrote no complete PDF');
  writeFileSync(join(DIR, `${BASE}.pdf`), pdf);

  writeFileSync(join(DIR, `${BASE}.rtf`), toRtf(), 'ascii');
  await writeDocx(join(DIR, `${BASE}.docx`));
  await writeOdt(join(DIR, `${BASE}.odt`), tmp);
  console.log(`wrote ${BASE}.{pdf,docx,odt,rtf} in public/resume/`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
