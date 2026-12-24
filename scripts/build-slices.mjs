#!/usr/bin/env node
// Writes the era pages (slices/<slug>/index.html) from data/slices.json.
//
//   node scripts/build-slices.mjs
//
// Commit the result; GitHub Pages serves it as a plain file.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadSiteData, readJSON } from './lib/data.mjs';
import { chromeContext, stampPage } from './lib/chrome.mjs';
import { slicePage } from './lib/slices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Returns { relativePath: html } for every slice page, with the shared head and sidebar. */
export function buildSlices(root = ROOT) {
  const data = loadSiteData(root);
  const slices = readJSON(root, 'data/slices.json');
  const ctx = chromeContext(data);
  return Object.fromEntries(slices.map((slice) => {
    const path = `slices/${slice.slug}/index.html`;
    return [path, stampPage(slicePage(root, slice, data, slices), path, ctx)];
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const [path, html] of Object.entries(buildSlices())) {
    mkdirSync(dirname(join(ROOT, path)), { recursive: true });
    writeFileSync(join(ROOT, path), html);
    console.log(`build-slices: wrote ${path}`);
  }
}
