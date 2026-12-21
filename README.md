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
- `photos/` - original photo files
- `css/style.css` - all the styling, including dark mode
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
