# TEST_LOG.md: baseline, checks, testers, fixes

Log as you go. A check you ran beats a check you planned. Never invent a result, a tester or a quote, and label anything simulated or synthetic.

## 1. Baseline

*The easy option your product has to beat: doing it by hand, or pasting it into a plain AI chat.*

- **Baseline we used:**
- **Model or tool:**

## 2. Checks (at least five, one meant to break it)

| # | Check | Input | Baseline result | Our result | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | Meant to break it: | | | | |

## 3. Outside testers (2–3, no coaching)

*People outside your team. Hand it over, stay quiet, and write down what happens.*

| Tester (role, not name) | Date | What they tried | Where they got stuck | What we changed |
| --- | --- | --- | --- | --- |
| | | | | |
| | | | | |
| | | | | |

## 4. One real failure, and the fix

- **What broke:**
- **How we found it:**
- **What we changed:**
- **How we checked the fix:**

## 5. Known limits

*What it still can't do, or does badly. Say it before someone else finds it.*

- **No real model calls yet.** Everything so far runs in mock mode. Every class gets the same sample course on the time value of money, whatever topic is typed. Mock grading just matches key words and numbers against the rubric, so it is not a stand-in for real grading.
- **Lessons don't work in mock mode yet.** After the pre-test, "Start this skill" says mock mode has no sample reply for that step.
- **The model route isn't protected yet.** The server passes along whatever prompt the browser sends. That's harmless while it's mocked, but before I add a real OpenRouter key it needs an access code or a spending cap, so a shared link can't run up my bill.
- **Classes live in one browser.** Each browser gets a random learner id, so a tester who switches devices starts over.
- **Out-of-scope parts of the prototype still show** (Roots, Practice, About me). I'll trim them in a later step.

## 6. Build log

### Step 1, Nov 30: the ported front end runs on my own backend, in mock mode

**What changed from the reference** (`reference/rootwork-claude-ai-version.html` → `web/index.html`). I compared the two files with `diff`, and these are the only differences:

1. I dropped the first line, which was the claude.ai artifact wrapper that sat in front of the real `<!DOCTYPE html>`.
2. I added `<script src="backend.js"></script>`. It gives the page the same `db` and `sample` interfaces that claude.ai provided, but backed by my server.
3. At boot, the page now takes `db` and `sample` from my backend instead of `window.claude`. It also asks the server whether mock mode is on.
4. I reworded the messages that told people to "open Rootwork on claude.ai", since the app no longer runs there. I also added messages for "no model set up", "mock mode has no sample for this step" and "can't reach the server", plus a mock-mode banner.

Every prompt, `TEXTBOOK_RULES`, `Q_SCHEMA`, `GRADE_RULES`, `normQs`, `grade()`, the mastery math, the CSS and the fonts are unchanged.

**Automated checks** (`npm run check`, Nov 30): the TypeScript check passed, and all 25 tests passed with 0 failures. They cover storage (round trips, separate learners, bad paths), the mock's reply formats against `Q_SCHEMA`, and the API. The API tests confirm the key never shows up in a response, and the server returns "not configured" when mock mode is off and there's no key. On the first run, 1 test failed: the mock grader gave the model answers half marks when a number ended a sentence ("$630.") or the answer was a short formula ("PV = C / r"). I fixed the matching, and the next run passed.

**Click-through** (Nov 30, a script driving headless Chrome against the running server in mock mode; the answers were scripted, not from a real tester):

- I created a class, and the skill map arrived with 8 skills in 3 units.
- Round 1 showed 8 questions. I answered with a mix: some right, one partly right, one wrong, and one "I don't know this yet". One answer was marked "Guessing".
- Round 1 scored **69%**, which matches my hand count: (1 + 1 + 0.5 + 1 + 0 + 1 + 1 + 0) / 8 = 68.75%.
- Round 2 offered **6** follow-ups: 4 stretch and 2 probe. The guessed answer counted for half, so that skill got a probe instead of a stretch, as the reference intends.
- After a page reload, the class and the graded round 1 were still there.
- I finished round 2 with blanks. The skill tree showed "Why money has time value" at 55%. That's the reference's value for a stretch skill whose round 2 answer is wrong or blank.
- A different learner id saw 0 classes.
- The browser showed no errors or warnings.
