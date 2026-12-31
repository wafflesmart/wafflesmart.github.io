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
import { createRequire } from 'node:module';
import { CUBE, planShelves, sizeOf } from '../js/shelf-plan.mjs';
import { MKE } from './lib/data.mjs';
import { runChecks, internalLinks } from './check-site.mjs';
import { buildOutputs, atomDate, feedTitle } from './build.mjs';
import { homeIntake, homeLines, homePhoto, linkedDescription, underConstructionLines } from './lib/home.mjs';
import { capturesLines, groupTrips, monthSpan, rowsFor } from './lib/captures.mjs';
import { closingPhoto, footLines, outputLines, pieces } from './lib/output.mjs';
import { activeNavPath, htmlPages, pageUrl, stampPage, lastUpdated } from './lib/chrome.mjs';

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
    intake: [{ type: 'book', title: 'A Book', cover: 'a.jpg', status: 'finished' }],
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

test('intake groups: no status means shelf only, queued counts as want', () => {
  const items = [
    { type: 'book', title: 'Owned', onShelf: true },
    { type: 'book', title: 'Read', status: 'finished', onShelf: true },
    { type: 'music', title: 'Album', status: 'finished' },
    { type: 'book', title: 'Later', status: 'queued' },
  ];
  const view = (over) => Reading.sections(items, { status: 'all', type: 'all', order: 'added', ...over })
    .map((s) => [s.key, s.items.map((i) => i.title)]);
  assert.deepEqual(view(), [['finished', ['Read', 'Album']], ['want', ['Later']], ['shelf', ['Owned']]]);
  assert.deepEqual(view({ status: 'on-shelf' }), [['on-shelf', ['Owned', 'Read']]]);
  assert.deepEqual(view({ status: 'finished', type: 'book' }), [['finished', ['Read']]]);
  assert.deepEqual(view({ status: 'reading' }), []);
});

test('intake search needs every word, and looks past accents and curly quotes', () => {
  const items = [
    { type: 'book', title: "'Salem\u2019s Lot", creator: 'Stephen King', status: 'finished' },
    { type: 'book', title: 'Strength to Love', creator: 'Martin Luther King Jr.', status: 'finished', tags: ['speeches'] },
    { type: 'book', title: 'Love in the Time of Cholera', creator: 'Gabriel Garc\u00eda M\u00e1rquez', status: 'want' },
  ];
  const find = (query, over) => Reading.sections(items, { status: 'all', type: 'all', order: 'added', query, ...over })
    .flatMap((s) => s.items.map((i) => i.creator.split(' ')[0]));
  assert.deepEqual(find('king'), ['Stephen', 'Martin']);
  assert.deepEqual(find(' KING  love '), ['Martin']);
  assert.deepEqual(find("salem's"), ['Stephen']);
  assert.deepEqual(find('marquez'), ['Gabriel']);
  assert.deepEqual(find('speeches'), ['Martin']);
  assert.deepEqual(find('love', { status: 'want' }), ['Gabriel']);
  assert.deepEqual(find('zebra'), []);
  assert.equal(find('   ').length, 3);
});

test('intake sorting ignores articles and uses surnames, blanks last', () => {
  const items = [
    { title: 'Holy Bible' },
    { title: 'The Road', creator: 'Cormac McCarthy' },
    { title: "'Salem's Lot", creator: 'Stephen King' },
    { title: 'Strength to Love', creator: 'Martin Luther King Jr.' },
    { title: 'Love in the Time of Cholera', creator: 'Gabriel García Márquez', creatorSort: 'García Márquez' },
  ];
  const titles = (order) => Reading.sortItems(items, order).map((i) => i.title);
  assert.deepEqual(titles('title'), ['Holy Bible', 'Love in the Time of Cholera', 'The Road', "'Salem's Lot", 'Strength to Love']);
  assert.deepEqual(titles('creator'), ['Love in the Time of Cholera', "'Salem's Lot", 'Strength to Love', 'The Road', 'Holy Bible']);
});

test('shelf plan: every item of the real list gets a place, and nothing overlaps', () => {
  const items = JSON.parse(readFileSync(join(ROOT, 'intake/intake.json'), 'utf8'));
  const { placed, groups, overflow } = planShelves(items);
  assert.deepEqual(overflow, []);
  assert.equal(new Set(placed.map((p) => p.item)).size, items.length);
  assert.equal(groups.reduce((sum, g) => sum + g.count, 0), items.length);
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

test('shelf plan: reading and want get their own cubes, and an overfull group is reported', () => {
  const book = (n, extra) => ({ type: 'book', title: 'Book ' + n, tags: ['fiction'], ...extra });
  const { groups } = planShelves([book(1, { status: 'reading' }), book(2, { status: 'want' }), book(3)]);
  assert.deepEqual(groups.map((g) => g.key), ['reading', 'want', 'fiction']);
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
  assert.match(out['feed.xml'], /\(draft\)<\/title>/);
  assert.match(out['sitemap.xml'], /<loc>https:\/\/wafflesmart.github.io\/output\/<\/loc>/);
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
const CTX = { site: SITE, updated: '2026-02-14' };

test('pageUrl and activeNavPath', () => {
  assert.equal(pageUrl('index.html'), '/');
  assert.equal(pageUrl('about/index.html'), '/about/');
  assert.equal(pageUrl('output/post.html'), '/output/post.html');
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
  assert.match(once, /<div class="container">\n        <!-- mke:sidebar -->/);
  assert.match(once, /<a href="\/output\/" class="active">Output<\/a>/);
  assert.match(once, /Updated <time datetime="2026-02-14">Feb 2026<\/time>/);
  assert.match(once, /<title>X<\/title>/);
});

test('stampPage replaces an existing block and leaves templates alone', () => {
  const page = '<head>\n  <!-- mke:head -->\n  old\n  <!-- /mke:head -->\n</head>\n<body>\n  <!-- mke:sidebar -->old<!-- /mke:sidebar -->\n</body>\n';
  const out = stampPage(page, 'tags/index.html', CTX);
  assert.doesNotMatch(out, /old/);
  assert.match(out, /  <link rel="stylesheet" href="\/css\/components.css">/);
  assert.match(out, /class="active" aria-current="page">Tags/);
  const template = '<!-- mke:template -->\n<head>\n</head>\n';
  assert.equal(stampPage(template, 'templates/essay.html', CTX), template);
});

test('lastUpdated is the newest data date', () => {
  assert.equal(lastUpdated({ site: {}, posts: [{ slug: 'a', title: 'A', date: '2025-09', updated: '2026-03-02' }] }), '2026-03-02');
});

test('check-site flags a page whose sidebar was edited by hand', () => {
  const dir = copyRepo();
  try {
    const path = join(dir, 'about/index.html');
    writeFileSync(path, readFileSync(path, 'utf8').replace('>Captures<', '>Photos<'));
    assert.match(runChecks(dir).join('\n'), /about\/index.html: shared head or sidebar is out of date/);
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
  intake: [{ type: 'book', title: 'First', status: 'finished' }, { type: 'book', title: 'Second', status: 'reading' }],
};

test('home page shows the newest readable item from each section', () => {
  const html = homeLines(HOME).join('\n');
  assert.match(html, /New &lt;essay&gt;/);
  assert.match(html, /Essay, draft, Feb 2026/);
  assert.match(html, /href="\/output\/part-1\/">Part one/);
  assert.match(html, /Second[\s\S]*Book, reading now/);
  assert.doesNotMatch(html, /Only an idea|Old essay|same-month|First/);
});

test('home page research row can link to another site', () => {
  const research = { label: 'Research', path: '/series/', link: 'https://example.com/', linkText: 'Read it there' };
  const html = homeLines({ ...HOME, site: { ...HOME.site, research } }).join('\n');
  assert.match(html, /href="https:\/\/example.com\/">Read it there/);
  assert.match(html, /Research, on example.com/);
  assert.doesNotMatch(html, /Part one/);
});

test('linkedDescription links words to their sections', () => {
  const site = { description: 'Photos & research.', home: { links: { Photos: '/captures/', research: '/series/', missing: '/x/' } } };
  assert.equal(linkedDescription(site), '<a href="/captures/">Photos</a> &amp; <a href="/series/">research</a>.');
  site.research = { label: 'Research', path: '/series/', link: 'https://example.com/' };
  assert.match(linkedDescription(site), /<a href="https:\/\/example.com\/">research<\/a>/);
  assert.equal(linkedDescription({ description: 'A <b>' }), 'A &lt;b&gt;');
});

test('underConstructionLines lists what is to come', () => {
  assert.deepEqual(underConstructionLines({}), []);
  const [line] = underConstructionLines({ underConstruction: [{ label: 'A', path: '/a/' }, { label: 'b' }, { label: 'c' }] });
  assert.match(line, /Under construction: <a href="\/a\/">A<\/a>, b and c\./);
});

test('homePhoto prefers the chosen photo, then the newest landscape', () => {
  const entries = MKE.normalizeAll(HOME);
  assert.equal(homePhoto({}, entries).slug, 'wide-jpg');
  assert.equal(homePhoto({ home: { photo: 'tall-jpg' } }, entries).slug, 'tall-jpg');
  assert.equal(homePhoto({}, []), null);
});

test('homeIntake falls back from reading to newest dated to first', () => {
  const items = [{ title: 'a' }, { title: 'b', date: '2026-01' }, { title: 'c', date: '2026-02' }];
  assert.equal(homeIntake({ intake: items }).title, 'c');
  assert.equal(homeIntake({ intake: [items[0]] }).title, 'a');
  assert.equal(homeIntake({}), null);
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
  assert.deepEqual(trips.map((t) => t.dates), ['March to April 2026', 'November 2025', '']);
  assert.equal(trips[0].places[0].photos.length, 2);
});

test('site settings can name a trip and order its places', () => {
  const settings = { '11.25 | BER-PAR': { title: 'Paris first', places: ['Paris', 'Berlin'] } };
  const trip = groupTrips(TRIPS, settings)[1];
  assert.equal(trip.title, 'Paris first');
  assert.deepEqual(trip.places.map((p) => p.name), ['Paris', 'Berlin']);
});

test('monthSpan names one month, two months, or two years', () => {
  assert.equal(monthSpan('2025-11-25', '2025-11-28'), 'November 2025');
  assert.equal(monthSpan('2025-11-25', '2025-12-01'), 'November to December 2025');
  assert.equal(monthSpan('2025-12-30', '2026-01-02'), 'December 2025 to January 2026');
  assert.equal(monthSpan('2025', '2025'), '2025');
});

test('rowsFor keeps every photo in order', () => {
  assert.deepEqual(rowsFor([1.5, 1.5, 1.5], 2.4), [[0], [1, 2]]);
  assert.deepEqual(rowsFor([0.66, 1.5, 0.66, 0.66, 0.66, 1.5, 0.66], 2.4), [[0, 1], [2, 3, 4], [5, 6]]);
  assert.deepEqual(rowsFor([], 2.4), []);
});

test('captures page links trips and places, escapes captions and leaves out drafts', () => {
  const html = capturesLines({ site: {}, photos: TRIPS }).join('\n');
  assert.match(html, /class="trip-index"/);
  assert.match(html, /<a href="#trip-11-25-ber-par-berlin">Berlin<\/a> and <a/);
  assert.match(html, /data-caption="Paris, Nov 2025. By &lt;the&gt; river"/);
  assert.doesNotMatch(html, /f\.jpg/);
  assert.match(capturesLines({ site: {}, photos: [] }).join('\n'), /No photos yet/);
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

test('output page lists pieces newest first, with tags as dots and the series', () => {
  assert.deepEqual(pieces(OUTPUT_DATA).map((p) => p.slug), ['newer', 'older']);
  const html = outputLines(OUTPUT_DATA).join('\n');
  assert.match(html, /Newer &lt;one&gt;<\/a><\/h2>/);
  assert.match(html, /Essay, draft, Jan 2026</);
  assert.match(html, /Essay, Sep 2025<span class="tag-chips"><a class="tag-chip" href="\/tags\/\?tag=history" style="--tag-color: #8B7355">History</ );
  assert.match(html, /Series, idea, 1 part</);
  assert.match(html, /Syllabi<\/a> \(under construction\)/);
  assert.doesNotMatch(html, /tag-pill/);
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
  assert.match(once, /<p>x<\/p>\n\s*<!-- \/mke:foot -->\n\s*<!-- mke:end -->/);
  assert.equal(stampPage(once, 'series/index.html', ctx), once);
  const about = stampPage(page, 'about/index.html', ctx);
  assert.doesNotMatch(about, /mke:foot/);
  // A page that already has its end line gets the foot above it.
  assert.equal(stampPage(about, 'series/index.html', ctx), once);
});

test('every page ends with one line, and only Intake leaves out the photo credit', () => {
  const site = { author: 'MKE', license: { name: 'CC BY-NC 4.0', url: 'https://example.org/by-nc' } };
  const page = '<body>\n    <main id="main" class="main">\n    </main>\n</body>';
  const about = stampPage(page, 'about/index.html', { site });
  assert.match(about, /Photos by MKE, <a href="https:\/\/example.org\/by-nc"/);
  assert.equal(stampPage(about, 'about/index.html', { site }), about);
  const intake = stampPage(page, 'intake/index.html', { site });
  assert.match(intake, /site-end/);
  assert.doesNotMatch(intake, /Photos by/);
});

test('every page has somewhere for "Skip to content" to go', () => {
  for (const page of htmlPages(ROOT)) assert.match(readFileSync(join(ROOT, page), 'utf8'), /<main id="main"/, page);
});

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'mke-check-'));
  for (const path of ['data', 'schemas', 'js', 'css', 'output', 'captures', 'intake', 'photos', 'tags', 'series', 'syllabi', 'annotations', 'about', 'index.html', '404.html', 'tags.json', 'feed.xml', 'favicon.svg', 'apple-touch-icon.png']) {
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  }
  return dir;
}
