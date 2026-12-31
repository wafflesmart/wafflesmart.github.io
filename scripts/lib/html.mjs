// HTML escaping and small shared pieces for the build scripts.

import { MKE } from './data.mjs';

export function text(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function attr(value) {
  return text(value).replace(/"/g, '&quot;');
}

/** The outlined "Draft, unverified" tag, or '' without a status. The wording is in STATUS_LABELS, js/site.js. */
export function statusTag(status) {
  return status ? `<span class="status">${text(MKE.statusText(status))}</span>` : '';
}

/** The same tag to put right after a title or a line, with its space: an en space, gone when the tag wraps. */
export function statusAfter(status) {
  return status ? `&ensp;${statusTag(status)}` : '';
}

/**
 * One row of a contents list: a name, a dotted line and a count. Without a count, just the name.
 * A status puts its tag after the detail.
 */
export function contentsRow({ label, href, count, detail, status }) {
  const outside = /^https?:/.test(href) ? ' rel="noopener"' : '';
  const line = count === undefined ? ''
    : `<span class="contents-dots" aria-hidden="true"></span><span class="contents-count">${count}</span>`;
  return [
    '<li>',
    `    <a href="${attr(href)}"${outside}><span class="contents-name">${text(label)}</span>${line}</a>`,
    detail ? `    <p>${text(detail)}${statusAfter(status)}</p>` : (status ? `    <p>${statusTag(status)}</p>` : null),
    '</li>',
  ].filter((l) => l !== null);
}

/** Curly quotes for titles that the data file keeps in plain ones. */
export function curly(value) {
  return String(value ?? '').replace(/(^|[\s([])"/g, '$1“').replace(/"/g, '”').replace(/'/g, '’');
}

/** "A", "A and B", "A, B, and C" (always the Oxford comma) */
export function joinWords(words) {
  if (words.length < 3) return words.join(' and ');
  return `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
}
