// The slice pages: everything on the site from one 50-year stretch. Written by
// scripts/build-slices.mjs from data/slices.json, intake/intake.json ("years") and
// the notes in output/posts/.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MKE } from './data.mjs';
import { attr, text } from './html.mjs';

/** Anything wider than this belongs to no single slice ("the long view"). */
export const LONG_VIEW_YEARS = 100;

export function isLongView(item) {
  return item.years[1] - item.years[0] > LONG_VIEW_YEARS;
}

/**
 * True when an item belongs in a slice. The last year of a slice opens the next one,
 * so 1980 is in 1980 to 2030. An item that only partly falls in the slice counts when
 * at least 10 of its years, or a quarter of them, do.
 */
export function inSlice(item, [from, to]) {
  if (!item.years || isLongView(item)) return false;
  const [first, last] = item.years;
  const shared = Math.min(last, to - 1) - Math.max(first, from) + 1;
  return shared > 0 && (shared >= 10 || shared * 4 >= last - first + 1);
}

/** The slice's items in the order of its years; items that began earlier come first. */
export function sliceItems(items, slice) {
  const start = (item) => Math.max(item.years[0], slice.years[0]);
  return items.filter((item) => inSlice(item, slice.years))
    .sort((a, b) => start(a) - start(b) || a.years[1] - b.years[1]);
}

/** "1949" or "1945 to 1953" */
export function yearsText([first, last]) {
  return first === last ? String(first) : `${first} to ${last}`;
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

export function slicePage(root, slice, data) {
  const url = `${data.site.baseUrl}/slices/${slice.slug}/`;
  const title = `${slice.title} – ${data.site.title}`;
  const items = sliceItems(data.intake, slice);
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${text(title)}</title>
    <meta name="description" content="${attr(slice.summary)}">
    <!-- A sample: not linked from the site, and search engines are asked to skip it. -->
    <meta name="robots" content="noindex">
    <!-- mke:head -->
    <!-- /mke:head -->
    <link rel="stylesheet" href="/css/slices.css">
    <link rel="canonical" href="${attr(url)}">
    <meta property="og:title" content="${attr(title)}">
    <meta property="og:description" content="${attr(slice.summary)}">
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
            <h1 class="slice-title">${text(slice.title)}</h1>
${indent([
    ...gap(slice.gaps?.opening),
    ...notesLines(root, slice, data),
    ...shelfLines(items, slice),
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

function shelfLines(items, slice) {
  const [from, to] = slice.years;
  const decades = [];
  for (let year = from; year <= to; year += 10) decades.push(year);
  return [
    '<section class="slice-shelf">',
    '    <h2>On the shelves</h2>',
    '    <p class="slice-key">A bar marks the years a book covers. A dot marks the year a book or film came out.</p>',
    ...gap(slice.gaps?.shelf).map((line) => '    ' + line),
    '    <div class="slice-scale" aria-hidden="true"><div>',
    ...decades.map((year) => `        <span style="left: ${((year - from) / (to - from)) * 100}%">${year}</span>`),
    '    </div></div>',
    '    <ol>',
    ...items.flatMap((item) => itemLines(item, slice)).map((line) => '        ' + line),
    '    </ol>',
    ...(items.some((item) => item.type === 'music') ? [] : [
      '    <p class="slice-key">No records from these years are on the shelves yet.</p>',
      ...gap(slice.gaps?.records).map((line) => '    ' + line),
    ]),
    '</section>',
  ];
}

function itemLines(item, slice) {
  const slug = item.slug || MKE.slugify(item.title);
  const { left, width } = markPosition(item.years, slice.years);
  const mark = width ? `class="bar" style="left: ${left}%; width: ${width}%"` : `class="dot" style="left: ${left}%"`;
  const who = [item.type === 'movie' ? 'Film' : null, item.creator].filter(Boolean).join(' by ');
  return [
    `<li><a href="/intake/#${attr(encodeURIComponent(slug))}">`,
    item.cover
      ? `    <img src="${attr(MKE.photoUrl('/intake/covers/', item.cover))}" alt="" loading="lazy" decoding="async">`
      : `    <span class="no-cover" style="background: ${attr(item.spine || '#777')}"></span>`,
    `    <span class="slice-item"><span class="slice-item-title">${text(item.title)}</span>`,
    `        <span class="slice-item-detail">${text([who, yearsText(item.years)].filter(Boolean).join(', '))}</span></span>`,
    `    <span class="slice-line" aria-hidden="true"><span ${mark}></span></span>`,
    '</a></li>',
  ];
}
