// Real-call path (MOCK_MODELS=false) against a fake OpenRouter on 127.0.0.1, so no money is spent.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { createApp } from "../server/app.ts";
import { loadConfig } from "../server/config.ts";
import { Store } from "../server/store.ts";
import { parseLines } from "../server/usage.ts";
import { gradePrompt, round1Prompt } from "./prompts.ts";

const KEY = "sk-or-v1-real-looking-key-that-must-never-leak";
const LEARNER = "44444444-4444-4444-8444-444444444444";
const COURSE = "cmiv8k2xa9f3q";

interface Seen { headers: IncomingMessage["headers"]; body: any }
let seen: Seen[] = [];
let reply: { status: number; body: unknown } = { status: 200, body: {} };

const listen = (s: Server) => new Promise<string>(r => s.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

describe("real model calls through OpenRouter", () => {
  let fake: Server, app: Server, base: string, store: Store, dir: string, logPath: string;

  before(async () => {
    fake = createServer((req, res) => {
      let data = "";
      req.on("data", c => (data += c));
      req.on("end", () => {
        seen.push({ headers: req.headers, body: JSON.parse(data) });
        res.writeHead(reply.status, { "Content-Type": "application/json" }).end(JSON.stringify(reply.body));
      });
    });
    const fakeUrl = await listen(fake);
    dir = mkdtempSync(join(tmpdir(), "rootwork-test-"));
    logPath = join(dir, "usage.jsonl");
    const cfg = { ...loadConfig({ MOCK_MODELS: "false", OPENROUTER_API_KEY: KEY, WRITER_MODEL: "anthropic/claude-haiku-5.5", CHECKER_MODEL: "google/gemini-3.1-pro-preview" }), openRouterUrl: fakeUrl + "/api/v1/chat/completions", usageLogPath: logPath };
    store = new Store(":memory:");
    app = createApp(cfg, store).listen(0, "127.0.0.1");
    await new Promise(r => app.once("listening", r));
    base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  });
  after(() => { fake.close(); app.close(); store.close(); rmSync(dir, { recursive: true, force: true }); });
  beforeEach(() => { seen = []; rmSync(logPath, { force: true }); });

  const ask = (body: object) => fetch(base + "/api/ask", { method: "POST", headers: { "Content-Type": "application/json", "X-Learner-Id": LEARNER }, body: JSON.stringify(body) });

  test("sends the writer model, the key and a usage request, and returns the parsed reply", async () => {
    reply = { status: 200, body: { id: "gen-123", choices: [{ message: { content: '```json\n[{"id":"q1","skillId":"s1"}]\n```' }, finish_reason: "stop" }], usage: { prompt_tokens: 1200, completion_tokens: 340, cost: 0.0123 } } };
    const r = await ask({ prompt: round1Prompt(), json: true, course: COURSE });
    const text = await r.text();
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(text), { json: [{ id: "q1", skillId: "s1" }] });
    assert.ok(!text.includes(KEY));

    assert.equal(seen.length, 1);
    assert.equal(seen[0].headers.authorization, `Bearer ${KEY}`);
    assert.equal(seen[0].body.model, "anthropic/claude-haiku-5.5");
    assert.deepEqual(seen[0].body.usage, { include: true });
    assert.equal(seen[0].body.messages[0].content, round1Prompt());
  });

  test("logs model, tokens, cost, class and step for each call, without the key or the prompt", async () => {
    reply = { status: 200, body: { id: "gen-456", choices: [{ message: { content: "[]" }, finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 5, cost: 0.0004 } } };
    await ask({ prompt: round1Prompt(), json: true, course: COURSE });
    const raw = readFileSync(logPath, "utf8");
    assert.ok(!raw.includes(KEY));
    assert.ok(!raw.includes("diagnostic pre-test"), "the prompt itself is not logged");
    const [l] = parseLines(raw);
    assert.equal(l.model, "anthropic/claude-haiku-5.5");
    assert.equal(l.task, "pretest1");
    assert.equal(l.course, COURSE);
    assert.equal(l.learner, LEARNER);
    assert.equal(l.promptTokens, 50);
    assert.equal(l.completionTokens, 5);
    assert.equal(l.cost, 0.0004);
    assert.equal(l.ok, true);
    assert.equal(l.generationId, "gen-456");
  });

  test("a course value that isn't a class id is logged as no class", async () => {
    reply = { status: 200, body: { choices: [{ message: { content: "[]" } }], usage: { cost: 0.001 } } };
    await ask({ prompt: "Some other prompt", json: true, course: "../../etc/passwd" });
    const [l] = parseLines(readFileSync(logPath, "utf8"));
    assert.equal(l.course, null);
    assert.equal(l.task, "other");
  });

  test("rate limits and empty credit come back as the page's codes, and are still logged", async () => {
    reply = { status: 429, body: { error: { code: 429, message: "Rate limited" } } };
    let r = await ask({ prompt: round1Prompt(), json: true });
    assert.deepEqual(await r.json(), { error: { code: "rate_limited" } });
    reply = { status: 402, body: { error: { code: 402, message: "Insufficient credits" } } };
    r = await ask({ prompt: round1Prompt(), json: true });
    const text = await r.text();
    assert.deepEqual(JSON.parse(text), { error: { code: "out_of_credit" } });
    assert.ok(!text.includes(KEY));
    const lines = parseLines(readFileSync(logPath, "utf8"));
    assert.deepEqual(lines.map(l => [l.ok, l.code]), [[false, "rate_limited"], [false, "out_of_credit"]]);
  });

  test("a reply that isn't JSON is invalid_json, not a crash", async () => {
    reply = { status: 200, body: { choices: [{ message: { content: "Sorry, I can't help with that." } }], usage: { cost: 0.0002 } } };
    const r = await ask({ prompt: round1Prompt(), json: true });
    assert.deepEqual(await r.json(), { error: { code: "invalid_json" } });
    assert.ok(existsSync(logPath));
  });

  test("a second grading goes to the checker model and is logged as grade2 with its cost", async () => {
    reply = { status: 200, body: { id: "gen-789", choices: [{ message: { content: '[{"id":"q1","score":0.5,"sure":true,"feedback":"ok","missed":[]}]' }, finish_reason: "stop" }], usage: { prompt_tokens: 900, completion_tokens: 60, cost: 0.0031 } } };
    const prompt = gradePrompt([{ id: "q1", question: "Q?", rubric: ["A point"], modelAnswer: "A", learnerAnswer: "Some answer" }]);
    const r = await ask({ prompt, json: true, course: COURSE, role: "checker" });
    assert.equal(r.status, 200);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].body.model, "google/gemini-3.1-pro-preview");
    assert.equal(seen[0].body.messages[0].content, prompt, "the same grading prompt as the first grader");
    const [l] = parseLines(readFileSync(logPath, "utf8"));
    assert.equal(l.model, "google/gemini-3.1-pro-preview");
    assert.equal(l.role, "checker");
    assert.equal(l.task, "grade2");
    assert.equal(l.cost, 0.0031);
    assert.equal(l.course, COURSE);
  });

  test("the checker only grades: any other prompt is refused before a call is made", async () => {
    const r = await ask({ prompt: round1Prompt(), json: true, role: "checker" });
    assert.equal(r.status, 400);
    assert.deepEqual(await r.json(), { error: { code: "invalid_argument" } });
    assert.equal(seen.length, 0);
    assert.ok(!existsSync(logPath));
  });

  test("without a role, a grading prompt goes to the writer and is logged as grade", async () => {
    reply = { status: 200, body: { choices: [{ message: { content: "[]" } }], usage: { cost: 0.001 } } };
    await ask({ prompt: gradePrompt([{ id: "q1", question: "Q?", rubric: ["A point"], modelAnswer: "A", learnerAnswer: "x" }]), json: true });
    assert.equal(seen[0].body.model, "anthropic/claude-haiku-5.5");
    const [l] = parseLines(readFileSync(logPath, "utf8"));
    assert.equal(l.role, "writer");
    assert.equal(l.task, "grade");
  });
});
