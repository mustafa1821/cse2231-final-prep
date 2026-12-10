# CSE 2231 final prep kit

## What's in here

| File | What it is |
| --- | --- |
| `PROMPT.md` | The prompt to give Claude Code. It builds the site and deploys it to GitHub Pages. |
| `questions.json` | All 58 practice-final questions. Each has its answer, a grading checklist, auto-checked short answers, a time estimate, and the study-guide section to read. |
| `plan.json` | A 7-session plan: about 9 hours of work, about 10 hours with breaks. |
| `study-guide.md` | The full study guide (all 20 sections). |
| `tutor.md` | Instructions, the answer key, and the study guide in one file, for the Claude in Chrome tab. |
| `review-questions.json`, `review-plan.json`, `review-notes.md` | The catch-up review of everything before Midterm 2: 11 units, each with short notes and questions. |
| `PROMPT-review.md` | The prompt that adds the review section to the live site. |
| `reference/practice-exam.html` | The one-page practice exam. Claude Code matches its look. |

## 1. Build the site

1. Unzip this folder somewhere, `cd` into it, and run `claude`.
2. Paste in everything below the line in `PROMPT.md`.
3. Let it build. It tests the site locally, pushes to a public GitHub repo, and turns on Pages. It will need `gh auth login` done first.

`tutor.md` stays out of the repo on purpose, because it's public.

## 1b. Add the review

Copy the review files, the updated `questions.json`, and the new `tutor.md` into the repo folder, run `claude` there, and paste in `PROMPT-review.md`.

## 2. Set up the tutor tab

1. Open the site in Chrome, then open Claude in Chrome in the side panel.
2. Attach `tutor.md` and send:

> This file has the instructions and answer key for a study session. My friend and I are working through the practice final on the site in this tab. Read the whole file, then stay on standby. Don't give answers unless we ask; start with hints. Reply "Ready" when you've read it.

3. While you work, hit **Ask tutor** on any question, pick a mode, and paste into the Claude panel. Or just type "help with this one", and it will read the current question off the page.

The modes:
- **Hint:** one nudge.
- **Check:** grades your answer against the key.
- **Explain:** walks through the answer.
- **Similar:** writes a fresh question on the same idea.

## 3. The day

| Session | Focus | Time |
| --- | --- | --- |
| 1 | All multiple choice, then reread what you missed | 84 min |
| 2 | Recursive-descent parsing (the confirmed exam question) | 130 min |
| 3 | Statement, Program, code generation | 91 min |
| 4 | Contracts, kernels, linked structures | 76 min |
| 5 | Java: common methods, JCF, I/O | 62 min |
| 6 | Trees, heaps, BSTs, hashing | 60 min |
| 7 | Redo everything either of you missed | 45 min |

Take a 10-minute break between sessions. Do every written question on paper (or in the box) before you reveal it, since the exam is on paper.
