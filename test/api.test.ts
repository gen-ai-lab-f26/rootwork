import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { createApp } from "../server/app.ts";
import { loadConfig } from "../server/config.ts";
import { Store } from "../server/store.ts";
import { gradePrompt, round1Prompt } from "./prompts.ts";

const FAKE_KEY = "sk-or-v1-test-key-that-must-never-leak";
const LEARNER = "33333333-3333-4333-8333-333333333333";

async function serve(env: Record<string, string>) {
  const cfg = { ...loadConfig(env), mockDelayMs: [0, 0] as [number, number] };
  const store = new Store(":memory:");
  const server = createApp(cfg, store).listen(0, "127.0.0.1");
  await new Promise(r => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise(r => { server.close(r); store.close(); }) };
}

const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("mock mode on", () => {
  let s: Awaited<ReturnType<typeof serve>>;
  before(async () => { s = await serve({ MOCK_MODELS: "true", OPENROUTER_API_KEY: FAKE_KEY }); });
  after(() => s.close());

  test("health says mock and never includes the key", async () => {
    const r = await fetch(s.base + "/api/health");
    const text = await r.text();
    assert.deepEqual(JSON.parse(text), { ok: true, mock: true });
    assert.ok(!text.includes(FAKE_KEY));
  });

  test("/api/ask returns parsed JSON for a pre-test prompt", async () => {
    const r = await fetch(s.base + "/api/ask", json({ prompt: round1Prompt(), json: true }));
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.json.length, 3);
    assert.equal(body.json[0].skillId, "s1");
  });

  test("/api/ask explains prompts the mock can't answer", async () => {
    const r = await fetch(s.base + "/api/ask", json({ prompt: "You are writing one section of a textbook", json: true }));
    const text = await r.text();
    assert.deepEqual(JSON.parse(text), { error: { code: "mock_unsupported" } });
    assert.ok(!text.includes(FAKE_KEY));
  });

  test("/api/ask passes the checker role to the mock grader, and refuses it for anything but grading", async () => {
    const item = { id: "q1", question: "Why does money today beat money later?", rubric: ["It can be invested to earn interest over time"], modelAnswer: "", learnerAnswer: "You could invest it." };
    const r = await fetch(s.base + "/api/ask", json({ prompt: gradePrompt([item]), json: true, role: "checker" }));
    assert.equal(r.status, 200);
    assert.ok(Array.isArray((await r.json()).json));
    const bad = await fetch(s.base + "/api/ask", json({ prompt: round1Prompt(), json: true, role: "checker" }));
    assert.equal(bad.status, 400);
  });

  test("/api/ask rejects an empty prompt", async () => {
    const r = await fetch(s.base + "/api/ask", json({ prompt: "" }));
    assert.equal(r.status, 400);
  });

  test("documents round-trip for a learner", async () => {
    const h = { "X-Learner-Id": LEARNER, "Content-Type": "application/json" };
    const put = await fetch(s.base + "/api/doc?path=courses/c1", { method: "PUT", headers: h, body: JSON.stringify({ data: { id: "c1" } }) });
    assert.equal(put.status, 200);
    const got = await (await fetch(s.base + "/api/doc?path=courses/c1", { headers: h })).json();
    assert.deepEqual(got, { exists: true, data: { id: "c1" } });
    const col = await (await fetch(s.base + "/api/collection?path=courses", { headers: h })).json();
    assert.deepEqual(col, { docs: [{ id: "c1", data: { id: "c1" } }] });
  });

  test("data routes need a learner id", async () => {
    const r = await fetch(s.base + "/api/collection?path=courses");
    assert.equal(r.status, 400);
  });

  test("a bad path is a 400, not a crash", async () => {
    const r = await fetch(s.base + "/api/doc?path=../../etc", { headers: { "X-Learner-Id": LEARNER } });
    assert.equal(r.status, 400);
    assert.deepEqual(await r.json(), { error: { code: "invalid_argument" } });
  });

  test("serves the ported page and the backend shim", async () => {
    const page = await (await fetch(s.base + "/")).text();
    assert.ok(page.includes('<script src="backend.js"></script>'));
    const shim = await (await fetch(s.base + "/backend.js")).text();
    assert.ok(shim.includes("rootworkBackend"));
    assert.ok(!/OPENROUTER|sk-or-/.test(page + shim));
  });
});

describe("mock mode off, no key", () => {
  let s: Awaited<ReturnType<typeof serve>>;
  before(async () => { s = await serve({ MOCK_MODELS: "false", OPENROUTER_API_KEY: "sk-or-v1-replace-with-your-key" }); });
  after(() => s.close());

  test("/api/ask says no model is configured", async () => {
    const r = await fetch(s.base + "/api/ask", json({ prompt: round1Prompt(), json: true }));
    assert.deepEqual(await r.json(), { error: { code: "not_configured" } });
  });

  test("health reports mock off", async () => {
    assert.deepEqual(await (await fetch(s.base + "/api/health")).json(), { ok: true, mock: false });
  });
});
