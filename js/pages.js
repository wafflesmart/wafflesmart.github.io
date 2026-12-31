/*
 * Data-driven page types: series, syllabi, annotations, and the meta line on
 * essay and research pages. Plain script, no build step. Needs js/site.js first.
 *
 *   <body data-page="series">        series/index.html (one series with ?id=, else all)
 *   <body data-page="syllabi">       syllabi/index.html
 *   <body data-page="course">        syllabi/course.html?id=<slug>
 *   <body data-page="annotations">   annotations/index.html
 *   <body data-page="annotation">    annotations/playlist.html?id=<slug>
 *   <body data-page="entry">         essay or research page; reads data-slug on <article>
 *
 * Every page renders into the element with id="page-content". Section names
 * live in the static HTML, so renaming a section never touches this file.
 */
(function () {
  'use strict';

  var MKE = window.MKE;
  var el = MKE.el;

  var KIND_LABELS = {
    playlist: 'Playlist',
    album: 'Album',
    book: 'Book',
    film: 'Film',
    speech: 'Speech',
    quotes: 'Quotes'
  };

  var NOTES_HEADINGS = {
    playlist: 'Tracks',
    album: 'Tracks',
    book: 'Quotes',
    quotes: 'Quotes'
  };

  // ---------- small helpers ----------

  function param(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function findBySlug(list, slug) {
    return (list || []).filter(function (item) { return item.slug === slug; })[0] || null;
  }

  /** Only site paths and http(s) links become hrefs. */
  function safeHref(value) {
    return typeof value === 'string' && /^(https?:\/\/|\/)/.test(value) ? value : null;
  }

  /** Blank lines split paragraphs. */
  function paragraphs(text, className) {
    return String(text || '').split(/\n\s*\n/).map(function (chunk) {
      return chunk.trim();
    }).filter(Boolean).map(function (chunk) {
      return el('p', { class: className || null, text: chunk });
    });
  }

  function empty(text) {
    return el('p', { class: 'muted empty-state', text: text || 'Nothing here yet.' });
  }

  /** An empty section: label its heading and say so. */
  function underConstruction() {
    var h1 = document.querySelector('.main h1');
    if (h1) h1.appendChild(el('span', { class: 'piece-status', text: 'Under construction' }));
    return empty();
  }

  function notFound(backHref, backText) {
    return [
      el('h1', { text: 'Not found' }),
      el('p', { class: 'muted empty-state' }, [
        'Nothing here by that name. ',
        el('a', { href: backHref, text: backText })
      ])
    ];
  }

  function setTitle(title, summary) {
    var siteTitle = (state.site && state.site.title) || 'Matthew Eitel';
    document.title = title + ' \u2013 ' + siteTitle;
    var meta = document.querySelector('meta[name="description"]');
    if (meta && summary) meta.setAttribute('content', summary);
  }

  /** Date, status label and tag chips on one quiet line. */
  function metaLine(item) {
    var parts = [];
    if (item.date) parts.push(el('time', { datetime: item.date, text: MKE.formatDate(item.date) }));
    var status = MKE.statusLabel(item.status);
    if (status) parts.push(status);
    if (item.tags && item.tags.length) parts.push(MKE.tagChips(item.tags, state.tags));
    return parts.length ? el('p', { class: 'muted entry-meta' }, parts) : null;
  }

  /** "Draft. Still changing." for anything not finished. */
  function draftNote(status) {
    var key = MKE.normalizeStatus(status);
    if (key !== 'draft' && key !== 'in-progress') return null;
    return el('p', { class: 'draft-note', text: 'Draft. Still changing.' });
  }

  function heading(level, text) {
    return el('h' + level, { class: 'page-section-title', text: text });
  }

  function render(nodes) {
    var root = document.getElementById('page-content');
    root.textContent = '';
    [].concat(nodes).forEach(function (node) {
      if (node) root.appendChild(node);
    });
    root.removeAttribute('aria-busy');
  }

  /** One row in a list page: linked title, status, summary, and a quiet detail line. */
  function listRow(href, item, detail) {
    return el('li', { class: 'entry-row' }, [
      el('div', { class: 'entry-row-title' }, [
        el('a', { href: href, text: item.title }),
        MKE.statusLabel(item.status)
      ]),
      item.summary ? el('p', { class: 'entry-row-summary', text: item.summary }) : null,
      detail ? el('p', { class: 'muted entry-row-detail', text: detail }) : null
    ]);
  }

  function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
  }

  // ---------- links to other content ----------

  /** URL of a writing entry (essay, research) by slug, or null when it is only an idea. */
  function writingUrl(slug) {
    var post = findBySlug(state.posts, slug);
    if (!post || MKE.normalizeStatus(post.status) === 'idea') return null;
    return MKE.entryUrl(state.site, post.type || 'essay', post.slug, '/output/');
  }

  function intakeItem(title) {
    if (!title) return null;
    var key = String(title).trim().toLowerCase();
    return (state.intake || []).filter(function (item) {
      return String(item.title || '').trim().toLowerCase() === key;
    })[0] || null;
  }

  function intakeHref(item) {
    var types = (state.site && state.site.types) || {};
    var path = (types.intake && types.intake.path) || '/intake/';
    return path + '#' + encodeURIComponent(item.slug || MKE.slugify(item.title));
  }

  /** A small "In Intake" link when the title matches something on the shelf. */
  function intakeMark(item) {
    if (!item) return null;
    return el('a', { class: 'intake-mark', href: intakeHref(item), title: item.title, text: 'In Input' });
  }

  // ---------- series ----------

  function yearsText(part) {
    return part.years && part.years.length === 2 ? part.years[0] + ' to ' + part.years[1] : '';
  }

  function seriesPage() {
    var id = param('id');
    if (!id) return seriesList();
    var series = findBySlug(state.series, id);
    if (!series) return render(notFound('./', 'All series'));
    setTitle(series.title, series.summary);

    var parts = (series.parts || []).slice().sort(function (a, b) { return a.part - b.part; });
    var partRows = parts.map(function (part) {
      var href = part.slug ? writingUrl(part.slug) : null;
      var years = yearsText(part);
      var showYears = years && part.title.indexOf(String(part.years[0])) === -1;
      return el('li', { class: 'series-part' }, [
        el('span', { class: 'series-part-number muted', text: 'Part ' + part.part }),
        el('div', { class: 'series-part-body' }, [
          el('div', { class: 'entry-row-title' }, [
            href ? el('a', { href: href, text: part.title }) : el('span', { class: 'unwritten', text: part.title }),
            MKE.statusLabel(part.status)
          ]),
          showYears ? el('p', { class: 'muted entry-row-detail', text: years }) : null,
          part.summary ? el('p', { class: 'entry-row-summary', text: part.summary }) : null
        ])
      ]);
    });

    render([
      el('h1', { text: series.title }),
      metaLine(series),
      draftNote(series.status),
      series.summary ? el('p', { class: 'lede', text: series.summary }) : null,
      heading(2, 'Parts'),
      partRows.length ? el('ol', { class: 'series-parts' }, partRows) : empty('No parts yet.'),
      series.method ? heading(2, 'Method') : null,
      series.method ? el('div', { class: 'method-note' }, paragraphs(series.method)) : null,
      el('p', { class: 'back-link' }, [el('a', { href: './', text: 'All series' })])
    ]);
  }

  function seriesList() {
    var rows = (state.series || []).map(function (series) {
      var parts = series.parts || [];
      var written = parts.filter(function (p) { return p.slug && writingUrl(p.slug); }).length;
      var detail = plural(parts.length, 'part') + (written ? ', ' + written + ' written' : '');
      return listRow('?id=' + encodeURIComponent(series.slug), series, detail);
    });
    var body = document.body;
    render([
      el('h1', { class: 'list-title', text: body.getAttribute('data-list-title') || 'Series' }),
      body.getAttribute('data-list-intro') ? el('p', { class: 'lede muted', text: body.getAttribute('data-list-intro') }) : null,
      rows.length ? el('ul', { class: 'entry-list' }, rows) : empty()
    ]);
  }

  // ---------- syllabi ----------

  function syllabiList() {
    var rows = (state.syllabi || []).map(function (course) {
      var weeks = (course.weeks || []).length;
      return listRow('course.html?id=' + encodeURIComponent(course.slug), course, weeks ? plural(weeks, 'week') : '');
    });
    render(rows.length ? el('ul', { class: 'entry-list' }, rows) : underConstruction());
  }

  function reading(r) {
    var match = intakeItem(r.intake || r.title);
    var href = safeHref(r.link);
    var title = href ? el('a', { href: href, text: r.title }) : el('cite', { text: r.title });
    var detail = [r.creator, r.pages].filter(Boolean).join(', ');
    return el('li', { class: 'reading' }, [
      title,
      detail ? el('span', { class: 'muted', text: ', ' + detail }) : null,
      intakeMark(match)
    ]);
  }

  function printButton() {
    var button = el('button', { type: 'button', class: 'filter-btn print-button', text: 'Print or save as PDF' });
    button.addEventListener('click', function () { window.print(); });
    return button;
  }

  function coursePage() {
    var course = findBySlug(state.syllabi, param('id'));
    if (!course) return render(notFound('./', 'All syllabi'));
    setTitle(course.title, course.summary);

    var weeks = (course.weeks || []).slice().sort(function (a, b) { return a.week - b.week; });
    var weekNodes = weeks.map(function (week) {
      var readings = week.readings || [];
      var questions = week.questions || [];
      return el('section', { class: 'week' }, [
        el('h2', { class: 'week-title' }, [
          el('span', { class: 'week-number muted', text: 'Week ' + week.week }),
          el('span', { text: week.title })
        ]),
        week.summary ? el('p', { text: week.summary }) : null,
        readings.length ? heading(3, 'Read') : null,
        readings.length ? el('ul', { class: 'readings' }, readings.map(reading)) : null,
        questions.length ? heading(3, 'Questions') : null,
        questions.length ? el('ol', { class: 'questions' }, questions.map(function (q) {
          return el('li', { text: q });
        })) : null
      ]);
    });

    render([
      el('h1', { text: course.title }),
      metaLine(course),
      draftNote(course.status),
      course.premise ? el('div', { class: 'lede' }, paragraphs(course.premise)) :
        course.summary ? el('p', { class: 'lede', text: course.summary }) : null,
      weekNodes.length ? printButton() : null,
      weekNodes.length ? el('div', { class: 'weeks' }, weekNodes) : empty('No weeks yet.'),
      el('p', { class: 'back-link' }, [el('a', { href: './', text: 'All syllabi' })])
    ]);
  }

  // ---------- annotations ----------

  function annotationsList() {
    var rows = (state.annotations || []).map(function (a) {
      var count = (a.notes || []).length;
      var noun = a.kind === 'playlist' || a.kind === 'album' ? 'track' : a.kind === 'quotes' || a.kind === 'book' ? 'quote' : 'note';
      var detail = [KIND_LABELS[a.kind] || a.kind, count ? plural(count, noun) : ''].filter(Boolean).join(', ');
      return listRow('playlist.html?id=' + encodeURIComponent(a.slug), a, detail);
    });
    render(rows.length ? el('ul', { class: 'entry-list' }, rows) : underConstruction());
  }

  function sourceLine(a) {
    var source = a.source || {};
    var bits = [];
    var href = safeHref(source.link);
    var name = href ? el('a', { href: href, text: source.title }) : el('cite', { text: source.title });
    if (source.title && source.title !== a.title) bits.push(name);
    if (source.creator) bits.push(el('span', { text: (bits.length ? ' by ' : 'By ') + source.creator }));
    if (source.spotify && /^https:\/\/open\.spotify\.com\//.test(source.spotify)) {
      bits.push(el('a', { class: 'source-listen', href: source.spotify, rel: 'noopener', text: 'Listen on Spotify' }));
    }
    var mark = intakeMark(intakeItem(source.intake));
    if (mark) bits.push(mark);
    return bits.length ? el('p', { class: 'muted source-line' }, bits) : null;
  }

  function trackNote(n, index) {
    var detail = [n.creator, n.where].filter(Boolean).join(', ');
    var href = safeHref(n.link);
    return el('li', { class: 'track' }, [
      el('div', { class: 'track-head' }, [
        el('span', { class: 'track-number muted', text: String(index + 1) }),
        href ? el('a', { class: 'track-title', href: href, text: n.item }) : el('span', { class: 'track-title', text: n.item }),
        detail ? el('span', { class: 'muted track-artist', text: detail }) : null
      ]),
      n.note ? el('div', { class: 'track-note' }, paragraphs(n.note)) : null
    ]);
  }

  function quoteNote(n) {
    var cite = [n.creator, n.where].filter(Boolean).join(', ');
    return el('li', { class: 'quote' }, [
      el('blockquote', {}, paragraphs(n.item)),
      cite || n.intake ? el('p', { class: 'muted quote-cite' }, [
        cite ? el('span', { text: cite }) : null,
        intakeMark(intakeItem(n.intake))
      ]) : null,
      n.note ? el('div', { class: 'quote-note' }, paragraphs(n.note)) : null
    ]);
  }

  function annotationPage() {
    var a = findBySlug(state.annotations, param('id'));
    if (!a) return render(notFound('./', 'All annotations'));
    setTitle(a.title, a.summary);

    var notes = a.notes || [];
    var asQuotes = a.kind === 'quotes' || a.kind === 'book';
    render([
      el('h1', { text: a.title }),
      metaLine(a),
      draftNote(a.status),
      a.intro ? el('div', { class: 'lede' }, paragraphs(a.intro)) :
        a.summary ? el('p', { class: 'lede', text: a.summary }) : null,
      sourceLine(a),
      heading(2, NOTES_HEADINGS[a.kind] || 'Notes'),
      notes.length
        ? el('ol', { class: asQuotes ? 'quotes' : 'tracks' }, notes.map(asQuotes ? quoteNote : trackNote))
        : empty('No notes yet.'),
      el('p', { class: 'back-link' }, [el('a', { href: './', text: 'All annotations' })])
    ]);
  }

  // ---------- essay and research pages ----------

  function seriesNav(nav, seriesSlug, partNumber) {
    var series = findBySlug(state.series, seriesSlug);
    if (!series) return;
    var parts = (series.parts || []).slice().sort(function (a, b) { return a.part - b.part; });
    var index = -1;
    parts.forEach(function (p, i) { if (p.part === partNumber) index = i; });
    var seriesHref = MKE.entryUrl(state.site, 'series', series.slug, '/output/');

    function partLink(part, label, className) {
      if (!part) return el('span', { class: className });
      var href = part.slug ? writingUrl(part.slug) : null;
      var text = label + ': ' + part.title;
      return href
        ? el('a', { class: className, href: href, rel: label === 'Previous' ? 'prev' : 'next', text: text })
        : el('span', { class: className + ' muted', text: text + ' (not written yet)' });
    }

    nav.textContent = '';
    nav.appendChild(el('p', { class: 'series-nav-where muted' }, [
      index >= 0 ? 'Part ' + partNumber + ' of ' + parts.length + ' in ' : 'Part of ',
      el('a', { href: seriesHref, text: series.title })
    ]));
    if (index >= 0 && !nav.classList.contains('series-nav--top')) {
      nav.appendChild(el('div', { class: 'series-nav-links' }, [
        partLink(parts[index - 1], 'Previous', 'series-nav-prev'),
        partLink(parts[index + 1], 'Next', 'series-nav-next')
      ]));
    }
    nav.hidden = false;
  }

  function entryPage() {
    var article = document.querySelector('article[data-slug]');
    if (!article) return;
    var post = findBySlug(state.posts, article.getAttribute('data-slug'));
    var metaHost = document.getElementById('entry-meta');
    if (post && metaHost) {
      var line = metaLine(post);
      var note = draftNote(post.status);
      metaHost.textContent = '';
      metaHost.className = 'entry-meta-host';
      if (line) metaHost.appendChild(line);
      if (note) metaHost.appendChild(note);
    }
    document.querySelectorAll('.source-list').forEach(function (list) {
      if (list.querySelector('li')) return;
      list.hidden = true;
      list.parentNode.insertBefore(el('p', { class: 'muted no-sources', text: 'No sources yet.' }), list.nextSibling);
    });
    var seriesSlug = (post && post.series) || article.getAttribute('data-series');
    var part = Number((post && post.part) || article.getAttribute('data-part'));
    document.querySelectorAll('.series-nav').forEach(function (nav) {
      if (seriesSlug) seriesNav(nav, seriesSlug, part);
    });
  }

  // ---------- start ----------

  var PAGES = {
    series: seriesPage,
    syllabi: syllabiList,
    course: coursePage,
    annotations: annotationsList,
    annotation: annotationPage,
    entry: entryPage
  };

  var state = {};

  function start() {
    var page = PAGES[document.body.getAttribute('data-page')];
    if (!page) return;
    MKE.loadData().then(function (data) {
      state = data;
      page();
    }).catch(function (err) {
      if (document.getElementById('page-content')) render(empty('Could not load this page. Try again in a moment.'));
      if (window.console) console.warn(err);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
