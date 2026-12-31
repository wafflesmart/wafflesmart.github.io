# MKE

Matthew's personal website, live at https://wafflesmart.github.io. It is a plain
static site: ordinary web pages with no framework and no build step to run the
site itself. GitHub Pages serves the files exactly as they are in this repo.

## What is where

- `index.html` - the home page
- `output/` - writing (list in `output/posts.json`, one folder per piece)
- `captures/` - photographs, grouped by trip (`captures/photos/photos.json`); `js/captures.js` and `css/captures.css` are its viewer and layout
- `intake/` - books, videos and other things taken in (`intake/intake.json`)
- `js/reading.js`, `js/shelf-room.mjs`, `js/shelf-plan.mjs`, `css/reading.css` - the Intake page: its list, its 3D shelves, and what stands where on them
- `vendor/three/` - three.js 0.184.0 (free, MIT license), the 3D library behind the shelves; loaded only on the Intake page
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
Once Cloudflare has the site's own address, also set `workers_dev` to `false` in `wrangler.jsonc`.

### Shared page parts

The sidebar and the shared part of each page's `<head>` (icon, color scheme, style
sheets, feed link, site name) are written into every page by `node scripts/build.mjs`.
They sit between marker comments:

```html
<!-- mke:head --> ... <!-- /mke:head -->
<!-- mke:sidebar --> ... <!-- /mke:sidebar -->
```

Do not edit inside the markers. To change the menu, edit `nav` in `data/site.json`
and run the build. The "Updated" date in the sidebar is the newest date in the data.
A menu item's `includes` lists other folders that belong to it (series, syllabi and tags sit
under Output). A page's own title, description and share tags stay outside the markers and are
edited by hand, except its address (canonical and `og:url`), which the build fills in. A new page anywhere in the site gets the markers on the next build.
A file containing `<!-- mke:template -->` is left alone. If a page's shared parts are
out of date, `check-site` says so.

### Home page and About

The build also writes the home page: one photo, the site description with its words
linked to the sections, then the newest item from Output, Research and Intake. Run it after any data change. In `data/site.json`:

- `home.photo` is the photo's `slug` in `data/index.json`; `home.photoAlt` describes it.
  Remove both to use the newest landscape photo.
- `home.links` lists words in the site description and the section each one opens.
- `underConstruction` lists what is still to come, at the foot of the home page. Remove an
  entry when it is ready.
- `research` says where research lives. To send readers to another site, add
  `"link": "https://..."` and `"linkText": "..."`. The home page and the Output page follow.

Intake shows something marked `reading` first, then the newest dated item, then the first
in the file. On the About page, spots waiting for Matthew's words are hidden from readers;
open `/about/?gaps` to see them.

### Captures page

The build writes this page too. Photos that share a `section` in `captures/photos/photos.json`
are one trip; the newest trip comes first, and its title and dates come from the photos. To name
a trip yourself, or to choose which place comes first, add it to `trips` in `data/site.json`:
`"11.25 | BER-PAR": { "title": "A week away", "places": ["Berlin", "Paris"] }`. Photos are never
cropped. `alt` in the catalog describes a photo for people who cannot see it.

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
- Published files are in `photos/thumbs/` (600px on the long edge) and `photos/display/` (2000px). They are re-encoded JPEGs. EXIF, GPS, camera, ICC, and XMP are removed. The script refuses to keep a file if any of that metadata is still present.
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
