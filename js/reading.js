/*
 * The Intake page: a room of shelves (js/shelf-room.mjs) and the same things as a list.
 * Needs js/site.js first.
 *
 * In a page:  MKEReading.intake()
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

  /** Lower case, without accents: "Köln" -> "koln". */
  function plain(value) {
    return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u2018\u2019]/g, "'").toLowerCase();
  }

  /** True when every word of the query is somewhere in the title, the creator or the tags. */
  function matches(item, query) {
    var text = plain([item.title, item.creator].concat(item.tags || []).join(' '));
    return plain(query).split(/\s+/).every(function (word) { return text.indexOf(word) !== -1; });
  }

  /**
   * [{ key, label, items }] for the chosen view, without empty sections.
   * view: { status: 'all' | a group key | 'on-shelf', type: 'all' | a type, order, query }
   */
  function sections(items, view) {
    var shown = items.filter(function (item) {
      if (view.type !== 'all' && item.type !== view.type) return false;
      if (view.query && !matches(item, view.query)) return false;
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
    var view = { status: 'all', type: 'all', order: 'added', query: '' };
    var items = [];
    var tags = {};
    var mode = 'list';

    var shelves = shelvesView({
      onOpen: function (item) { setHash(item); },
      onClose: function () { setHash(null); },
      onFail: function () { show('list', true); openFromHash(); },
      detail: function (item) { return detail(item, tags); }
    });

    function setHash(item) {
      history.replaceState(null, '', item ? '#' + encodeURIComponent(slugOf(item)) : location.pathname + location.search);
    }

    function openItem(item) {
      if (mode === 'shelves') return shelves.open(item);
      renderDialog(dialog, item, tags);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      setHash(item);
    }

    /** Switches between the shelves and the list. "failed" says why the list came up by itself. */
    function show(next, failed) {
      mode = next;
      document.body.classList.toggle('room-open', mode === 'shelves');
      document.getElementById('shelves-view').hidden = mode !== 'shelves';
      document.getElementById('list-view').hidden = mode !== 'list';
      document.getElementById('shelves-note').hidden = !failed;
      document.querySelectorAll('[data-view]').forEach(function (node) {
        node.setAttribute('aria-pressed', String(node.dataset.view === mode));
      });
      if (mode === 'shelves') shelves.show(items);
      else shelves.close();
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
      var found = list.reduce(function (sum, section) { return sum + section.items.length; }, 0);
      document.getElementById('book-found').textContent = view.query.trim() ? found + ' of ' + items.length : '';
      if (!list.length) return message(host, view.query.trim() ? 'Nothing matches that search.' : 'Nothing here yet.');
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
      var search = document.getElementById('book-search');
      view.query = search.value;
      search.addEventListener('input', function () {
        view.query = search.value;
        render();
      });
      bindSelect('book-type', 'type');
      bindSelect('book-order', 'order');
      document.getElementById('intake-controls').hidden = false;
    }

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close(); // the backdrop
    });
    dialog.addEventListener('close', function () { setHash(null); });

    document.querySelectorAll('[data-view]').forEach(function (node) {
      node.addEventListener('click', function () {
        if (node.dataset.view === mode) return;
        try { sessionStorage.setItem('intake-view', node.dataset.view); } catch (err) { /* private mode */ }
        show(node.dataset.view);
      });
    });
    document.getElementById('random-item').addEventListener('click', function () {
      openItem(items[Math.floor(Math.random() * items.length)]);
    });

    return Promise.all([MKE.fetchJSON('/intake/intake.json'), MKE.fetchJSON('/tags.json')])
      .then(function (results) {
        items = results[0];
        tags = results[1];
        buildControls();
        render();
        var last = null;
        try { last = sessionStorage.getItem('intake-view'); } catch (err) { /* private mode */ }
        show(last === 'list' ? 'list' : 'shelves');
        openFromHash();
        window.addEventListener('hashchange', openFromHash);
      })
      .catch(function (err) {
        console.error(err);
        show('list');
        message(host, 'The list could not be loaded.');
      });
  }

  function closeButton() {
    return el('button', { type: 'button', class: 'book-close', 'aria-label': 'Close', text: '×' });
  }

  function renderDialog(dialog, item, tags) {
    var close = closeButton();
    close.addEventListener('click', function () { dialog.close(); });
    dialog.replaceChildren(close, el('div', { class: 'book-detail' }, [
      item.cover ? el('div', { class: 'book-detail-cover' }, [coverImage(item)]) : null,
      detail(item, tags)
    ]));
  }

  /** Title, note, quotes and tags of one item. */
  function detail(item, tags) {
    var link = safeLink(item.link);
    var where = [
      item.status ? MKE.statusText(item.status) : null,
      item.onShelf ? 'On the shelf' : null
    ].filter(Boolean).join(' · ');
    return el('div', { class: 'book-detail-text' }, [
      el('h2', { id: 'book-title', text: item.title }),
      item.creator ? el('p', { class: 'book-detail-creator', text: item.creator }) : null,
      where ? el('p', { class: 'book-detail-where', text: where }) : null,
      item.guess ? el('p', { class: 'book-detail-where book-guess', text: 'A guess from a blurry spine, not confirmed yet.' }) : null,
      item.comment ? el('p', { class: 'book-detail-note', text: item.comment }) : null,
      (item.quotes || []).length ? el('div', { class: 'book-quotes' }, item.quotes.map(function (quote) {
        return el('figure', null, [
          el('blockquote', { text: quote.text }),
          quote.where ? el('figcaption', { text: quote.where }) : null
        ]);
      })) : null,
      link ? el('p', null, [el('a', { href: link, target: '_blank', rel: 'noopener', text: 'Read it here' })]) : null,
      (item.tags || []).length ? MKE.tagChips(item.tags, tags) : null
    ]);
  }

  // ---------- the shelves ----------

  var ROOM_TIMEOUT = 20000;

  /** Loads the 3D room the first time it is shown. hooks: onOpen, onClose, onFail, detail. */
  function shelvesView(hooks) {
    var stage = document.getElementById('stage');
    var card = document.getElementById('stage-card');
    var places = document.getElementById('stage-places');
    var status = document.getElementById('stage-status');
    var loading = null;
    var dead = false;

    function fail(err) {
      if (dead) return;
      dead = true;
      console.error(err);
      document.querySelector('[data-view="shelves"]').disabled = true;
      hooks.onFail();
    }

    function load(items) {
      var timer;
      var late = new Promise(function (resolve, reject) {
        timer = setTimeout(function () { reject(new Error('The shelves took too long to load')); }, ROOM_TIMEOUT);
      });
      var ready = import('/js/shelf-room.mjs').then(function (module) {
        return module.openRoom(stage, items, {
          onOpen: showCard,
          onClose: hideCard,
          onMove: function (where) { places.classList.toggle('is-near', !where.far); },
          onFail: function () { fail(new Error('The 3D view stopped')); }
        });
      });
      ready.then(function (room) { if (dead) room.destroy(); }, function () { /* reported below */ });
      return Promise.race([ready, late]).then(function (room) {
        buildPlaces(room);
        status.hidden = true;
        stage.classList.add('is-ready');
        return room;
      }).finally(function () { clearTimeout(timer); });
    }

    function buildPlaces(room) {
      function place(label, className, go) {
        var node = el('button', { type: 'button', class: 'stage-place ' + className, text: label });
        node.addEventListener('click', function () { room.close(); go(); });
        return node;
      }
      places.replaceChildren.apply(places, [
        place('Step back', 'stage-back', room.overview)
      ].concat(room.groups.map(function (group) {
        return place(group.label, '', function () { room.goTo(group.key); });
      })));
    }

    function showCard(item) {
      var close = closeButton();
      close.addEventListener('click', function () { withRoom(function (room) { room.close(); room.focus(); }); });
      card.replaceChildren(close, hooks.detail(item));
      card.scrollTop = 0;
      card.hidden = false;
      stage.classList.add('is-holding');
      close.focus({ preventScroll: true });
      hooks.onOpen(item);
    }

    function hideCard() {
      card.hidden = true;
      stage.classList.remove('is-holding');
      hooks.onClose();
    }

    function withRoom(run) {
      if (loading) loading.then(run, function () { /* already on the list */ });
    }

    card.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') withRoom(function (room) { room.close(); room.focus(); });
    });

    return {
      show: function (items) {
        if (loading) return;
        loading = load(items);
        loading.catch(fail);
      },
      open: function (item) { withRoom(function (room) { room.open(item); }); },
      close: function () { withRoom(function (room) { room.close(); }); }
    };
  }

  return {
    intake: intake,
    slugOf: slugOf,
    groupOf: groupOf,
    sortItems: sortItems,
    sections: sections
  };
});
