#!/usr/bin/env node
// Writes generated files from the site's data. Zero dependencies, deterministic.
//
//   node scripts/build.mjs
//
// Outputs (commit them; GitHub Pages serves them as plain files):
//   data/index.json  every entry, normalized the same way as MKE.loadAll()
//   feed.xml         Atom feed of writing entries (drafts marked in the title)
//   sitemap.xml      nav pages and entry pages that exist on disk

import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MKE, fileForUrl, loadSiteData } from './lib/data.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Returns { relativePath: fileContents } for every generated file. */
export function buildOutputs(root = ROOT) {
  const data = loadSiteData(root);
  const entries = MKE.normalizeAll(data);
  return {
    'data/index.json': JSON.stringify(entries, null, 2) + '\n',
    'feed.xml': atomFeed(data.site, feedEntries(data.site, entries)),
    'sitemap.xml': sitemap(root, data.site, entries),
  };
}

export function writeOutputs(root = ROOT) {
  const outputs = buildOutputs(root);
  for (const [path, contents] of Object.entries(outputs)) writeFileSync(join(root, path), contents);
  return Object.keys(outputs);
}

// ---------- Atom feed ----------

function feedEntries(site, entries) {
  const types = site.types || {};
  return entries.filter((e) => types[e.type]?.feed && e.url && e.date);
}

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

function sitemap(root, site, entries) {
  const pages = new Map([['/', null]]);
  for (const item of site.nav || []) pages.set(item.path, null);
  for (const e of entries) {
    if (!e.url) continue;
    const latest = pages.get(e.url);
    if (!latest || (e.date && e.date > latest)) pages.set(e.url, e.date || latest || null);
  }
  const urls = [...pages.keys()].filter((u) => fileForUrl(root, u)).sort();
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) => sitemapUrl(site.baseUrl + u, pages.get(u))),
    '</urlset>',
  ];
  return lines.join('\n') + '\n';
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
  for (const path of writeOutputs()) console.log(`build: wrote ${path}`);
}
