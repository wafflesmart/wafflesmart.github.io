# MKE site: context for a Fable deliberation session

Written December 21, 2026, by Claude (Opus 5.5) for Matthew, to hand to a Fable session.
Read this first, then `02-REBUILD-PROPOSAL.md`, then `03-PROJECT-INSTRUCTIONS-DRAFT.md`.

## What this session is for

Matthew wants to sit down with Fable and decide how to rebuild his personal site into one place that holds three kinds of work:

1. **Personal essays and self-portraits** (who he is, where he is from, what he loves).
2. **Research projects** run the way his "exec" research build already runs: agent-assisted, sourced, drafted in stages.
3. **Photos and "intake"** (books, music, films, speeches), with his own notes on why each matters.

The goal of the session is a plan and a first build order, not code. Nothing goes live without his OK.

## Who Matthew is (as far as it matters here)

- Policy professional in Washington, DC. Writes on tech policy, chip export controls, European defense. Roots in Atlanta ("ATLien") and Indiana ("Hoosier").
- Not a developer. He started this site by vibe coding by hand in January 2026 and has been getting much better at running AI agents since (see "His other builds" below).
- Wants replies in plain words, short, readable on an iPhone, recommendation first.

## His standing rules for the site

- **He approves everything before it goes live.** No push to main, merge or deploy without his explicit OK.
- **Photos:** strip all metadata and GPS. Each personal photo is approved one by one. Credit is "MKE". License is **CC BY-NC 4.0** (decided December 15, 2026). Run `npm --prefix scripts run check` before any photo commit (that script lives in PR #28, not yet merged).
- **Design:** quiet and photo-first. No flashy effects, no AI-generated imagery. A subtle scroll effect is allowed to be tried on one preview page only.
- **Stack:** plain static site. No framework, no paid service, without his OK.
- **Genealogy stays separate.** The family history project is not part of this site.

## The site today

- Repo: `wafflesmart/wafflesmart.github.io` (the old name `terminus.github.io` redirects to it; same repo).
- Live at `wafflesmart.github.io` via GitHub Pages from `main`. Vercel mirror at `v0terminus.vercel.app` builds previews for PR branches.
- Plain HTML, CSS and a little JavaScript. No build step. Styled after macwright.com: fixed 180px sidebar, system fonts, black on white, dark mode.
- Branded "MKE". Sections and their data files:

| Section | What it is | Data | State |
|---|---|---|---|
| Output | Essays and drafts | `output/posts.json` + one folder per post | 3 posts, all drafts |
| Captures | Photos | `captures/photos/photos.json` | 10 photos, one trip (Berlin to Paris, Nov 2025) |
| Intake | Books, music, films, speeches | `intake/intake.json` | 8 items on main; 80 more books waiting in PR #30 |
| Tags | Filter across everything | `tags.json` | 8 tags (history, cold war, culture, Berlin, Paris, religion, politics, music) |
| About | About him | `about/index.html` | One line: "Just messing around here (for now.)" |

Known gaps: no favicon, no 404 page, no meta descriptions, some hard-coded grey colors ignore dark mode, empty README, a hand-typed "Updated Feb 2026" date in the sidebar.

## How it got here

| When | What happened |
|---|---|
| Jan 25, 2026 | "Building Terminus" session: first static site, then a rebuild in the macwright style (PRs #1 to #11) |
| Jan to Feb 2026 | Photos page, Thinking Historically 01 essay with a mind map, Under Construction posts, JSON-driven sections, tags, dark mode (PRs #12 to #26). A long hand-written prompt (`claude_code_prompt.md`) drove tasks 1 to 8 |
| Dec 15, 2026 | PR #29 merged at his request: removed 35 unused photos, resized 11 to 2000px, deleted template pages and a duplicate post list |
| Open | PR #28: serves stripped 2000px copies and thumbnails, adds a photo intake script and CLAUDE.md. Overlaps #29, so it needs a rebase before merge |
| Open | PR #27: an earlier CLAUDE.md. Likely superseded by #28 |
| Open | PR #30: adds 80 Goodreads books to Intake (covers cropped from his screenshots). Rule: leave out YA and childhood fiction except Ender's Game and Halo |

## The ideas waiting to be built

These come from his two "Under Construction" posts (January 25 and January 30 to 31, 2026), his "Thinking Historically 01" notes, and what he said on December 21, 2026.

**Self-portraits** (personal essays, each with a subtitle he already chose):
- **ATLien**: *Ethos, Logos, Pathos, Migos.* A history of Atlanta rap and how influential it has been. Ties to a note in Thinking Historically: "Atlanta as an allegory for America overcoming its past," a possible essay called "Oh Atlanta". Also "A History of ATL Hoops" under Comments.
- **Hoosier**: *Check it Out.*
- **American**: *What This World Needs Is…* An essay on Southern politicians and "yellow dog" Democrats, and the appeal of Southern social liberals (Jimmy Carter as a case study, per Thinking Historically).
- **District Dweller (2022 to 2025)**: *Fractal, Faith, & Fortune.* His DC years.

**The World by the Slice**: a research series cutting world history into 50-year slices: 1730-1780, 1780-1830, 1830-1880, 1880-1930, 1930-1980, 1980-2030. He calls it super interesting and never got it off the ground. It is the best fit for his agent research method.

**Thinking Historically**: the 1960s to 80s notes (domestic unrest, Vietnam, the rise of China, Cold War elites, songs like Gimme Shelter and Fortunate Son). Already has a mind map.

**China retaliation research**: a working research idea he wants hosted. It is not in the repo yet; ask him where the notes live (likely his exec research vault).

**Syllabi**: imagined college courses. He finds syllabi fascinating. Each could be a page: course title, weekly readings, questions.

**Annotations**:
- **Playlists**: go through his Spotify playlists and explain why he made each and how the songs link together.
- **Book quotes**.

**Comments**: short pieces, starting with the ATL hoops history.

**Characters**: "6FB" (meaning not recorded; ask him).

**Eitelytics**: a name from his list. There is a public repo `wafflesmart/eitelytics` (last touched January 2026), likely the fantasy football data project.

**Captures**: host his photos in a better way. Photo-first, quiet.

**Bookshelf / reading page**: he wants to photograph his own bookshelf and use it on the Intake or a reading page. Decided so far: start static; "Gloss" (a reading tool) maybe later. Bookshelf photos follow the photo rules above.

**Tagging and About**: the tag system needs to span essays, research, photos and intake. The About page needs a real rewrite.

## His other builds (for showing how he works now)

- **Exec research build ("A Research Desk of One")**: private repo `wafflesmart/eitel-ra-build`. An Obsidian vault with a wiki of people, organizations and sources, a board of decisions, a push queue, proposed evidence and argument candidates. Runs scheduled cloud tasks (a weekday morning board summary), uses Grok as an X reader that drops files into `wafflesmart/grok-drop`, and ChatGPT ("Dot") as a backup reader. A public showcase page exists as a Claude artifact. This is the model for how research on the site should be produced.
- **Agent systems review, December 2026** (Claude Doc): his own review of Claude, Grok, ChatGPT, Antigravity and local models. Verdict: Claude is the hub.
- **Wiki build**: "Running the Wiki Build Autonomously in Claude Code" (Claude Doc). Long autonomous runs with checkpoints.
- **Weekly Tutorial**: a study artifact with a scheduled Sunday task that picks a topic and writes sessions.
- **Genealogy**: Eitel-Cammack family history project. **Kept separate from this site.**
- **Blender and Unreal**: in a local session he connected Blender to Claude Code, and plans to connect Unreal Engine 5.9 next. The local plan is to finish a Blender film, then build a "brain" in Unreal from about 200 wiki pages.
- **Resume pattern**: he sets scheduled tasks that restart work after his usage limit resets ("when my usage runs out, resume this by yourself").

He has not decided how much of his back-end process (wiki, vault, drafts) to show publicly. For now: share drafts and methods with friends, family and other AI researchers as he chooses.

## Questions to settle with Fable

1. What is the site's one-line identity, and what goes on the home page?
2. How do essays, research series and photos share one structure (sections, tags, series)?
3. How does a research project move from his exec vault to a public page (draft, review, publish)? What stays private?
4. Which first three pieces ship? (Suggestion in the proposal.)
5. Stay plain static on GitHub Pages, or move to Vercel with a small build step? (Needs his OK either way.)
6. Is there a place for one quiet 3D piece from Blender, and where?
7. Which PRs merge first: #28, #30, or rebuild from scratch?

## Where to look

- Repo: https://github.com/wafflesmart/wafflesmart.github.io
- Under Construction source: `output/posts/under-construction.md`, `output/posts/Under Construction 02.md`
- Thinking Historically: `output/posts/thinking-historically-01.md`
- Old build prompt: `claude_code_prompt.md`
- Not checked: the Vercel mirror `v0terminus.vercel.app` (this session's network could not reach it). If it holds newer drafts, read them too.
