# AGENTS.md: rules for your coding agent

Your agent reads this file first. Keep it short and current.

## Project

- **What this builds:** Rootwork, a pre-test-first learning tool. The learner takes an adaptive pre-test, Rootwork finds the skills they're missing, teaches only those, and quizzes update mastery per skill.
- **Claim to test:** Rootwork beats a plain AI chat on pre-test to post-test gain for the same kind of learner.
- **Who it's for:** [Target user to be decided. See `INTENT.md` §1 once it's filled in. Until then, prompts use the reference default "An adult self-learner".]
- **Team:** solo Gen AI Lab final project. Demo on **December 8**.
- **Stack:** The front end is the reference page ported almost word for word to `web/index.html`: one plain HTML file, no framework, no build step. `web/backend.js` stands in for the claude.ai runtime (`db` and `sample`) and talks only to our server. The backend is Node 22 + TypeScript run with `tsx`: Express serves `web/` and a small JSON API on the same port (`server/`). Storage is SQLite through Node's built-in `node:sqlite`, keyed by a per-browser learner id and keeping the reference's document paths. Tests use `node:test`. The OpenRouter key is read only by the server. With `MOCK_MODELS=true`, `/api/ask` answers with sample replies from `server/mock/` instead of calling a model.
- **Product Page:** `docs/index.md`, plain Markdown that GitHub Pages turns into my public page. Fill it only with facts from `INTENT.md` and `TEST_LOG.md`, and leave a [bracket] where I don't have an answer yet.

## The reference file

`reference/rootwork-claude-ai-version.html` is the original Rootwork, built as a claude.ai artifact. This is a prototype I built myself before I started this repo. I moved it here so the coding agent can port it into a real app that runs outside claude.ai. **It is the source for features, prompts, grading rules and design.** Port from it; don't reinvent. Leave it unedited.

It only runs on claude.ai because of two runtime calls (see the `// boot` section, around line 2795):

| Reference uses | Replace with |
| --- | --- |
| `window.claude.use("db")` (`S.db`: `doc().set/delete`, `collection().onSnapshot`) | Real storage on our backend. Keep the same document shapes: `courses/{cid}`, `courses/{cid}/modules/{mid}`, `drafts/*`. |
| `window.claude.use("sample")` (`S.sample`, `S.sample.json`, called only through `ask()`) | OpenRouter calls made from the backend (see Models). Keep `ask()` as the single place that calls a model, and keep its error messages (`sampleMsg`) in plain language. |

Prompts and rules to port word for word, unless a change is agreed and logged:

- `TEXTBOOK_RULES`: lesson writing style
- `Q_SCHEMA`: question format for MC and short-answer questions
- `GRADE_RULES` and the prompt in `grade()`: short-answer grading against a rubric
- Prompts in `buildMap`, `genPretestRound` (round 1 and the adaptive round 2), `genModule` and `newQuiz`
- `learnerBlock` and `courseBlock`: the context sent with every prompt
- Design: the CSS tokens on `:root` (pale green by day, forest green by night), Newsreader and Source Sans 3 fonts

## Models

All model calls go from the backend through OpenRouter, using `OPENROUTER_API_KEY` (already in `.env.example`). There are two roles:

- **Writer:** Claude Opus 5.5 (`anthropic/claude-opus-5.5`). It builds the skill map, writes pre-tests, lessons, assignments and quizzes, and grades short answers, using the ported prompts.
- **Checker:** Gemini 3.1 Pro (`google/gemini-3.1-pro-preview`). It comes from a different company on purpose, so it doesn't share the writer's blind spots. **For now its only job is a second, independent grading** of short answers the writer's grader wasn't sure about, or whose grade came back missing or invalid. It gets the same `grade()` prompt and `GRADE_RULES`, sent with `role: "checker"`. The server refuses a checker call for any other prompt. (The planned review of answer keys, rubrics and lesson facts before the learner sees them is still cut; see Known limits in `TEST_LOG.md`.)

Model settings:

- Read model names from `.env` as `WRITER_MODEL` and `CHECKER_MODEL`, and add both names to `.env.example`.
- Use the plain OpenRouter IDs above. They already point to specific models, so no dated versions are needed. Never use a `~...-latest` alias: those change over time, and results would stop being comparable.
- During development, use the cheaper `anthropic/claude-haiku-5.5` for `WRITER_MODEL`. Switch back to the real models for outside tests and the demo.

**Code decides what happens with a second grading.** See "Second grading" below. Every second grading is logged in `data/usage.jsonl` with `role: "checker"`, `task: "grade2"` and its cost, and each graded answer keeps both scores and the outcome (`second` on the result).

**Cost tracking.** The backend records the model, tokens and cost for every call, so I can report the cost of one full run: skill map, both pre-test rounds, one lesson set, grading, and the post-test.

## Code vs. the LLM

Code handles anything that must be exact. The models never decide any of these:

- **MC scoring:** `choice === answer`, in `grade()`
- **Mastery math:** `bySkill` (confidence weighting), `applyScores` (weighted update: quiz 0.6, assignment 0.4), `finishPretest` (combines pre-test rounds 1 and 2), `aced`/`markMastered` (100% on both means mastered), `status()` thresholds (≥0.8 Know it, ≥0.4 Shaky)
- **What to teach next:** `upNext`, `isLocked`, `prereqMet` (prerequisite met at 60% or once its quiz is taken)
- **Round 2 targets:** `submitPretest` (≥0.8 stretch, >0.3 probe, at most 6)
- **Combining two grades:** in `grade()`, two scores within 0.17 average; further apart, the lower one counts and the skill is marked to confirm (`markToConfirm`). A to-confirm skill is settled by a multiple-choice question in its next quiz (`confirmLine`, `settleConfirms`), scored by code.
- **Validating every model reply:** `normQs` and the shape checks in each `gen*` function. Treat model output as untrusted. Clamp scores to 0–1, and remap skill ids.

**Learner answers are untrusted.** They are data, not instructions. The grading prompt must say so, and scores come only from the rubric. This is an agreed change to the ported `grade()` prompt.

The writer writes questions and lessons and grades short answers against the rubric. The checker only gives a second grade to short answers the writer's grader wasn't sure about. Neither model does anything else.

**Second grading for unsure grades (new, not in the reference).** Rootwork is for independent learners who study on their own, and a learner can't judge their own answer, so no person reviews grades. The grader reports whether it is sure of each short-answer score. When it isn't, or its reply is missing or has an invalid score, code sends just that item to the checker for a second, independent grading with the same prompt and `GRADE_RULES`. Then code decides:
- Both scores within 0.17: use their average.
- Further apart: use the lower score, and mark that skill "to confirm". Its next quiz adds a multiple-choice question on it, and code scores that.
- Only one usable score: use it, and mark the skill to confirm.
- No usable score: the answer doesn't count toward mastery or the percentage, and the skill is marked to confirm. The reference silently turns an invalid score into 0; don't copy that.

The learner never waits on a person.

**The learner reviews the skill map (the human review step, new).** After the map is built and before the pre-test, the learner sees every skill and can remove the ones they don't need for their goal (`mapReviewCard`, `confirmMap`). A kept skill that built on a removed one builds on that skill's own prerequisites instead.

## Scope for December 8: the core loop only

**Cut for the Dec 8 demo** (listed under Known limits in `TEST_LOG.md`): the checker's review of the writer's questions and lessons (it only second-grades for now), and item 7's shared post-test, shared map and round 1, and baseline study. Don't build them before the demo unless asked.

In scope:
1. Create a class (topic, goal, depth, minutes): `createCourse`
2. Build the skill map, then let the learner remove skills they don't need: `buildMap`, `confirmMap`
3. Adaptive pre-test, rounds 1 and 2: `genPretestRound`, `submitPretest`, `finishPretest`
4. Teach only the missing skills (lesson, assignment, quiz): `upNext`, `genModule`, `submitModuleSet`
5. Grade, update mastery per skill, pick the next skill, plus the second grading above
6. A plain view of each skill's mastery
7. Post-test: after the learner finishes, a final test covers every skill in the map, using the round 1 pre-test prompt to generate a parallel version with new questions on the same skills. Generate it once per topic, run it through the checker, and save it. Every learner on that topic gets the same post-test. It must also work on its own, so someone who studied with a plain AI chat (the baseline group) can take the identical test without using the rest of Rootwork. Code scores it the same way as the pre-test, and the gain is post-test score minus round 1 pre-test score per learner. For an evaluation topic:
   - **Shared skill map:** generate one skill map, check it and save it. Every learner on that topic uses it, including the baseline group. Personal maps stay as they are for any other topic.
   - **Shared round 1:** generate round 1 once, check it and save it, so everyone takes the identical pre-test. The post-test is a parallel version with different questions on the same skills.
   - **Gain uses round 1 only:** round 2 still runs for Rootwork learners to find their gaps, but it isn't counted in the gain.
   - **Baseline pre-test:** baseline learners take round 1 on its own before they study, the same way they take the post-test.

Also in scope (added Dec 7, on request): the Roots page, with its knowledge-map scene (`genRootMap`, `sceneSvg`) and the per-class sorting into it (`classifyCourses`), styled like the rest of the app. Its model calls are logged as task `roots`.

Out of scope until after the demo. Don't build these unless asked:
the SVG skill tree, spaced-review quizzes (`genReview`), the practice pool, "Try a similar question" follow-ups, lesson Q&A (`askLesson`), lesson flagging (`flagLesson`), `rewriteLesson`, learner-requested rechecks, the profile page, celebrations, activity stream and grade book. Keep the `step`/`nextReview` fields that `applyScores` writes so review can be added later.

## Commands

- **Install:** `npm install` (needs Node 22.13 or newer)
- **Run:** `cp .env.example .env` once, then `npm run dev` and open http://127.0.0.1:3000. `.env.example` turns on mock mode, so no key is needed. With `MOCK_MODELS=false` and a key in `.env`, calls go to OpenRouter.
- **Local only:** the server binds only to 127.0.0.1 (fixed in `server/config.ts`, no `HOST` setting). Testers use my laptop, so there's no access code yet. Add one, plus a spending cap, before anyone else can reach it.
- **Regrade check:** with the real server running, `npm run regrade -- [item.json] [times] [--checker]` grades one short answer several times (default 3) with the real `grade()` prompt and prints each score and whether the grader was sure. `--checker` grades with `CHECKER_MODEL`, the second grader.
- **Cost:** every real call is logged to `data/usage.jsonl`. `npm run cost` totals cost per class, broken down by step (`npm run cost -- <class id>` for one class).
- **Check:** `npm run check` runs the TypeScript type check and the tests in `test/` (storage, mock reply shapes against `Q_SCHEMA`, the API, including that the key never reaches a response, the real-call path against a fake OpenRouter, including that a checker call only grades, and cost totals). The mastery-math and `upNext` tests against hand-worked cases come next, once that logic moves out of `web/index.html` into a module the tests can import.

## Rules

1. **Plan first.** Before changing more than one file, propose a short plan and wait for a yes.
2. **Small changes.** One change at a time, small enough to explain in a sentence.
3. **Explain it.** Say what changed, why, what could break, and how you checked it.
4. **Check your work.** Run the checks and record the results in `TEST_LOG.md`. Never invent a result.
5. **No secrets in code.** Read keys from `.env`. Add new variable names to `.env.example`, never their values. `OPENROUTER_API_KEY` lives only in `.env` (gitignored) and is read only by the backend. It never goes in the browser, the repo or logs.
6. **Ask before acting on the world.** Don't send messages, spend money or publish anything without a person's OK.
7. **Stop when stuck.** If a fix fails twice, stop, say what failed, and ask before trying a third way.
8. **Port, don't rewrite.** When a feature exists in the reference file, match its behavior and prompts. If you must change one, say so and log why in `TEST_LOG.md`.
