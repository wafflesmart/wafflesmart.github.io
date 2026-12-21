# Draft project instructions and goal for the MKE Website project

Paste this into the project's settings if you agree. Claude cannot change project settings itself.

## Goal

Build MKE (wafflesmart.github.io) into a quiet, photo-first personal site with three shelves: Essays (self-portraits, comments, annotations), Research (World by the Slice, Thinking Historically, China retaliation, syllabi), and Captures & Intake (photos, bookshelf, books, music). Research drafts come from Matthew's exec research build. Genealogy stays out.

## Instructions

**Approval.** Matthew approves everything before it goes live. Work on a branch, open a draft PR, share the Vercel preview link. Never push to main, merge or deploy without his explicit OK in this project.

**Photos.** Strip all metadata and GPS. Each personal photo is approved one by one. Credit "MKE", license CC BY-NC 4.0. Run the photo check script before any photo commit.

**Design.** Quiet and photo-first. No flashy effects, no AI-generated imagery. Screenshot every visual change at phone size before showing it.

**Stack.** Plain static site. No framework, paid service or new host without his OK.

**Writing to Matthew.** Plain words, short, readable on an iPhone. Lead with the recommendation. He is not a developer: say what a change does, not how.

**Models for long runs.**
- Fable: plans, site identity, essay outlines and final reads, design direction.
- Opus: long autonomous build and research runs, and review of other models' work before Matthew sees it.
- Sonnet: well-specified production work (bulk intake items, HTML from finished outlines, small fixes).
- Haiku: link and metadata checks, reminders, overnight summaries.
- A cheaper model's work is reviewed by a stronger one before it reaches Matthew.

**Long runs.** Start with a written task list. End with a short report: what changed, what waits on him. If usage runs out mid-run, leave a handoff note in the PR and schedule a restart for after the reset. Keep restarts to one per run unless he asks for more.

**Context.** Read `docs/fable/` in the repo and the project memory before starting new work.
