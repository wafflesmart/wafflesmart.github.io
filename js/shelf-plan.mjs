// Decides what stands where in the 3D room (js/shelf-room.mjs). No three.js and no
// page here, so scripts/test-site.mjs can test it. Lengths are in metres.

import { ERA_SHELVES, byYears, eraShelf } from './eras.mjs';

export const CUBE = 0.335;  // inside width and height of one cube
export const BOARD = 0.03;
export const PITCH = CUBE + BOARD;
export const DEPTH = 0.39;
export const ROWS = 4;

// Three shelf units around the visitor. Every unit is ROWS cubes high; the bottom row
// holds baskets and the top row of the middle unit holds the turntable and speakers.
export const UNITS = [
  { key: 'left', cols: 2 },
  { key: 'middle', cols: 4 },
  { key: 'right', cols: 2 },
];

// The first group that accepts an item gets it. "cubes" are filled in order, as
// [unit, column, row]; items are spread evenly over as many cubes as they need.
export const GROUPS = [
  {
    key: 'reading', label: 'Reading now',
    accepts: (item) => item.status === 'reading',
    cubes: [['right', 0, 0]],
  },
  {
    key: 'want', label: 'Want to read',
    accepts: (item) => item.status === 'want' || item.status === 'queued',
    cubes: [['right', 1, 0]],
  },
  {
    key: 'records', label: 'Records',
    accepts: (item) => item.type === 'music',
    cubes: [['middle', 1, 1], ['middle', 2, 1]],
  },
  {
    key: 'film', label: 'Film and speeches',
    accepts: (item) => item.type !== 'book',
    cubes: [['right', 1, 2]],
  },
  {
    key: 'fiction', label: 'Fiction',
    accepts: (item) => hasTag(item, 'fiction'),
    cubes: [['left', 0, 0], ['left', 1, 0], ['left', 0, 1], ['left', 1, 1], ['left', 0, 2], ['left', 1, 2]],
  },
  {
    key: 'ideas', label: 'Faith and ideas',
    accepts: (item) => !hasTag(item, 'history') && !hasTag(item, 'politics'),
    cubes: [['right', 0, 1], ['right', 1, 1], ['right', 0, 2]],
  },
  {
    key: 'history', label: 'History and politics',
    accepts: () => true,
    cubes: [['middle', 0, 1], ['middle', 3, 1], ['middle', 0, 2], ['middle', 1, 2], ['middle', 2, 2], ['middle', 3, 2]],
  },
];

// The same shelves by era: time runs from the left unit to the right one.
const ERA_CUBES = {
  before: [['left', 0, 0]],
  '1730-1780': [['left', 0, 1]],
  '1780-1830': [['left', 0, 2]],
  '1830-1880': [['left', 1, 0]],
  '1880-1930': [['left', 1, 1], ['left', 1, 2]],
  '1930-1980': [['middle', 0, 1], ['middle', 0, 2], ['middle', 1, 1], ['middle', 1, 2]],
  '1980-2030': [['middle', 2, 1], ['middle', 2, 2], ['middle', 3, 1], ['middle', 3, 2], ['right', 0, 0], ['right', 0, 1], ['right', 0, 2]],
  long: [['right', 1, 0], ['right', 1, 1]],
  undated: [['right', 1, 2]],
};

const ERA_GROUPS = ERA_SHELVES.map(({ key, label }) => ({
  key, label, accepts: (item) => eraShelf(item) === key, cubes: ERA_CUBES[key],
}));

const GAP = 0.0012;
const MARGIN = 0.008;

function hasTag(item, tag) {
  return (item.tags || []).includes(tag);
}

/** Steady pseudo-random number in [0, 1) from a string, so a book keeps its size. */
export function chance(text, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** { thickness, height, depth } of an item. */
export function sizeOf(item) {
  const key = item.title + (item.creator || '');
  if (item.type === 'music') return { thickness: 0.011, height: 0.312, depth: 0.312 };
  if (item.type !== 'book') return { thickness: 0.018, height: 0.19, depth: 0.135 };
  const height = 0.2 + 0.045 * chance(key, 1);
  return { thickness: 0.019 + 0.018 * chance(key, 2), height, depth: height * 0.66 };
}

/**
 * Places every item, by kind (GROUPS) or by era. Returns { placed, groups, overflow }:
 *   placed  [{ item, group, unit, col, row, x, y, lean, faceOut, size }]
 *           x is the item's centre from the cube's left inside wall; y is its foot
 *           above the cube's floor; lean is in radians.
 *   groups  [{ key, label, unit, col, row, count }] for groups with items; col and row
 *           are the group's first cube
 *   overflow  items that no cube had room for (the test keeps this empty)
 */
export function planShelves(items, by = 'kind') {
  const shelves = by === 'era' ? ERA_GROUPS : GROUPS;
  const ordered = by === 'era' ? [...items].sort(byYears) : items;
  const buckets = new Map(shelves.map((g) => [g.key, []]));
  for (const item of ordered) buckets.get(shelves.find((g) => g.accepts(item)).key).push(item);

  const placed = [];
  const groups = [];
  const overflow = [];
  for (const group of shelves) {
    const members = buckets.get(group.key);
    if (!members.length) continue;
    const [unit, col, row] = group.cubes[0];
    groups.push({ key: group.key, label: group.label, unit, col, row, count: members.length });
    const cubes = fillCubes(members, group.cubes.length);
    overflow.push(...cubes.overflow);
    // A spare record cube shows one sleeve from the front.
    const sleeve = members.find((item) => item.type === 'music' && item.cover);
    if (group.key === 'records' && sleeve && members.length > 3 && cubes.length < group.cubes.length) {
      cubes[0] = cubes[0].filter((item) => item !== sleeve);
      cubes.push([sleeve]);
    }
    cubes.forEach((cubeItems, i) => {
      const [u, c, r] = group.cubes[i];
      for (const spot of arrange(cubeItems)) placed.push({ ...spot, group: group.key, unit: u, col: c, row: r });
    });
  }
  return { placed, groups, overflow };
}

function widthOf(item) {
  return sizeOf(item).thickness + GAP;
}

/** Splits items over the fewest cubes that hold them comfortably, evenly by width. */
function fillCubes(items, available) {
  const room = CUBE - 2 * MARGIN;
  const total = items.reduce((sum, item) => sum + widthOf(item), 0);
  const count = Math.min(available, Math.max(1, Math.ceil(total / (room * 0.8))));
  const target = total / count;
  const cubes = Array.from({ length: count }, () => []);
  cubes.overflow = [];
  let cube = 0;
  let used = 0;
  let before = 0;
  for (const item of items) {
    const w = widthOf(item);
    const full = used + w > room;
    const enough = before + w / 2 > target * (cube + 1);
    if (used && (full || enough) && cube < count - 1) {
      cube += 1;
      used = 0;
    }
    if (used + w > room) cubes.overflow.push(item);
    else {
      cubes[cube].push(item);
      used += w;
    }
    before += w;
  }
  return cubes;
}

/** Stands items side by side. With space left over, one cover faces out or the last book leans. */
function arrange(items) {
  const spots = [];
  const total = items.reduce((sum, item) => sum + widthOf(item), 0);
  const free = CUBE - 2 * MARGIN - total;

  // One or two things alone in a cube stand with their covers to the front.
  if (items.every((item) => item.cover) && items.reduce((sum, item) => sum + sizeOf(item).depth, 0) < CUBE - 0.02) {
    const slot = CUBE / items.length;
    return items.map((item, i) => ({ item, size: sizeOf(item), x: slot * (i + 0.5), y: 0, lean: 0, faceOut: true }));
  }

  const show = free > 0.12 && items.length > 3
    ? items.find((item) => item.cover && item.type === 'book' && sizeOf(item).depth < free - 0.02 + sizeOf(item).thickness)
    : null;
  const standing = items.filter((item) => item !== show);

  let x = MARGIN;
  for (const item of standing) {
    const size = sizeOf(item);
    spots.push({ item, size, x: x + size.thickness / 2, y: 0, lean: 0, faceOut: false });
    x += size.thickness + GAP;
  }
  if (show) {
    const size = sizeOf(show);
    spots.push({ item: show, size, x: (x + CUBE) / 2, y: 0, lean: 0, faceOut: true });
  } else if (standing.length > 2 && free > 0.06) {
    leanLast(spots);
  }
  return spots;
}

/** Tips the last item to the left so that its top rests on its neighbour. */
function leanLast(spots) {
  const last = spots[spots.length - 1];
  const neighbour = spots[spots.length - 2];
  const lean = 0.13;
  const { thickness: t, height: h } = last.size;
  const reach = Math.min(h * Math.cos(lean), neighbour.size.height);
  const wall = neighbour.x + neighbour.size.thickness / 2 + GAP;
  const footLeft = wall + reach * Math.tan(lean); // where its left edge meets the floor
  // Rotating about its centre: the lower-left corner stays on the floor.
  last.lean = lean;
  last.x = footLeft + (t / 2) * Math.cos(lean) - (h / 2) * Math.sin(lean);
  last.y = (h / 2) * Math.cos(lean) - h / 2;
  if (last.y < 0) last.y += (t / 2) * Math.sin(lean);
}
