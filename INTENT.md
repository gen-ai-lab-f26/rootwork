# INTENT.md: one-page product brief

Keep it to one page. Write it first, then update it when testing changes your mind.

**Product:** Rootwork · **Team:** Joyce (solo) · **Product Page:** https://gen-ai-lab-f26.github.io/rootwork/

Rootwork started as a prototype I built myself on claude.ai before I started this repo. This project turns it into a real app that runs on its own, with a second model checking the first and code handling every score.

## 1. Who is it for?

- **The person:** [First name], a Stern student studying for a December final in a course I've already taken ([course name]). I know the material well enough to judge whether Rootwork's lessons and answer keys are right.
- **How you'll reach them to test:** In person on campus and by text. Final exams are coming up, so they have a real reason to study with it right now.

## 2. Their workflow today, and with your product

- **Today (before):** They reread lecture slides and old problem sets, or paste topics into ChatGPT or Claude and ask it to explain or quiz them. The chat starts from scratch every time, doesn't know what they already understand, and keeps no record of what they've mastered.
- **With your product (after):** They enter the course topic and take a short pre-test. Rootwork finds the skills they're missing and teaches only those, with textbook-style lessons, practice and a quiz for each skill. It tracks mastery skill by skill, and a final post-test shows how much they improved.

## 3. Your core claim

A student who studies a topic with Rootwork improves more from pre-test to post-test than a student who studies the same topic for the same amount of time with a plain AI chat.

## 4. Why not just use a plain AI chat?

- **It diagnoses before it teaches.** An adaptive pre-test finds the gaps, so study time goes to what the learner doesn't know yet.
- **Code keeps score, not the model.** Multiple-choice scoring, mastery per skill and what to teach next are calculated in code, and saved between sessions.
- **A second model checks the first.** Claude Opus 5.5 writes the questions and lessons. Gemini 3.1 Pro, from a different company, checks answer keys, rubrics and facts before the learner sees anything.
- **Progress is measured, not guessed.** Everyone on a topic takes the same fixed pre-test and post-test, so the improvement is a real number.

## 5. Where a person checks the AI

Short-answer grades the grader isn't sure about are flagged and stay out of the learner's mastery until a person confirms or changes them. Any question or lesson that fails the checker twice is held for review instead of being shown. For now, that person is me, since I've taken the course.

## 6. What one run costs

*One run = skill map, both pre-test rounds, one lesson set with grading, and the post-test.*

- **Cost per run:** `$[to be measured]` (my estimate before measuring is about $0.50 with the demo models)
- **How you measured it:** [The backend logs the model, tokens and cost of every call. I'll do ten full runs, divide the total by ten, and compare my OpenRouter credit before and after.]

## 7. Your first 50 users

Stern students taking the same course next semester. I'd ask the professor and TAs to share Rootwork with their sections before the midterm, and post it in the study group chats for that course.

## 8. Not building (yet)

- The roots map and skill-tree views from the prototype
- Spaced review and daily practice across classes
- Social features like studying with friends

## 9. Riskiest assumption

That teaching only the gaps a pre-test finds actually produces more learning than a plain AI chat in the same amount of time. If plain-chat testers improve just as much, Rootwork loses its main reason to exist, so the shared pre-test and post-test are the first thing I'll run.
