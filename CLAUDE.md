# Claude Code

## Adding photos

When Matthew points you at a local folder of photos:

1. Copy the new originals into `photo-intake/originals/`. Do not commit them.
2. Run `npm --prefix scripts install` once if needed, then `npm --prefix scripts run intake`.
3. Fill `location`, `section`, `caption`, and `tags` in each `photo-intake/drafts/<id>.json`. Use the matching file in `photo-intake/private/` to name the place. Never write coordinates into a draft, the catalog, a caption, or a commit.
4. Show Matthew the drafts and wait. Do not set `"status": "approved"` until he says so.
5. After he approves, set that status, run the intake command again, and commit only the stripped files in `photos/thumbs/`, `photos/display/`, and `photos/full/` plus the updated catalog and draft sidecars.

Never commit `photo-intake/originals/` or `photo-intake/private/`. Do not force-add them. Captions must not contain em dashes. Leave `caption` blank when "Place, Month Year" is enough.

Exception (Matthew, Dec 31 2026): photos he puts in "MKE Site Photo Uploads" on his Mac's Desktop are already approved for Captures. Skip steps 4 and 5's wait: leave out repeats, strip metadata, and publish them to the draft. Tell him if something in a photo looks like he may have missed it. Putting the site live still needs his OK.

## Bookshelf and book cover photos

Same steps, different folders. Use these when Matthew sends photos of his bookshelf or of a book cover he photographed.

- Bookshelf: copy originals into `photo-intake/bookshelf/originals/` and run `npm --prefix scripts run intake:bookshelf`. Drafts are in `photo-intake/bookshelf/drafts/`. Published copies go to `photos/bookshelf/`.
- Covers: copy originals into `photo-intake/covers/originals/` and run `npm --prefix scripts run intake:covers`. Fill `title` and `creator` in each draft. Published covers go to `intake/covers/` and get an entry in `intake/intake.json`.
- Same approval rule: show Matthew the drafts and wait. Do not set `"status": "approved"` until he says so.
- Run `npm --prefix scripts run check` before committing. It scans `photos/`, `photos/bookshelf/`, and `intake/covers/`.
- Photos are credited MKE, licensed CC BY-NC 4.0.
