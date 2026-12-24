// The home page body: one photo, the site's one-line description with its words linked
// to the sections, and the newest item from Output, Research and Intake. Stamped into
// index.html by scripts/build.mjs.
//
// Choices live in data/site.json: "home" picks the photo and the linked words,
// "research" says where research lives (a page here, or a link to another site).

import { MKE } from './data.mjs';
import { attr, text } from './html.mjs';

const WRITING = new Set(['essay', 'comment', 'annotation', 'syllabus']);

/** The capture named in site.home.photo, else the newest landscape capture, else null. */
export function homePhoto(site, entries) {
  const captures = entries.filter((e) => e.type === 'capture' && e.display);
  const chosen = site.home?.photo && captures.find((e) => e.slug === site.home.photo);
  return chosen || captures.find((e) => e.width > e.height) || captures[0] || null;
}

/** Something being read now, else the newest dated item, else the first in the file. */
export function homeIntake(data) {
  const items = data.intake || [];
  const reading = items.find((i) => MKE.normalizeStatus(i.status) === 'reading');
  const dated = items.filter((i) => MKE.toISODate(i.date))
    .sort((a, b) => MKE.toISODate(b.date).localeCompare(MKE.toISODate(a.date)));
  return reading || dated[0] || items[0] || null;
}

export function homeLines(data) {
  const site = data.site;
  const entries = MKE.normalizeAll(data); // newest first
  // Pieces from the same month keep the order of posts.json, where new ones go on top.
  const place = new Map((data.posts || []).map((post, i) => [post.slug, i]));
  const readable = entries.filter((e) => e.url && e.date && e.status !== 'idea').sort((a, b) =>
    b.date.localeCompare(a.date) || (place.get(a.slug) ?? -1) - (place.get(b.slug) ?? -1));
  const items = [
    entryItem(site, readable.find((e) => WRITING.has(e.type))),
    researchItem(site, readable.find((e) => e.type === 'research')),
    intakeItem(homeIntake(data)),
  ];
  return [
    '<!-- mke:home -->',
    ...photoLines(site, homePhoto(site, entries)),
    '<div class="home-text">',
    `    <h1 class="statement">${linkedDescription(site)}</h1>`,
    '    <div class="home-recent">',
    ...items.flat().map((line) => '        ' + line),
    ...underConstructionLines(site).map((line) => '        ' + line),
    '    </div>',
    '</div>',
    '<!-- /mke:home -->',
  ];
}

/** The description, with each word in site.home.links turned into a link to its section. */
export function linkedDescription(site) {
  const description = site.description || site.title;
  const links = site.home?.links || {};
  const words = Object.keys(links).filter((word) => description.includes(word));
  if (!words.length) return text(description);
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  return description.split(pattern)
    .map((part) => (words.includes(part) ? `<a href="${attr(sectionUrl(site, links[part]))}">${text(part)}</a>` : text(part)))
    .join('');
}

/** "Under construction: A, b and c." Links the ones that already have a page. */
export function underConstructionLines(site) {
  const names = (site.underConstruction || []).map(({ label, path }) =>
    (path ? `<a href="${attr(path)}">${text(label)}</a>` : text(label)));
  if (!names.length) return [];
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return [`<p class="home-detail">Under construction: ${list}.</p>`];
}

/** Research can live on another site; every other section is a page here. */
function sectionUrl(site, path) {
  return site.research?.link && path === site.research.path ? site.research.link : path;
}

function photoLines(site, photo) {
  if (!photo) return [];
  const chosen = photo.slug === site.home?.photo;
  const alt = (chosen && site.home.photoAlt) || photo.summary;
  const ratio = photo.width && photo.height ? ` style="--ratio: ${(photo.width / photo.height).toFixed(4)}"` : '';
  return [
    `<figure class="home-photo"${ratio}>`,
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(alt)}" width="${photo.width}" height="${photo.height}" fetchpriority="high"></a>`,
    `    <figcaption>${text(photo.summary)}</figcaption>`,
    '</figure>',
  ];
}

/** "Essay, draft, Jan 2026" */
function entryItem(site, entry) {
  if (!entry) return [];
  const status = entry.status !== 'published' ? MKE.statusText(entry.status).toLowerCase() : '';
  return item({
    title: entry.title,
    href: entry.url,
    summary: entry.summary,
    detail: [site.types?.[entry.type]?.label || capitalize(entry.type), status, MKE.formatDate(entry.date)].filter(Boolean).join(', '),
  });
}

function researchItem(site, entry) {
  const { research } = site;
  if (!research?.link) return entryItem(site, entry);
  const host = new URL(research.link).hostname;
  return item({ title: research.linkText || research.label, href: research.link, detail: `${research.label}, on ${host}` });
}

/** "Book by Robert Dallek", with "reading now" when it is. */
function intakeItem(found) {
  if (!found) return [];
  const kind = capitalize(found.type || 'intake') + (found.creator ? ` by ${found.creator}` : '');
  const reading = MKE.normalizeStatus(found.status) === 'reading';
  return item({
    title: found.title,
    href: '/intake/#' + encodeURIComponent(found.slug || MKE.slugify(found.title)),
    summary: found.comment,
    detail: reading ? `${kind}, reading now` : kind,
    cover: MKE.photoUrl('/intake/covers/', found.cover),
  });
}

function item({ title, href, summary, detail, cover }) {
  return [
    `<article class="home-item${cover ? ' home-item--cover' : ''}">`,
    '    <div>',
    `        <h2><a href="${attr(href)}">${text(title)}</a></h2>`,
    summary ? `        <p class="home-summary">${text(summary)}</p>` : null,
    `        <p class="home-detail">${text(detail)}</p>`,
    '    </div>',
    cover ? `    <img src="${attr(cover)}" alt="" loading="lazy">` : null,
    '</article>',
  ].filter((line) => line !== null);
}

function capitalize(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
