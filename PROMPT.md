# Prompt for Claude Code

Paste everything below the line into Claude Code, run from the folder that holds these files.

---

Build a static study website for my CSE 2231 (Software II, Ohio State) final. My friend and I will use it together tomorrow for about 9 hours. It gets hosted on GitHub Pages, so it has to be plain static files: no build step, no backend, no frameworks that need compiling. Vanilla HTML, CSS, and JavaScript. One small library from a CDN is OK if it does real work (for example `marked` to render markdown, pinned to an exact version).

## Files already in this folder (use them, don't rewrite their content)

- `questions.json`: all 58 questions. Each has `id`, `part`, `type` (`"mc"` or `"written"`), `points`, `minutes`, `topic`, `guideSection`, and `promptHtml`. MC questions have `options` (HTML strings), `answerIndex`, `explanationHtml`. Written questions have `title`, `answerHtml`, `rubric` (a checklist of strings), and `blanks` (short answers to auto-check: `{label, accept: [strings]}`, possibly empty). `parts` lists the 8 parts in order. The HTML in these fields is trusted, hand-written content, so render it with innerHTML.
- `plan.json`: a 7-session study plan (about 9 hours plus breaks). Each session has a title, the question IDs in it, minutes, and a note.
- `study-guide.md`: the full course study guide, 20 sections. Each question's `guideSection` matches a `## ` heading in this file exactly.
- `tutor.md`: instructions plus the answer key for a Claude in Chrome tab that tutors us. The site doesn't load this file, but it does need the `tutor-context` element and the "Ask tutor" button described below, which work with it.
- `reference/practice-exam.html`: a one-page version of the same exam. Match its look: white paper, Ohio State scarlet `#ba0c2f` as the one accent, IBM Plex Sans + IBM Plex Mono, and a dark theme. Don't copy its structure; the new site is an app, not a long page.

## What the site does

**1. People.** The first screen asks who's studying: two names (default "Mustafa" and "Friend", editable). Progress is saved per person in localStorage, keyed by question ID, so it survives reloads. Wrap every localStorage call in try/catch. A switcher in the header changes the active person.

**2. Pair mode (on by default).** We'll often sit at one laptop. In pair mode each question shows two answer areas side by side (stacked on a phone), one per person. Each person locks in their answer. The answer and the checking only appear once both have locked in, or after a "reveal anyway" button. Solo mode shows one answer area for the active person.

**3. Answering and checking.**
- **Multiple choice:** click an option to lock it in. On reveal, mark it right or wrong for each person, show the correct option and the explanation, and score 3 points or 0.
- **Written questions:**
  - Show a big monospace textarea for each person. Tab inserts 4 spaces, and the box auto-grows.
  - If the question has `blanks`, show a small input for each one. Check them on reveal: trim, lowercase, remove all whitespace, and compare against every `accept` string normalized the same way. Show a check mark or a cross per blank.
  - On reveal, show `answerHtml`, then the `rubric` as a checklist each person ticks for themselves.
  - Self-score = round(points × checked items ÷ rubric items). The person can override it with a number input from 0 to points.
  - Mark the question "missed" if the score is under 70% of its points or any blank is wrong.
- Every question has "Got it", "Shaky", and "Missed" flags that the person can set by hand, which override the automatic one.

**4. Navigation.**
- A left sidebar (a top drawer on a phone) lists the parts and questions. Each question shows a status dot per person: not started, done, shaky, or missed.
- Filters: All, Not started, Missed, Shaky.
- Previous and Next buttons, plus the left and right arrow keys when focus is not in a text field.
- The URL hash holds the current question (`#C2`), so a reload or a shared link opens the same question.

**5. Study plan view.**
- Render `plan.json` as the home screen. Each session shows its title, note, minutes, and progress (how many of its questions each person has finished), with a Start button that runs through its questions in order.
- A session timer counts down the session's minutes in the header and can be paused.
- When it ends, show a 10-minute break prompt.
- Session 7 has no fixed questions. It runs through everything marked missed or shaky for either person.

**6. Study guide.**
- Render `study-guide.md` on its own view, with a table of contents built from the `## ` headings.
- Each question has an "Open study guide section" link that jumps straight to its `guideSection`.
- On a wide screen, show the guide in a side panel next to the question.

**7. Scoreboard.** A results view shows, per person:
- total points out of 396, plus points per part as horizontal bars
- the topics with the most missed points
- a list of missed questions, each linking back to its question

**8. Tutor hook (for Claude in Chrome).** A Claude in Chrome tab will sit next to this site with `tutor.md` loaded. Two things make that work:
- **An "Ask tutor" button** on every question, with a small menu for the mode: Hint, Check my answer, Explain, Similar question. It copies this text to the clipboard (use `navigator.clipboard.writeText` inside the click handler, with a fallback that selects text in a hidden textarea) and shows "Copied, paste it in the Claude tab":
  ```
  [TUTOR] <id> | Person: <name> | Mode: <hint|check|explain|similar>
  Question: <title, or the first 80 characters of the prompt as plain text for MC>
  My answer so far:
  <their textarea contents, blank values, or chosen option letter>
  Stuck on:
  ```
- **A visually hidden element** (not `display:none`; screen-reader-only CSS) with `id="tutor-context"`. Keep it updated with the current question ID, the active person, whether the answer has been revealed, and each person's current answer as plain text. That way, if we just tell Claude "help with this one", it can read the page.

**9. Sync and backup.**
- "Export progress" downloads a JSON file. Use a Blob with an object URL and an `<a download>`; this is fine on GitHub Pages.
- "Import progress" reads one back with a file input. That lets us move progress between laptops if we split up.
- A "Reset" button for each person, with a confirm step built into the page (not `window.confirm`).

## Quality bar

- **Works with no build:** open it with `python3 -m http.server` and it runs. It must use relative paths only, since GitHub Pages serves it from `/<repo-name>/`. Add an empty `.nojekyll` file.
- **Layout:** it has to work at 375px wide (phone) and on a laptop, with no sideways page scroll. Code blocks scroll inside their own box. Keyboard focus is visible, and touch targets are at least 44px.
- **Theme:** light and dark themes follow `prefers-color-scheme`, with a manual toggle remembered in localStorage.
- **Code:** split it into `index.html`, `styles.css`, and `app.js`, with small functions. If `fetch` of the JSON fails, show a clear error telling the user to run it from a local server.
- **Before you finish:**
  - Load every question and make sure none renders broken.
  - Click through one MC and one written question in pair mode.
  - Check that the blank checker accepts `[3,5,4,9,6,8]` and `3, 5, 4, 9, 6, 8` for H2.
  - Check that the hash routing works on reload.

## Deploy

When it works locally:
1. `git init`, commit, and create a public GitHub repo named `cse2231-final-prep` with `gh repo create cse2231-final-prep --public --source=. --push`. Ask me first if `gh` isn't logged in.
2. Turn on Pages from the `main` branch root: `gh api -X POST repos/{owner}/cse2231-final-prep/pages -f "source[branch]=main" -f "source[path]=/"`.
3. Give me the URL (`https://<user>.github.io/cse2231-final-prep/`).

Put `tutor.md` in `.gitignore` and don't commit it. The repo is public, and that file has notes about my own past mistakes. I'll keep it on my laptop and attach it to the Claude tab myself.
