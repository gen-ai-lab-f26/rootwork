import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseModelJson } from "../server/ask.ts";
import { MAP, ROUND1, ROUND2 } from "../server/mock/fixtures.ts";
import { detectTask, mockReply } from "../server/mock/index.ts";
import { gradePrompt, mapPrompt, round1Prompt, round2Prompt, schemaProblems, SKILLS } from "./prompts.ts";

function replyJson(prompt: string): any {
  const r = mockReply(prompt);
  assert.ok(r.ok, "mock should answer: " + (r.ok ? "" : r.code));
  const parsed = parseModelJson(r.text);
  assert.ok(parsed.ok, "reply should be valid JSON text");
  return parsed.value;
}

test("the mock's prompt openers still match the ported page", () => {
  // If a prompt's first line changes in web/index.html, the mock would stop recognizing it. Catch that here.
  const page = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  for (const opener of ["You are an expert curriculum designer", "You are writing a diagnostic pre-test", "You are continuing an adaptive diagnostic pre-test", "You are grading short answers"]) {
    assert.ok(page.includes("`" + opener), opener);
    assert.ok(detectTask(opener + " ..."), opener);
  }
});

test("the Roots prompts' openers still match the page, and the mock answers both", () => {
  const page = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  for (const opener of ["Place each class below into a shared map of knowledge", "You are mapping one broad subject"]) {
    assert.ok(page.includes("`" + opener), opener);
    assert.ok(detectTask(opener + " ..."), opener);
  }
});

test("Roots sorting gives each listed class a lineage, the shape classifyCourses expects", () => {
  const out = replyJson(`Place each class below into a shared map of knowledge, so classes that rest on the same foundations share roots.

No paths in use yet.

CLASSES
cabc123def: Time value of money (topic: Time value of money)
cxyz789ghi: Bonds (topic: Bonds; goal: invest)

For each class give "lineage"...`);
  assert.deepEqual(out.map((x: any) => x.id), ["cabc123def", "cxyz789ghi"]);
  for (const x of out) assert.ok(Array.isArray(x.lineage) && x.lineage.length >= 2 && x.lineage.every((l: unknown) => typeof l === "string"));
});

test("a Roots subject map puts every class in its field once, the shape genRootMap expects", () => {
  const out = replyJson(`You are mapping one broad subject as a learner's "root system": ...

SUBJECT: Finance
CLASSES THEY'VE MADE IN IT
cabc123def: Time Value of Money (field: Corporate Finance; 50% of skills known)
cxyz789ghi: Budgets (field: Household Money; 0% of skills known)

Lay out 3 to 5 fields...`);
  assert.ok(Array.isArray(out.fields) && out.fields.length >= 3 && out.fields.length <= 6);
  const placed = out.fields.flatMap((f: any) => f.topics.filter((t: any) => t.classId).map((t: any) => [f.name, t.classId]));
  assert.deepEqual(placed.sort(), [["Corporate Finance", "cabc123def"], ["Household Money", "cxyz789ghi"]].sort());
  for (const f of out.fields) for (const t of f.topics) assert.ok(typeof t.title === "string" && [1, 2, 3].includes(t.tier) && typeof t.summary === "string");
});

test("skill map has the shape buildMap expects", () => {
  const out = replyJson(mapPrompt());
  assert.equal(typeof out.title, "string");
  assert.ok(Array.isArray(out.roots) && out.roots.length >= 2 && out.roots.length <= 3);
  assert.ok(out.units.length >= 2 && out.units.length <= 5);
  assert.ok(out.skills.length >= 8 && out.skills.length <= 14);
  const unitIds = out.units.map((u: any) => u.id);
  out.skills.forEach((s: any, i: number) => {
    assert.equal(s.id, "s" + (i + 1));
    assert.ok(s.title && s.summary, s.id);
    assert.ok(unitIds.includes(s.unit), s.id + " unit");
    for (const p of s.prereqs) assert.ok(out.skills.findIndex((x: any) => x.id === p) < i, `${s.id} prereq ${p} comes earlier`);
  });
});

test("round 1: exactly one question per skill, in order, matching Q_SCHEMA", () => {
  const ids = MAP.skills.map(s => s.id);
  const qs = replyJson(round1Prompt(MAP.skills));
  assert.equal(qs.length, ids.length);
  qs.forEach((q: any, i: number) => {
    assert.equal(q.skillId, ids[i]);
    assert.deepEqual(schemaProblems(q, ids), [], `q${i + 1}`);
  });
  const shortCount = qs.filter((q: any) => q.type === "short").length;
  assert.ok(shortCount >= 3 && shortCount <= 5, "about half short answer");
  assert.ok(new Set(qs.filter((q: any) => q.type === "mc").map((q: any) => q.answer)).size >= 3, "right-answer position varies");
});

test("round 1 follows whatever skill list the prompt gives", () => {
  const qs = replyJson(round1Prompt(SKILLS));
  assert.deepEqual(qs.map((q: any) => q.skillId), ["s1", "s2", "s3"]);
});

test("round 2: one stretch or probe question per target, in order", () => {
  const targets = [{ id: "s3", title: "FV", mode: "probe" }, { id: "s1", title: "Why", mode: "stretch" }, { id: "s8", title: "NPV", mode: "stretch" }];
  const qs = replyJson(round2Prompt(targets));
  assert.deepEqual(qs.map((q: any) => q.skillId), ["s3", "s1", "s8"]);
  assert.equal(qs[0].prompt, ROUND2[2].probe.prompt);
  assert.equal(qs[1].prompt, ROUND2[0].stretch.prompt);
  qs.forEach((q: any) => assert.deepEqual(schemaProblems(q, MAP.skills.map(s => s.id)), []));
});

test("every fixture question matches Q_SCHEMA", () => {
  const ids = ["s1"];
  for (const q of [...ROUND1, ...ROUND2.flatMap(r => [r.stretch, r.probe])]) {
    assert.deepEqual(schemaProblems({ ...q, id: "q1", skillId: "s1" }, ids), [], q.prompt.slice(0, 50));
  }
});

test("grading: one result per item, scores in 0-1, full marks for the model answer", () => {
  const items = ROUND1.filter(q => q.type === "short").map((q, i) => ({ id: "q" + (i + 1), question: q.prompt, rubric: q.rubric, modelAnswer: q.modelAnswer, learnerAnswer: q.modelAnswer }));
  items.push({ id: "q9", question: ROUND1[0].prompt, rubric: ROUND1[0].rubric, modelAnswer: ROUND1[0].modelAnswer, learnerAnswer: "I think it is because of taxes." });
  const out = replyJson(gradePrompt(items));
  assert.deepEqual(out.map((r: any) => r.id), items.map(i => i.id));
  for (const r of out) {
    assert.ok(typeof r.score === "number" && r.score >= 0 && r.score <= 1, r.id);
    assert.equal(typeof r.feedback, "string");
    assert.ok(Array.isArray(r.missed));
    assert.equal(r.sure, true, `${r.id}: a clear 0 or 1 comes back sure`);
  }
  for (const r of out.slice(0, -1)) assert.equal(r.score, 1, `model answer for ${r.id} gets full marks`);
  const wrong = out[out.length - 1];
  assert.equal(wrong.score, 0);
  assert.equal(wrong.missed.length, 2);
});

test("grading: a partial answer gets partial credit and is marked not sure", () => {
  const q = ROUND1[2]; // FV formula + $630
  const out = replyJson(gradePrompt([{ id: "q1", question: q.prompt, rubric: q.rubric, modelAnswer: q.modelAnswer, learnerAnswer: "FV = PV × (1 + r)^n, so it's about $600." }]));
  assert.equal(out[0].score, 0.5);
  assert.equal(out[0].missed.length, 1);
  assert.equal(out[0].sure, false, "partial credit comes back not sure, so it gets a second grading");
});

test("grading: the mock checker is stricter, so the two graders can disagree on a borderline answer", () => {
  const item = { id: "q1", question: "Why does money today beat money later?", rubric: ["It can be invested to earn interest over time", "Inflation reduces what future money buys"], modelAnswer: "", learnerAnswer: "You could earn interest on it." };
  const writer = JSON.parse((mockReply(gradePrompt([item])) as { text: string }).text)[0];
  const checker = JSON.parse((mockReply(gradePrompt([item]), "checker") as { text: string }).text)[0];
  assert.ok(checker.score < writer.score, `checker ${checker.score} should be below writer ${writer.score}`);
  // The model answer still gets full marks from both.
  const q = ROUND1[2];
  const full = { id: "q1", question: q.prompt, rubric: q.rubric, modelAnswer: q.modelAnswer, learnerAnswer: q.modelAnswer };
  assert.equal(JSON.parse((mockReply(gradePrompt([full]), "checker") as { text: string }).text)[0].score, 1);
});

test("prompts the mock doesn't cover get a clear code", () => {
  assert.deepEqual(mockReply("You are writing one section of a textbook, plus practice for it..."), { ok: false, code: "mock_unsupported" });
  assert.deepEqual(mockReply("You are writing a diagnostic pre-test, but with no SKILLS block"), { ok: false, code: "bad_shape" });
});

test("parseModelJson handles fences and stray text, and rejects junk", () => {
  assert.deepEqual(parseModelJson('```json\n[{"a":1}]\n```'), { ok: true, value: [{ a: 1 }] });
  assert.deepEqual(parseModelJson('Here you go: {"a":1} Hope that helps.'), { ok: true, value: { a: 1 } });
  assert.deepEqual(parseModelJson("no json here"), { ok: false });
});
