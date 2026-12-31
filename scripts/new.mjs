#!/usr/bin/env node
// Scaffolds a new piece: page folder from templates/ (where the type has its own
// page) plus a new entry in the right data file. Zero dependencies. Never overwrites.
//
//   node scripts/new.mjs essay <slug> "Title"
//   node scripts/new.mjs research-part <series-slug> <part> "Title"
//   node scripts/new.mjs series <slug> "Title"
//   node scripts/new.mjs syllabus <slug> "Title"
//   node scripts/new.mjs playlist <slug> "Title"
//   node scripts/new.mjs quotes <slug> "Title"
//
// Options: --date YYYY-MM-DD (default today), --root <dir> (default: this repo).
// Essays and research parts start as "draft" (they have a page). Series, syllabi,
// playlists and quotes start as "idea" (their pages are data-driven).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const MKE = require('../js/site.js');
const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const USAGE = `Usage:
  node scripts/new.mjs essay <slug> "Title"
  node scripts/new.mjs research-part <series-slug> <part> "Title"
  node scripts/new.mjs series <slug> "Title"
  node scripts/new.mjs syllabus <slug> "Title"
  node scripts/new.mjs playlist <slug> "Title"
  node scripts/new.mjs quotes <slug> "Title"
Options: --date YYYY-MM-DD  --root <dir>`;

class UsageError extends Error {}

// ---------- JSON files ----------

/** The data file path for a source name, from data/site.json "sources". */
function sourceFile(root, name) {
  const site = JSON.parse(readFileSync(join(root, 'data/site.json'), 'utf8'));
  const url = (site.sources || {})[name];
  if (!url) throw new Error(`data/site.json has no source "${name}"`);
  return { site, path: url.replace(/^\//, '') };
}

function readList(root, path) {
  const text = readFileSync(join(root, path), 'utf8');
  const data = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error(`${path} should hold a list`);
  return { data, compact: text !== JSON.stringify(data, null, 2) + '\n' };
}

/**
 * Writes JSON in the file's own style: plain 2-space JSON, or (for files that
 * keep short arrays and objects on one line, like data/series.json) the same
 * with anything short and flat kept inline.
 */
export function formatJSON(value, compact) {
  if (!compact) return JSON.stringify(value, null, 2) + '\n';
  return write(value, '') + '\n';

  function write(v, indent) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    const inner = indent + '  ';
    const flat = Array.isArray(v) ? v.every(isScalar) : Object.values(v).every((x) => isScalar(x) || (Array.isArray(x) && x.every(isScalar)));
    if (flat) {
      const line = inline(v);
      if (line.length + indent.length <= 120) return line;
    }
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      return '[\n' + v.map((x) => inner + write(x, inner)).join(',\n') + '\n' + indent + ']';
    }
    const keys = Object.keys(v);
    if (!keys.length) return '{}';
    return '{\n' + keys.map((k) => inner + JSON.stringify(k) + ': ' + write(v[k], inner)).join(',\n') + '\n' + indent + '}';
  }

  function inline(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(inline).join(', ') + ']';
    const keys = Object.keys(v);
    return keys.length ? '{ ' + keys.map((k) => JSON.stringify(k) + ': ' + inline(v[k])).join(', ') + ' }' : '{}';
  }

  function isScalar(x) {
    return x === null || typeof x !== 'object';
  }
}

function saveList(root, path, list) {
  writeFileSync(join(root, path), formatJSON(list.data, list.compact));
}

/** Writing (posts, syllabi, annotations) shares one URL space, so slugs must be unique across them. */
function assertFreeSlug(root, slug) {
  for (const name of ['posts', 'syllabi', 'annotations']) {
    const { path } = sourceFile(root, name);
    if (readList(root, path).data.some((x) => x.slug === slug)) {
      throw new UsageError(`"${slug}" is already used in ${path}. Pick another slug.`);
    }
  }
}

// ---------- pages ----------

function fill(template, values) {
  const out = template
    .replace(/[ \t]*<!-- mke:template -->\r?\n/, '')
    .replace(/\{\{(\w+)\}\}/g, (match, key) => {
      if (!(key in values)) throw new Error(`template placeholder ${match} has no value`);
      return MKE.escapeHTML(values[key]);
    });
  return out;
}

function writePage(root, site, type, slug, templateName, values) {
  const types = site.types || {};
  const base = ((types[type] && types[type].path) || '/output/').replace(/^\//, '');
  const dir = join(root, base, slug);
  const file = join(dir, 'index.html');
  if (existsSync(dir)) throw new UsageError(`${base}${slug}/ already exists. Nothing was changed.`);
  const template = readFileSync(join(root, 'templates', templateName), 'utf8');
  const html = fill(template, values);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, html, { flag: 'wx' });
  return `${base}${slug}/index.html`;
}

// ---------- commands ----------

function checkSlug(slug) {
  if (!slug || !SLUG.test(slug)) {
    throw new UsageError(`"${slug || ''}" is not a valid slug. Use lower case letters, numbers and single hyphens, like my-first-essay.`);
  }
}

function checkTitle(title) {
  if (!title || !title.trim()) throw new UsageError('A title is required, in quotes.');
  return title.trim();
}

function pageValues(entry, extra = {}) {
  return {
    slug: entry.slug,
    title: entry.title,
    description: entry.summary || entry.title,
    date: entry.date,
    dateLabel: MKE.formatDate(entry.date),
    ...extra,
  };
}

function newEssay(root, args, date) {
  const [slug, rawTitle] = args;
  checkSlug(slug);
  const title = checkTitle(rawTitle);
  assertFreeSlug(root, slug);
  const { site, path } = sourceFile(root, 'posts');
  const posts = readList(root, path);
  const entry = { slug, type: 'essay', title, date, status: 'draft', summary: '', tags: [] };
  const page = writePage(root, site, 'essay', slug, 'essay.html', pageValues(entry));
  posts.data.unshift(entry); // posts.json is kept newest first
  saveList(root, path, posts);
  return [page, path];
}

function newResearchPart(root, args, date) {
  const [seriesSlug, partText, rawTitle] = args;
  checkSlug(seriesSlug);
  const part = Number(partText);
  if (!Number.isInteger(part) || part < 1) throw new UsageError(`"${partText || ''}" is not a part number. Use 1, 2, 3...`);
  const title = checkTitle(rawTitle);

  const seriesSource = sourceFile(root, 'series');
  const seriesList = readList(root, seriesSource.path);
  const series = seriesList.data.find((s) => s.slug === seriesSlug);
  if (!series) {
    const known = seriesList.data.map((s) => s.slug).join(', ') || 'none yet';
    throw new UsageError(`No series "${seriesSlug}" in ${seriesSource.path} (known: ${known}). Make it first: node scripts/new.mjs series ${seriesSlug} "Title"`);
  }
  series.parts = series.parts || [];
  let partEntry = series.parts.find((p) => p.part === part);
  if (partEntry && partEntry.slug) {
    throw new UsageError(`${seriesSlug} part ${part} already has a page: ${partEntry.slug}. Nothing was changed.`);
  }

  const slug = `${seriesSlug}-${String(part).padStart(2, '0')}`;
  assertFreeSlug(root, slug);
  const { site, path } = sourceFile(root, 'posts');
  const posts = readList(root, path);
  const entry = { slug, type: 'research', title, date, status: 'draft', summary: '', tags: (series.tags || []).slice(), series: seriesSlug, part };
  const page = writePage(root, site, 'research', slug, 'research-part.html',
    pageValues(entry, { series: seriesSlug, part: String(part), seriesTitle: series.title }));

  if (partEntry) {
    partEntry.slug = slug;
    if (partEntry.status === 'idea') partEntry.status = 'draft';
  } else {
    partEntry = { part, title, slug, status: 'draft' };
    series.parts.push(partEntry);
    series.parts.sort((a, b) => a.part - b.part);
  }
  // Keep the key order the schema documents: part, title, slug, status, years, summary.
  const ordered = ['part', 'title', 'slug', 'status', 'years', 'summary'];
  series.parts = series.parts.map((p) => Object.fromEntries(
    [...ordered.filter((k) => k in p), ...Object.keys(p).filter((k) => !ordered.includes(k))].map((k) => [k, p[k]])));

  posts.data.unshift(entry);
  saveList(root, path, posts);
  saveList(root, seriesSource.path, seriesList);
  return [page, path, seriesSource.path];
}

function newSeries(root, args, date) {
  const [slug, rawTitle] = args;
  checkSlug(slug);
  const title = checkTitle(rawTitle);
  const { path } = sourceFile(root, 'series');
  const list = readList(root, path);
  if (list.data.some((s) => s.slug === slug)) throw new UsageError(`"${slug}" is already a series in ${path}. Nothing was changed.`);
  list.data.push({ slug, type: 'series', title, date, status: 'idea', summary: '', method: '', tags: [], parts: [] });
  saveList(root, path, list);
  return [path];
}

function newData(source, build) {
  return (root, args, date) => {
    const [slug, rawTitle] = args;
    checkSlug(slug);
    const title = checkTitle(rawTitle);
    assertFreeSlug(root, slug);
    const { path } = sourceFile(root, source);
    const list = readList(root, path);
    list.data.push(build(slug, title, date));
    saveList(root, path, list);
    return [path];
  };
}

const COMMANDS = {
  essay: newEssay,
  'research-part': newResearchPart,
  series: newSeries,
  syllabus: newData('syllabi', (slug, title, date) => ({
    slug, type: 'syllabus', title, date, status: 'idea', summary: '', premise: '', tags: [], weeks: [],
  })),
  playlist: newData('annotations', (slug, title, date) => ({
    slug, type: 'annotation', kind: 'playlist', title, date, status: 'idea', summary: '', intro: '', tags: [],
    source: { title }, notes: [],
  })),
  quotes: newData('annotations', (slug, title, date) => ({
    slug, type: 'annotation', kind: 'quotes', title, date, status: 'idea', summary: '', intro: '', tags: [],
    source: { title }, notes: [],
  })),
};

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parses argv and runs a command. Returns the repo-relative files it wrote. */
export function run(argv, { root = DEFAULT_ROOT } = {}) {
  const args = [];
  let date = today();
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--date') date = argv[++i];
    else if (argv[i] === '--root') root = resolve(argv[++i] || '');
    else if (argv[i] === '--help' || argv[i] === '-h') throw new UsageError(USAGE);
    else args.push(argv[i]);
  }
  if (!DATE.test(date || '')) throw new UsageError(`--date should look like 2026-12-21, got "${date}"`);
  const [command, ...rest] = args;
  const fn = COMMANDS[command];
  if (!fn) throw new UsageError(command ? `Unknown type "${command}".\n${USAGE}` : USAGE);
  return fn(root, rest, date);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const written = run(process.argv.slice(2));
    console.log('new: wrote');
    for (const file of written) console.log(`  ${file}`);
    console.log('Next: fill in the summary and tags, then run node scripts/build.mjs and node scripts/check-site.mjs');
  } catch (err) {
    console.error(err instanceof UsageError ? err.message : `new: ${err.message}`);
    process.exit(1);
  }
}
