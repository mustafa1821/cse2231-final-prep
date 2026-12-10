# Prompt for Claude Code: add the catch-up review

Copy `review-questions.json`, `review-notes.md`, `review-plan.json`, the updated `questions.json`, and the new `tutor.md` into the site's repo folder. Then paste everything below the line into Claude Code from that folder.

---

The study site in this repo is live on GitHub Pages and works well. Add a **Catch-up review** section that covers everything in the course before Midterm 2. I'll do it first, before the practice final. Read the existing `index.html`, `styles.css`, and `app.js` before changing anything. Reuse the existing question rendering, pair mode, checking, flags, Ask tutor button, `tutor-context` element, progress storage, and scoreboard code instead of writing a second copy. Keep the same look.

## New files in this folder

**`review-questions.json`** uses the same question schema as `questions.json`, so the existing renderer should handle every question. A few differences:
- **Parts:** 11 units, `R1` to `R11`. Each part object also has `meetings` (a short line saying which class meetings and homeworks it covers), `guideSection`, `notesMd` (a short markdown lesson), and `notesMinutes`.
- **Question IDs:** they look like `R3-M2` (multiple choice) and `R3-W1` (written). They don't clash with the practice final's IDs, so progress can live in the same per-person store.
- **`minutes`:** can be a decimal (1.5).
- **`core`:** every question has a boolean `core` (true for all multiple choice plus 7 written questions). The top level also has `quickMinutes`.

**`review-plan.json`** has three sessions (`R1`, `R2`, `R3`), each listing its `units` and `questionIds`.

**`review-notes.md`** is all the unit notes in one file. The site reads notes from `notesMd` in the JSON, so it doesn't need to load this file. Commit it anyway, so the notes are readable on GitHub.

**`questions.json`** has been replaced. It has the same questions, but the multiple-choice options are reordered so the correct answer isn't almost always B. Saved multiple-choice picks for the practice final from before this change point at the old order. If any exist, clear only those picks: stored answers for the `A1`–`A32` questions where the saved question data is older than this version. Leave written answers and flags alone.

**`tutor.md`** has been updated to cover the review too. It stays in `.gitignore`; don't commit it.

## What to build

**1. Home screen.** Put a "Start here: catch-up review" block above the existing study plan.
- Show the three review sessions as cards, styled like the main plan's session cards, with per-person progress.
- Add a toggle between **Full review** (all questions, about 4.5 hours) and **Quick review** (only `core` questions, about 3.3 hours). Compute both times from the JSON, don't hard-code them.
- Below that, add a note: "If you did the review, sessions 4 and 6 of the main plan overlap with it. Do only their written questions."

**2. Unit flow.**
- Starting a review session goes unit by unit.
- Each unit opens on a **notes page**. It renders `notesMd` with the same markdown renderer the study guide uses, with the unit title and the `meetings` line on top.
- The notes page has a "Start questions" button and a "Skip notes" link.
- Then the unit's questions come in order. Quick mode skips questions where `core` is false.
- After a unit's last question, show a short summary for each person: points for the unit, plus the unit's missed questions. Then go on to the next unit's notes.

**3. Navigation.**
- The sidebar gets a "Review" group above the practice-final parts. It lists R1 to R11; each expands to show "Notes" and its questions, with the same status dots per person.
- Filters (All, Not started, Missed, Shaky) work across both sections.
- Hash routes: `#R3` opens unit R3's notes; `#R3-W1` opens that question. The existing routes keep working.

**4. Notes while answering.** Every review question gets a "Notes for this unit" link that shows the unit's `notesMd` in the side panel on wide screens. It works the way the study-guide panel already does; reuse it. The existing "Open study guide section" link should also work for review questions (their `guideSection` matches a `## ` heading in `study-guide.md`).

**5. Scoreboard.** Show the review and the practice final as two separate totals per person. The review total comes from `totalPoints` in its JSON, or from only the core questions in quick mode. Add per-unit bars for the review, and combine both sections in the list of topics with the most missed points.

**6. Session 7 of the main plan** ("redo everything you missed") should include missed and shaky review questions too.

**7. Export and import** of progress must include the review progress. Old export files with no review data must still import without errors.

## Quality bar

- Don't break anything that already works.
- Before you finish:
  - Load all 62 review questions and check that none renders broken.
  - Check that every unit's notes render, including the code blocks.
  - Run a full unit in pair mode, and one unit in quick mode.
  - Check that the R7-W2 blanks accept `<1,3,5,2>` and `< 1, 3, 5, 2 >`.
  - Reload on `#R3-W1` and check that it opens.
  - Check at 375px wide.
- Commit with a clear message and push. GitHub Pages redeploys on its own. Tell me when it's live.
