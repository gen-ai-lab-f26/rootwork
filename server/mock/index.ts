// Mock mode: answers the reference's prompts with realistic sample replies, without calling a model.
// The task is recognized from each prompt's fixed first line, and what the reply needs (skill ids, round 2
// targets, items to grade) is read from the prompt itself. Replies are JSON text, the way a model sends them.

import { MAP, ROUND1, ROUND2, type MockQuestion } from "./fixtures.ts";

export type MockTask = "map" | "pretest1" | "pretest2" | "grade" | "roots" | "rootmap";
export type MockResult = { ok: true; task: MockTask; text: string } | { ok: false; code: string };

const OPENERS: [string, MockTask][] = [
  ["You are an expert curriculum designer", "map"],
  ["You are writing a diagnostic pre-test", "pretest1"],
  ["You are continuing an adaptive diagnostic pre-test", "pretest2"],
  ["You are grading short answers", "grade"],
  // The Roots page: sorting classes into the shared map of knowledge, and mapping one subject's fields.
  ["Place each class below into a shared map of knowledge", "roots"],
  ["You are mapping one broad subject", "rootmap"]
];

export function detectTask(prompt: string): MockTask | null {
  const head = prompt.trimStart();
  const hit = OPENERS.find(([opener]) => head.startsWith(opener));
  return hit ? hit[1] : null;
}

// "s3" → fixture slot 2. Ids the mock doesn't recognize cycle through the fixtures.
function slot(skillId: string, fallback: number): number {
  const n = Number(/^s(\d+)$/.exec(skillId)?.[1]);
  return ((Number.isInteger(n) && n > 0 ? n - 1 : fallback) % ROUND1.length + ROUND1.length) % ROUND1.length;
}

function toSchema(q: MockQuestion, id: string, skillId: string) {
  return q.type === "mc"
    ? { id, skillId, type: "mc", prompt: q.prompt, choices: q.choices, answer: q.answer, explanation: q.explanation }
    : { id, skillId, type: "short", prompt: q.prompt, rubric: q.rubric, modelAnswer: q.modelAnswer, explanation: q.explanation };
}

// Skill ids from the SKILLS block: lines like "s1: Title — summary".
export function readSkillIds(prompt: string): string[] {
  const block = prompt.split("\nSKILLS\n")[1];
  if (!block) return [];
  const ids: string[] = [];
  for (const line of block.split("\n")) {
    if (!line.trim()) break;
    const m = /^(\S+): /.exec(line);
    if (m) ids.push(m[1]);
  }
  return ids;
}

// Round 2 targets: lines like "- s3: Title — mode: stretch".
export function readTargets(prompt: string): { skillId: string; mode: "stretch" | "probe" }[] {
  const out: { skillId: string; mode: "stretch" | "probe" }[] = [];
  for (const line of prompt.split("\n")) {
    const m = /^- (\S+): .* — mode: (stretch|probe)\s*$/.exec(line);
    if (m) out.push({ skillId: m[1], mode: m[2] as "stretch" | "probe" });
  }
  return out;
}

// Class lines like "c123abc: Title (topic: ...)" or "c123abc: Title (field: Corporate Finance; ...)".
export function readClasses(prompt: string, header: string): { id: string; title: string; field: string | null }[] {
  const block = prompt.split("\n" + header + "\n")[1];
  if (!block) return [];
  const out: { id: string; title: string; field: string | null }[] = [];
  for (const line of block.split("\n")) {
    if (!line.trim()) break;
    const m = /^(c[0-9a-z]+): (.*?) \((.*)\)\s*$/.exec(line);
    if (m) out.push({ id: m[1], title: m[2], field: /field: ([^;]+)/.exec(m[3])?.[1].trim() ?? null });
  }
  return out;
}

// A sample map of the finance subject, matching the mock skill map's roots (Finance > Corporate Finance).
const ROOT_FIELDS: { name: string; topics: { title: string; tier: number; summary: string }[] }[] = [
  { name: "Corporate Finance", topics: [
    { title: "Capital Budgeting", tier: 2, summary: "Choosing which projects to fund using NPV, IRR and payback." },
    { title: "Cost of Capital", tier: 2, summary: "Estimating what investors expect, and using it as a discount rate." },
    { title: "Mergers and Acquisitions", tier: 3, summary: "How firms value and combine with other firms." }] },
  { name: "Personal Finance", topics: [
    { title: "Budgeting and Saving", tier: 1, summary: "Planning spending and building an emergency fund." },
    { title: "Loans and Credit", tier: 1, summary: "How interest, APR and credit scores shape borrowing." },
    { title: "Retirement Planning", tier: 2, summary: "Saving early, compounding and tax-advantaged accounts." }] },
  { name: "Investments", topics: [
    { title: "Stocks and Bonds", tier: 1, summary: "What each asset is and how its price is set." },
    { title: "Risk and Return", tier: 2, summary: "Diversification and the trade-off between risk and reward." },
    { title: "Portfolio Theory", tier: 3, summary: "Building efficient portfolios from many assets." }] }
];

interface GradeItem { id: string; question: string; rubric: string[]; modelAnswer: string; learnerAnswer: string }

export function readItems(prompt: string): GradeItem[] | null {
  const m = /\nITEMS\n([\s\S]*?)\n\nReply with only/.exec(prompt);
  if (!m) return null;
  try {
    const arr = JSON.parse(m[1]);
    return Array.isArray(arr) ? arr : null;
  } catch { return null; }
}

const STOP = new Set("the and that this with from into than then them they their there what when which while about after before because each every more most much over under also only same some such your you have has had been being were will would could should does did not its it's are was for can but how why who".split(" "));

// Content words and numbers, lowercased, with "$" and thousands commas removed so "$1,000" matches "1000".
function words(s: string): string[] {
  return String(s || "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/\$/g, "")
    .split(/[^a-z0-9.%]+/).map(w => w.replace(/^\.+|\.+$/g, ""))
    .filter(w => w && !STOP.has(w) && (w.length >= 4 || /\d/.test(w)));
}

const compact = (s: string) => String(s || "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/[\s$]/g, "");

// A rubric point counts as covered when the answer
// - contains the point's formula (e.g. "PV = C / r"), or
// - contains every number the point names (e.g. "about $630", "19.6%"), or, for points with neither,
// - contains at least half of the point's key words.
// The mock checker (a second grading) is stricter: it wants three quarters of the key words, so on a borderline
// answer the two mock graders can disagree, the way two real models sometimes do.
function covers(answer: Set<string>, answerText: string, point: string, need = 0.5): boolean {
  const a = compact(answerText);
  const formula = /[A-Za-z]+\s*=\s*[^,;]+/.exec(point)?.[0].replace(/\.$/, "");
  if (formula && a.includes(compact(formula))) return true;
  const nums = (compact(point).match(/\d+(?:\.\d+)?%?/g) || []).filter(n => n.length >= 2);
  if (nums.length) return nums.every(n => a.includes(n));
  if (formula) return false;
  const keys = [...new Set(words(point))];
  if (!keys.length) return false;
  const hits = keys.filter(k => answer.has(k) || [...answer].some(a => a.length >= 5 && k.length >= 5 && (a.startsWith(k.slice(0, 5)) || k.startsWith(a.slice(0, 5))))).length;
  return hits / keys.length >= need;
}

const roundScore = (x: number) => [0, 0.33, 0.5, 0.67, 1].reduce((best, v) => Math.abs(v - x) < Math.abs(best - x) ? v : best, 0);

function gradeItem(item: GradeItem, need = 0.5) {
  const rubric = Array.isArray(item.rubric) && item.rubric.length ? item.rubric.map(String) : [String(item.modelAnswer || "")];
  const answer = new Set(words(item.learnerAnswer));
  const got = rubric.filter(p => covers(answer, String(item.learnerAnswer || ""), p, need));
  const missed = rubric.filter(p => !got.includes(p));
  const score = roundScore(got.length / rubric.length);
  const feedback = score >= 1
    ? "You covered every point the question asked for."
    : score > 0
      ? `You got ${got.length} of ${rubric.length} points: ${got[0].replace(/\.$/, "").replace(/^\w/, c => c.toLowerCase())}. Missing: ${missed[0].replace(/\.$/, "").replace(/^\w/, c => c.toLowerCase())}.`
      : `Your answer didn't yet cover what the question asked for. Start with: ${missed[0].replace(/\.$/, "").replace(/^\w/, c => c.toLowerCase())}.`;
  // Partial scores come back as "not sure", so mock mode exercises the second grading.
  return { id: item.id, score, sure: score === 0 || score === 1, feedback, missed: missed.map(p => p.length > 80 ? p.slice(0, 77) + "..." : p) };
}

export function mockReply(prompt: string, role: "writer" | "checker" = "writer"): MockResult {
  const task = detectTask(prompt);
  if (!task) return { ok: false, code: "mock_unsupported" };

  if (task === "map") return { ok: true, task, text: JSON.stringify(MAP) };

  if (task === "roots") {
    const classes = readClasses(prompt, "CLASSES");
    if (!classes.length) return { ok: false, code: "bad_shape" };
    return { ok: true, task, text: JSON.stringify(classes.map(c => ({ id: c.id, lineage: MAP.roots }))) };
  }

  if (task === "rootmap") {
    // Every class the prompt lists appears once, in its own field, the way the real prompt requires.
    const classes = readClasses(prompt, "CLASSES THEY'VE MADE IN IT");
    const fields = ROOT_FIELDS.map(f => ({ name: f.name, topics: f.topics.map(t => ({ ...t, classId: null as string | null })) }));
    for (const c of classes) {
      const fname = c.field && c.field !== "unknown" ? c.field : fields[0].name;
      let f = fields.find(x => x.name.toLowerCase() === fname.toLowerCase());
      if (!f) { f = { name: fname, topics: [] }; fields.unshift(f); }
      f.topics.unshift({ title: c.title, tier: 1, summary: "Your class.", classId: c.id });
    }
    return { ok: true, task, text: JSON.stringify({ fields }) };
  }

  if (task === "pretest1") {
    const ids = readSkillIds(prompt);
    if (!ids.length) return { ok: false, code: "bad_shape" };
    const qs = ids.map((sid, i) => toSchema(ROUND1[slot(sid, i)], "q" + (i + 1), sid));
    return { ok: true, task, text: JSON.stringify(qs, null, 1) };
  }

  if (task === "pretest2") {
    const targets = readTargets(prompt);
    if (!targets.length) return { ok: false, code: "bad_shape" };
    const qs = targets.map((t, i) => toSchema(ROUND2[slot(t.skillId, i)][t.mode], "q" + (i + 1), t.skillId));
    return { ok: true, task, text: JSON.stringify(qs, null, 1) };
  }

  const items = readItems(prompt);
  if (!items) return { ok: false, code: "bad_shape" };
  return { ok: true, task, text: JSON.stringify(items.map(it => gradeItem(it, role === "checker" ? 0.75 : 0.5))) };
}
