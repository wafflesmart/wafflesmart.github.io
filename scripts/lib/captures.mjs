// The Captures pages. Stamped or written by scripts/build.mjs, so the photos show without any
// script; js/captures.js adds the full-window viewer.
//
// While there is one trip, captures/index.html shows all of its photos, by place. With more,
// it is one card per trip, all on one screen, and each trip has a page of its own at
// captures/<name>/index.html, written whole by the build (MKE.tripSlugs in js/site.js gives
// the names).
//
// A trip is every photo with the same "section" in captures/photos/photos.json. Its title and
// dates come from its photos. "trips" in data/site.json can give a trip its own title, say
// which place comes first, or choose the photo on its card.

import { MKE } from './data.mjs';
import { attr, joinWords, text } from './html.mjs';
import { creditLine } from './output.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** How wide a row of photos should be for its height. Lower means larger photos. */
const ROW_WINDOW = 2.4;

/**
 * [{ id, slug, title, dates, count, cover, places: [{ id, name, photos }] }], newest trip first.
 * Photos with no trip come last.
 */
export function groupTrips(photos, settings = {}) {
  const bySection = new Map();
  for (const photo of MKE.shownPhotos(photos)) {
    const section = MKE.tripSection(photo);
    if (!bySection.has(section)) bySection.set(section, []);
    bySection.get(section).push(photo);
  }
  const slugs = MKE.tripSlugs(photos);
  const trips = [...bySection].map(([section, list]) =>
    ({ slug: slugs[section], ...makeTrip(section, list, settings[section] || {}) }));
  return trips.sort((a, b) => !a.section - !b.section || b.start.localeCompare(a.start));
}

function makeTrip(section, photos, { title, places: order = [], cover }) {
  const sorted = photos
    .map((photo) => ({ photo, date: MKE.toISODate(photo.date) || '' }))
    .sort((a, b) => a.date.localeCompare(b.date)); // stable: the same day keeps the file's order
  const byDate = sorted.map(({ photo }) => photo);
  const start = sorted[0].date;
  const id = section ? `trip-${MKE.slugify(section)}` : 'other-photos';
  const groups = new Map(order.map((name) => [name, []]));
  for (const { photo } of sorted) {
    const name = photo.location || '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(photo);
  }
  const places = [...groups].filter(([, list]) => list.length)
    .map(([name, list]) => ({ id: `${id}-${MKE.slugify(name) || 'elsewhere'}`, name, photos: list }));
  const names = places.map((place) => place.name).filter(Boolean);
  return {
    id,
    section,
    start,
    title: title || (section ? joinWords(names) || section : 'Other photos'),
    dates: section ? monthSpan(start, sorted.at(-1).date) : '',
    count: photos.length,
    cover: byDate.find((photo) => photoId(photo) === cover) || byDate.find((photo) => photo.width > photo.height) || byDate[0],
    places,
  };
}

/** The photo's name in addresses. */
function photoId(photo) {
  return photo.id || MKE.slugify(photo.file);
}

/** "Nov 2025", "Nov to Dec 2025", "Dec 2025 to Jan 2026" */
export function monthSpan(from, to) {
  const [y1, m1] = from.split('-');
  const [y2, m2] = to.split('-');
  const name = (year, month) => (month ? `${MONTHS[month - 1]} ${year}` : year);
  if (y1 === y2 && m1 === m2) return name(y1, m1);
  if (y1 === y2 && m1 && m2) return `${MONTHS[m1 - 1]} to ${name(y2, m2)}`;
  return `${name(y1, m1)} to ${name(y2, m2)}`;
}

/**
 * Splits photo shapes (width / height) into rows, in order, so each row's total is close to
 * the target. Every row fills the page at one height, so nothing is cropped.
 * Returns [[index, ...], ...].
 */
export function rowsFor(ratios, target) {
  const best = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= ratios.length; end++) {
    let sum = 0;
    best[end] = { cost: Infinity, from: 0 };
    for (let from = end - 1; from >= 0; from--) {
      sum += ratios[from];
      const cost = best[from].cost + Math.log(sum / target) ** 2;
      // On a tie the wider group goes last, so a set opens on its larger photo.
      if (cost < best[end].cost + 1e-9) best[end] = { cost, from };
    }
  }
  const rows = [];
  for (let end = ratios.length; end > 0; end = best[end].from) {
    rows.unshift(Array.from({ length: end - best[end].from }, (_, i) => best[end].from + i));
  }
  return rows;
}

/** For each photo: its share of its row's width, and how many gaps the row has. */
function shares(ratios, target) {
  const out = [];
  for (const row of rowsFor(ratios, target)) {
    const sum = row.reduce((total, i) => total + ratios[i], 0);
    for (const i of row) out[i] = { share: (ratios[i] / sum).toFixed(4), gaps: row.length - 1 };
  }
  return out;
}

export function capturesLines(data) {
  const trips = groupTrips(data.photos, data.site.trips);
  return [
    '<!-- mke:captures -->',
    ...(trips.length > 1 ? tripListLines(trips) : trips.flatMap((trip) => tripLines(trip))),
    ...(trips.length ? [] : ['<p class="trip-head">No photos yet.</p>']),
    '<!-- /mke:captures -->',
  ];
}

/** The line under Captures on the home page, when "nav" in data/site.json gives no text. */
export function capturesText(data) {
  const trips = groupTrips(data.photos, data.site.trips).filter((trip) => trip.section);
  if (!trips.length) return '';
  if (trips.length > 1) return `Photographs from ${trips.length} trips`;
  return `Photographs from ${joinWords(placeNames(trips[0])) || trips[0].title}`;
}

function placeNames(trip) {
  return trip.places.map((place) => place.name).filter(Boolean);
}

function photographs(count) {
  return `${count} photograph${count === 1 ? '' : 's'}`;
}

// ---------- the list of trips ----------

function tripListLines(trips) {
  return [
    '<ol class="contents trip-list">',
    ...trips.flatMap((trip, i) => [
      '<li>',
      `    ${coverImage(trip.cover, i === 0)}`,
      '    <div class="trip-row">',
      `        <a href="/captures/${attr(trip.slug)}/"><span class="contents-name">${text(trip.title)}</span>` +
        `<span class="contents-dots" aria-hidden="true"></span><span class="contents-count">${trip.count}</span></a>`,
      ...(trip.dates ? [`        <p>${text(trip.dates)}</p>`] : []),
      '    </div>',
      '</li>',
    ]).map((line) => '    ' + line),
    '</ol>',
  ];
}

function coverImage(photo, first) {
  const display = MKE.photoUrl('/photos/', photo.display);
  const thumb = MKE.photoUrl('/photos/', photo.thumb);
  const srcset = thumb && photo.thumbWidth
    ? ` srcset="${attr(thumb)} ${photo.thumbWidth}w, ${attr(display)} ${photo.width}w" sizes="(max-width: 47.99rem) 90vw, 30vw"`
    : '';
  return `<img class="trip-cover" src="${attr(thumb || display)}"${srcset} alt="${attr(photo.alt || MKE.placeDate(photo))}"` +
    ` width="${photo.width}" height="${photo.height}"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

// ---------- a trip's own page ----------

/** In every trip page, so the build can tell the ones it wrote from other files. */
export const TRIP_MARKER = '<!-- mke:trip -->';

/**
 * { "captures/<name>/index.html": html } for every trip, or {} while there is only one.
 * The shared head and bar are stamped in afterwards, as on any other page (chrome.mjs).
 */
export function tripPages(data) {
  const trips = groupTrips(data.photos, data.site.trips);
  if (trips.length < 2) return {};
  return Object.fromEntries(trips.map((trip, i) =>
    [`captures/${trip.slug}/index.html`, tripPage(data, trip, trips[i - 1], trips[i + 1])]));
}

function named(trip) {
  return [trip.title, trip.dates].filter(Boolean).join(', ');
}

function tripPage(data, trip, previous, next) {
  const { site } = data;
  const title = `${named(trip)} – ${site.title}`;
  const places = joinWords(placeNames(trip));
  const description = [places ? `Photographs from ${places}` : 'Photographs', trip.dates].filter(Boolean).join(', ') + '.';
  const link = (label, other) => (other
    ? [`    <p><span class="piece-nav-label">${label}</span> <a href="/captures/${attr(other.slug)}/">${text(named(other))}</a></p>`]
    : []);
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '    <meta charset="UTF-8">',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `    <title>${text(title)}</title>`,
    `    <meta name="description" content="${attr(description)}">`,
    '    <!-- mke:head -->',
    '    <!-- /mke:head -->',
    '    <link rel="stylesheet" href="/css/captures.css">',
    '    <link rel="canonical" href="">',
    `    <meta property="og:title" content="${attr(title)}">`,
    `    <meta property="og:description" content="${attr(description)}">`,
    '    <meta property="og:type" content="website">',
    '    <meta property="og:url" content="">',
    '</head>',
    '<body>',
    '    <div class="container">',
    '        <!-- mke:bar -->',
    '        <!-- /mke:bar -->',
    '',
    '        <main id="main" class="main captures">',
    ...[
      TRIP_MARKER,
      ...tripLines(trip, true),
      '<nav class="piece-nav trip-nav" aria-label="More trips">',
      ...link('Previous', previous),
      ...link('Next', next),
      '    <p><a href="/captures/">All trips</a></p>',
      '</nav>',
      '<!-- /mke:trip -->',
      '',
      creditLine(data),
    ].map((line) => (line ? '            ' + line : line)),
    '        </main>',
    '    </div>',
    '',
    '    <script src="/js/site.js"></script>',
    '    <script src="/js/captures.js"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** One trip's photos. On /captures/ its head is a quiet line; on its own page it is the page's title. */
function tripLines(trip, ownPage = false) {
  const several = placeNames(trip).length > 1;
  const [title, place] = ownPage ? ['h1', 'h2'] : ['h2', 'h3'];
  return [
    `<section class="trip" id="${attr(trip.id)}" aria-labelledby="${attr(trip.id)}-title">`,
    `    <header class="trip-head${ownPage ? '' : ' trip-head--only'}">`,
    `        <${title} id="${attr(trip.id)}-title">${several ? linkedTitle(trip) : text(trip.title)}</${title}>`,
    `        <p>${trip.dates ? `${text(trip.dates)}. ` : ''}${photographs(trip.count)}.` +
      `${ownPage ? ' <a href="/captures/">All trips</a>' : ''}</p>`,
    '    </header>',
    ...(ownPage && several ? jumpLines(trip) : []),
    ...trip.places.flatMap((group, i) => placeLines(group, several && place, i === 0)).map((line) => '    ' + line),
    '</section>',
  ];
}

/** Links to each place's photos, at the top of a trip's own page. */
function jumpLines(trip) {
  const links = trip.places.filter((place) => place.name)
    .map((place) => `<li><a href="#${attr(place.id)}">${text(place.name)}</a></li>`);
  return ['    <nav aria-label="Places">', `        <ul class="trip-jump">${links.join('')}</ul>`, '    </nav>'];
}

/** The trip's title, with each place name in it linked to that place's photos. */
function linkedTitle(trip) {
  const ids = new Map(trip.places.filter((p) => p.name).map((p) => [p.name, p.id]));
  const names = [...ids.keys()].sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return trip.title.split(new RegExp(`(${names.join('|')})`))
    .map((part) => (ids.has(part) ? `<a href="#${attr(ids.get(part))}">${text(part)}</a>` : text(part)))
    .join('');
}

function placeLines(place, heading, first) {
  const ratios = place.photos.map((photo) => photo.width / photo.height);
  const inWindow = shares(ratios, ROW_WINDOW);
  return [
    ...(heading && place.name ? [`<${heading} class="trip-place" id="${attr(place.id)}">${text(place.name)}</${heading}>`] : []),
    '<div class="trip-photos">',
    ...place.photos.map((photo, i) => '    ' + photoLink(photo, inWindow[i], first && i === 0)),
    '</div>',
  ];
}

/** Opens the large copy on its own; js/captures.js opens it in the viewer instead. */
function photoLink(photo, inWindow, first) {
  const caption = [MKE.placeDate(photo), (photo.caption || '').trim()].filter(Boolean).join('. ');
  const display = MKE.photoUrl('/photos/', photo.display);
  const thumb = MKE.photoUrl('/photos/', photo.thumb);
  const srcset = thumb && photo.thumbWidth
    ? ` srcset="${attr(thumb)} ${photo.thumbWidth}w, ${attr(display)} ${photo.width}w"` +
      ` sizes="(max-width: 47.99rem) ${Math.round(33 * Math.max(1, photo.width / photo.height))}vw, ${Math.round(inWindow.share * 100)}vw"`
    : '';
  const full = MKE.photoUrl('/photos/', photo.full);
  return `<a href="${attr(display)}" id="${attr(photoId(photo))}" data-caption="${attr(caption)}"` +
    (full ? ` data-full="${attr(full)}" data-full-width="${photo.fullWidth}"` : '') +
    ` style="--share: ${inWindow.share}; --gaps: ${inWindow.gaps}">` +
    `<img src="${attr(display)}"${srcset} alt="${attr(photo.alt || caption)}" width="${photo.width}" height="${photo.height}"` +
    `${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></a>`;
}
