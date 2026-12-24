// The era pages: everything on the site from one 50-year slice. Written by
// scripts/build-slices.mjs from data/slices.json, intake/intake.json ("years"), the
// photo catalog and the notes in output/posts/. js/eras.mjs decides what belongs where.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inSlice, isLongView, sharedYears, yearsText } from '../../js/eras.mjs';
import { MKE } from './data.mjs';
import { attr, text } from './html.mjs';

/** With this many records, they get a section of their own instead of a line each. */
const RECORD_SECTION = 5;
const PHOTOS = 4;

/** The slice's items in the order of its years; items that began earlier come first. */
export function sliceItems(items, slice) {
  const start = (item) => Math.max(item.years[0], slice.years[0]);
  return items.filter((item) => inSlice(item, slice.years))
    .sort((a, b) => start(a) - start(b) || a.years[1] - b.years[1]);
}

/** Where an item sits on the slice's line, in percent, clipped to the slice. */
export function markPosition([first, last], [from, to]) {
  const percent = (year) => Math.round(((year - from) / (to - from)) * 1000) / 10;
  if (first === last) return { left: percent(first + 0.5), width: 0 };
  const left = percent(Math.max(first, from));
  return { left, width: Math.round((percent(Math.min(last + 1, to)) - left) * 10) / 10 };
}

/**
 * Lists from a post's markdown, word for word: "**Heading:**" followed by bullets.
 * Returns [{ heading, items: [{ text, items }] }].
 */
export function noteLists(markdown) {
  const lists = [];
  for (const line of markdown.split('\n')) {
    const heading = /^\*\*(.+?):?\*\*\s*$/.exec(line);
    const bullet = /^(\s*)- (.+)$/.exec(line);
    if (heading) lists.push({ heading: heading[1], items: [] });
    else if (bullet && lists.length) {
      const top = lists.at(-1).items;
      const target = bullet[1] && top.length ? top.at(-1).items : top;
      target.push({ text: bullet[2].trim(), items: [] });
    }
  }
  return lists;
}

// ---------- the page ----------

export function slicePage(root, slice, data, slices) {
  const url = `${data.site.baseUrl}/slices/${slice.slug}/`;
  const name = yearsText(slice.years);
  const title = `${name} – ${data.site.title}`;
  const summary = `Books, records, photos and notes from ${name}.`;
  const items = sliceItems(data.intake, slice);
  const records = items.filter((item) => item.type === 'music');
  const apart = records.length >= RECORD_SECTION;
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${text(title)}</title>
    <meta name="description" content="${attr(summary)}">
    <!-- A draft: not linked from the site, and search engines are asked to skip it. -->
    <meta name="robots" content="noindex">
    <!-- mke:head -->
    <!-- /mke:head -->
    <link rel="stylesheet" href="/css/slices.css">
    <link rel="canonical" href="${attr(url)}">
    <meta property="og:title" content="${attr(title)}">
    <meta property="og:description" content="${attr(summary)}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${attr(url)}">
</head>
<body>
    <!-- Written by scripts/build-slices.mjs. Edit data/slices.json or the years in
         intake/intake.json, then run it again.
         Paragraphs with data-gap wait for Matthew's words. Readers never see them;
         add ?gaps to the address to see where they go. -->
    <div class="container">
        <!-- mke:sidebar -->
        <!-- /mke:sidebar -->

        <main class="main slice">
            <h1 class="slice-title">${text(name)}</h1>
${indent([
    ...gap(slice.gaps?.opening),
    ...notesLines(root, slice, data),
    ...photoLines(slicePhotos(data.photos, slice)),
    ...(apart ? recordLines(records, slice) : []),
    ...shelfLines(apart ? items.filter((item) => item.type !== 'music') : items, slice, apart),
    ...longViewLines(data.intake, slice),
    ...eraLinks(slices, slice),
  ], 12)}
        </main>
    </div>

    <script>
        if (new URLSearchParams(location.search).has('gaps')) {
            document.querySelectorAll('[data-gap]').forEach(function (node) { node.hidden = false; });
        }
    </script>
</body>
</html>
`;
}

function indent(lines, width) {
  return lines.map((line) => ' '.repeat(width) + line).join('\n');
}

function gap(prompt) {
  return prompt ? [`<p hidden data-gap>${text(prompt)}</p>`] : [];
}

function notesLines(root, slice, data) {
  if (!slice.notes) return [];
  const post = data.posts.find((p) => p.slug === slice.notes.post);
  if (!post) throw new Error(`data/slices.json: no post "${slice.notes.post}"`);
  const all = noteLists(readFileSync(join(root, 'output/posts', `${post.slug}.md`), 'utf8'));
  const chosen = slice.notes.lists.map((heading) => {
    const list = all.find((l) => l.heading === heading);
    if (!list) throw new Error(`data/slices.json: "${heading}" is not a list in ${post.slug}.md`);
    return list;
  });
  return [
    '<section class="slice-notes" aria-label="Notes">',
    ...chosen.flatMap((list, i) => [
      '    <div>',
      `        <h2>${text(list.heading)}</h2>`,
      ...listLines(list.items).map((line) => '        ' + line),
      ...(i === 0 ? gap(slice.gaps?.notes).map((line) => '        ' + line) : []),
      '    </div>',
    ]),
    '</section>',
    `<p class="slice-source">From <a href="/output/${attr(post.slug)}/">${text(post.title.replace(/\.$/, ''))}</a>, ${text(MKE.formatDate(post.date))}</p>`,
  ];
}

function listLines(items) {
  return [
    '<ul>',
    ...items.flatMap((item) => (item.items.length
      ? [`    <li>${text(item.text)}`, ...listLines(item.items).map((line) => '        ' + line), '    </li>']
      : [`    <li>${text(item.text)}</li>`])),
    '</ul>',
  ];
}

/** Up to four published landscape photos from the slice's years, in the order taken. */
export function slicePhotos(photos, { years: [from, to] }) {
  const year = (photo) => Number((MKE.toISODate(photo.date) || '0').slice(0, 4));
  return MKE.publishedPhotos(photos)
    .filter((photo) => photo.thumb && photo.width > photo.height && year(photo) >= from && year(photo) < to)
    .slice(0, PHOTOS);
}

function photoLines(photos) {
  if (!photos.length) return [];
  return [
    '<section class="slice-photos">',
    '    <h2>Photos</h2>',
    '    <ul>',
    ...photos.map((photo) => `        <li><a href="/captures/"><img src="${attr(MKE.photoUrl('/photos/', photo.thumb))}" alt="${attr(photo.caption || MKE.placeDate(photo))}" width="${photo.thumbWidth}" height="${photo.thumbHeight}" loading="lazy" decoding="async"></a></li>`),
    '    </ul>',
    '    <p class="slice-key">More are in <a href="/captures/">Captures</a>.</p>',
    '</section>',
  ];
}

function recordLines(records, slice) {
  return [
    '<section class="slice-records">',
    '    <h2>Records</h2>',
    ...gap(slice.gaps?.records).map((line) => '    ' + line),
    '    <ul>',
    ...records.flatMap((item) => [
      `        <li><a href="${attr(intakeUrl(item))}">`,
      `            ${coverLine(item)}`,
      `            <span class="slice-item-title">${text(item.title)}</span>`,
      `            <span class="slice-item-detail">${text([item.creator, yearsText(item.years)].filter(Boolean).join(', '))}</span>`,
      '        </a></li>',
    ]),
    '    </ul>',
    '</section>',
  ];
}

/** "A bar marks the years a book covers. A dot marks the year a book or film came out." */
export function keyText(items) {
  const single = items.filter((item) => item.years[0] === item.years[1]);
  const kinds = [['book', 'book'], ['music', 'record'], ['movie', 'film']]
    .filter(([type]) => single.some((item) => item.type === type)).map(([, word]) => word);
  const list = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)}` : kinds[0];
  const dots = [
    list && `a ${list} came out`,
    single.some((item) => item.type === 'speech') && 'a speech was given',
  ].filter(Boolean).join(' or ');
  return [
    single.length < items.length && 'A bar marks the years a book covers.',
    dots && `A dot marks the year ${dots}.`,
  ].filter(Boolean).join(' ');
}

function shelfLines(items, slice, recordsApart) {
  const [from, to] = slice.years;
  const decades = [];
  for (let year = from; year <= to; year += 10) decades.push(year);
  const noRecords = slice.gaps?.records && !recordsApart && !items.some((item) => item.type === 'music');
  return [
    '<section class="slice-shelf">',
    '    <h2>On the shelves</h2>',
    `    <p class="slice-key">${text(keyText(items))}</p>`,
    ...gap(slice.gaps?.shelf).map((line) => '    ' + line),
    '    <div class="slice-scale" aria-hidden="true"><div>',
    ...decades.map((year) => `        <span style="left: ${((year - from) / (to - from)) * 100}%">${year}</span>`),
    '    </div></div>',
    '    <ol>',
    ...items.flatMap((item) => itemLines(item, slice)).map((line) => '        ' + line),
    '    </ol>',
    ...(noRecords ? [
      '    <p class="slice-key">No records from these years are on the shelves yet.</p>',
      ...gap(slice.gaps.records).map((line) => '    ' + line),
    ] : []),
    '</section>',
  ];
}

/** Histories too wide for one era that still spend ten years or more in this one. */
function longViewLines(intake, slice) {
  const wide = intake.filter((item) => item.years && isLongView(item) && sharedYears(item, slice.years) >= 10)
    .sort((a, b) => a.years[0] - b.years[0]);
  if (!wide.length) return [];
  return [
    '<section class="slice-long">',
    '    <h2>Longer books that pass through</h2>',
    '    <ul>',
    ...wide.map((item) => `        <li><a href="${attr(intakeUrl(item))}">${text(item.title.split(':')[0])}</a> <span>${text(yearsText(item.years))}</span></li>`),
    '    </ul>',
    '</section>',
  ];
}

function eraLinks(slices, current) {
  return [
    '<nav class="slice-eras" aria-label="Eras">',
    '    <ul>',
    ...slices.map((slice) => (slice === current
      ? `        <li aria-current="page">${text(yearsText(slice.years))}</li>`
      : `        <li><a href="/slices/${attr(slice.slug)}/">${text(yearsText(slice.years))}</a></li>`)),
    '    </ul>',
    '</nav>',
  ];
}

function intakeUrl(item) {
  return `/intake/#${encodeURIComponent(item.slug || MKE.slugify(item.title))}`;
}

function coverLine(item) {
  return item.cover
    ? `<img src="${attr(MKE.photoUrl('/intake/covers/', item.cover))}" alt="" loading="lazy" decoding="async">`
    : `<span class="no-cover" style="background: ${attr(item.spine || '#777')}"></span>`;
}

const KINDS = { movie: 'Film', music: 'Record', speech: 'Speech' };

function itemLines(item, slice) {
  const { left, width } = markPosition(item.years, slice.years);
  const mark = width ? `class="bar" style="left: ${left}%; width: ${width}%"` : `class="dot" style="left: ${left}%"`;
  const who = [KINDS[item.type], item.creator].filter(Boolean).join(' by ');
  return [
    `<li><a href="${attr(intakeUrl(item))}">`,
    `    ${coverLine(item)}`,
    `    <span class="slice-item"><span class="slice-item-title">${text(item.title)}</span>`,
    `        <span class="slice-item-detail">${text([who, yearsText(item.years)].filter(Boolean).join(', '))}</span></span>`,
    `    <span class="slice-line" aria-hidden="true"><span ${mark}></span></span>`,
    '</a></li>',
  ];
}
