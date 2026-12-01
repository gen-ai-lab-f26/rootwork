import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../server/store.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("set, get and delete round-trip", () => {
  const s = new Store(":memory:");
  assert.equal(s.get(A, "courses/c1"), null);
  s.set(A, "courses/c1", { id: "c1", topic: "TVM", skills: [{ id: "s1", mastery: null }] });
  assert.deepEqual(s.get(A, "courses/c1"), { id: "c1", data: { id: "c1", topic: "TVM", skills: [{ id: "s1", mastery: null }] } });
  s.set(A, "courses/c1", { id: "c1", topic: "changed" });
  assert.deepEqual(s.get(A, "courses/c1")?.data, { id: "c1", topic: "changed" });
  s.delete(A, "courses/c1");
  assert.equal(s.get(A, "courses/c1"), null);
});

test("a collection lists only its direct children", () => {
  const s = new Store(":memory:");
  s.set(A, "courses/c1", { n: 1 });
  s.set(A, "courses/c2", { n: 2 });
  s.set(A, "courses/c1/modules/m1", { n: 3 });
  assert.deepEqual(s.list(A, "courses").map(d => d.id), ["c1", "c2"]);
  assert.deepEqual(s.list(A, "courses/c1/modules").map(d => d.id), ["m1"]);
});

test("learners can't see each other's documents", () => {
  const s = new Store(":memory:");
  s.set(A, "courses/c1", { owner: "A" });
  assert.equal(s.get(B, "courses/c1"), null);
  assert.deepEqual(s.list(B, "courses"), []);
});

test("accepts the paths the reference writes, including draft keys", () => {
  const s = new Store(":memory:");
  for (const p of ["settings/profile", "drafts/pre:c1abc:1", "drafts/newc", "drafts/quiz:c1:m1~q2", "practice/current"]) {
    s.set(A, p, { ok: true });
    assert.deepEqual(s.get(A, p)?.data, { ok: true }, p);
  }
});

test("rejects bad paths", () => {
  const s = new Store(":memory:");
  for (const p of ["", "courses", "courses/c1/modules", "../etc/passwd", "courses/c 1", "courses//c1", "courses/c1?x"]) {
    assert.throws(() => s.set(A, p, {}), /path/i, JSON.stringify(p));
  }
  assert.throws(() => s.list(A, "courses/c1"));
});
