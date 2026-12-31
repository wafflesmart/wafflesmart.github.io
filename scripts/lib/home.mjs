// The home page body: one tall photo, the name, the contents list (which is the menu),
// and a closing photo. Stamped into index.html by scripts/build.mjs.
//
// Choices live in data/site.json: "nav" gives the rows and the line under each one (without
// one, Captures says where its photos are from), and "home" picks the two photos. The Projects
// row comes from data/projects.json (projects.mjs).

import { MKE, menuItems } from './data.mjs';
import { attr, contentsRow, text } from './html.mjs';
import { closingPhoto, closingPhotoLines, creditLine, dailyScript, outputCount, photoAlt } from './output.mjs';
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
    `    <h1>${text(site.title)}</h1>`,
    ...(site.description ? [`    <p class="home-line">${text(site.description)}</p>`] : []),
    '    <nav id="contents" aria-label="Contents">',
    '        <ol class="contents">',
    ...rows.map((line) => '            ' + line),
    '        </ol>',
    '    </nav>',
    ...closingPhotoLines(closingPhoto(data, '/')).map((line) => '    ' + line),
    '    ' + creditLine(data),
    ...dailyScript(site).map((line) => '    ' + line),
    '</div>',
    '<!-- /mke:home -->',
  ];
}

function photoLines(data, photo) {
  if (!photo) return [];
  return [
    '<figure class="home-photo">',
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(photoAlt(data, photo))}" width="${photo.width}" height="${photo.height}" fetchpriority="high"></a>`,
    `    <figcaption>${text(photo.summary)}</figcaption>`,
    '</figure>',
  ];
}

