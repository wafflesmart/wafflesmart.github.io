// Reads the site's data files from disk, using the paths in data/site.json.

import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);

/** The shared browser helpers (js/site.js), loaded as a CommonJS module. */
export const MKE = require('../../js/site.js');

export const SITE_FILE = 'data/site.json';

/** Data file name -> schema file name. Keys match data/site.json "sources". */
export const SCHEMAS = {
  site: 'site.schema.json',
  posts: 'writing.schema.json',
  photos: 'capture.schema.json',
  bookshelf: 'capture.schema.json',
  intake: 'intake.schema.json',
  tags: 'tags.schema.json',
  series: 'series.schema.json',
  syllabi: 'syllabus.schema.json',
  annotations: 'annotation.schema.json',
  elsewhere: 'elsewhere.schema.json',
  projects: 'projects.schema.json',
};

export function readJSON(root, relPath) {
  return JSON.parse(readFileSync(join(root, relPath), 'utf8'));
}

/** Source name -> repo-relative path, e.g. posts -> output/posts.json. */
export function sourcePaths(site) {
  const paths = { site: SITE_FILE };
  for (const [name, url] of Object.entries(site.sources || {})) paths[name] = url.replace(/^\//, '');
  return paths;
}

/** Loads every data file. Throws on a missing or broken file. */
export function loadSiteData(root) {
  const site = readJSON(root, SITE_FILE);
  const data = { site };
  for (const [name, path] of Object.entries(sourcePaths(site))) {
    if (name !== 'site') data[name] = readJSON(root, path);
  }
  return data;
}

/** Maps a site URL like /output/x/ to the file that serves it, or null. */
export function fileForUrl(root, url) {
  let path = decodeURIComponent(url.split(/[?#]/)[0]).replace(/^\//, '');
  if (path === '' || path.endsWith('/')) path += 'index.html';
  const full = join(root, path);
  if (!existsSync(full)) return null;
  if (statSync(full).isDirectory()) return existsSync(join(full, 'index.html')) ? join(full, 'index.html') : null;
  return full;
}

/** The projects that show anywhere, in the order of data/projects.json. */
export function shownProjects(data) {
  return (data.projects || []).filter((project) => project.show);
}

/** The menu: "nav" from data/site.json, then Projects when at least one project shows. */
export function menuItems(data) {
  // "nav" gives the order. Projects is listed there and drops out while no project shows.
  const nav = data.site.nav || [];
  const shown = shownProjects(data).length > 0;
  const listed = nav.some((item) => item.path === '/projects/');
  return [
    ...nav.filter((item) => item.path !== '/projects/' || shown),
    ...(shown && !listed ? [{ label: 'Projects', path: '/projects/' }] : []),
  ];
}

/** The entries that go in feed.xml: writing with a page and a date. */
export function feedEntries(site, entries) {
  const types = site.types || {};
  return entries.filter((e) => types[e.type]?.feed && e.url && e.date);
}
