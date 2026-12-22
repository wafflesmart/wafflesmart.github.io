// The Captures page body: published photos grouped by trip, then by place. Stamped into
// captures/index.html by scripts/build.mjs, so the photos show without any script;
// js/captures.js adds the full-window viewer.
//
// A trip is every photo with the same "section" in captures/photos/photos.json. Its title and
// dates come from its photos. "trips" in data/site.json can give a trip its own title or say
// which place comes first.

import { MKE } from './data.mjs';
import { attr, text } from './html.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const NO_TRIP = new Set(['', 'unsorted', 'undated']);

/** How wide a row of photos should be for its height. Lower means larger photos. */
const ROW_WINDOW = 2.4;
const ROW_PHONE = 1;

/**
 * [{ id, title, dates, places: [{ id, name, photos }] }], newest trip first.
 * Photos with no trip come last.
 */
export function groupTrips(photos, settings = {}) {
  const bySection = new Map();
  for (const photo of MKE.publishedPhotos(photos)) {
    if (!photo.display || !photo.width || !photo.height) continue;
    const section = NO_TRIP.has(photo.section || '') ? '' : photo.section;
    if (!bySection.has(section)) bySection.set(section, []);
    bySection.get(section).push(photo);
  }
  const trips = [...bySection].map(([section, list]) => makeTrip(section, list, settings[section] || {}));
  return trips.sort((a, b) => !a.section - !b.section || b.start.localeCompare(a.start));
}

function makeTrip(section, photos, { title, places: order = [] }) {
  const sorted = photos
    .map((photo) => ({ photo, date: MKE.toISODate(photo.date) || '' }))
    .sort((a, b) => a.date.localeCompare(b.date)); // stable: the same day keeps the file's order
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
    places,
  };
}

/** "Berlin and Paris", "A, B and C" */
function joinWords(words) {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0] || '';
}

/** "November 2025", "November to December 2025", "December 2025 to January 2026" */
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
    ...tripIndexLines(trips),
    ...trips.flatMap((trip, i) => tripLines(trip, i === 0)),
    ...(trips.length ? [] : ['<p class="trip-head">No photos yet.</p>']),
    '<!-- /mke:captures -->',
  ];
}

/** Links to each trip, once there is more than one. */
function tripIndexLines(trips) {
  if (trips.length < 2) return [];
  return [
    '<nav class="trip-index" aria-label="Trips">',
    ...trips.map((trip) => `    <a href="#${attr(trip.id)}">${text([trip.title, trip.dates].filter(Boolean).join(', '))}</a>`),
    '</nav>',
  ];
}

function tripLines(trip, first) {
  const named = trip.places.filter((place) => place.name).length > 1;
  return [
    `<section class="trip" id="${attr(trip.id)}" aria-labelledby="${attr(trip.id)}-title">`,
    '    <header class="trip-head">',
    `        <h2 class="statement" id="${attr(trip.id)}-title">${named ? linkedTitle(trip) : text(trip.title)}</h2>`,
    ...(trip.dates ? [`        <p>${text(trip.dates)}</p>`] : []),
    '    </header>',
    ...trip.places.flatMap((place, i) => placeLines(place, named, first && i === 0)).map((line) => '    ' + line),
    '</section>',
  ];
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

function placeLines(place, named, first) {
  const ratios = place.photos.map((photo) => photo.width / photo.height);
  const inWindow = shares(ratios, ROW_WINDOW);
  const onPhone = shares(ratios, ROW_PHONE);
  return [
    ...(named && place.name ? [`<h3 class="trip-place" id="${attr(place.id)}">${text(place.name)}</h3>`] : []),
    '<div class="trip-photos">',
    ...place.photos.map((photo, i) => '    ' + photoLink(photo, inWindow[i], onPhone[i], first && i === 0)),
    '</div>',
  ];
}

/** Opens the large copy on its own; js/captures.js opens it in the viewer instead. */
function photoLink(photo, inWindow, onPhone, first) {
  const caption = [MKE.placeDate(photo), (photo.caption || '').trim()].filter(Boolean).join('. ');
  const display = MKE.photoUrl('/photos/', photo.display);
  const thumb = MKE.photoUrl('/photos/', photo.thumb);
  const srcset = thumb && photo.thumbWidth
    ? ` srcset="${attr(thumb)} ${photo.thumbWidth}w, ${attr(display)} ${photo.width}w"` +
      ` sizes="(max-width: 768px) ${Math.round(onPhone.share * 100)}vw, ${Math.round(inWindow.share * 100)}vw"`
    : '';
  return `<a href="${attr(display)}" id="${attr(photo.id || MKE.slugify(photo.file))}" data-caption="${attr(caption)}"` +
    ` style="--share: ${inWindow.share}; --gaps: ${inWindow.gaps}; --phone-share: ${onPhone.share}; --phone-gaps: ${onPhone.gaps}">` +
    `<img src="${attr(display)}"${srcset} alt="${attr(photo.alt || caption)}" width="${photo.width}" height="${photo.height}"` +
    `${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></a>`;
}
