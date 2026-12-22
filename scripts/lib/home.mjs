// The home page body: one photo, the site's one-line description, then the newest
// item from Output, Research and Intake. Stamped into index.html by scripts/build.mjs.
//
// Choices live in data/site.json: "home" picks the photo, "research" says where
// research lives (a page here, or a link to another site).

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
  return [
    '<!-- mke:home -->',
    ...photoLines(site, homePhoto(site, entries)),
    `<h1 class="home-line">${text(site.description || site.title)}</h1>`,
    '<div class="home-list">',
    ...indent(entryRow(navLabel(site, '/output/', 'Output'), '/output/', readable.find((e) => WRITING.has(e.type)))),
    ...indent(researchRow(site, readable.find((e) => e.type === 'research'))),
    ...indent(intakeRow(navLabel(site, '/intake/', 'Intake'), homeIntake(data))),
    '</div>',
    '<!-- /mke:home -->',
  ];
}

function photoLines(site, photo) {
  if (!photo) return [];
  const chosen = photo.slug === site.home?.photo;
  const alt = (chosen && site.home.photoAlt) || photo.summary;
  const label = navLabel(site, '/captures/', 'Captures');
  return [
    '<figure class="home-photo">',
    `    <a href="${attr(photo.url)}"><img src="${attr(photo.display)}" alt="${attr(alt)}" width="${photo.width}" height="${photo.height}" fetchpriority="high"></a>`,
    `    <figcaption><span>${text(photo.summary)}</span> <a href="${attr(photo.url)}">${text(label)} <span aria-hidden="true">→</span></a></figcaption>`,
    '</figure>',
  ];
}

function entryRow(label, path, entry) {
  if (!entry) return [];
  const status = entry.status && entry.status !== 'published' ? MKE.statusText(entry.status) : '';
  return row(label, path, {
    title: entry.title,
    href: entry.url,
    summary: entry.summary,
    detail: [MKE.formatDate(entry.date), status].filter(Boolean).join(' · '),
  });
}

function researchRow(site, entry) {
  const research = site.research || { label: 'Research', path: '/series/' };
  if (!research.link) return entryRow(research.label, research.path, entry);
  return row(research.label, research.link, {
    title: research.linkText || new URL(research.link).hostname,
    href: research.link,
  });
}

function intakeRow(label, item) {
  if (!item) return [];
  const reading = MKE.normalizeStatus(item.status) === 'reading';
  return row(label, '/intake/', {
    title: item.title,
    href: '/intake/',
    summary: item.comment,
    detail: [item.creator, reading ? 'Reading now' : ''].filter(Boolean).join(' · '),
    cover: MKE.photoUrl('/intake/covers/', item.cover),
  });
}

function row(label, path, { title, href, summary, detail, cover }) {
  return [
    '<section class="home-row">',
    `    <h2><a href="${attr(path)}">${text(label)}</a></h2>`,
    '    <div class="home-item">',
    cover ? `        <img src="${attr(cover)}" alt="" loading="lazy">` : null,
    '        <div>',
    `            <p class="home-title"><a href="${attr(href)}">${text(title)}</a></p>`,
    summary ? `            <p class="home-summary">${text(summary)}</p>` : null,
    detail ? `            <p class="home-detail">${text(detail)}</p>` : null,
    '        </div>',
    '    </div>',
    '</section>',
  ].filter((line) => line !== null);
}

function navLabel(site, path, fallback) {
  return (site.nav || []).find((item) => item.path === path)?.label || fallback;
}

function indent(lines) {
  return lines.map((line) => '    ' + line);
}
