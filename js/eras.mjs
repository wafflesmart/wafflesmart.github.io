// The six 50-year eras, and which era a thing on the shelves belongs to. Used by the
// Intake page (js/reading.js, js/shelf-plan.mjs) and by the era pages, which
// scripts/build-slices.mjs writes. Items carry "years" in intake/intake.json.

export const ERAS = [[1730, 1780], [1780, 1830], [1830, 1880], [1880, 1930], [1930, 1980], [1980, 2030]];

/** Anything wider than this belongs to no single era. */
export const LONG_VIEW_YEARS = 100;

export function isLongView(item) {
  return item.years[1] - item.years[0] > LONG_VIEW_YEARS;
}

/** How many of an item's years fall in an era. The last year of an era opens the next one. */
export function sharedYears(item, [from, to]) {
  return Math.max(0, Math.min(item.years[1], to - 1) - Math.max(item.years[0], from) + 1);
}

/**
 * True when an item is shown on an era's page. One that only partly falls in the era
 * counts when at least 10 of its years, or a quarter of them, do.
 */
export function inSlice(item, era) {
  if (!item.years || isLongView(item)) return false;
  const shared = sharedYears(item, era);
  return shared >= 10 || (shared > 0 && shared * 4 >= item.years[1] - item.years[0] + 1);
}

/** "1930 to 1980"; one year stands alone, and years before 1 are BC. */
export function yearsText([first, last]) {
  const name = (year) => (year < 0 ? `${-year} BC` : String(year));
  return first === last ? name(first) : `${name(first)} to ${name(last)}`;
}

export function eraKey([from, to]) {
  return `${from}-${to}`;
}

/** The places something can stand when the shelves are arranged by era, oldest first. */
export const ERA_SHELVES = [
  { key: 'before', label: `Before ${ERAS[0][0]}` },
  ...ERAS.map((era) => ({ key: eraKey(era), label: yearsText(era) })),
  { key: 'long', label: 'Across the eras' },
  { key: 'undated', label: 'Not dated yet' },
];

/** The one shelf for an item: the era that holds most of its years, the earlier one if equal. */
export function eraShelf(item) {
  if (!item.years) return 'undated';
  if (isLongView(item)) return 'long';
  let best = null;
  let most = 0;
  for (const era of ERAS) {
    const shared = sharedYears(item, era);
    if (shared > most) [best, most] = [era, shared];
  }
  return best ? eraKey(best) : item.years[0] < ERAS[0][0] ? 'before' : 'undated';
}

/** Oldest first; items with the same start in order of their end. Undated ones last. */
export function byYears(a, b) {
  if (!a.years !== !b.years) return a.years ? -1 : 1;
  return a.years ? a.years[0] - b.years[0] || a.years[1] - b.years[1] : 0;
}
