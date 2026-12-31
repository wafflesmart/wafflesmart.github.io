// With "closingPhotos": "daily" in data/site.json: each page's closing photo and the strip
// of small photos on the home page change every day.
// The page already carries its photos, so nothing is lost if this does not run.
(function () {
  var figure = document.querySelector('.closing-photo');
  var tiles = document.querySelectorAll('.home-strip a');
  if (!figure && !tiles.length) return;
  fetch('/data/closing-photos.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (photos) {
    if (!photos.length) return;
    var now = new Date();
    var day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);

    // Each day the strip takes the next few photos in the list, so none shows twice.
    if (photos.length >= tiles.length) {
      tiles.forEach(function (link, i) {
        var next = photos[(day * tiles.length + i) % photos.length];
        var small = link.querySelector('img');
        link.href = next.url;
        small.alt = next.alt || '';
        small.src = next.thumb;
      });
    }
    if (!figure) return;

    var page = 0;
    for (var i = 0; i < location.pathname.length; i++) page = (page * 31 + location.pathname.charCodeAt(i)) >>> 0;
    var photo = photos[(day + page) % photos.length];
    var img = figure.querySelector('img');
    var link = figure.querySelector('a');
    var caption = figure.querySelector('figcaption');
    if (!img || img.getAttribute('src') === photo.src) return;
    img.removeAttribute('srcset');
    img.width = photo.width;
    img.height = photo.height;
    img.alt = photo.alt || '';
    img.src = photo.src;
    if (link) link.href = photo.url;
    if (caption) caption.textContent = photo.caption || '';
  }).catch(function () {});
})();
