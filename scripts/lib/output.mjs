// The Output page body and the foot of every Output page. Stamped by scripts/build.mjs.
//
//   <!-- mke:output --> ... <!-- /mke:output -->   output/index.html: a jump list, then writing here
//                                                  and elsewhere, mentions, citations and Personal
//   <!-- mke:foot --> ... <!-- /mke:foot -->       pages under Output: the pieces on either side
//                                                  (on a piece's own page), one closing photo
//                                                  and the photo credit
//
// Pieces on this site come from output/posts.json; everything published elsewhere comes from
// data/elsewhere.json. Choices live in data/site.json: "newsletter" is the note at the top of
// Writing, and "closingPhotos": false turns the photos off.

import { MKE, feedEntries } from './data.mjs';
import { attr, contentsRow, curly, joinWords, statusAfter, text } from './html.mjs';

const WRITING = new Set(['essay', 'research', 'comment']);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** How many pieces show before the rest folds away. Mentions and citations always all show. */
const SHOW_WRITING = 8;

/** Pieces with a page, newest first; pieces from one month keep the order of posts.json. */
export function pieces(data) {
  const place = new Map((data.posts || []).map((post, i) => [post.slug, i]));
  return MKE.normalizeAll(data)
    .filter((e) => WRITING.has(e.type) && e.url)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (place.get(a.slug) ?? -1) - (place.get(b.slug) ?? -1));
}

/** "Research, in progress, Sep 2025" */
export function detailText(site, entry) {
  const status = entry.status && entry.status !== 'published' ? MKE.statusText(entry.status).toLowerCase() : '';
  const kind = site.types?.[entry.type]?.label || entry.type;
  return [kind, status, entry.date ? MKE.formatDate(entry.date) : ''].filter(Boolean).join(', ');
}

/** Tags as quiet dots, the same marks js/site.js draws elsewhere. */
export function tagDots(tags, tagsMap = {}) {
  if (!tags?.length) return '';
  const chips = tags.map((tag) => {
    const info = tagsMap[tag] || {};
    const style = info.color ? ` style="--tag-color: ${attr(info.color)}"` : '';
    return `<a class="tag-chip" href="${attr(MKE.tagUrl(tag))}"${style}>${text(info.label || tag)}</a>`;
  });
  return `<span class="tag-chips">${chips.join('')}</span>`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** "Dec 14 2026", "Jan 2026" or "2022"; without the year, "Dec 14", "Jan" or "". */
export function rowDate(iso, withYear = true) {
  const [year, month, day] = String(iso || '').split('-');
  return [month && MONTHS[month - 1], day && Number(day), withYear && year].filter(Boolean).join(' ');
}

// ---------- rows ----------
//
// Every row on the page has one shape:
// { title, href, outside, outlet, kind: [...], date, coauthors: [...], status }
// A status here is the tag after the title; a piece's draft or in progress is part of its kind.

function elsewhereRows(data, kind) {
  return (data.elsewhere || []).filter((item) => item.kind === kind).map((item) => ({
    title: curly(item.title),
    href: item.url || null,
    outside: true,
    outlet: item.outlet,
    kind: [],
    date: item.date,
    coauthors: item.coauthors || [],
    status: item.status,
  })).sort(newestFirst);
}

/** Rows with the same date keep the order they have in the data. */
function newestFirst(a, b) {
  return (b.date || '').localeCompare(a.date || '');
}

function pieceRow(site, entry) {
  const unverified = entry.status === 'draft-unverified';
  const status = entry.status && entry.status !== 'published' && !unverified ? MKE.statusText(entry.status) : '';
  return {
    title: entry.title,
    href: entry.url,
    outside: false,
    outlet: 'Here',
    kind: [site.types?.[entry.type]?.label || entry.type, status].filter(Boolean).map((word) => word.toLowerCase()),
    date: entry.date,
    coauthors: [],
    status: unverified ? entry.status : undefined,
  };
}

/** Everything written, on this site and elsewhere, newest first. */
export function writingRows(data) {
  return [...elsewhereRows(data, 'writing'), ...pieces(data).map((entry) => pieceRow(data.site, entry))].sort(newestFirst);
}

/** Pieces, mentions and citations together: the number on the home page. Personal is not counted. */
export function outputCount(data) {
  return writingRows(data).length + elsewhereRows(data, 'mention').length +
    elsewhereRows(data, 'citation').length;
}

function rowLines(row, withYear) {
  const title = row.href
    ? `<a href="${attr(row.href)}"${row.outside ? ' rel="noopener"' : ''}>${text(row.title)}</a>`
    : text(row.title);
  const rest = [...row.kind, rowDate(row.date, withYear), row.coauthors.length ? `with ${joinWords(row.coauthors)}` : '']
    .filter(Boolean).map((part) => `, ${text(part)}`).join('');
  return [
    '<li class="row">',
    `    <h3>${title}${statusAfter(row.status)}</h3>`,
    `    <p class="meta"><span class="row-where">${text(row.outlet)}</span>${rest}</p>`,
    '</li>',
  ];
}

/**
 * A mention or a citation: who published it comes first, then the title, then the date.
 * css/components.css sets the two kinds apart: "mention" puts the outlet beside the headline,
 * "citation" makes the institution the large line.
 */
function sourceRowLines(row, kind, withYear) {
  const title = row.href ? `<a href="${attr(row.href)}" rel="noopener">${text(row.title)}</a>` : text(row.title);
  const closed = kind === 'mention' && !row.href ? 'Subscribers only' : '';
  const meta = [closed, rowDate(row.date, withYear)].filter(Boolean).join(', ');
  return [
    `<li class="row row--${kind}">`,
    `    <p class="row-lead">${text(row.outlet)}</p>`,
    `    <h3>${title}${statusAfter(row.status)}</h3>`,
    ...(meta ? [`    <p class="meta">${text(meta)}</p>`] : []),
    '</li>',
  ];
}

const indent = (lines) => lines.map((line) => '    ' + line);

/** Rows under a heading for each year. */
function byYear(rows, lines = rowLines) {
  const years = new Map();
  for (const row of rows) {
    const year = (row.date || '').slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(row);
  }
  return [...years].flatMap(([year, list]) => [
    ...(year ? [`<p class="row-year">${year}</p>`] : []),
    '<ol class="rows">',
    ...indent(list.flatMap((row) => lines(row, false))),
    '</ol>',
  ]);
}

/** The newest rows by year, then the rest behind "Earlier writing, 2022 to 2024". */
function foldedRows(rows, show, label) {
  const rest = rows.slice(show);
  if (!rest.length) return byYear(rows);
  const [from, to] = [rest.at(-1), rest[0]].map((row) => (row.date || '').slice(0, 4));
  return [
    ...byYear(rows.slice(0, show)),
    '<details class="more">',
    `    <summary>${text(label)}, ${from === to ? from : `${from} to ${to}`}</summary>`,
    ...indent(byYear(rest)),
    '</details>',
  ];
}

function newsletterLines({ newsletter }) {
  if (!newsletter) return [];
  const title = newsletter.url
    ? `<a href="${attr(newsletter.url)}" rel="noopener">${text(newsletter.title)}</a>` : text(newsletter.title);
  return [
    '<div class="note">',
    `    <h3>${title}</h3>`,
    `    <p>${text(newsletter.text)}</p>`,
    '</div>',
  ];
}

/** [{ title, href, detail }] */
function seriesRows(data) {
  const written = new Set(pieces(data).map((p) => p.slug));
  return (data.series || []).map((series) => {
    const parts = series.parts || [];
    const done = parts.filter((p) => p.slug && written.has(p.slug)).length;
    const status = series.status && series.status !== 'published' ? MKE.statusText(series.status).toLowerCase() : '';
    return {
      title: series.title,
      href: `/series/?id=${encodeURIComponent(series.slug)}`,
      detail: ['Series', status, plural(parts.length, 'part') + (done ? `, ${done} written` : '')].filter(Boolean).join(', '),
    };
  });
}

/** Series, courses and playlist notes. While all three data files are empty, one quiet line. */
function personalLines(data) {
  const rows = seriesRows(data);
  const more = [
    ...(data.syllabi?.length ? ['<a href="/syllabi/">Syllabi</a>'] : []),
    ...(data.annotations?.length ? ['<a href="/annotations/">Playlist notes</a>'] : []),
  ];
  if (!rows.length && !more.length) return ['<p class="muted">Under construction.</p>'];
  return [
    ...(rows.length ? ['<ul class="rows">'] : []),
    ...indent(rows.flatMap((row) => [
      '<li class="row">',
      `    <h3><a href="${attr(row.href)}">${text(row.title)}</a></h3>`,
      `    <p class="meta">${text(row.detail)}</p>`,
      '</li>',
    ])),
    ...(rows.length ? ['</ul>'] : []),
    ...(more.length ? [`<p class="more-links">${more.join(', ')}</p>`] : []),
  ];
}

export function outputLines(data) {
  const { site } = data;
  const writing = writingRows(data);
  const mentions = elsewhereRows(data, 'mention');
  const citations = elsewhereRows(data, 'citation');
  const talks = elsewhereRows(data, 'talk');
  const groups = [
    {
      id: 'writing', label: 'Writing', count: writing.length, always: true,
      lines: [
        ...newsletterLines(site),
        ...latestLines(writing[0]),
        ...(writing.length ? foldedRows(writing, SHOW_WRITING, 'Earlier writing') : ['<p class="muted">Nothing here yet.</p>']),
      ],
    },
    {
      id: 'mentioned', label: 'Mentioned', count: mentions.length, intro: 'News coverage that quotes me or my work.',
      lines: byYear(mentions, (row, withYear) => sourceRowLines(row, 'mention', withYear)),
    },
    {
      id: 'cited', label: 'Cited', count: citations.length, intro: 'Reports and papers that cite my work.',
      lines: ['<ol class="rows rows--ruled">', ...indent(citations.flatMap((row) => sourceRowLines(row, 'citation', true))), '</ol>'],
    },
    { id: 'personal', label: 'Personal', always: true, lines: personalLines(data) }, // never counted
  ].filter((group) => group.always || group.count);
  // One quiet row, not a section of its own: it is not in the jump list or the count.
  const spoke = talks.length
    ? ['<p class="row-year">Spoke at</p>', '<ol class="rows">', ...indent(talks.flatMap((row) => rowLines(row, true))), '</ol>'] : [];
  const spokeAfter = groups.some((g) => g.id === 'mentioned') ? 'mentioned' : 'writing';

  return [
    '<!-- mke:output -->',
    '<header class="output-head">',
    '    <h1>Output</h1>',
    '    <nav aria-label="On this page">',
    '        <ol class="contents contents--small">',
    ...groups.flatMap((g) => contentsRow({ label: g.label, href: `#${g.id}`, count: g.count })).map((line) => '            ' + line),
    '        </ol>',
    '    </nav>',
    '</header>',
    '<div class="output-groups">',
    ...indent(groups.flatMap((g) => [
      `<section class="group" id="${g.id}" aria-labelledby="${g.id}-title">`,
      `    <h2 id="${g.id}-title">${text(g.label)}</h2>`,
      ...(g.intro ? [`    <p class="group-intro">${text(g.intro)}</p>`] : []),
      ...indent(g.lines),
      ...indent(g.id === spokeAfter ? spoke : []),
      '</section>',
    ])),
    '</div>',
    '<!-- /mke:output -->',
  ];
}

/** "Most recent": the newest piece, here or elsewhere. It follows the data, so it updates by itself. */
function latestLines(row) {
  if (!row) return [];
  const title = row.href
    ? `<a href="${attr(row.href)}"${row.outside ? ' rel="noopener"' : ''}>${text(row.title)}</a>`
    : text(row.title);
  return [
    '<div class="latest">',
    '    <p class="row-year">Most recent</p>',
    `    <h3>${title}${statusAfter(row.status)}</h3>`,
    `    <p class="meta">${text([row.outlet, ...row.kind, rowDate(row.date)].filter(Boolean).join(', '))}</p>`,
    '</div>',
  ];
}

// ---------- the foot of a page ----------

/** A small, stable number from a string, so a page keeps its photo from build to build. */
function hash(value) {
  let h = 0;
  for (const ch of value) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

/** What a photo shows, from the catalog, for people who cannot see it. */
export function photoAlt(data, photo) {
  const source = (data.photos || []).find((p) => MKE.photoUrl('/photos/', p.display) === photo.display);
  return source?.alt || photo.summary || '';
}

/** Landscape captures, for the foot of a page and the strip on home. Home's tall photo is left out. */
function widePhotos(data) {
  return MKE.normalizeAll(data)
    .filter((e) => e.type === 'capture' && e.display && e.width > e.height && e.slug !== data.site.home?.photo)
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

/**
 * With "closingPhotos": "daily", js/closing.js picks each page's closing photo and home's strip from this list
 * by the date, so it changes every day. The stamped photos stay as the fallback without scripts.
 */
export function closingPhotoList(data) {
  return widePhotos(data).map((photo) => ({
    src: photo.display, thumb: photo.thumb || photo.display, url: photo.url, width: photo.width, height: photo.height,
    alt: photoAlt(data, photo), caption: photo.summary,
  }));
}

export function closingPhoto(data, url) {
  if (data.site.closingPhotos === false) return null;
  const wide = widePhotos(data);
  if (!wide.length) return null;
  const photo = wide[hash(url) % wide.length];
  return { ...photo, alt: photoAlt(data, photo) };
}

/** The photos stamped into home's strip: the one named in site.home.closingPhoto, then others spread over the list. */
export function stripPhotos(data, count = 4) {
  if (data.site.closingPhotos === false) return [];
  const list = closingPhotoList(data);
  const first = Math.max(0, widePhotos(data).findIndex((e) => e.slug === data.site.home?.closingPhoto));
  const size = Math.min(count, list.length);
  return Array.from({ length: size }, (_, i) => list[(first + Math.floor(i * list.length / size)) % list.length]);
}

export function closingPhotoLines(photo) {
  if (!photo) return [];
  return [
    '<figure class="closing-photo">',
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(photo.alt || photo.summary || '')}" width="${photo.width}" height="${photo.height}" loading="lazy" decoding="async"></a>`,
    `    <figcaption>${text(photo.summary)}</figcaption>`,
    '</figure>',
  ];
}

/** "Photographs by MKE, CC BY-NC 4.0", then the way to browse by tag and, once the feed has something in it, to follow the site. Home leaves the tags out. */
export function creditLine(data, { tags = true } = {}) {
  const { site } = data;
  const feed = feedEntries(site, MKE.normalizeAll(data)).length ? ' <a class="credit-link" href="/feed.xml">RSS</a>' : '';
  const { license } = site;
  const terms = license?.url ? `<a href="${attr(license.url)}" rel="license">${text(license.name)}</a>` : text(license?.name);
  return `<footer class="credit">Photographs by ${text(site.photoCredit || site.author)}${terms ? `, ${terms}` : ''}${tags ? ' <a class="credit-link" href="/tags/">Tags</a>' : ''}${feed}</footer>`;
}

/** On a piece's own page: its tags, the pieces before and after it, and the way back. */
function pieceNavLines(data, url) {
  const list = pieces(data);
  const at = list.findIndex((e) => e.url === url);
  if (at < 0) return [];
  const entry = list[at];
  const link = (label, other) => (other
    ? `    <p><span class="piece-nav-label">${label}</span> <a href="${attr(other.url)}">${text(other.title)}</a></p>`
    : null);
  const dots = tagDots(entry.tags, data.tags);
  return [
    '<nav class="piece-nav" aria-label="More from Output">',
    `    <p class="meta">${text(detailText(data.site, entry))}${dots}</p>`,
    link('Newer', list[at - 1]),
    link('Older', list[at + 1]),
    '    <p><a href="/output/">All of Output</a></p>',
    '</nav>',
  ].filter((line) => line !== null);
}

export function dailyScript(site) {
  return site.closingPhotos === 'daily' ? ['<script src="/js/closing.js" defer></script>'] : [];
}

export function footLines(data, url) {
  return [
    '<!-- mke:foot -->',
    ...pieceNavLines(data, url),
    ...closingPhotoLines(closingPhoto(data, url)),
    creditLine(data),
    ...dailyScript(data.site),
    '<!-- /mke:foot -->',
  ];
}
