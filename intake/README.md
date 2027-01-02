# Adding New Intake Items

To add items to your Intake feed:

1. **Update intake.json** - Add an entry for your item:

```json
{
  "type": "book",
  "title": "Book Title",
  "creator": "Author Name",
  "cover": "cover-image.jpg",
  "year": 1985,
  "about": "One short sentence that says what it is.",
  "link": "https://books.google.com/books?id=...",
  "comment": "Your thoughts on this book...",
  "tags": ["fiction"],
  "spine": "#1f3f74"
}
```

- `type`: One of `book`, `music`, `movie`, `speech`. The list groups by it: Books, Music, Films, and Speeches.
- `title`: The title
- `creator`: Author, artist, director, or speaker
- `cover` (optional): Filename of the cover image (upload to `/intake/covers/`)
- `year`: When it was published, released, or given. Old works have words instead: `"Written about 1606"`
- `about`: One short sentence, for books, films, and speeches
- `link`: A page with more about it. Books lead to Google Books, albums to Spotify, beside the Apple Music link in `song`
- `song` (albums): The first song, `{ "title", "id", "preview", "album" }`, which "Play" puts on the turntable. Skips short intros and skits. Look it up at `https://itunes.apple.com/lookup?entity=song&id=<album number>`: `trackId` is the id, `previewUrl` the preview, and `collectionViewUrl` the album. Apple asks for the line "courtesy of iTunes" and that link beside the sample
- `comment` (optional): Your notes
- `tags`: Keys from `tags.json`. The first one is the genre that "Sort by Genre" uses.
- `spine` (optional): The colour of the spine on the 3D shelves
- `listOnly` (optional): `true` for something read, heard, or seen but not owned. It is in the list, and not on the 3D shelves, which hold only what is owned

Two more, only when needed:

- `creatorSort`: the name to sort by, when it is not the last word of the first creator's name ("García Márquez").
- `slug`: its own address, when two items share a title.

There is no reading status. An item without a cover is listed as plain text under the covers.
`/intake/#chip-war` opens one item directly.

## Cover Images

If you photographed the cover yourself, use the intake script instead (`npm --prefix scripts run intake:covers`). It strips metadata, resizes, and adds the entry here after you approve it. See `photo-intake/README.md`.

Otherwise upload cover images to `/intake/covers/` folder:
- Book covers and movie posters: portrait orientation, about 1000 pixels tall
- Album covers: square, about 900 pixels
