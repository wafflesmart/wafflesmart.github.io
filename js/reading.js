/*
 * The Intake page: a room of shelves (js/shelf-room.mjs) and the same things as a list.
 * Needs js/site.js first.
 *
 * In a page:  MKEReading.intake()
 * In node:    require('../js/reading.js') gives the pure helpers (search, sortItems, sections).
 */
(function (root, factory) {
  var inNode = typeof module === 'object' && module.exports;
  var api = factory(inNode ? require('./site.js') : root.MKE);
  if (inNode) module.exports = api;
  else root.MKEReading = api;
})(typeof self !== 'undefined' ? self : this, function (MKE) {
  'use strict';

  var el = MKE.el;

  // The headings of the list, in this order.
  var TYPES = [
    { key: 'book', label: 'Books' },
    { key: 'music', label: 'Music' },
    { key: 'movie', label: 'Films' },
    { key: 'speech', label: 'Speeches' }
  ];

  // How many of each type the list starts with on a phone.
  var SHORT = 8;

  // ---------- pure helpers ----------

  function slugOf(item) {
    return item.slug || MKE.slugify(item.title);
  }

  function titleKey(item) {
    return String(item.title).replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(the|a|an)\s+/i, '');
  }

  /** Last name of the first creator: "Martin Luther King Jr." -> "King". creatorSort in the data overrides it. */
  function creatorKey(item) {
    if (item.creatorSort) return item.creatorSort;
    var first = String(item.creator || '').split(/,| and | & /)[0].replace(/\s+Jr\.?$/i, '').trim();
    return first.split(/\s+/).pop().replace(/^[^\p{L}\p{N}]+/u, ''); // "Anderson .Paak" -> "Paak"
  }

  function compare(a, b) {
    return a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });
  }

  /** The name of an item's first tag, or ''. tags is tags.json. */
  function genreOf(item, tags) {
    var tag = (item.tags || [])[0];
    if (!tag) return '';
    return (tags && tags[tag] && tags[tag].label) || tag;
  }

  /** order: "title", "creator" or "genre". Items with no creator or no tag come last; ties go by title. */
  function sortItems(items, order, tags) {
    function key(item) {
      if (order === 'creator') return creatorKey(item);
      return order === 'genre' ? genreOf(item, tags) : '';
    }
    return items.slice().sort(function (a, b) {
      var x = key(a);
      var y = key(b);
      if (!x !== !y) return x ? -1 : 1;
      return compare(x, y) || compare(titleKey(a), titleKey(b));
    });
  }

  /** Lower case, without accents or curly quotes: "Köln" -> "koln". */
  function plain(value) {
    return String(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u2018\u2019]/g, "'").toLowerCase();
  }

  /** Items with every word of the query somewhere in the title, the creator or the names of the tags. */
  function search(items, query, tags) {
    var words = plain(query).split(/\s+/).filter(Boolean);
    return items.filter(function (item) {
      var names = (item.tags || []).map(function (tag) { return (tags && tags[tag] && tags[tag].label) || tag; });
      var text = plain([item.title, item.creator || ''].concat(names).join(' '));
      return words.every(function (word) { return text.indexOf(word) !== -1; });
    });
  }

  /** [{ key, label, items }], one for each type that has items, or only for the type with the key "only". */
  function sections(items, order, tags, only) {
    return TYPES.filter(function (type) { return !only || type.key === only; }).map(function (type) {
      var own = items.filter(function (item) { return item.type === type.key; });
      return { key: type.key, label: type.label, items: sortItems(own, order, tags) };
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

  /** genre: shown only while the list is sorted by it, so the order makes sense. */
  function titleLines(item, genre) {
    return [
      el('span', { class: 'book-title', text: item.title }),
      item.creator ? el('span', { class: 'book-creator', text: item.creator }) : null,
      genre ? el('span', { class: 'book-genre', text: genre }) : null,
      item.comment ? el('span', { class: 'book-has-note', text: 'Note' }) : null
    ];
  }

  function message(host, text) {
    host.replaceChildren(el('p', { class: 'muted', text: text }));
  }

  // ---------- playing an album ----------

  var sound = null; // one for the whole page: iPhones only let it start late if a tap has started it once
  var hush = null;  // stops what is playing

  function quiet() {
    if (hush) hush();
    hush = null;
  }

  /**
   * The button that plays an album's first song, with the song's name and a line that fills up.
   * deck is the turntable: { play(item), progress(part), rest() }. Without it, in the list, the
   * song starts at once.
   */
  function playBlock(item, deck) {
    var song = item.song;
    var turn = 0; // goes up with every press, so that a late answer to an old press is ignored
    var state = 'idle';
    var retried = false;
    var label = el('span', { text: 'Play' });
    var button = el('button', { type: 'button', class: 'play-btn', 'aria-label': 'Play ' + song.title }, [
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }), label
    ]);
    var line = el('span', { class: 'play-line' });
    // Apple asks for this line, and for the album link below it, wherever a sample plays.
    var credit = '30-second sample, courtesy of iTunes';
    var note = el('p', { class: 'play-note', role: 'status', text: credit });

    function set(next) {
      state = next;
      var on = state === 'placing' || state === 'playing';
      button.classList.toggle('is-on', on);
      label.textContent = on ? 'Stop' : state === 'done' ? 'Play again' : 'Play';
      button.setAttribute('aria-label', label.textContent + ' ' + song.title);
      if (!on) line.style.transform = '';
    }

    /** Stops the sound. The turntable is left to whoever asked. */
    function stop() {
      turn += 1;
      if (sound) sound.pause();
      set('idle');
    }

    function fail() {
      if (state === 'playing' && deck) deck.rest();
      stop();
      note.textContent = 'The sample would not play here.';
    }

    /** Sound files move now and then, so ask Apple once where this one is now. */
    function onError() {
      if (retried) return fail();
      retried = true;
      var mine = turn;
      fetch('https://itunes.apple.com/lookup?id=' + song.id)
        .then(function (response) { return response.json(); })
        .then(function (found) {
          if (mine !== turn) return;
          sound.src = found.results[0].previewUrl;
          if (state === 'playing') return begin();
          sound.load();
        })
        .catch(function () { if (mine === turn) fail(); });
    }

    function begin() {
      var mine = turn;
      set('playing');
      sound.play().catch(function (err) {
        // A file that does not load is handled by onError.
        if (mine === turn && err.name === 'NotAllowedError') fail();
      });
    }

    function start() {
      quiet();
      hush = stop;
      turn += 1;
      var mine = turn;
      retried = false;
      note.textContent = credit;
      sound = sound || new Audio();
      sound.onerror = onError;
      sound.ontimeupdate = function () {
        if (state !== 'playing' || !sound.duration) return;
        var part = sound.currentTime / sound.duration;
        line.style.transform = 'scaleX(' + part + ')';
        if (deck) deck.progress(part);
      };
      sound.onended = function () {
        set('done');
        if (deck) deck.rest();
      };
      sound.src = song.preview;
      if (!deck) return begin();
      set('placing');
      sound.play().catch(function () { /* stopped on the next line, until the needle is down */ });
      sound.pause();
      deck.play(item).then(function (landed) {
        if (landed && mine === turn) begin();
      });
    }

    button.addEventListener('click', function () {
      if (state !== 'placing' && state !== 'playing') return start();
      stop();
      if (deck) deck.rest();
    });

    return el('div', { class: 'play' }, [
      button,
      el('div', { class: 'play-song' }, [
        el('p', { class: 'play-title', text: '\u201c' + song.title.replace(/"([^"]*)"/g, '\u2018$1\u2019') + '\u201d' }),
        el('div', { class: 'play-track' }, [line]),
        note
      ])
    ]);
  }

  // ---------- intake page ----------

  function intake() {
    var host = document.getElementById('intake-list');
    var dialog = document.getElementById('book-dialog');
    var orderSelect = document.getElementById('book-order');
    var searchBox = document.getElementById('book-search');
    var typeButtons = document.getElementById('book-types');
    var onlyType = ''; // '' shows every type
    var phone = matchMedia('(max-width: 600px)');
    var items = [];
    var tags = {};
    var mode = 'list';

    var shelves = shelvesView({
      onOpen: function (item) { setHash(item); },
      onClose: function () { setHash(null); },
      onFail: function () { show('list', true); openFromHash(); },
      detail: function (item, deck) { return detail(item, tags, deck); }
    });

    function setHash(item) {
      history.replaceState(null, '', item ? '#' + encodeURIComponent(slugOf(item)) : location.pathname + location.search);
    }

    function openItem(item) {
      if (item.listOnly && mode === 'shelves') show('list'); // it does not stand on the shelves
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

    function lines(item) {
      return titleLines(item, orderSelect.value === 'genre' ? genreOf(item, tags) : '');
    }

    function pickType(key) {
      onlyType = key;
      typeButtons.querySelectorAll('button').forEach(function (node) {
        node.setAttribute('aria-pressed', String(node.dataset.type === key));
      });
      render();
    }

    /** On a phone "All" shows the start of each type, and a button goes to the rest. */
    function shortened(section) {
      if (!phone.matches || onlyType || searchBox.value.trim() || section.items.length <= SHORT + 2) return section;
      return { key: section.key, label: section.label, total: section.items.length, items: section.items.slice(0, SHORT) };
    }

    function renderSection(whole) {
      var section = shortened(whole);
      var more = section.total ? el('button', { type: 'button', class: 'book-more', text: 'Show all ' + section.total + ' ' + section.label.toLowerCase() }) : null;
      if (more) more.addEventListener('click', function () { pickType(section.key); scrollTo(0, 0); });
      var covers = section.items.filter(function (i) { return i.cover; });
      var plain = section.items.filter(function (i) { return !i.cover; });
      return el('section', { class: 'book-section' }, [
        el('h2', { class: 'page-section-title' }, [
          section.label, el('span', { class: 'book-count', text: String(section.total || section.items.length) })
        ]),
        covers.length ? el('ul', { class: 'book-covers' }, covers.map(function (item) {
          return button(item, 'book-tile', [el('span', { class: 'book-cover' }, [coverImage(item, true)])].concat(lines(item)));
        })) : null,
        plain.length ? el('ul', { class: 'book-rows' }, plain.map(function (item) {
          return button(item, 'book-row', lines(item));
        })) : null,
        more
      ]);
    }

    function render() {
      var list = sections(search(items, searchBox.value, tags), orderSelect.value, tags, onlyType); // browsers restore both fields after "back"
      if (!list.length) return message(host, items.length ? 'Nothing matches that search.' : 'Nothing here yet.');
      host.replaceChildren.apply(host, list.map(renderSection));
    }

    [{ key: '', label: 'All' }].concat(TYPES).forEach(function (type) {
      var node = el('button', { type: 'button', 'data-type': type.key, 'aria-pressed': String(type.key === onlyType), text: type.label });
      node.addEventListener('click', function () { pickType(type.key); });
      typeButtons.appendChild(node);
    });

    phone.addEventListener('change', function () { if (items.length) render(); });
    orderSelect.addEventListener('change', render);
    searchBox.addEventListener('input', render);

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close(); // the backdrop
    });
    dialog.addEventListener('close', function () { quiet(); setHash(null); });

    document.querySelectorAll('[data-view]').forEach(function (node) {
      node.addEventListener('click', function () {
        if (node.dataset.view === mode) return;
        try { sessionStorage.setItem('intake-view', node.dataset.view); } catch (err) { /* private mode */ }
        show(node.dataset.view);
      });
    });
    document.getElementById('random-item').addEventListener('click', function () {
      var choice = mode === 'shelves' ? items.filter(function (item) { return !item.listOnly; }) : items;
      openItem(choice[Math.floor(Math.random() * choice.length)]);
    });

    return Promise.all([MKE.fetchJSON('/intake/intake.json'), MKE.fetchJSON('/tags.json')])
      .then(function (results) {
        items = results[0];
        tags = results[1];
        document.getElementById('intake-controls').hidden = false;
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
    quiet();
    var close = closeButton();
    close.addEventListener('click', function () { dialog.close(); });
    dialog.replaceChildren(close, el('div', { class: 'book-detail' }, [
      item.cover ? el('div', { class: 'book-detail-cover' }, [coverImage(item)]) : null,
      detail(item, tags)
    ]));
  }

  var LINKS = { book: 'Read more about the book', movie: 'More about the film', speech: 'Read it here' };

  function outLink(url, text) {
    return el('a', { href: safeLink(url), target: '_blank', rel: 'noopener', text: text });
  }

  /** 1949 -> "Published 1949". Old works have words instead: "Written about 500 BC". */
  function yearText(item) {
    if (typeof item.year !== 'number') return item.year || '';
    return ({ book: 'Published ', speech: 'Given in ' }[item.type] || 'Released ') + item.year;
  }

  /** Title, creator, year, a line about it, a note, a link out and tags. deck: see playBlock. */
  function detail(item, tags, deck) {
    var link = safeLink(item.link);
    var year = yearText(item);
    return el('div', { class: 'book-detail-text' }, [
      el('h2', { id: 'book-title', text: item.title }),
      el('p', { class: 'book-detail-by' }, [
        item.creator ? el('span', { text: item.creator }) : null,
        year ? el('span', { class: 'book-detail-year', text: year }) : null
      ]),
      item.song ? playBlock(item, deck) : null,
      item.about ? el('p', { class: 'book-detail-about', text: item.about }) : null,
      item.comment ? el('p', { class: 'book-detail-note', text: item.comment }) : null,
      item.song ? el('p', { class: 'book-detail-link' }, [
        'Listen on ', outLink(item.song.album, 'Apple Music'), ' or ', outLink(link, 'Spotify')
      ]) : link ? el('p', { class: 'book-detail-link' }, [outLink(link, LINKS[item.type])]) : null,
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
      quiet();
      card.replaceChildren(close, hooks.detail(item, deck));
      card.scrollTop = 0;
      card.hidden = false;
      stage.classList.add('is-holding');
      close.focus({ preventScroll: true });
      hooks.onOpen(item);
    }

    function hideCard() {
      quiet();
      card.hidden = true;
      stage.classList.remove('is-holding');
      hooks.onClose();
    }

    function withRoom(run) {
      if (loading) loading.then(run, function () { /* already on the list */ });
    }

    // The turntable, as playBlock uses it.
    var deck = {
      play: function (item) { return loading.then(function (room) { return room.play(item); }); },
      progress: function (part) { withRoom(function (room) { room.progress(part); }); },
      rest: function () { withRoom(function (room) { room.rest(); }); }
    };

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
    search: search,
    sortItems: sortItems,
    sections: sections,
    yearText: yearText
  };
});
