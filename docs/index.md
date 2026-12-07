# Rootwork

<!-- This file is my Product Page. Everything in [brackets] is still to come.
     The page updates about a minute after I commit. Never put an API key here: this page is public. -->

Rootwork helps a student studying for a final find the skills they're missing with a short pre-test, then teaches only those skills and tracks mastery one skill at a time.

[See it work](#see-it-work) · Try it: [link once it's hosted] · [Code](https://github.com/gen-ai-lab-f26/rootwork)

**Where it stands:** I first built Rootwork as a prototype on claude.ai. I've now moved it onto my own backend, so it runs on its own. Right now it runs in mock mode, which means sample replies instead of real model calls, until I have an OpenRouter key. You can create a class and take both rounds of the pre-test. Lessons, the second model that checks the first, and the post-test are still to come.

## Who it's for

**The person:** [First name], a Stern student studying for a December final in a course I've already taken ([course name]). I know the material well enough to judge whether Rootwork's lessons and answer keys are right.

**Today:** They reread lecture slides and old problem sets, or paste topics into ChatGPT or Claude and ask it to explain or quiz them. The chat starts from scratch every time, doesn't know what they already understand, and keeps no record of what they've mastered.

**With Rootwork:** They enter the course topic and take a short pre-test. Rootwork finds the skills they're missing and teaches only those, with textbook-style lessons, practice and a quiz for each skill. It tracks mastery skill by skill, and a final post-test shows how much they improved.

## See it work

![Screenshot of Rootwork running on a real case](demo.png)

90-second demo video: [link to come before December 8]

## How it works

1. **What goes in:** a topic, why you're learning it, how deep you want to go, and how long each study session is.
2. **What the AI does:** Claude Opus 5.5 breaks the topic into a skill map and writes the pre-test. Round 1 asks one question per skill, and round 2 asks harder follow-ups where you did well and comes at things from a different angle where you were partly right. It also writes a lesson, practice and a quiz for each missing skill, and grades short answers against a rubric. Gemini 3.1 Pro, from a different company, checks the answer keys, the rubrics and the lesson facts before the learner sees anything.
3. **What code checks:** code scores every multiple-choice answer, does all the mastery math, picks what to teach next and chooses the round 2 questions. A model never decides any of these. Code also checks the shape of every model reply before using it. If the checker flags a problem, code regenerates that item once. If it fails again, the learner never sees it.
4. **Where a person reviews:** short-answer grades the grader isn't sure about are flagged and stay out of mastery until a person confirms or changes them. Any question or lesson that fails the checker twice is held for review. For now, that person is me, since I've taken the course.
5. **What comes out:** a mastery score for every skill, and a post-test that everyone on the topic takes in exactly the same form. The improvement is the post-test score minus the round 1 pre-test score.

## Evidence

My claim: a student who studies a topic with Rootwork improves more from pre-test to post-test than a student who studies the same topic for the same amount of time with a plain AI chat.

Baseline: a plain AI chat ([which model or tool]). The full log is in [TEST_LOG.md](https://github.com/gen-ai-lab-f26/rootwork/blob/main/TEST_LOG.md).

| Check | Baseline | Rootwork |
| --- | --- | --- |
| [Check 1] | [Pass or fail] | [Pass or fail] |
| [Check 2] | [Pass or fail] | [Pass or fail] |
| [Check 3] | [Pass or fail] | [Pass or fail] |
| [Check 4] | [Pass or fail] | [Pass or fail] |
| [Check 5, meant to break it] | [Pass or fail] | [Pass or fail] |

### Outside testers

[What two or three people outside my team did when I handed it over without coaching, and where they got stuck.]

### What broke, and what I changed

[One real failure, how I found it, and the fix.]

## What it costs

*One run = the skill map, both pre-test rounds, one lesson set with grading, and the post-test.*

**Per run:** [$ to be measured]. Before measuring, my estimate is about $0.50 with the demo models. The backend will log the model, tokens and cost of every call. I'll do ten full runs, divide the total by ten, and compare my OpenRouter credit before and after.

**At 50 users:** [My estimate for a week of real use.]

## My call

**[Ready for real users / Needs another round / Stop here]**

[Two or three sentences on why, pointing to my evidence.]

## Build log

### Ideation & build studio · November 24

Rootwork started as a prototype I built myself on claude.ai. This project turns it into a real app that runs on its own, with a second model checking the first and code handling every score. I set up the repo, briefed my coding agent on the prototype, and wrote my product brief. I also designed a fair post-test: everyone on a topic takes the same skill map, the same round 1 pre-test and the same post-test. That way someone who studied with a plain AI chat can take the identical test, and the improvement can be compared. [What I learned in class.]

### Build studio · December 1

I moved the prototype off claude.ai and onto my own backend, using Node and TypeScript, with SQLite for storage. Until I have an OpenRouter key, a mock mode answers with realistic sample replies about the time value of money. Every prompt, grading rule and piece of mastery math is unchanged from the prototype, and I checked that with a line-by-line comparison. All 25 automated checks pass. In a scripted click-through, I created a class, took round 1, and got the score I'd worked out by hand (69%). The pre-test offered the six round 2 questions the rules call for. The class was still there after a reload, and a second learner couldn't see it. These answers were scripted, not from a real tester. [What my outside testers found.]

### Final demo · December 8

[What shipped, and what I would do next.]

## Who did what

Joyce: everything. This is a solo project.

Models and tools used:

- **Writer:** Claude Opus 5.5, through OpenRouter (Claude Haiku 5.5 during development)
- **Checker:** Gemini 3.1 Pro, through OpenRouter
- **App:** Node, TypeScript, Express and SQLite
- **Coding agent:** [name]
- **Prototype:** claude.ai
