# MKE

Matthew's personal website, live at https://wafflesmart.github.io. It is a plain
static site: ordinary web pages with no framework and no build step to run the
site itself. GitHub Pages serves the files exactly as they are in this repo.

## What is where

- `index.html` - the home page
- `output/` - writing (list in `output/posts.json`, one folder per piece)
- `captures/` - photographs, grouped by place (`captures/photos/photos.json`)
- `intake/` - books, videos and other things taken in (`intake/intake.json`)
- `tags/` and `tags.json` - the tags page and the tag names and colors
- `about/` - the about page
- `photos/` - published photo copies (thumbnails and display size, metadata removed)
- `data/`, `schemas/` - shared site settings, series list, and the rules each data file must follow
- `js/site.js`, `css/components.css` - shared page helpers and small shared styles
- `scripts/` - local helper scripts (photo intake, site check, build)
- `photo-intake/` - where new photos wait for approval (originals never get committed)
- `css/style.css` - the main styling, including dark mode
- `404.html` - the "Nothing here." page
- `favicon.svg`, `apple-touch-icon.png` - the site icon
- `robots.txt` - tells search engines they are welcome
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
node scripts/check-site.mjs   # data files, tags, links, images
node scripts/build.mjs        # rebuild data/index.json, feed.xml, sitemap.xml
node scripts/test-site.mjs
```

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
