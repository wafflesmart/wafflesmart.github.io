# Proposal: rebuilding the MKE site with Fable

December 21, 2026. Claude (Opus 5.5) for Matthew. Nothing here is live or merged.

## Recommendation

Rebuild the site as **one quiet, photo-first notebook with three shelves: Essays, Research, and Captures & Intake.** Keep it a plain static site for now. Use Fable for the thinking (structure, design direction, essay outlines) and Opus or Sonnet for the long building runs. Ship three pieces first: a real About page, World by the Slice part 1 (1730 to 1780), and a bookshelf page.

Why this order: the About page sets the voice; World by the Slice proves the research pipeline from your exec build; the bookshelf is a photo project you can do from your phone.

## The shape of the new site

| Shelf | Holds | Each item is | Source |
|---|---|---|---|
| Essays | Self-portraits (ATLien, Hoosier, American, District Dweller), Comments (ATL hoops), Annotations (playlists, book quotes) | A page with a status: idea, draft, published | You write; Claude helps outline and edit |
| Research | World by the Slice (6 slices), Thinking Historically, China retaliation, Syllabi | A series page plus one page per part, with sources and a method note | Your exec research build produces the draft; you approve |
| Captures & Intake | Photos by trip, bookshelf, books, music, films, speeches | A grid with your note on each item | Your uploads, stripped and approved one by one |

One tag system runs across all three. Every page shows its status and date, so drafts can be public without pretending to be finished. That matches how you already work: "Under Construction" becomes a feature, not an apology.

**The research pipeline**, in plain words: the exec vault gathers and checks sources; a Claude thread writes a draft page into a branch of this repo; you read the Vercel preview on your phone; you say yes; it merges. The vault and wiki stay private unless you choose to show a "method" page later.

## Which model does what on long runs

Assign by kind of task, not by project. Cheaper models handle volume; stronger models handle judgment.

| Model | Give it | Examples on this site |
|---|---|---|
| **Fable 5.2** | Deliberation and judgment. Short, high-stakes calls | The rebuild plan, the site's identity, essay outlines and arguments, final read of an essay before you see it, design direction |
| **Opus 5.5** | Long autonomous build and research runs that must not drift | Building the new page templates, World by the Slice research drafts, rewriting the tag system, reviewing PRs before you see them |
| **Sonnet 5.5** | Steady, well-specified production work | Adding intake items in bulk, turning a finished outline into HTML, fixing dark mode colors, favicon and 404, writing alt text drafts |
| **Haiku 5.5** | Small checks and reminders | Link checks, "is the photo metadata stripped" checks, scheduled reminders, summarizing what changed overnight |

Rules for long runs (put these in the project instructions):
- Every long run starts with a written task list and ends with a short report: what changed, what is waiting on you.
- Work on a branch, open a draft PR, never merge or deploy without your OK.
- A run that hits a usage limit leaves a handoff note in the PR and schedules its own restart.
- A cheaper model's output is checked by a stronger one before it reaches you (Sonnet builds, Opus reviews).

## Tools that would make Claude better at striking websites

Ranked by fit with your rules (quiet, static, no paid services without OK).

| Tool | What it adds | Fit |
|---|---|---|
| [Frontend Design plugin](https://claude.com/marketplace/plugins/frontend-design) (Anthropic) | Makes Claude pick a deliberate visual direction (type, spacing, color) instead of generic layouts | **Best first add.** Free, works on a static site |
| Playwright (already in cloud sessions) | Claude screenshots pages on a phone-size screen and checks its own work | **Use on every visual change.** Nothing to install |
| [Vercel plugin](https://vercel.com/docs/agent-resources/vercel-plugin) | 40 skills: performance, deploys, previews, domains, security headers, a Vercel MCP server | Good if you keep the Vercel mirror. Most of it targets Next.js apps you don't need yet |
| [Blender MCP](https://blendermcp.org/) plus three.js | Export a small Blender model to glTF and show it on one page with three.js (a free library) | **Later, one page only.** A single quiet 3D piece, such as a bookshelf or an Atlanta skyline, fits; a 3D home page does not |
| Unreal Engine 5.9 | Rendered films and stills | Use it to make video or stills for the site, not to run on the site |
| Design skills already here (design critique, accessibility review) | A second look at layout and contrast before you see it | Use before each PR |

On Vercel: keep GitHub Pages as the live site and Vercel as the preview mirror for now. Move fully to Vercel only if a later step needs a build (for example, writing posts in Markdown that become pages automatically). That move needs your OK.

## Order of work

1. **Fable session (you):** agree the shape above, the identity line, and the first three pieces.
2. **Cleanup (Sonnet, then Opus review):** rebase and merge PR #28 and #30 with your OK; add favicon, 404, meta descriptions; fix dark mode greys.
3. **New templates (Opus):** essay page, series page, status labels, shared tags. Preview on Vercel.
4. **First three pieces:** About page (you write, Fable edits); World by the Slice 1730-1780 (exec build drafts, Opus turns it into a page); bookshelf page (your photos, approved one by one).
5. **Then:** one playlist annotation, one syllabus, ATLien outline.

## Sources

- [Vercel plugin README](https://raw.githubusercontent.com/vercel/vercel-plugin/main/README.md) and [docs](https://vercel.com/docs/agent-resources/vercel-plugin)
- [Frontend Design plugin](https://claude.com/marketplace/plugins/frontend-design)
- [Blender MCP](https://blendermcp.org/) and [Blender to three.js workflow tips (Codrops, Aug 2026)](https://tympanus.net/codrops/2026/08/24/blender-to-three-js-and-back-10-tips-for-a-better-workflow)
