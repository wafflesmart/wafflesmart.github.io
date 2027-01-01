# MKE

Matthew's personal website, live at https://mattheweitel.com. It is a plain
static site: ordinary web pages with no framework and no build step to run the
site itself. The web host serves the files exactly as they are in this repo.

## What is where

- `index.html` - the home page
- `output/` - the Output page. Pieces hosted here would be listed in `output/posts.json`, one folder per piece; there are none now
- `data/elsewhere.json` - pieces published on other sites, coverage, citations and talks, listed on the Output page
- `projects/` - the Projects page (list in `data/projects.json`)
- `captures/` - photographs, grouped by trip (`captures/photos/photos.json`); `js/captures.js` and `css/captures.css` are its viewer and layout
- `intake/` - the Input page: books, music, films, and speeches (`intake/intake.json`), grouped by type and sorted by title, author, or genre
- `js/reading.js`, `js/shelf-room.mjs`, `js/shelf-plan.mjs`, `css/reading.css` - the Intake page: its list, its 3D shelves, and what stands where on them
- `vendor/three/` - three.js 0.184.0 (free, MIT license), the 3D library behind the shelves; loaded only on the Intake page
- `vendor/bricolage-grotesque/` - the typeface (free, SIL Open Font License), served from this site
- `tags/` and `tags.json` - the tags page (everything with a tag, any type; `/tags/?tag=berlin` for one tag) and the tag names and colors
- `about/` - the about page
- `photos/` - published photo copies (thumbnails and display size, metadata removed); bookshelf photos in `photos/bookshelf/`
- `data/`, `schemas/` - shared site settings, series list, and the rules each data file must follow
- `js/site.js`, `css/components.css` - shared page helpers and small shared styles
- `scripts/` - local helper scripts (photo intake, site check, build)
- `.github/workflows/check.yml` - runs the checks on GitHub
- `photo-intake/` - where new photos wait for approval (originals never get committed)
- `css/style.css` - the main styling, including dark mode
- `404.html` - the "Nothing here." page
- `favicon.svg`, `apple-touch-icon.png` - the site icon
- `robots.txt` - tells search engines they are welcome (written by the build)
- `wrangler.jsonc`, `.assetsignore`, `_headers` - settings for Cloudflare (see Hosting)
- `docs/` - planning notes

## Preview on your computer

1. Open a terminal in this folder.
2. Run `python3 -m http.server 8000`
3. Open http://localhost:8000 in a browser.
4. Press Ctrl+C in the terminal to stop.

Opening the HTML files by double-clicking will not work properly, because the
pages load their data files from the site root.

## Checks before a commit

```bash
node scripts/build.mjs          # rebuild data/index.json, feed.xml, sitemap.xml, robots.txt, and the shared page parts
node scripts/check-site.mjs     # data files, tags, links, images, shared page parts up to date
node scripts/test-site.mjs      # tests for the scripts and js/site.js
npm --prefix scripts test       # photo intake tests (needs npm --prefix scripts install once)
npm --prefix scripts run check  # no GPS or camera metadata in published images
```

GitHub runs the same checks on every pull request and push
(`.github/workflows/check.yml`). It only checks; it does not publish anything.

## Hosting

The same files work on GitHub Pages, Vercel, and Cloudflare. Nothing has to be built first.

- `wrangler.jsonc` - tells Cloudflare to publish this folder as plain files. Its `name` must match the project name in Cloudflare.
- `.assetsignore` - what Cloudflare leaves out: tools, notes, and settings. A new top-level folder is published unless it is listed here.
- `_headers` - how long phones keep photos, and a line that keeps the free test address out of search.

To try it as Cloudflare would serve it: `npx wrangler dev`.

**Changing the site's address:** edit `baseUrl` in `data/site.json`, then run
`node scripts/build.mjs`. That updates the canonical and share links on every page, the feed,
the sitemap, and `robots.txt`. Links between pages carry no address, so they work anywhere.
The free test address is off (`workers_dev` is `false` in `wrangler.jsonc`). Custom domains are added in the
Cloudflare dashboard, not in this file.

### Shared page parts

The bar on top and the shared part of each page's `<head>` (icon, color scheme, style
sheets, feed link, site name) are written into every page by `node scripts/build.mjs`.
They sit between marker comments:

```html
<!-- mke:head --> ... <!-- /mke:head -->
<!-- mke:bar --> ... <!-- /mke:bar -->
```

Do not edit inside the markers. To change the menu, edit `nav` in `data/site.json`
and run the build. The home page has no bar: its contents list is the menu.
The site's name comes from `title` in `data/site.json`, also at the end of every page title.
A menu item's `includes` lists other folders that belong to it (series, syllabi and annotations sit
under Output, tags under Input). A page's own title, description and share tags stay outside the markers and are
edited by hand, except its address (canonical and `og:url`), which the build fills in. A new page anywhere in the site gets the markers on the next build.
A file containing `<!-- mke:template -->` is left alone. If a page's shared parts are
out of date, `check-site` says so.

### Home page and About

The build also writes the home page: a tall photo, the name (a link to About), the contents
list, and a strip of small photos. It all fits one screen. Run it after any data change. In `data/site.json`:

- `home.photo` and `home.closingPhoto` are photo slugs from `data/index.json`. The strip on the home
  page starts from `closingPhoto` and, with `"closingPhotos": "daily"`, shows different photos each day. Their
  descriptions come from `alt` in the photo catalog.
- `nav` gives the rows; `text` is the line under a name. Without it, Captures says where its photos are from. The numbers are counted from the data.
- `home.phoneCrop` is the part of the tall photo a phone shows ("50% 88%" is near the bottom). Change it with the photo.
- `photoCredit` is the name in "Photographs by ...".

### Output page

Pieces on this site come from `output/posts.json`. Everything published elsewhere is a line in
`data/elsewhere.json`: `kind` is `writing`, `mention`, `citation` or `talk`, `date` can be a year,
a month or a day, and a line without a `url` shows as plain text. The newest eight pieces
show and the rest fold away; mentions and citations all show. A mention without a `url` says "Subscribers only". The newest piece is
marked "Most recent". On a phone the groups are tabs that start with the newest five (`js/output.js`).
In `data/site.json`, `newsletter` is the note above the pieces; set `"show": true` when its first post is up.

The Personal group is for series, courses, and playlist notes. While `data/series.json`,
`data/syllabi.json` and `data/annotations.json` are empty lists, the group is hidden and
those pages do not exist. Put entries in a file and run the build: it makes the pages from
`templates/pages/` and lists them under Personal. Empty the file again and the build removes them.
Personal is never part of the count on the home page. This repo can be read by anyone, so an
unfinished piece stays out of it until it is approved, not only out of the pages.

### Projects page

The list is `data/projects.json`. Each project needs a `slug`, `title`, `text` (one sentence), `url`
(`/name/` for a page on this site, or a full `https` address), `kind` and `show`. It can also have a
`status`, an `essay` (`title`, `outlet` and `url`) and a `credit` line. Only projects with `"show": true`
appear. With none, the row on the home page and the item in the bar disappear too. The file is public,
so leave out anything that is not. If a project's page is not in the site yet, `check-site` says so in
a note and still passes, but the link will not work until the page is there.

### Draft or unverified research

`"status": "draft-unverified"` puts the tag "Draft, unverified" after a title. It works in
`data/projects.json`, `data/elsewhere.json` and `output/posts.json`. The wording is in `STATUS_LABELS`
in `js/site.js`, and the look is `.status` in `css/components.css`.

Put this at the top of the research page itself, right under its title:

```html
<p class="status-banner"><span class="status">Draft, unverified</span> The figures and findings on this page have not been checked and may change.</p>
```

It needs `css/style.css` (for the colours) and `css/components.css`. A page that does not use them can
copy the `.status` and `.status-banner` rules and put its own text colour in place of `var(--ink)`.

### Captures page

The build writes this page too. While there is one trip, it shows all the photos. From the second
trip on, it shows one card per trip, and the build writes each trip its own page at
`captures/<name>/index.html`. Commit those folders; do not edit them. If a trip goes away, the
build removes its page. The name is the end of the section, so `03.26 | TYO` is `/captures/tyo/`.
If a later trip has the same code, it gets its year, as in `/captures/tyo-2027/`. Renaming a
section changes its address.

Photos that share a `section` in `captures/photos/photos.json`
are one trip; the newest trip comes first, and its title and dates come from the photos. To name
a trip yourself, or to choose which place comes first, add it to `trips` in `data/site.json`:
`"11.25 | BER-PAR": { "title": "A week away", "places": ["Berlin", "Paris"] }`. A trip's card shows
its first landscape photo; `"cover": "file-00006-jpeg"` picks another. Only the photo on the card is cropped. `alt` in the catalog describes a photo for people who cannot see it.

## Adding photos

Originals stay on your machine. The site only receives a thumbnail and a web-sized JPEG, both with metadata removed.

1. Drop new photos, metadata included, into `photo-intake/originals/`. That folder is gitignored and is not deployed to GitHub Pages.
2. Run `npm --prefix scripts install` once, then `npm --prefix scripts run intake`. The script reads the date, camera, and GPS, suggests a place and a series, and writes a draft sidecar in `photo-intake/drafts/`. Coordinates stay in `photo-intake/private/`, which is gitignored.
3. Edit the sidecar (an assistant can do this). Set the place, series, caption, and tags, then set `"status": "approved"` and run the intake command again. Approved photos are resized, stripped, and added to Captures. Drafts stay off the site.

Bookshelf photos and book covers you photograph use the same steps with `npm --prefix scripts run intake:bookshelf` or `intake:covers`. See `photo-intake/README.md`.

The viewer shows `Place, Month Year` from the location and date. Leave `caption` blank unless you want a few extra words. More detail is in `photo-intake/README.md`.

```bash
npm --prefix scripts test    # sample images that include GPS
npm --prefix scripts run check
```

## Originals

Camera files used to be served from `/photos/` at full size. They are not served anymore.

- Keep originals in `photo-intake/originals/`. The folder is gitignored. Nothing in the HTML or the catalog points at it.
- GPS, altitude, and the raw EXIF live only in `photo-intake/private/`, also gitignored. Draft sidecars and `captures/photos/photos.json` are checked so a coordinate field or a coordinate pair cannot be written there.
- Published files are in `photos/thumbs/` (600px on the long edge) and `photos/display/` (2000px). They are re-encoded JPEGs. EXIF, GPS, camera, ICC, and XMP are removed. Captures also get a copy in `photos/full/` at the original's size and quality, with the metadata removed and only the color profile kept; the viewer opens that one. The script refuses to keep a file if any of that metadata is still present.
- The copies that were already in this repository remain in git history from before this change. Check a file out into `photo-intake/originals/` if you want it on disk again, and do not commit that folder. Rewriting history is a separate step; this change stops those files from being deployed going forward.

Payload of the files that were in `/photos/` when this change was made (they had already been resized to 2000px):

| | Files | Bytes |
| --- | ---: | ---: |
| Before, 2000px JPEGs in `/photos/` | 11 | 3,440,279 (3.4 MB) |
| After, thumbnails and display copies | 22 | 3,168,392 (3.2 MB) |
| Captures grid before (the 10 catalog photos) | 10 | 2,970,295 (3.0 MB) |
| Captures grid after (those 10 thumbnails) | 10 | 257,368 (257 KB) |
| Captures viewer, all 10 display copies | 10 | 2,485,162 (2.5 MB) |

The grid is about 9% of the previous catalog payload. Opening one photo loads a single display JPEG instead of the whole set.
