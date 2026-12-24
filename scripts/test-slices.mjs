#!/usr/bin/env node
// Tests for the era pages and the shelves by era.   node scripts/test-slices.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSlices } from './build-slices.mjs';
import { ERAS, byYears, eraShelf, inSlice, yearsText } from '../js/eras.mjs';
import { CUBE, planShelves } from '../js/shelf-plan.mjs';
import { keyText, markPosition, noteLists, sliceItems, slicePhotos } from './lib/slices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const Reading = createRequire(import.meta.url)('../js/reading.js');
const Eras = await import('../js/eras.mjs');
const SLICE = [1930, 1980];
const intake = JSON.parse(readFileSync(join(ROOT, 'intake/intake.json'), 'utf8'));

test('an item belongs to the slice its years fall in', () => {
  assert.equal(inSlice({ years: [1949, 1949] }, SLICE), true);
  assert.equal(inSlice({ years: [1930, 1930] }, SLICE), true);
  assert.equal(inSlice({ years: [1980, 1980] }, SLICE), false); // opens the next slice
  assert.equal(inSlice({ years: [1980, 1980] }, [1980, 2030]), true);
  assert.equal(inSlice({ years: [1929, 1929] }, SLICE), false);
  assert.equal(inSlice({}, SLICE), false);
});

test('partly inside counts from ten years or a quarter; the long view never does', () => {
  assert.equal(inSlice({ years: [1968, 2017] }, SLICE), true);
  assert.equal(inSlice({ years: [1973, 1991] }, SLICE), true);
  assert.equal(inSlice({ years: [1975, 2017] }, SLICE), false);
  assert.equal(inSlice({ years: [1648, 2014] }, SLICE), false);
});

test('sliceItems sorts by year, earlier starts first', () => {
  const items = [[1949, 1949], [1945, 2009], [1945, 1945], [1908, 1941]].map((years) => ({ years }));
  assert.deepEqual(sliceItems(items, { years: SLICE }).map((i) => yearsText(i.years)),
    ['1908 to 1941', '1945', '1945 to 2009', '1949']);
});

test('markPosition clips to the slice', () => {
  assert.deepEqual(markPosition([1955, 1955], SLICE), { left: 51, width: 0 });
  assert.deepEqual(markPosition([1908, 2009], SLICE), { left: 0, width: 100 });
  assert.deepEqual(markPosition([1940, 1949], SLICE), { left: 20, width: 20 });
});

test('noteLists keeps headings, bullets and one level of nesting', () => {
  assert.deepEqual(noteLists('**One:**\n\n- a\n- b\n  - c\n\n**Two:**\n- d'), [
    { heading: 'One', items: [{ text: 'a', items: [] }, { text: 'b', items: [{ text: 'c', items: [] }] }] },
    { heading: 'Two', items: [{ text: 'd', items: [] }] },
  ]);
});

test('every intake item has years in order and says what they are', () => {
  for (const item of intake) {
    assert.ok(item.years && item.years[0] <= item.years[1], `${item.title}: years`);
    assert.ok(item.yearsAre, `${item.title}: yearsAre`);
  }
});

test('yearsText names single years, spans and BC', () => {
  assert.equal(yearsText([1949, 1949]), '1949');
  assert.equal(yearsText([1930, 1980]), '1930 to 1980');
  assert.equal(yearsText([-3000, 2018]), '3000 BC to 2018');
});

test('eraShelf gives everything one shelf', () => {
  const shelf = (...years) => eraShelf({ years });
  assert.equal(shelf(1968, 1968), '1930-1980');
  assert.equal(shelf(1980, 1980), '1980-2030');
  assert.equal(shelf(1755, 1804), '1730-1780'); // 25 years against 25: the earlier era
  assert.equal(shelf(1945, 2022), '1980-2030');
  assert.equal(shelf(-500, -500), 'before');
  assert.equal(shelf(1648, 2014), 'long');
  assert.equal(eraShelf({}), 'undated');
});

test('data/slices.json has one page for each era', () => {
  const slices = JSON.parse(readFileSync(join(ROOT, 'data/slices.json'), 'utf8'));
  assert.deepEqual(slices.map((s) => s.years), ERAS);
  assert.deepEqual(slices.map((s) => s.slug), ERAS.map((era) => era.join('-')));
});

test('shelves by era: the real list fits, oldest first, one shelf each', () => {
  const { placed, groups, overflow } = planShelves(intake, 'era');
  assert.deepEqual(overflow, []);
  assert.equal(new Set(placed.map((p) => p.item)).size, intake.length);
  assert.deepEqual(groups.map((g) => g.key),
    ['before', '1730-1780', '1780-1830', '1830-1880', '1880-1930', '1930-1980', '1980-2030', 'long']);
  const cubes = new Map();
  for (const p of placed) {
    const cube = [p.unit, p.col, p.row].join();
    assert.equal(cubes.get(cube) ?? p.group, p.group, `${cube} holds two eras`);
    cubes.set(cube, p.group);
    assert.ok(p.x + (p.faceOut ? p.size.depth : p.size.thickness) / 2 <= CUBE, `${p.item.title} sticks out`);
  }
});

test('the list can be split by era', () => {
  const items = [
    { type: 'book', title: 'New', years: [2017, 2017] },
    { type: 'book', title: 'Later', years: [1960, 1960] },
    { type: 'book', title: 'Sooner', years: [1945, 1945], status: 'finished' },
    { type: 'book', title: 'Unknown' },
  ];
  const view = (over) => Reading.sections(items, { status: 'all', type: 'all', order: 'era', ...over }, Eras)
    .map((s) => [s.label, s.items.map((i) => i.title)]);
  assert.deepEqual(view(), [['1930 to 1980', ['Sooner', 'Later']], ['1980 to 2030', ['New']], ['Not dated yet', ['Unknown']]]);
  assert.deepEqual(view({ status: 'finished' }), [['1930 to 1980', ['Sooner']]]);
  assert.deepEqual(items.toSorted(byYears).map((i) => i.title), ['Sooner', 'Later', 'New', 'Unknown']);
});

test('keyText only explains the marks that are there', () => {
  const book = { type: 'book', years: [1949, 1949] };
  const history = { type: 'book', years: [1945, 1953] };
  assert.equal(keyText([history]), 'A bar marks the years a book covers.');
  assert.equal(keyText([history, book, { type: 'movie', years: [1968, 1968] }]),
    'A bar marks the years a book covers. A dot marks the year a book or film came out.');
  assert.equal(keyText([{ type: 'speech', years: [1838, 1838] }]), 'A dot marks the year a speech was given.');
});

test('slicePhotos leaves out drafts, portraits and other years', () => {
  const photo = (over) => ({ date: '2025-11-25', thumb: 't.jpg', width: 3, height: 2, status: 'published', ...over });
  const photos = [photo(), photo({ status: 'draft' }), photo({ width: 1 }), photo({ date: '1979-01-01' })];
  assert.equal(slicePhotos(photos, { years: [1980, 2030] }).length, 1);
});

test('the committed slice pages are up to date (run node scripts/build-slices.mjs)', () => {
  for (const [path, html] of Object.entries(buildSlices(ROOT))) {
    assert.ok(readFileSync(join(ROOT, path), 'utf8') === html, `${path} is out of date`);
  }
});
