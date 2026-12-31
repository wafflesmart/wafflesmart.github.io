/*
 * MKE shared helpers. Plain script, no build step.
 *
 * In a page:  <script src="/js/site.js"></script>  then use window.MKE.
 * In node:    const MKE = require('../js/site.js')  (no window or document needed
 *             for the pure helpers: formatDate, normalizeAll, byTag, escapeHTML).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MKE = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var DEFAULT_SOURCES = {
    site: '/data/site.json',
    posts: '/output/posts.json',
    photos: '/captures/photos/photos.json',
    bookshelf: '/photos/bookshelf/bookshelf.json',
    intake: '/intake/intake.json',
    tags: '/tags.json',
    series: '/data/series.json',
    syllabi: '/data/syllabi.json',
    annotations: '/data/annotations.json'
  };

  var STATUS_LABELS = {
    idea: 'Idea',
    draft: 'Draft',
    'in-progress': 'In progress',
    'draft-unverified': 'Draft, unverified',
    published: 'Published'
  };

  // ---------- text and dates ----------

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** "2026" -> "2026", "2026-01" -> "Jan 2026", "2026-01-05" -> "Jan 5, 2026". Other text passes through. */
  function formatDate(iso) {
    if (!iso) return '';
    var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(iso).trim());
    if (!m) return String(iso);
    var month = m[2] ? MONTHS[Number(m[2]) - 1] : null;
    if (m[2] && !month) return String(iso);
    if (!month) return m[1];
    if (!m[3]) return month + ' ' + m[1];
    return month + ' ' + Number(m[3]) + ', ' + m[1];
  }

  /** Turns old dates like "Jan 2026" into "2026-01". ISO dates pass through. */
  function toISODate(value) {
    if (!value) return null;
    var text = String(value).trim();
    if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(text)) return text;
    var m = /^([A-Za-z]{3})[a-z]*\.? (\d{4})$/.exec(text);
    var index = m ? MONTHS.indexOf(m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()) : -1;
    return index >= 0 ? m[2] + '-' + pad2(index + 1) : null;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** "in progress" -> "in-progress"; lower case, spaces to hyphens. */
  function normalizeStatus(status) {
    return status ? String(status).trim().toLowerCase().replace(/\s+/g, '-') : '';
  }

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  // ---------- DOM helpers (browser only) ----------

  function requireDocument() {
    if (typeof document === 'undefined') throw new Error('MKE: this helper needs a browser document');
    return document;
  }

  /** el('a', { href: '/x/', class: 'y' }, ['text', childNode]) */
  function el(tag, attrs, children) {
    var node = requireDocument().createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value == null || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value === true ? '' : value);
    });
    [].concat(children == null ? [] : children).forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  /** "in-progress" -> "In progress"; unknown statuses pass through. */
  function statusText(status) {
    var key = normalizeStatus(status);
    return STATUS_LABELS[key] || key;
  }

  /**
   * <span class="piece-status piece-status--draft">Draft</span>, or null when there is no status.
   * Unfinished research gets the outlined tag instead (.status in css/components.css).
   * className replaces the default classes, e.g. 'post-status draft' for the older look.
   */
  function statusLabel(status, className) {
    var key = normalizeStatus(status);
    if (!key) return null;
    var classes = key === 'draft-unverified' ? 'status status--spaced' : 'piece-status piece-status--' + key;
    return el('span', { class: className || classes, text: statusText(key) });
  }

  /** Link to one tag on the tags page. */
  function tagUrl(tag) {
    return '/tags/?tag=' + encodeURIComponent(tag);
  }

  /** A row of tag links. tagsMap is tags.json; unknown tags fall back to the key. */
  function tagChips(tags, tagsMap) {
    var map = tagsMap || {};
    var chips = (tags || []).map(function (tag) {
      var info = map[tag] || {};
      return el('a', {
        class: 'tag-chip',
        href: tagUrl(tag),
        title: info.description || null,
        style: info.color ? '--tag-color: ' + info.color : null,
        text: info.label || tag
      });
    });
    return el('span', { class: 'tag-chips' }, chips);
  }

  // ---------- data loading ----------

  var jsonCache = {};

  /** fetch + JSON with a per-page cache. Returns a promise. */
  function fetchJSON(url) {
    if (!jsonCache[url]) {
      jsonCache[url] = fetch(url).then(function (response) {
        if (!response.ok) throw new Error('MKE: ' + url + ' returned ' + response.status);
        return response.json();
      });
      jsonCache[url].catch(function () { delete jsonCache[url]; });
    }
    return jsonCache[url];
  }

  /** Like fetchJSON but resolves to `fallback` when the file is missing or broken. */
  function fetchOptional(url, fallback) {
    return fetchJSON(url).catch(function () { return fallback; });
  }

  /** Loads every data file. Resolves to { site, tags, posts, photos, bookshelf, intake, series, syllabi, annotations }. */
  function loadData() {
    return fetchOptional(DEFAULT_SOURCES.site, {}).then(function (site) {
      var sources = Object.assign({}, DEFAULT_SOURCES, site.sources || {});
      var names = ['tags', 'posts', 'photos', 'bookshelf', 'intake', 'series', 'syllabi', 'annotations'];
      return Promise.all(names.map(function (name) {
        return fetchOptional(sources[name], name === 'tags' ? {} : []);
      })).then(function (results) {
        var data = { site: site };
        names.forEach(function (name, i) { data[name] = results[i]; });
        return data;
      });
    });
  }

  /** Resolves to the normalized entry list (see normalizeAll). */
  function loadAll() {
    return loadData().then(normalizeAll);
  }

  // ---------- normalizing ----------

  function typePath(site, type, fallback) {
    var types = (site && site.types) || {};
    return (types[type] && types[type].path) || fallback;
  }

  /**
   * Where an entry lives. A type with "page" in data/site.json (e.g. "/syllabi/course.html?id=")
   * is served by one data-driven page; otherwise each entry has its own folder: path + slug + "/".
   */
  function entryUrl(site, type, slug, fallback) {
    var types = (site && site.types) || {};
    if (types[type] && types[type].page) return types[type].page + encodeURIComponent(slug);
    return typePath(site, type, fallback) + slug + '/';
  }

  function entry(fields) {
    return {
      type: fields.type,
      kind: fields.kind || fields.type,
      slug: fields.slug || '',
      title: fields.title || '',
      date: fields.date || null,
      url: fields.url || null,
      tags: (fields.tags || []).slice(),
      status: normalizeStatus(fields.status),
      summary: fields.summary || '',
      thumb: fields.thumb || null,
      display: fields.display || null,
      width: fields.width || null,
      height: fields.height || null,
      series: fields.series || null,
      part: fields.part || null
    };
  }

  function writingEntry(item, site, defaultType) {
    var type = item.type || defaultType;
    var status = normalizeStatus(item.status);
    return entry({
      type: type,
      kind: item.kind,
      slug: item.slug,
      title: item.title,
      date: toISODate(item.date),
      url: status === 'idea' ? null : entryUrl(site, type, item.slug, '/output/'),
      tags: item.tags,
      status: status,
      summary: item.summary || item.description,
      series: item.series,
      part: item.part
    });
  }

  function seriesEntry(item, site) {
    var first = (item.parts || []).filter(function (p) { return p.slug; })[0];
    var types = (site && site.types) || {};
    var url = types.series && types.series.page ? entryUrl(site, 'series', item.slug, '/output/')
      : first ? typePath(site, 'essay', '/output/') + first.slug + '/' : null;
    return entry({
      type: 'series',
      slug: item.slug,
      title: item.title,
      date: toISODate(item.date),
      url: url,
      tags: item.tags,
      status: item.status,
      summary: item.summary || item.description
    });
  }

  /** "thumbs/a b.jpg" under "/photos/" -> "/photos/thumbs/a%20b.jpg". Null when there is no path. */
  function photoUrl(base, relativePath) {
    if (!relativePath) return null;
    return base + String(relativePath).split('/').map(encodeURIComponent).join('/');
  }

  /** Published photos only: drafts from the intake script are left out. */
  function publishedPhotos(photos) {
    return (photos || []).filter(function (photo) {
      return photo && photo.status !== 'draft' && photo.status !== 'approved';
    });
  }

  /** "Berlin, Nov 2025": place and month, the way the captures viewer labels a photo. */
  function placeDate(photo) {
    var date = toISODate(photo.date);
    return [photo.location, date ? formatDate(date.slice(0, 7)) : null].filter(Boolean).join(', ');
  }

  /** Published photos with everything the Captures pages need to show them. */
  function shownPhotos(photos) {
    return publishedPhotos(photos).filter(function (photo) {
      return photo.display && photo.width && photo.height;
    });
  }

  /** The trip a photo belongs to: its "section", or '' when it has none. */
  function tripSection(photo) {
    var section = photo.section || '';
    return section === 'unsorted' || section === 'undated' ? '' : section;
  }

  /**
   * { section: folder name } for every trip: "03.26 | TYO" is "tyo". When two trips would share
   * a name, the one that comes first in the catalog keeps it and the later one gets its year
   * ("tyo-2027"), then its month ("tyo-2027-05"). New photos go at the end of the catalog, so
   * adding a trip, even an old one, never moves a page that is already there.
   */
  function tripSlugs(photos) {
    var used = { photos: true, 'other-photos': true }; // captures/photos/ holds the catalog
    var slugs = { '': 'other-photos' };
    (photos || []).forEach(function (photo) {
      var section = tripSection(photo || {});
      if (slugs[section]) return;
      var code = /^\s*(\d{2})\.(\d{2})\s*\|\s*(.*)$/.exec(section);
      var name = slugify(code ? code[3] : section) || 'trip';
      var tries = code ? [name, name + '-20' + code[2], name + '-20' + code[2] + '-' + code[1]] : [name];
      var slug = tries.filter(function (s) { return !used[s]; })[0];
      for (var n = 2; !slug; n++) {
        if (!used[tries[tries.length - 1] + '-' + n]) slug = tries[tries.length - 1] + '-' + n;
      }
      used[slug] = true;
      slugs[section] = slug;
    });
    return slugs;
  }

  /** Where a photo shows: on /captures/ while there is one trip, on its own trip's page after that. */
  function captureUrls(photos, site) {
    var base = typePath(site, 'capture', '/captures/');
    var shown = shownPhotos(photos);
    var slugs = tripSlugs(photos);
    var several = shown.some(function (photo) { return tripSection(photo) !== tripSection(shown[0]); });
    return function (photo) {
      if (!several || shown.indexOf(photo) < 0) return base;
      return base + slugs[tripSection(photo)] + '/#' + encodeURIComponent(photo.id || slugify(photo.file));
    };
  }

  /**
   * Captures (captures/photos/photos.json). Paths in thumb and display are relative to
   * /photos/. Photos are numbered oldest first, the same way the captures page does.
   */
  function captureEntries(photos, site) {
    var urlFor = captureUrls(photos, site);
    var sorted = publishedPhotos(photos)
      .map(function (photo, index) { return { photo: photo, index: index }; })
      .sort(function (a, b) { return compareText(a.photo.date, b.photo.date) || a.index - b.index; });
    return sorted.map(function (row, i) {
      var photo = row.photo;
      var number = pad3(i + 1);
      return entry({
        type: 'capture',
        kind: 'photo',
        slug: photo.id || slugify(photo.file),
        title: 'Capture #' + number,
        date: toISODate(photo.date),
        url: urlFor(photo),
        tags: photo.tags,
        status: photo.status || 'published',
        summary: photo.caption || placeDate(photo) || photo.section || '',
        thumb: photoUrl('/photos/', photo.thumb),
        display: photoUrl('/photos/', photo.display),
        width: photo.width,
        height: photo.height
      });
    });
  }

  /**
   * Bookshelf photos (photos/bookshelf/bookshelf.json). Paths are relative to
   * /photos/bookshelf/. They are not shown on a page yet, so an entry links to Intake.
   */
  function bookshelfEntries(photos, site) {
    var base = '/photos/bookshelf/';
    return publishedPhotos(photos).map(function (photo) {
      var date = toISODate(photo.date);
      var display = photoUrl(base, photo.display);
      return entry({
        type: 'bookshelf',
        kind: 'photo',
        slug: photo.id || slugify(photo.file),
        title: photo.caption || ('Bookshelf' + (date ? ', ' + formatDate(date.slice(0, 7)) : '')),
        date: date,
        url: typePath(site, 'bookshelf', '/intake/'),
        tags: photo.tags,
        status: photo.status || 'published',
        summary: photo.caption || '',
        thumb: photoUrl(base, photo.thumb),
        display: display,
        width: photo.width,
        height: photo.height
      });
    });
  }

  function pad3(n) {
    return ('00' + n).slice(-3);
  }

  function intakeEntry(item, site) {
    var creator = item.creator ? ' by ' + item.creator : '';
    var slug = item.slug || slugify(item.title);
    return entry({
      type: 'intake',
      kind: item.type,
      slug: slug,
      title: item.title,
      url: typePath(site, 'intake', '/intake/') + '#' + encodeURIComponent(slug), // opens that item
      tags: item.tags,
      summary: item.comment || (item.type ? item.type + creator : ''),
      thumb: photoUrl('/intake/covers/', item.cover)
    });
  }

  function compareText(a, b) {
    a = a || '';
    b = b || '';
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /** Newest first; undated last; then by type and title so output is stable. */
  function compareEntries(a, b) {
    if (!a.date !== !b.date) return a.date ? -1 : 1;
    return compareText(b.date, a.date) || compareText(a.type, b.type) ||
      compareText(a.title, b.title) || compareText(a.slug, b.slug);
  }

  /**
   * Merges every content file into one list of entries with the same shape:
   * { type, kind, slug, title, date, url, tags, status, summary, thumb, display, width,
   *   height, series, part }. Image paths are site URLs (/photos/thumbs/...).
   * Accepts old field names (description, "Jan 2026" dates, "in progress").
   */
  function normalizeAll(data) {
    var site = data.site || {};
    var entries = []
      .concat((data.posts || []).map(function (p) { return writingEntry(p, site, 'essay'); }))
      .concat((data.series || []).map(function (s) { return seriesEntry(s, site); }))
      .concat((data.syllabi || []).map(function (s) { return writingEntry(s, site, 'syllabus'); }))
      .concat((data.annotations || []).map(function (a) { return writingEntry(a, site, 'annotation'); }))
      .concat(captureEntries(data.photos || [], site))
      .concat(bookshelfEntries(data.bookshelf || [], site))
      .concat((data.intake || []).map(function (i) { return intakeEntry(i, site); }));
    return entries.sort(compareEntries);
  }

  /** { tag: [entries] } with tags in alphabetical order. */
  function byTag(entries) {
    var groups = {};
    (entries || []).forEach(function (e) {
      (e.tags || []).forEach(function (tag) {
        (groups[tag] = groups[tag] || []).push(e);
      });
    });
    var sorted = {};
    Object.keys(groups).sort().forEach(function (tag) { sorted[tag] = groups[tag]; });
    return sorted;
  }

  return {
    escapeHTML: escapeHTML,
    formatDate: formatDate,
    toISODate: toISODate,
    normalizeStatus: normalizeStatus,
    slugify: slugify,
    entryUrl: entryUrl,
    el: el,
    statusText: statusText,
    statusLabel: statusLabel,
    tagUrl: tagUrl,
    tagChips: tagChips,
    photoUrl: photoUrl,
    publishedPhotos: publishedPhotos,
    shownPhotos: shownPhotos,
    tripSection: tripSection,
    tripSlugs: tripSlugs,
    placeDate: placeDate,
    fetchJSON: fetchJSON,
    loadData: loadData,
    loadAll: loadAll,
    normalizeAll: normalizeAll,
    byTag: byTag,
    compareEntries: compareEntries,
    STATUS_LABELS: STATUS_LABELS
  };
});
