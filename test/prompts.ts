// Test prompts built the same way the ported page builds them (web/index.html: buildMap, genPretestRound,
// grade), so the mock is exercised with the real headers and blocks it has to read.

export const SKILLS = [
  { id: "s1", title: "Why money has time value", summary: "Explain why a dollar today is worth more than a dollar later.", prereqs: [] as string[] },
  { id: "s2", title: "Simple vs. compound interest", summary: "Tell simple from compound interest and compute both.", prereqs: ["s1"] },
  { id: "s3", title: "Future value of a lump sum", summary: "Use FV = PV × (1 + r)^n to project a single amount forward.", prereqs: ["s2"] }
];

const LEARNER = "LEARNER\nAn adult self-learner (no other details given).";
const COURSE = "COURSE\nTopic: Time value of money\nDepth wanted: Solid working knowledge (Enough to use it and explain it)\nStudy session length: about 20 minutes";
const skillLine = (s: typeof SKILLS[number]) => `${s.id}: ${s.title} — ${s.summary}` + (s.prereqs.length ? ` (needs ${s.prereqs.join(", ")})` : "");

export const mapPrompt = () => `You are an expert curriculum designer building a self-paced course for one learner.

${LEARNER}

${COURSE}

Break this topic into a skill tree: the concepts this learner needs, in teaching order.
Reply with only JSON in this shape:
{"title":"Class title, 2-5 words","roots":["Broadest discipline","Narrower field"],"units":[{"id":"u1","title":"..."}],"skills":[{"id":"s1","title":"...","summary":"...","unit":"u1","prereqs":[]}]}`;

export const round1Prompt = (skills = SKILLS) => `You are writing a diagnostic pre-test to find out what this learner already knows. It is not an exam: it should separate real understanding from guessing.

${LEARNER}

${COURSE}

SKILLS
${skills.map(skillLine).join("\n")}

Write exactly one question per skill (${skills.length} questions), at a foundational level for that skill, in skill order.

Reply with only a JSON array of question objects.`;

export const round2Prompt = (targets: { id: string; title: string; mode: string }[]) => `You are continuing an adaptive diagnostic pre-test for this learner.

${LEARNER}

${COURSE}

Write one follow-up question for each skill below, in this order:
- mode "stretch": they got round 1 right. Ask a harder application question that shows real understanding rather than recall.
- mode "probe": they were partly right. Come at the same idea from a different angle to pin down exactly what's missing.

${targets.map(t => `- ${t.id}: ${t.title} — mode: ${t.mode}\n  Round 1 question: ...\n  Their answer: ...\n  Score: 50%`).join("\n")}

Reply with only a JSON array of ${targets.length} question objects.`;

export const gradePrompt = (items: object[]) => `You are grading short answers for someone studying on their own. Be fair, specific and encouraging without inflating scores.
Course topic: Time value of money

How to grade each item:
1. Grade only what the question asks.

ITEMS
${JSON.stringify(items, null, 1)}

Reply with only a JSON array, one object per item:
[{"id":"q1","score":0.67,"sure":true,"feedback":"...","missed":["..."]}]`;

// Strict check against the reference's Q_SCHEMA (stricter than normQs, which repairs replies instead of rejecting them).
export function schemaProblems(q: any, validIds: string[]): string[] {
  const p: string[] = [];
  if (typeof q?.id !== "string") p.push("id");
  if (!validIds.includes(q?.skillId)) p.push("skillId");
  if (typeof q?.prompt !== "string" || !q.prompt.trim()) p.push("prompt");
  if (typeof q?.explanation !== "string" || !q.explanation.trim()) p.push("explanation");
  if (/\$\$|\\\(|\\frac|<[a-z]+[\s>]/i.test(String(q?.prompt))) p.push("LaTeX or HTML in prompt");
  if (q?.type === "mc") {
    if (!Array.isArray(q.choices) || q.choices.length !== 4 || !q.choices.every((c: unknown) => typeof c === "string" && c)) p.push("choices");
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) p.push("answer");
  } else if (q?.type === "short") {
    if (!Array.isArray(q.rubric) || q.rubric.length < 2 || q.rubric.length > 3) p.push("rubric");
    if (typeof q.modelAnswer !== "string" || !q.modelAnswer.trim()) p.push("modelAnswer");
  } else p.push("type");
  return p;
}
