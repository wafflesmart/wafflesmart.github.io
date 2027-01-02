#!/usr/bin/env node
// Tests for js/site.js, the schema validator, check-site and build.
//   node scripts/test-site.mjs     (or: node --test scripts/test-site.mjs)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, schemaLoader } from './lib/schema.mjs';
import { createRequire } from 'node:module';
import { CUBE, planShelves, sizeOf } from '../js/shelf-plan.mjs';
import { MKE, loadSiteData } from './lib/data.mjs';
import { runChecks, internalLinks, siteNotes } from './check-site.mjs';
import { buildOutputs, atomDate, feedTitle, removeLeftovers, writeOutputs } from './build.mjs';
import { homeLines, homePhoto, sectionCounts } from './lib/home.mjs';
import { capturesLines, capturesText, groupTrips, monthSpan, rowsFor, tripPages } from './lib/captures.mjs';
import { projectsLines } from './lib/projects.mjs';
import { statusTag } from './lib/html.mjs';
import { closingPhoto, creditLine, footLines, outputCount, outputLines, pieces, rowDate, stripPhotos, writingRows } from './lib/output.mjs';
import { BAR_ONLY, activeNavPath, chromeContext, htmlPages, pageUrl, stampPage, stampPages } from './lib/chrome.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const Reading = createRequire(import.meta.url)('../js/reading.js');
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
    photos: [
      { file: 'A B.jpeg', date: '2025-11-25', tags: ['berlin'], thumb: 'thumbs/a b.jpg', display: 'display/a b.jpg', width: 2000, height: 1325 },
      { file: 'C.jpeg', date: '2025-12-01', status: 'draft' },
    ],
    intake: [{ type: 'book', title: 'A Book', cover: 'a.jpg' }],
  });
  assert.deepEqual(entries.map((e) => e.slug), ['new', 'a-b-jpeg', 'old', 'a-book']);
  const old = entries.find((e) => e.slug === 'old');
  assert.equal(old.type, 'essay');
  assert.equal(old.date, '2025-09');
  assert.equal(old.status, 'in-progress');
  assert.equal(old.summary, 'From description');
  assert.equal(old.url, '/output/old/');
  assert.equal(entries[1].thumb, '/photos/thumbs/a%20b.jpg');
  assert.equal(entries[1].display, '/photos/display/a%20b.jpg');
  assert.equal(entries[1].width, 2000);
  assert.equal(entries[1].summary, 'Nov 2025');
  assert.equal(entries[3].thumb, '/intake/covers/a.jpg');
  assert.equal(entries[3].url, '/intake/#a-book');
  assert.deepEqual(Object.keys(MKE.byTag(entries)), ['berlin']);
});

test('normalizeAll includes published bookshelf photos', () => {
  const entries = MKE.normalizeAll({
    site: { types: { bookshelf: { path: '/intake/', label: 'Bookshelf' } } },
    bookshelf: [
      { id: 'shelf-1', file: 'IMG_1.HEIC', date: '2026-02-03', tags: ['bookshelf'], status: 'published',
        thumb: 'thumbs/shelf-1.jpg', display: 'display/shelf-1.jpg' },
      { id: 'shelf-2', file: 'IMG_2.HEIC', date: '2026-02-04', tags: ['bookshelf'], status: 'draft' },
    ],
  });
  assert.equal(entries.length, 1);
  const shelf = entries[0];
  assert.equal(shelf.type, 'bookshelf');
  assert.equal(shelf.slug, 'shelf-1');
  assert.equal(shelf.title, 'Bookshelf, Feb 2026');
  assert.equal(shelf.thumb, '/photos/bookshelf/thumbs/shelf-1.jpg');
  assert.equal(shelf.url, '/intake/');
  assert.equal(shelf.display, '/photos/bookshelf/display/shelf-1.jpg');
  assert.deepEqual(Object.keys(MKE.byTag(entries)), ['bookshelf']);
});

test('the Input list groups by type, in a set order, without empty groups', () => {
  const items = [
    { type: 'speech', title: 'A Speech' },
    { type: 'music', title: 'An Album' },
    { type: 'book', title: 'The Zebra' },
    { type: 'book', title: 'A Yak' },
  ];
  assert.deepEqual(Reading.sections(items, 'title').map((s) => [s.label, s.items.map((i) => i.title)]),
    [['Books', ['A Yak', 'The Zebra']], ['Music', ['An Album']], ['Speeches', ['A Speech']]]);
  assert.deepEqual(Reading.sections([...items, { type: 'movie', title: 'F' }], 'title').map((s) => s.label), ['Books', 'Music', 'Films', 'Speeches']);
  assert.deepEqual(Reading.sections([], 'title'), []);
});

test('Input sorting: title ignores articles, author uses last names, genre uses tag names, blanks last', () => {
  const items = [
    { title: 'Holy Bible', tags: ['religion'] },
    { title: 'The Road', creator: 'Cormac McCarthy', tags: ['fiction'] },
    { title: "'Salem's Lot", creator: 'Stephen King', tags: ['fiction', 'religion'] },
    { title: 'Strength to Love', creator: 'Martin Luther King Jr.' },
    { title: 'Malibu', creator: 'Anderson .Paak', tags: ['unknown'] },
    { title: 'Love in the Time of Cholera', creator: 'Gabriel García Márquez', creatorSort: 'García Márquez', tags: ['fiction'] },
  ];
  const tags = { fiction: { label: 'Novels' }, religion: { label: 'Faith' } };
  const titles = (order) => Reading.sortItems(items, order, tags).map((i) => i.title);
  assert.deepEqual(titles('title'), ['Holy Bible', 'Love in the Time of Cholera', 'Malibu', 'The Road', "'Salem's Lot", 'Strength to Love']);
  assert.deepEqual(titles('creator'), ['Love in the Time of Cholera', "'Salem's Lot", 'Strength to Love', 'The Road', 'Malibu', 'Holy Bible']);
  assert.deepEqual(titles('genre'), ['Holy Bible', 'Love in the Time of Cholera', 'The Road', "'Salem's Lot", 'Malibu', 'Strength to Love']);
  assert.equal(items[0].title, 'Holy Bible'); // the list itself is not reordered
});

test('Input search needs every word, and looks past accents and curly quotes', () => {
  const tags = { talks: { label: 'Speeches and sermons' } };
  const items = [
    { type: 'book', title: "'Salem\u2019s Lot", creator: 'Stephen King' },
    { type: 'book', title: 'Strength to Love', creator: 'Martin Luther King Jr.', tags: ['talks'] },
    { type: 'book', title: 'Love in the Time of Cholera', creator: 'Gabriel Garc\u00eda M\u00e1rquez' },
  ];
  const find = (query) => Reading.search(items, query, tags).map((i) => i.creator.split(' ')[0]);
  assert.deepEqual(find('king'), ['Stephen', 'Martin']);
  assert.deepEqual(find(' KING  love '), ['Martin']);
  assert.deepEqual(find("salem's"), ['Stephen']);
  assert.deepEqual(find('marquez'), ['Gabriel']);
  assert.deepEqual(find('sermons'), ['Martin']);
  assert.deepEqual(find('zebra'), []);
  assert.equal(find('   ').length, 3);
});

test('every page has somewhere for "Skip to content" to go', () => {
  for (const page of htmlPages(ROOT)) assert.match(readFileSync(join(ROOT, page), 'utf8'), /<main id="main"/, page);
});

test('Input items have no reading status, in the data or anywhere it is used', () => {
  const items = JSON.parse(readFileSync(join(ROOT, 'intake/intake.json'), 'utf8'));
  for (const item of items) {
    for (const key of ['status', 'intakeStatus', 'onShelf', 'guess']) assert.ok(!(key in item), `${item.title}: ${key}`);
  }
  assert.equal(Reading.sections(items, 'title').reduce((n, s) => n + s.items.length, 0), items.length);
  for (const { key, items: own } of Reading.sections(items, 'title')) { // one type at a time
    assert.deepEqual(Reading.sections(items, 'title', undefined, key).map((s) => [s.key, s.items]), [[key, own]]);
  }
  assert.ok(!('status' in load('intake.schema.json').items.properties));
  const [entry] = MKE.normalizeAll({ intake: [{ type: 'book', title: 'Old entry', status: 'want' }] });
  assert.equal(entry.status, '');
  assert.doesNotMatch(readFileSync(join(ROOT, 'intake/index.html'), 'utf8'), /Reading now|Finished|Want|status-filters|on the shelf/i);
});

test('Input details: every book says when, what, and where to read more; every album has a first song', () => {
  const items = JSON.parse(readFileSync(join(ROOT, 'intake/intake.json'), 'utf8'));
  for (const item of items) {
    if (item.type === 'book') {
      assert.ok(item.about && item.link, item.title);
      assert.ok(item.year || item.title === 'Holy Bible', `${item.title}: no year`);
    }
    if (item.type === 'music') assert.ok(item.song && item.year && /^https:\/\/open\.spotify\.com\/album\/\w{22}$/.test(item.link), item.title);
    assert.doesNotMatch(item.about || '', /\u2014|\u2013/, item.title);
  }
  const ids = items.filter((i) => i.song).map((i) => i.song.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(Reading.yearText({ type: 'book', year: 1949 }), 'Published 1949');
  assert.equal(Reading.yearText({ type: 'music', year: 1998 }), 'Released 1998');
  assert.equal(Reading.yearText({ type: 'speech', year: 1838 }), 'Given in 1838');
  assert.equal(Reading.yearText({ type: 'book', year: 'Written about 1606' }), 'Written about 1606');
  assert.equal(Reading.yearText({ type: 'book' }), '');
});

test('shelf plan: every owned item of the real list gets a place, and no other does, and nothing overlaps', () => {
  const items = JSON.parse(readFileSync(join(ROOT, 'intake/intake.json'), 'utf8'));
  const { placed, groups, overflow } = planShelves(items);
  const owned = items.filter((item) => !item.listOnly);
  assert.ok(placed.every((p) => !p.item.listOnly));
  assert.deepEqual(overflow, []);
  assert.equal(new Set(placed.map((p) => p.item)).size, owned.length);
  assert.equal(groups.reduce((sum, g) => sum + g.count, 0), owned.length);
  const cubes = Map.groupBy(placed, (p) => [p.unit, p.col, p.row].join());
  for (const [cube, spots] of cubes) {
    let edge = 0;
    for (const s of spots) {
      const wide = s.faceOut ? s.size.depth : s.size.thickness;
      if (!s.lean) {
        assert.ok(s.x - wide / 2 >= edge - 1e-9, `${cube}: ${s.item.title} overlaps its neighbour`);
        edge = s.x + wide / 2;
      }
      assert.ok(s.x + wide / 2 <= CUBE, `${cube}: ${s.item.title} sticks out`);
      assert.ok(s.size.height < CUBE, `${s.item.title} is too tall`);
    }
  }
});

test('shelf plan: an old status changes nothing, and an overfull group is reported', () => {
  const book = (n, extra) => ({ type: 'book', title: 'Book ' + n, tags: ['fiction'], ...extra });
  const { groups } = planShelves([book(1, { status: 'reading' }), book(2, { status: 'want' }), book(3)]);
  assert.deepEqual(groups.map((g) => g.key), ['fiction']);
  const many = Array.from({ length: 200 }, (_, i) => book(i));
  const crowded = planShelves(many);
  assert.ok(crowded.overflow.length > 0);
  assert.equal(crowded.placed.length + crowded.overflow.length, 200);
  assert.deepEqual(sizeOf(many[0]), sizeOf(many[0]));
});

test('statusText and tagUrl', () => {
  assert.equal(MKE.statusText('in progress'), 'In progress');
  assert.equal(MKE.statusText('odd'), 'odd');
  assert.equal(MKE.tagUrl('cold-war'), '/tags/?tag=cold-war');
});

// ---------- validator ----------

test('validator accepts the real data files', () => {
  const site = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
  assert.deepEqual(validate(load('site.schema.json'), site, load), []);
  const posts = JSON.parse(readFileSync(join(ROOT, 'output/posts.json'), 'utf8'));
  assert.deepEqual(validate(load('writing.schema.json'), posts, load), []);
  assert.deepEqual(validate(load('writing.schema.json'), PERSONAL.posts, load), []);
  assert.deepEqual(validate(load('series.schema.json'), PERSONAL.series, load), []);
  assert.deepEqual(validate(load('syllabus.schema.json'), PERSONAL.syllabi, load), []);
  assert.deepEqual(validate(load('annotation.schema.json'), PERSONAL.annotations, load), []);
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

test('check-site wants thumb and display copies for published photos', () => {
  const dir = copyRepo();
  try {
    const path = join(dir, 'captures/photos/photos.json');
    const photos = JSON.parse(readFileSync(path, 'utf8'));
    delete photos[0].display;
    photos[1].thumb = 'thumbs/missing.jpg';
    photos.push({ file: 'New.jpeg', date: '2026-01-01', status: 'draft' });
    writeFileSync(path, JSON.stringify(photos));
    const errors = runChecks(dir).join('\n');
    assert.match(errors, /photos.json\[0\]: published photo has no display/);
    assert.match(errors, /photos.json\[1\]: file photos\/thumbs\/missing.jpg does not exist/);
    assert.doesNotMatch(errors, /New.jpeg/);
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
  const { baseUrl } = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
  assert.ok(out['sitemap.xml'].includes(`<loc>${baseUrl}/output/</loc>`));
  assert.ok(out['robots.txt'].includes(`Sitemap: ${baseUrl}/sitemap.xml`));
  assert.doesNotMatch(out['sitemap.xml'], /#/);
  assert.match(out['index.html'], /<meta property="og:image" content="https:\/\/[^"]+\.jpg">/);
});

test('atomDate and feedTitle', () => {
  assert.equal(atomDate('2026'), '2026-01-01T00:00:00Z');
  assert.equal(atomDate('2026-03-04'), '2026-03-04T00:00:00Z');
  assert.equal(feedTitle({ title: 'T', status: 'published' }), 'T');
  assert.equal(feedTitle({ title: 'T', status: 'in-progress' }), 'T (in progress)');
});

// ---------- shared page chrome ----------

const SITE = {
  title: 'MKE',
  nav: [{ label: 'Output', path: '/output/' }, { label: 'Tags', path: '/tags/' }],
};
const CTX = { site: SITE };
const PROJECT = { slug: 'one', title: 'Tracker <one>', text: 'What it does.', url: '/one/', kind: 'tracker', status: 'draft-unverified', show: true };
const TAG = '&ensp;<span class="status">Draft, unverified</span>';

test('pageUrl and activeNavPath', () => {
  assert.equal(pageUrl('index.html'), '/');
  assert.equal(pageUrl('about/index.html'), '/about/');
  assert.equal(pageUrl('syllabi/course.html'), '/syllabi/course.html');
  assert.equal(activeNavPath(SITE, '/output/x/'), '/output/');
  assert.equal(activeNavPath(SITE, '/'), null);
});

test('activeNavPath counts folders listed in includes', () => {
  const site = { nav: [{ label: 'Output', path: '/output/', includes: ['/series/'] }, { label: 'Intake', path: '/intake/' }] };
  assert.equal(activeNavPath(site, '/series/'), '/output/');
  assert.equal(activeNavPath(site, '/intake/'), '/intake/');
  assert.equal(activeNavPath(site, '/captures/'), null);
});

test('stampPage adds markers to a plain page, moves shared lines, and is idempotent', () => {
  const page = [
    '<!DOCTYPE html>', '<html>', '<head>', '    <meta charset="UTF-8">', '    <title>X</title>',
    '    <meta name="color-scheme" content="light dark">', '    <meta property="og:url" content="u">',
    '    <link rel="stylesheet" href="/css/style.css">', '    <style>p{}</style>', '</head>', '<body>',
    '    <div class="container">', '        <main>hi</main>', '    </div>', '</body>', '</html>', '',
  ].join('\n');
  const once = stampPage(page, 'output/new/index.html', CTX);
  assert.equal(stampPage(once, 'output/new/index.html', CTX), once);
  assert.equal((once.match(/css\/style\.css/g) || []).length, 1);
  assert.match(once, /<!-- mke:head -->[\s\S]*components\.css[\s\S]*<!-- \/mke:head -->[\s\S]*og:url[\s\S]*<style>/);
  assert.match(once, /href="\/feed.xml"/);
  assert.match(once, /<div class="container">\n        <!-- mke:bar -->/);
  assert.match(once, /<a href="\/output\/" class="active">Output<\/a>/);
  assert.match(once, /<button type="button" class="bar-contents" popovertarget="bar-sections">Contents<\/button>\n\s*<ul class="bar-sections" id="bar-sections" popover>/);
  assert.match(once, /<title>X<\/title>/);
});

test('stampPage replaces an existing block and leaves templates alone', () => {
  const page = '<head>\n  <!-- mke:head -->\n  old\n  <!-- /mke:head -->\n</head>\n<body>\n  <!-- mke:bar -->old<!-- /mke:bar -->\n</body>\n';
  const out = stampPage(page, 'tags/index.html', CTX);
  assert.doesNotMatch(out, /old/);
  assert.match(out, /  <link rel="stylesheet" href="\/css\/components.css">/);
  assert.match(out, /class="active" aria-current="page">Tags/);
  const template = '<!-- mke:template -->\n<head>\n</head>\n';
  assert.equal(stampPage(template, 'templates/essay.html', CTX), template);
});

test('home gets no bar, and Projects is in the bar only when a project shows', () => {
  const page = '<head>\n</head>\n<body>\n    <div class="container">\n    </div>\n</body>\n';
  assert.doesNotMatch(stampPage(page, 'index.html', CTX), /mke:bar/);
  const bar = (show, path = 'about/index.html') => stampPage(page, path, { site: SITE, projects: [{ ...PROJECT, show }] });
  assert.match(bar(true), /<li><a href="\/projects\/">Projects<\/a><\/li>/);
  assert.match(bar(true, 'projects/index.html'), /<a href="\/projects\/" class="active" aria-current="page">Projects<\/a>/);
  assert.doesNotMatch(bar(false), /Projects/);
});

test('the site name at the end of each title follows site.json', () => {
  const page = '<head>\n    <title>A – B – Old name</title>\n    <meta property="og:title" content="About – Old name">\n</head>\n';
  const out = stampPage(page, 'about/index.html', CTX);
  assert.match(out, /<title>A – B – MKE<\/title>/);
  assert.match(out, /content="About – MKE">/);
  assert.match(stampPage('<head>\n    <title>Old name</title>\n</head>\n', 'index.html', CTX), /<title>MKE<\/title>/);
});

test('check-site flags a page whose bar was edited by hand', () => {
  const dir = copyRepo();
  try {
    const path = join(dir, 'about/index.html');
    writeFileSync(path, readFileSync(path, 'utf8').replace('>Captures<', '>Photos<'));
    assert.match(runChecks(dir).join('\n'), /about\/index.html: shared head or bar is out of date/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- home page ----------

const HOME = {
  site: { title: 'MKE', description: 'One line.', nav: [{ label: 'Writing', path: '/output/' }] },
  posts: [
    { slug: 'plan', type: 'essay', title: 'Only an idea', date: '2026-05', status: 'idea' },
    { slug: 'old', type: 'essay', title: 'Old essay', date: '2026-01', status: 'published' },
    { slug: 'new', type: 'essay', title: 'New <essay>', date: '2026-02', status: 'draft' },
    { slug: 'also-new', type: 'essay', title: 'A same-month essay', date: '2026-02', status: 'draft' },
    { slug: 'part-1', type: 'research', title: 'Part one', date: '2026-03', status: 'published' },
  ],
  photos: [
    { file: 'wide.jpg', date: '2025-11', location: 'Paris', display: 'display/wide.jpg', width: 3, height: 2 },
    { file: 'tall.jpg', date: '2025-12', location: 'Berlin', display: 'display/tall.jpg', width: 2, height: 3 },
  ],
  intake: [{ type: 'book', title: 'First' }, { type: 'book', title: 'Second' }],
};

test('home page lists the sections with real counts and keeps the newest piece for Output', () => {
  const data = {
    ...HOME,
    site: {
      ...HOME.site,
      nav: [{ label: 'Output', path: '/output/', text: 'Essays' }, { label: 'About', path: '/about/' }],
    },
  };
  const html = homeLines(data).join('\n');
  assert.match(html, /<h1><a href="\/about\/">MKE<\/a><\/h1>/);
  assert.doesNotMatch(html, /One line\./);
  assert.match(html, /contents-name">Output<\/span>.*contents-count">4<\/span><\/a>\n\s*<p>Essays<\/p>/);
  assert.match(html, /<a href="\/about\/"><span class="contents-name">About<\/span><\/a>/);
  assert.doesNotMatch(html, /Part one|home-latest|Only an idea|Old essay/);
  assert.match(outputLines(data).join('\n'), /Part one<\/a><\/h3>\n\s*<p class="meta"><span class="row-where">Here<\/span>, research, Mar <span class="row-latest">Most recent<\/span><\/p>/);
});

test('the newsletter shows on Output only once it is switched on', () => {
  const newsletter = { title: 'Letter', url: 'https://example.com/', text: 'Hello.' };
  const page = (show) => outputLines({ ...HOME, site: { ...HOME.site, newsletter: { ...newsletter, show } } }).join('\n');
  assert.doesNotMatch(page(false), /Letter/);
  assert.match(page(true), /Letter<\/a><\/h3>/);
});

test('the China retaliation tracker carries the same bar as every other page', () => {
  const pages = stampPages(ROOT, chromeContext(loadSiteData(ROOT)));
  const bar = (html) => /<header class="bar">[\s\S]*?<\/header>/.exec(html)[0].replace(/^\s+/gm, '');
  const strip = (html) => bar(html).replace(' aria-current="page"', '');
  for (const page of BAR_ONLY) assert.equal(strip(pages[page]), strip(pages['projects/index.html']), page);
});

// ---------- projects and the "Draft, unverified" tag ----------

test('with no shown project there is no row on home, and the page says so', () => {
  for (const projects of [undefined, [], [{ ...PROJECT, show: false }]]) {
    const data = { ...HOME, projects };
    assert.doesNotMatch(homeLines(data).join('\n'), /Projects|Tracker/);
    const html = projectsLines(data).join('\n');
    assert.match(html, /<h1>Projects<\/h1>\n<p class="muted empty-state">Nothing here yet\.<\/p>/);
    assert.doesNotMatch(html, /Tracker|<ul/);
  }
});

test('a shown project has a row on home and on its page, with its status', () => {
  const data = { ...HOME, projects: [PROJECT, { ...PROJECT, slug: 'two', title: 'Hidden', show: false }] };
  const home = homeLines(data).join('\n');
  assert.match(home, /<a href="\/projects\/"><span class="contents-name">Projects<.*contents-count">1<\/span><\/a>/);
  assert.doesNotMatch(home, /Tracker|class="status"/);
  const page = projectsLines(data).join('\n');
  assert.ok(page.includes(`<h2><a href="/one/">Tracker &lt;one&gt;</a>${TAG}</h2>`), page);
  assert.match(page, /<p class="row-text">What it does\.<\/p>\n\s*<\/li>/);
  assert.doesNotMatch(home + page, /Hidden/);
});

test('a project can have an essay, a credit and no status; home tags Projects only when every project is unverified', () => {
  const plain = { ...PROJECT, status: undefined, url: 'https://example.com/', credit: 'With A & B', essay: { title: 'Why', outlet: 'CEPA', url: 'https://example.com/why' } };
  const page = projectsLines({ projects: [plain] }).join('\n');
  assert.match(page, /<h2><a href="https:\/\/example\.com\/" rel="noopener">Tracker &lt;one&gt;<\/a><\/h2>/);
  assert.match(page, /Essay: <a href="https:\/\/example\.com\/why" rel="noopener">Why<\/a>, CEPA<\/p>/);
  assert.match(page, /<p class="meta">With A &amp; B<\/p>/);
  const row = (...projects) => homeLines({ ...HOME, projects }).join('\n');
  const [a, b, c] = ['A', 'B', 'C'].map((title) => ({ ...plain, title }));
  assert.match(row(a, b, c), /contents-count">3<\/span><\/a>\n\s*<\/li>/);
  assert.doesNotMatch(row(a, { ...b, status: 'draft-unverified' }), /class="status"/);
});

test('an unverified piece has the tag after its title on Output and as the most recent piece', () => {
  const data = {
    site: { title: 'MKE' },
    elsewhere: [{ kind: 'writing', title: 'Away', outlet: 'CEPA', date: '2026-02', url: 'https://example.com/', status: 'draft-unverified' }],
    posts: [{ slug: 'here', type: 'research', title: 'Here', date: '2026-01', status: 'draft-unverified' }],
  };
  const html = outputLines(data).join('\n');
  assert.ok(html.includes(`<h3><a href="https://example.com/" rel="noopener">Away</a>${TAG}</h3>`), html);
  assert.ok(html.includes(`<h3><a href="/output/here/">Here</a>${TAG}</h3>`), html);
  assert.match(html, /Here<\/span>, research, Jan</);
  assert.match(html, /CEPA<\/span>, Feb <span class="row-latest">Most recent</);
  assert.equal(html.split('Most recent').length, 2);
  assert.doesNotMatch(outputLines({ site: {}, posts: HOME.posts }).join('\n'), /class="status"/);
});

test('statusTag has one wording, and the README snippet uses it', () => {
  assert.equal(statusTag('draft-unverified'), '<span class="status">Draft, unverified</span>');
  assert.equal(statusTag(undefined), '');
  assert.ok(readFileSync(join(ROOT, 'README.md'), 'utf8').includes(`<p class="status-banner">${statusTag('draft-unverified')} The figures`));
});

test('a project whose page is not here yet is a note, and other bad links still fail', () => {
  const dir = copyRepo();
  try {
    const path = join(dir, 'data/projects.json');
    writeFileSync(path, JSON.stringify([{ ...PROJECT, url: '/later/' }, { ...PROJECT, slug: 'here', url: '/about/' }]));
    writeOutputs(dir);
    assert.deepEqual(runChecks(dir), []);
    assert.deepEqual(siteNotes(dir), ['project "one" points to /later/, which is not in this copy of the site yet']);
    assert.match(readFileSync(join(dir, 'sitemap.xml'), 'utf8'), /\/projects\/<\/loc>/);

    writeFileSync(path, JSON.stringify([{ ...PROJECT, url: '/later/', show: false }]));
    writeOutputs(dir);
    assert.deepEqual([runChecks(dir), siteNotes(dir)], [[], []]);
    assert.doesNotMatch(readFileSync(join(dir, 'sitemap.xml'), 'utf8'), /\/projects\//);

    writeFileSync(path, JSON.stringify([{ ...PROJECT, url: '//later/', status: 'draft' }]));
    const errors = runChecks(dir).join('\n');
    assert.match(errors, /projects\.json: \$\[0\]\.url/);
    assert.match(errors, /projects\.json: \$\[0\]\.status/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('counts on the real home page match the data files', () => {
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
  const counts = sectionCounts(loadSiteData(ROOT));
  const elsewhere = read('data/elsewhere.json').filter((e) => e.kind !== 'talk').length;
  assert.equal(counts['/output/'], elsewhere + read('output/posts.json').length);
  assert.equal(counts['/intake/'], read('intake/intake.json').length);
  assert.equal(counts['/captures/'], read('captures/photos/photos.json').filter((p) => p.status === 'published').length);
});

test('homePhoto prefers the chosen photo, then the newest landscape', () => {
  const entries = MKE.normalizeAll(HOME);
  assert.equal(homePhoto({}, entries).slug, 'wide-jpg');
  assert.equal(homePhoto({ home: { photo: 'tall-jpg' } }, entries).slug, 'tall-jpg');
  assert.equal(homePhoto({}, []), null);
});

test('a page\'s own address follows baseUrl', () => {
  const page = '<link rel="canonical" href="https://old.example/about/">\n<meta property="og:url" content="https://old.example/about/">';
  const html = stampPage(page, 'about/index.html', { site: { title: 'T', baseUrl: 'https://new.example' } });
  assert.doesNotMatch(html, /old\.example/);
  assert.equal(html.match(/https:\/\/new\.example\/about\//g).length, 2);
});

// ---------- captures page ----------

const shot = (file, section, date, location, more) =>
  ({ file, section, date, location, thumb: `thumbs/${file}`, display: `display/${file}`, width: 3, height: 2, ...more });
const TRIPS = [
  shot('a.jpg', '11.25 | BER-PAR', '2025-11-25', 'Paris', { caption: 'By <the> river' }),
  shot('b.jpg', '11.25 | BER-PAR', '2025-11-20', 'Berlin'),
  shot('c.jpg', '03.26 | ATL', '2026-03-30', 'Atlanta'),
  shot('d.jpg', '03.26 | ATL', '2026-04-02', 'Atlanta'),
  shot('e.jpg', '', '2026-05-01', 'Rome'),
  shot('f.jpg', '03.26 | ATL', '2026-04-02', 'Atlanta', { status: 'draft' }),
];

test('groupTrips puts the newest trip first and photos with no trip last', () => {
  const trips = groupTrips(TRIPS);
  assert.deepEqual(trips.map((t) => t.title), ['Atlanta', 'Berlin and Paris', 'Other photos']);
  assert.deepEqual(trips.map((t) => t.dates), ['Mar to Apr 2026', 'Nov 2025', '']);
  assert.equal(trips[0].places[0].photos.length, 2);
});

test('site settings can name a trip and order its places', () => {
  const settings = { '11.25 | BER-PAR': { title: 'Paris first', places: ['Paris', 'Berlin'] } };
  const trip = groupTrips(TRIPS, settings)[1];
  assert.equal(trip.title, 'Paris first');
  assert.deepEqual(trip.places.map((p) => p.name), ['Paris', 'Berlin']);
});

test('monthSpan names one month, two months, or two years', () => {
  assert.equal(monthSpan('2025-11-25', '2025-11-28'), 'Nov 2025');
  assert.equal(monthSpan('2025-11-25', '2025-12-01'), 'Nov to Dec 2025');
  assert.equal(monthSpan('2025-12-30', '2026-01-02'), 'Dec 2025 to Jan 2026');
  assert.equal(monthSpan('2025', '2025'), '2025');
});

test('rowsFor keeps every photo in order', () => {
  assert.deepEqual(rowsFor([1.5, 1.5, 1.5], 2.4), [[0], [1, 2]]);
  assert.deepEqual(rowsFor([0.66, 1.5, 0.66, 0.66, 0.66, 1.5, 0.66], 2.4), [[0, 1], [2, 3, 4], [5, 6]]);
  assert.deepEqual(rowsFor([], 2.4), []);
});

const ONE_TRIP = TRIPS.filter((p) => p.section === '11.25 | BER-PAR');

test('with one trip the captures page shows its photos, and there are no trip pages', () => {
  const data = { site: {}, photos: ONE_TRIP };
  const html = capturesLines(data).join('\n');
  assert.match(html, /<a href="#trip-11-25-ber-par-berlin">Berlin<\/a> and <a/);
  assert.match(html, /data-caption="Paris, Nov 2025. By &lt;the&gt; river"/);
  assert.doesNotMatch(html, /trip-list|All trips/);
  assert.deepEqual(tripPages(data), {});
  assert.deepEqual(new Set(MKE.normalizeAll(data).map((e) => e.url)), new Set(['/captures/']));
  assert.match(capturesLines({ site: {}, photos: [] }).join('\n'), /No photos yet/);
});

test('with several trips the captures page lists them, newest first, with no trip last', () => {
  const html = capturesLines({ site: {}, photos: TRIPS }).join('\n');
  assert.deepEqual([...html.matchAll(/<a href="([^"]+)"><span class="contents-name">([^<]+)<.*?contents-count">(\d+)</g)].map((m) => m.slice(1)), [
    ['/captures/atl/', 'Atlanta', '2'],
    ['/captures/ber-par/', 'Berlin and Paris', '2'],
    ['/captures/other-photos/', 'Other photos', '1'],
  ]);
  assert.match(html, /<p>Mar to Apr 2026<\/p>/);
  assert.equal(html.match(/<img /g).length, 3);
  assert.equal(html.match(/loading="lazy"/g).length, 2);
  assert.doesNotMatch(html, /trip-photos|f\.jpg/);
});

test('each trip gets a page with its photos and links to its neighbours', () => {
  const pages = tripPages({ site: { title: 'MKE' }, photos: TRIPS });
  assert.deepEqual(Object.keys(pages), ['captures/atl/index.html', 'captures/ber-par/index.html', 'captures/other-photos/index.html']);
  const html = pages['captures/ber-par/index.html'];
  assert.match(html, /<title>Berlin and Paris, Nov 2025 – MKE<\/title>/);
  assert.match(html, /<h1 [^>]*><a href="#trip-11-25-ber-par-berlin">Berlin<\/a> and <a/);
  assert.match(html, /<p>Nov 2025\. 2 photographs\. <a href="\/captures\/">All trips<\/a><\/p>/);
  assert.match(html, /id="a-jpg" data-caption="Paris, Nov 2025. By &lt;the&gt; river"/);
  assert.doesNotMatch(html, /c\.jpg|e\.jpg/);
  assert.match(html, /Previous<\/span> <a href="\/captures\/atl\/">Atlanta, Mar to Apr 2026</);
  assert.match(html, /Next<\/span> <a href="\/captures\/other-photos\/">Other photos</);
  assert.doesNotMatch(pages['captures/atl/index.html'], /Previous<|f\.jpg/);
});

test('a photo links to its place on its trip\'s page', () => {
  const data = { site: {}, photos: TRIPS };
  const pages = tripPages(data);
  for (const entry of MKE.normalizeAll(data)) {
    const [path, id] = entry.url.split('#');
    assert.ok(pages[`${path.slice(1)}index.html`].includes(` id="${id}"`), entry.url);
  }
});

test('trip names are short, unique, and stay put when trips are added', () => {
  const slugs = (...sections) => {
    const all = MKE.tripSlugs(sections.map((section) => ({ section })));
    return sections.map((section) => all[section]);
  };
  assert.deepEqual(slugs('03.26 | TYO', '05.27 | TYO', '09.27 | TYO', '01.24 | TYO'), ['tyo', 'tyo-2027', 'tyo-2027-09', 'tyo-2024']);
  assert.deepEqual(slugs('', '01.26 | Photos', 'A walk', 'A walk!', '東京'), ['other-photos', 'photos-2026', 'a-walk', 'a-walk-2', 'trip']);
});

test('a trip\'s cover is its first landscape photo, or the one named in the settings', () => {
  const photos = [
    shot('late.jpg', 'T', '2026-01-03'),
    shot('tall.jpg', 'T', '2026-01-01', 'Rome', { width: 2, height: 3 }),
    shot('wide.jpg', 'T', '2026-01-02'),
  ];
  const cover = (list, settings) => groupTrips(list, settings)[0].cover.file;
  assert.equal(cover(photos), 'wide.jpg');
  assert.equal(cover([photos[1]]), 'tall.jpg');
  assert.equal(cover(photos, { T: { cover: 'late-jpg' } }), 'late.jpg');
  assert.equal(cover(photos, { T: { cover: 'gone' } }), 'wide.jpg');
});

test('Captures can say where its photos are from, and the home page shows a line only when the menu gives one', () => {
  assert.equal(capturesText({ site: {}, photos: [] }), '');
  assert.equal(capturesText({ site: {}, photos: ONE_TRIP }), 'Photographs from Berlin and Paris');
  const three = [...ONE_TRIP, shot('g.jpg', '11.25 | BER-PAR', '2025-11-29', 'Rome')];
  assert.equal(capturesText({ site: {}, photos: three }), 'Photographs from Berlin, Paris, and Rome');
  assert.equal(capturesText({ site: {}, photos: TRIPS }), 'Photographs from 2 trips');
  const home = (text) => homeLines({ photos: TRIPS, site: { nav: [{ label: 'Captures', path: '/captures/', text }] } }).join('\n');
  assert.doesNotMatch(home(undefined), /<p>/);
  assert.match(home('My own line'), /<p>My own line<\/p>/);
});

test('the build writes trip pages, checks them, and removes those of trips that are gone', () => {
  const dir = copyRepo();
  try {
    const path = join(dir, 'captures/photos/photos.json');
    // Start from a single trip, however many the site has.
    const photos = JSON.parse(readFileSync(path, 'utf8')).filter((photo) => photo.section === '11.25 | BER-PAR');
    const before = JSON.stringify(photos);
    writeFileSync(path, before);
    const siteFile = join(dir, 'data/site.json');
    const site = JSON.parse(readFileSync(siteFile, 'utf8'));
    site.trips = { '11.25 | BER-PAR': site.trips['11.25 | BER-PAR'] };
    writeFileSync(siteFile, JSON.stringify(site));
    writeOutputs(dir);
    removeLeftovers(dir);
    const copy = { ...photos[0], id: 'new-one', file: 'New one.jpeg', section: '03.26 | TYO', location: 'Tokyo', date: '2026-03-02' };
    writeFileSync(path, JSON.stringify([...photos, copy]));
    const written = writeOutputs(dir);
    assert.ok(written.includes('captures/tyo/index.html') && written.includes('captures/ber-par/index.html'));
    assert.deepEqual(writeOutputs(dir), []);
    assert.deepEqual(runChecks(dir), []);
    const page = readFileSync(join(dir, 'captures/tyo/index.html'), 'utf8');
    assert.match(page, /<link rel="canonical" href="https:\/\/[^"]+\/captures\/tyo\/">/);
    assert.match(page, /<a href="\/captures\/" class="active">Captures<\/a>/);
    assert.match(readFileSync(join(dir, 'sitemap.xml'), 'utf8'), /\/captures\/tyo\/<\/loc><lastmod>2026-03-02</);
    assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /href="\/captures\/ber-par\/#file-00004-jpeg"/);

    rmSync(join(dir, 'captures/tyo'), { recursive: true });
    assert.match(runChecks(dir).join('\n'), /captures\/index.html: link "\/captures\/tyo\/" does not resolve/);
    writeOutputs(dir);

    writeFileSync(path, before);
    assert.match(runChecks(dir).join('\n'), /captures\/ber-par\/index.html: its trip or section is gone/);
    writeOutputs(dir);
    assert.deepEqual(removeLeftovers(dir), ['captures/ber-par/index.html', 'captures/tyo/index.html']);
    assert.ok(!existsSync(join(dir, 'captures/ber-par')) && existsSync(path));
    assert.deepEqual(runChecks(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- Output page and the foot of its pages ----------

const OUTPUT_DATA = {
  site: { types: { essay: { path: '/output/', label: 'Essay' }, capture: { path: '/captures/' } }, home: { photo: 'home' } },
  tags: { history: { label: 'History', color: '#8B7355' } },
  posts: [
    { slug: 'newer', type: 'essay', title: 'Newer <one>', date: '2026-01', status: 'draft', tags: [] },
    { slug: 'older', type: 'essay', title: 'Older one', date: '2025-09', status: 'published', summary: 'A summary.', tags: ['history'] },
  ],
  series: [{ slug: 's', type: 'series', title: 'A series', status: 'idea', parts: [{ part: 1, title: 'One' }] }],
  photos: [
    { id: 'home', file: 'home.jpg', display: 'display/home.jpg', width: 3, height: 2, location: 'Paris', date: '2025-11-25', status: 'published' },
    { id: 'wide', file: 'wide.jpg', display: 'display/wide.jpg', width: 3, height: 2, location: 'Berlin', date: '2025-11-25', alt: 'A "wide" view', status: 'published' },
    { id: 'tall', file: 'tall.jpg', display: 'display/tall.jpg', width: 2, height: 3, location: 'Berlin', date: '2025-11-25', status: 'published' },
  ],
};

const ELSEWHERE = [
  { kind: 'writing', title: 'Biden\'s "big" rule', outlet: 'CEPA', date: '2025-10-07', coauthors: ['A B', 'C D', 'E F'], url: 'https://example.com/a' },
  { kind: 'writing', title: 'No day known', outlet: 'CEPA', date: '2025', url: 'https://example.com/b' },
  { kind: 'mention', title: 'Behind a paywall', outlet: 'Daily', date: '2026-02-03' },
  { kind: 'citation', title: 'A report', outlet: 'Institute', date: '2024-12', url: 'https://example.com/c' },
  { kind: 'talk', title: 'A talk', outlet: 'University', date: '2024-02-20' },
];

test('output page mixes pieces here and elsewhere, newest first', () => {
  assert.deepEqual(pieces(OUTPUT_DATA).map((p) => p.slug), ['newer', 'older']);
  const data = { ...OUTPUT_DATA, elsewhere: ELSEWHERE };
  assert.deepEqual(writingRows(data).map((r) => r.title), ['Newer <one>', 'Biden’s “big” rule', 'Older one', 'No day known']);
  const html = outputLines(data).join('\n');
  assert.match(html, /<a href="\/output\/newer\/">Newer &lt;one&gt;<\/a><\/h3>\n\s*<p class="meta"><span class="row-where">Here<\/span>, essay, draft, Jan <span class="row-latest">/);
  assert.match(html, /<a href="https:\/\/example\.com\/a" rel="noopener">[\s\S]*?CEPA<\/span>, Oct 7, with A B, C D, and E F</);
  assert.match(html, /<h3>Behind a paywall<\/h3>/);
  assert.match(html, /<p class="row-lead">Daily<\/p>[\s\S]*?<p class="meta">Subscribers only, Feb 3</);
  assert.match(html, /<p class="row-lead">Institute<\/p>\n\s*<h3><a href="https:\/\/example\.com\/c" rel="noopener">A report<\/a><\/h3>\n\s*<p class="meta">Dec 2024</);
  assert.match(html, /Spoke at<\/p>[\s\S]*University<\/span>, Feb 20 2024</);
  assert.match(html, /id="personal"[\s\S]*Series, idea, 1 part</);
  assert.equal(outputCount(data), 4 + 1 + 1); // neither the talk nor the series is counted
});

test('output page folds older pieces away and hides empty groups', () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ kind: 'writing', title: `Piece ${i}`, outlet: 'CEPA', date: `${2024 - i}-05-01`, url: 'https://example.com/' }));
  const html = outputLines({ site: {}, elsewhere: many }).join('\n');
  assert.match(html, /<summary>Earlier writing, 2015 to 2016<\/summary>/);
  assert.ok(html.indexOf('Piece 7') < html.indexOf('<details') && html.indexOf('Piece 8') > html.indexOf('<details'));
  assert.doesNotMatch(html, /Mentioned|Cited|Spoke at/);
});

test('mentions and citations all show, with nothing folded away', () => {
  const many = ['mention', 'citation'].flatMap((kind) => Array.from({ length: 12 }, (_, i) =>
    ({ kind, title: `${kind} ${i}`, outlet: 'Daily', date: `${2024 - i}-05-01`, url: `https://example.com/${kind}/${i}` })));
  const html = outputLines({ site: {}, elsewhere: many }).join('\n');
  assert.doesNotMatch(html, /<details/);
  for (const { url } of many) assert.ok(html.includes(`<a href="${url}"`), url);
});

test('the strip on home has four different small photos, and never the tall one', () => {
  const photo = (id) => ({ ...OUTPUT_DATA.photos[1], id, display: `display/${id}.jpg`, thumb: `thumbs/${id}.jpg` });
  const photos = ['home', 'a', 'b', 'c', 'd', 'e', 'f'].map(photo);
  const site = { ...OUTPUT_DATA.site, home: { photo: 'home', closingPhoto: 'e' } };
  const strip = stripPhotos({ site, photos });
  assert.equal(strip[0].thumb, '/photos/thumbs/e.jpg');
  assert.equal(new Set(strip.map((p) => p.src)).size, 4);
  assert.ok(!strip.some((p) => p.src.includes('home')));
  assert.equal(stripPhotos({ site, photos: photos.slice(0, 3) }).length, 2);
  assert.deepEqual(stripPhotos({ site: { ...site, closingPhotos: false }, photos }), []);
  assert.match(homeLines({ site, photos }).join('\n'), /<ul class="home-strip"[\s\S]*src="\/photos\/thumbs\/e\.jpg" alt="A &quot;wide&quot; view"/);
});

test('rowDate and creditLine', () => {
  assert.equal(rowDate('2026-12-04'), 'Dec 4 2026');
  assert.equal(rowDate('2026-12', false), 'Dec');
  assert.equal(rowDate('2022', false), '');
  assert.match(creditLine({ site: { author: 'A', photoCredit: 'MKE', license: { name: 'CC BY-NC 4.0', url: 'u' } } }), /Photographs by MKE, <a href="u" rel="license">CC BY-NC 4\.0<\/a>/);
  assert.match(creditLine({ site: { author: 'A' } }), /Photographs by A </);
  assert.doesNotMatch(creditLine({ site: { author: 'A' } }, { tags: false }), /Tags/, 'home leaves the tags link out');
});

test('the RSS link waits until the feed has something in it', () => {
  const site = { author: 'A', types: { essay: { path: '/output/', label: 'Essay', feed: true } } };
  assert.doesNotMatch(creditLine({ site }), /RSS/);
  const posts = [{ slug: 'x', type: 'essay', title: 'X', date: '2026-12', status: 'published' }];
  assert.match(creditLine({ site, posts }), /href="\/feed.xml">RSS</);
});

test('a piece ends with its neighbours and one wide photo that is not the home photo', () => {
  const html = footLines(OUTPUT_DATA, '/output/older/').join('\n');
  assert.match(html, /Newer<\/span> <a href="\/output\/newer\/">/);
  assert.doesNotMatch(html, /Older<\/span>/);
  assert.match(html, /src="\/photos\/display\/wide\.jpg" alt="A &quot;wide&quot; view"/);
  assert.equal(closingPhoto(OUTPUT_DATA, '/series/').slug, 'wide');
  assert.doesNotMatch(footLines(OUTPUT_DATA, '/series/').join('\n'), /piece-nav/);
  const off = { ...OUTPUT_DATA, site: { ...OUTPUT_DATA.site, closingPhotos: false } };
  assert.equal(closingPhoto(off, '/series/'), null);
});

test('the foot is stamped once inside main on Output pages only', () => {
  const ctx = { site: { nav: [{ label: 'Output', path: '/output/', includes: ['/series/'] }] }, foot: () => ['<!-- mke:foot -->', '<p>x</p>', '<!-- /mke:foot -->'] };
  const page = '<html>\n<head>\n    <meta charset="UTF-8">\n</head>\n<body>\n    <main class="main">\n    </main>\n</body>\n</html>';
  const once = stampPage(page, 'series/index.html', ctx);
  assert.match(once, /<p>x<\/p>\n\s*<!-- \/mke:foot -->\n    <\/main>/);
  assert.equal(stampPage(once, 'series/index.html', ctx), once);
  assert.doesNotMatch(stampPage(page, 'about/index.html', ctx), /mke:foot/);
});

// Made-up personal entries, one of each kind, for the code that shows them.
const PERSONAL = {
  posts: [{ slug: 'sample-series-01', type: 'research', title: 'Sample part', date: '2026-02', status: 'draft', tags: [], series: 'sample-series', part: 1 }],
  series: [{ slug: 'sample-series', type: 'series', title: 'Sample series', date: '2026-01', status: 'in-progress', tags: [], parts: [{ part: 1, title: 'Sample part', slug: 'sample-series-01', status: 'draft' }] }],
  syllabi: [{ slug: 'sample-course', type: 'syllabus', title: 'Sample course', date: '2026-01', status: 'draft', tags: [], weeks: [] }],
  annotations: [{ slug: 'sample-playlist', type: 'annotation', kind: 'playlist', title: 'Sample playlist', date: '2026-01', status: 'draft', tags: [], source: { title: 'Sample playlist' }, notes: [] }],
};
const PERSONAL_FILES = { posts: 'output/posts.json', series: 'data/series.json', syllabi: 'data/syllabi.json', annotations: 'data/annotations.json' };
const PERSONAL_PAGES = ['series/index.html', 'syllabi/index.html', 'syllabi/course.html', 'annotations/index.html', 'annotations/playlist.html'];
const PERSONAL_ADDRESS = /\/(?:series|syllabi|annotations)\/|\/output\/[a-z0-9]/;

function writePersonal(dir, data) {
  for (const [name, path] of Object.entries(PERSONAL_FILES)) writeFileSync(join(dir, path), JSON.stringify(data[name] || []));
}

test('with no personal entries, Output and everything else leave them out', () => {
  const dir = copyRepo();
  try {
    writePersonal(dir, {});
    writeOutputs(dir);
    const html = readFileSync(join(dir, 'output/index.html'), 'utf8');
    assert.doesNotMatch(html, /Personal|Under construction/);
    const data = loadSiteData(dir);
    const counted = data.elsewhere.filter((e) => ['writing', 'mention', 'citation'].includes(e.kind)).length;
    assert.equal(outputCount(data), counted);
    assert.equal(outputCount({ ...data, series: PERSONAL.series }), counted);
    for (const file of ['feed.xml', 'sitemap.xml', 'data/index.json', 'output/index.html']) {
      assert.doesNotMatch(readFileSync(join(dir, file), 'utf8'), PERSONAL_ADDRESS, file);
    }
    for (const page of PERSONAL_PAGES) assert.ok(!existsSync(join(dir, page)), page);
    assert.deepEqual(runChecks(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('putting personal entries back brings their pages back, and emptying the files removes them', () => {
  const dir = copyRepo();
  try {
    writePersonal(dir, { ...PERSONAL, posts: [], series: [{ ...PERSONAL.series[0], parts: [] }] });
    assert.match(runChecks(dir).join('\n'), /syllabus "sample-course": page .* does not exist/);
    writeOutputs(dir);
    assert.deepEqual(writeOutputs(dir), []); // one build is enough
    assert.deepEqual(runChecks(dir), []);
    for (const page of PERSONAL_PAGES) {
      const html = readFileSync(join(dir, page), 'utf8');
      assert.doesNotMatch(html, /mke:template/);
      assert.match(html, /class="bar-name"[\s\S]*class="credit"/);
      assert.match(html, /class="bar-name" href="\/"/, 'the name in the top bar goes home');
    }
    const output = readFileSync(join(dir, 'output/index.html'), 'utf8');
    assert.match(output, /<a href="\/series\/\?id=sample-series">Sample series<\/a>[\s\S]*href="\/syllabi\/"[\s\S]*href="\/annotations\/"/);
    assert.match(output, /<a href="#personal"><span class="contents-name">Personal<\/span><\/a>/); // no count
    assert.match(readFileSync(join(dir, 'sitemap.xml'), 'utf8'), /\/syllabi\/course\.html\?id=sample-course</);
    assert.match(readFileSync(join(dir, 'feed.xml'), 'utf8'), /Sample playlist \(draft\)<\/title>/);

    writePersonal(dir, {});
    assert.match(runChecks(dir).join('\n'), /series\/index\.html: its trip or section is gone/);
    writeOutputs(dir);
    assert.doesNotMatch(readFileSync(join(dir, 'sitemap.xml'), 'utf8'), PERSONAL_ADDRESS);
    assert.deepEqual(removeLeftovers(dir).sort(), [...PERSONAL_PAGES].sort());
    assert.ok(!existsSync(join(dir, 'syllabi')));
    assert.deepEqual(writeOutputs(dir), []);
    assert.deepEqual(runChecks(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'mke-check-'));
  for (const path of ['data', 'schemas', 'js', 'css', 'output', 'captures', 'intake', 'photos', 'tags', 'templates', 'about', 'projects', 'index.html', '404.html', 'tags.json', 'feed.xml', 'favicon.svg', 'apple-touch-icon.png']) {
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  }
  return dir;
}
