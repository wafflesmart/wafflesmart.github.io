#!/usr/bin/env node
// Tests for the slice pages.   node scripts/test-slices.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSlices } from './build-slices.mjs';
import { inSlice, markPosition, noteLists, sliceItems, yearsText } from './lib/slices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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

test('the committed slice pages are up to date (run node scripts/build-slices.mjs)', () => {
  for (const [path, html] of Object.entries(buildSlices(ROOT))) {
    assert.ok(readFileSync(join(ROOT, path), 'utf8') === html, `${path} is out of date`);
  }
});
