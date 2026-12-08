import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLines, taskOf, totalsByCourse, type UsageLine } from "../server/usage.ts";

const line = (o: Partial<UsageLine>): UsageLine => ({
  at: "2026-12-07T20:00:00.000Z", model: "anthropic/claude-opus-5.5", task: "map", course: "cabc123456", learner: null,
  promptTokens: 100, completionTokens: 50, cost: 0.01, ok: true, code: null, finishReason: "stop", ms: 1000, generationId: null, ...o
});

test("totals cost and tokens per class, with a breakdown by step", () => {
  const rows = totalsByCourse([
    line({ task: "map", cost: 0.02 }),
    line({ task: "pretest1", cost: 0.03 }),
    line({ task: "grade", cost: 0.01 }),
    line({ task: "grade", cost: 0.015, promptTokens: 200 }),
    line({ course: "cother12345", task: "module", cost: 0.5 }),
    line({ course: null, task: "other", cost: 0.001 })
  ]);
  assert.deepEqual(rows.map(r => r.course), ["cother12345", "cabc123456", "(no class)"]);
  const a = rows[1];
  assert.equal(a.calls, 4);
  assert.equal(Math.round(a.cost * 1e6) / 1e6, 0.075);
  assert.equal(a.promptTokens, 500);
  assert.equal(a.completionTokens, 200);
  assert.equal(a.byTask.grade.calls, 2);
  assert.equal(Math.round(a.byTask.grade.cost * 1e6) / 1e6, 0.025);
});

test("failed calls and calls without a cost are counted, not hidden", () => {
  const [r] = totalsByCourse([line({ ok: false, code: "rate_limited", cost: null, promptTokens: null, completionTokens: null }), line({ cost: 0.01 })]);
  assert.equal(r.calls, 2);
  assert.equal(r.failed, 1);
  assert.equal(r.missingCost, 1);
  assert.equal(r.cost, 0.01);
});

test("parseLines skips broken lines", () => {
  assert.equal(parseLines(JSON.stringify(line({})) + "\n{not json\n\n" + JSON.stringify(line({})) + "\n").length, 2);
});

test("taskOf names each step from the prompt's first line", () => {
  assert.equal(taskOf("You are an expert curriculum designer building..."), "map");
  assert.equal(taskOf("  You are grading short answers for someone..."), "grade");
  assert.equal(taskOf("You are writing one section of a textbook, plus practice"), "module");
  assert.equal(taskOf("You are a tutor writing a fresh quiz for a learner"), "quiz");
  assert.equal(taskOf("Place each class below into a shared map of knowledge, so classes..."), "roots");
  assert.equal(taskOf("You are mapping one broad subject as a learner's \"root system\""), "roots");
  assert.equal(taskOf("Hello"), "other");
});
