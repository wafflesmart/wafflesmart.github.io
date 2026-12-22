/*
 * Intake and its bookshelf page. Needs js/site.js first.
 *
 * In a page:  MKEReading.intake()  or  MKEReading.bookshelf()
 * In node:    require('../js/reading.js') gives the pure helpers (groupOf, sortItems, sections).
 */
(function (root, factory) {
  var inNode = typeof module === 'object' && module.exports;
  var api = factory(inNode ? require('./site.js') : root.MKE);
  if (inNode) module.exports = api;
  else root.MKEReading = api;
})(typeof self !== 'undefined' ? self : this, function (MKE) {
  'use strict';

  var el = MKE.el;

  // Order of the sections on the page. "shelf" holds books with no status:
  // they are on the bookshelf, and the page makes no claim that they have been read.
  // "always" keeps a filter button even while its section is empty.
  var GROUPS = [
    { key: 'reading', label: 'Reading', always: true },
    { key: 'finished', label: 'Finished', always: true },
    { key: 'reference', label: 'Reference' },
    { key: 'want', label: 'Want', always: true },
    { key: 'shelf', label: 'Also on the shelf' }
  ];

  var TYPE_LABELS = {
    book: 'Books', music: 'Music', movie: 'Movies', video: 'Videos', speech: 'Speeches',
    playlist: 'Playlists', article: 'Articles', podcast: 'Podcasts'
  };

  // ---------- pure helpers ----------

  function slugOf(item) {
    return item.slug || MKE.slugify(item.title);
  }

  function groupOf(item) {
    var status = MKE.normalizeStatus(item.status);
    if (status === 'queued') return 'want';
    return status || 'shelf';
  }

  function titleKey(item) {
    return String(item.title).replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(the|a|an)\s+/i, '');
  }

  /** Surname of the first creator: "Martin Luther King Jr." -> "King". */
  function creatorKey(item) {
    if (item.creatorSort) return item.creatorSort;
    var first = String(item.creator || '').split(/,| and | & /)[0].replace(/\s+Jr\.?$/i, '').trim();
    return first.split(/\s+/).pop();
  }

  function compare(a, b) {
    return a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });
  }

  /** order: "added" keeps the order of the file; "title" and "creator" sort, blanks last. */
  function sortItems(items, order) {
    var list = items.slice();
    if (order === 'title') return list.sort(function (a, b) { return compare(titleKey(a), titleKey(b)); });
    if (order === 'creator') {
      return list.sort(function (a, b) {
        var x = creatorKey(a);
        var y = creatorKey(b);
        if (!x !== !y) return x ? -1 : 1;
        return compare(x, y) || compare(titleKey(a), titleKey(b));
      });
    }
    return list;
  }

  /**
   * [{ key, label, items }] for the chosen view, without empty sections.
   * view: { status: 'all' | a group key | 'on-shelf', type: 'all' | a type, order }
   */
  function sections(items, view) {
    var shown = items.filter(function (item) {
      if (view.type !== 'all' && item.type !== view.type) return false;
      if (view.status === 'all') return true;
      if (view.status === 'on-shelf') return Boolean(item.onShelf);
      return groupOf(item) === view.status;
    });
    if (view.status === 'on-shelf') {
      return shown.length ? [{ key: 'on-shelf', label: 'On the shelf', items: sortItems(shown, view.order) }] : [];
    }
    return GROUPS.map(function (group) {
      var own = shown.filter(function (item) { return groupOf(item) === group.key; });
      return { key: group.key, label: group.label, items: sortItems(own, view.order) };
    }).filter(function (section) { return section.items.length; });
  }

  // ---------- shared pieces ----------

  function safeLink(value) {
    return typeof value === 'string' && /^(https?:\/\/|\/(?!\/))/.test(value) ? value : null;
  }

  function coverImage(item, lazy) {
    return el('img', {
      src: MKE.photoUrl('/intake/covers/', item.cover),
      alt: '',
      loading: lazy ? 'lazy' : null,
      decoding: 'async'
    });
  }

  function hasNote(item) {
    return Boolean(item.comment || (item.quotes && item.quotes.length));
  }

  function titleLines(item) {
    return [
      el('span', { class: 'book-title', text: item.title }),
      item.creator ? el('span', { class: 'book-creator', text: item.creator }) : null,
      hasNote(item) ? el('span', { class: 'book-has-note', text: 'Note' }) : null
    ];
  }

  function message(host, text) {
    host.replaceChildren(el('p', { class: 'muted', text: text }));
  }

  // ---------- intake page ----------

  function intake() {
    var host = document.getElementById('intake-list');
    var dialog = document.getElementById('book-dialog');
    var view = { status: 'all', type: 'all', order: 'added' };
    var items = [];
    var tags = {};

    function openItem(item) {
      renderDialog(dialog, item, tags);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      history.replaceState(null, '', '#' + encodeURIComponent(slugOf(item)));
    }

    /** /intake/#chip-war opens that book. Other pages link here this way. */
    function openFromHash() {
      var slug;
      try { slug = decodeURIComponent(location.hash.slice(1)); } catch (err) { return; }
      var item = slug && items.filter(function (i) { return slugOf(i) === slug; })[0];
      if (item) openItem(item);
    }

    function button(item, className, children) {
      var node = el('button', { type: 'button', class: className }, children);
      node.addEventListener('click', function () { openItem(item); });
      return el('li', null, [node]);
    }

    function renderSection(section) {
      var covers = section.items.filter(function (i) { return i.cover; });
      var plain = section.items.filter(function (i) { return !i.cover; });
      return el('section', { class: 'book-section' }, [
        el('h2', { class: 'page-section-title' }, [
          section.label, el('span', { class: 'book-count', text: String(section.items.length) })
        ]),
        covers.length ? el('ul', { class: 'book-covers' }, covers.map(function (item) {
          return button(item, 'book-tile', [el('span', { class: 'book-cover' }, [coverImage(item, true)])].concat(titleLines(item)));
        })) : null,
        plain.length ? el('ul', { class: 'book-rows' }, plain.map(function (item) {
          return button(item, 'book-row', titleLines(item));
        })) : null
      ]);
    }

    function render() {
      var list = sections(items, view);
      if (!list.length) return message(host, 'Nothing here yet.');
      host.replaceChildren.apply(host, list.map(renderSection));
    }

    function statusButtons(options) {
      var row = document.getElementById('status-filters');
      row.replaceChildren.apply(row, options.map(function (option) {
        var active = view.status === option[0];
        var node = el('button', {
          type: 'button',
          class: 'filter-btn' + (active ? ' active' : ''),
          'aria-pressed': String(active),
          text: option[1]
        });
        node.addEventListener('click', function () {
          view.status = option[0];
          row.querySelectorAll('button').forEach(function (other) {
            other.classList.toggle('active', other === node);
            other.setAttribute('aria-pressed', String(other === node));
          });
          render();
        });
        return node;
      }));
    }

    function bindSelect(id, key) {
      var select = document.getElementById(id);
      view[key] = select.value; // browsers restore a select after "back"
      select.addEventListener('change', function () {
        view[key] = select.value;
        render();
      });
    }

    function buildControls() {
      var groups = GROUPS.filter(function (g) {
        return g.key !== 'shelf' && (g.always || items.some(function (i) { return groupOf(i) === g.key; }));
      }).map(function (g) { return [g.key, g.label]; });
      if (items.some(function (i) { return i.onShelf; })) groups.push(['on-shelf', 'On the shelf']);
      statusButtons([['all', 'All']].concat(groups));

      var types = Object.keys(TYPE_LABELS).filter(function (type) {
        return items.some(function (i) { return i.type === type; });
      });
      var typeSelect = document.getElementById('book-type');
      typeSelect.replaceChildren.apply(typeSelect, ['all'].concat(types).map(function (type) {
        return el('option', { value: type, text: TYPE_LABELS[type] || 'Everything' });
      }));
      bindSelect('book-type', 'type');
      bindSelect('book-order', 'order');
      document.getElementById('intake-controls').hidden = false;
    }

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close(); // the backdrop
    });
    dialog.addEventListener('close', function () {
      history.replaceState(null, '', location.pathname + location.search);
    });

    return Promise.all([MKE.fetchJSON('/intake/intake.json'), MKE.fetchJSON('/tags.json')])
      .then(function (results) {
        items = results[0];
        tags = results[1];
        buildControls();
        render();
        openFromHash();
        window.addEventListener('hashchange', openFromHash);
      })
      .catch(function (err) {
        console.error(err);
        message(host, 'The list could not be loaded.');
      });
  }

  function renderDialog(dialog, item, tags) {
    var link = safeLink(item.link);
    var where = [
      item.status ? MKE.statusText(item.status) : null,
      item.onShelf ? 'On the shelf' : null
    ].filter(Boolean).join(' · ');
    var close = el('button', { type: 'button', class: 'book-dialog-close', 'aria-label': 'Close', text: '×' });
    close.addEventListener('click', function () { dialog.close(); });

    dialog.replaceChildren(close, el('div', { class: 'book-detail' }, [
      item.cover ? el('div', { class: 'book-detail-cover' }, [coverImage(item)]) : null,
      el('div', { class: 'book-detail-text' }, [
        el('h2', { id: 'book-dialog-title', text: item.title }),
        item.creator ? el('p', { class: 'book-detail-creator', text: item.creator }) : null,
        where ? el('p', { class: 'book-detail-where', text: where }) : null,
        item.comment ? el('p', { class: 'book-detail-note', text: item.comment }) : null,
        (item.quotes || []).length ? el('div', { class: 'book-quotes' }, item.quotes.map(function (quote) {
          return el('figure', null, [
            el('blockquote', { text: quote.text }),
            quote.where ? el('figcaption', { text: quote.where }) : null
          ]);
        })) : null,
        link ? el('p', null, [el('a', { href: link, target: '_blank', rel: 'noopener', text: 'Read it here' })]) : null,
        (item.tags || []).length ? MKE.tagChips(item.tags, tags) : null
      ])
    ]));
  }

  // ---------- bookshelf page ----------

  function bookshelf() {
    var photosHost = document.getElementById('shelf-photos');
    var booksHost = document.getElementById('shelf-books');

    var photos = MKE.fetchJSON('/photos/bookshelf/bookshelf.json').then(function (all) {
      var shown = MKE.publishedPhotos(all).filter(function (photo) { return photo.display; });
      document.getElementById('shelf-rights').hidden = !shown.length;
      if (!shown.length) return message(photosHost, 'Photos of the shelves will go here.');
      photosHost.replaceChildren.apply(photosHost, shown.map(function (photo, index) {
        return el('figure', { class: 'shelf-photo' }, [
          el('img', {
            src: MKE.photoUrl('/photos/bookshelf/', photo.display),
            alt: photo.alt || 'Bookshelf, photo ' + (index + 1),
            width: photo.width,
            height: photo.height,
            loading: index ? 'lazy' : null,
            decoding: 'async'
          }),
          photo.caption ? el('figcaption', { text: photo.caption }) : null
        ]);
      }));
    }).catch(function (err) {
      console.error(err);
      message(photosHost, 'The photos could not be loaded.');
    });

    var books = MKE.fetchJSON('/intake/intake.json').then(function (items) {
      var shelf = sortItems(items.filter(function (item) { return item.onShelf; }), 'creator');
      document.getElementById('shelf-count').textContent = shelf.length || '';
      if (!shelf.length) return message(booksHost, 'No books listed yet.');
      booksHost.replaceChildren(el('ul', { class: 'book-rows' }, shelf.map(function (item) {
        return el('li', null, [
          el('a', { class: 'book-row', href: '/intake/#' + encodeURIComponent(slugOf(item)) }, titleLines(item))
        ]);
      })));
    }).catch(function (err) {
      console.error(err);
      message(booksHost, 'The list could not be loaded.');
    });

    return Promise.all([photos, books]);
  }

  return {
    intake: intake,
    bookshelf: bookshelf,
    slugOf: slugOf,
    groupOf: groupOf,
    sortItems: sortItems,
    sections: sections
  };
});
