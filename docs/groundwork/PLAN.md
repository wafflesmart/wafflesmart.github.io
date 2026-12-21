# Groundwork plan (overnight, Dec 21 2026)

Direction-neutral plumbing that every option in `docs/fable/02-REBUILD-PROPOSAL.md` needs.
Nothing here picks the site's identity, home page, or section names. Those live in one
config file (`data/site.json`) so the Fable decision becomes a small edit.

Rules: plain static site on GitHub Pages, no framework, no paid service, quiet design,
no AI imagery, photo metadata stripped. Node scripts are local helpers only (zero or
free npm deps in `scripts/`); their output is committed, GitHub Pages serves plain files.

## Content model (shared by everything)

Every item on the site is an **entry**. Common fields:

| field | required | notes |
|---|---|---|
| `slug` | yes (writing) | URL-safe id, unique within its type |
| `type` | yes | `essay`, `research`, `comment`, `annotation`, `syllabus`, `capture`, `intake` |
| `title` | yes | |
| `date` | yes | ISO: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Display format is done in JS |
| `updated` | no | ISO date |
| `status` | yes | `idea`, `draft`, `in-progress`, `published` (intake keeps its own: `finished`, `reading`, `want`) |
| `summary` | no | one or two sentences; used for meta description and lists |
| `tags` | no | keys from `tags.json` |
| `series` | no | key from `data/series.json` (e.g. `world-by-the-slice`) |
| `part` | no | number within the series |

Existing files keep their paths: `output/posts.json` (writing), `captures/photos/photos.json`,
`intake/intake.json`, `tags.json`. New: `data/site.json`, `data/series.json`,
`schemas/*.schema.json`, and a generated `data/index.json` that merges everything for the
tags page, feeds, and search.

## Pieces

1. Photo pipeline: PR #28 rebased onto current main (stripped thumbs + display copies,
   intake script, `npm --prefix scripts run check`), extended for bookshelf photos.
2. Content model: schemas, migration of existing JSON, `scripts/check-site.mjs` validator,
   `js/site.js` shared loader and render helpers, `scripts/build.mjs` that writes
   `data/index.json`, `feed.xml`, `sitemap.xml`, and stamps the shared sidebar/head into pages.
3. Basics: `404.html`, typographic favicon, meta descriptions and Open Graph, dark mode fixes,
   `robots.txt`, auto "Updated" date.
4. Templates: essay page, series index, series part, syllabus, playlist annotation, plus
   `scripts/new.mjs` to scaffold one; status labels and a quiet draft notice.
5. Tags across all content types on the tags page.
6. CI: a free GitHub Actions check that runs the validator and photo check on PRs.

## What exists now (Dec 21 2026)

- **Photos.** Captures are served only as `photos/thumbs/` and `photos/display/` copies.
  The catalog's `file` is the original's name and is never served. Bookshelf photos use the
  same format in `photos/bookshelf/bookshelf.json` (empty until the first approved photo) and
  become `bookshelf` entries that link to their display copy. Drafts are never shown.
- **Content model.** `js/site.js` (`window.MKE`) turns every data file into one entry list:
  `type, kind, slug, title, date, url, tags, status, summary, thumb, display, width, height,
  series, part`. `data/index.json` is the same list, written by the build.
- **Shared page parts.** `scripts/build.mjs` writes the head block and sidebar into every
  page between `mke:head` and `mke:sidebar` markers (code in `scripts/lib/chrome.mjs`). The
  menu comes from `data/site.json` `nav`; the "Updated" date is the newest data date, so the
  build gives the same output every time. Pages marked `<!-- mke:template -->` are skipped.
- **Checks.** `check-site` validates data against `schemas/`, tags, series, page folders,
  photo copies, internal links, and that every page's shared parts are current.
  `test-site` has tests for all of it. `.github/workflows/check.yml` runs everything on
  pull requests and pushes, Node 22, no deploy.
- **Tags.** `/tags/` lists every tag with writing, research, series, photos, bookshelf and
  intake grouped by type (labels from `data/site.json` `types`). `/tags/?tag=<key>` shows one.
- **Pages.** Output list, home page and `output/post.html` use the shared status labels;
  `post.html` sets its title, description and share tags from the post's data.

Still to do: page templates and `scripts/new.mjs` (piece 4, in progress elsewhere), a page
that shows bookshelf photos, and the site description in `data/site.json` (placeholder).
