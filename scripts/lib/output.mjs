// The Output page body and the foot of every Output page. Stamped by scripts/build.mjs.
//
//   <!-- mke:output --> ... <!-- /mke:output -->   output/index.html: every piece, then the series
//   <!-- mke:foot --> ... <!-- /mke:foot -->       pages under Output: the pieces on either side
//                                                  (on a piece's own page) and one closing photo
//
// Choices live in data/site.json: "closingPhotos": false turns the photos off, and
// "research.link" sends the series to another site.

import { MKE } from './data.mjs';
import { attr, text } from './html.mjs';

const WRITING = new Set(['essay', 'research', 'comment']);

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

function seriesLines(data) {
  const { site } = data;
  if (site.research?.link) {
    const host = new URL(site.research.link).hostname;
    return [
      '<li class="piece piece--small">',
      `    <h3><a href="${attr(site.research.link)}">${text(site.research.linkText || site.research.label)}</a></h3>`,
      `    <p class="piece-detail">${text(site.research.label)}, on ${text(host)}</p>`,
      '</li>',
    ];
  }
  const written = new Set(pieces(data).map((p) => p.slug));
  return (data.series || []).flatMap((series) => {
    const parts = series.parts || [];
    const done = parts.filter((p) => p.slug && written.has(p.slug)).length;
    const status = series.status && series.status !== 'published' ? MKE.statusText(series.status).toLowerCase() : '';
    const detail = ['Series', status, plural(parts.length, 'part') + (done ? `, ${done} written` : '')].filter(Boolean).join(', ');
    return [
      '<li class="piece piece--small">',
      `    <h3><a href="/series/?id=${attr(encodeURIComponent(series.slug))}">${text(series.title)}</a></h3>`,
      series.summary ? `    <p class="piece-summary">${text(series.summary)}</p>` : null,
      `    <p class="piece-detail">${text(detail)}</p>`,
      '</li>',
    ].filter((line) => line !== null);
  });
}

/** "Also here: Syllabi (under construction), playlist notes (under construction) and tags." */
function alsoLine(data) {
  const waiting = (count) => (count ? '' : ' (under construction)');
  const links = [
    `<a href="/syllabi/">Syllabi</a>${waiting((data.syllabi || []).length)}`,
    `<a href="/annotations/">playlist notes</a>${waiting((data.annotations || []).length)}`,
    '<a href="/tags/">everything by tag</a>',
  ];
  return `<p class="piece-detail output-also">Also here: ${links.slice(0, -1).join(', ')} and ${links.at(-1)}.</p>`;
}

export function outputLines(data) {
  const { site } = data;
  const list = pieces(data);
  const pieceLines = list.flatMap((entry) => {
    const dots = tagDots(entry.tags, data.tags);
    return [
      '<li class="piece">',
      `    <h2><a href="${attr(entry.url)}">${text(entry.title)}</a></h2>`,
      entry.summary ? `    <p class="piece-summary">${text(entry.summary)}</p>` : null,
      `    <p class="piece-detail">${text(detailText(site, entry))}${dots}</p>`,
      '</li>',
    ].filter((line) => line !== null);
  });
  const series = seriesLines(data);
  return [
    '<!-- mke:output -->',
    '<div class="output-page">',
    '    <div class="output-pieces">',
    '        <h1>Output</h1>',
    list.length ? '        <ol class="pieces">' : '        <p class="muted">Nothing here yet.</p>',
    ...pieceLines.map((line) => '            ' + line),
    list.length ? '        </ol>' : null,
    '    </div>',
    '    <div class="output-more">',
    series.length ? '        <h2 class="page-section-title">Series</h2>' : null,
    series.length ? '        <ul class="pieces">' : null,
    ...series.map((line) => '            ' + line),
    series.length ? '        </ul>' : null,
    '        ' + alsoLine(data),
    '    </div>',
    '</div>',
    '<!-- /mke:output -->',
  ].filter((line) => line !== null);
}

// ---------- the foot of a page ----------

/** A small, stable number from a string, so a page keeps its photo from build to build. */
function hash(value) {
  let h = 0;
  for (const ch of value) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

/** One landscape capture per page. The home page's photo is left for home. */
export function closingPhoto(data, url) {
  const { site } = data;
  if (site.closingPhotos === false) return null;
  const wide = MKE.normalizeAll(data)
    .filter((e) => e.type === 'capture' && e.display && e.width > e.height && e.slug !== site.home?.photo)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  if (!wide.length) return null;
  const photo = wide[hash(url) % wide.length];
  const source = (data.photos || []).find((p) => MKE.photoUrl('/photos/', p.display) === photo.display);
  return { ...photo, alt: source?.alt || photo.summary };
}

function closingPhotoLines(photo) {
  if (!photo) return [];
  return [
    '<figure class="closing-photo">',
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(photo.alt || photo.summary || '')}" width="${photo.width}" height="${photo.height}" loading="lazy" decoding="async"></a>`,
    `    <figcaption>${text(photo.summary)}</figcaption>`,
    '</figure>',
  ];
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
    `    <p class="piece-detail">${text(detailText(data.site, entry))}${dots}</p>`,
    link('Newer', list[at - 1]),
    link('Older', list[at + 1]),
    '    <p><a href="/output/">All of Output</a></p>',
    '</nav>',
  ].filter((line) => line !== null);
}

export function footLines(data, url) {
  return [
    '<!-- mke:foot -->',
    ...pieceNavLines(data, url),
    ...closingPhotoLines(closingPhoto(data, url)),
    '<!-- /mke:foot -->',
  ];
}
