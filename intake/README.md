# Adding New Intake Items

To add items to your Intake feed:

1. **Update intake.json** - Add an entry for your item:

## Books, Music, Movies (with cover images)

```json
{
  "type": "book",
  "title": "Book Title",
  "creator": "Author Name",
  "cover": "cover-image.jpg",
  "comment": "Your thoughts on this book..."
}
```

- `type`: One of `book`, `music`, `movie`
- `title`: The title
- `creator`: Author, artist, or director
- `cover`: Filename of cover image (upload to `/intake/covers/`)
- `comment`: Your notes/review (optional)

## Videos, Speeches (text-only cards)

```json
{
  "type": "video",
  "title": "Video Title",
  "creator": "Creator/Speaker",
  "comment": "Your thoughts..."
}
```

- `type`: One of `video`, `speech`
- `title`: The title
- `creator`: Source or speaker name
- `comment`: Your notes (optional)

## Status, shelf and quotes

- `status`: `reading`, `finished`, `reference` or `want`. Leave it out for a book that is on the shelf but not known to be read. In the list it shows under "Also on the shelf".
- `onShelf`: `true` for books in the bookshelf photos. Shown as "On the shelf".
- `guess`: `true` for a title read off a blurry spine. The page says so. Remove the line once Matthew confirms it.
- `spine` (optional): the colour of the spine on the 3D shelves, such as `"#1f3f74"`.
- `quotes` (optional): lines from the book, shown when its entry is opened.
- `creatorSort` (optional): the name to sort by, when it is not the last word of the first author's name ("García Márquez").

- `years` (optional): first and last year, such as `[1945, 1953]`, or the same year twice. Negative is BC.
- `yearsAre`: `covered` for the years a history book is about, `released` for the year a novel, record or film came out.
- `yearsNote`: why the years are unsure. Remove the line once Matthew confirms them.

After changing years, run `node scripts/build-slices.mjs`.

```json
"quotes": [
  { "text": "The line itself.", "where": "p. 42" }
]
```

An item without a cover is listed as plain text under the covers.
`/intake/#chip-war` opens one item directly.

## Cover Images

If you photographed the cover yourself, use the intake script instead (`npm --prefix scripts run intake:covers`). It strips metadata, resizes, and adds the entry here after you approve it. See `photo-intake/README.md`.

Otherwise upload cover images to `/intake/covers/` folder:
- Book covers and movie posters: portrait orientation, about 1000 pixels tall
- Album covers: square, about 900 pixels
