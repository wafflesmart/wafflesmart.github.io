#!/usr/bin/env node
// Checks the site's data and links. Zero dependencies.
//
//   node scripts/check-site.mjs          exits 1 and lists problems if any
//
// Checks: every data file matches its schema in schemas/; every tag used is in
// tags.json; every series referenced exists; slugs are unique; writing entries
// have a page folder; covers and photos exist; internal href/src links in all
// *.html files resolve; every page's stamped head and bar match data/site.json; each trip
// has its page, and no page is left from a trip or a section that is gone.
//
// A project in data/projects.json may point to a page that is not here yet. That is listed
// as a note and does not fail the check.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validate, schemaLoader } from './lib/schema.mjs';
import { MKE, SCHEMAS, SITE_FILE, fileForUrl, readJSON, shownProjects, sourcePaths } from './lib/data.mjs';
import { chromeContext, htmlPages, isTemplate, leftoverPages, stalePages } from './lib/chrome.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WRITING_SOURCES = ['posts', 'syllabi', 'annotations'];

/** Runs every check. Returns a list of plain-language problems. */
export function runChecks(root = ROOT) {
  const errors = [];
  const data = loadForCheck(root, errors);
  if (!data.site) return errors;
  checkSchemas(root, data, errors);
  checkTags(data, errors);
  checkSeries(data, errors);
  checkSlugs(data, errors);
  checkPageFolders(root, data, errors);
  checkImages(root, data, errors);
  checkHomePhoto(data, errors);
  checkTrips(data, errors);
  checkHtmlLinks(root, data, errors);
  checkChrome(root, data, errors);
  return errors;
}

/** Things worth knowing that are not problems: shown projects whose page is not here yet. */
export function siteNotes(root = ROOT) {
  return missingProjects(root, loadForCheck(root, []))
    .map(({ slug, url }) => `project "${slug}" points to ${url}, which is not in this copy of the site yet`);
}

function missingProjects(root, data) {
  return shownProjects(data).filter(({ url }) => isInternal(url) && !fileForUrl(root, url));
}

function loadForCheck(root, errors) {
  const data = {};
  try {
    data.site = readJSON(root, SITE_FILE);
  } catch (err) {
    errors.push(`${SITE_FILE}: cannot read (${err.message})`);
    return data;
  }
  data.paths = sourcePaths(data.site);
  for (const [name, path] of Object.entries(data.paths)) {
    if (name === 'site') continue;
    try {
      data[name] = readJSON(root, path);
    } catch (err) {
      errors.push(`${path}: cannot read (${err.message})`);
    }
  }
  return data;
}

function checkSchemas(root, data, errors) {
  const load = schemaLoader(join(root, 'schemas'));
  for (const [name, schemaFile] of Object.entries(SCHEMAS)) {
    if (data[name] === undefined) continue;
    for (const problem of validate(load(schemaFile), data[name], load)) {
      errors.push(`${data.paths[name]}: ${problem}`);
    }
  }
}

/** [{ where, item }] for every item in every array source. */
function allItems(data) {
  const rows = [];
  for (const name of ['posts', 'photos', 'bookshelf', 'intake', 'series', 'syllabi', 'annotations']) {
    (Array.isArray(data[name]) ? data[name] : []).forEach((item, i) => {
      rows.push({ name, where: `${data.paths[name]}[${i}]`, item });
    });
  }
  return rows;
}

function checkTags(data, errors) {
  const known = data.tags || {};
  for (const { where, item } of allItems(data)) {
    for (const tag of item.tags || []) {
      if (!(tag in known)) errors.push(`${where}: tag "${tag}" is not in tags.json`);
    }
  }
}

function checkSeries(data, errors) {
  const series = new Map((data.series || []).map((s) => [s.slug, s]));
  for (const { where, item } of allItems(data)) {
    if (!item.series) continue;
    const found = series.get(item.series);
    if (!found) errors.push(`${where}: series "${item.series}" is not in data/series.json`);
    else if (item.part && !(found.parts || []).some((p) => p.part === item.part)) {
      errors.push(`${where}: series "${item.series}" has no part ${item.part}`);
    }
  }
  const writingSlugs = new Set(WRITING_SOURCES.flatMap((n) => (data[n] || []).map((x) => x.slug)));
  for (const s of data.series || []) {
    for (const part of s.parts || []) {
      if (part.slug && !writingSlugs.has(part.slug)) {
        errors.push(`data/series.json: "${s.slug}" part ${part.part} points to "${part.slug}", which is not a writing entry`);
      }
    }
  }
}

function checkSlugs(data, errors) {
  // Writing shares one URL space, so its slugs must be unique across files.
  reportDuplicates('writing', WRITING_SOURCES.flatMap((n) => (data[n] || []).map((x) => x.slug)), errors);
  reportDuplicates('data/series.json', (data.series || []).map((x) => x.slug), errors);
  reportDuplicates('data/projects.json', (data.projects || []).map((x) => x.slug), errors);
  reportDuplicates('photos', (data.photos || []).map((x) => x.file), errors);
  reportDuplicates('bookshelf', (data.bookshelf || []).map((x) => x.file), errors);
  reportDuplicates('intake', (data.intake || []).map((x) => x.slug || MKE.slugify(x.title)), errors);
}

function reportDuplicates(label, values, errors) {
  const seen = new Set();
  for (const value of values) {
    if (value && seen.has(value)) errors.push(`${label}: "${value}" is used more than once`);
    seen.add(value);
  }
}

function checkPageFolders(root, data, errors) {
  for (const entry of MKE.normalizeAll(data)) {
    if (!writingTypes(data.site).has(entry.type) || !entry.url) continue;
    if (!fileForUrl(root, entry.url)) errors.push(`${entry.type} "${entry.slug}": page ${entry.url} does not exist`);
  }
}

function writingTypes(site) {
  return new Set(Object.entries(site.types || {}).filter(([, t]) => t.feed).map(([key]) => key));
}

function checkImages(root, data, errors) {
  const shared = data.site.shareImage?.path;
  if (shared) requireFile(root, shared.slice(1), `${SITE_FILE} shareImage`, errors);
  (data.intake || []).forEach((item, i) => {
    if (item.cover) requireFile(root, `intake/covers/${item.cover}`, `${data.paths.intake}[${i}]`, errors);
  });
  checkPhotoCatalog(root, data, 'photos', 'photos', errors);
  checkPhotoCatalog(root, data, 'bookshelf', 'photos/bookshelf', errors);
}

/**
 * Published photos are served as two stripped copies, thumb and display, with paths
 * relative to the catalog's folder. "file" is the original's name and is never served.
 * Drafts have no copies yet and are not shown, so they are skipped.
 */
function checkPhotoCatalog(root, data, name, folder, errors) {
  (data[name] || []).forEach((photo, i) => {
    if (photo.status === 'draft' || photo.status === 'approved') return;
    const where = `${data.paths[name]}[${i}]`;
    for (const key of ['thumb', 'display', 'full']) {
      if (!photo[key]) errors.push(`${where}: published photo has no ${key} (run the photo intake)`);
      else requireFile(root, `${folder}/${photo[key]}`, where, errors);
    }
  });
}

function checkHomePhoto(data, errors) {
  const captures = MKE.normalizeAll(data).filter((e) => e.type === 'capture');
  const { photo, closingPhoto } = data.site.home || {};
  if (photo && !captures.some((e) => e.slug === photo)) {
    errors.push(`${SITE_FILE}: home photo "${photo}" is not a published capture`);
  }
  if (closingPhoto && !captures.some((e) => e.slug === closingPhoto && e.width > e.height)) {
    errors.push(`${SITE_FILE}: home closingPhoto "${closingPhoto}" is not a published landscape capture`);
  }
}

function checkTrips(data, errors) {
  const sections = new Set((data.photos || []).map((photo) => photo.section));
  for (const [section, { cover }] of Object.entries(data.site.trips || {})) {
    if (!sections.has(section)) errors.push(`${SITE_FILE}: trip "${section}" is not a section in ${data.paths.photos}`);
    else if (cover && !MKE.shownPhotos(data.photos).some((p) => p.section === section && (p.id || MKE.slugify(p.file)) === cover)) {
      errors.push(`${SITE_FILE}: trip "${section}" cover "${cover}" is not a published photo of that trip`);
    }
  }
}

function requireFile(root, path, where, errors) {
  if (!existsSync(join(root, path))) errors.push(`${where}: file ${path} does not exist`);
}

// ---------- HTML links ----------

function checkHtmlLinks(root, data, errors) {
  const awaited = new Set(missingProjects(root, data).map((project) => project.url));
  for (const page of htmlPages(root)) {
    const html = readFileSync(join(root, page), 'utf8');
    if (!html.includes('<meta name="viewport"')) errors.push(`${page}: no viewport tag, so phones show it tiny`);
    for (const link of internalLinks(html)) {
      if (isTemplate(html) && link.includes('{{')) continue; // placeholder in a scaffolding source
      if (awaited.has(link)) continue; // see siteNotes
      const url = new URL(link, 'https://site.invalid/' + page).pathname;
      if (!fileForUrl(root, url)) errors.push(`${page}: link "${link}" does not resolve`);
    }
  }
}

/** Every page's stamped head and bar must match what the build would write. */
function checkChrome(root, data, errors) {
  if (errors.length) return; // stamping needs valid data
  const ctx = chromeContext(data);
  for (const page of Object.keys(stalePages(root, ctx))) {
    errors.push(existsSync(join(root, page))
      ? `${page}: shared head or bar is out of date (run node scripts/build.mjs)`
      : `${page}: page is missing (run node scripts/build.mjs)`);
  }
  for (const page of leftoverPages(root, ctx)) {
    errors.push(`${page}: its trip or section is gone (run node scripts/build.mjs)`);
  }
}

/** href/src attribute values that point inside the site. Inline script bodies are skipped. */
export function internalLinks(html) {
  const markup = html.replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, '<script$1></script>');
  const links = [];
  for (const m of markup.matchAll(/\s(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const value = (m[1] ?? m[2]).trim();
    if (isInternal(value)) links.push(value);
  }
  return links;
}

function isInternal(value) {
  return value !== '' && !value.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('//');
}

// ---------- main ----------

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const note of siteNotes()) console.log(`check-site: note: ${note}`);
  const errors = runChecks();
  if (errors.length) {
    console.error(`check-site: ${errors.length} problem${errors.length === 1 ? '' : 's'}`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('check-site: all good');
}
