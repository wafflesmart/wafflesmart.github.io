#!/usr/bin/env node
// Writes generated files from the site's data. Zero dependencies, deterministic.
//
//   node scripts/build.mjs
//
// Outputs (commit them; the web host serves them as plain files):
//   data/index.json  every entry, normalized the same way as MKE.loadAll()
//   feed.xml         Atom feed of writing entries (drafts marked in the title)
//   sitemap.xml      nav pages and entry pages that exist on disk
//   robots.txt       welcomes search engines and names the sitemap
//   *.html           every page gets the shared head and bar stamped in between
//                    <!-- mke:head --> and <!-- mke:bar --> markers (scripts/lib/chrome.mjs);
//                    index.html also gets its whole body (scripts/lib/home.mjs), output/index.html
//                    its lists (scripts/lib/output.mjs), projects/index.html its rows
//                    (scripts/lib/projects.mjs), and captures/index.html its photos
//                    or its list of trips (scripts/lib/captures.mjs)
//   captures/<trip>/index.html  one page per trip, once there are two or more; the page of a
//                    trip that is gone gets removed
//   series/, syllabi/, annotations/  made from templates/pages/ while their data file has entries,
//                    and removed when it is empty

import { mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MKE, feedEntries, fileForUrl, loadSiteData, menuItems } from './lib/data.mjs';
import { closingPhotoList } from './lib/output.mjs';
import { chromeContext, leftoverPages, pageUrl, stampPages } from './lib/chrome.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Returns { relativePath: fileContents } for every generated file. */
export function buildOutputs(root = ROOT) {
  const data = loadSiteData(root);
  const entries = MKE.normalizeAll(data);
  const ctx = chromeContext(data);
  return {
    'data/index.json': JSON.stringify(entries, null, 2) + '\n',
    'feed.xml': atomFeed(data.site, feedEntries(data.site, entries)),
    'sitemap.xml': sitemap(root, data, entries, ctx),
    'robots.txt': robots(data.site),
    ...(data.site.closingPhotos === 'daily' ? { 'data/closing-photos.json': JSON.stringify(closingPhotoList(data)) + '\n' } : {}),
    ...stampPages(root, ctx),
  };
}

/** Writes the files whose contents changed. Returns their paths. */
export function writeOutputs(root = ROOT) {
  const written = [];
  for (const [path, contents] of Object.entries(buildOutputs(root))) {
    const full = join(root, path);
    let current = null;
    try { current = readFileSync(full, 'utf8'); } catch { /* new file */ }
    if (current === contents) continue;
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
    written.push(path);
  }
  return written;
}

/** Removes pages whose trip or section is gone, and their folders when empty. Returns their paths. */
export function removeLeftovers(root = ROOT) {
  const leftover = leftoverPages(root, chromeContext(loadSiteData(root)));
  for (const page of leftover) {
    const folder = dirname(join(root, page));
    rmSync(join(root, page));
    if (!readdirSync(folder).length) rmdirSync(folder);
  }
  return leftover;
}

// ---------- Atom feed ----------

/** "2026-01" -> "2026-01-01T00:00:00Z" (Atom needs a full timestamp). */
export function atomDate(iso) {
  const [year, month = '01', day = '01'] = String(iso).split('-');
  return `${year}-${month}-${day}T00:00:00Z`;
}

/** Non-published entries get their status in brackets: "Title (draft)". */
export function feedTitle(entry) {
  if (!entry.status || entry.status === 'published') return entry.title;
  const label = (MKE.STATUS_LABELS[entry.status] || entry.status).toLowerCase();
  return `${entry.title} (${label})`;
}

function atomFeed(site, entries) {
  const base = site.baseUrl;
  const updated = entries.length ? atomDate(entries.map((e) => e.date).sort().at(-1)) : '1970-01-01T00:00:00Z';
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <title>${xml(site.title)}</title>`,
    site.description ? `  <subtitle>${xml(site.description)}</subtitle>` : null,
    `  <id>${xml(base)}/</id>`,
    `  <link href="${xml(base)}/"/>`,
    `  <link rel="self" href="${xml(base)}/feed.xml"/>`,
    `  <updated>${updated}</updated>`,
    `  <author><name>${xml(site.author)}</name></author>`,
    site.license ? `  <rights>${xml(site.license.name)}</rights>` : null,
    ...entries.flatMap((e) => atomEntry(base, e)),
    '</feed>',
  ];
  return lines.filter((l) => l !== null).join('\n') + '\n';
}

function atomEntry(base, entry) {
  const url = base + entry.url;
  return [
    '  <entry>',
    `    <title>${xml(feedTitle(entry))}</title>`,
    `    <id>${xml(url)}</id>`,
    `    <link href="${xml(url)}"/>`,
    `    <updated>${atomDate(entry.date)}</updated>`,
    entry.summary ? `    <summary>${xml(entry.summary)}</summary>` : null,
    ...entry.tags.map((tag) => `    <category term="${xml(tag)}"/>`),
    '  </entry>',
  ];
}

// ---------- sitemap ----------

function sitemap(root, data, entries, ctx) {
  const { site } = data;
  const pages = new Map([['/', null]]);
  for (const item of menuItems(data)) {
    for (const path of [item.path, ...(item.includes || [])]) pages.set(path, null);
  }
  for (const e of entries) {
    if (!e.url) continue;
    const url = e.url.split('#')[0]; // a place on a page, not a page of its own
    // A new photo changes the list of trips as well as its trip's page.
    for (const page of e.type === 'capture' ? new Set([url, site.types?.capture?.path || url]) : [url]) {
      const latest = pages.get(page);
      if (!latest || (e.date && e.date > latest)) pages.set(page, e.date || latest || null);
    }
  }
  const written = new Set([...Object.keys(ctx.trips), ...ctx.sections].map(pageUrl)); // may not be on disk yet
  const gone = new Set(leftoverPages(root, ctx).map(pageUrl)); // about to be removed
  const exists = (path) => written.has(path) || (!gone.has(path) && fileForUrl(root, path));
  const urls = [...pages.keys()].filter((u) => exists(u.split('?')[0])).sort();
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) => sitemapUrl(site.baseUrl + u, pages.get(u))),
    '</urlset>',
  ];
  return lines.join('\n') + '\n';
}

function robots(site) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${site.baseUrl}/sitemap.xml\n`;
}

function sitemapUrl(loc, lastmod) {
  const mod = lastmod ? `<lastmod>${xml(lastmod)}</lastmod>` : '';
  return `  <url><loc>${xml(loc)}</loc>${mod}</url>`;
}

function xml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------- main ----------

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const written = writeOutputs();
  for (const path of written) console.log(`build: wrote ${path}`);
  const removed = removeLeftovers();
  for (const path of removed) console.log(`build: removed ${path} (its trip or section is gone)`);
  if (!written.length && !removed.length) console.log('build: everything up to date');
}
