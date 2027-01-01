// Shared page chrome: the bar on top and the shared part of <head>, stamped into every
// HTML page by scripts/build.mjs and checked by scripts/check-site.mjs.
//
// In a page the stamped parts sit between marker comments:
//
//   <!-- mke:head --> ... <!-- /mke:head -->         favicon, color scheme, CSS, feed, og:site_name, link preview picture
//   <!-- mke:bar --> ... <!-- /mke:bar -->           every page but home: the name and the sections (behind Contents on a phone)
//   <!-- mke:home --> ... <!-- /mke:home -->         home page only: the whole page (home.mjs)
//   <!-- mke:captures --> ... <!-- /mke:captures --> Captures page only: its photos, or the list of trips (captures.mjs)
//   <!-- mke:output --> ... <!-- /mke:output -->     Output page only: everything written, mentions, Personal (output.mjs)
//   <!-- mke:projects --> ... <!-- /mke:projects --> Projects page only: its title and rows (projects.mjs)
//   <!-- mke:foot --> ... <!-- /mke:foot -->         pages under Output, Projects and the 404 page: closing photo, credit (output.mjs)
//
// Everything outside the markers belongs to the page: <title>, meta description,
// og:title, og:description, og:type, page styles and scripts. The exceptions the build keeps
// in step with data/site.json: the canonical and og:url addresses (baseUrl), and the site's
// name at the end of <title> and og:title (title).
// Edit data/site.json or this file, never the stamped text in a page: the next build
// overwrites it.
//
// Trip pages (captures/<name>/index.html) are written whole by the build, from captures.mjs.
//
// The pages for series, syllabi and annotations exist only while their data file has something in
// it. The build makes them from templates/pages/ and removes them again when the file is empty.
//
// A page with no markers gets them on its first build. A file that contains
// <!-- mke:template --> is a source for scaffolding new pages and is left alone.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { menuItems } from './data.mjs';
import { TRIP_MARKER, capturesLines, tripPages } from './captures.mjs';
import { homeLines } from './home.mjs';
import { creditLine, footLines, outputLines } from './output.mjs';
import { projectsLines } from './projects.mjs';
import { attr, text } from './html.mjs';

/** Folders that never hold site pages. */
// china-retaliation is a standalone research page with its own head, styles, and draft label.
// It takes only the bar (BAR_ONLY).
export const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'photo-intake', 'docs', 'scripts', 'china-retaliation']);

/** Pages outside the rest of the build that still carry the site's bar. They load css/bar.css themselves. */
export const BAR_ONLY = ['china-retaliation/index.html', 'china-retaliation/data.html'];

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

/** Pages that exist only while their data file has entries, by its name in data/site.json "sources". */
const SECTION_PAGES = {
  series: ['series/index.html'],
  syllabi: ['syllabi/index.html', 'syllabi/course.html'],
  annotations: ['annotations/index.html', 'annotations/playlist.html'],
};

/** The section pages the site should have now. */
function sectionPages(data) {
  return Object.entries(SECTION_PAGES).flatMap(([name, pages]) => (data[name]?.length ? pages : []));
}

/** Pages whose reason is gone: a trip no longer in the catalog, or a section with an empty data file. */
export function leftoverPages(root, ctx) {
  const sections = new Set(Object.values(SECTION_PAGES).flat());
  return htmlPages(root).filter((page) => (sections.has(page) && !ctx.sections.includes(page)) ||
    (/^captures\/[^/]+\/index\.html$/.test(page) && !(page in ctx.trips) &&
      readFileSync(join(root, page), 'utf8').includes(TRIP_MARKER)));
}

/** A page as it is now: on disk, or for a new section page its source in templates/pages/. */
function pageSource(root, page, ctx) {
  if (page in ctx.trips) return ctx.trips[page];
  const full = join(root, page);
  if (existsSync(full) || !ctx.sections.includes(page)) return readFileSync(full, 'utf8');
  return readFileSync(join(root, 'templates/pages', page), 'utf8').replace(/[ \t]*<!-- mke:template -->\r?\n/, '');
}

/** { relPath: stampedHtml } for every page the site should have, trip pages included. */
export function stampPages(root, ctx) {
  const leftover = new Set(leftoverPages(root, ctx));
  const pages = new Set([...htmlPages(root), ...Object.keys(ctx.trips), ...ctx.sections]);
  const stamped = [...pages].filter((page) => !leftover.has(page)).sort()
    .map((page) => [page, stampPage(pageSource(root, page, ctx), page, ctx)]);
  const barOnly = BAR_ONLY.filter((page) => existsSync(join(root, page)))
    .map((page) => [page, stampBar(readFileSync(join(root, page), 'utf8'), barLines(ctx, pageUrl(page)))]);
  return Object.fromEntries([...stamped, ...barOnly]);
}

export function isTemplate(html) {
  return html.includes(TEMPLATE_MARKER);
}

/** "index.html" -> "/", "about/index.html" -> "/about/", "syllabi/course.html" -> "/syllabi/course.html". */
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

/** Inputs for stamping, computed once per build. */
export function chromeContext(data) {
  return {
    site: data.site,
    projects: data.projects, // for the menu
    projectsPage: projectsLines(data),
    home: homeLines(data),
    captures: capturesLines(data),
    trips: tripPages(data),
    sections: sectionPages(data),
    output: outputLines(data),
    credit: creditLine(data),
    foot: (url) => footLines(data, url),
  };
}

// ---------- blocks ----------

export function headLines(site, url = '') {
  const title = attr(site.title);
  return [
    '<!-- mke:head -->',
    '<meta name="color-scheme" content="light dark">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    `<link rel="alternate" type="application/atom+xml" title="${title}" href="/feed.xml">`,
    `<meta property="og:site_name" content="${title}">`,
    ...shareImageLines(site, url),
    '<link rel="stylesheet" href="/css/bar.css">',
    '<link rel="stylesheet" href="/css/style.css">',
    '<link rel="stylesheet" href="/css/components.css">',
    '<!-- /mke:head -->',
  ];
}

/** The picture that Messages and other apps show under a link to any page. */
function shareImageLines(site, url) {
  // A section can have its own card in "shareImages"; its pages below it use the same one.
  const own = Object.entries(site.shareImages || {})
    .filter(([path]) => (path === '/' ? url === '/' : url.startsWith(path)))
    .sort((a, b) => b[0].length - a[0].length)[0];
  const image = own ? own[1] : site.shareImage;
  if (!image) return [];
  return [
    `<meta property="og:image" content="${attr((site.baseUrl || '') + image.path)}">`,
    `<meta property="og:image:width" content="${image.width}">`,
    `<meta property="og:image:height" content="${image.height}">`,
    `<meta property="og:image:alt" content="${attr(image.alt)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ];
}

/** The slim bar: the name (the way home) and the sections. On a narrow window Contents opens them (css/bar.css). */
export function barLines(ctx, url) {
  const { site } = ctx;
  const menu = menuItems(ctx);
  const active = activeNavPath({ nav: menu }, url);
  const items = menu.map((item) => {
    let attrs = '';
    if (item.path === active) attrs += ' class="active"';
    if (item.path === url) attrs += ' aria-current="page"';
    if (/^https?:/.test(item.path)) attrs += ' rel="noopener"';
    return `            <li><a href="${attr(item.path)}"${attrs}>${text(item.label)}</a></li>`;
  });
  return [
    '<!-- mke:bar -->',
    '<a class="skip-link" href="#main">Skip to content</a>',
    '<header class="bar">',
    `    <a class="bar-name" href="/">${text(site.title)}</a>`,
    '    <nav class="bar-nav" aria-label="Main">',
    '        <button type="button" class="bar-contents" popovertarget="bar-sections">Contents</button>',
    '        <ul class="bar-sections" id="bar-sections" popover>',
    ...items,
    '        </ul>',
    '    </nav>',
    '</header>',
    '<!-- /mke:bar -->',
  ];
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
    '<link rel="stylesheet" href="/css/(?:bar|style|components)\\.css"[^>]*>',
  ].join('|') + ')[ \\t]*$',
);

/** Returns the page with its head and bar blocks brought up to date. Idempotent. */
export function stampPage(html, relPath, ctx) {
  if (isTemplate(html)) return html;
  const url = pageUrl(relPath);
  let out = stampName(stampAddress(stampHead(html, ctx.site, url), ctx.site, url), url, ctx.site);
  if (url !== '/') out = stampBar(out, barLines(ctx, url)); // home's contents list is its menu
  if (url === '/' && ctx.home) out = stampBlock(out, 'home', ctx.home);
  if (url === '/captures/' && ctx.captures) out = stampBlock(out, 'captures', ctx.captures);
  if (url === '/captures/' && ctx.credit) out = out.replace(/<footer class="credit">.*<\/footer>/, () => ctx.credit);
  if (url === '/output/' && ctx.output) out = stampBlock(out, 'output', ctx.output);
  if (url === '/projects/' && ctx.projectsPage) out = stampBlock(out, 'projects', ctx.projectsPage);
  if (ctx.foot && hasFoot(ctx.site, url)) out = stampFoot(out, ctx.foot(url));
  return out;
}

function stampHead(html, site, url = '') {
  const lines = headLines(site, url);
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

/** "Page – Site" in <title> and og:title ends with the site's title. Home's is the title alone. */
function stampName(html, url, site) {
  const name = text(site.title);
  const end = url === '/' ? /^[^<"]*$/ : /( – )[^–<"]*$/;
  const fix = (value) => value.replace(end, (_, dash) => (url === '/' ? name : dash + name));
  return html
    .replace(/(<title>)([^<]*)(<\/title>)/, (_, open, value, close) => open + fix(value) + close)
    .replace(/(<meta property="og:title" content=")([^"]*)(">)/, (_, open, value, close) => open + fix(value) + close);
}

function stampBar(html, lines) {
  const marked = /^([ \t]*)<!-- mke:bar -->[\s\S]*?<!-- \/mke:bar -->[ \t]*$/m;
  if (marked.test(html)) return html.replace(marked, (_, indent) => indentBlock(lines, indent));

  const container = /^([ \t]*)<div class="container">[ \t]*\n/m;
  if (container.test(html)) {
    return html.replace(container, (match, indent) => match + indentBlock(lines, indent + '    ') + '\n');
  }
  return html; // a page with no layout container gets no bar
}

/** Pages under Output, Projects, Tags, and the not-found page end with the shared foot (output.mjs). */
function hasFoot(site, url) {
  return url === '/404.html' || url === '/projects/' || url === '/tags/' || activeNavPath(site, url) === '/output/';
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
  for (const [relPath, stamped] of Object.entries(stampPages(root, ctx))) {
    const full = join(root, relPath);
    if (!existsSync(full) || readFileSync(full, 'utf8') !== stamped) stale[relPath] = stamped;
  }
  return stale;
}
