// Output on a phone: the contents at the top work as tabs, and each list starts with its newest five.
// Without this script the contents are links down the page and everything shows.
(function () {
  var page = document.querySelector('.main.output');
  if (!page) return;
  var SHOW = 5;
  var tabs = Array.from(page.querySelectorAll('.output-head .contents a'));
  var groups = Array.from(page.querySelectorAll('.group'));
  var phone = matchMedia('(max-width: 47.99rem)');
  if (tabs.length < 2) return;

  function open(id) {
    if (!groups.some(function (group) { return group.id === id; })) id = groups[0].id;
    groups.forEach(function (group) { group.classList.toggle('is-open', group.id === id); });
    tabs.forEach(function (tab) {
      if (tab.hash === '#' + id) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
    });
  }

  groups.forEach(function (group) {
    var rows = Array.from(group.querySelectorAll('.row')).filter(function (row) { return !row.closest('.spoke'); });
    if (rows.length <= SHOW) return;
    rows.slice(SHOW).forEach(function (row) { row.classList.add('is-later'); });
    // A year with nothing left under it goes too, and so does the fold that is already there.
    group.querySelectorAll('.rows, .more').forEach(function (list) {
      if (list.closest('.spoke') || list.querySelector('.row:not(.is-later)')) return;
      list.classList.add('is-later');
      var year = list.previousElementSibling;
      if (year && year.classList.contains('row-year')) year.classList.add('is-later');
    });
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'show-all';
    more.textContent = 'Show all ' + rows.length;
    more.addEventListener('click', function () {
      var fold = group.querySelector('.more');
      if (fold) fold.open = true;
      group.classList.remove('is-short');
      var next = rows[SHOW].querySelector('a');
      if (next) next.focus({ preventScroll: true });
    });
    group.classList.add('is-short');
    group.insertBefore(more, group.querySelector('.spoke'));
  });

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function (event) {
      if (!phone.matches) return;
      event.preventDefault();
      history.replaceState(history.state, '', tab.hash);
      open(tab.hash.slice(1));
    });
  });

  function update() { page.classList.toggle('has-tabs', phone.matches); }
  phone.addEventListener('change', update);
  window.addEventListener('hashchange', function () { open(location.hash.slice(1)); });
  open(location.hash.slice(1));
  update();
  if (phone.matches && location.hash) scrollTo(0, 0);
})();
