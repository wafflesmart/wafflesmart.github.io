#!/usr/bin/env node
// Tests for scripts/new.mjs. Each test runs in a temp copy of the repo, never the real one.
//   node --test scripts/test-new.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, schemaLoader } from './lib/schema.mjs';
import { SCHEMAS } from './lib/data.mjs';
import { runChecks } from './check-site.mjs';
import { writeOutputs } from './build.mjs';
import { formatJSON } from './new.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', 'node_modules', 'photo-intake']);
const DATE = '2026-12-21';

const SERIES = `[
  {
    "slug": "sample-slices",
    "type": "series",
    "title": "Sample slices",
    "date": "2026-12",
    "status": "idea",
    "summary": "A made-up series in two parts.",
    "tags": ["history"],
    "parts": [
      { "part": 1, "title": "1730 to 1780", "years": [1730, 1780], "status": "idea" },
      { "part": 2, "title": "1780 to 1830", "years": [1780, 1830], "status": "idea" }
    ]
  },
  {
    "slug": "sample-notes",
    "type": "series",
    "title": "Sample notes",
    "date": "2025-09",
    "status": "in-progress",
    "summary": "",
    "tags": [],
    "parts": [
      { "part": 1, "title": "Sample notes 01", "slug": "sample-notes-01", "status": "in-progress" }
    ]
  }
]
`;
const POSTS = `${JSON.stringify([
  { slug: 'sample-notes-01', type: 'research', title: 'Sample notes 01', date: '2025-09', status: 'in-progress', summary: '', tags: [], series: 'sample-notes', part: 1 },
], null, 2)}\n`;

function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'mke-new-'));
  cpSync(ROOT, dir, { recursive: true, filter: (src) => !SKIP.has(basename(src)) && src !== join(ROOT, 'photos') });
  // The real lists can be empty, so every test starts from the same made-up entries.
  writeFileSync(join(dir, 'data/series.json'), SERIES);
  writeFileSync(join(dir, 'output/posts.json'), POSTS);
  for (const name of ['syllabi', 'annotations']) writeFileSync(join(dir, `data/${name}.json`), '[]\n');
  cpSync(join(ROOT, 'photos/bookshelf/bookshelf.json'), join(dir, 'photos/bookshelf/bookshelf.json'));
  return dir;
}

function withRepo(fn) {
  const dir = tempRepo();
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs new.mjs as a child process. Returns { code, out }. */
function scaffold(root, ...args) {
  try {
    const out = execFileSync(process.execPath, [join(root, 'scripts/new.mjs'), ...args, '--date', DATE, '--root', root], { encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status, out: String(err.stderr) + String(err.stdout) };
  }
}

const json = (root, path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

function schemaProblems(root, name, path) {
  const load = schemaLoader(join(root, 'schemas'));
  return validate(load(SCHEMAS[name]), json(root, path), load);
}

/** check-site problems that mention the given text (the temp copy has no photos, so ignore those). */
function checkProblems(root, text) {
  return runChecks(root).filter((p) => p.includes(text));
}

test('essay: makes the page folder and a draft entry at the top of posts.json', () => withRepo((root) => {
  const before = json(root, 'output/posts.json').length;
  const { code, out } = scaffold(root, 'essay', 'atlien', 'ATLien & "Migos"');
  assert.equal(code, 0, out);
  const html = readFileSync(join(root, 'output/atlien/index.html'), 'utf8');
  assert.match(html, /<h1>ATLien &amp; &quot;Migos&quot;<\/h1>/);
  assert.match(html, /data-slug="atlien"/);
  assert.match(html, /<time datetime="2026-12-21">Dec 21, 2026<\/time>/);
  assert.doesNotMatch(html, /\{\{|mke:template/);
  assert.match(html, /<!-- mke:bar -->[\s\S]*<!-- \/mke:bar -->/);
  assert.match(html, /<!-- mke:head -->[\s\S]*<!-- \/mke:head -->/);
  const posts = json(root, 'output/posts.json');
  assert.equal(posts.length, before + 1);
  assert.deepEqual(posts[0], { slug: 'atlien', type: 'essay', title: 'ATLien & "Migos"', date: DATE, status: 'draft', summary: '', tags: [] });
  assert.deepEqual(schemaProblems(root, 'posts', 'output/posts.json'), []);
  assert.deepEqual(checkProblems(root, 'atlien'), []);
}));

test('essay: refuses to overwrite a folder or reuse a slug', () => withRepo((root) => {
  const posts = readFileSync(join(root, 'output/posts.json'), 'utf8');
  const taken = scaffold(root, 'essay', 'sample-notes-01', 'Again');
  assert.notEqual(taken.code, 0);
  assert.match(taken.out, /already used/);
  assert.equal(readFileSync(join(root, 'output/posts.json'), 'utf8'), posts);

  assert.equal(scaffold(root, 'essay', 'hoosier', 'Hoosier').code, 0);
  const again = scaffold(root, 'essay', 'hoosier', 'Hoosier');
  assert.notEqual(again.code, 0);
  assert.equal(json(root, 'output/posts.json').filter((p) => p.slug === 'hoosier').length, 1);
}));

test('bad input is refused with a plain message and changes nothing', () => withRepo((root) => {
  const posts = readFileSync(join(root, 'output/posts.json'), 'utf8');
  for (const args of [['essay', 'Bad Slug', 'T'], ['essay', 'ok-slug'], ['nope', 'x', 'y'], ['research-part', 'sample-slices', 'two', 'T']]) {
    const { code, out } = scaffold(root, ...args);
    assert.notEqual(code, 0, args.join(' '));
    assert.ok(out.trim().length > 0);
  }
  assert.equal(readFileSync(join(root, 'output/posts.json'), 'utf8'), posts);
  assert.equal(existsSync(join(root, 'output/ok-slug')), false);
}));

test('research-part: links the series part and adds a research entry', () => withRepo((root) => {
  const { code, out } = scaffold(root, 'research-part', 'sample-slices', '1', '1730 to 1780');
  assert.equal(code, 0, out);
  const html = readFileSync(join(root, 'output/sample-slices-01/index.html'), 'utf8');
  assert.match(html, /data-series="sample-slices" data-part="1"/);
  assert.match(html, /Part 1 of Sample slices/);
  assert.match(html, /class="sources"/);
  assert.match(html, /class="method-note"/);
  assert.doesNotMatch(html, /\{\{|mke:template/);

  const post = json(root, 'output/posts.json')[0];
  assert.equal(post.slug, 'sample-slices-01');
  assert.equal(post.type, 'research');
  assert.equal(post.series, 'sample-slices');
  assert.equal(post.part, 1);
  assert.deepEqual(post.tags, ['history']);

  const part = json(root, 'data/series.json').find((s) => s.slug === 'sample-slices').parts[0];
  assert.deepEqual(part, { part: 1, title: '1730 to 1780', slug: 'sample-slices-01', status: 'draft', years: [1730, 1780] });
  // series.json keeps its one-line-per-part style.
  assert.match(readFileSync(join(root, 'data/series.json'), 'utf8'), /\{ "part": 1, "title": "1730 to 1780", "slug": "sample-slices-01"/);
  assert.deepEqual(schemaProblems(root, 'series', 'data/series.json'), []);
  assert.deepEqual(schemaProblems(root, 'posts', 'output/posts.json'), []);
  assert.deepEqual(checkProblems(root, 'sample-slices'), []);

  const again = scaffold(root, 'research-part', 'sample-slices', '1', 'Again');
  assert.notEqual(again.code, 0);
  assert.match(again.out, /already has a page/);
}));

test('research-part: a new part number is added in order; unknown series is refused', () => withRepo((root) => {
  assert.equal(scaffold(root, 'research-part', 'sample-notes', '3', 'Three').code, 0);
  assert.equal(scaffold(root, 'research-part', 'sample-notes', '2', 'Two').code, 0);
  const parts = json(root, 'data/series.json').find((s) => s.slug === 'sample-notes').parts;
  assert.deepEqual(parts.map((p) => p.part), [1, 2, 3]);
  assert.equal(parts[1].slug, 'sample-notes-02');

  const missing = scaffold(root, 'research-part', 'no-such-series', '1', 'X');
  assert.notEqual(missing.code, 0);
  assert.match(missing.out, /No series "no-such-series"/);
}));

test('series, syllabus, playlist and quotes add valid entries', () => withRepo((root) => {
  assert.equal(scaffold(root, 'series', 'self-portraits', 'Self-portraits').code, 0);
  assert.equal(scaffold(root, 'syllabus', 'atlanta-101', 'Atlanta 101').code, 0);
  assert.equal(scaffold(root, 'playlist', 'gimme-shelter', 'Gimme Shelter').code, 0);
  assert.equal(scaffold(root, 'quotes', 'mere-christianity-quotes', 'Mere Christianity').code, 0);

  assert.equal(json(root, 'data/series.json').at(-1).slug, 'self-portraits');
  const syllabus = json(root, 'data/syllabi.json')[0];
  assert.equal(syllabus.status, 'idea');
  assert.deepEqual(syllabus.weeks, []);
  const [playlist, quotes] = json(root, 'data/annotations.json');
  assert.equal(playlist.kind, 'playlist');
  assert.equal(quotes.kind, 'quotes');

  assert.deepEqual(schemaProblems(root, 'series', 'data/series.json'), []);
  assert.deepEqual(schemaProblems(root, 'syllabi', 'data/syllabi.json'), []);
  assert.deepEqual(schemaProblems(root, 'annotations', 'data/annotations.json'), []);

  // Slugs are shared across writing files.
  assert.notEqual(scaffold(root, 'playlist', 'atlanta-101', 'Clash').code, 0);
  assert.notEqual(scaffold(root, 'series', 'self-portraits', 'Again').code, 0);
}));

test('a draft syllabus or playlist passes check-site (its page is data-driven)', () => withRepo((root) => {
  scaffold(root, 'syllabus', 'atlanta-101', 'Atlanta 101');
  scaffold(root, 'playlist', 'gimme-shelter', 'Gimme Shelter');
  for (const [path, slug] of [['data/syllabi.json', 'atlanta-101'], ['data/annotations.json', 'gimme-shelter']]) {
    const file = join(root, path);
    const list = json(root, path);
    list[0].status = 'draft';
    execFileSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(JSON.stringify(list))})`]);
    writeOutputs(root); // makes the section's pages
    assert.deepEqual(checkProblems(root, slug), []);
  }
}));

test('templates carry the shared markers and no internal links check-site cannot resolve', () => {
  for (const name of ['essay.html', 'research-part.html']) {
    const html = readFileSync(join(ROOT, 'templates', name), 'utf8');
    assert.match(html, /<head>\s*<!-- mke:template -->/);
    assert.match(html, /<!-- mke:head -->[\s\S]*<!-- \/mke:head -->/);
    assert.match(html, /<!-- mke:bar -->[\s\S]*<!-- \/mke:bar -->/);
  }
  assert.deepEqual(runChecks(ROOT).filter((p) => p.startsWith('templates/')), []);
});

test('formatJSON keeps both file styles byte for byte', () => {
  for (const [path, text] of [['posts', POSTS], ['series', SERIES]]) {
    const data = JSON.parse(text);
    const compact = text !== JSON.stringify(data, null, 2) + '\n';
    assert.equal(formatJSON(data, compact), text, path);
  }
});
