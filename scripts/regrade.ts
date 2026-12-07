// npm run regrade -- [item.json] [times] [--checker]
// Grades one short answer several times in a row (default 3) to see whether the grader is consistent.
// It uses Rootwork's real grading prompt: GRADE_RULES and the grade() prompt are read from web/index.html at run
// time, not copied, and each call goes through the running server's /api/ask, so it uses WRITER_MODEL (or
// CHECKER_MODEL with --checker, the model that gives the second grading) and is logged in data/usage.jsonl like
// any other call. Reading the reply follows grade(): a missing or invalid score, or "sure" other than true, would
// get a second grading.
//
// Needs the server running with MOCK_MODELS=false (npm start). The item file holds:
//   { "topic", "question", "rubric": [...], "modelAnswer", "learnerAnswer" }

import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
const args = process.argv.slice(2), checker = args.includes("--checker"), pos = args.filter(a => a !== "--checker");
const itemPath = pos[0] || "scripts/regrade/bird-migration-p1q2.json";
const times = Math.max(1, Math.min(10, Number(pos[1]) || 3));
const base = `http://127.0.0.1:${Number(process.env.PORT) || 3000}`;

// ---- the real prompt, from the page ----
const page = readFileSync("web/index.html", "utf8");
const rules = /const GRADE_RULES = `([\s\S]*?)`;/.exec(page)?.[1];
const template = /async function grade\([\s\S]*?const promptFor = items => `(You are grading short answers[\s\S]*?)`;/.exec(page)?.[1];
if (!rules || !template) { console.error("Couldn't find GRADE_RULES or the grade() prompt in web/index.html."); process.exit(1); }

const item = JSON.parse(readFileSync(itemPath, "utf8"));
for (const k of ["topic", "question", "rubric", "modelAnswer", "learnerAnswer"]) if (item[k] == null) { console.error(`${itemPath} is missing "${k}".`); process.exit(1); }
// Same shape grade() sends for each short answer.
const toGrade = [{ id: "q1", question: item.question, rubric: item.rubric, modelAnswer: item.modelAnswer, learnerAnswer: String(item.learnerAnswer).trim().slice(0, 3000) }];
const fills: Record<string, string> = {
  "${c.topic}": item.topic,
  "${GRADE_RULES}": rules,
  "${JSON.stringify(items, null, 1)}": JSON.stringify(toGrade, null, 1)
};
let prompt = template;
for (const [expr, value] of Object.entries(fills)) {
  if (!prompt.includes(expr)) { console.error(`The grade() prompt no longer contains ${expr}; update scripts/regrade.ts.`); process.exit(1); }
  prompt = prompt.split(expr).join(value);
}
if (/\$\{/.test(prompt)) { console.error("The grade() prompt has a value this script doesn't fill in; update scripts/regrade.ts."); process.exit(1); }

// ---- the server must be up, with real models ----
let health: { mock?: boolean } | null = null;
try { health = await (await fetch(base + "/api/health")).json(); } catch {}
if (!health) { console.error(`Rootwork isn't running at ${base}. Start it with npm start, then run this again.`); process.exit(1); }
if (health.mock) { console.error("The server is in mock mode, so this would only test the sample grader. Set MOCK_MODELS=false in .env and restart it."); process.exit(1); }

// ---- grade it, one call after another ----
console.log(`Regrading ${itemPath} ${times} times with ${checker ? process.env.CHECKER_MODEL || "the checker model" : process.env.WRITER_MODEL || "the writer model"}\n`);
const rows: { score: number | null; sure: unknown; held: string | null }[] = [];
for (let i = 1; i <= times; i++) {
  const res = await fetch(base + "/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, json: true, role: checker ? "checker" : undefined }) });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) { console.log(`Run ${i}: the call failed (${body?.error?.code || res.status})`); rows.push({ score: null, sure: null, held: "call failed" }); continue; }
  const arr = Array.isArray(body.json) ? body.json : Array.isArray(body.json?.results) ? body.json.results : [];
  const r = arr.find((x: any) => x && x.id === "q1");
  const raw = !r ? null : typeof r.score === "number" ? r.score : typeof r.score === "string" && r.score.trim() ? Number(r.score) : null;
  const valid = raw != null && isFinite(raw) && raw >= 0 && raw <= 1;
  const held = !r ? "missing" : !valid ? "invalid" : r.sure !== true ? "unsure" : null;
  rows.push({ score: valid ? Math.round(raw! * 100) / 100 : null, sure: r ? r.sure : null, held });
  console.log(`Run ${i}: score ${valid ? raw : `invalid (${JSON.stringify(r?.score)})`} · sure: ${JSON.stringify(r ? r.sure : undefined)}${held && !checker ? ` · would get a second grading (${held})` : ""}`);
  if (r?.feedback) console.log(`  Feedback: ${r.feedback}`);
  if (Array.isArray(r?.missed) && r.missed.length) console.log(`  Missed: ${r.missed.join("; ")}`);
}

const scores = rows.map(r => r.score).filter((s): s is number => s != null);
console.log(`\nScores: ${rows.map(r => r.score ?? "–").join(", ")}`);
console.log(`Sure: ${rows.map(r => JSON.stringify(r.sure)).join(", ")}`);
if (scores.length) console.log(`Spread: ${Math.round((Math.max(...scores) - Math.min(...scores)) * 100)} points (${scores.length === rows.length && new Set(scores).size === 1 ? "same score every time" : "scores differ"})`);
console.log("Cost of these calls: see npm run cost, under (no class).");
