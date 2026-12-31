/*
 * The photo viewer on the Captures pages: one photo at a time, as large as the window allows.
 * Swipe, arrow keys or the buttons move within the same trip. Each photo has its own address
 * (#file-00006-jpeg), and the browser's Back button closes the viewer. A photo opened from
 * another page of the site, such as home, closes back to that page.
 * Without this script the photos still show, and each one links to its large copy.
 * On the list of trips it only sends an older photo address, /captures/#file-00006-jpeg, to the
 * page of that photo's trip.
 */
(function () {
  'use strict';

  if (document.querySelector('.trip-list')) {
    forward(decodeURIComponent(location.hash.slice(1)));
    return;
  }

  function forward(id) {
    if (!id) return;
    window.MKE.loadAll().then(function (entries) {
      var photo = entries.filter(function (e) { return e.type === 'capture' && e.slug === id; })[0];
      if (photo && photo.url.indexOf('#') > 0) location.replace(photo.url);
    });
  }

  var el = window.MKE.el;
  if (!window.HTMLDialogElement) return;

  var info = el('p', { class: 'viewer-caption' });
  var count = el('p', { class: 'viewer-count' });
  var previous = el('button', { type: 'button', text: 'Previous' });
  var next = el('button', { type: 'button', text: 'Next' });
  var close = el('button', { type: 'button', text: 'Close' });
  var track = el('div', { class: 'viewer-track', tabindex: '-1' });
  var viewer = el('dialog', { class: 'viewer', 'aria-label': 'Photo viewer', tabindex: '-1' }, [
    track,
    el('div', { class: 'viewer-bar' }, [
      el('div', { 'aria-live': 'polite' }, [info, count]),
      el('div', { class: 'viewer-buttons' }, [previous, next, close])
    ])
  ]);
  document.body.appendChild(viewer);

  var trip = null;   // the section whose photos are in the track
  var links = [];    // that trip's photo links, in page order
  var index = 0;
  var trackWidth = 0;
  var sharpenTimer = 0;

  var origin = photoFromAddress() ? pageBefore() : ''; // the page whose link opened a photo here

  /** The page of this site that a visitor came from, or ''. Not Captures, which only passes photo addresses on. */
  function pageBefore() {
    if (!document.referrer) return '';
    var from = new URL(document.referrer);
    var skip = from.origin !== location.origin || from.pathname === location.pathname || /^\/captures\/(index\.html)?$/.test(from.pathname);
    return skip ? '' : from.href;
  }

  function photoFromAddress() {
    var id = decodeURIComponent(location.hash.slice(1));
    var node = id ? document.getElementById(id) : null;
    return node && node.matches('.trip-photos a') ? node : null;
  }

  function slide(link) {
    var small = link.querySelector('img');
    var width = Number(small.getAttribute('width'));
    var height = Number(small.getAttribute('height'));
    var large = el('img', {
      alt: small.alt,
      width: width,
      height: height,
      style: '--ratio: ' + width / height + '; --own-width: ' + (Number(link.dataset.fullWidth) || width) + 'px'
    });
    return el('div', { class: 'viewer-slide' }, large);
  }

  function load(i) {
    var link = links[i];
    if (!link) return;
    var large = track.children[i].firstChild;
    if (large.getAttribute('src')) return;
    var small = link.querySelector('img');
    if (small.currentSrc) large.style.backgroundImage = 'url("' + small.currentSrc + '")';
    large.src = link.href;
  }

  /** Once a photo has stayed on screen a moment, swaps in the full-quality file. */
  function sharpen(i) {
    clearTimeout(sharpenTimer);
    var link = links[i];
    var large = track.children[i].firstChild;
    // Only one full-size photo at a time: a phone can run out of memory holding several.
    track.querySelectorAll('[data-full]').forEach(function (other) {
      if (other === large) return;
      delete other.dataset.full;
      other.src = links[[].indexOf.call(track.children, other.parentNode)].href;
    });
    var saving = navigator.connection && navigator.connection.saveData;
    if (!link.dataset.full || large.dataset.full || saving) return;
    sharpenTimer = setTimeout(function () {
      var full = new Image();
      full.src = link.dataset.full;
      full.decode().then(function () {
        if (i !== index || !viewer.open) return;
        large.dataset.full = 'true';
        large.src = full.src;
      }, function () {}); // the copy already on screen stays
    }, 400);
  }

  function show(i) {
    index = i;
    [i, i + 1, i - 1].forEach(load);
    sharpen(i);
    Array.prototype.forEach.call(track.children, function (node, n) {
      node.setAttribute('aria-hidden', String(n !== i));
    });
    info.textContent = links[i].dataset.caption;
    count.textContent = (i + 1) + ' of ' + links.length;
    previous.disabled = i === 0;
    next.disabled = i === links.length - 1;
    var address = '#' + links[i].id;
    if (location.hash !== address) history.replaceState(history.state, '', address);
  }

  function align() {
    trackWidth = track.clientWidth;
    track.scrollLeft = index * trackWidth;
  }

  function go(i) {
    if (i < 0 || i >= links.length) return;
    show(i);
    align();
  }

  function open(link) {
    var section = link.closest('.trip');
    if (section !== trip) {
      trip = section;
      links = Array.prototype.slice.call(section.querySelectorAll('.trip-photos a'));
      track.replaceChildren.apply(track, links.map(slide));
    }
    if (!viewer.open) {
      viewer.showModal();
      viewer.focus();
      document.documentElement.classList.add('viewer-open');
    }
    go(links.indexOf(link));
  }

  /** Puts the page back at the photo that was last on screen. */
  function hide() {
    if (!viewer.open) return;
    clearTimeout(sharpenTimer);
    var link = links[index];
    document.documentElement.classList.remove('viewer-open');
    viewer.close();
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'nearest' });
    // Safari is still finishing the step back here. Switching this on too early makes it
    // return to the photo that was first opened, instead of the last one on screen.
    setTimeout(function () {
      if (viewer.open) return;
      // Some apps that show the site inside a frame ignore the step back.
      if (photoFromAddress()) history.replaceState(null, '', location.pathname + location.search);
      history.scrollRestoration = 'auto';
    }, 600);
  }

  function leave() {
    var opened = history.state && history.state.viewer;
    if (origin && !opened) {
      // Back keeps the visitor's place on that page. A photo opened in a new tab has no page to go back to.
      if (history.length > 1) history.back();
      else location.replace(origin);
      return;
    }
    hide(); // first, so closing never waits on the browser's history
    if (opened) history.back();
    else history.replaceState(null, '', location.pathname + location.search);
  }

  /** The address decides: a photo's address opens it, anything else closes the viewer. */
  function sync() {
    var link = photoFromAddress();
    if (link) open(link);
    else {
      origin = ''; // the visitor is on this page now, so later photos close to it
      hide();
    }
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest('.trip-photos a');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.scrollRestoration = 'manual';
    history.pushState({ viewer: true }, '', '#' + link.id);
    open(link);
  });

  previous.addEventListener('click', function () { go(index - 1); });
  next.addEventListener('click', function () { go(index + 1); });
  close.addEventListener('click', leave);
  viewer.addEventListener('cancel', function (event) { // Escape
    event.preventDefault();
    leave();
  });
  document.addEventListener('keydown', function (event) {
    if (!viewer.open || event.metaKey || event.ctrlKey || event.altKey) return;
    var step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    go(index + step);
  });
  track.addEventListener('click', function (event) {
    if (event.target.tagName !== 'IMG') leave();
  });
  track.addEventListener('scroll', function () {
    // Turning the phone also scrolls the track; the resize handler puts that right.
    if (!viewer.open || track.clientWidth !== trackWidth) return;
    var i = Math.round(track.scrollLeft / trackWidth);
    if (i !== index && links[i]) show(i);
  });
  window.addEventListener('resize', function () { if (viewer.open) align(); });
  window.addEventListener('popstate', sync);
  sync();
})();
