// The home page body: one tall photo, the name (a link to About), the contents list
// (which is the menu), and a strip of small photos. It fits one screen (css/home.css). Stamped into index.html by scripts/build.mjs.
//
// Choices live in data/site.json: "nav" gives the rows and the line under each one (without
// one, Captures says where its photos are from), and "home" picks the tall photo and the first one in the strip. The Projects
// row comes from data/projects.json (projects.mjs).

import { MKE, menuItems } from './data.mjs';
import { attr, contentsRow, text } from './html.mjs';
import { creditLine, dailyScript, outputCount, photoAlt, stripPhotos } from './output.mjs';
import { projectsRow } from './projects.mjs';

/** The capture named in site.home.photo, else the newest landscape capture, else null. */
export function homePhoto(site, entries) {
  const captures = entries.filter((e) => e.type === 'capture' && e.display);
  const chosen = site.home?.photo && captures.find((e) => e.slug === site.home.photo);
  return chosen || captures.find((e) => e.width > e.height) || captures[0] || null;
}

/** How much each section holds, by its path in the menu. A section with no count gets none. */
export function sectionCounts(data) {
  return {
    '/output/': outputCount(data),
    '/captures/': MKE.publishedPhotos(data.photos).length,
    '/intake/': (data.intake || []).length,
  };
}

export function homeLines(data) {
  const { site } = data;
  const counts = sectionCounts(data);
  const rows = menuItems(data).flatMap((item) => contentsRow({
    label: item.label,
    href: item.path,
    count: counts[item.path],
    detail: item.text, // one plain line under a name, only if "nav" gives one
    ...(item.path === '/projects/' ? { count: projectsRow(data).count } : {}),
  }));
  return [
    '<!-- mke:home -->',
    ...photoLines(data, homePhoto(site, MKE.normalizeAll(data))),
    '<div class="home-text">',
    `    <h1><a href="/about/">${text(site.title)}</a></h1>`,
    '    <nav id="contents" aria-label="Contents">',
    '        <ol class="contents">',
    ...rows.map((line) => '            ' + line),
    '        </ol>',
    '    </nav>',
    ...stripLines(stripPhotos(data)).map((line) => '    ' + line),
    '    ' + creditLine(data, { tags: false }),
    ...dailyScript(site).map((line) => '    ' + line),
    '</div>',
    '<!-- /mke:home -->',
  ];
}

/** Small photos in one row. With "closingPhotos": "daily", js/closing.js picks new ones each day. */
function stripLines(photos) {
  if (!photos.length) return [];
  return [
    '<ul class="home-strip" aria-label="Photos from Captures">',
    ...photos.map((photo) =>
      `    <li><a href="${attr(photo.url)}"><img src="${attr(photo.thumb)}" alt="${attr(photo.alt)}" decoding="async"></a></li>`),
    '</ul>',
  ];
}

function photoLines(data, photo) {
  if (!photo) return [];
  // Which part of the tall photo the phone's wide band shows; each photo needs its own.
  const crop = data.site.home?.phoneCrop ? ` style="--phone-crop: ${attr(data.site.home.phoneCrop)}"` : '';
  return [
    '<figure class="home-photo">',
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(photoAlt(data, photo))}" width="${photo.width}" height="${photo.height}" fetchpriority="high"${crop}></a>`,
    `    <figcaption>${text(photo.summary)}</figcaption>`,
    '</figure>',
  ];
}

