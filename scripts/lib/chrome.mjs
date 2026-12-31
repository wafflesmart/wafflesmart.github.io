// Shared page chrome: the sidebar and the shared part of <head>, stamped into every
// HTML page by scripts/build.mjs and checked by scripts/check-site.mjs.
//
// In a page the stamped parts sit between marker comments:
//
//   <!-- mke:head --> ... <!-- /mke:head -->         favicon, color scheme, CSS, feed, og:site_name, link preview picture
//   <!-- mke:sidebar --> ... <!-- /mke:sidebar -->   the sidebar, built from data/site.json "nav"
//   <!-- mke:home --> ... <!-- /mke:home -->         home page only: photo and newest items (home.mjs)
//   <!-- mke:captures --> ... <!-- /mke:captures --> Captures page only: photos by trip (captures.mjs)
//   <!-- mke:output --> ... <!-- /mke:output -->     Output page only: every piece and the series (output.mjs)
//   <!-- mke:foot --> ... <!-- /mke:foot -->         pages under Output and the 404 page: closing photo (output.mjs)
//
// Everything outside the markers belongs to the page: <title>, meta description,
// og:title, og:description, og:type, page styles and scripts. The exceptions are the
// canonical and og:url addresses, which the build keeps in step with baseUrl.
// Edit data/site.json or this file, never the stamped text in a page: the next build
// overwrites it.
//
// A page with no markers gets them on its first build. A file that contains
// <!-- mke:template --> is a source for scaffolding new pages and is left alone.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { MKE } from './data.mjs';
import { capturesLines } from './captures.mjs';
import { homeLines } from './home.mjs';
import { footLines, outputLines } from './output.mjs';
import { attr, text } from './html.mjs';

/** Folders that never hold site pages. */
export const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'photo-intake', 'docs', 'scripts']);

export const TEMPLATE_MARKER = '<!-- mke:template -->';

/** Every *.html file under root, as repo-relative paths with forward slashes, sorted. */
export function htmlPages(root) {
  const pages = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) pages.push(relative(root, full).split('\\').join('/'));
    }
  };
  walk(root);
  return pages.sort();
}

export function isTemplate(html) {
  return html.includes(TEMPLATE_MARKER);
}

/** "index.html" -> "/", "about/index.html" -> "/about/", "output/post.html" -> "/output/post.html". */
export function pageUrl(relPath) {
  if (relPath === 'index.html') return '/';
  return '/' + relPath.replace(/(^|\/)index\.html$/, '$1');
}

/** The nav path a page belongs to (longest match on path or includes), or null. The home link never counts. */
export function activeNavPath(site, url) {
  let best = null;
  let bestLength = 0;
  for (const item of site.nav || []) {
    for (const path of [item.path, ...(item.includes || [])]) {
      if (path === '/' || !url.startsWith(path) || path.length <= bestLength) continue;
      best = item.path;
      bestLength = path.length;
    }
  }
  return best;
}

/**
 * The newest date among all entries (and any "updated" field in the raw data), as ISO.
 * Comes only from the data, so the build gives the same answer every time.
 */
export function lastUpdated(data) {
  const dates = MKE.normalizeAll(data).map((e) => e.date);
  for (const list of Object.values(data)) {
    if (Array.isArray(list)) for (const item of list) if (item && item.updated) dates.push(MKE.toISODate(item.updated));
  }
  return dates.filter(Boolean).sort().at(-1) || null;
}

/** Inputs for stamping, computed once per build. */
export function chromeContext(data) {
  return {
    site: data.site,
    updated: lastUpdated(data),
    home: homeLines(data),
    captures: capturesLines(data),
    output: outputLines(data),
    foot: (url) => footLines(data, url),
  };
}

// ---------- blocks ----------

export function headLines(site) {
  const title = attr(site.title);
  return [
    '<!-- mke:head -->',
    '<meta name="color-scheme" content="light dark">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    `<link rel="alternate" type="application/atom+xml" title="${title}" href="/feed.xml">`,
    `<meta property="og:site_name" content="${title}">`,
    ...shareImageLines(site),
    '<link rel="stylesheet" href="/css/style.css">',
    '<link rel="stylesheet" href="/css/components.css">',
    '<!-- /mke:head -->',
  ];
}

/** The picture that Messages and other apps show under a link to any page. */
function shareImageLines(site) {
  const image = site.shareImage;
  if (!image) return [];
  return [
    `<meta property="og:image" content="${attr((site.baseUrl || '') + image.path)}">`,
    `<meta property="og:image:width" content="${image.width}">`,
    `<meta property="og:image:height" content="${image.height}">`,
    `<meta property="og:image:alt" content="${attr(image.alt)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ];
}

export function sidebarLines(site, url, updated) {
  const active = activeNavPath(site, url);
  const lines = [
    '<!-- mke:sidebar -->',
    '<aside class="sidebar">',
    `    <a href="/" class="sidebar-logo">${text(site.title)}</a>`,
    '    <nav aria-label="Main">',
    '        <ul class="sidebar-nav">',
  ];
  for (const item of site.nav || []) {
    let attrs = '';
    if (item.path === active) attrs += ' class="active"';
    if (item.path === url) attrs += ' aria-current="page"';
    lines.push(`            <li><a href="${attr(item.path)}"${attrs}>${text(item.label)}</a></li>`);
  }
  lines.push('        </ul>', '    </nav>');
  if (updated) {
    lines.push(
      '    <div class="sidebar-footer">',
      `        <span class="last-updated">Updated <time datetime="${attr(updated)}">${text(MKE.formatDate(updated.slice(0, 7)))}</time></span>`,
      '    </div>',
    );
  }
  lines.push('</aside>', '<!-- /mke:sidebar -->');
  return lines;
}

function indentBlock(lines, indent) {
  return lines.map((l) => indent + l).join('\n');
}

// ---------- stamping ----------

/** Shared lines that a page without markers may already have; they move into the block. */
const SHARED_HEAD_LINE = new RegExp(
  '^[ \\t]*(?:' + [
    '<meta name="color-scheme"[^>]*>',
    '<link rel="icon"[^>]*>',
    '<link rel="apple-touch-icon"[^>]*>',
    '<link rel="alternate" type="application/atom\\+xml"[^>]*>',
    '<meta property="og:site_name"[^>]*>',
    '<link rel="stylesheet" href="/css/(?:style|components)\\.css"[^>]*>',
  ].join('|') + ')[ \\t]*$',
);

/** Returns the page with its head and sidebar blocks brought up to date. Idempotent. */
export function stampPage(html, relPath, ctx) {
  if (isTemplate(html)) return html;
  const url = pageUrl(relPath);
  let out = stampAddress(stampHead(html, ctx.site), ctx.site, url);
  out = stampSidebar(out, sidebarLines(ctx.site, url, ctx.updated));
  if (url === '/' && ctx.home) out = stampBlock(out, 'home', ctx.home);
  if (url === '/captures/' && ctx.captures) out = stampBlock(out, 'captures', ctx.captures);
  if (url === '/output/' && ctx.output) out = stampBlock(out, 'output', ctx.output);
  if (ctx.foot && hasFoot(ctx.site, url)) out = stampFoot(out, ctx.foot(url));
  return out;
}

function stampHead(html, site) {
  const lines = headLines(site);
  const marked = /^([ \t]*)<!-- mke:head -->[\s\S]*?<!-- \/mke:head -->[ \t]*$/m;
  if (marked.test(html)) return html.replace(marked, (_, indent) => indentBlock(lines, indent));

  const open = html.search(/<head\b[^>]*>/i);
  const close = html.search(/<\/head>/i);
  if (open < 0 || close < 0) return html;
  const headStart = html.indexOf('>', open) + 1;
  const head = html.slice(headStart, close).split('\n');

  let insertAt = -1;
  let indent = null;
  const kept = [];
  for (const line of head) {
    if (SHARED_HEAD_LINE.test(line)) {
      if (insertAt < 0) {
        insertAt = kept.length;
        indent = line.match(/^[ \t]*/)[0];
      }
      continue;
    }
    kept.push(line);
  }
  if (insertAt < 0) {
    insertAt = kept.findIndex((l) => /^\s*<(?:style|script|link rel="stylesheet")/i.test(l));
    if (insertAt < 0) insertAt = kept.length - 1; // the line holding </head>'s indentation
  }
  if (indent === null) {
    const sample = kept.find((l) => /^\s*<meta charset/i.test(l)) || kept.find((l) => /^\s+</.test(l)) || '    ';
    indent = sample.match(/^[ \t]*/)[0];
  }
  kept.splice(insertAt, 0, indentBlock(lines, indent));
  return html.slice(0, headStart) + kept.join('\n') + html.slice(close);
}

/**
 * The page's own address, in canonical and og:url, follows baseUrl in data/site.json.
 * So moving the site to a new address is one edit and a build.
 */
function stampAddress(html, site, url) {
  if (!site.baseUrl) return html;
  const address = attr(site.baseUrl + url);
  return html
    .replace(/(<link rel="canonical" href=")[^"]*(")/, (_, before, after) => before + address + after)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, (_, before, after) => before + address + after);
}

function stampSidebar(html, lines) {
  const marked = /^([ \t]*)<!-- mke:sidebar -->[\s\S]*?<!-- \/mke:sidebar -->[ \t]*$/m;
  if (marked.test(html)) return html.replace(marked, (_, indent) => indentBlock(lines, indent));

  const aside = /^([ \t]*)<aside class="sidebar">[\s\S]*?<\/aside>[ \t]*$/m;
  if (aside.test(html)) return html.replace(aside, (_, indent) => indentBlock(lines, indent));

  const container = /^([ \t]*)<div class="container">[ \t]*\n/m;
  if (container.test(html)) {
    return html.replace(container, (match, indent) => match + indentBlock(lines, indent + '    ') + '\n');
  }
  return html; // a page with no layout container gets no sidebar
}

/** Pages under Output, and the not-found page, end with the shared foot (output.mjs). */
function hasFoot(site, url) {
  return url === '/404.html' || activeNavPath(site, url) === '/output/';
}

/** A page without the foot markers gets them as the last thing inside <main>. */
function stampFoot(html, lines) {
  if (html.includes('<!-- mke:foot -->')) return stampBlock(html, 'foot', lines);
  const close = /^([ \t]*)<\/main>[ \t]*$/m;
  return html.replace(close, (match, indent) => indentBlock(lines, indent + '    ') + '\n' + match);
}

function stampBlock(html, name, lines) {
  const marked = new RegExp(`^([ \\t]*)<!-- mke:${name} -->[\\s\\S]*?<!-- /mke:${name} -->[ \\t]*$`, 'm');
  return html.replace(marked, (_, indent) => indentBlock(lines, indent));
}

/** { relPath: stampedHtml } for every page whose stamped text differs from what is on disk. */
export function stalePages(root, ctx) {
  const stale = {};
  for (const relPath of htmlPages(root)) {
    const html = readFileSync(join(root, relPath), 'utf8');
    const stamped = stampPage(html, relPath, ctx);
    if (stamped !== html) stale[relPath] = stamped;
  }
  return stale;
}
