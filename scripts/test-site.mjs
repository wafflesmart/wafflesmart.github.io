#!/usr/bin/env node
// Tests for js/site.js, the schema validator, check-site and build.
//   node scripts/test-site.mjs     (or: node --test scripts/test-site.mjs)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, schemaLoader } from './lib/schema.mjs';
import { MKE } from './lib/data.mjs';
import { runChecks, internalLinks } from './check-site.mjs';
import { buildOutputs, atomDate, feedTitle } from './build.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const load = schemaLoader(join(ROOT, 'schemas'));

// ---------- js/site.js ----------

test('formatDate handles year, month and day precision', () => {
  assert.equal(MKE.formatDate('2026'), '2026');
  assert.equal(MKE.formatDate('2026-01'), 'Jan 2026');
  assert.equal(MKE.formatDate('2026-01-05'), 'Jan 5, 2026');
  assert.equal(MKE.formatDate('2025-12-31'), 'Dec 31, 2025');
});

test('formatDate passes old or odd values through', () => {
  assert.equal(MKE.formatDate('Jan 2026'), 'Jan 2026');
  assert.equal(MKE.formatDate(''), '');
  assert.equal(MKE.formatDate(null), '');
  assert.equal(MKE.formatDate('2026-13'), '2026-13');
});

test('toISODate and normalizeStatus accept old values', () => {
  assert.equal(MKE.toISODate('Jan 2026'), '2026-01');
  assert.equal(MKE.toISODate('Sep 2025'), '2025-09');
  assert.equal(MKE.toISODate('2025-09'), '2025-09');
  assert.equal(MKE.normalizeStatus('in progress'), 'in-progress');
});

test('escapeHTML escapes markup', () => {
  assert.equal(MKE.escapeHTML('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('normalizeAll tolerates old post fields and sorts newest first', () => {
  const entries = MKE.normalizeAll({
    site: {},
    posts: [
      { slug: 'old', title: 'Old', date: 'Sep 2025', status: 'in progress', description: 'From description' },
      { slug: 'new', type: 'research', title: 'New', date: '2026-01', status: 'draft', summary: 'S' },
    ],
    photos: [{ file: 'A B.jpeg', date: '2025-11-25', tags: ['berlin'] }],
    intake: [{ type: 'book', title: 'A Book', cover: 'a.jpg', status: 'finished' }],
  });
  assert.deepEqual(entries.map((e) => e.slug), ['new', 'a-b-jpeg', 'old', 'a-book']);
  const old = entries.find((e) => e.slug === 'old');
  assert.equal(old.type, 'essay');
  assert.equal(old.date, '2025-09');
  assert.equal(old.status, 'in-progress');
  assert.equal(old.summary, 'From description');
  assert.equal(old.url, '/output/old/');
  assert.equal(entries[1].thumb, '/photos/A%20B.jpeg');
  assert.equal(entries[3].thumb, '/intake/covers/a.jpg');
  assert.deepEqual(Object.keys(MKE.byTag(entries)), ['berlin']);
});

// ---------- validator ----------

test('validator accepts the real data files', () => {
  const site = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
  assert.deepEqual(validate(load('site.schema.json'), site, load), []);
  const posts = JSON.parse(readFileSync(join(ROOT, 'output/posts.json'), 'utf8'));
  assert.deepEqual(validate(load('writing.schema.json'), posts, load), []);
});

test('validator reports bad values with paths', () => {
  const bad = [{ slug: 'Bad Slug', type: 'essay', title: 'T', date: 'Jan 2026', status: 'done', tags: ['a', 'a'] }];
  const errors = validate(load('writing.schema.json'), bad, load);
  assert.ok(errors.some((e) => e.startsWith('$[0].slug:')), errors.join('\n'));
  assert.ok(errors.some((e) => e.startsWith('$[0].date:')));
  assert.ok(errors.some((e) => e.startsWith('$[0].status:')));
  assert.ok(errors.some((e) => e.startsWith('$[0].tags[1]: duplicate')));
});

test('validator handles required, additionalProperties, const and anyOf', () => {
  const schema = {
    type: 'object',
    required: ['a'],
    additionalProperties: false,
    properties: { a: { const: 1 }, b: { anyOf: [{ type: 'string' }, { type: 'integer' }] } },
  };
  assert.deepEqual(validate(schema, { a: 1, b: 'x' }), []);
  assert.deepEqual(validate(schema, { b: true, c: 1 }), [
    '$: missing required field "a"',
    '$.b: does not match any allowed shape',
    '$.c: is not an allowed field',
  ]);
});

test('validator refuses unsupported keywords instead of ignoring them', () => {
  assert.throws(() => validate({ if: {} }, 1), /unsupported schema keyword "if"/);
});

// ---------- check-site ----------

test('check-site passes on the repo', () => {
  assert.deepEqual(runChecks(ROOT), []);
});

test('check-site finds unknown tags, series, missing pages and broken links', () => {
  const dir = copyRepo();
  try {
    const posts = JSON.parse(readFileSync(join(dir, 'output/posts.json'), 'utf8'));
    posts.push({ slug: 'ghost', type: 'essay', title: 'Ghost', date: '2026', status: 'draft', tags: ['nope'], series: 'missing' });
    writeFileSync(join(dir, 'output/posts.json'), JSON.stringify(posts));
    writeFileSync(join(dir, 'broken.html'), '<a href="/nowhere/">x</a><img src="pic.png">');
    const errors = runChecks(dir).join('\n');
    assert.match(errors, /tag "nope" is not in tags.json/);
    assert.match(errors, /series "missing" is not in data\/series.json/);
    assert.match(errors, /page \/output\/ghost\/ does not exist/);
    assert.match(errors, /broken.html: link "\/nowhere\/" does not resolve/);
    assert.match(errors, /broken.html: link "pic.png" does not resolve/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('internalLinks skips external links and inline scripts', () => {
  const html = '<a href="https://x.com">a</a><a href="#top">b</a><a href="/ok/">c</a>' +
    '<script src="/js/site.js"></script><script>var s = \' src="/fake"\';</script>';
  assert.deepEqual(internalLinks(html), ['/ok/', '/js/site.js']);
});

// ---------- build ----------

test('build is deterministic and matches the committed files', () => {
  const first = buildOutputs(ROOT);
  assert.deepEqual(buildOutputs(ROOT), first);
  for (const [path, contents] of Object.entries(first)) {
    assert.equal(readFileSync(join(ROOT, path), 'utf8'), contents, `${path} is stale: run node scripts/build.mjs`);
  }
});

test('build output has the expected shape', () => {
  const out = buildOutputs(ROOT);
  const entries = JSON.parse(out['data/index.json']);
  for (const e of entries) {
    for (const key of ['type', 'title', 'date', 'url', 'tags', 'status', 'summary', 'thumb']) assert.ok(key in e, key);
  }
  assert.match(out['feed.xml'], /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/);
  assert.match(out['feed.xml'], /\(draft\)<\/title>/);
  assert.match(out['sitemap.xml'], /<loc>https:\/\/wafflesmart.github.io\/output\/<\/loc>/);
});

test('atomDate and feedTitle', () => {
  assert.equal(atomDate('2026'), '2026-01-01T00:00:00Z');
  assert.equal(atomDate('2026-03-04'), '2026-03-04T00:00:00Z');
  assert.equal(feedTitle({ title: 'T', status: 'published' }), 'T');
  assert.equal(feedTitle({ title: 'T', status: 'in-progress' }), 'T (in progress)');
});

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'mke-check-'));
  for (const path of ['data', 'schemas', 'js', 'css', 'output', 'captures', 'intake', 'photos', 'tags', 'about', 'index.html', 'tags.json']) {
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  }
  return dir;
}
